import puppeteer from 'puppeteer-core';
import { renderPage } from 'visual-explainer/plugins/visual-explainer/kit/render.mjs';

function documentFor({ html, kind }) {
  const figure = kind === 've-flow' ? html : `<div class="frame chart">${html}</div>`;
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
  </style>
</head>
<body><div id="rich-figure">${figure}</div></body>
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
      throw new Error('Visual Explainer did not produce a figure.');
    }

    return await figure.screenshot({ type: 'png', encoding: 'base64' });
  } finally {
    await browser.close();
  }
}
