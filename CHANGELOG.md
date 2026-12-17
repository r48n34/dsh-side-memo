# Changelog

## 1.4.0 — 2026-12-17

- The **Side Memo** settings page now has real controls for saving, list presentation, writing, and sharing, alongside the existing shortcut switches. New preferences cover opening the panel after a save, a fixed scope for the chat-save header button, updated/created/title ordering, pinning favorites, showing previews, persistent grouping by label, native spell check, including the title when copying, and dragging memos into chat.
- All new preferences default to the previous behavior and apply immediately. They are stored under `dsh.side-memo.preferences.v1`; shortcut visibility remains under `dsh.side-memo.buttons.v1`. Both are validated per field, stay usable for the session when storage fails, and can be restored from Settings with a two-step reset that never touches memos, labels, or images. Other open Side Memo tabs or windows follow saved changes through the browser's `storage` event, and the listeners are detached when a plugin generation unloads.
- Efficiency and feedback: list rows are only rebuilt for preferences that affect their appearance, drag behavior, or copy text, not for unrelated editor or chat settings; title sorting derives each displayed title once instead of on every comparison. The three save entry points share one feedback timer and label translation, and changing the fixed chat-save scope clears any stale success indicator.
- Compatibility and packaging: this release declares DSH `^0.3.0-rc.2` (checked against the `0.3.0-rc.2` runtime) and no longer targets the 0.2.x line. The npm tarball now includes the README screenshot, and the localized READMEs moved under `docs/` so npm selects the English README for the package page.
- Tests: new preference store, sorting/copy behavior, Settings wiring, notes-surface wiring, and runtime-hardening suites (including stale-drag rejection and repeated-save feedback timing); `client.js` regenerated. Browser e2e coverage for this page is not part of the unit suite.
- Settings now includes a **Side Memo** section with three independent switches: show the Side Memo panel toggle, show **Save chat as memo**, and show the hover quick-save button for individual prompts. All three start on, so existing installs keep their current buttons until changed, and each switch takes effect immediately without reloading.
- Hiding a button only removes that shortcut: **Save chat as memo** still opens separately from the panel toggle, hiding the quick-save prompt button leaves the header menu available, and notes, images, labels and saved preferences are untouched.
- Visibility preferences are stored under `dsh.side-memo.buttons.v1` in browser-local storage. Missing, partially written or malformed values fall back to visible for each button; an unavailable storage backend still allows toggling for the current session.
- Settings labels and hints are localized in English, Simplified Chinese and Traditional Chinese. No new dependencies were added.
- Tests: new coverage for per-button toggling, persistence, corrupt and unavailable storage, plus wiring tests confirming the three switches share one store and each launcher unmounts only its own button when hidden.

## 1.3.1 — 2026-11-04

- Performance: inline images are now hydrated lazily. `createNotesStore()` no longer opens the `dsh-side-memo-images` IndexedDB database during plugin startup; the first mount of the notes panel (right-sidebar tab or pre-Session drawer) calls `ensureImages()`, and `addImage()` awaits the same load before writing. With the panel closed, a 300-memo / 22 MB-image library boots at about 52 MB JS heap instead of about 73 MB; the panel's first open still performs the read (about 70 ms to the first 300 rows in the isolated benchmark).
- Performance: memo rows declare `content-visibility: auto` with `contain-intrinsic-size: auto 78px`, so rows outside the panel viewport skip layout and paint when the chat column re-lays-out. In headless Chrome with 300 memos and the panel open, session switches fell from 20–63 ms of layout/style work plus a 63–80 ms long task to roughly 7 ms layout / 6–8 ms style and no long tasks.
- Performance: the chat-to-memo header button no longer subscribes to the chat snapshot. The `useChat` subscription now lives in the menu body and exists only while the menu is open, so conversation updates no longer re-render the closed header button.
- Tests: added lazy-hydration coverage — startup does not open IndexedDB, `ensureImages()` is idempotent, and `addImage()` hydrates on demand (191 unit tests). `client.js` regenerated (280,012 bytes, still under the 512 KB client limit).
- Docs: all three READMEs describe the startup behaviour and note that images load the first time the notes surface opens.
- No storage-format, API or workflow changes: existing memos, labels and images keep working; images simply load when the notes panel or drawer is first opened.

## 1.3.0 — 2026-11-03

- Chat conversations can now be saved as a memo: a new **chat-to-memo** button in the conversation header (next to the Side Memo toggle) copies the visible user prompts and assistant text into a new memo and opens it in the panel. The snapshot uses the chat client's standard `useChat` hook; reasoning, tool output and images are skipped, the transcript is capped at the existing 8,000-character body limit with the oldest turns dropped first, and the title is taken from the first prompt. A menu on the button lets you choose between saving the whole conversation and saving only your own prompts. Hovering a message you sent also shows a small memo button right in that message's action row beside **copy**, which turns just that prompt into a memo. No new dependencies.
- Memo list rows now have a right-click menu — also reachable with `Shift`+`F10` or the keyboard Menu key — offering **Open**, **Copy**, **Duplicate**, the favorite toggle and **Delete**. Duplicate clones the memo's text, labels and image references under a new id; Delete reuses the editor's two-step confirmation so a stray click cannot remove a memo. The menu is keyboard-navigable (arrow keys, `Home`/`End`, `Escape` restores focus to the row), dismisses on outside click, scroll, resize or window blur, and is clamped or flipped so it always stays inside the panel.
- Docs: the English, Simplified Chinese and Traditional Chinese READMEs now describe saving a conversation or a single prompt as a memo and the memo action menu, and list the chat-to-memo header entry among the plugin's integration points.
- Internal: new unit suites for chat-to-memo transcript shaping and for menu placement, plus `duplicate` coverage in the notes suite; the opt-in `window.__dsmTest` hook surface grows from 55 to 59 keys. No runtime dependencies were added.

