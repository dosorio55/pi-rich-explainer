import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { renderPage } from 'visual-explainer/plugins/visual-explainer/kit/render.mjs';
import { drawClasses, drawSequence } from './draw-uml.mjs';
import { parseVisual, VisualValidationError } from './visual-source.mjs';
import { renderVisual } from './render-demo.mjs';

const source = readFileSync(new URL('./demo-flow.html', import.meta.url), 'utf8');
const native = {
  've-flow': `<ve-flow label="Public and private networks">
    <ve-node id="api" at="1 1" sub="Public" key>API</ve-node>
    <ve-region id="net" label="Private">
      <ve-node id="worker" at="2 1" new>Worker</ve-node>
      <ve-node id="db" at="3 1" shape="db">Postgres<small>Primary</small></ve-node>
    </ve-region>
    <ve-edge from="api" to="worker" label="Queue" async/>
    <ve-edge from="worker" to="db" label="Write" hot/>
  </ve-flow>`,
  've-bars': '<ve-bars label="Latency" unit="ms" max="10"><ve-bar value="1.5" hot>Hit</ve-bar><ve-bar value="9">Miss</ve-bar></ve-bars>',
  've-waffle': '<ve-waffle label="Cache hits" value="94" note="6 misses"/>',
  've-stack': '<ve-stack label="Reads" unit="k"><ve-bar value="94">Redis</ve-bar><ve-bar value="6" hot>Postgres</ve-bar></ve-stack>',
};

const uml = {
  've-sequence': `<ve-sequence label="Read the profile">
    <ve-participant id="client">Client</ve-participant>
    <ve-participant id="api">API</ve-participant>
    <ve-participant id="redis">Redis</ve-participant>
    <ve-message from="client" to="api">GET /profile</ve-message>
    <ve-message from="api" to="redis">Read key</ve-message>
    <ve-message from="api" to="client" kind="return">HTTP 200</ve-message>
  </ve-sequence>`,
  've-classes': `<ve-classes label="Sink implementations">
    <ve-interface id="sink" name="Sink"><ve-method>send(event)</ve-method></ve-interface>
    <ve-class id="http" name="HttpSink" implements="sink"/>
    <ve-class id="redis" name="RedisSink" implements="sink"/>
    <ve-class id="retry" name="RetryingSink" extends="http"/>
  </ve-classes>`,
};

test('rejects executable markup, unknown attributes, and invalid geometry or relationships', () => {
  const invalid = [
    source.replace('<ve-flow ', '<ve-flow auto '),
    source.replace('</ve-flow>', '<script type="text/plain" model>bad</script></ve-flow>'),
    source.replace('>Redis<', '><img src="file:///private.txt"/><'),
    source.replace('id="adx"', 'id="adx" onclick="bad"'),
    source.replace('at="2 2"', 'at="4 2"'),
    source.replace('to="adx"', 'to="missing"'),
    native['ve-flow'].replace('id="net"', 'id="db"'),
    native['ve-flow'].replace(' async', ' data-s="1"'),
    native['ve-flow'].replace('<small>', '<small data-if="x">'),
    source + ' '.repeat(4096),
  ];

  for (const candidate of invalid) {
    assert.throws(() => parseVisual(candidate), VisualValidationError);
  }
});

test('rebuilds encoded text as literal text, never as markup', () => {
  const flow = parseVisual(source.replace('>Redis<', '>&lt;test&gt;<'));
  assert.match(flow.html, />&lt;test&gt;<\/ve-node>/);
  assert.doesNotMatch(flow.html, /<test>/);
});

test('accepts a descriptive figure label longer than 100 characters', () => {
  const title = 'Rich Explainer owns the inline pipeline. Visual Explainer draws the existing figures. Drawing sequences and classes is proposed.';
  const flow = parseVisual(source.replace(/(<ve-flow label=")[^"]+/, '$1' + title));

  assert.equal(flow.title, title);
});

test('rejects invalid charts, unsupported formats and mixed figures before Chrome', () => {
  const bars = native['ve-bars'];
  const invalid = [
    bars.replace('max="10"', 'max="8"'),
    bars.replace('value="9"', 'value="-1"'),
    bars.replace('>Miss<', '>Label too long<'),
    bars.replace('>Miss<', '><b>Miss</b><'),
    native['ve-waffle'].replace('94', '101'),
    native['ve-waffle'].replace('94', '2.5'),
    native['ve-stack'].replace('94', '0').replace('6', '0'),
    native['ve-stack'].replace(' hot', ' style="color:red"'),
    '<ve-line label="Unsupported"></ve-line>',
    bars + native['ve-waffle'],
  ];

  for (const candidate of invalid) {
    assert.throws(() => parseVisual(candidate), VisualValidationError);
  }
});

