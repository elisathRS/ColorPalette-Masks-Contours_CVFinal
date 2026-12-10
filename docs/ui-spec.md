# UI spec: class and data-attribute contract (Sable)

Stylesheet: `public/css/app.css`. Apple-style Liquid Glass on **chrome only** (toolbar, sheet, toast, webcam capture button). Photo, swatches, strips and
thumbnails are solid and true color: never add `.glass`, `filter`, `opacity` or overlays to them. Plain CSS, system font stack, no Apple assets.
Modifiers use `--`; state uses `data-*` or ARIA. Loom must use these names exactly; a rename goes through Atlas. Round 2: every class below from round 1
still works; all changes are additive (see section 6).

## 1. Component contract
| Component | Root class | Child classes | Modifiers / state | Data-attributes (set by JS) | Required ARIA / markup |
|---|---|---|---|---|---|
| Skip link | `.skip-link` | – | – | – | First focusable `<a href="#main">` |
| Visually hidden | `.visually-hidden` | – | – | – | Use for live region text, input labels |
| Toolbar | `header.toolbar.glass` | `__title`, `__tabs`, `__tab`, `__actions` | selected tab | – | `<nav aria-label="Main">`; tabs are links/buttons with `aria-current="page"` (no `role=tab`, no `aria-selected`). Settings/Repair: `.btn.btn--plain.btn--icon` > `svg.btn__icon` + `span.btn__label` ("Settings"); keep `aria-label` equal to the label text. Below 601 px only the icon shows (label stays accessible); from 601 px icon + text. Toolbar wraps to 2 rows at 320 px / 200 % zoom |
| Button | `.btn` | `__icon`, `__label` | `--primary`, `--secondary`, `--destructive`, `--plain`, `--icon`, `--sm`, `--filled` (with destructive), `--saved` | `aria-pressed="true"` (toggle look: accent border + fill + check), `aria-busy="true"` (inline spinner), `data-saved="true"` (same as `--saved`) | Real `<button>`; icon-only needs `aria-label`; `disabled` styles automatically. `.btn-row` groups. Busy and Saved use `aria-disabled="true"` (stay focusable); Saved renders at full opacity with a check, not faded |
| Drop zone | `.drop-zone` | `__title`, `__hint` | – | `data-dragging="true"` while dragging (solid accent border) | Contains a real `<input type=file>` (or a label + button); keyboard reachable |
| Photo preview | `figure.photo-preview` | `__img`, `__caption` | `--placeholder` (no preview: solid block with a short sentence) | – | `<img alt="…">` |
| Webcam | `.webcam` | `__video`, `__controls`, `__capture`, `__message`, `__message-title` | – | `__message[data-state="asking\|denied\|none\|busy\|no-answer"]` | Full-view layout (see section 4). `<video autoplay playsinline muted>`; capture is `.btn.glass.webcam__capture` with the visible text "Take photo" (white on dark glass; add `aria-label` only if identical to the text) |
| Swatch | `li.swatch` | `__chip` (`<button>`), `__hex`, `__status`, `__meta`, `__rgb`, `__share`, `__bar`, `__copy-rgb` | – | `data-text="dark"\|"light"` (HEX label colour, chosen by JS via contrast); `data-copied="true"` ~1.5 s after copy. Inline `style="--c:#E76F51; --share:0.31"` | Chip `aria-label="#E76F51, coral, 31 percent. Copy"`; `__status` text "Copied" (also announce in `#status`). `__copy-rgb` is a direct child of the `li`, after `__meta`, 44 px high, `aria-label="Copy RGB for color 1"` |
| Palette | `ul.palette` | `li.swatch` | – | – | `role="list"` (see note below), `aria-label="Palette, 6 colors"`. 2 columns below 600 px |
| Palette strip | `.palette-strip` | `__seg` | `--lg` | Per seg: `style="flex-grow:0.31; --c:#E76F51"` (or `--share`) | Decorative: `aria-hidden="true"` (or `role=img` + label) |
| Library grid | `ul.library-grid` | `li.library-tile` | – | – | `role="list"`, `aria-label="Library"`. 1 column below 400 px, 2 columns to 600 px, then `auto-fill, minmax(min(100%, 220px), 1fr)` |
| Library tile | `li.library-tile` | `__open` (button/link around thumb), `__thumb` (`<img>`), `__thumb--empty` (`<div>` placeholder, imported palette with no preview), `__strip` (a `.palette-strip`), `__body`, `__name`, `__date`, `__actions`, `__fav`, `__rename`, `__delete` | – | `data-removing="true"` while the undo window runs (fades, then `visibility:hidden` so it leaves tab order) | `__fav` is `.btn.btn--icon.btn--plain` with `aria-pressed`; `__rename` is `.btn.btn--icon.btn--plain`; `__delete` is `.btn--icon.btn--destructive`; all `aria-label` with the palette name |
| Sheet | `dialog.sheet.glass` | `__inner`, `__header`, `__title`, `__section`, `__section--danger`, `__footer`, `__note` | – | – | Native `<dialog>` + `showModal()` (traps focus, Esc closes); `aria-labelledby` = `__title` id; close button `aria-label="Close"`. Settings and Repair are two dialogs. `__section--danger` (reset library) has a danger border; its `h3` is danger-colored |
| Alert dialog | `dialog.dialog` | `__inner`, `__title`, `__text`, `__footer` | – | `data-step="1\|2"` on the root; children with `data-step-for="1"` or `"2"` show only in that step | Solid, centered, NOT glass. Native `<dialog>` + `showModal()`; `aria-labelledby`. Footer buttons stack full width. Danger action is `.btn.btn--destructive.btn--filled`. Used by `#dialog-rename` and `#dialog-reset` |
| Toast | `#toast-region.toast-region` > `.toast.glass` | `__text`, `__body` (+ `__title`/`__detail` for two lines), `__action` (`.btn.btn--plain`) | `--error`, `--multiline` | – | **No `role`, no `aria-live`** on the region or the toast. Announcements go through `#status` only. Region is `popover="manual"` (top layer); see section 5. Timings: ux-spec §3.8 |
| Banner region | `.banner-region` (`#banner-region`) | `.banner` | – | – | `role="region" aria-label="App status"` (from ux-spec). Empty region takes no space |
| Banner | `.banner` | `__icon` (optional), `__body` (wraps `__title` + `__text`), `__title`, `__text`, `__actions` | `--info` (default), `--warn`, `--error` | – | **No `role`** (ux-spec §6.3: only `#status` and `#status-urgent` announce; put the same text there). Keeps its 6 px bar under forced colors |
| Inline message | `.banner--inline` or `.inline-message` | – | `--warn`, `--error` (`.inline-message--error`, or `.banner--inline.banner--error`) | – | Lighter, no card. For `#start-message`, in-sheet feedback, `#camera-message` text. No `role`; text must also go to `#status` |
| Progress | `.progress` | `__label`, `__bar`, `.spinner` | `--inline` (no card), `--indeterminate` (sliding bar; static dashed bar under reduced motion) | `style="--progress:0.4"` (0 to 1) on root for the bar | **No `role`.** Label says what is happening; always paired with a timeout and an error state |
| Empty state | `.empty-state` | `__title`, `__text` | – | – | Includes a next-step `.btn` |
| Field | `.field` | `__label`, `__value`, `__hint`, `__error` | – | `[aria-invalid="true"]` on `.input` / `.select` (2 px danger border) | `<label for>` on every control; `__error` linked with `aria-describedby`, text starts with what is wrong (the "!" badge is decorative) |
| Input / Select | `.input`, `select.select` | – | – | – | Labelled. Border is `--field-border` (3:1 or more) |
| Range (k) | `input.range` | – | – | – | `type=range min=2 max=12`; `aria-valuetext` optional |
| Stepper | `div.stepper` (`#stepper-k`) | `__btn` (`.btn.btn--icon`), `__value` (`<output>`) | – | – | `role="group" aria-label="Colors"`; buttons "Fewer colors" / "More colors" with `aria-label`; disable at min/max with `aria-disabled` |
| Segmented | `fieldset.segmented` | `__input` (radio), `__label` | – | – | `<legend class="visually-hidden">`; input then label siblings. Checked = accent fill + white/black label, so it passes 1.4.11 |
| Status row | `.status-row` | `__label`, `__value` | – | `data-state="ok\|error"` (error value in danger color; state is also in the text) | Repair rows (`#repair-engine`, `#repair-library`, `#repair-storage`). Row may hold a `.btn` as a third child |
| Key/value | `dl.kv` | `dt`, `dd` | – | – | Storage details, build info. One column below 400 px |
| Disclosure | `details.disclosure` | `summary`, `__body` | – | – | `#repair-details`; summary is 44 px with a chevron |
| Layout | `.app-main`, `.view`, `.view__header`, `.view__subtitle` | – | – | – | `<main id="main">`; hide inactive views with `hidden` |
| Footer | `footer.footer` (`#footer`) | `__links`, `__actions`, `__reset` | – | – | Privacy line + three links in `__links` (How it works, Resources, Source code; Source code is the GitHub repo, `rel="noopener"`, same tab) + a separate red link-styled reset button in `__actions`. All targets ≥ 44 px, no glass. `__actions` wraps `button.footer__reset#btn-footer-reset` ("Reset app data"): no chrome, inherits the footer font size (13 px), `--danger` text, always underlined (2 px on hover, on press and under increased contrast), press = `--danger` mixed 25% toward `--text-primary`, `:focus-visible` = `--focus-ring` 3 px outline. Separation from the links: footer gap at least 24 px in a row, at least 16 px when `__actions` wraps (no indent; links are 16 px apart). Contrast `--danger` on `--bg`: light 5.15:1, dark 7.45:1. Forced colors: `LinkText`, `Highlight` focus outline. It only opens the existing reset dialog, never deletes directly |
| Content page | `main.page` (`main.page.page--links` on `resources.html`) | `__lede`, `__back`, `__toc` | – | – | `how-it-works.html`, `resources.html`; plain `h1`, `h2`, `p`, `ul`, `ol`, `code`, `a`. `nav.page__toc` (in-page contents list) is no longer used on `how-it-works.html` (journey diagram replaces it; CSS kept). New components below: lead paragraph, journey, step list, callout, sub-heading |
| Link cards | `nav.link-cards > ul[role=list] > li > a.link-card` | `__title`, `__desc` | hover (2 px `--accent` ring) | – | `resources.html` "Start here" and the closing "Where to next" on `how-it-works.html` (list rules are unscoped, no `.page--links` needed). Solid `--surface-solid`, `--radius-md`, `--hairline` ring, min 44 px, grid `minmax(240px,1fr)` (1 column when narrower). Title `--accent` semibold, desc `--text-secondary`. Focus: 3 px `--focus-ring`. `aria-label` on the `nav`. No `.glass` |
| Lead paragraph | `p.page__intro` | – | – | – | `how-it-works.html`. `--text-lg`, `--text-primary`, line-height 1.5 (the `__lede` stays the muted subtitle). Selector is `.page .page__lede` (0,2,0) so it beats `.page p` and shows at `--text-xl` on both content pages (Resources too, intentionally). Inline links in sentences are exempt from 44 px (WCAG 2.5.8), no CSS. |
| Journey | `ol.journey[role=list][aria-label] > li.journey__step > span.journey__title + span.journey__text` | `__step`, `__title`, `__text` | – | – | `how-it-works.html`, 4 tiles, not links. Solid `--surface-solid`, `--radius-md`, `--hairline` ring (2 px `currentColor` under contrast-more; 1 px `CanvasText` forced-colors). Number from a CSS counter in `.journey__title::before` ("1. ", `--text-secondary`), so the markup has no number. Grid (mobile-first, em media queries so it follows text size; no breakout margin, always inside the 68ch column): `repeat(4, minmax(0,1fr))` from `min-width: 56em`, `repeat(2, minmax(0,1fr))` from `min-width: 25em`, 1 column below 25em. No `auto-fit` (would leave a 3+1 orphan row). Steps keep `min-width: 0` and `overflow-wrap: anywhere`, so no horizontal scroll at 320 px or 200 % text (log row 195). Title `--text-md` semibold, text `--text-md` `--text-secondary`, both `overflow-wrap: anywhere`. No `.glass`, no animation |
| Step list | `ol.step-list > li > strong + text` | – | – | – | Native numbers (no `role=list`), gap `--space-3`. Bold lead phrase in `--text-primary` semibold. Used for the OpenCV steps and the recovery steps on the page, and for both lists in the Repair sheet (recovery help, Safari note). In `.sheet` and `.disclosure__body`: margin 0, indent `--space-5`, gap `--space-2` (the page keeps `--space-6` indent and `--space-3` gap) |
| Callout | `aside.callout[aria-labelledby] > h3[id] + ul` | – | – | – | "What this means for you". Solid like Link group (`--surface-solid`, `--hairline`, `--radius-md`); `h3` is `--text-lg` semibold (so it reads below the `h2` at `--text-xl`). The `ul` keeps its bullets, with `padding-inline-start: var(--space-5)`. Not glass. Also used in the Repair sheet as `#repair-safari.callout` (title `p` first, then `ol.step-list`): there padding is `--space-3` / `--space-4`, the title `p:first-child` is `--text-md` semibold `--text-primary` (one step below the section `h3` at `--text-lg`), other `p` are `--text-sm` with `overflow-wrap: anywhere`. Still solid, no glass |
| Sub-heading | `.page h3` | – | – | – | `--text-lg` semibold `--text-primary`, `--space-2` top margin (h2 is `--text-xl`) |
| Link group | `section.link-group[aria-labelledby] > h2[id] + ul.link-list[role=list]` | `.link-list__item`, `.link-list__desc` | – | – | Solid card like `.page__toc`. Each item: link + muted block description (`--text-secondary`, `--text-md`), the link itself is `inline-flex`, min 44 px tall; link and description text wrap with `overflow-wrap: anywhere` (320 px / 200 % zoom). Lists need explicit `role="list"` |
| Links page | `main.page.page--links` | – | – | – | Modifier widens `.page` to 56rem; `.page` itself unchanged (`how-it-works.html`). Reduced motion: transitions off globally. Increase contrast: 2 px `currentColor` ring. Forced colors: 1 px `CanvasText` border, hover `Highlight` |
| Utilities | `.glass` | – | – | – | Only on chrome. Glass text uses `--text-primary` only |

