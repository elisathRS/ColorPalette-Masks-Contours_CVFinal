# Color and Dark Mode (Apple HIG)

**Sources**
- HIG *Color*: https://developer.apple.com/design/human-interface-guidelines/color
- HIG *Dark Mode*: https://developer.apple.com/design/human-interface-guidelines/dark-mode
- MDN `prefers-color-scheme`: https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-color-scheme
- MDN `color-mix()`: https://developer.mozilla.org/en-US/docs/Web/CSS/color_value/color-mix

## What the HIG says
- "Avoid using the same color to mean different things." Use color consistently for status and interactivity.
- "Make sure all your app's colors work well in **light, dark, and increased contrast** contexts. … If you define a custom color, make sure to supply light
  and dark variants, and an increased contrast option for each variant".
- Dark Mode: "**Avoid offering an app-specific appearance setting.** … they may think your app is broken because it doesn't respond to their systemwide
  appearance choice." "Ensure that your app looks good in both appearance modes." Test "with Increase Contrast and Reduce Transparency turned on".
- "The color palette in Dark Mode includes dimmer background colors and brighter foreground colors … these colors aren't necessarily inversions".
- MDN: `color-mix()` "takes one or more `<color>` values and returns the result of mixing them in a given colorspace by a given amount".

## Rules for our tokens
- Light values in `:root`, dark values in `@media (prefers-color-scheme: dark)`, and stronger edges/text in `@media (prefers-contrast: more)`.
  No in-app theme switch (the HIG says to follow the system).
- `--accent` is used only for interactive things. Status colors (`--danger`) are never reused decoratively.
- The palette's own colors are content: they never change with the theme.
