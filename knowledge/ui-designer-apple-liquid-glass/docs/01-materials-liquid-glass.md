# Materials and Liquid Glass (Apple HIG)

**Source:** Apple Human Interface Guidelines, *Materials*: https://developer.apple.com/design/human-interface-guidelines/materials

## What the HIG says
- "A material is a visual effect that creates a sense of depth, layering, and hierarchy between foreground and background elements."
- "Liquid Glass forms a distinct functional layer for **controls and navigation elements** — like tab bars and sidebars — that floats above the content
  layer". "**Don't use Liquid Glass in the content layer.** … Instead, use Standard materials for elements in the content layer".
- "**Use Liquid Glass effects sparingly.** … overusing this material in multiple custom controls can provide a subpar user experience by distracting
  from that content. Limit these effects to the most important functional elements in your app."
- Two variants: "The **regular** variant blurs and adjusts the luminosity of background content to maintain legibility … Use the regular variant when
  background content might create legibility issues, or when components have a significant amount of text". "The **clear** variant is highly
  translucent … Use this variant for components that float above media backgrounds — such as photos and videos".
- "Only use clear Liquid Glass for components that appear over visually rich backgrounds." Dimming: "If the underlying content is bright, consider
  adding a **dark dimming layer of 35% opacity**." If it is "sufficiently dark … you don't need to apply a dimming layer."
- Variants respond to system settings, including "accessibility settings that **reduce transparency or increase contrast**".

## How we apply it (web, Apple-style only: no Apple fonts, logos or symbols)
| Surface | Layer | Material |
|---|---|---|
| Toolbar, floating action bar, sheets, toasts | controls/navigation | glass, **regular** (blur + luminosity) |
| Camera capture button over the live preview | control over media | glass, **clear** + 35% dark dim when the frame is bright |
| Photo, swatches, palette strips, library tiles | **content** | solid. **Swatches are never tinted or blurred** (color accuracy is the product) |
| Reduce transparency / Increase contrast | – | glass becomes `--surface-solid` |
Verified by running: `examples/01-glass-toolbar-legibility`.
