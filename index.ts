import { randomUUID } from 'node:crypto';
import type { ExtensionAPI } from '@earendil-works/pi-coding-agent';
import { getCapabilities, Image, Markdown, type TUI } from '@earendil-works/pi-tui';
import { markVisual } from './demo-markdown.mjs';
import { parseVisual } from './visual-source.mjs';

type MarkdownToken = { type: string; lang?: string; text?: string };
type RenderToken = (this: Markdown, token: MarkdownToken, width: number, ...rest: unknown[]) => string[];
type Figure = { source: string; visual?: ReturnType<typeof parseVisual>; started?: boolean; image?: Image; failed?: boolean };
type Session = { abort: AbortController; queue: Promise<void>; pending: number };

const guidance = [
  'Use one fenced `visual` block only if a static figure helps. Keep prose, code and tables in Markdown. Give every figure a concise label attribute and explain key details in prose.',
  '<ve-flow label="…">: 1–6 <ve-node id="a" at="1 1">Text</ve-node> and up to 8 <ve-edge from="a" to="b"/>. Grid 1–3 per axis, including half steps; use unique cells, lowercase IDs and node text ≤18 chars.',
  'Optional: group nodes in <ve-region id="zone" label="Short zone">; node sub="…" (≤16) or <small>…</small>, shape="db"; node/edge flags key, hot, async, new, gone, breaks, may-break, bug-path; edge label ≤12.',
  '<ve-bars label="…" unit="ms"> and <ve-stack label="…"> take 1–8 <ve-bar value="12" hot>Short name</ve-bar> (nonnegative decimal, optional hot). Bars can set max for a shared scale (names ≤9, value with unit ≤6). Stacks require a positive total.',
  '<ve-waffle label="…" value="94" note="6 misses"/> uses an integer percent from 0 to 100 and an optional note ≤12.',
  'Use only these static tags and attributes. No Mermaid, HTML, CSS, scripts, auto or replay attributes.',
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
        figure.visual = parseVisual(source);
      } catch {
        figure.failed = true;
      }
      figures.set(this, figure);
    }

    const { visual } = figure;
    if (!visual) {
      return ['Figura no disponible: el bloque visual no es válido.'];
    }

    const active = session;
    const screen = tui;
    if (!active || !screen || !canShowImages()) {
      return [`Figura: ${visual.title} (texto alternativo).`];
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
            const { renderVisual } = await import('./render-demo.mjs');
            const png = await renderVisual(visual, signal);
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
      return [`No se pudo dibujar la figura: ${visual.title}.`];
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
