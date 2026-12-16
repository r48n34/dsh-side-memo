// Chat → memo: transcript extraction, draft shaping and the open-request store.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { createFakeIndexedDB, loadClient, memoryLocalStorage } from '../support/load-client.mjs';

const { hook, moduleExports } = await loadClient();
const { chatMemoDraft, chatMemoEntries, createOpenRequestStore, createNotesStore, constants, promptMemoDraft } = hook;
const { MAX_BODY, MAX_TITLE } = constants;

const LABELS = { you: 'You', assistant: 'Assistant', fallbackTitle: 'Chat memo' };

function userNode(text) {
  return { kind: 'user', data: { content: [{ type: 'text', text }] } };
}

function assistantNode(text) {
  return { kind: 'assistant-step', data: { blocks: [{ kind: 'text', text }] } };
}

// ---------------------------------------------------------------------------
// chatMemoEntries
// ---------------------------------------------------------------------------

test('chatMemoEntries keeps user and assistant text in order', () => {
  const entries = chatMemoEntries([
    userNode('hello'),
    { kind: 'turn-process', data: {} },
    assistantNode('hi there'),
    { kind: 'assistant', data: { blocks: [{ kind: 'text', text: 'final answer' }] } },
    { kind: 'tool-call', data: {} },
    { kind: 'tool-result', data: {} }
  ]);
  assert.deepEqual(entries, [
    { role: 'user', text: 'hello' },
    { role: 'assistant', text: 'hi there' },
    { role: 'assistant', text: 'final answer' }
  ]);
});

test('chatMemoEntries skips non-text blocks and empty turns', () => {
  const entries = chatMemoEntries([
    { kind: 'user', data: { content: [{ type: 'image', id: 'img-1' }] } },
    { kind: 'assistant-step', data: { blocks: [{ kind: 'reasoning', text: 'thinking' }] } },
    { kind: 'assistant-step', data: { blocks: [{ kind: 'tool-call', text: '' }] } },
    { kind: 'user', data: { content: [{ type: 'text', text: '  real question  ' }] } },
    { kind: 'assistant-step', data: { blocks: [{ kind: 'text', text: 'answer' }] } }
  ]);
  assert.deepEqual(entries, [
    { role: 'user', text: 'real question' },
    { role: 'assistant', text: 'answer' }
  ]);
});

test('chatMemoEntries treats steering messages as user text', () => {
  const entries = chatMemoEntries([{ kind: 'steering', data: { content: [{ type: 'text', text: 'also check the tests' }] } }]);
  assert.deepEqual(entries, [{ role: 'user', text: 'also check the tests' }]);
});

test('chatMemoEntries survives malformed input', () => {
  assert.deepEqual(chatMemoEntries(undefined), []);
  assert.deepEqual(chatMemoEntries(null), []);
  assert.deepEqual(chatMemoEntries('nope'), []);
  assert.deepEqual(chatMemoEntries([null, 3, 'x', { kind: 'user' }]), []);
});

// ---------------------------------------------------------------------------
// chatMemoDraft: shaping
// ---------------------------------------------------------------------------

test('chatMemoDraft returns null for a conversation without text', () => {
  assert.equal(chatMemoDraft([], LABELS), null);
  assert.equal(chatMemoDraft([{ kind: 'turn-process', data: {} }], LABELS), null);
  assert.equal(chatMemoDraft(undefined, LABELS), null);
});

test('chatMemoDraft titles from the first user message and labels each turn', () => {
  const draft = chatMemoDraft([userNode('How do I reset the sidebar?'), assistantNode('Open the panel menu.')], LABELS);
  assert.notEqual(draft, null);
  assert.equal(draft.title, 'How do I reset the sidebar?');
  assert.equal(draft.body, 'You:\nHow do I reset the sidebar?\n\nAssistant:\nOpen the panel menu.');
  assert.equal(draft.messages, 2);
  assert.equal(draft.truncated, false);
});

test('chatMemoDraft collapses whitespace and caps the derived title', () => {
  const draft = chatMemoDraft([userNode('  one\n\n  two   three  ')], LABELS);
  assert.equal(draft.title, 'one two three');

  const long = chatMemoDraft([userNode('word '.repeat(60))], LABELS);
  assert.ok(long.title.length <= MAX_TITLE, 'title must fit the memo limit');
  assert.ok(long.title.length <= 80, 'derived titles stay short');
});

test('chatMemoDraft falls back to the localised title without a user turn', () => {
  const draft = chatMemoDraft([assistantNode('A standalone answer.')], LABELS);
  assert.equal(draft.title, 'Chat memo');
  assert.equal(draft.body, 'Assistant:\nA standalone answer.');
});

