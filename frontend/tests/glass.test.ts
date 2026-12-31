import assert from 'node:assert/strict';
import { test } from 'node:test';
import { coverUrl, generatedHue, tintOf, trackTint } from '../src/utils/cover.ts';
import { displacementMap } from '../src/utils/refraction.ts';

test('the tint follows the hue of a cover, and greys stay grey', () => {
  const red = tintOf('#c02020');
  assert.ok(red.hue > 15 && red.hue < 40, `red is at ${red.hue}`);
  const blue = tintOf('#2040c0');
  assert.ok(blue.hue > 250 && blue.hue < 280, `blue is at ${blue.hue}`);
  assert.ok(tintOf('#808080').chroma < 0.001);
  assert.ok(tintOf('#0000ff').chroma <= 0.16, 'loud covers are toned down');
});

test('songs without a cover get a colour of their own, shared within an album', () => {
  const [one, two] = ['One', 'Two'].map((title) => ({ id: 1, title, album: 'Same', coverColor: null }));
  assert.equal(coverUrl(one, 'small'), null);
  assert.equal(generatedHue(one), generatedHue(two));
  assert.notEqual(generatedHue({ title: 'One' }), generatedHue({ title: 'Two' }));
  assert.ok(trackTint(one).chroma > 0.05);
});

test('a cover is not reused for another song with the same ID', () => {
  const song = { id: 7, title: 'x', coverColor: '#123456' };
  assert.notEqual(coverUrl({ ...song, fileHash: 'aaa' }, 'large'), coverUrl({ ...song, fileHash: 'bbb' }, 'large'));
});

test('glass bends what is behind its rim inwards, and nothing in the middle', () => {
  const [width, height] = [120, 60];
  const map = displacementMap(width, height, 20);
  const at = (x: number, y: number) => [map[(y * width + x) * 4], map[(y * width + x) * 4 + 1]];
  assert.deepEqual(at(60, 30), [128, 128]);
  assert.ok(at(0, 30)[0] > 200 && at(119, 30)[0] < 60);
  assert.ok(at(60, 0)[1] > 200 && at(60, 59)[1] < 60);
});
