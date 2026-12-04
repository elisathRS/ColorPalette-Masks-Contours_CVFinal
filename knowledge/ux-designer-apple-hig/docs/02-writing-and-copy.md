# Writing UX copy (Apple HIG)

**Source:** HIG *Writing*: https://developer.apple.com/design/human-interface-guidelines/writing

## What the HIG says
- "Determine your app's voice … Create a list of common terms, and reference that list to keep your language consistent."
- "Match your tone to the context." "**Be clear.** … If you can use fewer words, do so."
- "**Avoid using we altogether** because it may be unclear who the 'we' in question refers to. This is particularly problematic in error messages like
  'We're having trouble loading this content.' Something like 'Unable to load content' is much clearer."
- Errors: "display it as close to the problem as possible, **avoid blame**, and be clear about what someone can do to fix it. For example, 'That password is
  too short' isn't as helpful as 'Choose a password with at least 8 characters.'"

## Our glossary (use these words only)
palette · color · library · photo · camera · extract (verb, button) · save · delete · undo · export · storage.
Never say: cluster, k-means, centroid, Wasm, IndexedDB, quota, worker (except on the Repair screen's technical details).

## Rules
- Sentence case, no "we", no blame ("invalid", "failed to", "you must"). Errors say what to do next.
- Buttons are verbs ("Extract palette", "Choose photo", "Try again"). Status lines end without a period; full-sentence messages end with one.
- All user-facing copy lives in `examples/01-state-inventory/states.json` and is linted by its `verify.mjs`.
