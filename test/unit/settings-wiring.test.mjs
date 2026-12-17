// Settings page controls and chat-save preferences wired to the real components.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { loadClient, memoryLocalStorage } from '../support/load-client.mjs';

const { hook } = await loadClient();
const STORAGE_KEY = hook.constants.PREFERENCES_STORAGE_KEY;
const BUTTON_STORAGE_KEY = 'dsh.side-memo.buttons.v1';
const NOTES_STORAGE_KEY = hook.constants.STORAGE_KEY;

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
const ALL_VISIBLE = { panel: true, saveChat: true, savePrompt: true };

/** Tiny React runtime with state slots, subscriptions read directly, and no timers. */
function createRuntime() {
  let states = [];
  let cursor = 0;
  const React = {
    Fragment: Symbol('Fragment'),
    createElement(type, props, ...children) {
      return { type, props: { ...(props ?? {}), children } };
    },
    useSyncExternalStore(_subscribe, getSnapshot) {
      return getSnapshot();
    },
    useState(initial) {
      const index = cursor++;
      if (!(index in states)) states[index] = typeof initial === 'function' ? initial() : initial;
      return [states[index], (next) => {
        states[index] = typeof next === 'function' ? next(states[index]) : next;
      }];
    },
    useEffect() {
      return undefined;
    },
    useRef(initial) {
      const index = cursor++;
      if (!(index in states)) states[index] = { current: initial };
      return states[index];
    }
  };
  return {
    React,
    render(component, props) {
      cursor = 0;
      return component(props);
    },
    reset() {
      states = [];
      cursor = 0;
    }
  };
}

const runtime = createRuntime();
const wired = await loadClient({ react: runtime.React });

function useStorage(storage) {
  globalThis.localStorage = storage;
  return storage;
}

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
  wired.moduleExports.apply(ctx);
  return {
    entry(id) {
      return registrations.find((candidate) => candidate.id === id);
    }
  };
}

function walk(node, visit) {
  if (node === null || node === undefined || typeof node !== 'object') return;
  if (Array.isArray(node)) {
    for (const child of node) walk(child, visit);
    return;
  }
  visit(node);
  if (node.props !== undefined) walk(node.props.children, visit);
}

function find(root, predicate) {
  let found = null;
  walk(root, (node) => {
    if (found === null && predicate(node)) found = node;
  });
  return found;
}

function controls(tree) {
  const switches = new Map();
  const selects = new Map();
  let reset = null;
  walk(tree, (node) => {
    if (node.type === 'button' && node.props.role === 'switch') {
      switches.set(node.props['data-side-memo-setting'], node);
    }
    if (node.type === 'select') selects.set(node.props['data-side-memo-control'], node);
    if (node.type === 'button' && node.props['data-side-memo-setting'] === 'reset') reset = node;
  });
  return { switches, selects, reset };
}

function renderSettings(settings, t = (key) => key) {
  return runtime.render(settings.component, { ...settings.inject(), t });
}

const SWITCH_LABELS = {
  panel: 'settings.panel.label',
  saveChat: 'settings.chat.label',
  savePrompt: 'settings.prompt.label',
  openAfterSave: 'settings.openAfterSave.label',
  pinFavorites: 'settings.pinFavorites.label',
  showPreviews: 'settings.showPreviews.label',
  groupByLabel: 'settings.groupByLabel.label',
  spellCheck: 'settings.spellCheck.label',
  includeTitleOnCopy: 'settings.includeTitleOnCopy.label',
  enableDragToChat: 'settings.enableDragToChat.label'
};
const SWITCH_HINTS = {
  ...Object.fromEntries(Object.entries(SWITCH_LABELS).map(([key, labelKey]) => [key, labelKey.replace('.label', '.hint')])),
  saveChat: 'settings.chat.hint'
};

