# Example 02: delete with Undo, keyboard-first and announced (Chromium)

What good looks like (`library.js`), following HIG *Alerts* and *Undo and redo* and WCAG 2.1.1/2.4.3/4.1.3:
- **No confirmation alert** for a common, undoable delete. The palette disappears at once and a toast offers **Undo** for 6 s. The real IndexedDB
  delete is committed only when the toast expires.
- Each Delete button's accessible name says *which* palette ("Delete "Sunset""). Focus moves to the next item, never to `<body>`.
- Undo works from the toast button and from **Ctrl/⌘+Z**, puts the palette back **in its original position**, focuses it and announces "Restored
  Sunset" (HIG: show the result of undo).
- A polite live region announces "Deleted Sunset. Undo available".

Run: `node verify.mjs` (drives it with the keyboard in Chromium).
