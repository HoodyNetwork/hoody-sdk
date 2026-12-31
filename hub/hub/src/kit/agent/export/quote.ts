const escape = (s: string) => s.replace(/<(?=[A-Za-z/!?])/g, '&lt;')
  .replace(/!(?=\[)/g, '&#33;').replace(/\](?=[([:])/g, '&#93;');

// A mismatched delimiter anywhere makes the whole message uncertain.
function prose(lines: string[]) {
  const out: string[] = [];
  let fence = '', nested = false;
  for (const line of lines) {
    if (fence) {
      const close = /^ {0,3}(`+|~+)[ \t]*$/.exec(line)?.[1];
      if (close && close[0] === fence[0] && close.length >= fence.length) fence = '';
      out.push(line);
      continue;
    }
    if (/^\s*(?:>|(?:[*+-]|\d+[.)])(?:\s|$))/.test(line)) nested = true;
    const open = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line);
    if (open) {
      fence = open[1]!;
      if (fence[0] === '`' && open[2]!.includes('`')) return null;
      if (nested && line.startsWith(' ')) return null;
      nested = false;
      out.push(escape(line));
      continue;
    }
    if (/`{3}|~{3}/.test(line)) return null;
    if (!line.includes('`')) {
      out.push(escape(line));
      continue;
    }
    // Escaped marks, indented blocks, link definitions and table cells can change span boundaries.
    if (/\\`|^\s*\[.*\]:|^(?: {4}|\t)|\|/.test(line)) return null;
    const pieces: string[] = [];
    let start = 0, mark = '';
    for (const match of line.matchAll(/`+/g)) {
      if (!mark) {
        pieces.push(escape(line.slice(start, match.index)));
        start = match.index;
        mark = match[0];
      } else if (mark === match[0]) {
        const end = match.index + mark.length;
        pieces.push(line.slice(start, end));
        mark = '';
        start = end;
      } else return null;
    }
    if (mark) return null;
    pieces.push(escape(line.slice(start)));
    out.push(pieces.join(''));
  }
  return fence ? null : out;
}

export function quote(s: string) {
  const lines = s.replace(/\r\n?/g, '\n').split('\n');
  return (prose(lines) ?? lines.map(escape)).map(line => line ? '> ' + line : '>').join('\n');
}

export function code(s: string) {
  let length = 3;
  for (const match of s.matchAll(/`+/g)) length = Math.max(length, match[0].length + 1);
  const fence = '`'.repeat(length);
  return fence + '\n' + s + (s.endsWith('\n') ? '' : '\n') + fence;
}
