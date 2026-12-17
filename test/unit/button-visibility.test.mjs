// Settings → Side Memo: shared launcher visibility preferences.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { loadClient, memoryLocalStorage } from '../support/load-client.mjs';

const { hook } = await loadClient();
const { createButtonVisibilityStore } = hook;

const STORAGE_KEY = 'dsh.side-memo.buttons.v1';
const ALL_VISIBLE = { panel: true, saveChat: true, savePrompt: true };

function useStorage(storage) {
  globalThis.localStorage = storage;
  return storage;
}

function withoutLocalStorage() {
  const saved = globalThis.localStorage;
  delete globalThis.localStorage;
  return () => {
    globalThis.localStorage = saved;
  };
}

function persisted(storage) {
  const raw = storage.getItem(STORAGE_KEY);
  return raw === null ? null : JSON.parse(raw);
}

test('all shortcut buttons are visible when no preference has been saved', () => {
  const storage = useStorage(memoryLocalStorage());
  const store = createButtonVisibilityStore();
  assert.deepEqual(store.getSnapshot(), { buttons: ALL_VISIBLE, saveFailed: false });
  assert.equal(storage.length, 0);
});

test('each shortcut can be hidden and restored independently and is persisted', () => {
  const storage = useStorage(memoryLocalStorage());
  const store = createButtonVisibilityStore();
  const initial = store.getSnapshot();

  store.toggle('saveChat');
  assert.deepEqual(store.getSnapshot(), {
    buttons: { panel: true, saveChat: false, savePrompt: true },
    saveFailed: false
  });
  assert.deepEqual(initial.buttons, ALL_VISIBLE, 'previous snapshots must stay immutable');
  assert.deepEqual(persisted(storage), { panel: true, saveChat: false, savePrompt: true });

  store.toggle('panel');
  store.toggle('savePrompt');
  assert.deepEqual(persisted(storage), { panel: false, saveChat: false, savePrompt: false });

  store.toggle('saveChat');
  assert.deepEqual(store.getSnapshot().buttons, { panel: false, saveChat: true, savePrompt: false });
  assert.deepEqual(persisted(storage), { panel: false, saveChat: true, savePrompt: false });
});

test('saved visibility is restored by a new store instance after a reload', () => {
  useStorage(memoryLocalStorage());
  const first = createButtonVisibilityStore();
  first.toggle('savePrompt');
  first.toggle('panel');

  const reloaded = createButtonVisibilityStore();
  assert.deepEqual(reloaded.getSnapshot(), {
    buttons: { panel: false, saveChat: true, savePrompt: false },
    saveFailed: false
  });
});

test('subscribers are notified after persistence and stop after unsubscribe', () => {
  useStorage(memoryLocalStorage());
  const store = createButtonVisibilityStore();
  const seen = [];
  const unsubscribe = store.subscribe(() => {
    seen.push(store.getSnapshot());
  });

  store.toggle('saveChat');
  store.toggle('savePrompt');
  assert.equal(seen.length, 2);
  assert.equal(seen[0].buttons.saveChat, false);
  assert.equal(seen[1].buttons.savePrompt, false);

  unsubscribe();
  store.toggle('panel');
  assert.equal(seen.length, 2);
  assert.equal(store.getSnapshot().buttons.panel, false);
});

test('a failing listener does not block other listeners or the preference update', () => {
  const storage = useStorage(memoryLocalStorage());
  const store = createButtonVisibilityStore();
  const originalError = console.error;
  let errors = 0;
  console.error = () => {
    errors += 1;
  };
  try {
    let called = 0;
    store.subscribe(() => {
      throw new Error('listener failed');
    });
    store.subscribe(() => {
      called += 1;
    });
    store.toggle('panel');
    assert.equal(called, 1);
    assert.equal(errors, 1);
    assert.deepEqual(persisted(storage), { panel: false, saveChat: true, savePrompt: true });
  } finally {
    console.error = originalError;
  }
});

