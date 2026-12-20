// KRJ site script: menu, home slideshow, photo viewer, gallery filters, quote form.
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  // ----- phone menu -----
  var menuBtn = $('#menuBtn'), nav = $('#nav');
  if (menuBtn && nav) {
    menuBtn.addEventListener('click', function () {
      var open = nav.classList.toggle('open');
      menuBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
  }

  // ----- home slideshow -----
  var slides = $$('.slide');
  var still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (slides.length > 1 && !still) {
    var cur = 0;
    setInterval(function () {
      if (document.hidden) return;
      slides[cur].classList.remove('on');
      cur = (cur + 1) % slides.length;
      var im = slides[cur].querySelector('img');
      if (im) im.loading = 'eager';
      slides[cur].classList.add('on');
    }, 6000);
  }

  // ----- photo viewer -----
  var lb, lbImg, lbCap, list = [], idx = 0;
  function buildViewer() {
    lb = document.createElement('div');
    lb.className = 'lb';
    lb.hidden = true;
    lb.setAttribute('role', 'dialog');
    lb.setAttribute('aria-label', 'Photo viewer');
    lb.innerHTML = '<img alt=""><div class="lb-cap"></div><button class="lb-prev" aria-label="Previous photo">‹</button><button class="lb-next" aria-label="Next photo">›</button><button class="lb-x" aria-label="Close">×</button>';
    document.body.appendChild(lb);
    lbImg = $('img', lb); lbCap = $('.lb-cap', lb);
    $('.lb-x', lb).addEventListener('click', close);
    $('.lb-prev', lb).addEventListener('click', function (e) { e.stopPropagation(); show(idx - 1); });
    $('.lb-next', lb).addEventListener('click', function (e) { e.stopPropagation(); show(idx + 1); });
    lb.addEventListener('click', function (e) { if (e.target === lb) close(); });
    var x0 = null;
    lb.addEventListener('touchstart', function (e) { x0 = e.touches[0].clientX; }, { passive: true });
    lb.addEventListener('touchend', function (e) {
      if (x0 === null) return;
      var dx = e.changedTouches[0].clientX - x0;
      if (Math.abs(dx) > 40) show(idx + (dx < 0 ? 1 : -1));
      x0 = null;
    });
    document.addEventListener('keydown', function (e) {
      if (lb.hidden) return;
      if (e.key === 'Escape') close();
      if (e.key === 'ArrowLeft') show(idx - 1);
      if (e.key === 'ArrowRight') show(idx + 1);
    });
  }
  function show(i) {
    idx = (i + list.length) % list.length;
    var a = list[idx];
    lbImg.src = a.getAttribute('href');
    lbCap.textContent = (a.getAttribute('data-caption') || '') + '  ·  ' + (idx + 1) + ' of ' + list.length;
  }
  function close() { lb.hidden = true; document.body.style.overflow = ''; }
  $$('[data-lightbox]').forEach(function (box) {
    box.addEventListener('click', function (e) {
      var a = e.target.closest('a.tile');
      if (!a) return;
      e.preventDefault();
      if (!lb) buildViewer();
      list = $$('a.tile', box).filter(function (t) { return !t.hidden; });
      lb.hidden = false;
      document.body.style.overflow = 'hidden';
      show(list.indexOf(a));
    });
  });

  // ----- gallery filters (gallery.html#toolboxes) -----
  // Two rows: "What" (product, data-filter) and "Who it's for" (data-for). Both apply together.
  var filters = $('#filters'), forFilters = $('#forFilters');
  if (filters) {
    var cat = 'all', who = 'all';
    var draw = function () {
      $$('.chip', filters).forEach(function (c) { c.classList.toggle('on', c.getAttribute('data-filter') === cat); });
      if (forFilters) $$('.chip', forFilters).forEach(function (c) { c.classList.toggle('on', c.getAttribute('data-for') === who); });
      $$('#grid .tile').forEach(function (t) {
        var okCat = cat === 'all' || t.getAttribute('data-cat') === cat;
        var okWho = who === 'all' || (' ' + t.getAttribute('data-for') + ' ').indexOf(' ' + who + ' ') >= 0;
        t.hidden = !(okCat && okWho);
      });
    };
    var fromHash = function () {
      var h = location.hash.slice(1);
      var known = $$('.chip', filters).some(function (c) { return c.getAttribute('data-filter') === h; });
      cat = known ? h : 'all';
      draw();
    };
    filters.addEventListener('click', function (e) {
      var c = e.target.closest('.chip');
      if (!c) return;
      cat = c.getAttribute('data-filter');
      history.replaceState(null, '', cat === 'all' ? location.pathname : '#' + cat);
      draw();
    });
    if (forFilters) forFilters.addEventListener('click', function (e) {
      var c = e.target.closest('.chip');
      if (!c) return;
      who = c.getAttribute('data-for');
      draw();
    });
    window.addEventListener('hashchange', fromHash);
    fromHash();
  }

  // ----- quote form -----
  var form = $('#quoteForm');
  if (!form) return;
  var MAX_TOTAL = 9.5 * 1024 * 1024; // the form service takes 10 MB per request
  var fileInput = $('#fileInput'), fileList = $('#fileList'), msg = $('#formMsg'), sendBtn = $('#sendBtn');
  var chosen = [];

  var params = new URLSearchParams(location.search);
  if (params.get('project')) { var sel = $('#project'); if (sel) sel.value = params.get('project'); }
  var needBy = $('#needBy'), dateWrap = $('#dateWrap');
  needBy.addEventListener('change', function () { dateWrap.hidden = needBy.value !== 'date'; });

  function kb(n) { return n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB'; }
  function total() { return chosen.reduce(function (s, f) { return s + f.size; }, 0); }
  function drawList() {
    fileList.innerHTML = '';
    chosen.forEach(function (f, i) {
      var li = document.createElement('li');
      var name = document.createElement('span');
      name.textContent = f.name + ' (' + kb(f.size) + ')';
      var rm = document.createElement('button');
      rm.type = 'button'; rm.textContent = 'Remove';
      rm.addEventListener('click', function () { chosen.splice(i, 1); drawList(); });
      li.appendChild(name); li.appendChild(rm);
      fileList.appendChild(li);
    });
    if (chosen.length) {
      var t = document.createElement('li');
      t.innerHTML = '<span></span>';
      t.firstChild.textContent = 'Total ' + kb(total()) + ' of 10 MB';
      fileList.appendChild(t);
    }
  }

  // Shrink big photos in the browser so several phone photos fit in one request.
  function shrink(file) {
    return new Promise(function (resolve) {
      if (!/^image\/(jpeg|png|webp|heic|heif)$/i.test(file.type) || file.size < 700 * 1024) return resolve(file);
      var url = URL.createObjectURL(file);
      var im = new Image();
      im.onload = function () {
        var max = 2000, w = im.naturalWidth, h = im.naturalHeight, s = Math.min(1, max / Math.max(w, h));
        var c = document.createElement('canvas');
        c.width = Math.round(w * s); c.height = Math.round(h * s);
        c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        c.toBlob(function (blob) {
          if (!blob || blob.size >= file.size) return resolve(file);
          resolve(new File([blob], file.name.replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg', lastModified: Date.now() }));
        }, 'image/jpeg', 0.82);
      };
      im.onerror = function () { URL.revokeObjectURL(url); resolve(file); };
      im.src = url;
    });
  }

  fileInput.addEventListener('change', function () {
    var picked = Array.prototype.slice.call(fileInput.files);
    if (!picked.length) return;
    msg.className = 'form-msg'; msg.textContent = 'Preparing files…';
    Promise.all(picked.map(shrink)).then(function (files) {
      chosen = chosen.concat(files);
      msg.textContent = total() > MAX_TOTAL ? 'Those files add up to more than 10 MB. Remove some, or email the rest to ' + form.action.split('/').pop() + '.' : '';
      drawList();
    });
  });

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var bad = null;
    $$('[required]', form).forEach(function (el) {
      var ok = el.value.trim() !== '' && (el.type !== 'email' || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(el.value.trim()));
      el.classList.toggle('bad', !ok);
      if (!ok && !bad) bad = el;
    });
    if (bad) { msg.className = 'form-msg'; msg.textContent = 'Please fill in your name, a valid email and a short description.'; bad.focus(); return; }
    if (total() > MAX_TOTAL) { msg.className = 'form-msg'; msg.textContent = 'Attachments are over 10 MB. Please remove some.'; return; }
    // One file per field (attachment1, attachment2, ...), which the form service handles reliably.
    try {
      $$('.extra-file', form).forEach(function (el) { el.parentNode.removeChild(el); });
      chosen.forEach(function (f, i) {
        var dt = new DataTransfer();
        dt.items.add(f);
        var inp = document.createElement('input');
        inp.type = 'file'; inp.name = 'attachment' + (i + 1); inp.className = 'extra-file'; inp.hidden = true;
        inp.files = dt.files;
        form.appendChild(inp);
      });
      fileInput.removeAttribute('name');
    } catch (err) { fileInput.setAttribute('name', 'attachment'); /* old browser: send what is in the picker */ }
    form.querySelector('[name="_next"]').value = new URL('thanks.html', location.href).href;
    sendBtn.disabled = true; sendBtn.textContent = 'Sending…';
    form.submit();
  });
  window.addEventListener('pageshow', function () { sendBtn.disabled = false; sendBtn.textContent = 'Send request'; });
})();
