// Settings → Side Memo: general browser-local preferences.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { loadClient, memoryLocalStorage } from '../support/load-client.mjs';

const { hook } = await loadClient();
const { createNotesPreferencesStore, constants } = hook;

const STORAGE_KEY = constants.PREFERENCES_STORAGE_KEY;
const DEFAULTS = {
  openAfterSave: true,
  chatSaveAction: 'ask',
  sortOrder: 'updated',
  pinFavorites: true,
  showPreviews: true,
  groupByLabel: false,
  spellCheck: true,
  includeTitleOnCopy: false,
  enableDragToChat: true
};

function useStorage(storage) {
  globalThis.localStorage = storage;
  return storage;
}

function persisted(storage) {
  const raw = storage.getItem(STORAGE_KEY);
  return raw === null ? null : JSON.parse(raw);
}

function withoutLocalStorage() {
  const saved = globalThis.localStorage;
  delete globalThis.localStorage;
  return () => {
    globalThis.localStorage = saved;
  };
}

/** Capture `storage` listeners installed by stores on the fake client window. */
function trackStorageEvents() {
  const win = globalThis.window;
  const originalAdd = win.addEventListener;
  const originalRemove = win.removeEventListener;
  const listeners = new Map();
  win.addEventListener = (type, listener) => {
    if (type !== 'storage') return;
    if (!listeners.has(type)) listeners.set(type, new Set());
    listeners.get(type).add(listener);
  };
  win.removeEventListener = (type, listener) => {
    if (type !== 'storage') return;
    if (listeners.has(type)) listeners.get(type).delete(listener);
  };
  return {
    emit(event) {
      for (const listener of listeners.get('storage') || []) listener(event);
    },
    count() {
      return listeners.get('storage')?.size || 0;
    },
    restore() {
      win.addEventListener = originalAdd;
      win.removeEventListener = originalRemove;
    }
  };
}

test('general preferences start at behavior-preserving defaults without writing', () => {
  const storage = useStorage(memoryLocalStorage());
  const snapshot = createNotesPreferencesStore().getSnapshot();
  assert.deepEqual(snapshot, { preferences: DEFAULTS, saveFailed: false });
  assert.equal(storage.length, 0);
});

test('every preference accepts its documented choices and persists across a reload', () => {
  const storage = useStorage(memoryLocalStorage());
  const store = createNotesPreferencesStore();
  const changes = [
    ['openAfterSave', false],
    ['chatSaveAction', 'prompts'],
    ['sortOrder', 'title'],
    ['pinFavorites', false],
    ['showPreviews', false],
    ['groupByLabel', true],
    ['spellCheck', false],
    ['includeTitleOnCopy', true],
    ['enableDragToChat', false]
  ];
  const expected = { ...DEFAULTS };
  let previous = store.getSnapshot();
  for (const [key, value] of changes) {
    store.set(key, value);
    expected[key] = value;
    const current = store.getSnapshot();
    assert.deepEqual(current, { preferences: expected, saveFailed: false }, key);
    assert.notEqual(current.preferences, previous.preferences, key + ' must save a new immutable snapshot');
    assert.notEqual(current.preferences[key], previous.preferences[key], key + ' must not mutate earlier snapshots');
    assert.deepEqual(persisted(storage), expected, key);
    previous = current;
  }

  // Both direct-save choices and both alternative sort orders are valid.
  store.set('chatSaveAction', 'chat');
  store.set('sortOrder', 'created');
  assert.equal(persisted(storage).chatSaveAction, 'chat');
  assert.equal(persisted(storage).sortOrder, 'created');

  const reloaded = createNotesPreferencesStore();
  assert.deepEqual(reloaded.getSnapshot(), {
    preferences: { ...expected, chatSaveAction: 'chat', sortOrder: 'created' },
    saveFailed: false
  });
});