test('malformed or partial preferences fall back per key to visible', () => {
  const cases = [
    ['not json', ALL_VISIBLE],
    ['null', ALL_VISIBLE],
    ['[]', ALL_VISIBLE],
    ['"hidden"', ALL_VISIBLE],
    ['{"panel":false,"saveChat":"false","savePrompt":0}', { panel: false, saveChat: true, savePrompt: true }],
    ['{"panel":false,"saveChat":null,"savePrompt":false}', { panel: false, saveChat: true, savePrompt: false }],
    ['{"savePrompt":false,"unknown":false}', { panel: true, saveChat: true, savePrompt: false }]
  ];
  for (const [raw, expected] of cases) {
    useStorage(memoryLocalStorage({ [STORAGE_KEY]: raw }));
    const snapshot = createButtonVisibilityStore().getSnapshot();
    assert.deepEqual(snapshot.buttons, expected, 'seed: ' + raw);
    assert.equal(snapshot.saveFailed, false, 'reading a bad seed is not a write failure');
  }
});

test('unknown button keys are ignored without persisting or notifying', () => {
  const storage = useStorage(memoryLocalStorage());
  const store = createButtonVisibilityStore();
  const before = store.getSnapshot();
  let notifications = 0;
  store.subscribe(() => {
    notifications += 1;
  });

  for (const key of ['', 'other', 'toString', '__proto__', 'PANEL', undefined, null]) {
    store.toggle(key);
  }
  assert.equal(notifications, 0);
  assert.equal(store.getSnapshot(), before);
  assert.equal(storage.length, 0);
});

test('a storage write failure keeps the new state for this session and reports it', () => {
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
    const store = createButtonVisibilityStore();
    store.toggle('saveChat');
    assert.deepEqual(store.getSnapshot(), {
      buttons: { panel: true, saveChat: false, savePrompt: true },
      saveFailed: true
    });
    assert.equal(warnings, 1);

    // When storage becomes writable again, the next toggle saves the state
    // already reflected in the UI (including the earlier failed change).
    storage.setItem = originalSetItem;
    store.toggle('panel');
    assert.deepEqual(store.getSnapshot(), {
      buttons: { panel: false, saveChat: false, savePrompt: true },
      saveFailed: false
    });
    assert.deepEqual(persisted(storage), { panel: false, saveChat: false, savePrompt: true });
  } finally {
    console.warn = originalWarn;
  }
});

test('a storage read failure starts visible, and toggling without storage reports failure', () => {
  const storage = memoryLocalStorage();
  storage.getItem = () => {
    throw new Error('storage blocked');
  };
  useStorage(storage);
  const store = createButtonVisibilityStore();
  assert.deepEqual(store.getSnapshot(), { buttons: ALL_VISIBLE, saveFailed: false });

  const restore = withoutLocalStorage();
  const originalWarn = console.warn;
  console.warn = () => {};
  try {
    const memoryOnly = createButtonVisibilityStore();
    memoryOnly.toggle('savePrompt');
    assert.deepEqual(memoryOnly.getSnapshot(), {
      buttons: { panel: true, saveChat: true, savePrompt: false },
      saveFailed: true
    });
    memoryOnly.toggle('savePrompt');
    assert.deepEqual(memoryOnly.getSnapshot(), { buttons: ALL_VISIBLE, saveFailed: true });
  } finally {
    console.warn = originalWarn;
    restore();
  }
});

test('reset restores every shortcut, persists the defaults, and notifies subscribers', () => {
  const storage = useStorage(memoryLocalStorage());
  const store = createButtonVisibilityStore();
  store.toggle('panel');
  store.toggle('savePrompt');
  let notifications = 0;
  store.subscribe(() => {
    notifications += 1;
  });

  store.reset();
  assert.deepEqual(store.getSnapshot(), { buttons: ALL_VISIBLE, saveFailed: false });
  assert.deepEqual(persisted(storage), ALL_VISIBLE);
  assert.equal(notifications, 1, 'reset should broadcast the restored state exactly once');
});

test('reset without storage still restores visibility for this session and reports failure', () => {
  const restore = withoutLocalStorage();
  const originalWarn = console.warn;
  console.warn = () => {};
  try {
    const store = createButtonVisibilityStore();
    store.toggle('saveChat');
    store.reset();
    assert.deepEqual(store.getSnapshot(), { buttons: ALL_VISIBLE, saveFailed: true });
  } finally {
    console.warn = originalWarn;
    restore();
  }
});

