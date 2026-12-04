# Accessibility requirements (Apple HIG + WCAG 2.2)

**Sources**
- HIG *Accessibility*: https://developer.apple.com/design/human-interface-guidelines/accessibility
- WCAG 2.2: https://www.w3.org/TR/WCAG22/ · Understanding *1.4.3 Contrast (Minimum)*, *1.4.11 Non-text Contrast*, *2.1.1 Keyboard*,
  *2.4.7 Focus Visible*, *2.5.8 Target Size (Minimum)*, *4.1.3 Status Messages*, *1.4.1 Use of Color*: https://www.w3.org/WAI/WCAG22/Understanding/
- MDN `aria-live`: https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Reference/Attributes/aria-live

## What the sources say
- HIG: an accessible interface is "**Intuitive** … **Perceivable**. Your interface doesn't rely on any single method to convey information … **Adaptable**".
  With Reduce Motion on, reduce "automatic and repetitive animations, including zooming, scaling, and peripheral motion".
- WCAG 4.1.3: a *status message* is a "change in content that is not a change of context, and that provides information to the user on the success or results
  of an action, on the waiting state of an application, on the progress of a process, or on the existence of errors". It must be programmatically
  determinable (`role="status"` / `aria-live`) without moving focus.
- WCAG 2.5.8 needs targets of at least 24×24 CSS px (we use the HIG's 44). 2.4.7 requires a visible focus indicator. 2.1.1 says all functionality works from a
  keyboard.

## Our acceptance criteria (Wren audits, Vera tests)
1. Everything works with the keyboard alone, and focus is always visible and never lost (after delete, focus moves to the next tile or the toast).
2. One polite live region announces status: extracting, saved, copied, deleted, restored, and errors.
3. Each swatch's accessible name gives its HEX and share. Color is never the only cue.
4. Targets ≥ 44×44 px. Text contrast ≥ 4.5:1 and UI boundaries ≥ 3:1, also over photos and in dark mode.
5. Reduce Motion, Reduce Transparency and Increase Contrast are honored (Sable's tokens).
