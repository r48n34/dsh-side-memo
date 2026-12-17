/**
 * Props contracts for the React components this plugin registers into DSH
 * slots. Slot hosts provide the faces the component asks for through `inject`
 * (see `apply`), plus the framework-level helpers such as `useTabInfo` and
 * `useSessions`.
 */

import type { ReactNode } from 'react';

import type {
  ButtonVisibilityStore,
  ComposerInputActions,
  DrawerStore,
  MountedBinding,
  NotesPreferencesStore,
  NotesStore,
  OpenRequestStore,
  Translator,
  UseChat,
  UseSessions
} from './types';

export interface BaseProps {
  t?: Translator;
}

/**
 * Icon wrappers forward every unknown prop (className, data-*, aria-*) to the
 * underlying SVG element, so the contract is intentionally open.
 */
export interface IconProps {
  size?: number;
  children?: ReactNode;
  [key: string]: unknown;
}

export interface NotesBodyProps extends BaseProps {
  notes: NotesStore;
  drawer?: DrawerStore;
  preferences?: NotesPreferencesStore;
  inputActions?: ComposerInputActions | null;
  renderSlot?: unknown;
  /** Set when the chat-memo button asked for a particular memo to open. */
  openRequest?: OpenRequestStore;
}

export interface NotesTitleProps {
  useTabInfo(): { tab: { title: string } };
}

export interface NotesToggleProps extends BaseProps {
  toggle?: () => void;
  /** Injected by the host; omitted callers keep the default visible state. */
  buttonVisibility?: ButtonVisibilityStore;
}

export interface NotesHeroToggleProps extends NotesToggleProps {
  drawer: DrawerStore;
  mountedBinding: MountedBinding;
  useSessions: UseSessions;
}

export interface NotesDrawerProps extends BaseProps {
  drawer: DrawerStore;
  notes: NotesStore;
  openRequest?: OpenRequestStore;
  preferences?: NotesPreferencesStore;
}

/**
 * The "save this conversation as a memo" header button. `useChat` is a
 * standard session-scope hook the host supplies; it is optional in the type so
 * the component can degrade to nothing if an older host does not provide it.
 */
export interface NotesChatMemoProps extends BaseProps {
  notes: NotesStore;
  openRequest: OpenRequestStore;
  reveal?: () => void;
  useChat?: UseChat;
  buttonVisibility?: ButtonVisibilityStore;
  preferences?: NotesPreferencesStore;
}

/**
 * The quick "save this prompt as a memo" affordance. It is a fixed-position
 * button rendered from the click-through `shell.overlay` layer; the host only
 * supplies the stores plus the sidebar reveal callback.
 */
export interface NotesPromptMemoProps extends BaseProps {
  notes: NotesStore;
  openRequest: OpenRequestStore;
  reveal?: () => void;
  buttonVisibility?: ButtonVisibilityStore;
  preferences?: NotesPreferencesStore;
}

/** The Side Memo page in DSH Settings. */
export interface NotesSettingsProps extends BaseProps {
  buttonVisibility: ButtonVisibilityStore;
  preferences: NotesPreferencesStore;
}
