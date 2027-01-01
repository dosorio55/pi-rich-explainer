import { decode, esc, parseHtml } from 'visual-explainer/plugins/visual-explainer/kit/html.mjs';

const idPattern = /^[a-z][a-z0-9_-]{0,23}$/;
const controls = /[\x00-\x1f\x7f-\x9f\u2028-\u202e\u2066-\u2069]/;
const flowFlags = ['key', 'hot', 'async', 'new', 'gone', 'breaks', 'may-break', 'bug-path'];

export class VisualValidationError extends Error {}

function requireVisual(condition, message = 'Unsupported or malformed visual.') {
  if (!condition) {
    throw new VisualValidationError(message);
  }
}

function elements(parent) {
  requireVisual(parent.children.every((child) => child.name || !child.text.trim()));
  return parent.children.filter((child) => child.name);
}

function onlyAttributes(element, allowed) {
  requireVisual(Object.keys(element.attrs).every((key) => allowed.includes(key)));
}

function label(value, maxLength = Infinity) {
  const text = value?.trim();
  requireVisual(text && text.length <= maxLength && !controls.test(text));
  return text;
}

function textOf(parts, maxLength) {
  requireVisual(parts.every((part) => !part.name && !part.comment));
  return label(decode(parts.map((part) => part.text).join('')), maxLength);
}

function attr(name, value) {
  return ` ${name}="${esc(value)}"`;
}

function optionalLabel(attrs, name, maxLength) {
  return Object.hasOwn(attrs, name) ? attr(name, label(attrs[name], maxLength)) : '';
}

function flags(attrs, names) {
  return names.filter((name) => Object.hasOwn(attrs, name)).map((name) => {
    requireVisual(attrs[name] === '');
    return ` ${name}`;
  }).join('');
}

function flowMarkup(flow) {
  onlyAttributes(flow, ['label']);
  const ids = new Set();
  const nodes = new Set();
  const positions = new Set();
  const edges = [];

  function registerId(id) {
    requireVisual(idPattern.test(id ?? '') && !ids.has(id));
    ids.add(id);
  }

  function nodeMarkup(node) {
    const { attrs } = node;
    requireVisual(node.name === 've-node' && node.closeRaw);
    onlyAttributes(node, ['id', 'at', 'sub', 'shape', ...flowFlags]);
    registerId(attrs.id);
    requireVisual(/^(?:[12](?:\.5)?|3) (?:[12](?:\.5)?|3)$/.test(attrs.at ?? '') && !positions.has(attrs.at));
    requireVisual(attrs.shape === undefined || attrs.shape === 'db');

    const parts = node.children.filter((part) => part.name === 'small');
    const [small] = parts;
    requireVisual(parts.length <= 1 && (!small || (small.closeRaw && attrs.sub === undefined)));

    const title = textOf(node.children.filter((part) => part.name !== 'small'), 18);
    const sub = optionalLabel(attrs, 'sub', 16);
    const shape = attrs.shape ? ' shape="db"' : '';
    let subtitle = '';
    if (small) {
      onlyAttributes(small, []);
      subtitle = `<small>${esc(textOf(small.children, 16))}</small>`;
    }

    nodes.add(attrs.id);
    positions.add(attrs.at);
    return `<ve-node id="${attrs.id}" at="${attrs.at}"${shape}${sub}${flags(attrs, flowFlags)}>${esc(title)}${subtitle}</ve-node>`;
  }

  const markup = elements(flow).map((child) => {
    const { attrs } = child;
    if (child.name === 've-node') {
      return nodeMarkup(child);
    }

    if (child.name === 've-region') {
      requireVisual(child.closeRaw);
      onlyAttributes(child, ['id', 'label']);
      registerId(attrs.id);
      const members = elements(child);
      requireVisual(members.length);
      return `<ve-region id="${attrs.id}"${optionalLabel(attrs, 'label', 14)}>${members.map(nodeMarkup).join('\n')}</ve-region>`;
    }

    requireVisual(child.name === 've-edge' && (child.selfClose || child.closeRaw) && !elements(child).length);
    onlyAttributes(child, ['from', 'to', 'label', ...flowFlags]);
    requireVisual(idPattern.test(attrs.from ?? '') && idPattern.test(attrs.to ?? '') && attrs.from !== attrs.to);
    edges.push([attrs.from, attrs.to]);
    return `<ve-edge from="${attrs.from}" to="${attrs.to}"${optionalLabel(attrs, 'label', 12)}${flags(attrs, flowFlags)}/>`;
  });

  requireVisual(nodes.size >= 1 && nodes.size <= 6 && edges.length <= 8, 'A flow needs 1–6 nodes and at most 8 arrows.');
  requireVisual(edges.every(([from, to]) => nodes.has(from) && nodes.has(to)), 'A flow arrow references an unknown node.');
  return markup.join('\n');
}

function decimal(value) {
  requireVisual(/^\d{1,8}(?:\.\d{1,4})?$/.test(value ?? ''));
  return Number(value);
}

