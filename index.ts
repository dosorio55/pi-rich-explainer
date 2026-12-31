import { randomUUID } from 'node:crypto';
import type { ExtensionAPI } from '@earendil-works/pi-coding-agent';
import { getCapabilities, Image, Markdown, type TUI } from '@earendil-works/pi-tui';
import { markVisual } from './demo-markdown.mjs';
import { parseFlow } from './flow-source.mjs';

type MarkdownToken = { type: string; lang?: string; text?: string };
type RenderToken = (this: Markdown, token: MarkdownToken, width: number, ...rest: unknown[]) => string[];
type Figure = { source: string; flow?: ReturnType<typeof parseFlow>; started?: boolean; image?: Image; failed?: boolean };
type Session = { abort: AbortController; queue: Promise<void>; pending: number };

const guidance = [
  'Use a visual only if a flow is clearer as a diagram. Keep prose, code and tables as normal Markdown.',
  'For one inline diagram, use a fenced `visual` block with exactly one <ve-flow label="short description">.',
  'Inside, put 2–6 <ve-node id="a" at="1 1">Short text</ve-node> and 1–8 <ve-edge from="a" to="b"/>. Close </ve-flow>.',
  'Grid: columns 1–2, rows 1–3 (1.5 and 2.5 also work). Unique cells, lowercase IDs, node text ≤18 characters. Optional node key and edge label ≤12 characters.',
  'Only these tags and attributes, no Mermaid, CSS, scripts or auto. Explain the useful detail before or after the figure.',
].join('\n');

export default function richExplainer(pi: ExtensionAPI) {
  const marker = `rich-explainer-${randomUUID()}`;
  const prototype = Markdown.prototype as unknown as { renderToken?: RenderToken };
  const original = prototype.renderToken;
  let figures = new WeakMap<Markdown, Figure>();
  let tui: TUI | undefined;
  let session: Session | undefined;

  function canShowImages() {
    return !!tui && !!getCapabilities().images && pi.getSettings().terminal?.showImages !== false;
  }

  function renderToken(this: Markdown, token: MarkdownToken, width: number, ...rest: unknown[]) {
    if (token.type !== 'code' || token.lang?.trim() !== marker) {
      return original!.call(this, token, width, ...rest);
    }

    const source = token.text ?? '';
    let figure = figures.get(this);
    if (figure?.source !== source) {
      figure = { source };
      try {
        figure.flow = parseFlow(source);
      } catch {
        figure.failed = true;
      }
      figures.set(this, figure);
    }

    const { flow } = figure;
    if (!flow) {
      return ['Flujo no disponible: el bloque visual no es válido.'];
    }

    const active = session;
    const screen = tui;
    if (!active || !screen || !canShowImages()) {
      return [`Flujo: ${flow.title} (texto alternativo).`];
    }

    if (!figure.started && !figure.failed) {
      const state = figure;
      if (active.pending >= 4) {
        state.failed = true;
      } else {
        state.started = true;
        active.pending += 1;
        const { signal } = active.abort;

        active.queue = active.queue.then(async () => {
          try {
            signal.throwIfAborted();
            const { renderFlow } = await import('./render-demo.mjs');
            const png = await renderFlow(flow, signal);
            state.image = new Image(png, 'image/png', { fallbackColor: (text) => text }, { maxWidthCells: 68 });
          } catch {
            state.failed = true;
          } finally {
            active.pending -= 1;
          }

          if (!signal.aborted && figures.get(this) === state) {
            this.invalidate();
            screen.requestRender();
          }
        });
      }
    }

    if (figure.failed) {
      return [`No se pudo dibujar el flujo: ${flow.title}.`];
    }

    return figure.image?.render(width) ?? ['Preparando visual…'];
  }

  pi.registerMarkdownTransformer((markdown, { isStreaming }) => {
    if (!tui || prototype.renderToken !== renderToken) {
      return markdown;
    }

    return markVisual(markdown, marker, isStreaming);
  }, { messageTypes: ['assistant'] });

  pi.on('before_agent_start', (event) => {
    if (canShowImages() && prototype.renderToken === renderToken) {
      event.systemPromptOptions.sections.inline_visual = guidance;
    }
  });

  pi.on('session_start', (_event, ctx) => {
    if (!ctx.hasUI) {
      return;
    }

    if (!original || (prototype.renderToken !== original && prototype.renderToken !== renderToken)) {
      ctx.ui.notify('Rich Explainer: el enganche Markdown no está disponible.', 'warning');
      return;
    }

    session?.abort.abort();
    session = { abort: new AbortController(), queue: Promise.resolve(), pending: 0 };
    figures = new WeakMap();
    prototype.renderToken = renderToken;
    ctx.ui.setWidget('rich-explainer', (screen) => {
      tui = screen;
      return { render: () => [], invalidate() {} };
    }, { placement: 'belowEditor' });
  });

  pi.on('session_shutdown', () => {
    session?.abort.abort();
    session = undefined;
    tui = undefined;
    figures = new WeakMap();
    if (prototype.renderToken === renderToken) {
      prototype.renderToken = original;
    }
  });
}