test('storage events keep shortcut visibility in sync across tabs and stop after dispose', () => {
  const storage = useStorage(memoryLocalStorage());
  const win = globalThis.window;
  const originalAdd = win.addEventListener;
  const originalRemove = win.removeEventListener;
  const listeners = new Set();
  win.addEventListener = (type, listener) => {
    if (type === 'storage') listeners.add(listener);
  };
  win.removeEventListener = (type, listener) => {
    if (type === 'storage') listeners.delete(listener);
  };
  const emit = (event) => {
    for (const listener of listeners) listener(event);
  };
  try {
    const store = createButtonVisibilityStore();
    let notifications = 0;
    store.subscribe(() => {
      notifications += 1;
    });
    const raw = '{"panel":false,"saveChat":true,"savePrompt":false}';
    storage.setItem(STORAGE_KEY, raw);
    emit({ key: STORAGE_KEY, newValue: raw, storageArea: storage });
    assert.deepEqual(store.getSnapshot(), {
      buttons: { panel: false, saveChat: true, savePrompt: false },
      saveFailed: false
    });
    assert.equal(notifications, 1);
    emit({ key: STORAGE_KEY, newValue: raw, storageArea: storage });
    emit({ key: 'other', newValue: raw, storageArea: storage });
    assert.equal(notifications, 1, 'unchanged and unrelated events are ignored');

    // A local optimistic failure is cleared when another tab stores the same state.
    const originalSetItem = storage.setItem;
    const originalWarn = console.warn;
    console.warn = () => {};
    storage.setItem = () => {
      throw new Error('quota exceeded');
    };
    store.toggle('saveChat');
    assert.equal(store.getSnapshot().saveFailed, true);
    assert.deepEqual(store.getSnapshot().buttons, { panel: false, saveChat: false, savePrompt: false });
    storage.setItem = originalSetItem;
    const matching = JSON.stringify(store.getSnapshot().buttons);
    emit({ key: STORAGE_KEY, newValue: matching, storageArea: storage });
    assert.deepEqual(store.getSnapshot(), {
      buttons: { panel: false, saveChat: false, savePrompt: false },
      saveFailed: false
    });
    console.warn = originalWarn;

    store.dispose();
    assert.equal(listeners.size, 0);
    emit({ key: STORAGE_KEY, newValue: JSON.stringify(ALL_VISIBLE), storageArea: storage });
    assert.equal(store.getSnapshot().buttons.saveChat, false, 'disposed shortcut stores ignore events');
  } finally {
    win.addEventListener = originalAdd;
    win.removeEventListener = originalRemove;
  }
});

// ---------------------------------------------------------------------------
// Settings and launcher wiring
// ---------------------------------------------------------------------------

// A small React stand-in with real subscriptions, enough to render the gated
// wrappers and the Settings switches without a browser or runtime dependency.
const TestReact = {
  Fragment: Symbol('Fragment'),
  createElement(type, props, ...children) {
    return { type, props: { ...(props ?? {}), children } };
  },
  useSyncExternalStore(_subscribe, getSnapshot) {
    return getSnapshot();
  },
  useState(initial) {
    return [typeof initial === 'function' ? initial() : initial, () => {}];
  },
  useEffect() {
    return undefined;
  }
};
const { moduleExports: wiredExports } = await loadClient({ react: TestReact });

function mountWiredClient() {
  const registrations = [];
  const ctx = {
    effect(factory) {
      return factory();
    },
    locale: {
      register() {},
      bind() {
        return (key) => key;
      }
    },
    slots: {
      inject(_name, register) {
        const cleanup = register();
        return typeof cleanup === 'function' ? cleanup : () => {};
      },
      register(config, component) {
        registrations.push({ ...config, component });
        return () => {};
      }
    },
    sidebarRightTabs: {
      register() {}
    },
    sidebarRight: {
      mounted: {
        subscribe() {
          return () => {};
        },
        getSnapshot() {
          return undefined;
        }
      },
      active() {
        return undefined;
      },
      isExpanded() {
        return false;
      },
      toggleExpanded() {},
      openTab() {}
    }
  };
  wiredExports.apply(ctx);
  return registrations;
}

function walkElements(node, visit) {
  if (node === null || node === undefined || typeof node !== 'object') return;
  if (Array.isArray(node)) {
    for (const child of node) walkElements(child, visit);
    return;
  }
  visit(node);
  if (node.props !== undefined) walkElements(node.props.children, visit);
}

