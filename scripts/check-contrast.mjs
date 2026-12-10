// Programmatic WCAG 2.1 contrast audit for Lumora Cloud Ice/Cobalt Light & Obsidian Dark palettes
const TOKEN_PAIRS = [
  // Dark Theme
  { name: '[DARK] Primary text (#F5F3FA) on Obsidian canvas (#07060C)', fg: '#F5F3FA', bg: '#07060C', min: 7.0 },
  { name: '[DARK] Primary text (#F5F3FA) on Surface (#0F0D18)', fg: '#F5F3FA', bg: '#0F0D18', min: 7.0 },
  { name: '[DARK] Secondary text (#A9A3BD) on Obsidian (#07060C)', fg: '#A9A3BD', bg: '#07060C', min: 7.0 },
  { name: '[DARK] Secondary text (#A9A3BD) on Surface (#0F0D18)', fg: '#A9A3BD', bg: '#0F0D18', min: 7.0 },
  { name: '[DARK] Secondary text (#A9A3BD) on Elevated (#171424)', fg: '#A9A3BD', bg: '#171424', min: 4.5 },
  { name: '[DARK] Obsidian ink (#07060C) on Champagne Gold CTA (#E8C27A)', fg: '#07060C', bg: '#E8C27A', min: 7.0 },
  { name: '[DARK] Obsidian ink (#07060C) on Bright Gold (#F6E2B3)', fg: '#07060C', bg: '#F6E2B3', min: 7.0 },
  { name: '[DARK] Champagne Gold (#E8C27A) on Surface (#0F0D18)', fg: '#E8C27A', bg: '#0F0D18', min: 7.0 },
  { name: '[DARK] White (#FFFFFF) on Electric Violet (#6D4AFF)', fg: '#FFFFFF', bg: '#6D4AFF', min: 4.5 },
  { name: '[DARK] Violet ink (#C4B5FD) on Surface (#0F0D18)', fg: '#C4B5FD', bg: '#0F0D18', min: 7.0 },
  { name: '[DARK] Success (#34D399) on Surface (#0F0D18)', fg: '#34D399', bg: '#0F0D18', min: 7.0 },
  { name: '[DARK] Warning (#FBBF24) on Surface (#0F0D18)', fg: '#FBBF24', bg: '#0F0D18', min: 7.0 },
  { name: '[DARK] Danger (#F87171) on Surface (#0F0D18)', fg: '#F87171', bg: '#0F0D18', min: 4.5 },
  { name: '[DARK] Info (#60A5FA) on Surface (#0F0D18)', fg: '#60A5FA', bg: '#0F0D18', min: 4.5 },

  // Cloud Ice & Cobalt Light Theme (CineBook Reference)
  { name: '[LIGHT] Navy Slate (#0F172A) on Cloud Ice canvas (#F4F7FB)', fg: '#0F172A', bg: '#F4F7FB', min: 7.0 },
  { name: '[LIGHT] Navy Slate (#0F172A) on Pure White surface (#FFFFFF)', fg: '#0F172A', bg: '#FFFFFF', min: 7.0 },
  { name: '[LIGHT] Cool Slate (#475569) on Cloud Ice canvas (#F4F7FB)', fg: '#475569', bg: '#F4F7FB', min: 4.5 },
  { name: '[LIGHT] Cool Slate (#475569) on Pure White surface (#FFFFFF)', fg: '#475569', bg: '#FFFFFF', min: 7.0 },
  { name: '[LIGHT] Cool Slate (#475569) on Soft Sky elevated (#EFF4FB)', fg: '#475569', bg: '#EFF4FB', min: 4.5 },
  { name: '[LIGHT] Pure White (#FFFFFF) on Cobalt Blue CTA (#2563EB)', fg: '#FFFFFF', bg: '#2563EB', min: 4.5 },
  { name: '[LIGHT] Pure White (#FFFFFF) on Deep Cobalt Hover (#1D4ED8)', fg: '#FFFFFF', bg: '#1D4ED8', min: 4.5 },
  { name: '[LIGHT] Cobalt Blue (#2563EB) on Pure White (#FFFFFF)', fg: '#2563EB', bg: '#FFFFFF', min: 4.5 },
  { name: '[LIGHT] Deep Cobalt (#1D4ED8) on Soft Sky elevated (#EFF4FB)', fg: '#1D4ED8', bg: '#EFF4FB', min: 4.5 },
  { name: '[LIGHT] Pure White (#FFFFFF) on Indigo (#4F46E5)', fg: '#FFFFFF', bg: '#4F46E5', min: 4.5 },
  { name: '[LIGHT] Deep Indigo (#4338CA) on Pure White (#FFFFFF)', fg: '#4338CA', bg: '#FFFFFF', min: 7.0 },
  { name: '[LIGHT] Emerald (#047857) on Pure White (#FFFFFF)', fg: '#047857', bg: '#FFFFFF', min: 4.5 },
  { name: '[LIGHT] Rich Amber (#854D0E) on Soft Sky elevated (#EFF4FB)', fg: '#854D0E', bg: '#EFF4FB', min: 4.5 },
  { name: '[LIGHT] Crimson (#DC2626) on Pure White (#FFFFFF)', fg: '#DC2626', bg: '#FFFFFF', min: 4.5 },
];

function hexToRgb(hex) {
  const clean = hex.replace('#', '');
  const num = parseInt(clean, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function relativeLuminance(hex) {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(fg, bg) {
  const l1 = relativeLuminance(fg);
  const l2 = relativeLuminance(bg);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

let failures = 0;
console.log('Lumora Dual-Theme (Cobalt Light + Obsidian Dark) WCAG Contrast Audit:\n');
for (const pair of TOKEN_PAIRS) {
  const ratio = contrastRatio(pair.fg, pair.bg);
  const pass = ratio >= pair.min;
  const level = ratio >= 7.0 ? 'AAA' : ratio >= 4.5 ? 'AA' : 'FAIL';
  if (!pass) failures++;
  console.log(
    `${pass ? 'PASS' : 'FAIL'} [${level}] ${pair.name}: ${ratio.toFixed(2)}:1 (min ${pair.min}:1)`,
  );
}

if (failures > 0) {
  console.error(`\n${failures} contrast violation(s) detected.`);
  process.exit(1);
}
console.log(`\nAll ${TOKEN_PAIRS.length}/${TOKEN_PAIRS.length} Dark & Light token pairs pass WCAG contrast checks.`);
