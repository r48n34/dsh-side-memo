/**
 * Shared domain types for the side-memo client plugin.
 *
 * These describe the values the plugin stores, hands to the DSH loader, and
 * exposes to tests. Nothing here is emitted: every import of this module is a
 * type-only import, so the compiled client stays a single CommonJS module.
 */

export interface TextBlock {
  type: 'text';
  text: string;
}

export interface ImageBlock {
  type: 'image';
  id: string;
  /**
   * Optional display size in CSS pixels. Omitted means "natural size, fitted
   * to the editor width"; the stored image bytes are never re-encoded, so this
   * is purely how the image is presented inside a memo.
   */
  width?: number;
  height?: number;
}

export interface ImageSize {
  width: number;
  height: number;
}

export type ImageResizeHandle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';

export interface ImageResizeInput {
  width: number;
  height: number;
  handle: ImageResizeHandle;
  dx: number;
  dy: number;
  /** Shift: change each affected axis independently instead of scaling. */
  free?: boolean;
  /** Alt: resize symmetrically around the center. */
  fromCenter?: boolean;
  maxWidth?: number;
  maxHeight?: number;
}

export type NoteBlock = TextBlock | ImageBlock;

export interface Note {
  id: string;
  title: string;
  body: string;
  content: NoteBlock[];
  createdAt: number;
  updatedAt: number;
  favorite: boolean;
  labels: string[];
}

export interface NotePatch {
  title?: string;
  body?: string;
  content?: unknown;
  favorite?: boolean;
  labels?: unknown;
}

export interface FittedContent {
  content: NoteBlock[];
  body: string;
}

export interface ImageRecord {
  id: string;
  src: string;
  width: number;
  height: number;
  size: number;
  createdAt: number;
}

export type ImageMap = Record<string, ImageRecord>;

export interface NotesSnapshot {
  notes: Note[];
  images: ImageMap;
  imagesReady: boolean;
  imagesAvailable: boolean;
  saveFailed: boolean;
}

export interface NotesLimits {
  maxNotes: number;
  maxTitle: number;
  maxBody: number;
  maxImages: number;
}

export type AddImageResult =
  | { ok: true; record: ImageRecord }
  | { ok: false; reason: 'unavailable' | 'unsupported' | 'quota' | 'budget' };

export interface ImportEntry {
  title?: unknown;
  body?: unknown;
  labels?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
  favorite?: unknown;
}

export interface ImportResult {
  added: number;
  skipped: number;
  limit: number;
}

export interface ImportedNote {
  title: string;
  body: string;
  favorite: boolean;
  labels: string[];
  createdAt: number;
  updatedAt: number;
}

export interface NotesStore {
  subscribe(listener: () => void): () => void;
  getSnapshot(): NotesSnapshot;
  create(draft?: ChatMemoDraft): Note | undefined;
  update(id: string, patch: NotePatch): Note | undefined;
  setFavorite(id: string, favorite: boolean): Note | undefined;
  duplicate(id: string): Note | undefined;
  remove(id: string): boolean;
  importMany(entries: ImportEntry[]): ImportResult;
  flush(): void;
  addImage(record: unknown): Promise<AddImageResult>;
  /**
   * Hydrate the inline-image cache from IndexedDB. Deliberately lazy: the
   * notes panel/drawer calls it when that surface actually mounts, so opening
   * a Session never pays for image records the user is not looking at.
   * Idempotent; a failed load resolves with `imagesAvailable: false`.
   */
  ensureImages(): Promise<void>;
  collectOrphans(): Promise<void>;
  limits: NotesLimits;
}

export interface DrawerStore {
  /** Selection to carry into the sidebar if a Session starts mid-edit. */
  editingId: string | null;
  subscribe(listener: () => void): () => void;
  getSnapshot(): boolean;
  set(value: unknown): void;
  toggle(): void;
}

export interface MountedSessionStore {
  getSnapshot(): string | undefined;
  subscribe(listener: () => void): () => void;
}

export interface MountedBinding {
  getSnapshot(): string | undefined;
  subscribe(listener: () => void): () => void;
}

/**
 * One-shot hand-off telling the notes surface which memo to open. Used by the
 * "save chat as memo" header button: the memo is created and written first,
 * then this asks an already-mounted (or about-to-mount) notes body to select
 * it, which also works while the drawer hosts the notes.
 */
export interface OpenRequestStore {
  subscribe(listener: () => void): () => void;
  getSnapshot(): string | null;
  set(id: string | null): void;
}

