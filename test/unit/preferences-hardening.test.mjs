// Runtime edge cases for the expanded preferences: stale drags after the
// setting is turned off, and repeated saves restarting transient feedback.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { loadClient, memoryLocalStorage } from '../support/load-client.mjs';

const MEMO_MIME = 'application/x-dsh-side-memo';

function depsChanged(previous, next) {
  if (previous === undefined || next === undefined) return true;
  if (previous.length !== next.length) return true;
  return previous.some((value, index) => !Object.is(value, next[index]));
}

/** Minimal hook runtime that actually runs effects and preserves memoized values. */
function createRuntime() {
  let slots = [];
  let cursor = 0;
  let pendingEffects = [];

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
      if (!(index in slots)) {
        slots[index] = { value: typeof initial === 'function' ? initial() : initial };
      }
      const slot = slots[index];
      return [slot.value, (next) => {
        slot.value = typeof next === 'function' ? next(slot.value) : next;
      }];
    },
    useRef(initial) {
      const index = cursor++;
      if (!(index in slots)) slots[index] = { current: initial };
      return slots[index];
    },
    useMemo(factory, deps) {
      const index = cursor++;
      const slot = slots[index];
      if (slot === undefined || depsChanged(slot.deps, deps)) {
        slots[index] = { value: factory(), deps };
      }
      return slots[index].value;
    },
    useEffect(effect, deps) {
      const index = cursor++;
      if (!(index in slots)) slots[index] = {};
      const slot = slots[index];
      if (depsChanged(slot.deps, deps)) {
        pendingEffects.push({ slot, effect, deps });
      }
    },
    useLayoutEffect(effect, deps) {
      React.useEffect(effect, deps);
    }
  };

  function flushEffects() {
    const queued = pendingEffects;
    pendingEffects = [];
    for (const entry of queued) {
      if (entry.slot !== undefined && typeof entry.slot.cleanup === 'function') entry.slot.cleanup();
      const cleanup = entry.effect();
      entry.slot.deps = entry.deps;
      entry.slot.cleanup = typeof cleanup === 'function' ? cleanup : null;
    }
  }

  return {
    React,
    render(component, props) {
      cursor = 0;
      const tree = component(props);
      flushEffects();
      return tree;
    },
    reset() {
      for (const slot of slots) {
        if (slot !== undefined && typeof slot.cleanup === 'function') slot.cleanup();
      }
      slots = [];
      cursor = 0;
      pendingEffects = [];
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

function findAll(tree, predicate) {
  const found = [];
  walk(tree, (node) => {
    if (predicate(node)) found.push(node);
  });
  return found;
}

const runtime = createRuntime();
const wired = await loadClient({ react: runtime.React });

function mountWiredClient() {
  const registrations = [];
  wired.moduleExports.apply({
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
  });
  return registrations;
}

function note(id, overrides = {}) {
  return {
    id,
    title: '',
    body: '',
    content: [{ type: 'text', text: '' }],
    createdAt: 0,
    updatedAt: 0,
    favorite: false,
    labels: [],
    ...overrides
  };
}

function fakeNotes(notes) {
  const snapshot = { notes, images: {}, imagesReady: true, imagesAvailable: true, saveFailed: false };
  return {
    limits: { maxNotes: 300, maxTitle: 120, maxBody: 8000, maxImages: 20 },
    subscribe() {
      return () => {};
    },
    getSnapshot() {
      return snapshot;
    },
    ensureImages() {
      return Promise.resolve();
    }
  };
}

test('turning drag-to-chat off stops accepting already-started memo drags', () => {
  runtime.reset();
  const storage = memoryLocalStorage();
  globalThis.localStorage = storage;
  const win = globalThis.window;
  const originalAdd = win.addEventListener;
  const originalRemove = win.removeEventListener;
  const listeners = new Map();
  win.addEventListener = (type, listener) => {
    if (!listeners.has(type)) listeners.set(type, new Set());
    listeners.get(type).add(listener);
  };
  win.removeEventListener = (type, listener) => {
    if (listeners.has(type)) listeners.get(type).delete(listener);
  };
  const emit = (type, event) => {
    for (const listener of listeners.get(type) || []) listener(event);
  };
  try {
    const registrations = mountWiredClient();
    const preferences = registrations.find((entry) => entry.id === 'dsh-side-memo').inject().preferences;
    const body = registrations.find((entry) => entry.name === 'sidebar.right.pane.tab' && entry.key === 'dsh-side-memo');
    const notes = fakeNotes([
      note('a', { title: 'Zebra', body: 'Drag me into the chat', updatedAt: 10 })
    ]);
    const inserted = [];
    const props = {
      t: (key) => key,
      notes,
      preferences,
      inputActions: {
        captureInsertion() {
          return { caret: 0 };
        },
        insertText(text, span) {
          inserted.push({ text, span });
          return true;
        }
      }
    };
    let tree = runtime.render(body.component, props);
    assert.equal(findAll(tree, (node) => node.type === 'li')[0].props.draggable, true);
    assert.ok(listeners.get('drop')?.size > 0, 'the memo drag/drop listeners should be installed');

    const composer = {
      isContentEditable: true,
      getAttribute() {
        return null;
      }
    };
    const target = {
      closest(selector) {
        return selector === '[data-composer-input]' ? composer : null;
      }
    };
    const payload = JSON.stringify({ v: 1, id: 'a', title: 'Zebra', text: 'Drag me into the chat' });
    const dataTransfer = {
      types: [MEMO_MIME, 'text/plain'],
      getData(type) {
        if (type === MEMO_MIME) return payload;
        if (type === 'text/plain') return 'Drag me into the chat';
        return '';
      }
    };
    const dragEvent = () => ({
      dataTransfer,
      target,
      defaultPrevented: false,
      propagationStopped: false,
      dropEffect: 'none',
      preventDefault() {
        this.defaultPrevented = true;
      },
      stopPropagation() {
        this.propagationStopped = true;
      }
    });

    const enabledOver = dragEvent();
    emit('dragover', enabledOver);
    assert.equal(enabledOver.defaultPrevented, true, 'an enabled memo drag highlights the composer');
    const enabledDrop = dragEvent();
    emit('drop', enabledDrop);
    assert.deepEqual(inserted, [{ text: 'Drag me into the chat', span: { caret: 0 } }]);
    runtime.render(body.component, props);

    preferences.set('enableDragToChat', false);
    tree = runtime.render(body.component, props);
    assert.equal(findAll(tree, (node) => node.type === 'li')[0].props.draggable, false);
    assert.equal(findAll(tree, (node) => node.props?.className === 'dsm-foot-hint').length, 0);

    const disabledOver = dragEvent();
    emit('dragover', disabledOver);
    assert.equal(disabledOver.defaultPrevented, false, 'a disabled memo drag must not advertise a composer drop');
    assert.equal(disabledOver.dropEffect, 'none');

    const disabledDrop = dragEvent();
    emit('drop', disabledDrop);
    assert.equal(inserted.length, 1, 'a memo drag that started before disabling must not insert text');
    assert.equal(disabledDrop.defaultPrevented, true, 'the plain-text fallback must be blocked too');
    assert.equal(disabledDrop.propagationStopped, true);

    preferences.set('enableDragToChat', true);
    runtime.render(body.component, props);
    const reenabledDrop = dragEvent();
    emit('drop', reenabledDrop);
    assert.equal(inserted.length, 2, 're-enabling restores dropping without remounting the panel');
  } finally {
    runtime.reset();
    win.addEventListener = originalAdd;
    win.removeEventListener = originalRemove;
  }
});

test('saving the same chat again restarts the success feedback timer', () => {
  runtime.reset();
  globalThis.localStorage = memoryLocalStorage();
  let now = 0;
  let nextTimer = 1;
  const timers = new Map();
  const originalSetTimeout = globalThis.setTimeout;
  const originalClearTimeout = globalThis.clearTimeout;
  globalThis.setTimeout = (callback, delay) => {
    const id = nextTimer++;
    timers.set(id, { callback, at: now + (Number(delay) || 0) });
    return id;
  };
  globalThis.clearTimeout = (id) => {
    timers.delete(id);
  };
  const tick = (ms) => {
    now += ms;
    while (true) {
      const due = [...timers.entries()]
        .filter(([, timer]) => timer.at <= now)
        .sort((left, right) => left[1].at - right[1].at || left[0] - right[0])[0];
      if (due === undefined) break;
      timers.delete(due[0]);
      due[1].callback();
    }
  };
  try {
    const registrations = mountWiredClient();
    const chatEntry = registrations.find((entry) => entry.id === 'side-memo-chat-memo');
    const injected = chatEntry.inject();
    injected.preferences.set('chatSaveAction', 'prompts');
    injected.preferences.set('openAfterSave', false);
    const chat = {
      order: ['u'],
      nodes: new Map([
        ['u', { kind: 'user', data: { content: [{ type: 'text', text: 'Remember this prompt' }] } }]
      ])
    };
    const useChat = (selector) => selector(chat);
    const wrapper = runtime.render(chatEntry.component, { ...injected, t: (key) => key, useChat });
    runtime.reset();

    let created = 0;
    const notes = {
      create(draft) {
        created += 1;
        return { id: 'note-' + created, ...draft };
      },
      flush() {},
      getSnapshot() {
        return { saveFailed: false };
      }
    };
    const openRequest = wired.hook.createOpenRequestStore();
    let reveals = 0;
    const props = {
      ...wrapper.props,
      notes,
      openRequest,
      reveal() {
        reveals += 1;
      }
    };
    const buttonOf = (tree) => findAll(tree, (node) => node.type === 'button' && node.props['data-side-memo-chat-memo'] === 'true')[0];
    let tree = runtime.render(wrapper.type, props);
    assert.equal(buttonOf(tree).props['data-state'], 'idle');
    assert.equal(timers.size, 0);

    buttonOf(tree).props.onClick();
    tree = runtime.render(wrapper.type, props);
    assert.equal(buttonOf(tree).props['data-state'], 'saved');
    assert.equal(created, 1);
    assert.equal(reveals, 0, 'quiet saves still do not reveal the panel');
    assert.equal(timers.size, 1);

    tick(1000);
    assert.equal(buttonOf(tree).props['data-state'], 'saved');
    buttonOf(tree).props.onClick();
    tree = runtime.render(wrapper.type, props);
    assert.equal(created, 2, 'a second click saves another memo');
    assert.equal(timers.size, 1, 'the earlier timer is replaced instead of running alongside');

    tick(1000);
    assert.equal(buttonOf(tree).props['data-state'], 'saved', 'the second save still shows feedback 1000 ms later');
    assert.equal(buttonOf(tree).props['aria-label'], 'chat.saved');
    tick(600);
    tree = runtime.render(wrapper.type, props);
    assert.equal(buttonOf(tree).props['data-state'], 'idle', 'feedback clears when the restarted timer expires');
    assert.equal(timers.size, 0);
  } finally {
    runtime.reset();
    globalThis.setTimeout = originalSetTimeout;
    globalThis.clearTimeout = originalClearTimeout;
  }
});