test('unknown keys, wrong value types, unknown choices, and unchanged writes are no-ops', () => {
  const storage = useStorage(memoryLocalStorage());
  const store = createNotesPreferencesStore();
  const before = store.getSnapshot();
  let notifications = 0;
  store.subscribe(() => {
    notifications += 1;
  });

  const invalid = [
    ['openAfterSave', 'false'],
    ['pinFavorites', 0],
    ['showPreviews', null],
    ['groupByLabel', undefined],
    ['spellCheck', 'yes'],
    ['includeTitleOnCopy', 1],
    ['enableDragToChat', {}],
    ['chatSaveAction', 'lastUsed'],
    ['sortOrder', 'oldest'],
    ['other', true],
    ['__proto__', true],
    [undefined, true],
    [null, true]
  ];
  for (const [key, value] of invalid) store.set(key, value);
  store.set('openAfterSave', true);
  store.set('chatSaveAction', 'ask');
  store.set('sortOrder', 'updated');

  assert.equal(notifications, 0);
  assert.equal(store.getSnapshot(), before);
  assert.equal(storage.length, 0);
});

test('saved documents are restored per field and reject malformed values safely', () => {
  const cases = [
    ['not json', DEFAULTS],
    ['null', DEFAULTS],
    ['[]', DEFAULTS],
    ['"title"', DEFAULTS],
    [JSON.stringify({ ...DEFAULTS, openAfterSave: false, chatSaveAction: 'prompts', sortOrder: 'title', pinFavorites: false, showPreviews: false, groupByLabel: true, spellCheck: false, includeTitleOnCopy: true, enableDragToChat: false }), {
      openAfterSave: false,
      chatSaveAction: 'prompts',
      sortOrder: 'title',
      pinFavorites: false,
      showPreviews: false,
      groupByLabel: true,
      spellCheck: false,
      includeTitleOnCopy: true,
      enableDragToChat: false
    }],
    ['{"sortOrder":"created","chatSaveAction":"later","openAfterSave":"no","pinFavorites":0,"showPreviews":null,"unknown":true}', { ...DEFAULTS, sortOrder: 'created' }],
    ['{"chatSaveAction":"chat","sortOrder":42,"spellCheck":false,"__proto__":{"polluted":true}}', { ...DEFAULTS, chatSaveAction: 'chat', spellCheck: false }]
  ];
  for (const [raw, expected] of cases) {
    useStorage(memoryLocalStorage({ [STORAGE_KEY]: raw }));
    const snapshot = createNotesPreferencesStore().getSnapshot();
    assert.deepEqual(snapshot, { preferences: expected, saveFailed: false }, 'seed: ' + raw);
    assert.equal({}.polluted, undefined);
  }
});

test('shortcut visibility keeps its own key and is not overwritten by general preferences', () => {
  const storage = useStorage(memoryLocalStorage({ 'dsh.side-memo.buttons.v1': '{"panel":false,"saveChat":true,"savePrompt":false}' }));
  const store = createNotesPreferencesStore();
  store.set('showPreviews', false);
  assert.equal(storage.getItem('dsh.side-memo.buttons.v1'), '{"panel":false,"saveChat":true,"savePrompt":false}');
  assert.deepEqual(persisted(storage), { ...DEFAULTS, showPreviews: false });
});

test('subscribers receive immutable updates, can unsubscribe, and isolate listener failures', () => {
  useStorage(memoryLocalStorage());
  const store = createNotesPreferencesStore();
  const seen = [];
  const originalError = console.error;
  let errors = 0;
  console.error = () => {
    errors += 1;
  };
  try {
    const unsubscribe = store.subscribe(() => {
      seen.push(store.getSnapshot().preferences);
    });
    store.subscribe(() => {
      throw new Error('listener failed');
    });
    store.set('sortOrder', 'created');
    store.set('groupByLabel', true);
    assert.equal(seen.length, 2);
    assert.equal(seen[0].sortOrder, 'created');
    assert.equal(seen[0].groupByLabel, false, 'earlier snapshots must not be mutated by later updates');
    assert.equal(seen[1].groupByLabel, true);
    assert.equal(errors, 2);

    unsubscribe();
    store.set('pinFavorites', false);
    assert.equal(seen.length, 2);
  } finally {
    console.error = originalError;
  }
});

