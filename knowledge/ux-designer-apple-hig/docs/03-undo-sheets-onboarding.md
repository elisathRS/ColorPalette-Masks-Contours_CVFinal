# Undo, sheets and onboarding (Apple HIG)

**Sources**
- HIG *Undo and redo*: https://developer.apple.com/design/human-interface-guidelines/undo-and-redo
- HIG *Sheets*: https://developer.apple.com/design/human-interface-guidelines/sheets
- HIG *Onboarding*: https://developer.apple.com/design/human-interface-guidelines/onboarding

## What the HIG says
- Undo: "it's essential to help people predict the outcome of undoing and redoing and to highlight the results." "**Show the results of an undo or
  redo** … highlight the result … to keep people from thinking that the action had no effect". "Let people undo multiple times." "Avoid redefining standard
  gestures for undo and redo."
- Sheets: "useful for requesting specific information from people or presenting a simple task that they can complete before returning to the parent view".
  "The Cancel (or Close) button dismisses a sheet without saving any changes." "The Done button dismisses a sheet after completing a task".
  "For complex or prolonged user flows, consider alternatives to sheets."
- Onboarding: "Ideally, people can understand your app or game simply by experiencing it, but if onboarding is necessary, design a flow that's fast, fun,
  and optional." "**Teach through interactivity.**" "Consider providing a collection of context-specific tips instead of a single onboarding flow."

## Applied
- Undo label names the result: "Deleted "Sunset". **Undo**". After undo, the tile returns to its place, is scrolled into view and gets focus, and the
  status says "Restored "Sunset"". ⌘Z / Ctrl+Z also undoes the last delete while the toast is visible.
- Settings and Repair are sheets (`<dialog>`, Close/Done). The camera is full-screen, not a sheet.
- No onboarding flow. The empty library *is* the tip: "Choose a photo to extract its colors" with the two buttons.