test('chatMemoDraft normalises CRLF from the transcript', () => {
  const draft = chatMemoDraft([userNode('line one\r\nline two\rold mac')], LABELS);
  assert.equal(draft.body, 'You:\nline one\nline two\nold mac');
});

test('chatMemoDraft keeps only the newest turns when the transcript is too long', () => {
  const nodes = [];
  for (let index = 0; index < 20; index += 1) {
    nodes.push(userNode('TURN' + index + ' ' + 'u'.repeat(600)));
    nodes.push(assistantNode('REPLY' + index + ' ' + 'a'.repeat(600)));
  }
  const draft = chatMemoDraft(nodes, LABELS);
  assert.ok(draft !== null);
  assert.equal(draft.truncated, true);
  assert.ok(draft.body.length <= MAX_BODY, 'body must fit the memo limit');
  assert.equal(draft.body.includes('TURN0 '), false, 'oldest turn is dropped');
  assert.ok(draft.body.includes('REPLY19'), 'newest turn is kept');
  assert.ok(draft.messages < 40, 'only the tail of the conversation is stored');
  // The title still comes from the first user turn.
  assert.ok(draft.title.startsWith('TURN0'));
});

test('chatMemoDraft trims an oversized single turn to its tail', () => {
  const text = 'BEGIN ' + 'x'.repeat(MAX_BODY) + ' END';
  const draft = chatMemoDraft([userNode(text)], LABELS);
  assert.ok(draft !== null);
  assert.equal(draft.truncated, true);
  assert.ok(draft.body.length <= MAX_BODY, 'body must fit the memo limit');
  assert.equal(draft.body.includes('BEGIN'), false, 'head is dropped');
  assert.ok(draft.body.includes('END'), 'the newest words survive');
});

test('chatMemoDraft counts the heading and separators at the exact limit', () => {
  const prefix = 'You:\nfirst\n\nAssistant:\n';
  const text = 'x'.repeat(MAX_BODY - prefix.length);
  const exact = chatMemoDraft([userNode('first'), assistantNode(text)], LABELS);
  assert.equal(exact.body, prefix + text);
  assert.equal(exact.truncated, false);
  const overflow = chatMemoDraft([userNode('first'), assistantNode(text + '!')], LABELS);
  assert.deepEqual(overflow, {
    title: 'first',
    body: 'Assistant:\n' + text + '!',
    messages: 1,
    truncated: true
  });
});

// ---------------------------------------------------------------------------
// Chat draft → notes store integration
// ---------------------------------------------------------------------------

test('a chat draft can be written into a fresh memo', async () => {
  globalThis.localStorage = memoryLocalStorage();
  globalThis.indexedDB = createFakeIndexedDB();
  const store = createNotesStore();
  const draft = chatMemoDraft([userNode('remember this'), assistantNode('saved for later')], LABELS);
  assert.ok(draft !== null);
  const note = store.create();
  assert.ok(note !== undefined);
  store.update(note.id, { title: draft.title, body: draft.body });
  const saved = store.getSnapshot().notes.find((candidate) => candidate.id === note.id);
  assert.ok(saved !== undefined);
  assert.equal(saved.title, 'remember this');
  assert.equal(saved.body, draft.body);
  assert.equal(saved.content.map((block) => block.text).join('\n'), draft.body);
  store.flush();
});

// ---------------------------------------------------------------------------
// createOpenRequestStore
// ---------------------------------------------------------------------------

test('createOpenRequestStore hands one memo id to one consumer', () => {
  const store = createOpenRequestStore();
  assert.equal(store.getSnapshot(), null);

  let notifications = 0;
  const unsubscribe = store.subscribe(() => {
    notifications += 1;
  });

  store.set('note-1');
  assert.equal(store.getSnapshot(), 'note-1');
  assert.equal(notifications, 1);

  // Setting the same id again is a no-op rather than a re-notification.
  store.set('note-1');
  assert.equal(notifications, 1);

  store.set(null);
  assert.equal(store.getSnapshot(), null);
  assert.equal(notifications, 2);

  // Empty/falsy ids are treated as "no request".
  store.set('');
  assert.equal(store.getSnapshot(), null);
  assert.equal(notifications, 2);

  unsubscribe();
  store.set('note-2');
  assert.equal(notifications, 2);
  assert.equal(store.getSnapshot(), 'note-2');
});

// ---------------------------------------------------------------------------
// apply() wiring
// ---------------------------------------------------------------------------

