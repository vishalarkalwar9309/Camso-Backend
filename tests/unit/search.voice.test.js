'use strict';

const normalize = require('../../src/modules/search/voice');

const { products } = require('../../scripts/data/camso_catalogue_seed.json');

test.each(products.map(product => product.pid))('preserves catalogue identifier %s', pid => {
  expect(normalize(pid)).toBe(pid);
});

test.each([
  ['four hundred by eighty-six by fifty-two', '400X86X52'],
  ['ten sixteen point five', '10-16.5'],
  ['tire size twelve dash sixteen dot five', '12-16.5'],
  ['10 – 16,5', '10-16.5'],
  ['four hundred and sixty slash seventy radial twenty four', '460/70R24'],
  ['four zero zero by eighty six times fifty two', '400X86X52'],
  ['300 x 52 point five x 84', '300X52.5X84'],
  ['s k s dash s one dash ten dash sixteen point five', 'SKS-S1-10-16.5'],
  ['M H seven oh one dash 460 dash 70 R 24', 'MH701-460-70R24'],
  ['  heavy   duty  tyres  ', 'heavy duty tyres'],
  ['SKS S1', 'SKS S1'],
  ['ten sixteen', 'ten sixteen'],
  ['twenty five', 'twenty five'],
  ['one by one', 'one by one'],
  ['ten point five', 'ten point five'],
  ['forklift 10-16.5', 'forklift 10-16.5'],
])('normalizes %s conservatively', (input, expected) => expect(normalize(input)).toBe(expected));
