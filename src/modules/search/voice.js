'use strict';

const numbers = new Map('zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'
  .split(' ').map((word, index) => [word, index]));
for (const [index, word] of 'twenty thirty forty fifty sixty seventy eighty ninety'.split(' ').entries()) {
  numbers.set(word, (index + 2) * 10);
}
const separators = new Map(Object.entries({
  dash: '-', hyphen: '-', minus: '-', slash: '/', point: '.', dot: '.', decimal: '.',
  by: 'X', times: 'X', cross: 'X', x: 'X', r: 'R', radial: 'R', oh: '0',
}));

// Only rewrite a whole measurement or identifier. Ordinary speech keeps its original wording.
function normalizeQuery(raw) {
  if (typeof raw !== 'string') return '';
  const original = raw.trim().replace(/\s+/g, ' ');
  if (!original || original.length > 100) return original;
  const source = original.toLowerCase().replace(/^(?:tyre size|tire size|track size|size|product (?:id|code)|pid) /, '')
    .replace(/[–—−]/g, '-').replace(/(\d),(\d)/g, '$1.$2')
    .replace(/\b(twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)-(?=one\b|two\b|three\b|four\b|five\b|six\b|seven\b|eight\b|nine\b)/g, '$1 ')
    .replace(/([-./])/g, ' $1 ').trim();
  const tokens = source.split(/\s+/);
  const parts = [];
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    if (!numbers.has(token)) {
      parts.push(separators.get(token) || token.toUpperCase());
      continue;
    }
    let n = numbers.get(token);
    if (n > 0 && n < 10 && tokens[i + 1] === 'hundred') {
      n *= 100;
      i++;
      if (tokens[i + 1] === 'and') i++;
      if (numbers.has(tokens[i + 1])) n += numbers.get(tokens[++i]);
    }
    const next = numbers.get(tokens[i + 1]);
    if (n % 100 >= 20 && n % 10 === 0 && next > 0 && next < 10) {
      n += next;
      i++;
    }
    parts.push(String(n));
  }
  // A pair of measurements ending in a fractional rim size supplies the missing dash.
  const pair = parts.join(' ').match(/^(\d{1,2}) (\d{2}) \. (\d)$/);
  if (pair) return pair[1] + '-' + pair[2] + '.' + pair[3];
  const compact = parts.join('');
  if (/^\d{1,2}(?:\.\d{1,2})?-\d{1,2}(?:\.\d{1,2})?$/.test(compact) ||
      /^\d{3}\/\d{2,3}R\d{2}(?:\.\d)?$/.test(compact) ||
      /^\d{3}X\d{2,3}(?:\.\d+)?X\d{2,3}$/.test(compact)) return compact;
  // Spoken catalogue codes need a letter prefix and explicit field boundaries.
  if (/^[A-Z]{2,5}\d{0,4}-(?:[A-Z]\d+-)?\d{1,4}[-X]\d[\d.XR]*$/.test(compact)) return compact;
  return original;
}

module.exports = normalizeQuery;