test('keeps region, database, subtitles and static flow styles in the compiled kit output', () => {
  const flow = parseVisual(native['ve-flow']);
  const { html, errors } = renderPage(`<html><head><link rel="stylesheet" data-ve-kit></head><body>${flow.html}</body></html>`, { models: false });

  assert.deepEqual(errors, []);
  assert.match(html, /class="ve-bnd"/);
  assert.match(html, /class="sh lid"/);
  assert.match(html, />Primary<\/text>/);
  assert.match(html, /class="ve-e is-async"/);
  assert.match(html, /class="ve-e is-hot"/);
});

test('rejects unsafe and unsupported UML markup or references before Chrome', () => {
  const sequence = uml['ve-sequence'];
  const classes = uml['ve-classes'];
  const invalid = [
    sequence.replace('to="api"', 'to="missing"'),
    sequence.replace('to="api"', 'to="client"'),
    sequence.replace('kind="return"', 'kind="async"'),
    sequence.replace('>HTTP 200<', '><img src="file:///private.txt"/><'),
    classes.replace('implements="sink"', 'implements="retry"'),
    classes.replace('implements="sink"', 'extends="sink"'),
    classes.replace('implements="sink"', 'extends="retry"'),
    classes.replace('name="Sink"', 'name="Sink" style="color:red"'),
    classes.replace('id="retry"', 'id="redis"'),
  ];

  for (const candidate of invalid) {
    assert.throws(() => parseVisual(candidate), VisualValidationError);
  }
});

test('reports actionable validation errors without echoing visual input', () => {
  const sequence = uml['ve-sequence'];
  const message = '<ve-message from="client" to="api">Repeat</ve-message>';
  const invalid = [
    [source.replace('to="adx"', 'to="private-component"'), 'A flow arrow references an unknown node.'],
    [sequence.replace('</ve-sequence>', message.repeat(6) + '</ve-sequence>'), 'A sequence needs 1–8 messages.'],
    [source.replace('<ve-flow ', '<ve-flow secret="private-value" '), 'Unsupported or malformed visual.'],
  ];

  for (const [candidate, expected] of invalid) {
    assert.throws(() => parseVisual(candidate), { message: expected });
  }
});

test('draws sequence messages in order, with the return arrow reversed and dashed', () => {
  const markup = uml['ve-sequence'].replace('Read key', 'Read &lt;key&gt;');
  const svg = drawSequence(parseVisual(markup));
  const arrows = [...svg.matchAll(/<path class="(uml-line(?: uml-dashed)?)" d="M(\d+) (\d+)H(\d+)" marker-end="url\(#rich-(call|reply)\)"\/>/g)];
  const [call, lookup, reply] = arrows;

  assert.equal(arrows.length, 3);
  assert.ok(+call[3] < +lookup[3] && +lookup[3] < +reply[3]);
  assert.deepEqual([reply[2], reply[4]], [call[4], call[2]]);
  assert.equal(reply[1], 'uml-line uml-dashed');
  assert.equal(reply[5], 'reply');
  assert.match(svg, />Read &lt;key&gt;<\/text>/);
});

test('draws class implementations and inheritance with distinct connectors', () => {
  const svg = drawClasses(parseVisual(uml['ve-classes']));

  assert.match(svg, />«interface»<\/text>/);
  assert.match(svg, />send\(event\)<\/text>/);
  assert.match(svg, /class="uml-line uml-dashed" d="M[\d.]+ \d+V\d+" marker-end="url\(#rich-inherits\)"/);
  assert.match(svg, /class="uml-line" d="M[\d.]+ \d+V\d+" marker-end="url\(#rich-inherits\)"/);
});

test('captures all six figure types as cropped PNGs', async (t) => {
  for (const [kind, markup] of Object.entries({ ...native, ...uml })) {
    await t.test(kind, async () => {
      const visual = parseVisual(markup);
      assert.equal(visual.kind, kind);
      const png = Buffer.from(await renderVisual(visual), 'base64');

      assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
      assert.ok(png.readUInt32BE(16) > 250);
      assert.ok(png.readUInt32BE(16) < 1260);
      assert.ok(png.readUInt32BE(20) < 540);
    });
  }
});
