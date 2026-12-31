import { decode, esc, parseHtml } from '../visual-explainer/plugins/visual-explainer/kit/html.mjs';

const idPattern = /^[a-z][a-z0-9_-]{0,23}$/;
const controls = /[\x00-\x1f\x7f-\x9f\u2028-\u202e\u2066-\u2069]/;

function requireFlow(condition) {
  if (!condition) {
    throw new Error('Unsupported or malformed visual flow.');
  }
}

function elements(parent) {
  requireFlow(parent.children.every((child) => child.name || !child.text.trim()));
  return parent.children.filter((child) => child.name);
}

function onlyAttributes(element, allowed) {
  requireFlow(Object.keys(element.attrs).every((key) => allowed.includes(key)));
}

function label(value, maxLength) {
  const text = value?.trim();
  requireFlow(text && text.length <= maxLength && !controls.test(text));
  return text;
}

export function parseFlow(source) {
  requireFlow(typeof source === 'string' && source.length <= 4_096);

  const doc = parseHtml(source);
  const [flow, extra] = elements(doc);
  requireFlow(!extra && !doc.strays.length && flow?.name === 've-flow' && flow.closeRaw);
  onlyAttributes(flow, ['label']);

  const title = label(flow.attrs.label, 100);
  const nodes = new Set();
  const positions = new Set();
  const edges = [];
  const markup = [];

  for (const child of elements(flow)) {
    const attrs = child.attrs;
    if (child.name === 've-node') {
      onlyAttributes(child, ['id', 'at', 'key']);
      requireFlow(child.closeRaw && idPattern.test(attrs.id ?? '') && !nodes.has(attrs.id));
      requireFlow(/^[12] (?:[12](?:\.5)?|3)$/.test(attrs.at ?? '') && !positions.has(attrs.at));
      requireFlow(attrs.key === undefined || attrs.key === '');
      requireFlow(child.children.every((part) => !part.name && !part.comment));

      const text = label(decode(child.children.map((part) => part.text).join('')), 18);
      nodes.add(attrs.id);
      positions.add(attrs.at);
      markup.push(`<ve-node id="${attrs.id}" at="${attrs.at}"${attrs.key === '' ? ' key' : ''}>${esc(text)}</ve-node>`);
    } else {
      requireFlow(child.name === 've-edge' && (child.selfClose || child.closeRaw) && !elements(child).length);
      onlyAttributes(child, ['from', 'to', 'label']);
      requireFlow(idPattern.test(attrs.from ?? '') && idPattern.test(attrs.to ?? '') && attrs.from !== attrs.to);

      const edgeLabel = attrs.label === undefined ? '' : ` label="${esc(label(attrs.label, 12))}"`;
      edges.push([attrs.from, attrs.to]);
      markup.push(`<ve-edge from="${attrs.from}" to="${attrs.to}"${edgeLabel}/>`);
    }
  }

  requireFlow(nodes.size >= 2 && nodes.size <= 6 && edges.length >= 1 && edges.length <= 8);
  requireFlow(edges.every(([from, to]) => nodes.has(from) && nodes.has(to)));

  // Rebuild from the allowlist; never feed the original fragment to the kit or Chrome.
  return { title, html: `<ve-flow label="${esc(title)}">${markup.join('\n')}</ve-flow>` };
}