Note on lists: `list-style: none` makes Safari/VoiceOver drop the list role. Every `ul.palette` and `ul.library-grid` (and `.page__toc ul`) needs an explicit `role="list"`.

## 2. Rules for Loom
- Palette colors: set `--c` (hex) and `--share` (0 to 1) inline; never set `background` filters. `data-text` comes from Alex's contrast helper (>= 4.5:1).
- Never put `.glass` on `.swatch`, `.photo-preview`, `.library-tile`, `.palette-strip` or inside them.
- At most 3 blurred layers at once (toolbar + sheet or toast, or toolbar + capture button). The sheet backdrop is a plain scrim.
- Every wait shows `.progress` plus a timeout; every failure shows `.banner--error` (or `.banner--inline.banner--error` in a dialog) with an action.
- Glass text uses `--text-primary` only. Secondary text belongs on solid surfaces.
- Dark mode and reduced transparency or motion are CSS-only. No JS theme switch.
- Live regions: only `#status` (polite) and `#status-urgent` (assertive) announce. No `role="status"`, `role="alert"` or `aria-live` on toasts, banners, progress.
- `.btn.glass` combinations (only `webcam__capture`) set their own background; do not add `.btn.glass` anywhere else.

## 3. Tokens (names frozen; values in `:root` / dark / `prefers-contrast: more`)
| Group | Tokens | Light | Dark |
|---|---|---|---|
| Color | `--bg` `--surface-solid` | #f2f2f7 / #ffffff | #000000 / #1c1c1e |
| | `--text-primary` `--text-secondary` | #111114 / #55555c | #f5f5f7 / #a1a1a8 |
| | `--accent` `--danger` `--focus-ring` | #0a66d6 / #c4271d / #0a66d6 | #4c9dff / #ff6961 / #4c9dff |
| Glass | `--glass-tint` | #ffffff | #1c1c1e |
| | `--glass-tint-strength` | 72% | 78% (sheet and toast 92%) |
| | `--glass-blur` `--glass-saturate` | 24px / 180% | same |
| | `--glass-edge` `--glass-highlight` | white 55% / 70% | white 16% / 12% (edge = `currentColor` under contrast more) |
| Shape | `--radius-sm/md/lg/pill` | 8 / 14 / 22 / 999 px | same |
| Space | `--space-1` to `--space-8` | 4, 8, 12, 16, 20, 24, 28, 32 px | same |
| Type | `--font-ui` | system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif | same |
| | `--text-xs` to `--text-3xl` | .75, .8125, .9375, 1.0625, 1.25, 1.75, 2.125 rem (= 12, 13, 15, 17, 20, 28, 34 px at 16 px root) | same |
| | `--weight-regular/semibold/bold` | 400 / 600 / 700 | same |
| Motion | `--shadow-float` | 0 8px 30px black 18% | black 50% |
| | `--ease-standard` `--dur-fast` `--dur-normal` | cubic-bezier(.2,.8,.2,1) / 150ms / 250ms | same |

