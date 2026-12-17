# Side Memo

![Side Memo — your notes, right where you work](assets/side-memo-banner.png)

**Language:** **English** · [简体中文](https://github.com/r48n34/dsh-side-memo/blob/main/docs/README.zh-CN.md) · [繁體中文](https://github.com/r48n34/dsh-side-memo/blob/main/docs/README.zh-TW.md)

![Side Memo panel open in the right sidebar, with searchable notes and labels](assets/plugin0_0_1_screenshot.jpg)

A lightweight, toggleable **right-side notes panel** for [DeepSeek Harness](https://deepseek.com/harness). Jot memos while you chat — text, inline images, and labels — copy them with one click, star favorites to keep them pinned at the top, and move everything in or out as an Excel workbook. When a conversation is worth keeping, one click turns it into a memo.

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
![Version](https://img.shields.io/badge/version-1.4.0-4D6BFE)
[![npm](https://img.shields.io/npm/v/dsh-side-memo?label=npm&color=4D6BFE)](https://www.npmjs.com/package/dsh-side-memo)
[![CI](https://github.com/r48n34/dsh-side-memo/actions/workflows/ci.yml/badge.svg)](https://github.com/r48n34/dsh-side-memo/actions/workflows/ci.yml)
![DeepSeek Harness](https://img.shields.io/badge/DeepSeek%20Harness-0.3.x-4D6BFE)
![Platform](https://img.shields.io/badge/platform-Web%20%7C%20Desktop-lightgrey)

**Category:** UI & Experience

## Install

`dsh-side-memo` is [published on npm](https://www.npmjs.com/package/dsh-side-memo). Install it through your DSH profile:

```bash
dsh plugin --profile web add dsh-side-memo
```

The same plugin can also be installed straight from this repository — use the GitHub form when you need a commit that is not on npm yet, or when npm is unreachable:

```bash
dsh plugin --profile web add github:r48n34/dsh-side-memo
```

If your DSH runs the Desktop profile, use the profile name shown in **Settings → Plugins** (for the Desktop app this is usually `desktop`):

```bash
dsh plugin --profile desktop add dsh-side-memo
```

After installing, the **Side Memo** icon is already available in the Session header — at the header's right edge, including before any Session exists (the first screen) and on the new-Session welcome screen. Open it from there, from the Session header's right-side utilities, or from the right sidebar's add/guide control. If the icon does not appear, restart DSH once so the new plugin bundle is loaded.

To remove it, use **Settings → Plugins** in DSH (or the equivalent `dsh plugin` command for your profile).

## Settings

Open DSH **Settings** and select **Side Memo**. Changes apply immediately without restarting DSH, and every default keeps the behavior below unless you change it:

- **Shortcut buttons** — show or hide the **Side Memo panel button** (including on the new-Session screen), the **Save chat as memo** header button, and the **Save this prompt as memo** button that appears beside your own prompts on hover. Hiding a shortcut only removes that entry point; it does not delete memos or close a panel that is already open.
- **Saving memos** — turn **Open panel after saving a memo** off to keep chat and prompt saves quiet: the memo is still created and the button still reports success or failure, but the panel does not open or switch memos. **Save-chat header button** can ask each time (the two-item menu), directly save the whole conversation, or directly save only your prompts. Direct saves use the same visible-text rules and feedback as the menu.
- **Notes list** — choose **Sort memos by** Recently updated, Recently created, or Title A–Z; turn **Pin favorites to top** off to let favorites sort with everything else; hide row snippets with **Show memo previews**; and control **Group memos by label**, which is shared with the toolbar grouping button and remembered. Search and label filters still apply, and Excel export keeps its existing row order.
- **Writing and sharing** — toggle browser **Spell check while writing** for the memo title and body; turn on **Include title when copying** to prepend the title and a blank line to copied text; and turn off **Drag memos into chat** to disable dragging rows into the composer and hide the drag hint. Image drops into the editor still work.
- **Restore defaults** — resets all Side Memo page settings, including shortcuts and grouping. It needs a second confirming click and never deletes memos, labels, or images.

Shortcut visibility is stored under `dsh.side-memo.buttons.v1`; the other controls are stored together under `dsh.side-memo.preferences.v1`, separately from your memos. Missing, partially written, or malformed values fall back to their defaults. If the browser refuses local storage, changes still apply for the current session and the page shows a warning. Preferences are per browser and are not synced across devices; other open Side Memo tabs or windows in the same browser follow saved changes and **Restore defaults** through the browser's `storage` event.

## What it does

- **Quick notes:** Open notes beside your chat, or in a floating drawer before a Session starts.
- **Drag into chat:** Drag a memo from the list onto the chat box to paste its text into the message you are writing.
- **Save a chat as a memo:** Click the chat-to-memo button in the conversation header and pick **Save whole conversation** or **Save only my prompts** from the menu to copy the visible conversation into a new memo and open it in the panel.
- **Save a single prompt:** Hover one of your own messages and click the memo button that appears in its action row beside **copy** to save just that prompt as a new memo, without opening the header menu.
- **Stay organized:** Search notes, add labels, filter or group by label, and pin favorites.
- **Add images:** Paste or drag images into notes, or use the image button.
- **Resize images:** Select an inline image for a Photoshop-style transform box, then drag a handle, nudge with the arrow keys, or reset it to its original size.
- **Copy and transfer:** Copy notes in one click; import or export notes as Excel workbooks.
- **Right-click actions:** Right-click a memo — or press `Shift`+`F10` — for Open, Copy, Duplicate, favorite and Delete, without leaving the list. Delete asks for a second click, like the editor.
- **Save locally:** Notes and images stay in your browser and are available across Sessions.
- **Fast startup** — Side Memo reads your library when you first open it or save a chat or prompt. Images load separately when the panel or drawer opens, so you can start writing a text memo while they load.

## Usage

1. Click the **Side Memo** icon at the right of the conversation header to open or close the panel.
2. Click **New** and start writing. Changes save automatically; you can also create a note from the editor.
3. Add labels below the title, or paste, drag in, or insert an image. Click an image to select it: a brand-colored outline, eight resize handles and a `W × H` size badge appear. Drag a handle to resize — corners and edges keep the aspect ratio, `Shift`-drag distorts freely and `Alt`-drag resizes from the center — press the arrow keys to step by 8 px (`Shift`+arrow changes one axis only), and double-click the image or click the overlay's reset button to restore its original size. Press `Escape` or click elsewhere in the editor to deselect it. Use the star to pin a favorite and the copy icon to copy a note. Right-click a memo row — or focus it and press `Shift`+`F10` — to open the actions menu: Open, Copy, Duplicate, favorite and Delete (Delete needs a second click to confirm).
4. Search or use the label filters and **Group by label** to find notes. Use the toolbar's import/export icons to transfer notes as `.xlsx` files.
5. While writing a message, drag a memo from the list onto the chat box; its text is inserted at the caret in your draft, and the memo's images stay in the panel.
6. Click the **chat-to-memo** button next to the Side Memo toggle in the conversation header, then choose **Save whole conversation** (your prompts and the assistant's replies) or **Save only my prompts** (just what you sent). Only visible text is captured — reasoning, tool output and images are skipped. The transcript is capped at 8,000 characters, dropping the oldest turns first, and the new memo opens in the panel for editing.
7. To keep just one question instead, hover the message you sent: a small memo button shows up in its action row next to **copy**. Clicking it saves that prompt as a memo titled from it and opens the memo in the panel.

Imports add new notes without overwriting existing ones. Images remain local and are not included in Excel exports. An image's chosen display size is saved with the memo, so it survives reloads; resizing only changes how the stored image is shown, not the stored image itself.

## Compatibility

- DeepSeek Harness **0.3.x** (developed and checked against **0.3.0-rc.2**; this release requires DSH `^0.3.0-rc.2` and does not target the older 0.2.x line).
- Web GUI and Desktop (Electron/Chromium). The client half relies on standard browser APIs: `localStorage`, IndexedDB, Clipboard, File API, `Blob`/`URL`, Canvas, and `DecompressionStream('deflate-raw')` for reading compressed `.xlsx` files.
- Uses the shipped right-sidebar plugin API (`@deepseek-ai/dsh-client-ui-sidebar-right`); the panel is a normal right-sidebar tab, so a Session is required to host it. Before any Session exists the same notes UI is rendered by the plugin itself in the frame-level overlay layer (`shell.overlay`). In the pre-Session and new-Session phases the toggle mounts through the resident header's `conversation.header.leading` seat and positions itself at the header's right edge from the live header/panel-toggle geometry.
- Uses the conversation client's composer insertion API (`inputActions`) to paste a dragged memo into the chat draft as a single undoable edit.
- Uses the chat client's standard `useChat` hook (`@deepseek-ai/dsh-client-ui-chat`) to read the visible conversation transcript. The chat-to-memo entry is registered in the session-scoped `conversation.session.header.utilities` slot next to the Side Memo toggle; like the rest of the header, it is not shown on a blank new Session.
- TypeScript sources live under `src/`; `client.js` and `index.js` are the compiled browser and Host modules committed to the repository, so installing or running the plugin never needs a build step.

## Permissions & privacy

- **No network access** and no external services.
- **No Host data access** and no agent-facing tools. The Host half is an empty `apply()`.
- Memos, images and preferences stay in this browser (`localStorage` for notes under `dsh.side-memo.notes.v1`, shortcut visibility under `dsh.side-memo.buttons.v1`, and other settings under `dsh.side-memo.preferences.v1`; IndexedDB for image data under the `dsh-side-memo-images` database); they are not encrypted or synced across devices.
- Clipboard writes happen only when you click copy.
- Excel files are read from and written to your machine through the browser's file picker/download — they are never uploaded.

## Known limitations

- Browser-local storage only: no cross-device or cross-browser sync.
- Without a Session the notes open in the plugin's own floating drawer (the right sidebar itself is Session-scoped); the drawer and the right-sidebar tab are alternative hosts for the same notes.
- Drag-to-compose needs an open Session with an editable chat box and pastes plain text only: memo images and labels are not transferred.
- Chat-to-memo captures plain text only: the visible user prompts and the assistant's text replies (or, when you pick the prompts-only entry, only what you sent). Reasoning, tool output and images are not included, the 8,000-character body limit drops the oldest turns first, and the memo title is taken from the first prompt (with a generic fallback title when there is none). The button in a message's action row saves only that one prompt's text; it appears for user messages whose visible text is non-empty.
- Text is plain text (no Markdown or rich-text formatting); images are the only rich content. Images are downscaled before storage and are not exported to Excel — the `Images` column only holds a count.
- Image support needs IndexedDB and Canvas. If the browser blocks IndexedDB, the text memos keep working and image insertion is disabled.
- Images are loaded the first time the notes panel or the pre-Session drawer opens in a page load. The text list appears immediately, and a very large image library can take a moment before images — and the editor's image controls — are ready.
- Excel import reads the first worksheet only; formulas import as their cached values, and rich-text cell formatting is ignored.
- Limits: 300 memos, 120-character titles, 8,000-character bodies, 12 labels per memo (24 characters each), 20 images per memo (source images up to 24 MB, downscaled to at most 1,400 px at quality 0.82 before storage; display sizes 24–1,400 px), 8 MB `.xlsx` imports (up to 32 MB expanded across at most 64 entries), and a 60 MB total image budget for the browser.
- Labels are flat tags — no nesting, per-label colors, or separate tag manager — and each label is stored per memo, so renaming one means editing every memo that carries it.
- Favorites are pinned within the memo list; there is no separate favorites-only view yet.

## Development

TypeScript sources live under `src/` and compile to the committed `client.js` / `index.js` with the TypeScript compiler only (no bundler):

| File | Role |
|---|---|
| `package.json` | Bundle/client manifest (`dsh.bundle` patch and `dsh.client` browser module) |
| `cordis.patch.yml` | Inserts the `dsh-side-memo` Loader row |
| `index.js` | Host half (no-op `apply`; generated from `src/host/index.ts`) |
| `client.js` | Notes panel, tab type, always-available header toggle, pre-Session drawer, localStorage + IndexedDB store, inline-image editor with the resize/transform overlay, label tags/filter/grouping, editor top-bar new-memo button, drag-memo-to-composer paste, conversation-to-memo header button, `.xlsx` import/export (generated from `src/client/`) |
| `src/` | TypeScript sources for both halves |
| `tsconfig.json`, `scripts/build.mjs` | Type-check configuration and the `yarn build` script |
| `locale/en.json`, `locale/zh.json` | Plugin Manager title and description |
| `icon.svg` | Plugin artwork |

Load it into a profile with the DSH Plugin Manager (`install_bundle` on this directory) or install it with the commands in [Install](#install). The npm tarball contains the runtime files — `index.js`, `client.js`, the locale files, `icon.svg`, `package.json`, `cordis.patch.yml` and the two banner/screenshot images under `assets/` — plus the English `README.md` and `LICENSE`. The TypeScript sources, build script, configuration and localized READMEs under `docs/` never ship. Keeping the localized READMEs out of the package root also lets npm select the English README for the package page.

### Tests

- Unit tests: `yarn test` runs `node --test` on Node.js **>=22** after rebuilding the artifacts (`pretest`). Run `yarn install` once for the build toolchain — `typescript` and `@types/react` are the only dev dependencies and the published package has none — then the suite exercises the real helpers in the compiled `client.js`.
- Browser e2e (optional, dev-only; not part of `yarn test`): see [`test/e2e/README.md`](test/e2e/README.md) for the isolated-profile harness and its suites.
- CI runs the unit suite on every push and pull request: [`.github/workflows/ci.yml`](.github/workflows/ci.yml).

## License

[MIT](LICENSE) © 2026 Reemo Studio
