import { esc } from 'visual-explainer/plugins/visual-explainer/kit/html.mjs';

const pad = 12;
const lineHeight = 17;

function wrap(text, columns) {
  const lines = [];
  let line = '';
  let width = 0;

  for (const word of text.split(/\s+/)) {
    const wordWidth = [...word].reduce((sum, char) => sum + glyphWidth(char), 0);
    if (line && width + 1 + wordWidth > columns) {
      lines.push(line);
      line = '';
      width = 0;
    }

    if (line) {
      line += ' ';
      width += 1;
    }

    for (const char of word) {
      const size = glyphWidth(char);
      if (width + size > columns) {
        lines.push(line);
        line = '';
        width = 0;
      }

      line += char;
      width += size;
    }
  }

  lines.push(line);
  return lines;
}

function glyphWidth(char) {
  return char.codePointAt(0) >= 0x2e80 ? 2 : 1;
}

function textLines(lines, x, y, { anchor = 'middle', style = 'uml-detail' } = {}) {
  return lines.map((line, i) => `<text class="${style}" x="${x}" y="${y + i * lineHeight}" text-anchor="${anchor}">${esc(line)}</text>`).join('');
}

function svg(title, width, height, defs, content) {
  return `<svg class="rich-uml" role="img" aria-label="${esc(title)}" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><defs>${defs}</defs>${content}</svg>`;
}

export function drawSequence({ title, data: { participants, messages } }) {
  const pitch = 156;
  const boxWidth = 136;
  const columns = new Map([...participants].map(([id, name], i) => [id, {
    x: pad + boxWidth / 2 + i * pitch,
    lines: wrap(name, 15),
  }]));
  const boxHeight = Math.max(...[...columns.values()].map(({ lines }) => lines.length)) * lineHeight + 20;
  const boxBottom = pad + boxHeight;
  let nextY = boxBottom + 23;

  const arrows = messages.map(({ from, to, reply, text }) => {
    const start = columns.get(from).x;
    const end = columns.get(to).x;
    const lines = wrap(text, 18);
    const labelY = nextY;
    const arrowY = labelY + (lines.length - 1) * lineHeight + 8;
    const marker = reply ? 'rich-reply' : 'rich-call';
    nextY = arrowY + 28;

    return textLines(lines, (start + end) / 2, labelY) +
      `<path class="uml-line${reply ? ' uml-dashed' : ''}" d="M${start} ${arrowY}H${end}" marker-end="url(#${marker})"/>`;
  }).join('');

  const heads = [...columns.values()].map(({ x, lines }) =>
    `<path class="uml-line uml-dashed uml-life" d="M${x} ${boxBottom}V${nextY - 5}"/>` +
    `<rect class="uml-box" x="${x - boxWidth / 2}" y="${pad}" width="${boxWidth}" height="${boxHeight}" rx="6"/>` +
    textLines(lines, x, pad + 20 + (boxHeight - 20 - lines.length * lineHeight) / 2, { style: 'uml-name' })
  ).join('');

  const defs = '<marker id="rich-call" markerUnits="userSpaceOnUse" markerWidth="10" markerHeight="10" refX="9" refY="5" orient="auto"><path class="uml-arrow" d="M0 0L10 5 0 10Z"/></marker>' +
    '<marker id="rich-reply" markerUnits="userSpaceOnUse" markerWidth="10" markerHeight="10" refX="9" refY="5" orient="auto"><path class="uml-line" d="M1 1L9 5 1 9"/></marker>';
  return svg(title, pad * 2 + boxWidth + (columns.size - 1) * pitch, nextY + 4, defs, heads + arrows);
}

export function drawClasses({ title, data: { types } }) {
  const boxWidth = 136;
  const gap = 18;
  const rowGap = 44;
  const boxes = new Map([...types].map(([id, type]) => [id, { ...type, children: [] }]));
  const roots = [];

  for (const box of boxes.values()) {
    if (box.parent === undefined) {
      roots.push(box);
    } else {
      boxes.get(box.parent).children.push(box);
    }
  }

  const rows = [];
  let leaves = 0;

  function place(box, depth) {
    for (const child of box.children) {
      place(child, depth + 1);
    }

    const first = box.children[0];
    const last = box.children.at(-1);
    if (first) {
      box.x = (first.x + last.x) / 2;
    } else {
      box.x = pad + boxWidth / 2 + leaves * (boxWidth + gap);
      leaves += 1;
    }

    box.names = wrap(box.name, 15);
    box.memberLines = box.methods.flatMap((method) => wrap(method, 16));
    box.header = 15 + box.names.length * lineHeight + (box.isInterface ? lineHeight : 0);
    box.height = box.header + (box.memberLines.length ? 9 + box.memberLines.length * lineHeight : 0);
    (rows[depth] ??= []).push(box);
  }

  for (const root of roots) {
    place(root, 0);
  }

  let bottom = pad;
  for (const row of rows) {
    for (const box of row) {
      box.y = bottom;
    }

    bottom += Math.max(...row.map(({ height }) => height)) + rowGap;
  }

  const edges = [...boxes.values()].filter(({ children }) => children.length).map((parent) => {
    const { children } = parent;
    const busY = children[0].y - rowGap / 2;
    const left = children[0].x;
    const right = children.at(-1).x;
    const style = parent.isInterface ? 'uml-line uml-dashed' : 'uml-line';
    const stems = children.map((child) => `M${child.x} ${child.y}V${busY}`).join(' ');
    const bus = left === right ? '' : ` M${left} ${busY}H${right}`;
    return `<path class="${style}" d="${stems}${bus}"/>` +
      `<path class="${style}" d="M${parent.x} ${busY}V${parent.y + parent.height}" marker-end="url(#rich-inherits)"/>`;
  }).join('');

  const nodes = [...boxes.values()].map(({ x, y, height, header, names, memberLines, isInterface }) => {
    const left = x - boxWidth / 2;
    const badge = isInterface ? textLines(['«interface»'], x, y + 15) : '';
    const methods = memberLines.length ? `<path class="uml-line" d="M${left} ${y + header}h${boxWidth}"/>` +
      textLines(memberLines, left + 6, y + header + 16, { anchor: 'start' }) : '';

    return `<rect class="uml-box${isInterface ? ' uml-interface' : ''}" x="${left}" y="${y}" width="${boxWidth}" height="${height}" rx="6"/>` +
      badge + textLines(names, x, y + 20 + (isInterface ? lineHeight - 3 : 0), { style: 'uml-name' }) + methods;
  }).join('');

  const defs = '<marker id="rich-inherits" markerUnits="userSpaceOnUse" markerWidth="14" markerHeight="14" refX="13" refY="7" orient="auto"><path class="uml-triangle" d="M1 1L13 7 1 13Z"/></marker>';
  return svg(title, pad * 2 + leaves * boxWidth + (leaves - 1) * gap, bottom - rowGap + pad, defs, edges + nodes);
}