/**
 * Minimal DshClientContext stand-in: records slot registrations and runs every
 * `ctx.effect` factory once, which is enough to prove what apply() contributes
 * to a real host.
 */
function createFakeCtx() {
  const registrations = [];
  const effects = [];
  const tabs = [];
  const opened = [];
  const ctx = {
    effect(factory, label) {
      effects.push(label);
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
      register(config) {
        tabs.push(config);
      }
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
      openTab(kind) {
        opened.push(kind);
      }
    }
  };
  return { ctx, registrations, effects, tabs, opened };
}

test('DSH startup and idle flush skip storage, then chat can save before the panel opens', () => {
  const seed = { version: 3, notes: [{ id: 'existing', body: 'Keep me' }] };
  const storage = memoryLocalStorage({ [constants.STORAGE_KEY]: JSON.stringify(seed) });
  const read = storage.getItem;
  let reads = 0;
  storage.getItem = (key) => {
    // Button visibility is a tiny separate preference read at startup; this
    // test guards lazy loading of the notes themselves.
    if (key === constants.STORAGE_KEY) reads += 1;
    return read(key);
  };
  globalThis.localStorage = storage;
  const { ctx, registrations } = createFakeCtx();
  moduleExports.apply(ctx);
  const chat = registrations.find((entry) => entry.id === 'side-memo-chat-memo').inject();
  const panel = registrations.find((entry) => entry.name === 'sidebar.right.pane.tab').inject();
  assert.equal(chat.notes, panel.notes);
  chat.notes.flush();
  assert.equal(reads, 0);

  let changes = 0;
  chat.notes.subscribe(() => { changes += 1; });
  const draft = chatMemoDraft([userNode('first'), assistantNode('answer')], LABELS);
  const saved = chat.notes.create(draft);
  chat.notes.flush();
  assert.equal(changes, 1);
  assert.equal(saved.body, draft.body);
  assert.equal(saved.title, draft.title);
  assert.equal(panel.notes.getSnapshot().notes[1].body, 'Keep me');
  assert.equal(panel.notes.getSnapshot(), chat.notes.getSnapshot());
  assert.equal(reads, 1);
  assert.deepEqual(JSON.parse(read(constants.STORAGE_KEY)).notes.map((note) => note.id), [saved.id, 'existing']);
});

test('the sidebar opens the memo being edited when DSH replaces the drawer', () => {
  const { ctx, registrations, opened } = createFakeCtx();
  let session;
  let notify;
  ctx.sidebarRight.mounted = {
    getSnapshot: () => session,
    subscribe(listener) { notify = listener; return () => {}; }
  };
  moduleExports.apply(ctx);
  const { drawer, openRequest } = registrations.find((entry) => entry.id === 'side-memo.drawer').inject();
  drawer.set(true);
  drawer.editingId = 'current';
  session = 'first-session';
  notify();
  assert.equal(drawer.getSnapshot(), false);
  assert.deepEqual(opened, [constants.KIND]);
  assert.equal(openRequest.getSnapshot(), 'current');
});

test('apply registers the chat-memo button beside the Side Memo toggle', () => {
  const { ctx, registrations } = createFakeCtx();
  moduleExports.apply(ctx);

  const headerEntries = registrations.filter((entry) => entry.name === 'conversation.session.header.utilities');
  assert.deepEqual(headerEntries.map((entry) => entry.id).sort(), ['side-memo-chat-memo', 'side-memo-toggle']);
  assert.deepEqual(headerEntries.map((entry) => entry.order).sort(), [30, 31]);

  const chatMemo = headerEntries.find((entry) => entry.id === 'side-memo-chat-memo');
  assert.equal(typeof chatMemo.component, 'function');
  assert.equal(typeof chatMemo.inject, 'function');

  const injected = chatMemo.inject();
  assert.equal(typeof injected.reveal, 'function');
  assert.equal(typeof injected.notes.create, 'function');
  assert.equal(injected.openRequest.getSnapshot(), null);
  assert.equal(typeof injected.buttonVisibility.getSnapshot, 'function');
  assert.deepEqual(injected.buttonVisibility.getSnapshot().buttons, {
    panel: true, saveChat: true, savePrompt: true
  });

  // The wrapper is a hook component (visibility subscription plus the host's
  // chat hook); the unit React stub cannot render hooks, so its render path is
  // covered by the visibility-store tests and desktop verification.

  const promptMemo = registrations.find((entry) => entry.id === 'side-memo.prompt-memo');
  assert.ok(promptMemo, 'the prompt-memo button should be registered');
  assert.equal(promptMemo.name, 'shell.overlay');
  assert.equal(promptMemo.order, 45);
  assert.equal(typeof promptMemo.component, 'function');
  const promptInjected = promptMemo.inject();
  assert.equal(typeof promptInjected.reveal, 'function');
  assert.equal(typeof promptInjected.notes.create, 'function');
  assert.equal(promptInjected.openRequest.getSnapshot(), null);
  assert.equal(promptInjected.buttonVisibility, injected.buttonVisibility);

  // The overlay component itself is exercised through promptMemoDraft below; the
  // React stub cannot run hooks, so its render path stays out of this test.
});