test('Settings renders shortcut, saving, list, writing, and reset controls with defaults', () => {
  runtime.reset();
  useStorage(memoryLocalStorage());
  const settings = mountWiredClient().entry('dsh-side-memo');
  const tree = renderSettings(settings);
  const { switches, selects, reset } = controls(tree);

  assert.deepEqual([...switches.keys()].sort(), Object.keys(SWITCH_LABELS).sort());
  for (const [key, button] of switches) {
    assert.equal(button.props['aria-label'], SWITCH_LABELS[key], key + ' label');
    assert.equal(button.props['aria-checked'], key in DEFAULTS ? DEFAULTS[key] : true, key + ' default');
    const hint = find(tree, (node) => node.props?.id === button.props['aria-describedby']);
    assert.ok(hint, key + ' must point at a rendered hint');
    assert.equal(hint.props.children[0], SWITCH_HINTS[key], key + ' hint key');
  }

  assert.deepEqual([...selects.keys()].sort(), ['chatSaveAction', 'sortOrder']);
  const chatSave = selects.get('chatSaveAction');
  const sort = selects.get('sortOrder');
  assert.equal(chatSave.props.value, 'ask');
  const chatSaveOptions = chatSave.props.children.flat();
  assert.deepEqual(chatSaveOptions.map((option) => option.props.value), ['ask', 'chat', 'prompts']);
  assert.deepEqual(
    chatSaveOptions.map((option) => option.props.children[0]),
    ['settings.chatSaveAction.ask', 'settings.chatSaveAction.chat', 'settings.chatSaveAction.prompts']
  );
  assert.equal(sort.props.value, 'updated');
  const sortOptions = sort.props.children.flat();
  assert.deepEqual(sortOptions.map((option) => option.props.value), ['updated', 'created', 'title']);
  assert.deepEqual(
    sortOptions.map((option) => option.props.children[0]),
    ['settings.sort.updated', 'settings.sort.created', 'settings.sort.title']
  );
  for (const select of selects.values()) {
    const label = find(tree, (node) => node.type === 'label' && node.props.htmlFor === select.props.id);
    assert.ok(label, select.props.id + ' must have an associated label');
    const hint = find(tree, (node) => node.props?.id === select.props['aria-describedby']);
    assert.ok(hint, select.props.id + ' must reference its hint');
  }

  assert.ok(reset);
  assert.equal(reset.props.children[0], 'settings.reset');
  assert.equal(reset.props['aria-describedby'], 'dsm-setting-reset-hint');
  assert.ok(find(tree, (node) => node.props?.id === 'dsm-setting-reset-hint'));
  assert.equal(find(tree, (node) => node.props?.role === 'alert'), null, 'no warning on clean storage');
});

test('every switch and select updates the shared store immediately', () => {
  runtime.reset();
  useStorage(memoryLocalStorage());
  const settings = mountWiredClient().entry('dsh-side-memo');
  const store = settings.inject().preferences;
  let tree = renderSettings(settings);
  let expected = { ...DEFAULTS };

  const booleanKeys = [
    'openAfterSave',
    'pinFavorites',
    'showPreviews',
    'groupByLabel',
    'spellCheck',
    'includeTitleOnCopy',
    'enableDragToChat'
  ];
  for (const key of booleanKeys) {
    controls(tree).switches.get(key).props.onClick();
    expected = { ...expected, [key]: !expected[key] };
    assert.deepEqual(store.getSnapshot(), { preferences: expected, saveFailed: false }, key);
    tree = renderSettings(settings);
    assert.equal(controls(tree).switches.get(key).props['aria-checked'], expected[key], key + ' rerender');
  }

  controls(tree).selects.get('sortOrder').props.onChange({ currentTarget: { value: 'created' } });
  expected = { ...expected, sortOrder: 'created' };
  assert.deepEqual(store.getSnapshot().preferences, expected);
  tree = renderSettings(settings);
  assert.equal(controls(tree).selects.get('sortOrder').props.value, 'created');

  controls(tree).selects.get('chatSaveAction').props.onChange({ currentTarget: { value: 'prompts' } });
  expected = { ...expected, chatSaveAction: 'prompts' };
  assert.deepEqual(store.getSnapshot().preferences, expected);
  tree = renderSettings(settings);
  assert.equal(controls(tree).selects.get('chatSaveAction').props.value, 'prompts');

  // An out-of-range option is ignored by the store, not written as a value.
  controls(tree).selects.get('sortOrder').props.onChange({ currentTarget: { value: 'bogus' } });
  controls(tree).selects.get('chatSaveAction').props.onChange({ currentTarget: { value: 'bogus' } });
  assert.deepEqual(store.getSnapshot().preferences, expected);
});