test('reset restores all general defaults without touching notes or other keys', () => {
  const storage = useStorage(memoryLocalStorage({
    'dsh.side-memo.notes.v1': '[{"id":"keep","title":"Keep me","body":"unchanged"}]',
    'dsh.side-memo.buttons.v1': '{"panel":false,"saveChat":false,"savePrompt":false}'
  }));
  const store = createNotesPreferencesStore();
  store.set('openAfterSave', false);
  store.set('chatSaveAction', 'prompts');
  store.set('sortOrder', 'title');
  store.set('groupByLabel', true);
  store.set('includeTitleOnCopy', true);
  store.set('enableDragToChat', false);
  let notifications = 0;
  store.subscribe(() => {
    notifications += 1;
  });

  store.reset();
  assert.deepEqual(store.getSnapshot(), { preferences: DEFAULTS, saveFailed: false });
  assert.deepEqual(persisted(storage), DEFAULTS);
  assert.equal(notifications, 1);
  assert.equal(storage.getItem('dsh.side-memo.notes.v1'), '[{"id":"keep","title":"Keep me","body":"unchanged"}]');
  assert.equal(storage.getItem('dsh.side-memo.buttons.v1'), '{"panel":false,"saveChat":false,"savePrompt":false}');
});

test('a failed write keeps changes for this session and a later success persists the full state', () => {
  const storage = useStorage(memoryLocalStorage());
  const originalSetItem = storage.setItem;
  const originalWarn = console.warn;
  let warnings = 0;
  console.warn = () => {
    warnings += 1;
  };
  storage.setItem = () => {
    throw new Error('quota exceeded');
  };
  try {
    const store = createNotesPreferencesStore();
    store.set('openAfterSave', false);
    assert.deepEqual(store.getSnapshot(), { preferences: { ...DEFAULTS, openAfterSave: false }, saveFailed: true });
    assert.equal(warnings, 1);
    assert.equal(storage.getItem(STORAGE_KEY), null);

    storage.setItem = originalSetItem;
    store.set('sortOrder', 'title');
    assert.deepEqual(store.getSnapshot(), {
      preferences: { ...DEFAULTS, openAfterSave: false, sortOrder: 'title' },
      saveFailed: false
    });
    assert.deepEqual(persisted(storage), { ...DEFAULTS, openAfterSave: false, sortOrder: 'title' });
  } finally {
    console.warn = originalWarn;
  }
});

test('missing, unreadable, and unwritable storage degrade to session-only defaults with warnings', () => {
  const storage = memoryLocalStorage();
  storage.getItem = () => {
    throw new Error('storage blocked');
  };
  useStorage(storage);
  const blockedRead = createNotesPreferencesStore();
  assert.deepEqual(blockedRead.getSnapshot(), { preferences: DEFAULTS, saveFailed: false });

  const restore = withoutLocalStorage();
  const originalWarn = console.warn;
  console.warn = () => {};
  try {
    const memoryOnly = createNotesPreferencesStore();
    memoryOnly.set('showPreviews', false);
    assert.deepEqual(memoryOnly.getSnapshot(), { preferences: { ...DEFAULTS, showPreviews: false }, saveFailed: true });
    memoryOnly.set('showPreviews', true);
    assert.deepEqual(memoryOnly.getSnapshot(), { preferences: DEFAULTS, saveFailed: true });
    memoryOnly.reset();
    assert.deepEqual(memoryOnly.getSnapshot(), { preferences: DEFAULTS, saveFailed: true });
  } finally {
    console.warn = originalWarn;
    restore();
  }
});

