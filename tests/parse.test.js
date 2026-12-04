/*
 * Parser fixture tests. Run with: node tests/parse.test.js
 */
'use strict';

const assert = require('node:assert');
const { parseCardText, parseConnectionText } = require('../js/scan.js');

/* Card 1 fixtures from AGENTS.md */

const CARD_ONE_IN_APP = `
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

const CARD_ONE_SHARED = `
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

/* Card 2 fixtures from AGENTS.md */

const CARD_TWO_IN_APP = `
1:24 ° "9700
< 1], at that time... - Koshun Nakao .4))
How yow're connected
You two hop from Radiohead to Koshun Nakao
without missing a beat. 10 of your top artists are the
same. And you each played Last of a Dying Breed by
Joji more than 3 times. Parallel lives.
Next ee "
NV; Share this story
`;

const CARD_TWO_SHARED = `
How We're Connected
We both jump from ZAYN to Azooz without missing a
beat.
17 of our top artists are the same. We both have Soft pop
asa top genre.
=) SPOTIFY.COM/WRAPPED
`;

function check(name, actual, expected) {
  assert.deepStrictEqual(actual, expected, name + ' did not match');
  console.log('PASS ' + name);
}

check('card 1 in-app', parseCardText(CARD_ONE_IN_APP), {
  location: 'Buenos Aires, Argentina',
  age: '21',
  star_sign: 'Scorpio',
  listens: 'Late night',
  joined: 'March 2019'
});

check('card 1 shared', parseCardText(CARD_ONE_SHARED), {
  location: 'Athens, Greece',
  age: '36',
  star_sign: 'Capricorn',
  listens: 'Afternoon',
  joined: 'March 2024'
});

check('card 2 in-app', parseConnectionText(CARD_TWO_IN_APP), {
  artist_1: 'Radiohead',
  artist_2: 'Koshun Nakao',
  shared_count: '10',
  shared_song: 'Last of a Dying Breed',
  shared_song_artist: 'Joji',
  shared_song_plays: '3',
  shared_genre: ''
});

check('card 2 shared', parseConnectionText(CARD_TWO_SHARED), {
  artist_1: 'ZAYN',
  artist_2: 'Azooz',
  shared_count: '17',
  shared_song: '',
  shared_song_artist: '',
  shared_song_plays: '',
  shared_genre: 'Soft pop'
});

/* Defensive: never throw, return empty strings. */
check('empty card 1', parseCardText('   \n  \n'), {
  location: '', age: '', star_sign: '', listens: '', joined: ''
});
check('empty card 2', parseConnectionText(''), {
  artist_1: '', artist_2: '', shared_count: '', shared_song: '',
  shared_song_artist: '', shared_song_plays: '', shared_genre: ''
});

/* One-wrong-character tolerance on the important words. */
const typo = parseCardText('Located close to: Berlin, Germany\nAge Star sign\n24 Tauruz\nUsually listens Joined Spotify\nMorning Januarry 2021');
assert.strictEqual(typo.star_sign, 'Taurus');
assert.strictEqual(typo.joined, 'January 2021');
console.log('PASS one wrong character in month and sign');

const lowAge = parseCardText('Age Star sign\n9 Leo\nUsually listens Joined Spotify\nMorning March 2020');
assert.strictEqual(lowAge.age, '');
assert.strictEqual(lowAge.star_sign, 'Leo');
console.log('PASS age range guard');

console.log('\nAll parser tests passed.');
