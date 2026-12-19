'use strict';

const normalize = require('./voice');
const repo = require('./search.repository');

function extract({ text, codes }) {
  const terms = new Set();
  const add = value => {
    const term = normalize(value);
    if (/^[a-z0-9][a-z0-9 ./\-]{2,63}$/i.test(term) && !term.includes('://')) terms.add(term.toUpperCase());
  };
  for (const code of codes) if (/^[a-z0-9][a-z0-9./ -]{2,63}$/i.test(code)) add(code);
  const clean = text.toUpperCase().replace(/[–—−]/g, '-').replace(/×/g, 'X')
    .replace(/(\d),(\d)/g, '$1.$2').replace(/[ \t]*([-/.])[ \t]*/g, '$1')
    .replace(/(\d)[ \t]*([XR])[ \t]*(?=\d)/g, '$1$2');
  for (const line of clean.split(/\r?\n/)) {
    const label = line.trim();
    if (/\d/.test(label)) add(label);
    for (const token of label.match(/[A-Z0-9]+(?:[./-][A-Z0-9]+)*/g) || []) {
      if (/\d/.test(token)) add(token);
    }
  }
  for (const size of clean.match(/\d{3}X\d{2,3}(?:\.\d+)?X\d{2,3}|\d{3}\/\d{2,3}R\d{2}|\d{1,2}(?:\.\d+)?-\d{2}\.\d+/g) || []) add(size);
  for (const word of clean.match(/\b[A-Z]{3,24}\b/g) || []) add(word);
  return [...terms].slice(0, 8);
}

async function match(output) {
  const extracted_terms = extract(output);
  const products = new Map();
  for (const query of extracted_terms) {
    const { items } = await repo.searchRankedProducts({ query, page: 1, pageSize: 10 });
    for (const item of items) {
      if (!products.has(item.id) || products.get(item.id).rank_tier > item.rank_tier) products.set(item.id, item);
    }
  }
  const items = [...products.values()].sort((a, b) => a.rank_tier - b.rank_tier).slice(0, 20);
  const status = items.length ? 'MATCHED' : extracted_terms.length ? 'NO_MATCH' : 'NO_TEXT';
  return { status, items, extracted_terms, manual_search: !items.length };
}

module.exports = { extract, match };
