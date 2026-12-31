import puppeteer from 'puppeteer-core';
import { renderPage } from 'visual-explainer/plugins/visual-explainer/kit/render.mjs';
import { drawClasses, drawSequence } from './draw-uml.mjs';

function figureMarkup(visual) {
  switch (visual.kind) {
    case 've-sequence':
      return `<div class="frame">${drawSequence(visual)}</div>`;
    case 've-classes':
      return `<div class="frame">${drawClasses(visual)}</div>`;
    case 've-flow':
      return visual.html;
    default:
      return `<div class="frame chart">${visual.html}</div>`;
  }
}

function documentFor(visual) {
  return `<!doctype html>
<html lang="es" data-register="blueprint">
<head>
  <meta charset="utf-8">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
  <link rel="stylesheet" href="kit.css" data-ve-kit>
  <style>
    body { margin: 0; }
    #rich-figure > .frame { width: fit-content; }
    #rich-figure .chart:has(.ve-bars) { width: 360px; }
    #rich-figure .chart:has(.ve-waffle) { width: 240px; }
    #rich-figure .chart:has(.ve-stack) { width: 760px; }
    .rich-uml { display: block; font: 13px var(--font-mono); }
    .rich-uml .uml-name { fill: var(--text); font-weight: 700; }
    .rich-uml .uml-detail { fill: var(--text-dim); }
    .rich-uml .uml-box { fill: var(--surface); stroke: var(--border-bright); }
    .rich-uml .uml-interface { stroke: var(--accent); }
    .rich-uml .uml-line { fill: none; stroke: var(--text-dim); stroke-width: 1.5; }
    .rich-uml .uml-life { stroke: var(--border-bright); }
    .rich-uml .uml-dashed { stroke-dasharray: 4 4; }
    .rich-uml .uml-arrow { fill: var(--text-dim); }
    .rich-uml .uml-triangle { fill: var(--bg); stroke: var(--text-dim); stroke-width: 1.5; }
  </style>
</head>
<body><div id="rich-figure">${figureMarkup(visual)}</div></body>
</html>`;
}

export async function renderVisual(visual, sessionSignal) {
  const deadline = AbortSignal.timeout(10_000);
  const signal = sessionSignal ? AbortSignal.any([sessionSignal, deadline]) : deadline;
  signal.throwIfAborted();

  const { html, errors } = renderPage(documentFor(visual), { models: false });
  if (errors.length) {
    throw new Error(errors.join('\n'));
  }

  const browser = await puppeteer.launch({
    executablePath: process.env.RICH_EXPLAINER_CHROME || '/usr/bin/google-chrome',
    pipe: true,
    signal,
    protocolTimeout: 8_000,
    defaultViewport: { width: 840, height: 360, deviceScaleFactor: 1.5 },
    args: ['--disable-background-networking'],
  });

  try {
    const page = await browser.newPage();
    await page.setOfflineMode(true);
    await page.setJavaScriptEnabled(false);
    await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'dark' }]);
    await page.setContent(html, { waitUntil: 'domcontentloaded' });

    const figure = await page.$('#rich-figure > .frame:has(> svg[role="img"])');
    if (!figure) {
      throw new Error('Rich Explainer did not produce a figure.');
    }

    return await figure.screenshot({ type: 'png', encoding: 'base64' });
  } finally {
    await browser.close();
  }
}
