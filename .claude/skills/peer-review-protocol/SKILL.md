---
name: peer-review-protocol
description: "Peer review before acceptance on the Color Palette Extractor team: which expert reviews whose deliverable, the review request card, the verdict format (APPROVE / APPROVE WITH NITS / CHANGES REQUESTED with severity and file:line findings), review rounds, running reviews in parallel, and logging hand-offs and verdicts in docs/handoff-log.md. Use when the orchestrator accepts a deliverable, when an expert is asked to review another expert's work, or when writing a log entry."
---

# Peer review protocol (skill S23)

Every deliverable is reviewed by a **different expert** before Atlas accepts it. Reviews go through Atlas like every other hand-off: the reviewer never
talks to the author directly, and the author makes the changes.

## Who reviews whom
Atlas picks the first reviewer from this table. Add the second reviewer only when the change touches their area.

| Author (deliverable) | Reviewer | Also, when the change touches… |
|---|---|---|
| Iris (vision pipeline, `worker/*.js`) | Forge (memory, `delete()`, protocol) | Alex: color conversion or the color object |
| Forge (`cv.worker.js`, `cv-client.js`, `protocol.js`) | Iris (OpenCV loading and calls) | Loom: the `cv-client` API the UI calls |
| Ledger (`js/storage/*`) | Vera (tests: reload, two tabs, quota) | Loom: a repo API the UI calls |
| Alex (color rules, `format.js`, fixtures) | Iris (if worker code) or Loom (if `format.js`) | Sable: swatch label contrast |
| Loom (shell, controller, image input, views) | Wren (states, copy, accessibility) | Sable: visual styles |
| Sable (tokens, `css/app.css`, component specs) | Wren (accessibility, reduced motion and transparency) | Alex: contrast numbers |
| Wren (flows, state inventory, copy) | Sable (visual fit) | Loom: whether it can be built as specified |
| Vera (tests) | The owner of the feature under test | – |
| Harbor (`netlify.toml`, `_headers`) | Forge (worker CSP, OpenCV caching) | Vera: run `check-deploy.mjs` |
| Quill (agent, skill and knowledge files) | Vera (runs `claude plugin validate` and the meta-agent checks) | – |

An author never reviews their own work. If the listed reviewer wrote part of the deliverable, Atlas picks the next best expert.

## Review request card (Atlas → reviewer)
`Deliverable · Author · Files to read · The author's hand-off · What to check (acceptance criteria, frozen interfaces) · Round n`

## Verdict (reviewer → Atlas), always this shape
```
Review of:   <deliverable> by <author> (round n)
Verdict:     APPROVE | APPROVE WITH NITS | CHANGES REQUESTED
Checked:     what you read and what you ran
Findings:    - [blocker|major|nit] path:line: the problem → the fix you suggest
Interfaces:  frozen interface touched? no / yes: which, and was it agreed?
```
- Any `blocker` or `major` finding means `CHANGES REQUESTED`.
- **The reviewer doesn't edit the files under review.** Findings go back to Atlas, and Atlas sends them to the author.
- Review against the task card's acceptance criteria and `docs/00-architecture.md` §7, not against personal taste. A taste comment is a `nit`.
- Run what you can (tests, `verify.mjs`, `claude plugin validate`). Reviewers without Bash (Sable, Wren) say what they could not run.

## Rounds
1. Round 1: Atlas sends the request card. Reviews of independent deliverables go out **in parallel** (several Agent calls in one message).
2. If changes are requested, Atlas sends the findings to the author, then the fixed version back to the **same reviewer** (round 2).
3. After round 2, Atlas decides: accept, send it back again, or split the work. Atlas writes the reason in the log.

## The log: `docs/handoff-log.md`
Only Atlas writes to the log, so parallel experts never edit the same file. Append one row for each task card, hand-off, review verdict and acceptance:
`| # | Date | From → To | Type | Deliverable | Result | Notes |`
- **Type:** `task`, `hand-off`, `review`, `accept` or `decision`.
- **Result:** for a review, the verdict. For a hand-off, `tests pass` / `tests fail` / `no tests`.
- **Notes:** one line, with links to files or findings. Never paste whole files.
