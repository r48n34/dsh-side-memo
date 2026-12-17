// Notes UI reads the shared preferences for ordering, previews, drag, grouping, and spelling.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { loadClient, memoryLocalStorage } from '../support/load-client.mjs';

const { hook } = await loadClient();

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
    useRef(initial) {
      const index = cursor++;
      if (!(index in states)) states[index] = { current: initial };
      return states[index];
    },
    useMemo(factory) {
      return factory();
    },
    useEffect() {
      return undefined;
    },
    useLayoutEffect() {
      return undefined;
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
const { moduleExports } = await loadClient({ react: runtime.React });
const registrations = [];
moduleExports.apply({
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

function textOf(node) {
  if (node === null || node === undefined) return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(textOf).join('');
  return node.props === undefined ? '' : textOf(node.props.children);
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

test('list rows follow preferences for ordering, grouping, previews, drag, and spelling', () => {
  runtime.reset();
  globalThis.localStorage = memoryLocalStorage();
  const store = hook.createNotesPreferencesStore();
  const notes = fakeNotes([
    note('a', { title: 'Zebra', body: 'Last updated', createdAt: 100, updatedAt: 300, labels: ['work', 'home'] }),
    note('b', { title: 'alpha', body: 'Old favorite', createdAt: 300, updatedAt: 100, favorite: true, labels: ['home'] }),
    note('c', { title: 'Beta', body: 'Middle created', createdAt: 400, updatedAt: 200 })
  ]);
  const body = registrations.find((entry) => entry.name === 'sidebar.right.pane.tab' && entry.key === 'dsh-side-memo');
  const props = {
    t: (key) => key,
    notes,
    preferences: store,
    inputActions: { captureInsertion() {}, insertText() {} }
  };
  const rowIds = (tree) => findAll(tree, (node) => node.type === 'li' && String(node.props.className).includes('dsm-row')).map((node) => node.props.key);
  const groupLabels = (tree) => findAll(tree, (node) => node.props?.className === 'dsm-group')
    .map((node) => textOf(findAll(node, (child) => child.props?.className === 'dsm-group-title')[0]));
  let tree = runtime.render(body.component, props);

  assert.deepEqual(rowIds(tree), ['b', 'a', 'c'], 'default pinned favorites then recently updated');
  assert.equal(findAll(tree, (node) => node.props?.className === 'dsm-row-snippet').length, 3);
  assert.equal(findAll(tree, (node) => node.type === 'li').every((row) => row.props.draggable === true), true);
  assert.equal(findAll(tree, (node) => node.props?.className === 'dsm-foot-hint').length, 1);
  assert.deepEqual(groupLabels(tree), []);

  store.set('sortOrder', 'created');
  store.set('pinFavorites', false);
  tree = runtime.render(body.component, props);
  assert.deepEqual(rowIds(tree), ['c', 'b', 'a'], 'recently created with favorites unpinned');

  store.set('sortOrder', 'title');
  tree = runtime.render(body.component, props);
  assert.deepEqual(rowIds(tree), ['b', 'c', 'a'], 'title A-Z uses the displayed title and ignores favorites when unpinned');

  store.set('showPreviews', false);
  tree = runtime.render(body.component, props);
  assert.equal(findAll(tree, (node) => node.props?.className === 'dsm-row-snippet').length, 0);
  assert.deepEqual(rowIds(tree), ['b', 'c', 'a'], 'hiding previews does not change searchable or sorted notes');

  store.set('enableDragToChat', false);
  tree = runtime.render(body.component, props);
  assert.equal(findAll(tree, (node) => node.type === 'li').every((row) => row.props.draggable === false), true);
  assert.equal(findAll(tree, (node) => node.props?.className === 'dsm-foot-hint').length, 0);

  const groupButton = findAll(tree, (node) => node.type === 'button' && String(node.props.className).includes('dsm-group-toggle'))[0];
  groupButton.props.onClick();
  assert.equal(store.getSnapshot().preferences.groupByLabel, true, 'toolbar grouping writes the shared preference');
  tree = runtime.render(body.component, props);
  assert.deepEqual(groupLabels(tree), ['#home', '#work', 'labels.untagged']);
  assert.deepEqual(rowIds(tree), ['b', 'a', 'a', 'c'], 'a memo repeats under each label; Untagged comes last');

  findAll(tree, (node) => node.type === 'button' && String(node.props.className).includes('dsm-group-toggle'))[0].props.onClick();
  assert.equal(store.getSnapshot().preferences.groupByLabel, false, 'toolbar can also turn grouping off');
  tree = runtime.render(body.component, props);
  assert.deepEqual(groupLabels(tree), []);

  store.set('groupByLabel', true);
  store.set('spellCheck', false);
  tree = runtime.render(body.component, props);
  findAll(tree, (node) => node.type === 'button' && String(node.props.className).includes('dsm-row-main'))[0].props.onClick();
  tree = runtime.render(body.component, props);
  assert.equal(findAll(tree, (node) => node.props?.className === 'dsm-root')[0].props['data-side-memo'], 'editor');
  const titleInput = findAll(tree, (node) => node.type === 'input' && node.props.className === 'dsm-editor-title')[0];
  const editor = findAll(tree, (node) => node.props?.className === 'dsm-editor-body')[0];
  assert.equal(titleInput.props.spellCheck, false);
  assert.equal(editor.props.spellCheck, false);

  store.set('spellCheck', true);
  tree = runtime.render(body.component, props);
  assert.equal(findAll(tree, (node) => node.props?.className === 'dsm-editor-title')[0].props.spellCheck, true);
  assert.equal(findAll(tree, (node) => node.props?.className === 'dsm-editor-body')[0].props.spellCheck, true);
});