// ---------------------------------------------------------------------------
// prompts-only mode
// ---------------------------------------------------------------------------

test('prompts mode keeps only what the user sent', () => {
  const entries = chatMemoEntries(
    [userNode('first'), assistantNode('reply'), userNode('second'), assistantNode('reply two')],
    'prompts'
  );
  assert.deepEqual(entries, [
    { role: 'user', text: 'first' },
    { role: 'user', text: 'second' }
  ]);
});

test('prompts mode writes a prompt-only transcript', () => {
  const draft = chatMemoDraft([userNode('first question'), assistantNode('long answer')], LABELS, 'prompts');
  assert.equal(draft.title, 'first question');
  assert.equal(draft.body, 'You:\nfirst question');
  assert.equal(draft.messages, 1);
  assert.equal(draft.truncated, false);
});

test('prompts mode returns null when the user has not prompted yet', () => {
  assert.equal(chatMemoDraft([assistantNode('only a reply')], LABELS, 'prompts'), null);
  assert.equal(chatMemoDraft([], LABELS, 'prompts'), null);
});

test('chat mode stays the default when no mode is passed', () => {
  const nodes = [userNode('question'), assistantNode('answer')];
  assert.deepEqual(chatMemoEntries(nodes), chatMemoEntries(nodes, 'chat'));
  assert.deepEqual(chatMemoDraft(nodes, LABELS), chatMemoDraft(nodes, LABELS, 'chat'));
});

// ---------------------------------------------------------------------------
// promptMemoDraft (one prompt -> one memo)
// ---------------------------------------------------------------------------

test('promptMemoDraft writes one prompt verbatim into a memo draft', () => {
  const draft = promptMemoDraft('  how do I reset the cache?  ', LABELS);
  assert.deepEqual(draft, {
    title: 'how do I reset the cache?',
    body: 'how do I reset the cache?',
    messages: 1,
    truncated: false
  });
});

test('promptMemoDraft collapses the title but keeps prompt line breaks in the body', () => {
  const prompt = 'line one\n\nline two\twith tab';
  const draft = promptMemoDraft(prompt, LABELS);
  assert.equal(draft.title, 'line one line two with tab');
  assert.equal(draft.body, prompt);
});

test('promptMemoDraft caps the derived title without touching the body', () => {
  const prompt = 'x'.repeat(MAX_TITLE + 40);
  const draft = promptMemoDraft(prompt, LABELS);
  assert.equal(draft.title.length, Math.min(80, MAX_TITLE));
  assert.equal(draft.body, prompt);
});

test('promptMemoDraft normalises CRLF prompts', () => {
  const draft = promptMemoDraft('first\r\nsecond', LABELS);
  assert.equal(draft.body, 'first\nsecond');
});

test('promptMemoDraft returns null for blank prompts', () => {
  assert.equal(promptMemoDraft('', LABELS), null);
  assert.equal(promptMemoDraft('   \n  ', LABELS), null);
  assert.equal(promptMemoDraft(undefined, LABELS), null);
  assert.equal(promptMemoDraft(42, LABELS), null);
});

test('promptMemoDraft keeps the tail of an oversized prompt', () => {
  const prompt = 'BEGIN' + 'x'.repeat(MAX_BODY) + 'END';
  const draft = promptMemoDraft(prompt, LABELS);
  assert.equal(draft.body.length, MAX_BODY);
  assert.equal(draft.truncated, true);
  assert.ok(draft.body.endsWith('END'));
  assert.ok(!draft.body.includes('BEGIN'));
});

test('a prompt draft can be written into a fresh memo', async () => {
  const store = createNotesStore({ storage: memoryLocalStorage(), images: createFakeIndexedDB() });
  const note = store.create();
  const draft = promptMemoDraft('summarise the build log', LABELS);
  store.update(note.id, { title: draft.title, body: draft.body });
  const saved = store.getSnapshot().notes.find((candidate) => candidate.id === note.id);
  assert.equal(saved.title, 'summarise the build log');
  assert.equal(saved.body, 'summarise the build log');
  assert.equal(saved.content[0].text, 'summarise the build log');
  store.flush();
});
