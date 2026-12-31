import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { parseFlow } from './flow-source.mjs';
import { renderFlow } from './render-demo.mjs';

const source = readFileSync(new URL('./demo-flow.html', import.meta.url), 'utf8');

test('rejects executable markup, unknown attributes, and invalid geometry or relationships', () => {
  const invalid = [
    source.replace('<ve-flow ', '<ve-flow auto '),
    source.replace('</ve-flow>', '<script type="text/plain" model>bad</script></ve-flow>'),
    source.replace('>Redis<', '><img src="file:///private.txt"/><'),
    source.replace('id="adx"', 'id="adx" onclick="bad"'),
    source.replace('at="2 2"', 'at="200000 2"'),
    source.replace('to="adx"', 'to="missing"'),
    source + ' '.repeat(4096),
  ];

  for (const candidate of invalid) {
    assert.throws(() => parseFlow(candidate), /malformed visual flow/);
  }
});

test('rebuilds encoded text as literal text, never as markup', () => {
  const flow = parseFlow(source.replace('>Redis<', '>&lt;test&gt;<'));
  assert.match(flow.html, />&lt;test&gt;<\/ve-node>/);
  assert.doesNotMatch(flow.html, /<test>/);
});

test('compiles the kit flow and captures only its figure as a PNG', async () => {
  const png = Buffer.from(await renderFlow(parseFlow(source)), 'base64');

  assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  assert.ok(png.readUInt32BE(16) > 400);
  assert.ok(png.readUInt32BE(20) < 540);
});