/** Entry points whose launcher buttons can be shown or hidden in Settings. */
export type ButtonKey = 'panel' | 'saveChat' | 'savePrompt';

export type ButtonVisibility = Record<ButtonKey, boolean>;

/** Immutable view of the saved launcher-button preferences. */
export interface ButtonVisibilitySnapshot {
  buttons: ButtonVisibility;
  saveFailed: boolean;
}

export interface ButtonVisibilityStore {
  subscribe(listener: () => void): () => void;
  getSnapshot(): ButtonVisibilitySnapshot;
  toggle(key: ButtonKey): void;
  reset(): void;
  /** Detach browser listeners owned by this store generation. */
  dispose(): void;
}

/** How the notes list is ordered. Favorites can be pinned independently. */
export type MemoSortOrder = 'updated' | 'created' | 'title';

/** What clicking the header's save-chat button does directly. */
export type ChatSaveAction = 'ask' | 'chat' | 'prompts';

/** Browser-local preferences beyond shortcut visibility. */
export interface NotesPreferences {
  openAfterSave: boolean;
  chatSaveAction: ChatSaveAction;
  sortOrder: MemoSortOrder;
  pinFavorites: boolean;
  showPreviews: boolean;
  groupByLabel: boolean;
  spellCheck: boolean;
  includeTitleOnCopy: boolean;
  enableDragToChat: boolean;
}

/** Immutable view of the saved general preferences. */
export interface NotesPreferencesSnapshot {
  preferences: NotesPreferences;
  saveFailed: boolean;
}

export interface NotesPreferencesStore {
  subscribe(listener: () => void): () => void;
  getSnapshot(): NotesPreferencesSnapshot;
  set<K extends keyof NotesPreferences>(key: K, value: NotesPreferences[K]): void;
  reset(): void;
  /** Detach browser listeners owned by this store generation. */
  dispose(): void;
}

export type Translator = (key: string, params?: Record<string, unknown>) => string;

export type LooseTranslateProps = {
  t?: Translator;
};

export interface EditorState {
  content: NoteBlock[];
  body: string;
  length: number;
  truncated: boolean;
}

export type ImageSource = ImageBitmap | { image: HTMLImageElement; url: string };

export type PrepareImageResult =
  | { ok: true; src: string; width: number; height: number; name: string }
  | { ok: false; reason: 'unsupported' | 'tooLarge' };

export interface MemoDragPayload {
  mime: string;
  text: string;
  json: string;
}

export interface DragPayload {
  id: string;
  title: string;
  text: string;
}

export type DropPlan =
  | { kind: 'ignore' }
  | { kind: 'insert'; editor: HTMLElement; payload: DragPayload };

export interface ComposerInputActions {
  captureInsertion(): unknown;
  insertText(text: string, span: unknown): unknown;
}

export interface ZipFile {
  name: string;
  data: Uint8Array;
}

export interface XlsxTextPart {
  name: string;
  text: string;
}

export interface SessionSummary {
  blank?: boolean;
}

export interface SessionsSnapshot {
  byId?: Record<string, SessionSummary>;
}

export type UseSessions = (
  selector: (snapshot: SessionsSnapshot | undefined) => boolean | undefined
) => boolean | undefined;

/**
 * The reduced shape of one visible chat node. The chat surface's snapshot is
 * framework-owned; the memo export only reads the kind and the two block lists
 * that carry text (user content and assistant blocks) and ignores the rest.
 */
export interface ChatNodeLike {
  kind?: string;
  data?: {
    content?: unknown;
    blocks?: unknown;
  } | null;
}

/** The visible-node view of a chat snapshot (the part `useChat` exposes). */
export interface ChatSnapshotLike {
  order?: string[];
  nodes?: { get(key: string): ChatNodeLike | undefined } | null;
}

/** The chat surface's standard hook, as a session-scope slot component sees it. */
export type UseChat = <T>(selector: (snapshot: ChatSnapshotLike) => T) => T;

export interface ChatMemoEntry {
  role: 'user' | 'assistant';
  text: string;
}

/** What a chat memo should contain: the whole exchange or only the user's prompts. */
export type ChatMemoMode = 'chat' | 'prompts';

/** Localised heading/fallback strings for a generated memo. */
export interface ChatMemoLabels {
  you: string;
  assistant: string;
  fallbackTitle: string;
}

export interface ChatMemoDraft {
  title: string;
  body: string;
  messages: number;
  truncated: boolean;
}
