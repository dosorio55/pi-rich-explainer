export function markVisual(markdown, marker, isStreaming = false) {
  if (!markdown.includes('```visual')) {
    return markdown;
  }

  const lines = markdown.match(/[^\n]*\n|[^\n]+$/g) ?? [];
  let opening;

  for (const [index, raw] of lines.entries()) {
    const line = raw.replace(/\r?\n$/, '');

    if (!opening) {
      const fence = /^ {0,3}(`{3,}(?!`)[^`]*|~{3,}.*)$/.exec(line)?.[1];
      if (fence) {
        const delimiter = /^(`+|~+)/.exec(fence)[0];
        opening = { index, delimiter, visual: /^```visual[ \t]*$/.test(line) };
      }
      continue;
    }

    const closer = /^ {0,3}(`+|~+)[ \t]*$/.exec(line)?.[1];
    if (!closer || closer[0] !== opening.delimiter[0] || closer.length < opening.delimiter.length) {
      continue;
    }

    if (opening.visual && (!isStreaming || raw.endsWith('\n'))) {
      lines[opening.index] = lines[opening.index].replace('```visual', '```' + marker);
      return lines.join('');
    }

    opening = undefined;
  }

  return markdown;
}
