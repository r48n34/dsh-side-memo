// How the expanded preferences affect sorting and clipboard text.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { loadClient } from '../support/load-client.mjs';

const { hook } = await loadClient();
const { sortNotes, noteCopyText } = hook;

function note(id, overrides = {}) {
  return {
    id,
    title: '',
    body: '',
    content: [],
    createdAt: 0,
    updatedAt: 0,
    favorite: false,
    labels: [],
    ...overrides
  };
}

const NOTES = [
  note('a', { title: 'Zebra', body: 'last', createdAt: 100, updatedAt: 300 }),
  note('b', { title: 'alpha', body: 'favorite', createdAt: 300, updatedAt: 100, favorite: true }),
  note('c', { title: 'Beta', body: 'middle', createdAt: 200, updatedAt: 200 }),
  note('e', { title: 'ALPHA', body: 'tie', createdAt: 150, updatedAt: 150 })
];

function ids(list) {
  return list.map((item) => item.id);
}

test('default order stays favorites first, then most recently updated', () => {
  assert.deepEqual(ids(sortNotes(NOTES)), ['b', 'a', 'c', 'e']);
  assert.deepEqual(ids(sortNotes(NOTES)), ids(sortNotes(NOTES, { sortOrder: 'updated', pinFavorites: true })));
  assert.deepEqual(ids(NOTES), ['a', 'b', 'c', 'e'], 'sorting must not mutate the stored list');
});

test('recently updated and recently created can sort without pinning favorites', () => {
  assert.deepEqual(ids(sortNotes(NOTES, { sortOrder: 'updated', pinFavorites: false })), ['a', 'c', 'e', 'b']);
  assert.deepEqual(ids(sortNotes(NOTES, { sortOrder: 'created', pinFavorites: false })), ['b', 'c', 'e', 'a']);
  assert.deepEqual(ids(sortNotes(NOTES, { sortOrder: 'created', pinFavorites: true })), ['b', 'c', 'e', 'a']);
});

test('a favorite still leads a created order when pinning is on', () => {
  const list = [
    note('new', { createdAt: 500, updatedAt: 10 }),
    note('oldFavorite', { createdAt: 100, updatedAt: 20, favorite: true })
  ];
  assert.deepEqual(ids(sortNotes(list, { sortOrder: 'created', pinFavorites: true })), ['oldFavorite', 'new']);
  assert.deepEqual(ids(sortNotes(list, { sortOrder: 'created', pinFavorites: false })), ['new', 'oldFavorite']);
});

test('title A-Z is case-insensitive, uses the displayed title, and breaks ties deterministically', () => {
  assert.deepEqual(ids(sortNotes(NOTES, { sortOrder: 'title', pinFavorites: false })), ['e', 'b', 'c', 'a']);
  assert.deepEqual(ids(sortNotes(NOTES, { sortOrder: 'title', pinFavorites: true })), ['b', 'e', 'c', 'a']);

  const untitled = note('untitled', { body: 'First body line\nSecond line', createdAt: 10, updatedAt: 10 });
  const titled = note('titled', { title: 'A title', createdAt: 20, updatedAt: 20 });
  assert.deepEqual(
    ids(sortNotes([untitled, titled], { sortOrder: 'title', pinFavorites: false })),
    ['titled', 'untitled'],
    'a missing title falls back to the first body line'
  );

  const localized = note('localized', { title: '', body: '', createdAt: 30, updatedAt: 30 });
  assert.deepEqual(
    ids(sortNotes([localized, titled], {
      sortOrder: 'title',
      pinFavorites: false,
      titleOf: (item) => item.title || 'Untitled note'
    })),
    ['titled', 'localized'],
    'display can supply localized fallback titles'
  );

  const sameTime = [
    note('z', { title: 'Same', updatedAt: 50, createdAt: 50 }),
    note('a', { title: 'same', updatedAt: 50, createdAt: 50 })
  ];
  assert.deepEqual(ids(sortNotes(sameTime, { sortOrder: 'title', pinFavorites: false })), ['a', 'z']);
});

test('title sorting derives each displayed title once, not once per comparison', () => {
  let calls = 0;
  const reversed = sortNotes(NOTES, {
    sortOrder: 'title',
    pinFavorites: false,
    titleOf(item) {
      calls += 1;
      return item.title;
    }
  });
  assert.equal(calls, NOTES.length);
  assert.deepEqual(ids(reversed), ['e', 'b', 'c', 'a']);
});

test('copy text can include a non-empty title before the body', () => {
  const item = note('copy', { title: '  Plan  ', body: 'First line\nSecond line' });
  assert.equal(noteCopyText(item), 'First line\nSecond line');
  assert.equal(noteCopyText(item, false), 'First line\nSecond line');
  assert.equal(noteCopyText(item, true), 'Plan\n\nFirst line\nSecond line');
});

test('copy title formatting leaves single-part and empty-text cases sensible', () => {
  assert.equal(noteCopyText(note('bodyOnly', { body: 'Just text' }), true), 'Just text');
  assert.equal(noteCopyText(note('titleOnly', { title: 'Just a title' }), true), 'Just a title');
  assert.equal(noteCopyText(note('titleWhitespace', { title: 'Title', body: ' \n\t ' }), true), 'Title');
  assert.equal(noteCopyText(note('bodyWhitespace', { title: ' \n ', body: 'Body' }), true), 'Body');
  assert.equal(noteCopyText(note('blank'), true), '', 'blank text must leave the image-copy fallback reachable');
});
