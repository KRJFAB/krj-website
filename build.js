// Builds the KRJ website into dist/ from content/site.json and the photos/ folders.
//   node build.js            -> dist/
// Photos: photos/<category id>/*.jpg (newest first by photo date), photos/home/ = big photos on the
// home page, photos/shop/ = shop photo. Resized copies go to dist/img/.
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const sharp = require('sharp');
const exifReader = require('exif-reader');

const ROOT = __dirname;
const OUT = path.join(ROOT, 'dist');
const PHOTOS = path.join(ROOT, 'photos');
const site = JSON.parse(fs.readFileSync(path.join(ROOT, 'content', 'site.json'), 'utf8'));
const B = site.business;
const TAGS = JSON.parse(fs.readFileSync(path.join(ROOT, 'content', 'tags.json'), 'utf8'));
const tagsFor = (p) => TAGS.photos[`${p.folder}/${p.name}`] || TAGS.folders[p.folder] || [];
const IMG_RE = /\.(jpe?g|png|webp)$/i;
const SIZES = [640, 1600];

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const slug = (s) => s.toLowerCase().replace(/\.[a-z]+$/, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

// ---------- photos ----------
function gitAddedDate(file) {
  try {
    const out = execFileSync('git', ['log', '--diff-filter=A', '--follow', '--format=%ct', '-1', '--', file], { cwd: ROOT, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
    return out ? new Date(Number(out) * 1000) : null;
  } catch { return null; }
}

async function readPhoto(file) {
  const meta = await sharp(file).metadata();
  let date = null;
  try {
    if (meta.exif) {
      const e = exifReader(meta.exif);
      date = (e.Photo && e.Photo.DateTimeOriginal) || (e.Image && e.Image.DateTime) || null;
    }
  } catch { /* no usable EXIF */ }
  if (!(date instanceof Date) || isNaN(date)) date = gitAddedDate(file) || fs.statSync(file).mtime;
  const portrait = meta.orientation >= 5;
  return { file, date, w: portrait ? meta.height : meta.width, h: portrait ? meta.width : meta.height };
}

async function listFolder(id) {
  const dir = path.join(PHOTOS, id);
  if (!fs.existsSync(dir)) return [];
  const files = fs.readdirSync(dir).filter((f) => IMG_RE.test(f) && !f.startsWith('.'));
  const list = [];
  for (const f of files) {
    try { list.push({ ...(await readPhoto(path.join(dir, f))), folder: id, name: f }); }
    catch (e) { console.warn('skipped unreadable photo', id + '/' + f, e.message); }
  }
  // Newest first; same date -> higher file name first (toolbox-08 before toolbox-01).
  return list.sort((a, b) => b.date - a.date || b.name.localeCompare(a.name, undefined, { numeric: true }));
}

async function renderPhoto(p) {
  const base = `img/${p.folder}/${slug(p.name)}`;
  p.src = {};
  for (const w of SIZES) {
    const rel = `${base}-${w}.jpg`;
    const dest = path.join(OUT, rel);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    if (!fs.existsSync(dest) || fs.statSync(dest).mtimeMs < fs.statSync(p.file).mtimeMs) {
      await sharp(p.file).rotate().resize(w, w, { fit: 'inside', withoutEnlargement: true })
        .jpeg({ quality: w > 1000 ? 80 : 76, mozjpeg: true, progressive: true }).toFile(dest);
    }
    p.src[w] = rel;
  }
  const scale = Math.min(1, SIZES[0] / Math.max(p.w, p.h));
  p.tw = Math.round(p.w * scale); p.th = Math.round(p.h * scale);
  return p;
}

// ---------- html pieces ----------
const catById = Object.fromEntries(site.categories.map((c) => [c.id, c]));
const NAV = [
  ['index.html', 'Home'],
  ['industrial.html', 'Industrial'],
  ['decorative.html', 'Decorative'],
  ['gallery.html', 'Gallery'],
  ['contact.html', 'Contact'],
];

function img(p, { cls = '', sizes = '(max-width: 700px) 100vw, 33vw', lazy = true, alt } = {}) {
  return `<img src="${p.src[640]}" srcset="${p.src[640]} 640w, ${p.src[1600]} 1600w" sizes="${sizes}" width="${p.tw}" height="${p.th}" alt="${esc(alt || catById[p.folder]?.name || 'KRJ job photo')}"${lazy ? ' loading="lazy" decoding="async"' : ' fetchpriority="high"'}${cls ? ` class="${cls}"` : ''}>`;
}

function layout({ file, title, description, body, extraHead = '' }) {
  const url = `${site.url}/${file === 'index.html' ? '' : file}`;
  const nav = NAV.map(([href, label]) => `<a href="${href}"${href === file ? ' aria-current="page"' : ''}>${label}</a>`).join('');
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
${site.live ? '<meta name="robots" content="index,follow">' : '<meta name="robots" content="noindex">'}
<link rel="canonical" href="${url}">
<meta name="theme-color" content="#0b1220">
<link rel="icon" href="favicon.svg" type="image/svg+xml">
<link rel="icon" href="favicon-32.png" sizes="32x32" type="image/png">
<link rel="apple-touch-icon" href="apple-touch-icon.png">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${esc(B.name)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${site.url}/og-image.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<link rel="stylesheet" href="site.css?v=${BUILD_ID}">
${extraHead}
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
<header class="top">
  <div class="wrap top-in">
    <a class="brand" href="index.html"><img src="krj-logo.svg" width="44" height="44" alt=""><span><strong>${esc(B.name)}</strong><small>${esc(B.tagline)}</small></span></a>
    <nav class="nav" id="nav" aria-label="Main">${nav}</nav>
    <a class="btn btn-amber top-quote" href="contact.html">Get a quote</a>
    <button class="menu-btn" id="menuBtn" aria-label="Menu" aria-expanded="false" aria-controls="nav"><span></span><span></span><span></span></button>
  </div>
</header>
<main id="main">
${body}
</main>
<footer class="foot">
  <div class="wrap foot-in">
    <div>
      <strong>${esc(B.name)}</strong>
      <p>${esc(B.street)}, ${esc(B.city)}, ${esc(B.region)}<br>Serving ${esc(B.area)}<br>Open ${esc(B.hours)}<br>${esc(B.payment)}</p>
    </div>
    <div>
      <strong>Contact</strong>
      <p><a href="tel:${B.phoneTel}">${esc(B.phone)}</a><br><a href="mailto:${esc(B.email)}">${esc(B.email)}</a><br><a href="${esc(B.facebook)}" rel="noopener" target="_blank">Facebook</a></p>
    </div>
    <div>
      <strong>Pages</strong>
      <p>${NAV.slice(1).map(([h, l]) => `<a href="${h}">${l}</a>`).join('<br>')}</p>
    </div>
  </div>
  <p class="wrap copy">© ${new Date().getFullYear()} ${esc(B.name)}</p>
</footer>
<div class="callbar">
  <a href="tel:${B.phoneTel}" class="btn btn-ghost">Call ${esc(B.phone)}</a>
  <a href="contact.html" class="btn btn-amber">Get a quote</a>
</div>
<script src="site.js?v=${BUILD_ID}" defer></script>
</body>
</html>
`;
}

function catCard(c, photo) {
  const href = c.page === 'gallery' ? `gallery.html#${c.id}` : `${c.page}.html#${c.id}`;
  return `<a class="card" href="${href}">
  <div class="card-img">${photo ? img(photo, { sizes: '(max-width: 700px) 100vw, 30vw', alt: c.name }) : '<img class="card-logo" src="krj-logo.svg" alt="" width="120" height="120">'}</div>
  <div class="card-body"><strong>${esc(c.name)}</strong><span>${esc(c.short)}</span></div>
</a>`;
}

function photoTile(p, i) {
  const c = catById[p.folder];
  return `<a class="tile" href="${p.src[1600]}" data-cat="${p.folder}" data-for="${tagsFor(p).join(' ')}" data-i="${i}" data-caption="${esc(c ? c.name : '')}">${img(p, { sizes: '(max-width: 700px) 50vw, 25vw' })}</a>`;
}

// ---------- pages ----------
function homePage(photos, homePhotos, latest) {
  const hero = homePhotos.length ? homePhotos : latest.slice(0, 4);
  const slides = hero.map((p, i) => `<div class="slide${i === 0 ? ' on' : ''}">${img(p, { sizes: '100vw', lazy: i > 0, alt: 'KRJ job: ' + (catById[p.folder]?.name || 'custom work') })}</div>`).join('');
  const cards = site.categories.map((c) => catCard(c, photos[c.id]?.[0])).join('\n');
  const recent = latest.slice(0, 8).map(photoTile).join('');
  return layout({
    file: 'index.html',
    title: site.home.title,
    description: site.home.description,
    extraHead: `<script type="application/ld+json">${JSON.stringify(schema())}</script>`,
    body: `
<section class="hero">
  <div class="slides" aria-hidden="true">${slides}</div>
  <div class="wrap hero-in">
    <h1>${esc(site.home.headline)}</h1>
    <p>${esc(site.home.intro)}</p>
    <div class="actions">
      <a class="btn btn-amber btn-lg" href="contact.html">Get a quote</a>
      <a class="btn btn-ghost btn-lg" href="tel:${B.phoneTel}">Call ${esc(B.phone)}</a>
    </div>
  </div>
</section>

<section class="band">
  <div class="wrap">
    <h2>What we build</h2>
    <div class="cards">${cards}</div>
  </div>
</section>

<section class="band band-dark">
  <div class="wrap">
    <div class="row-head"><h2>Recent jobs</h2><span><a href="gallery.html">See all photos →</a> &nbsp;·&nbsp; <a href="${esc(B.facebook)}" target="_blank" rel="noopener">More on Facebook →</a></span></div>
    <div class="tiles" data-lightbox>${recent}</div>
  </div>
</section>

<section class="band">
  <div class="wrap split">
    <div>
      <h2>Built tough. Built right. Built local.</h2>
      <p class="lead">${esc(site.home.about)}</p>
      <a class="btn btn-ghost" href="#shop">What's in the shop</a>
    </div>
    ${photos.shop?.[0] ? `<div class="split-img">${img(photos.shop.find((p) => /about-shop-01/.test(p.name)) || photos.shop[0], { sizes: '(max-width: 700px) 100vw, 50vw', alt: 'Inside the KRJ shop' })}</div>` : ''}
  </div>
</section>

${capsBand()}

<section class="band band-dark" id="find-us">
  <div class="wrap split">
    <div>
      <h2>Find the shop</h2>
      <p class="lead">${esc(B.street)}, ${esc(B.city)}, ${esc(B.region)}<br>Open ${esc(B.hours)}</p>
      <p>${esc(B.serviceNote)}</p>
      <p class="small">We take ${esc(B.payment.charAt(0).toLowerCase() + B.payment.slice(1))}.<br>See what customers say on <a href="${esc(B.googleReviews)}" target="_blank" rel="noopener">Google</a> and <a href="${esc(B.facebookReviews)}" target="_blank" rel="noopener">Facebook</a>.</p>
      <div class="actions"><a class="btn btn-amber" href="${esc(B.mapsUrl)}" target="_blank" rel="noopener">Get directions</a><a class="btn btn-ghost" href="tel:${B.phoneTel}">Call ${esc(B.phone)}</a><a class="btn btn-ghost" href="${esc(B.facebook)}" target="_blank" rel="noopener">Facebook</a></div>
    </div>
    ${mapBlock()}
  </div>
</section>
${ctaBand()}`,
  });
}

function capsBand() {
  const c = site.capabilities;
  if (!c) return '';
  return `
<section class="band" id="shop">
  <div class="wrap">
    <h2>${esc(c.heading)}</h2>
    <div class="caps">
      <div class="caps-col">
        <h3>Equipment</h3>
        <dl class="caps-list">${c.equipment.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
      </div>
      <div class="caps-col">
        <h3>Materials</h3>
        <dl class="caps-list">${c.materials.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
        <p class="small">${esc(c.note)}</p>
      </div>
    </div>
  </div>
</section>`;
}

function faqBand(dark = true) {
  return `
<section class="band${dark ? ' band-dark' : ''}" id="faq">
  <div class="wrap">
    <h2>Questions we get a lot</h2>
    <div class="faq">${site.faq.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')}</div>
  </div>
</section>`;
}

function faqSchema() {
  return { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: site.faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) };
}

function mapBlock(cls = '') {
  return `<div class="map ${cls}"><iframe src="${esc(B.mapEmbed)}" title="Map to ${esc(B.name)}, ${esc(B.street)}, ${esc(B.city)}" loading="lazy" referrerpolicy="no-referrer-when-downgrade" allowfullscreen></iframe></div>`;
}

function ctaBand() {
  return `
<section class="cta">
  <div class="wrap cta-in">
    <div><h2>Have a drawing or an idea?</h2><p>Send a sketch, a DXF or a photo with measurements, and we'll turn it into a finished piece.</p></div>
    <a class="btn btn-amber btn-lg" href="contact.html">Start a quote</a>
  </div>
</section>`;
}

function categoryPage(pageId, photos) {
  const pg = site.pages[pageId];
  const cats = site.categories.filter((c) => c.page === pageId);
  const jump = cats.map((c) => `<a href="#${c.id}">${esc(c.name)}</a>`).join('');
  const sections = cats.map((c) => {
    const ph = photos[c.id] || [];
    const table = c.table ? `<div class="table-wrap"><table><thead><tr>${c.table.head.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${c.table.rows.map((r) => `<tr>${r.map((v) => `<td>${esc(v)}</td>`).join('')}</tr>`).join('')}</tbody></table></div><p class="small">Every build is quoted to your size and spec. Ask for a price.</p>` : '';
    return `
<section class="prod" id="${c.id}">
  <div class="wrap prod-in">
    <div class="prod-text">
      <h2>${esc(c.name)}</h2>
      <p class="lead">${esc(c.intro)}</p>
      <ul class="ticks">${(c.features || []).map((f) => `<li>${esc(f)}</li>`).join('')}</ul>
      ${table}
      <div class="actions"><a class="btn btn-amber" href="contact.html?project=${c.id}">Get a quote</a>${ph.length > 4 ? `<a class="btn btn-ghost" href="gallery.html#${c.id}">See all ${ph.length} photos</a>` : ''}</div>
    </div>
    <div class="prod-photos tiles tiles-2" data-lightbox>${ph.slice(0, 4).map(photoTile).join('') || '<p class="small">Photos coming soon.</p>'}</div>
  </div>
</section>`;
  }).join('\n');
  const faq = pageId === 'decorative' ? faqBand() : '';
  return layout({
    file: `${pageId}.html`,
    title: pg.title,
    description: pg.description,
    body: `
<section class="page-head"><div class="wrap"><h1>${esc(pg.heading)}</h1><p>${esc(pg.intro)}</p><nav class="chips" aria-label="On this page">${jump}</nav></div></section>
${sections}
${faq}
${ctaBand()}`,
  });
}

function galleryPage(all) {
  const pg = site.pages.gallery;
  const counts = {};
  all.forEach((p) => { counts[p.folder] = (counts[p.folder] || 0) + 1; });
  const chips = [`<button class="chip on" data-filter="all">All (${all.length})</button>`]
    .concat(site.categories.filter((c) => counts[c.id]).map((c) => `<button class="chip" data-filter="${c.id}">${esc(c.name)} (${counts[c.id]})</button>`)).join('');
  const forCounts = {};
  all.forEach((p) => tagsFor(p).forEach((t) => { forCounts[t] = (forCounts[t] || 0) + 1; }));
  const forChips = [`<button class="chip on" data-for="all">Everyone</button>`]
    .concat(Object.entries(TAGS.types).filter(([k]) => forCounts[k]).map(([k, v]) => `<button class="chip" data-for="${k}">${esc(v)} (${forCounts[k]})</button>`)).join('');
  return layout({
    file: 'gallery.html',
    title: pg.title,
    description: pg.description,
    body: `
<section class="page-head"><div class="wrap"><h1>${esc(pg.heading)}</h1><p>${esc(pg.intro)}</p><div class="filter-row"><span class="filter-label">What</span><div class="chips" id="filters">${chips}</div></div><div class="filter-row"><span class="filter-label">Who it's for</span><div class="chips" id="forFilters">${forChips}</div></div></div></section>
<section class="band"><div class="wrap"><div class="tiles tiles-gallery" id="grid" data-lightbox>${all.map(photoTile).join('')}</div>
<p class="small center">More on our <a href="${esc(B.facebook)}" target="_blank" rel="noopener">Facebook page</a>.</p></div></section>
${ctaBand()}`,
  });
}

function contactPage() {
  const pg = site.pages.contact;
  const projects = site.categories.map((c) => `<option value="${c.id}">${esc(c.name)}</option>`).join('');
  return layout({
    file: 'contact.html',
    title: pg.title,
    description: pg.description,
    extraHead: `<script type="application/ld+json">${JSON.stringify(faqSchema())}</script>`,
    body: `
<section class="page-head"><div class="wrap"><h1>${esc(pg.heading)}</h1><p>${esc(pg.intro)}</p></div></section>
<section class="band"><div class="wrap contact-in">
<form id="quoteForm" class="form" action="https://formsubmit.co/${esc(B.email)}" method="POST" enctype="multipart/form-data" novalidate>
  <input type="hidden" name="_subject" value="New quote request from the website">
  <input type="hidden" name="_template" value="table">
  <input type="hidden" name="_captcha" value="false">
  <input type="hidden" name="_next" value="">
  <input type="text" name="_honey" class="hp" tabindex="-1" autocomplete="off" aria-hidden="true">
  <div class="grid2">
    <label>Name<input name="name" required autocomplete="name"></label>
    <label>Phone<input name="phone" type="tel" autocomplete="tel"></label>
  </div>
  <label>Email<input name="email" type="email" required autocomplete="email"></label>
  <div class="grid2">
    <label>What do you need?<select name="project" id="project"><option value="">Not sure / general question</option>${projects}</select></label>
    <label>Material<select name="material"><option value="">Not sure</option><option>Aluminum</option><option>Steel</option><option>Stainless</option></select></label>
  </div>
  <div class="grid2">
    <label>Size / dimensions<input name="size" placeholder='e.g. 60" x 20" x 18"'></label>
    <label>How many?<input name="quantity" type="number" min="1" value="1" inputmode="numeric"></label>
  </div>
  <div class="grid2">
    <label>When do you need it?<select name="needed_by" id="needBy"><option>No rush</option><option>1–2 weeks</option><option>2–4 weeks</option><option value="date">A specific date</option></select></label>
    <label id="dateWrap" hidden>Date<input name="needed_by_date" type="date"></label>
  </div>
  <label>Tell us about it<textarea name="message" rows="5" required placeholder="What it's for, finish (paint or raw), anything else we should know"></textarea></label>
  <div class="files">
    <label class="file-btn">Add photos, sketches or DXF files<input type="file" id="fileInput" name="attachment" multiple accept="image/*,.pdf,.dxf,.dwg,.step,.stp"></label>
    <p class="small">Up to 10 MB in total. Big phone photos are shrunk automatically before sending.</p>
    <ul id="fileList" class="file-list"></ul>
  </div>
  <p class="form-msg" id="formMsg" role="alert"></p>
  <button class="btn btn-amber btn-lg" type="submit" id="sendBtn">Send request</button>
</form>
<aside class="contact-side">
  <h2>Reach us directly</h2>
  <p><a class="big-link" href="tel:${B.phoneTel}">${esc(B.phone)}</a></p>
  <p><a href="mailto:${esc(B.email)}">${esc(B.email)}</a></p>
  <h3>Shop</h3>
  <p>${esc(B.street)}<br>${esc(B.city)}, ${esc(B.region)}<br><a href="${esc(B.mapsUrl)}" target="_blank" rel="noopener">Get directions</a></p>
  ${mapBlock('map-small')}
  <h3>Hours</h3>
  <p>${esc(B.hours)}</p>
  <h3>Payment</h3>
  <p>${esc(B.payment)}</p>
  <h3>Follow our work</h3>
  <p><a class="btn btn-ghost" href="${esc(B.facebook)}" target="_blank" rel="noopener">KRJ on Facebook</a></p>
</aside>
</div></section>
${faqBand()}`,
  });
}

function simplePage(file, title, heading, text, extraHead = '') {
  return layout({ file, title, description: text, extraHead, body: `<section class="page-head"><div class="wrap"><h1>${esc(heading)}</h1><p>${text}</p><div class="actions"><a class="btn btn-amber" href="index.html">Back to home</a></div></div></section>` });
}

function schema() {
  return {
    '@context': 'https://schema.org',
    '@type': 'LocalBusiness',
    name: B.name,
    url: site.url + '/',
    image: site.url + '/og-image.jpg',
    logo: site.url + '/apple-touch-icon.png',
    telephone: B.phoneTel,
    email: B.email,
    address: { '@type': 'PostalAddress', streetAddress: B.street, addressLocality: B.city, addressRegion: B.region, postalCode: B.postal, addressCountry: B.country },
    areaServed: `${B.city}, ${B.region}`,
    openingHours: B.hoursSchema,
    sameAs: [B.facebook],
  };
}

// ---------- images: icons + share image ----------
async function icons(sharePhoto) {
  const svg = fs.readFileSync(path.join(ROOT, 'src', 'assets', 'krj-logo.svg'));
  fs.copyFileSync(path.join(ROOT, 'src', 'assets', 'krj-logo.svg'), path.join(OUT, 'krj-logo.svg'));
  const tile = async (size, pad) => {
    const inner = await sharp(svg).resize(Math.round(size * (1 - pad * 2))).png().toBuffer();
    return sharp({ create: { width: size, height: size, channels: 4, background: '#0b1220' } })
      .composite([{ input: inner, gravity: 'center' }]).png();
  };
  await (await tile(32, 0.02)).toFile(path.join(OUT, 'favicon-32.png'));
  await (await tile(180, 0.08)).toFile(path.join(OUT, 'apple-touch-icon.png'));
  await (await tile(512, 0.08)).toFile(path.join(OUT, 'icon-512.png'));
  const svgText = svg.toString().replace('<path', '<rect width="1024" height="1024" rx="160" fill="#0b1220"/><path');
  fs.writeFileSync(path.join(OUT, 'favicon.svg'), svgText);
  fs.writeFileSync(path.join(OUT, 'favicon.ico'), await (await tile(32, 0.02)).toBuffer()); // PNG in .ico is fine for browsers

  // Share image (what Facebook / texts show for a link): job photo + logo + name.
  const W = 1200, H = 630;
  const base = sharePhoto ? await sharp(sharePhoto.file).rotate().resize(W, H, { fit: 'cover' }).toBuffer()
    : await sharp({ create: { width: W, height: H, channels: 3, background: '#0b1220' } }).jpeg().toBuffer();
  const shade = Buffer.from(`<svg width="${W}" height="${H}"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0.35" stop-color="#0b1220" stop-opacity="0"/><stop offset="1" stop-color="#0b1220" stop-opacity="0.92"/></linearGradient></defs><rect width="${W}" height="${H}" fill="url(#g)"/>
<text x="200" y="${H - 92}" font-family="DejaVu Sans, Arial, sans-serif" font-weight="bold" font-size="50" fill="#ffffff">${esc(B.name)}</text>
<text x="200" y="${H - 44}" font-family="DejaVu Sans, Arial, sans-serif" font-size="30" fill="#fbbf24">Custom metal fabrication • ${esc(B.city)}, ${esc(B.region)}</text></svg>`);
  const logo = await sharp(svg).resize(150).png().toBuffer();
  await sharp(base).composite([{ input: shade }, { input: logo, left: 34, top: H - 172 }]).jpeg({ quality: 84, mozjpeg: true }).toFile(path.join(OUT, 'og-image.jpg'));
}

// ---------- main ----------
const BUILD_ID = Date.now().toString(36);

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  for (const f of fs.readdirSync(OUT)) if (f !== 'img') fs.rmSync(path.join(OUT, f), { recursive: true, force: true });

  const photos = {};
  const folders = [...site.categories.map((c) => c.id), 'home', 'shop'];
  for (const id of folders) {
    photos[id] = await listFolder(id);
    for (const p of photos[id]) await renderPhoto(p);
  }
  const unknown = fs.readdirSync(PHOTOS).filter((d) => fs.statSync(path.join(PHOTOS, d)).isDirectory() && !folders.includes(d));
  if (unknown.length) console.warn('photo folders not on the site (not in content/site.json):', unknown.join(', '));

  const all = site.categories.flatMap((c) => photos[c.id]).sort((a, b) => b.date - a.date);
  // Recent jobs: newest first, but at most 2 in a row from the same category.
  const latest = [];
  const pool = [...all];
  while (pool.length && latest.length < 12) {
    const i = pool.findIndex((p) => !(latest.length >= 2 && latest.at(-1).folder === p.folder && latest.at(-2).folder === p.folder));
    latest.push(pool.splice(i < 0 ? 0 : i, 1)[0]);
  }

  // Remove resized images whose source photo is gone.
  const keep = new Set(Object.values(photos).flat().flatMap((p) => Object.values(p.src)));
  (function prune(d) {
    if (!fs.existsSync(d)) return;
    for (const f of fs.readdirSync(d)) {
      const p = path.join(d, f);
      if (fs.statSync(p).isDirectory()) prune(p);
      else if (!keep.has(path.relative(OUT, p).split(path.sep).join('/'))) fs.unlinkSync(p);
    }
  })(path.join(OUT, 'img'));

  const write = (f, s) => fs.writeFileSync(path.join(OUT, f), s);
  write('index.html', homePage(photos, photos.home, latest));
  write('industrial.html', categoryPage('industrial', photos));
  write('decorative.html', categoryPage('decorative', photos));
  write('gallery.html', galleryPage(all));
  write('contact.html', contactPage());
  write('thanks.html', simplePage('thanks.html', 'Thanks | ' + B.name, 'Thanks, we got your request', `We'll get back to you soon, usually within one business day. If it's urgent, call <a href="tel:${B.phoneTel}">${esc(B.phone)}</a>.`, '<meta name="robots" content="noindex">'));
  write('404.html', simplePage('404.html', 'Page not found | ' + B.name, 'Page not found', 'That page has moved or no longer exists.', '<meta name="robots" content="noindex">'));
  // About page is hidden for now (Kody 2026-12-20); old links go to the home page.
  write('about.html', '<!DOCTYPE html><meta charset="utf-8"><meta name="robots" content="noindex"><link rel="canonical" href="' + site.url + '/"><meta http-equiv="refresh" content="0; url=index.html"><a href="index.html">KRJ Custom Fabricating</a>');

  for (const f of ['site.css', 'site.js']) fs.copyFileSync(path.join(ROOT, 'src', f), path.join(OUT, f));
  await icons(photos.home[0] || all[0]);

  const pages = ['', 'industrial.html', 'decorative.html', 'gallery.html', 'contact.html'];
  const today = new Date().toISOString().slice(0, 10);
  write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${pages.map((p) => `  <url><loc>${site.url}/${p}</loc><lastmod>${today}</lastmod></url>`).join('\n')}\n</urlset>\n`);
  write('robots.txt', site.live ? `User-agent: *\nAllow: /\n\nSitemap: ${site.url}/sitemap.xml\n` : 'User-agent: *\nDisallow: /\n');
  if (site.live) write('CNAME', new URL(site.url).hostname + '\n');
  write('.nojekyll', '');

  const total = Object.values(photos).flat().length;
  console.log(`built dist/: ${all.length} gallery photos, ${photos.home.length} home photos, ${total} photos resized`);
}

main().catch((e) => { console.error(e); process.exit(1); });