test('storage events adopt another tab\'s saved preferences and dispose detaches the listener', () => {
  const storage = useStorage(memoryLocalStorage());
  const bridge = trackStorageEvents();
  const originalError = console.error;
  const errors = [];
  console.error = (...args) => {
    errors.push(args);
  };
  try {
    const store = createNotesPreferencesStore();
    assert.equal(bridge.count(), 1);
    const seen = [];
    store.subscribe(() => {
      seen.push(store.getSnapshot());
    });
    const external = { ...DEFAULTS, sortOrder: 'title', openAfterSave: false, enableDragToChat: false };
    const raw = JSON.stringify(external);
    storage.setItem(STORAGE_KEY, raw);
    bridge.emit({ key: STORAGE_KEY, newValue: raw, storageArea: storage });
    assert.deepEqual(store.getSnapshot(), { preferences: external, saveFailed: false });
    assert.equal(seen.length, 1);

    bridge.emit({ key: STORAGE_KEY, newValue: raw, storageArea: storage });
    bridge.emit({ key: 'unrelated', newValue: raw, storageArea: storage });
    bridge.emit({ key: STORAGE_KEY, newValue: raw, storageArea: { other: true } });
    assert.equal(seen.length, 1, 'duplicate, unrelated, and other-area events must not notify');
    assert.deepEqual(persisted(storage), external, 'adopting an event must not echo a write');

    storage.removeItem(STORAGE_KEY);
    bridge.emit({ key: null, newValue: null, storageArea: storage });
    assert.deepEqual(store.getSnapshot(), { preferences: DEFAULTS, saveFailed: false });
    assert.equal(seen.length, 2, 'clearing storage restores defaults for every preference');

    // A malformed write from another tab also falls back safely.
    bridge.emit({ key: STORAGE_KEY, newValue: '{"sortOrder":"damaged","spellCheck":false}', storageArea: storage });
    assert.equal(store.getSnapshot().preferences.spellCheck, false);
    assert.equal(store.getSnapshot().preferences.sortOrder, 'updated');

    store.dispose();
    assert.equal(bridge.count(), 0);
    bridge.emit({ key: STORAGE_KEY, newValue: JSON.stringify(external), storageArea: storage });
    assert.equal(store.getSnapshot().preferences.sortOrder, 'updated', 'a disposed store ignores further events');
    store.dispose();
    assert.equal(bridge.count(), 0, 'dispose is idempotent');
  } finally {
    console.error = originalError;
    bridge.restore();
  }
});

test('a valid external write clears a local persistence warning without rewriting storage', () => {
  const storage = useStorage(memoryLocalStorage());
  const bridge = trackStorageEvents();
  const originalSetItem = storage.setItem;
  const originalWarn = console.warn;
  console.warn = () => {};
  try {
    const store = createNotesPreferencesStore();
    storage.setItem = () => {
      throw new Error('quota exceeded');
    };
    store.set('sortOrder', 'title');
    assert.equal(store.getSnapshot().preferences.sortOrder, 'title');
    assert.equal(store.getSnapshot().saveFailed, true);

    // Another tab manages to persist exactly the state this tab already shows.
    storage.setItem = originalSetItem;
    const raw = JSON.stringify({ ...DEFAULTS, sortOrder: 'title' });
    storage.setItem(STORAGE_KEY, raw);
    store.set('sortOrder', 'title');
    let notifications = 0;
    store.subscribe(() => {
      notifications += 1;
    });
    let writes = 0;
    storage.setItem = () => {
      writes += 1;
    };
    bridge.emit({ key: STORAGE_KEY, newValue: raw, storageArea: storage });
    assert.deepEqual(store.getSnapshot(), { preferences: { ...DEFAULTS, sortOrder: 'title' }, saveFailed: false });
    assert.equal(notifications, 1);
    assert.equal(writes, 0);
    store.dispose();
  } finally {
    storage.setItem = originalSetItem;
    console.warn = originalWarn;
    bridge.restore();
  }
});
