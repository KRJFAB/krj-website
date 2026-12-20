// Checks the built site: every page exists, and every local link, image and script points at a real file.
const fs = require('fs');
const path = require('path');
const DIST = path.join(__dirname, '..', 'dist');
const pages = ['index.html', 'industrial.html', 'decorative.html', 'gallery.html', 'contact.html', 'thanks.html', '404.html'];
let bad = 0;
for (const page of pages) {
  const file = path.join(DIST, page);
  if (!fs.existsSync(file)) { console.error('missing page', page); bad++; continue; }
  const html = fs.readFileSync(file, 'utf8');
  const refs = [...html.matchAll(/(?:href|src)="([^"]+)"/g), ...html.matchAll(/srcset="([^"]+)"/g)]
    .flatMap((m) => m[0].startsWith('srcset') ? m[1].split(',').map((s) => s.trim().split(' ')[0]) : [m[1]]);
  for (const r of refs) {
    if (/^(https?:|mailto:|tel:|#|data:)/.test(r)) continue;
    const local = r.split(/[?#]/)[0];
    if (!local) continue;
    if (!fs.existsSync(path.join(DIST, local))) { console.error(`${page}: broken link ${r}`); bad++; }
  }
  if (!/<title>[^<]{10,}<\/title>/.test(html)) { console.error(page, 'has no title'); bad++; }
}
for (const f of ['og-image.jpg', 'favicon.svg', 'apple-touch-icon.png', 'sitemap.xml', 'robots.txt']) {
  if (!fs.existsSync(path.join(DIST, f))) { console.error('missing', f); bad++; }
}
if (bad) { console.error(`${bad} problem(s)`); process.exit(1); }
console.log('site check OK:', pages.length, 'pages');