test('each Settings switch and launcher wrapper shares one store and gates only its own button', () => {
  useStorage(memoryLocalStorage());
  const registrations = mountWiredClient();
  const entry = (id) => registrations.find((candidate) => candidate.id === id);
  const headerToggle = entry('side-memo-toggle');
  const heroToggle = registrations.find(
    (candidate) => candidate.name === 'conversation.header.leading' && candidate.component.name === 'NotesHeroToggle'
  );
  const chatMemo = entry('side-memo-chat-memo');
  const promptMemo = entry('side-memo.prompt-memo');
  const settings = entry('dsh-side-memo');

  assert.equal(settings.name, 'settings.section');
  assert.equal(settings.label(), 'settings.title');
  assert.equal(settings.locale, 'sideMemo');
  for (const candidate of [headerToggle, heroToggle, chatMemo, promptMemo, settings]) {
    assert.ok(candidate, 'missing Side Memo registration');
    assert.equal(typeof candidate.inject, 'function');
  }

  const injected = [headerToggle, heroToggle, chatMemo, promptMemo, settings].map((candidate) => candidate.inject());
  for (const candidate of injected) {
    assert.equal(candidate.buttonVisibility, injected[0].buttonVisibility);
  }
  assert.ok(injected[4].preferences, 'Settings must receive the general preferences store');
  for (const index of [2, 3, 4]) {
    assert.equal(injected[index].preferences, injected[4].preferences);
  }
  const store = injected[0].buttonVisibility;

  const renderSettings = () => settings.component({ ...injected[4], t: (key) => key });
  function switches() {
    const found = new Map();
    walkElements(renderSettings(), (node) => {
      if (node.type === 'button' && node.props.role === 'switch'
        && ['panel', 'saveChat', 'savePrompt'].includes(node.props['data-side-memo-setting'])) {
        found.set(node.props['data-side-memo-setting'], node);
      }
    });
    return found;
  }

  const wrappers = [
    { name: 'panel', registration: headerToggle, button: 'NotesToggleButton' },
    { name: 'panel (hero)', registration: heroToggle, button: 'NotesHeroToggleButton' },
    { name: 'saveChat', registration: chatMemo, button: 'NotesChatMemoButton' },
    { name: 'savePrompt', registration: promptMemo, button: 'NotesPromptMemoButton' }
  ];
  function rendered(registration, properties) {
    return registration.component({
      ...properties,
      t: (key) => key,
      useChat: () => ({ order: [], nodes: { get: () => undefined } })
    });
  }

  // The rendered document exposes three independently labelled switches.
  assert.deepEqual([...switches().keys()], ['panel', 'saveChat', 'savePrompt']);
  const labels = {
    panel: 'settings.panel.label',
    saveChat: 'settings.chat.label',
    savePrompt: 'settings.prompt.label'
  };
  for (const [key, button] of switches()) {
    assert.equal(button.props['aria-checked'], true, key + ' should start on');
    assert.equal(button.props['aria-label'], labels[key]);
  }

  for (const key of ['saveChat', 'panel', 'savePrompt']) {
    switches().get(key).props.onClick();
    assert.equal(store.getSnapshot().buttons[key], false);
    for (const wrapper of wrappers) {
      const properties = wrapper.registration.inject();
      const output = rendered(wrapper.registration, properties);
      const ownsKey = wrapper.name === key || (key === 'panel' && wrapper.name === 'panel (hero)');
      if (ownsKey) {
        assert.equal(output, null, wrapper.name + ' must unmount when ' + key + ' is hidden');
      } else {
        assert.equal(output?.type?.name, wrapper.button, wrapper.name + ' must stay visible when only ' + key + ' is hidden');
      }
    }
    for (const [buttonKey, button] of switches()) {
      assert.equal(button.props['aria-checked'], buttonKey !== key, 'Settings should show ' + buttonKey + ' correctly');
    }
    assert.equal(store.getSnapshot().buttons[key], false, 'one switch must not change another button');

    switches().get(key).props.onClick();
    assert.equal(store.getSnapshot().buttons[key], true);
    for (const wrapper of wrappers) {
      const output = rendered(wrapper.registration, wrapper.registration.inject());
      assert.equal(output?.type?.name, wrapper.button, wrapper.name + ' must return after restoring ' + key);
    }
    for (const button of switches().values()) {
      assert.equal(button.props['aria-checked'], true);
    }
  }
});
