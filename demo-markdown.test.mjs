import assert from 'node:assert/strict';
import { test } from 'node:test';
import { markVisual } from './demo-markdown.mjs';

const block = '```visual\n<ve-flow>…</ve-flow>\n```';
const replacement = block.replace('```visual', '```marker');
const table = '| Consumidor | Rol |\n| --- | --- |\n| ADX | Análisis |';

test('marks only the first closed visual without changing its source or nearby Markdown', () => {
  const sample = `Antes.\n\n${block}\n\nDespués.\n\n${table}\n\n${block}`;
  assert.equal(markVisual(sample, 'marker'), sample.replace(block, replacement));
});

test('starts during streaming only once the closing fence has a full line', () => {
  assert.equal(markVisual(block, 'marker', true), block);
  assert.equal(markVisual(block + '\n', 'marker', true), replacement + '\n');
});

test('leaves tables, incomplete blocks, and visuals quoted inside other fences alone', () => {
  for (const sample of [table, '```visual\n<ve-flow>', '````md\n' + block + '\n````', '```ts\nvisual\n```']) {
    assert.equal(markVisual(sample, 'marker'), sample);
  }
});