test('reset needs inline confirmation and restores both stores without touching notes', () => {
  runtime.reset();
  const storage = useStorage(memoryLocalStorage({ [NOTES_STORAGE_KEY]: '[{"id":"keep","title":"Keep me","body":"unchanged"}]' }));
  const settings = mountWiredClient().entry('dsh-side-memo');
  const injected = settings.inject();
  const store = injected.preferences;
  let tree = renderSettings(settings);

  controls(tree).switches.get('saveChat').props.onClick();
  controls(tree).switches.get('showPreviews').props.onClick();
  controls(tree).selects.get('sortOrder').props.onChange({ currentTarget: { value: 'title' } });
  tree = renderSettings(settings);
  assert.equal(injected.buttonVisibility.getSnapshot().buttons.saveChat, false);
  assert.equal(store.getSnapshot().preferences.showPreviews, false);
  assert.equal(store.getSnapshot().preferences.sortOrder, 'title');

  controls(tree).reset.props.onClick();
  tree = renderSettings(settings);
  assert.equal(controls(tree).reset.props.children[0], 'settings.reset.confirm', 'first press only arms reset');
  assert.equal(injected.buttonVisibility.getSnapshot().buttons.saveChat, false);
  assert.equal(store.getSnapshot().preferences.showPreviews, false);

  controls(tree).reset.props.onClick();
  tree = renderSettings(settings);
  assert.deepEqual(injected.buttonVisibility.getSnapshot(), { buttons: ALL_VISIBLE, saveFailed: false });
  assert.deepEqual(store.getSnapshot(), { preferences: DEFAULTS, saveFailed: false });
  assert.equal(controls(tree).reset.props.children[0], 'settings.reset');
  assert.equal(find(tree, (node) => node.props?.role === 'status').props.children[0], 'settings.reset.done');
  for (const [key, button] of controls(tree).switches) {
    assert.equal(button.props['aria-checked'], key in DEFAULTS ? DEFAULTS[key] : true, key + ' restored');
  }
  assert.equal(controls(tree).selects.get('sortOrder').props.value, 'updated');
  assert.equal(storage.getItem(NOTES_STORAGE_KEY), '[{"id":"keep","title":"Keep me","body":"unchanged"}]');
  assert.equal(storage.getItem(BUTTON_STORAGE_KEY), JSON.stringify(ALL_VISIBLE));
  assert.equal(storage.getItem(STORAGE_KEY), JSON.stringify(DEFAULTS));
});

test('the storage warning reflects both stores and clears after the failed store saves again', () => {
  runtime.reset();
  const storage = useStorage(memoryLocalStorage());
  const settings = mountWiredClient().entry('dsh-side-memo');
  const injected = settings.inject();
  let tree = renderSettings(settings);
  const warning = () => find(tree, (node) => node.props?.role === 'alert');
  assert.equal(warning(), null);

  const originalSetItem = storage.setItem;
  const originalWarn = console.warn;
  console.warn = () => {};
  try {
    storage.setItem = () => {
      throw new Error('quota exceeded');
    };
    controls(tree).switches.get('panel').props.onClick();
    tree = renderSettings(settings);
    assert.ok(warning(), 'shortcut write failure should show warning');
    assert.equal(find(warning(), (node) => node.props?.children?.[0] === 'settings.saveFailed')?.type, 'span');

    storage.setItem = originalSetItem;
    controls(tree).switches.get('pinFavorites').props.onClick();
    tree = renderSettings(settings);
    assert.ok(warning(), 'a successful preferences write does not hide a pending shortcut warning');
    assert.equal(injected.preferences.getSnapshot().saveFailed, false);
    assert.equal(injected.buttonVisibility.getSnapshot().saveFailed, true);

    controls(tree).switches.get('panel').props.onClick();
    tree = renderSettings(settings);
    assert.equal(warning(), null, 'the final successful write clears the warning');
    assert.equal(injected.buttonVisibility.getSnapshot().buttons.panel, true);
  } finally {
    storage.setItem = originalSetItem;
    console.warn = originalWarn;
  }
});

function chatSnapshot() {
  return {
    order: ['u', 'a'],
    nodes: new Map([
      ['u', { kind: 'user', data: { content: [{ type: 'text', text: 'Question from me' }] } }],
      ['a', { kind: 'assistant', data: { blocks: [{ kind: 'text', text: 'Answer from assistant' }] } }]
    ])
  };
}

function fakeNotesStore() {
  let sequence = 0;
  return {
    created: [],
    create(draft) {
      sequence += 1;
      const created = { id: 'note-' + sequence, ...draft };
      this.created.push(created);
      return created;
    },
    flush() {},
    getSnapshot() {
      return { saveFailed: false };
    }
  };
}

