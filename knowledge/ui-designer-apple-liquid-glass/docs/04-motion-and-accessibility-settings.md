# Motion, Reduce Motion, Reduce Transparency, Increase Contrast

**Sources**
- HIG *Motion*: https://developer.apple.com/design/human-interface-guidelines/motion
- HIG *Accessibility*: https://developer.apple.com/design/human-interface-guidelines/accessibility
- MDN `prefers-reduced-motion`: https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-reduced-motion
- MDN `prefers-reduced-transparency` (experimental, limited availability): https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-reduced-transparency
- MDN `prefers-contrast`: https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-contrast

## What the sources say
- HIG Motion: "Add motion purposefully … Don't add motion for the sake of adding motion." "**Make motion optional.** … avoid using it as the only way to
  communicate important information." "Aim for brevity and precision in feedback animations." "generally avoid adding motion to UI interactions that
  occur frequently."
- HIG Accessibility: with Reduce Motion on, "ensure your app or game responds by reducing automatic and repetitive animations, including zooming, scaling,
  and peripheral motion".
- MDN `prefers-contrast: more` "Indicates that user has notified the system that they prefer an interface that has a higher level of contrast."
- MDN `prefers-reduced-transparency` is **experimental with limited availability**, so pair it with `prefers-contrast: more` and an `@supports`
  fallback.

## Rules
- Durations: `--dur-fast` 150 ms, `--dur-normal` 250 ms, easing `--ease-standard: cubic-bezier(.2,.8,.2,1)`. No bounce. Never animate `backdrop-filter`.
- `@media (prefers-reduced-motion: reduce)`: transitions → opacity only or none. No sliding sheets (fade instead).
- `@media (prefers-reduced-transparency: reduce), (prefers-contrast: more)`: glass → `--surface-solid`, edges stronger.
- Verified by running: `examples/01` (media emulation through Chromium/CDP) and `examples/02` (reduced motion disables the swatch transition).
