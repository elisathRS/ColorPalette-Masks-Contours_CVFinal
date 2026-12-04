// Renders the frozen color objects as accessible swatches. Label color = black or white, whichever contrasts more.
const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const L = ([r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
export const onColor = (rgb) => ((L(rgb) + 0.05) / 0.05 >= 1.05 / (L(rgb) + 0.05) ? '#000000' : '#FFFFFF');
export function renderPalette(list, colors, { onCopy } = {}) {
  list.replaceChildren(...colors.map((c) => {
    const pct = Math.round(c.share * 100);
    const li = document.createElement('li'); li.className = 'swatch';
    li.style.setProperty('--c', c.hex); li.style.setProperty('--on-c', onColor(c.rgb)); li.style.setProperty('--share', `${Math.max(2, pct)}%`);
    const chip = document.createElement('button'); chip.className = 'swatch__chip'; chip.textContent = c.hex;
    chip.setAttribute('aria-label', `${c.hex}, ${pct} percent. Copy`);
    chip.addEventListener('click', () => onCopy?.(c.hex));
    const meta = document.createElement('div'); meta.className = 'swatch__meta';
    meta.textContent = `RGB ${c.rgb.join(', ')} · ${pct}%`;
    const bar = document.createElement('div'); bar.className = 'swatch__bar'; bar.setAttribute('aria-hidden', 'true'); meta.append(bar);
    li.append(chip, meta); return li;
  }));
}