test('the chat header wrapper chooses the lazy menu or the fixed-scope direct button', () => {
  runtime.reset();
  useStorage(memoryLocalStorage());
  const chatMemo = mountWiredClient().entry('side-memo-chat-memo');
  const injected = chatMemo.inject();
  const useChat = (selector) => selector(chatSnapshot());
  let output = runtime.render(chatMemo.component, { ...injected, t: (key) => key, useChat });
  assert.equal(output.type.name, 'NotesChatMemoButton');
  assert.equal(output.props.openAfterSave, true);

  injected.preferences.set('openAfterSave', false);
  output = runtime.render(chatMemo.component, { ...injected, t: (key) => key, useChat });
  assert.equal(output.type.name, 'NotesChatMemoButton');
  assert.equal(output.props.openAfterSave, false, 'the menu button receives the pending-open preference');

  injected.preferences.set('chatSaveAction', 'prompts');
  output = runtime.render(chatMemo.component, { ...injected, t: (key) => key, useChat });
  assert.equal(output.type.name, 'NotesChatMemoDirectButton');
  assert.equal(output.props.mode, 'prompts');
  assert.equal(output.props.openAfterSave, false);
  assert.equal(output.props.key, 'prompts', 'switching direct mode remounts the button and clears stale feedback');

  injected.preferences.set('chatSaveAction', 'chat');
  output = runtime.render(chatMemo.component, { ...injected, t: (key) => key, useChat });
  assert.equal(output.props.mode, 'chat');
  assert.equal(output.props.key, 'chat');
});

test('a fixed chat-save choice saves immediately with its scope and only reveals when asked', () => {
  runtime.reset();
  const notes = fakeNotesStore();
  const openRequest = hook.createOpenRequestStore();
  let reveals = 0;
  const props = {
    notes,
    openRequest,
    reveal() {
      reveals += 1;
    },
    t: (key) => key,
    mode: 'prompts',
    openAfterSave: false,
    useChat: (selector) => selector(chatSnapshot())
  };

  // Use the real child component through a fresh ask-to-direct header render.
  useStorage(memoryLocalStorage());
  const chatMemo = mountWiredClient().entry('side-memo-chat-memo');
  const injected = chatMemo.inject();
  injected.preferences.set('chatSaveAction', 'prompts');
  injected.preferences.set('openAfterSave', false);
  const direct = runtime.render(chatMemo.component, { ...injected, t: (key) => key, useChat: props.useChat });
  runtime.reset();
  const directProps = { ...direct.props, notes, openRequest, reveal: props.reveal };
  let tree = runtime.render(direct.type, directProps);
  let button = find(tree, (node) => node.type === 'button' && node.props['data-side-memo-chat-memo'] === 'true');
  assert.ok(button);
  assert.equal(button.props['aria-haspopup'], undefined);
  assert.equal(button.props['data-mode'], 'prompts');
  assert.equal(button.props['aria-label'], 'chat.direct.prompts');
  button.props.onClick();
  assert.equal(notes.created.length, 1);
  assert.ok(notes.created[0].body.includes('Question from me'));
  assert.ok(!notes.created[0].body.includes('Answer from assistant'));
  assert.equal(openRequest.getSnapshot(), null, 'quiet save must not queue a panel selection');
  assert.equal(reveals, 0, 'quiet save must not open the panel');
  tree = runtime.render(direct.type, directProps);
  button = find(tree, (node) => node.type === 'button' && node.props['data-side-memo-chat-memo'] === 'true');
  assert.equal(button.props['data-state'], 'saved');
  assert.equal(button.props['aria-label'], 'chat.saved');

  runtime.reset();
  injected.preferences.set('chatSaveAction', 'chat');
  injected.preferences.set('openAfterSave', true);
  const whole = runtime.render(chatMemo.component, { ...injected, t: (key) => key, useChat: props.useChat });
  runtime.reset();
  tree = runtime.render(whole.type, { ...whole.props, notes, openRequest, reveal: props.reveal });
  button = find(tree, (node) => node.type === 'button' && node.props['data-side-memo-chat-memo'] === 'true');
  assert.equal(button.props['data-mode'], 'chat');
  button.props.onClick();
  assert.equal(notes.created.length, 2);
  assert.ok(notes.created[1].body.includes('Question from me'));
  assert.ok(notes.created[1].body.includes('Answer from assistant'));
  assert.equal(openRequest.getSnapshot(), notes.created[1].id);
  assert.equal(reveals, 1);
});
