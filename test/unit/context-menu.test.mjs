// The memo row context menu: pure placement math for the in-panel menu.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { loadClient } from '../support/load-client.mjs';

const { hook } = await loadClient();
const { placeContextMenu } = hook;

const BOUNDS = { width: 600, height: 600 };
const MENU = { width: 180, height: 200 };

test('a menu that fits keeps the anchor coordinates', () => {
  assert.deepEqual(placeContextMenu({ x: 100, y: 120 }, MENU, BOUNDS), { left: 100, top: 120 });
});

test('a menu near the right edge is clamped inside the panel', () => {
  const placed = placeContextMenu({ x: 590, y: 120 }, MENU, BOUNDS);
  assert.equal(placed.left, 600 - 180 - 4);
  assert.equal(placed.top, 120);
});

test('a menu near the bottom edge flips above the anchor', () => {
  const placed = placeContextMenu({ x: 100, y: 500 }, MENU, BOUNDS);
  assert.equal(placed.top, 500 - 200 - 4);
});

test('a menu that cannot fit below or above is clamped to the top margin', () => {
  const placed = placeContextMenu({ x: 100, y: 20 }, MENU, { width: 600, height: 100 });
  assert.equal(placed.top, 4);
});

test('a menu larger than the panel is pinned to the margin', () => {
  const placed = placeContextMenu({ x: 40, y: 30 }, MENU, { width: 100, height: 80 });
  assert.deepEqual(placed, { left: 4, top: 4 });
});

test('the margin can be customised', () => {
  const placed = placeContextMenu({ x: 590, y: 10 }, MENU, BOUNDS, 12);
  assert.equal(placed.left, 600 - 180 - 12);
  assert.equal(placed.top, 12);
});

test('a zero margin hugs the panel edges', () => {
  const placed = placeContextMenu({ x: 0, y: 0 }, MENU, BOUNDS, 0);
  assert.deepEqual(placed, { left: 0, top: 0 });
});

test('negative anchors and negative margins never push the menu outside', () => {
  assert.deepEqual(placeContextMenu({ x: -40, y: -40 }, MENU, BOUNDS), { left: 4, top: 4 });
  assert.deepEqual(placeContextMenu({ x: 0, y: 0 }, MENU, BOUNDS, -20), { left: 0, top: 0 });
});

test('fractional coordinates are rounded to whole pixels', () => {
  const placed = placeContextMenu({ x: 10.4, y: 20.6 }, MENU, BOUNDS);
  assert.deepEqual(placed, { left: 10, top: 21 });
});

test('missing or invalid bounds still produce finite coordinates', () => {
  const placed = placeContextMenu({ x: Number.NaN, y: Number.NaN }, MENU, { width: 0, height: 0 });
  assert.ok(Number.isFinite(placed.left));
  assert.ok(Number.isFinite(placed.top));
  assert.deepEqual(placed, { left: 4, top: 4 });
});
