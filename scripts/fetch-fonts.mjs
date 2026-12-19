/* Pulls the two brand faces from Google Fonts, latin and latin-ext only, and
   writes public/css/fonts.css pointing at the local copies. Nothing on the
   site ever asks Google for a font; this is the only thing that talks to them,
   and only when it is run by hand.

     node scripts/fetch-fonts.mjs public/assets/fonts public/css/fonts.css

   Both faces are variable fonts, so one file per subset and style covers every
   weight in the requested range. Bodoni Moda also carries an optical size
   axis: the browser picks the right cut for each size on its own, which is
   what gives the large headings their hairline serifs while small text stays
   sturdy enough to read.

   Edit WANT below first. Old files are left behind, so delete any face that
   drops out of the list. */
import { writeFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';

const OUT_FONTS = process.argv[2];
const OUT_CSS = process.argv[3];

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const WANT = [
  {
    slug: 'bodoni',
    family: 'Bodoni Moda',
    css: 'https://fonts.googleapis.com/css2?family=Bodoni+Moda:ital,opsz,wght@0,6..96,400..600;1,6..96,400..500&display=swap',
  },
  {
    slug: 'jost',
    family: 'Jost',
    css: 'https://fonts.googleapis.com/css2?family=Jost:wght@300..600&display=swap',
  },
];

const KEEP = new Set(['latin', 'latin-ext']);

async function faces(url) {
  const res = await fetch(url, { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error(`${url} -> ${res.status}`);
  const text = await res.text();

  const out = [];
  const re = /\/\*\s*([a-z-]+)\s*\*\/\s*@font-face\s*\{([^}]+)\}/g;
  let m;
  while ((m = re.exec(text))) {
    const subset = m[1];
    if (!KEEP.has(subset)) continue;
    const body = m[2];
    const pick = (key) => (body.match(new RegExp(key + ':\\s*([^;]+);')) || [])[1]?.trim();
    out.push({
      subset,
      style: pick('font-style') || 'normal',
      weight: pick('font-weight') || '400',
      range: pick('unicode-range'),
      src: (body.match(/url\((https:[^)]+)\)/) || [])[1],
    });
  }
  return out;
}

await mkdir(OUT_FONTS, { recursive: true });

let css = `/* Self-hosted brand faces, latin subsets only. Both SIL Open Font License 1.1.
   Bodoni Moda by Owen Earl carries the headings, the titles and the reading
   text; Jost by Owen Earl carries the labels, the controls and the figures in
   small print. Both are variable, and Bodoni Moda sets its own optical size.

   Regenerate with scripts/fetch-fonts.mjs if a subset ever needs widening. */
`;

for (const face of WANT) {
  const list = await faces(face.css);
  for (const f of list) {
    const italic = f.style === 'italic' ? '-italic' : '';
    const name = `${face.slug}-${f.subset}${italic}.woff2`;
    const bytes = Buffer.from(
      await (await fetch(f.src, { headers: { 'User-Agent': UA } })).arrayBuffer(),
    );
    await writeFile(join(OUT_FONTS, name), bytes);
    css += `
@font-face {
  font-family: '${face.family}';
  font-style: ${f.style};
  font-weight: ${f.weight};
  font-display: swap;
  src: url('../assets/fonts/${name}') format('woff2');
  unicode-range: ${f.range};
}
`;
    console.log(name.padEnd(30), f.weight.padEnd(9), bytes.length.toLocaleString(), 'bytes');
  }
}

await writeFile(OUT_CSS, css, 'utf8');
console.log('wrote', OUT_CSS);
