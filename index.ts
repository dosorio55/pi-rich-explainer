import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import type { ExtensionAPI } from '@earendil-works/pi-coding-agent';
import { getCapabilities, Image, Markdown, type TUI } from '@earendil-works/pi-tui';
import { markVisual } from './demo-markdown.mjs';
import { parseVisual, VisualValidationError } from './visual-source.mjs';

type MarkdownToken = { type: string; lang?: string; text?: string };
type RenderToken = (this: Markdown, token: MarkdownToken, width: number, ...rest: unknown[]) => string[];
type Figure = { source: string; visual?: ReturnType<typeof parseVisual>; validationError?: string; started?: boolean; image?: Image; failed?: boolean };
type Session = { abort: AbortController; queue: Promise<void>; pending: number };

const guidance = readFileSync(new URL('./visual-guidance.txt', import.meta.url), 'utf8').trimEnd();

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
      } catch (error) {
        if (error instanceof VisualValidationError) {
          figure.validationError = error.message;
        }
      }
      figures.set(this, figure);
    }

    const { visual } = figure;
    if (!visual) {
      return [`Figure unavailable: ${figure.validationError ?? 'Invalid visual block.'}`];
    }

    const active = session;
    const screen = tui;
    if (!active || !screen || !canShowImages()) {
      return [`Figure: ${visual.title} (text fallback).`];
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
      return ['Could not render the figure.'];
    }

    return figure.image?.render(width) ?? ['Rendering figure…'];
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
      ctx.ui.notify('Rich Explainer: the Markdown renderer hook is unavailable.', 'warning');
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
