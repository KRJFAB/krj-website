// Shrinks oversized photos in photos/ in place, so the repo stays small.
// Phone photos (3-9 MB) become ~2400 px JPEGs (~0.5-1 MB). The photo date (EXIF) is kept.
// Runs in the GitHub Action before every build; safe to run again (small photos are skipped).
const sharp = require('sharp');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', 'photos');
const MAX_PX = 2400;
const MAX_BYTES = 1.5 * 1024 * 1024;
const IMG = /\.(jpe?g|png|webp|tiff?|avif|heic|heif)$/i;

async function shrink(file) {
  const meta = await sharp(file).metadata();
  const size = fs.statSync(file).size;
  const isJpeg = /\.jpe?g$/i.test(file);
  const big = Math.max(meta.width || 0, meta.height || 0) > MAX_PX || size > MAX_BYTES;
  const rotated = meta.orientation && meta.orientation !== 1;
  if (isJpeg && !big && !rotated) return null;
  const out = file.replace(IMG, '.jpg');
  const buf = await sharp(file)
    .rotate()
    .resize(MAX_PX, MAX_PX, { fit: 'inside', withoutEnlargement: true })
    .keepExif()
    .withExifMerge({ IFD0: { Orientation: '1' } })
    .jpeg({ quality: 85, mozjpeg: true })
    .toBuffer();
  if (out !== file && fs.existsSync(out)) throw new Error(`${out} already exists; rename ${file}`);
  fs.writeFileSync(out, buf);
  if (out !== file) fs.unlinkSync(file);
  return `${path.relative(ROOT, file)}: ${Math.round(size / 1024)} KB -> ${Math.round(buf.length / 1024)} KB`;
}

async function main() {
  const files = [];
  (function walk(d) {
    for (const f of fs.readdirSync(d)) {
      const p = path.join(d, f);
      if (fs.statSync(p).isDirectory()) walk(p);
      else if (IMG.test(f)) files.push(p);
    }
  })(ROOT);
  let n = 0;
  for (const f of files) {
    try {
      const r = await shrink(f);
      if (r) { console.log('shrunk', r); n++; }
    } catch (e) {
      console.error('could not read', path.relative(ROOT, f), '-', e.message);
    }
  }
  console.log(`${n} of ${files.length} photos shrunk`);
}
main();
