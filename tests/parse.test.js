/*
 * Parser fixture tests. Run with: node tests/parse.test.js
 */
'use strict';

const assert = require('node:assert');
const { parseCardText } = require('../js/scan.js');

const CARD_ONE = `
(1:24 - 9Ou
€ 6 a0)
Your audio twin is close to
Buenos Aires,
Argentina

Age Star sign
21 Scorpio
Usually listens Joined Spotify
Late night March 2019
Next
NV; Share this story
`;

const CARD_TWO = `
My Audio Twin
Located close to:
Athens, Greece
Age Star sign
36 Capricorn
Usually listens Joined Spotify
Afternoon March 2024
4 - - be.
=> SPOTIFY.COM/WRAPPED
`;

const expectedOne = {
  location: 'Buenos Aires, Argentina',
  age: '21',
  star_sign: 'Scorpio',
  listens: 'Late night',
  joined: 'March 2019'
};

const expectedTwo = {
  location: 'Athens, Greece',
  age: '36',
  star_sign: 'Capricorn',
  listens: 'Afternoon',
  joined: 'March 2024'
};

function check(name, raw, expected) {
  const actual = parseCardText(raw);
  assert.deepStrictEqual(actual, expected, name + ' did not parse correctly:\n' + JSON.stringify(actual, null, 2));
  console.log('PASS ' + name);
}

check('card 1 (in-app screenshot)', CARD_ONE, expectedOne);
check('card 2 (shared story)', CARD_TWO, expectedTwo);
check('empty input does not throw', '', {
  location: '', age: '', star_sign: '', listens: '', joined: ''
});

/* One wrong OCR character in the month and the star sign should still parse. */
check('one wrong character in month and sign', `
close to
Lisbon, Portugal
Age Star sign
29 Seorpio
Usually listens Joined Spotify
Night Maroh 2020
`, {
  location: 'Lisbon, Portugal',
  age: '29',
  star_sign: 'Scorpio',
  listens: 'Night',
  joined: 'March 2020'
});

/* Out-of-range ages should not sneak through. */
const lowAge = parseCardText(`
close to
Lima, Peru
Age Star sign
9 Leo
Usually listens Joined Spotify
Morning January 2018
`);
assert.strictEqual(lowAge.age, '');
assert.strictEqual(lowAge.star_sign, 'Leo');
console.log('PASS age range guard');

console.log('\nAll parser tests passed.');