Token names are unchanged; the `--text-*` values moved from px to rem (same size at the default root size, now follows the user's font size).

Internal helper tokens (not frozen, may change): `--hairline` (decorative edges only), `--field-border` (control boundary, #85858b light / #8e8e93 dark / text color under contrast more),
`--fill-quiet`, `--on-accent`, `--scrim`, `--capture-bg`, `--capture-bg-hover`, `--capture-fg`, `--capture-edge`, `--toolbar-h`, `--content-max`.

## 4. Layout notes
- **Toolbar**: gap 8 px, `flex-wrap`; below 601 px radius `--radius-lg` (a wrapped pill looks wrong), from 601 px pill with Settings/Repair as icon + text.
- **Scroll padding**: `html { scroll-padding-top: toolbar + 32 px (2 toolbars below 601 px); scroll-padding-bottom: 96px }` so a focused control is never hidden by the sticky toolbar or the fixed toast (WCAG 2.4.11).
- **Webcam (`#view-camera`)**: `.webcam` is a 2-row grid, height `clamp(320px, 100dvh - toolbar - 9rem, 720px)`. Row 1 holds the mirrored `__video`; `__capture` (bottom center) and `__message` (centered card) sit in the same cell. Row 2 is `__controls` (Cancel). `__message[data-state]`: `asking`, `denied`, `none`, `busy`, `no-answer`; title in `__message-title`, text and action buttons below. Video must be hidden (`hidden`) when a message is shown that replaces it.
- **Capture button**: `--capture-bg` 72 % black (hover 86 %), white label (`--capture-fg`, >= 9:1 even over a white frame), 2 px white edge so the shape also reads on a black frame. Under reduced transparency or increased contrast it becomes solid black. Forced colors: Canvas / CanvasText.
- **Banner**: flex, wraps; `__icon` optional; `__body` takes the free width (min 14rem) so actions drop below instead of squeezing.

## 5. Toasts, modals and inline feedback
- `#toast-region` is `popover="manual"`: it lives in the **top layer**, so it shows above an open modal `<dialog>`. Loom calls `region.showPopover()` when a toast is added and `region.hidePopover()` when none is left. Feature-detect `typeof region.showPopover === "function"`; without it the CSS falls back to a fixed region (z-index 60) that a modal would cover.
- If a modal `<dialog>` opens while a toast is already showing, Loom calls `region.hidePopover()` then `region.showPopover()` so the region re-enters the top layer after the dialog (top-layer order is by insertion).
- A modal `<dialog>` makes everything outside it inert, popover included. So a toast shown while a dialog is open cannot be clicked: **never put Undo on a toast over a dialog**.
- **Primary channel inside sheets and dialogs is inline feedback** (`.banner--inline` or `.inline-message` in the sheet, plus `#status`): engine restarted, export done, reset step 1 and every error. Toasts are secondary there.
- Toast durations come from `docs/ux-spec.md` §3.8 (copy toast 2 s, undo window 6 s). This file does not define timings.

## 6. Crosswalk and compatibility
### 6.1 id (docs/ux-spec.md §2.2) to class
| Id | Element and classes |
|---|---|
| `#app` | Root wrapper, no class needed |
| `#skip-link` | `a.skip-link` |
| `#toolbar` | `header.toolbar.glass` |
| `#nav-extract`, `#nav-library` | `.toolbar__tab` in `.toolbar__tabs`, `aria-current="page"` on the active one |
| `#btn-settings`, `#btn-repair` | `.btn.btn--plain.btn--icon` in `.toolbar__actions`; `svg.btn__icon` + `span.btn__label` |
| `#banner-region` | `.banner-region` (`role="region"`, `aria-label="App status"`) |
| `#banner-engine`, `#banner-db` | `.banner` + `--warn` / `--error`; `__icon` optional, `__body`, `__actions` |
| `#main` | `main.app-main` |
| `#view-start`, `#view-result`, `#view-library`, `#view-camera` | `.view` (`#view-camera` also holds `.webcam`) |
| `#start-title`, `#result-title`, `#library-title` | `h1` (inside `.view__header` where there are actions) |
| `#drop-zone` | `.drop-zone` (+ `__title`, `__hint`) |
| `#btn-choose-photo` | `.btn.btn--primary` |
| `#file-input`, `#input-import` | `input.visually-hidden` (not `display:none`) |
| `#btn-use-camera` | `.btn.btn--secondary` |
| `#camera-purpose` | `p.drop-zone__hint` |
| `#start-message` | `.banner--inline` (+ `--warn` or `--error`) |
| `#camera-preview` | `video.webcam__video` |
| `#btn-capture` | `button.btn.glass.webcam__capture`, text "Take photo" |
| `#btn-camera-cancel` | `.btn.btn--secondary` inside `.webcam__controls` |
| `#camera-message` | `.webcam__message[data-state]` (+ `__message-title`, `.btn-row` actions) |
| `#result-photo` | `figure.photo-preview` (`--placeholder` when there is no preview) |
| `#result-status` | `.progress.progress--inline` while working, `.banner--inline` (+ `--error`) after |
| `#palette-list` | `ul.palette[role=list]` |
| `.swatch` | `li.swatch` + `data-text`, `--c`, `--share`; chip `button.swatch__chip`; data hooks `data-index`, `data-hex` (no CSS attached) |
| `#btn-copy-all` | `.btn.btn--secondary` |
| `#field-name`, `#input-name` | `.field` (+ `__label`, `__error`), `input.input` |
| `#stepper-k`, `#btn-update` | `.stepper` (+ `__btn`, `__value`); `.btn.btn--secondary` |
| `#btn-save` | `.btn.btn--primary`; while saving `aria-busy="true"` + `aria-disabled="true"`; after success add `.btn--saved` |
| `#btn-new-photo` | `.btn.btn--secondary`, becomes `.btn--primary` after save |
| `#btn-result-favorite`, `#btn-result-rename`, `#btn-result-delete` | `.btn` (favorite uses `aria-pressed`; delete is `.btn--destructive`), in a `.btn-row` |
| `#library-note`, `#library-count` | `p.view__subtitle` |
| `#filter-favorites` | `.btn.btn--secondary` + `aria-pressed` |
| `#library-grid` | `ul.library-grid[role=list]` |
| `.tile` | `li.library-tile`; data hook `data-id` (no CSS attached) |
| `[data-role="feedback"]` (inside each dialog/sheet, ux-spec §3.10) | Styled like `.inline-message`; modifiers `.feedback--warn` / `.feedback--error` (or `data-state="warn\|error"`). No `role`, no `aria-live`; text also goes to `#status`. Honors `hidden` |
| `#library-empty` | `.empty-state` |
| `#library-loading` | `.progress.progress--indeterminate` |
| `#btn-export`, `#btn-import` | `.btn.btn--secondary` |
| `#toast-region` | `.toast-region[popover="manual"]` |
| `#toast`, `#toast-undo` | `.toast.glass` (+ `__text` or `__body`); `.btn.btn--plain.toast__action` |
| `#status`, `#status-urgent` | `.visually-hidden` (the only live regions) |
| `#sheet-settings` | `dialog.sheet.glass` |
| `#set-k` | `.field` > `input.range` (or `.stepper`) |
| `#set-space`, `#set-size` | `fieldset.segmented` (2 to 3 options) or `select.select` |
| `#set-accuracy` | `select.select` or `fieldset.segmented` |
| `#btn-settings-reset` | `.btn.btn--plain` in `.sheet__footer` |
| `#btn-settings-done` | `.btn.btn--primary` in `.sheet__footer` |
| `#sheet-repair` | `dialog.sheet.glass` |
| `#repair-engine`, `#repair-library`, `#repair-storage` | Inner `div.status-row` (label + value) inside `section.sheet__section` (+ `.kv` for storage details). `.status-row` is not a class on the section. Settings and Repair may use `__header`/`__footer` differently; the CSS supports both |
| `#btn-restart-engine`, `#btn-repair-export` | `.btn.btn--secondary` |
| `#btn-open-reset` | `.btn.btn--destructive` inside `.sheet__section--danger` |
| `#repair-details` | `details.disclosure` |
| `#btn-repair-close` | `.btn.btn--icon.btn--plain` (`aria-label="Close"`) |
| `#dialog-rename` | `dialog.dialog` > `__inner` (+ `__title`, `.field`, `__footer`) |
| `#input-rename` | `input.input` (`aria-invalid` on error + `.field__error`) |
| `#btn-rename-save` | `.btn.btn--primary` |
| `#btn-rename-cancel` | `.btn.btn--plain` |
| `#dialog-reset` | `dialog.dialog[data-step]`; the step buttons carry `data-step-for="1"` / `"2"` directly (no wrapper); one shared `#btn-reset-cancel` sits in the footer |
| `#btn-reset-export`, `#btn-reset-continue` | `.btn.btn--secondary`, `.btn.btn--primary` (step 1) |
| `#btn-reset-confirm` | `.btn.btn--destructive.btn--filled` (step 2) |
| `#btn-reset-cancel` | `.btn.btn--plain` |
| `#footer` | `footer.footer` (+ `p.footer__links` with 3 links: How it works, Resources, Source code (GitHub repo, `rel="noopener"`, same tab); then `div.footer__actions` with the red "Reset app data" button) |
| `#btn-footer-reset` | `button.footer__reset` (type="button") inside `.footer__actions`; not a `.btn` |
| `#page-how` | `main.page` (+ `nav.page__toc`) |
| `#page-resources` | `main.page.page--links` (+ `nav.link-cards`, `section.link-group`) |

### 6.2 Changes since round 1 (all additive, no renames)
New: `.btn--saved`, `.btn[aria-pressed]`, `.btn[aria-busy]`, `.btn__label`, `.webcam__message`, `.webcam__message-title`, `.swatch__copy-rgb`,
`.library-tile__rename`, `.library-tile__thumb--empty`, `.photo-preview--placeholder`, `.sheet__section--danger`, `.status-row`, `.kv`, `.disclosure`, `.dialog`,
`.banner-region`, `.banner__body`, `.banner--inline`, `.inline-message`, `.progress--inline`, `.progress--indeterminate`, `.field__error`, `.stepper`, `.toast__body`,
`.toast--multiline`, `.page__toc`, `.footer`, `--field-border` and the `--capture-*` helpers. Changed behavior: `.toast-region` can be a popover; `.toolbar` wraps;
`.banner` is flex (was a 3-column grid, so an absent icon no longer leaves a hole); `.toolbar__tab[aria-selected]` still styled as a legacy alias but not part of the contract.

## 7. Fallbacks (CSS, no JS)
- No `backdrop-filter`: `.glass` becomes `--surface-solid`. `prefers-reduced-transparency` or `prefers-contrast: more`: solid surface, blur off, `currentColor` edges.
- `prefers-reduced-motion`: all transitions and animations off (sheet and toast appear without motion; spinner and busy button become static rings; indeterminate bar becomes a static dashed bar; label remains).
- `forced-colors`: system colors; swatch chips and strip segments keep their true color (`forced-color-adjust: none`); the banner keeps its 6 px bar (Highlight for info, CanvasText for warn/error; the title text carries the meaning).
- No `popover` support: toast region falls back to a fixed layer at z-index 60 (hidden behind modal dialogs; in-sheet inline feedback covers that case).
- Contrast (computed, not yet screenshot-measured; Vera to measure): glass text over pure white/black photo >= 6.2:1 in both schemes; toast at 92 % tint with `--text-primary` underlined Undo >= 6:1; white on `--accent` 5.4:1; black on dark `--accent` 7.5:1;
  capture label white on 72 % black over a white frame >= 9:1; `--field-border` 3.7:1 (light, on white), 5.2:1 (dark, on `#1c1c1e`); danger text 5.9:1 light on white.

## 8. Where this color appears (additive; CSS section 18 in `app.css`)
Select one swatch and the photo shows where that color is: a dark overlay covers every other pixel, the selected pixels stay exact (the photo `<img>` is never filtered),
contours get numbered badges, and a status line under the photo reads out the result. Design only; Wren owns the interaction, Loom the markup, Iris/Forge the label map and contours.
No existing class changed (round 2, Atlas ruling: dim = canvas overlay, no filter on the photo, no second image, no `mask-image`).

### 8.1 Classes (Loom uses these names exactly)
| Part | Class / attribute | Notes |
|---|---|---|
| Selected swatch | `li.swatch[data-selected="true"]` | 3 px `--accent` ring drawn outside (2 px `--bg` gap). Swatch color is untouched. Other swatches are NOT dimmed. Cue is also the check + text in `__where` (not color alone) |
| Swatch trigger | `button.swatch__where` (direct child of `li.swatch`, after `__copy-rgb`) | `aria-pressed="true\|false"`, 44 px, text from Wren (e.g. "Show in photo"). Hover (unpressed) = a faint accent wash (`color-mix(in srgb, --accent 7 %` light / `10 %` dark `, --surface-solid)`), not `--fill-quiet`: 4.9:1 light, 5.3:1 dark by calculation (the `--fill-quiet` hover measured 4.37:1 / 3.91:1). Pressed = check + tinted solid fill. Use it, or set `data-selected` from any trigger Wren chooses |
| Stage | `div.photo-preview__stage` inside `figure.photo-preview`, wrapping the `img` and all layers (not the caption) | Inline `style="--ar: 1.5"` = image width / height (required: it sizes the stage to the exact photo rectangle, so there is no letterbox and percentages match). `data-mask="on\|off"` switches everything; `data-outlines="off"` hides only contours and badges |
| Photo | `img.photo-preview__img` (unchanged) | Never filtered, tinted or overlaid by CSS (`filter: none` inside the stage) |
| Dim layer | `canvas#locate-overlay.region-layer` (`aria-hidden="true"`), first layer after the photo | Same box as the photo (absolute, inset 0, 100 % x 100 %, `pointer-events: none`). JS draws the label map: selected-color pixels fully transparent, all others filled with the `--region-dim` color (read it with `getComputedStyle`; 55 % black, 72 % under contrast-more). Canvas can be low resolution (e.g. the 200-400 px k-means map); it is upscaled with `image-rendering: auto` (smooth) so edges are soft, and the contour carries the exact edge. Hidden until `data-mask="on"`, then a 150 ms opacity fade (`--dur-fast`); this is the only animated layer. The dim is a darkening only: other pixels are not desaturated |
| Contours | `svg.region-layer.region-layer--outline` (`aria-hidden="true"`, `viewBox` = image pixels, `preserveAspectRatio="none"`) | Per region two `<path>`: `.region-outline__halo` and `.region-outline__line`. Put all halos (black casing) first, then all lines (white core). Stroke widths are screen px (non-scaling). No animation: shown and hidden with `data-mask` (and `data-outlines`), resting opacity 1 |
| Badges | `div.region-badges` > `span.region-badge` | Text = region number, `aria-hidden="true"`. Inline `style="--x:42.5; --y:30"` = percent of the stage; place at a point inside the region. 24 px, solid (not glass). No animation |
| Status line | `div.region-chip` > `__dot` (optional), `__text`, `__note` (optional) | **Not over the photo, not glass.** In normal flow directly under the photo (inside the `figure` after the stage = footer row with a top hairline, or right after the figure = its own card). Solid `--surface-solid`, height reserved for two lines (primary `--text-md` semibold + quiet note `--text-sm` `--text-secondary`, >= 6.6:1 light and dark) so nothing jumps. Text e.g. "3 areas · 14% of the photo"; note e.g. "Plus small scattered spots". Optional `style="--c:#E76F51"` for the dot (opaque, hairline). Not interactive, no `role`, no `aria-live`: the same text goes to `#status`. `.glass` on it is harmless (overridden). `.region-chip--top` is removed (nothing covers the photo any more) |
| Status wrapper | `div#locate-status.locate-status[data-state]` > `.region-chip` + `.btn-row.locate-actions` | Round 3. In flow under the photo; a grid whose layout follows the viewport, not the content, and whose height is reserved for the tallest normal state (L18: the swatches never move, +-1 px). All sizes are rem/em, so they scale with text. The tiers are CONTAINER queries on `#locate-status` (`container-type: inline-size`), not media queries: in `@media` rem is the browser's 16 px, so enlarging the page text never changed the tier (rounds 4-5), while in `@container` rem is the page root font size. Container width in rem: >= 30 wide (card in column 1, Clear / Try again in column 2; card floor = 3 text lines + 1 note line); 18-30 stacked (card floor = 4 text + 1 note, actions floor = 1 button row of `--locate-btn` = max(44 px, `.btn--sm` height); also the no-container-query fallback); 12-18 stacked (6 text + 1 note); < 12 (320 px at about 200 % text) stacked, card floor = 9 text + 2 note lines (Vera measured the idle hint and error text at 6-7 lines there) and actions floor = 2 button rows, in every state. A container cannot style itself, so the floors are two spacer pseudo-elements (`::before` row 1, `::after` row 2) beside the real content: each row is as tall as the taller of floor and content, and grows only for the documented exception (three note lines: capped + scattered + hint). A taller idle (empty space under the hint card) is accepted. Loom may omit `.locate-actions`; the reserve does not depend on it. `data-state="error"` adds a 6 px `--danger` bar to the card (text carries the meaning). The idle hint is a `.region-chip__text` with no dot: the card then uses the full width. Further `__note` lines stack under `__text`. Actions are right-aligned, 44 px buttons |
There is no toggle over the photo: the trigger is the per-swatch `button.swatch__where`, and nothing over the photo is glass. (The earlier glass `.region-toggle` was removed from CSS and this spec in review round 1.) The status line goes outside the stage.

### 8.2 Tokens (added; same value in light and dark, because the photo does not follow the theme)
`--region-stroke` #ffffff (core) · `--region-halo` #000000 (casing) · `--region-stroke-w` 2px · `--region-halo-w` 4px · `--region-dim` black 55 % ·
`--region-badge-size` 24px · `--region-badge-bg` #0a66d6 · `--region-badge-fg` #ffffff · `--region-badge-ring` #ffffff · `--region-edge-light` white 65 % ·
`--region-edge-dark` black 50 % · `--select-ring-w` 3px · `--select-ring-gap` 2px.
Round 2: `--region-dim` replaces my unreleased `--region-mask-gray` / `--region-mask-bright` (no filter on the photo any more); `--region-chip-tint-strength` is removed (the status line is solid).

### 8.3 Why two-tone
- **Contour = opaque black casing (4 px) under an opaque white core (2 px)**, per Alex (color science, replaces my earlier blue idea). A single white, black or palette-colored stroke fails on some photos; with both tones one always differs from whatever is adjacent (worst case 4.58:1 against any sRGB color, above the 3:1 of WCAG 1.4.11). Black never below 85 % alpha. Widths are screen px (non-scaling), constant at any zoom. The `.region-outline__halo` class is the black casing and `.region-outline__line` the white core (names kept). Casings are drawn before all cores. Contours always come with a text cue (the chip text and numbered badges, SC 1.4.1). The dim only darkens other pixels; the selected region is never tinted.
- **Status line is solid, not glass**, because it no longer floats over the photo: nothing to frame, and text on `--surface-solid` is >= 7:1 (primary) and >= 6.6:1 (note) with no dependence on the photo.
- **Dim limit:** a selected region that is itself near black cannot stand out from a dimmed black background, so contours and badges always accompany the mask; do not offer the mask without them.

### 8.4 Settings and fallbacks
- Light/dark: the status line and swatch trigger follow the scheme through the tokens; contours, badges and the dim are identical in both.
- `prefers-reduced-motion`: the 150 ms dim fade is off (the dim appears instantly). Nothing else animates.
- `prefers-reduced-transparency` / `prefers-contrast: more`: status line gets a 2 px `currentColor` outline; stroke 3 px + casing 6 px, `--region-dim` 72 %, badges 28 px, selected ring 4 px of `currentColor`.
- `forced-colors`: contours `Canvas` core over a `CanvasText` casing, badges `Highlight`/`HighlightText`, status line system colors; the photo and the dim canvas keep `forced-color-adjust: none`.
- No `backdrop-filter`: `.glass` is solid. Blur budget: this feature adds no blurred layer (toolbar only, 1 of the max 3); no `:has(dialog[open])` rule is needed.
- Narrow (<= 480 px): the status line keeps its two-line reserved height.

### 8.5 Unverified (Vera to measure)
Photo `<img>` pixels unchanged when the mask is on (screenshot of a selected-color pixel vs the unmasked photo, tolerance 0, with the canvas transparent there); dim canvas aligned with the photo at several widths; status line text contrast in light, dark and contrast-more; dim edge smoothing; two-tone contour visibility on a blue-sky and a night photo.

## 9. How it works: techniques and "How well it works" (additive; CSS section 19 in `app.css`)
Design for `docs/ux-spec.md` 11.2 and 11.3. Content only: every surface is `--surface-solid` + `--hairline`, never `.glass`, no blur, no tint, no animation, **no inline styles**. No token added or renamed.

### 9.1 Heading rhythm (applies to every `.page`)
`.page` gap is 20 px. A group start (`h3` after `p/ul/ol/dl/table/figure/article`) gets +16 px (36 px above); `h3` right after `h2` gets 0 extra; the first body element after an `h3` or `h4` is pulled up 8 px (12 px). The `h3` inside `.callout` keeps margin 0. Existing `h3`s on the page shift by these amounts (no markup change).

### 9.2 Classes (Loom uses these names exactly)
| Part | Markup | Notes |
|---|---|---|
| Measures list | `dl.defs` (or a bare `dl` that is a direct child of `main.page`) with plain `dt` + `dd` | `dt` 17 px semibold, `dd` 17 px |
| Score | `dl.score` > `div.score__item` > `dt` + `dd` | Wrapper `div` is required (valid inside `dl`). 3 cards, `auto-fit` min 11rem: 1 column at 320 px, up to 3 across. `dt` = label (`--text-sm`, `--text-secondary`). `dd` = big number (`--text-2xl` bold, tabular). `dd > small` = second line (`--text-md`, `--text-secondary`, block). Optional `dd > span.score__unit` for a unit after the number ("patches on average", `--text-md` semibold) |
| Note | `p.note` | Solid card, 4 px start bar in `--text-secondary` (cue only; the text carries the meaning). `--text-md` |
| Table | `table.results-table` > `caption` (visible) + `thead > tr > th[scope=col]` + `tbody > tr > th[scope=row] + td*4` | One solid surface, caption is its title. Header row `--fill-quiet` with `--text-primary` text |
| Row header | `th[scope=row] > span.results-table__image` > `img.results-table__thumb` (`width="96" height="72" loading="lazy"` + `alt`) + `span.results-table__name` | Thumbnail is 96 x 72, `filter: none`. Wraps under the image if the cell is narrow |
| Value cells | `td[data-label="True colors"]`, `td[data-label="Colors found"]`, `td[data-label="Patch count error"]`, `td[data-label="Result"]` | `data-label` must equal the column header text. Shown only below 40em |
| Result label | `td > span.results-table__result[data-status="ok\|counts-off\|missed\|missed-and-counts-off"]` with the label text | A decorative `::before` icon (check for `ok`, `!` in `--danger` otherwise, `content: ... / ""` so it is not read). The words carry the meaning |
| See why | `a.results-table__why` after the result span | Only on the two failure rows; inline link under the label |
| Fail card | `article.fail-card[aria-labelledby]` > `h4` + `div.fail-card__figures` + `dl.fail-card__facts` + `a.fail-card__back` | 16 / 20 px padding, `--radius-md` |
| Figures | `div.fail-card__figures` > `figure` (+ optional second `figure`, the outlines) > `img` + `figcaption` | Each figure is at most 320 px. Two tracks side by side when the card is >= 2 x 14rem + gap, else stacked. `img` keeps its `width`/`height` attributes; CSS only sets `width: 100%; height: auto` |
| Facts | `dl.fail-card__facts` > `dt` x 3 + `dd` x 3 | `dt` `--text-sm` semibold `--text-secondary`; `dd` `--text-md` `--text-primary` |
| Card swatches | `ul.fail-card__swatches` > `li.swatch[data-text="dark\|light"].sw-RRGGBB` > `span.swatch__chip` > `span.swatch__hex` (HEX text), optional `div.swatch__meta` > `span.swatch__share` | Existing `.swatch` styles, 56 px chip, static (`span`, not `button`: no hover, press or pointer). Accessible name: put `aria-label="#E76F51, coral, 31 percent"` on the `li` |
| Back link | `a.fail-card__back` | 44 px target |

Round 2: `p.jump` = a "Jump to: A · B · C" row of links (separators are plain text in the markup). Flex, wraps, `--text-md`; each link is 44 px tall. Card swatch list is flush left (`.page .fail-card__swatches`, because `.page ul` padding would otherwise win), tiles min 8rem, share text `nowrap`. Stacked table rows (< 40em) are now: name full width, then True colors / Colors found / Patch count error in a 2-column grid (label above value), Result full width (the last `td`). No markup change.

### 9.3 Swatch color without inline styles
The color is a class, not `style="--c:..."`. A generated sheet `public/css/eval-colors.css`, loaded by `how-it-works.html` after `app.css`, has one rule per color used: `.sw-E76F51 { --c: #E76F51; }` (uppercase, no `#` in the class). The generator (Alex or Vera, by hand, no build step) writes it in the same pass as the HTML and sets `data-text` with the WCAG black/white rule (color-science skill). A swatch with no matching rule would fall back to the `--c: #808080` default, which is a wrong color: Vera's test compares each swatch's computed `background-color` with its HEX text.

### 9.4 Reflow and fallbacks
- Below `40em` (`max-width: 39.99em`) the table becomes stacked blocks: `thead` is visually hidden, each `tbody tr` is a bordered block, the row header comes first, and each `td` shows `data-label` (`--text-sm` semibold `--text-secondary`) in column 1 and its value in column 2 (2fr / 3fr). No horizontal scroll at 320 px.
- Light/dark: tokens only. `--text-secondary` on `--surface-solid` is 7.5:1 light and 6.6:1 dark; `--text-primary` on `--fill-quiet` (table header) is about 15:1 light and 9.9:1 dark; `--danger` icon on `--surface-solid` 5.9:1 light, about 6.4:1 dark. By calculation (Unverified, Vera to measure).
- `prefers-contrast: more`: 2 px `currentColor` outlines on cards, table, note; row dividers and the note bar `currentColor`.
- `forced-colors`: system-color borders; photos keep their pixels (`forced-color-adjust: none`); swatch chips already keep their color (section 17).
- `prefers-reduced-motion` / `prefers-reduced-transparency`: nothing here animates or blurs.
- Unverified: the stacked table keeps its semantics in every browser. `display: block` on table parts can drop the role in some browsers, so Loom should add explicit roles (`table`, `rowgroup`, `row`, `columnheader`, `rowheader`, `cell`) to the table parts, which is harmless in wide mode.