## 1.2.0 — 2026-10-30

- Inline images in the memo editor now have a Photoshop-style resize/transform box. Click an image to select it — a brand-colored outline, eight resize handles and a `W × H` size badge appear — then drag a handle to resize (corners and edges keep the aspect ratio, `Shift`-drag distorts freely, `Alt`-drag resizes from the center), press the arrow keys to step by 8 px (`Shift`+arrow changes a single axis), or double-click the image / click the overlay's reset button to restore the original size. `Escape` or clicking elsewhere in the editor deselects it.
- A memo now remembers each image's display size: it is saved with the note content in `localStorage`, survives reloads, and is clamped to 24–1,400 px. Resizing only changes how the stored image is shown — images are still downscaled to at most 1,400 px at quality 0.82 before storage, and no new dependencies were added.
- The plugin is now written in TypeScript: the browser half lives in `src/client/` and the Host half in `src/host/`, compiled by `yarn build` (the TypeScript compiler only — no bundler) into the committed `client.js` and `index.js`. The published package is unchanged: same files and entry points, no runtime dependencies, and no build toolchain needed to install or run it. `yarn test` rebuilds the artifacts first, so the unit suite still exercises the shipped `client.js`. Development is pinned to Yarn 1 through `packageManager` and `yarn.lock`; the package itself is still published to the npm registry.
- Internal: `yarn typecheck` type-checks the sources, CI also verifies the committed artifacts match a fresh build, and `devDependencies` are limited to `typescript` and `@types/react`.

## 1.1.0 — 2026-10-29

- The memo editor's top bar has a **New** button that creates a new memo and jumps straight into it with the title focused, so starting another memo no longer requires going back to the list first. If the open memo is still the blank draft that button just created, clicking it again reuses that draft instead of stacking up empty memos.
- Memos can now be tagged with labels — up to 12 per memo, 24 characters each. Labels are added in the editor under the title as removable chips (Enter or `,` commits the typed label), and every change saves immediately.
- Search now covers labels as well as title and body, so `#work` finds the `work` label. A label bar above the list filters by one or more labels, combining multiple selections with AND.
- The list can be grouped by label: one section per label in use, a memo appears under each of its labels, and an untagged section comes last. Each row shows up to three of its labels plus `+N` for the rest.
- Excel export gained a `Labels` column (between `Favorite` and `Created`, values joined with `, `); import reads a `Labels` column, accepts header aliases such as `tags`, `label`, `标签`, and `标记`, and workbooks without the column still import, just without labels.
- Existing saved memos keep working and simply start with no labels; the stored notes payload is upgraded in place.
- Memos can now hold images. Paste an image straight into a memo (or use the insert-image button / drag and drop); it appears inline in the memo, is downscaled to a sensible size, and is stored in IndexedDB so the text notes stay small. Images can be removed from a memo with the hover control.
- Copying an image-only memo copies the image to the clipboard; list rows and the editor footer show how many images a memo holds.
- Excel export gained an informational `Images` column; image binaries are not exported.
- The Side Memo toggle is now available before a Session is established and on the blank new-Session screen. It renders at the header's right edge — next to the right sidebar's panel toggle when present — by mounting through the resident header's `conversation.header.leading` seat and measuring the live header geometry, and it opens a frame-level notes drawer when no Session exists. Once a Session is on screen the toggle returns to the right-side Session-header utilities, and an open drawer hands off to the right sidebar automatically.
- The right sidebar's Start guide now draws a dedicated memo artwork on the Side Memo card — the plugin's page-in-brand-blue mark — instead of the generic placeholder glyph.
- Docs: added Simplified Chinese (`README.zh-CN.md`) and Traditional Chinese (`README.zh-TW.md`) READMEs, with a language switcher at the top of all three versions and a product screenshot (`assets/plugin0_0_1_screenshot.jpg`) in each.
- Memo list rows are now draggable: drop a memo on the chat box and its text is pasted into the composer at the caret as a single undoable edit, inserted through the conversation's `inputActions` API. When the composer cannot take the edit (for example while a message is submitting) the panel says so instead of dropping the memo silently; memo images and labels are not transferred.
- Release: published to npm as [`dsh-side-memo@1.1.0`](https://www.npmjs.com/package/dsh-side-memo) on 2026-10-30. The three READMEs now install from npm first (`dsh plugin --profile web add dsh-side-memo`), with the GitHub-source command kept as the fallback.

## 1.0.0 — 2026-10-28

Initial public release.

- Side Memo tab in the DSH right sidebar, with a Session-header toggle.
- Searchable plain-text notes; create, edit, delete, and one-click copy.
- Favorites that pin to the top of the list.
- Local persistence in `localStorage`, shared across Sessions.
- Excel (`.xlsx`) export and import, including the `Favorite` column.
- English and Simplified Chinese plugin metadata.
- No build step, no network access, no agent-facing tools.