function chartMarkup(chart) {
  const { attrs, name } = chart;
  const bars = name === 've-bars';
  onlyAttributes(chart, bars ? ['label', 'unit', 'max'] : ['label', 'unit']);
  const unit = optionalLabel(attrs, 'unit', 5);
  const sharedScale = attrs.max !== undefined;
  const max = sharedScale ? decimal(attrs.max) : Infinity;
  requireVisual(max > 0);

  const rows = elements(chart);
  requireVisual(rows.length >= 1 && rows.length <= 8, 'A bar or stacked chart needs 1–8 entries.');
  let total = 0;
  const markup = rows.map((row) => {
    requireVisual(row.name === 've-bar' && row.closeRaw);
    onlyAttributes(row, ['value', 'hot']);
    const raw = row.attrs.value;
    const value = decimal(raw);
    const title = textOf(row.children, sharedScale ? 9 : 18);
    const unitLength = attrs.unit?.trim().length ?? 0;
    requireVisual(value <= max && (!sharedScale || raw.length + unitLength + Number(unitLength > 1) <= 6));
    total += value;
    return `<ve-bar value="${raw}"${flags(row.attrs, ['hot'])}>${esc(title)}</ve-bar>`;
  });

  requireVisual(bars || total > 0);
  return { attrs: unit + (sharedScale ? attr('max', attrs.max) : ''), content: markup.join('\n') };
}

function sequenceData(figure) {
  const participants = new Map();
  const messages = [];

  for (const child of elements(figure)) {
    const { attrs } = child;
    requireVisual(child.closeRaw);

    if (child.name === 've-participant') {
      onlyAttributes(child, ['id']);
      requireVisual(!messages.length && idPattern.test(attrs.id ?? '') && !participants.has(attrs.id));
      participants.set(attrs.id, textOf(child.children, 24));
      continue;
    }

    requireVisual(child.name === 've-message');
    onlyAttributes(child, ['from', 'to', 'kind']);
    const { from, to, kind } = attrs;
    requireVisual(participants.has(from) && participants.has(to), 'A sequence message references an undeclared participant.');
    requireVisual(from !== to, 'Sequence messages cannot go from a participant to itself.');
    requireVisual(kind === undefined || kind === 'return');
    messages.push({ from, to, reply: kind === 'return', text: textOf(child.children, 56) });
  }

  requireVisual(participants.size >= 2 && participants.size <= 4, 'A sequence needs 2–4 participants.');
  requireVisual(messages.length >= 1 && messages.length <= 8, 'A sequence needs 1–8 messages.');
  return { participants, messages };
}

function classData(figure) {
  const types = new Map();

  for (const child of elements(figure)) {
    const { attrs } = child;
    const isInterface = child.name === 've-interface';
    requireVisual((isInterface || child.name === 've-class') && (child.closeRaw || child.selfClose));
    onlyAttributes(child, isInterface ? ['id', 'name'] : ['id', 'name', 'extends', 'implements']);
    requireVisual(idPattern.test(attrs.id ?? '') && !types.has(attrs.id));
    requireVisual(attrs.extends === undefined || attrs.implements === undefined);

    const members = elements(child);
    requireVisual(members.length <= 3);
    const methods = members.map((member) => {
      requireVisual(member.name === 've-method' && member.closeRaw);
      onlyAttributes(member, []);
      return textOf(member.children, 44);
    });
    types.set(attrs.id, {
      name: label(attrs.name, 24),
      isInterface,
      parent: attrs.implements ?? attrs.extends,
      implements: attrs.implements !== undefined,
      methods,
    });
  }

  requireVisual(types.size >= 1 && types.size <= 5, 'A class diagram needs 1–5 declarations.');
  for (const type of types.values()) {
    if (type.parent !== undefined) {
      requireVisual(types.get(type.parent)?.isInterface === type.implements);
    }
  }

  for (const id of types.keys()) {
    const seen = new Set([id]);
    for (let parent = types.get(id).parent; parent !== undefined; parent = types.get(parent).parent) {
      requireVisual(!seen.has(parent));
      seen.add(parent);
    }
  }

  return { types };
}

export function parseVisual(source) {
  requireVisual(typeof source === 'string');
  requireVisual(source.length <= 4_096, 'The visual block exceeds the 4,096-unit source limit.');
  const doc = parseHtml(source);
  const [figure, extra] = elements(doc);
  requireVisual(!extra && !doc.strays.length && figure);
  const { name, attrs } = figure;
  const title = label(attrs.label);

  if (name === 've-sequence' || name === 've-classes') {
    requireVisual(figure.closeRaw);
    onlyAttributes(figure, ['label']);
    const data = name === 've-sequence' ? sequenceData(figure) : classData(figure);
    return { title, kind: name, data };
  }

  let options = '';
  let content = '';

  if (name === 've-waffle') {
    onlyAttributes(figure, ['label', 'value', 'note']);
    requireVisual((figure.closeRaw || figure.selfClose) && !elements(figure).length);
    requireVisual(/^(?:100|[1-9]?[0-9])$/.test(attrs.value ?? ''), 'A waffle chart needs a whole percentage from 0 to 100.');
    options = attr('value', attrs.value) + optionalLabel(attrs, 'note', 12);
  } else {
    requireVisual(figure.closeRaw);
    if (name === 've-flow') {
      content = flowMarkup(figure);
    } else {
      requireVisual(name === 've-bars' || name === 've-stack');
      const chart = chartMarkup(figure);
      options = chart.attrs;
      content = chart.content;
    }
  }

  // Rebuild from the allowlist; never feed the original fragment to the kit or Chrome.
  return { title, kind: name, html: `<${name}${attr('label', title)}${options}>${content}</${name}>` };
}
