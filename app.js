/*
  app.js
  Bahagian UI: router, render setiap skrin, dan handle butang/form.
  Business rules TAK ditulis sini, semua panggil SBRules / SBStore.
*/
(function () {
  'use strict';

  const R = window.SBRules;
  const S = window.SBStore;
  const main = document.getElementById('app-main');
  const tabbar = document.getElementById('tabbar');

  // state kecil untuk UI je (bukan data)
  const ui = {
    filter: 'all',        // filter browse: all / meal / mystery
    ordersTab: 'active',  // tab orders: active / past
    qty: {},              // kuantiti yang student pilih untuk setiap item
    lastPath: null        // untuk tahu bila nak tunjuk skeleton
  };

  // ---------- helper format ----------

  // function untuk escape teks user supaya tak boleh inject HTML
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  // function untuk format duit, contoh "RM 5.60"
  function rm(n) { return 'RM ' + Number(n).toFixed(2); }

  // function untuk format masa, contoh "7:30 PM"
  function time(d) {
    d = new Date(d);
    let h = d.getHours();
    const m = String(d.getMinutes()).padStart(2, '0');
    const ap = h >= 12 ? 'PM' : 'AM';
    h = h % 12 || 12;
    return h + ':' + m + ' ' + ap;
  }

  // function untuk label hari: Today / Tomorrow / "Tue 15 Dec"
  function dayLabel(d) {
    d = new Date(d);
    const now = S.now();
    if (R.sameDay(d, now)) return 'Today';
    const tmr = new Date(now); tmr.setDate(tmr.getDate() + 1);
    if (R.sameDay(d, tmr)) return 'Tomorrow';
    return d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
  }

  // function untuk "in 45 min" / "in 1 h 20 min"
  function until(d) {
    const mins = Math.round((new Date(d) - S.now()) / 60000);
    if (mins <= 0) return 'now';
    if (mins < 60) return 'in ' + mins + ' min';
    const h = Math.floor(mins / 60), m = mins % 60;
    return 'in ' + h + ' h' + (m ? ' ' + m + ' min' : '');
  }

  // ---------- icon (inline SVG, takde emoji) ----------
  const ICON = {
    browse: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 11h16M5 11a7 7 0 0 0 14 0M12 4v2M8 5l1 2M16 5l-1 2"/></svg>',
    preorder: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="5" width="16" height="15" rx="2"/><path d="M8 3v4M16 3v4M4 10h16M9 14l2 2 4-4"/></svg>',
    orders: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h9l3 3v15H6z"/><path d="M9 10h6M9 14h6M9 18h3"/></svg>',
    today: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg>',
    add: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/></svg>',
    back: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>',
    minus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12h12"/></svg>',
    plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 6v12M6 12h12"/></svg>',
    close: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12l5 5 9-10"/></svg>',
    drop: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>'
  };

  // ---------- toast ----------
  let toastTimer = null;
  // function untuk tunjuk mesej pendek kat bawah
  function toast(msg) {
    const el = document.getElementById('toast');
    el.textContent = msg;
    el.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('is-on'), 2800);
  }

  // ---------- router ----------

  // function untuk baca hash jadi { path, parts }
  function parseRoute() {
    const hash = location.hash.replace(/^#/, '') || '/browse';
    const parts = hash.split('/').filter(Boolean);
    return { path: hash, parts: parts, role: parts[0] === 'cafe' ? 'cafe' : 'student' };
  }

  // senarai tab ikut role (Jakob's law: 3 tab macam app biasa)
  function tabsFor(role) {
    if (role === 'cafe') {
      return [
        { href: '#/cafe', key: 'cafe', label: 'Today', icon: ICON.today },
        { href: '#/cafe/add', key: 'cafe/add', label: 'Add food', icon: ICON.add },
        { href: '#/cafe/preorder', key: 'cafe/preorder', label: 'Pre-orders', icon: ICON.preorder }
      ];
    }
    return [
      { href: '#/browse', key: 'browse', label: 'Browse', icon: ICON.browse },
      { href: '#/preorder', key: 'preorder', label: 'Pre-order', icon: ICON.preorder },
      { href: '#/orders', key: 'orders', label: 'My orders', icon: ICON.orders }
    ];
  }

  // function untuk tentukan tab mana yang active
  function activeTab(route) {
    const p = route.parts;
    if (p[0] === 'cafe') return p[1] ? 'cafe/' + p[1] : 'cafe';
    if (p[0] === 'item') return 'browse';
    if (p[0] === 'order') return 'orders';
    return p[0];
  }

  // function untuk render tab bar
  function renderTabs(route) {
    const active = activeTab(route);
    const myActive = myOrders().filter(o => R.orderStatus(o, S.now()) === 'reserved').length;
    tabbar.innerHTML = tabsFor(route.role).map(t => {
      const badge = t.key === 'orders' && myActive ? '<span class="tabbar__badge" aria-label="' + myActive + ' active">' + myActive + '</span>' : '';
      return '<a class="tabbar__link" href="' + t.href + '"' + (t.key === active ? ' aria-current="page"' : '') + '>' +
        '<span class="tabbar__icon">' + t.icon + badge + '</span>' + t.label + '</a>';
    }).join('');

    document.querySelectorAll('.role-switch__btn').forEach(b => {
      b.setAttribute('aria-pressed', String(b.dataset.role === route.role));
    });
  }

  // function untuk update jam demo kat header
  function renderClock() {
    const t = S.now();
    document.getElementById('demo-time').textContent = time(t);
    document.getElementById('demo-time').setAttribute('datetime', t.toISOString());
    document.getElementById('demo-now').textContent = dayLabel(t) + ', ' + time(t);
  }

  // ---------- skeleton ----------

  // function untuk buat skeleton (tunjuk masa "loading"), bentuk sama macam list sebenar
  function skeleton(n) {
    let out = '<div class="page-head" aria-hidden="true"><div class="sk sk--h1"></div><div class="sk sk--line"></div></div><div class="sk-list skeleton" aria-hidden="true">';
    for (let i = 0; i < n; i++) {
      out += '<div class="sk-row"><div class="sk sk--title"></div><div class="sk sk--short"></div><div class="sk sk--line"></div></div>';
    }
    return out + '</div><p class="sr-only" role="status">Loading</p>';
  }

  // function untuk buat selector daripada element yang tengah focus
  function focusKey(el) {
    if (!el || !main.contains(el)) return null;
    if (el.id) return '#' + CSS.escape(el.id);
    for (const a of ['data-filter', 'data-otab', 'data-step', 'data-cancel']) {
      if (el.hasAttribute(a)) return '[' + a + '="' + CSS.escape(el.getAttribute(a)) + '"]';
    }
    return null;
  }

  // function untuk update stepper & butang tanpa render semula satu skrin
  // (lagi smooth, dan focus kekal kat butang +/-)
  function wireStepper(key, max, unitPrice, btnId, label) {
    const out = main.querySelector('.stepper output');
    const minus = main.querySelector('[data-step="-1"]');
    const plus = main.querySelector('[data-step="1"]');
    const btn = document.getElementById(btnId);
    if (!out || !btn) return;
    const update = () => {
      const q = ui.qty[key];
      out.textContent = q;
      minus.disabled = q <= 1;
      plus.disabled = q >= max;
      btn.textContent = label + ' · ' + rm(R.roundPrice(unitPrice * q));
    };
    [minus, plus].forEach(b => b.addEventListener('click', () => {
      ui.qty[key] = Math.max(1, Math.min(max, ui.qty[key] + Number(b.dataset.step)));
      update();
      // kalau butang jadi disabled, pindah focus ke butang sebelah supaya tak hilang
      if (b.disabled) (b === plus ? minus : plus).focus();
    }));
  }

  // function utama: render skrin ikut route
  // skeleton cuma keluar bila tukar skrin (bukan bila refresh harga)
  function render(opts) {
    opts = opts || {};
    const route = parseRoute();
    renderTabs(route);
    renderClock();

    const firstLoad = ui.lastPath === null;
    const changed = route.path !== ui.lastPath;
    ui.lastPath = route.path;

    // ingat element mana tengah focus, supaya lepas render focus tak hilang (penting untuk keyboard)
    const keep = focusKey(document.activeElement);

    const draw = () => {
      const view = pickView(route);
      main.classList.toggle('has-cta', !!view.cta);
      // fade-in cuma bila tukar skrin, bukan bila refresh (elak berkelip)
      main.innerHTML = '<div' + (changed ? ' class="fade-in"' : '') + '>' + view.html + '</div>';
      if (view.after) view.after();
      if (!changed && keep) {
        const el = main.querySelector(keep);
        if (el) el.focus({ preventScroll: true });
      }
      if (changed && !firstLoad) {
        // bawa focus ke tajuk, supaya screen reader & keyboard tahu skrin dah tukar
        // (bukan masa first load, supaya Tab pertama masih kena skip link)
        const h1 = main.querySelector('h1');
        if (h1) { h1.setAttribute('tabindex', '-1'); h1.focus({ preventScroll: true }); }
        window.scrollTo(0, 0);
      }
    };

    if (changed && !opts.noSkeleton) {
      main.innerHTML = skeleton(3);
      // delay pendek ni simulate data load dari server (prototype je)
      setTimeout(draw, 300);
    } else {
      draw();
    }
  }

  // function untuk pilih view ikut route
  function pickView(route) {
    const p = route.parts;
    switch (p[0]) {
      case 'item': return viewItem(p[1]);
      case 'preorder': return p[1] ? viewPreorderItem(p[1]) : viewPreorderList();
      case 'orders': return viewOrders();
      case 'order': return viewOrderDone(p[1]);
      case 'cafe':
        if (p[1] === 'add') return viewCafeAdd();
        if (p[1] === 'preorder') return viewCafePreorder();
        return viewCafeToday();
      default: return viewBrowse();
    }
  }

  function myOrders() {
    return S.get().orders.filter(o => o.student === 'You');
  }

  // ======================================================================
  // STUDENT VIEWS
  // ======================================================================

  // function untuk chip status listing
  function listingChip(l, now) {
    const s = R.listingStatus(l, now);
    if (s === 'ending') return '<span class="chip chip--warning">Ends ' + until(l.collectBy) + '</span>';
    if (s === 'soldout') return '<span class="chip chip--neutral">Sold out</span>';
    if (s === 'expired') return '<span class="chip chip--danger">Expired</span>';
    return '<span class="chip chip--success">Available</span>';
  }

  // function untuk satu row makanan (dalam satu panel list, bukan kad berasingan)
  // susunan: [nama + cafe] [masa + status] [harga], ikut law of proximity
  function foodRow(l, now) {
    const c = S.cafe(l.cafeId);
    const p = R.currentPrice(l, now);
    const isBox = l.type === 'mystery';
    const was = !isBox && p.pct > 0 ? '<div class="price__was">' + rm(l.originalPrice) + '</div>' : '';
    const label = isBox ? '<span class="chip chip--brand">Mystery box</span>' : (p.pct > 0 ? '<span class="chip chip--accent">' + p.pct + '% off</span>' : '');
    const next = !isBox && p.nextDrop ? '<p class="next-drop">' + ICON.drop + 'Drops to ' + p.nextDrop.pct + '% off at ' + time(p.nextDrop.at) + '</p>' : '';

    return '<a class="row" href="#/item/' + esc(l.id) + '">' +
      '<div class="row__top"><div class="row__info"><h2 class="row__name">' + esc(l.name) + '</h2>' +
      '<p class="row__cafe">' + esc(c.name) + ' · ' + esc(c.location) + '</p></div>' +
      '<div class="price"><div class="price__now">' + rm(p.price) + '</div>' + was + '</div></div>' +
      '<div class="row__body"><div class="row__meta"><span>Cooked <strong>' + time(l.cookedAt) + '</strong></span>' +
      '<span>Collect by <strong>' + time(l.collectBy) + '</strong></span>' +
      '<span><strong>' + l.qtyLeft + '</strong> left</span></div>' +
      '<div class="row__tags">' + label + listingChip(l, now) + '</div>' + next + '</div>' +
      '</a>';
  }

  // SKRIN: Browse makanan lebihan hari ni
  function viewBrowse() {
    const now = S.now();
    let items = S.get().listings.filter(l => R.isReservable(l, now));
    if (ui.filter === 'meal') items = items.filter(l => l.type === 'meal');
    if (ui.filter === 'mystery') items = items.filter(l => l.type === 'mystery');
    // yang paling cepat tamat dulu, supaya tak terlepas
    items.sort((a, b) => new Date(a.collectBy) - new Date(b.collectBy));

    const filters = [['all', 'All'], ['meal', 'Meals'], ['mystery', 'Mystery box']];
    const seg = '<div class="segmented" role="group" aria-label="Filter food">' + filters.map(f =>
      '<button type="button" class="segmented__btn" data-filter="' + f[0] + '" aria-pressed="' + (ui.filter === f[0]) + '">' + f[1] + '</button>').join('') + '</div>';

    const list = items.length
      ? '<div class="list">' + items.map(l => foodRow(l, now)).join('') + '</div>'
      : '<div class="empty"><h3>Nothing available right now</h3><p>Cafes list surplus food near closing time. Check again later, or pre-order for tomorrow.</p><a class="btn btn--secondary" href="#/preorder">Pre-order for tomorrow</a></div>';

    return {
      html: '<div class="page-head"><p class="eyebrow">' + dayLabel(now) + ' · ' + items.length + ' available</p><h1>Surplus food near you</h1><p>Prices drop as collection time gets closer.</p></div>' + seg + list,
      after: () => main.querySelectorAll('[data-filter]').forEach(b => b.addEventListener('click', () => {
        ui.filter = b.dataset.filter; render();
      }))
    };
  }

  // function untuk stepper kuantiti
  function stepper(id, qty, max) {
    return '<div class="stepper">' +
      '<button type="button" data-step="-1" aria-label="Decrease quantity"' + (qty <= 1 ? ' disabled' : '') + '>' + ICON.minus + '</button>' +
      '<output id="' + id + '" aria-live="polite" aria-label="Quantity">' + qty + '</output>' +
      '<button type="button" data-step="1" aria-label="Increase quantity"' + (qty >= max ? ' disabled' : '') + '>' + ICON.plus + '</button></div>';
  }

  // SKRIN: detail makanan + tempah
  function viewItem(id) {
    const l = S.listing(id);
    const now = S.now();
    const back = '<a class="back" href="#/browse">' + ICON.back + 'Back</a>';
    if (!l) return { html: back + '<div class="empty"><h3>Item not found</h3><p>It may have been removed.</p></div>' };

    const c = S.cafe(l.cafeId);
    const p = R.currentPrice(l, now);
    const isBox = l.type === 'mystery';
    const ok = R.isReservable(l, now);
    const max = Math.min(l.qtyLeft, R.MAX_QTY_PER_ORDER);
    const qty = Math.max(1, Math.min(ui.qty[id] || 1, max || 1));
    ui.qty[id] = qty;

    // jadual harga turun (feature #1 dalam matrix)
    let schedule = '';
    if (!isBox && l.drops.length) {
      const collect = new Date(l.collectBy).getTime();
      const steps = [{ at: null, pct: 0 }].concat(l.drops.slice().sort((a, b) => b.minsBefore - a.minsBefore)
        .map(d => ({ at: new Date(collect - d.minsBefore * 60000), pct: d.pct })));
      schedule = '<section class="panel" aria-labelledby="sched-h"><h2 id="sched-h">Price schedule</h2><ul class="schedule">' +
        steps.map((s, i) => {
          const start = s.at ? s.at.getTime() : 0;
          const nextStart = steps[i + 1] ? steps[i + 1].at.getTime() : Infinity;
          const t = now.getTime();
          const cls = t >= start && t < nextStart ? 'is-current' : (t >= nextStart ? 'is-past' : '');
          const when = s.at ? 'From ' + time(s.at) : 'Listed price';
          const tag = cls === 'is-current' ? ' <span class="sr-only">(current)</span>' : '';
          return '<li class="' + cls + '"><span class="schedule__when">' + when + tag + '</span><span class="schedule__price">' +
            rm(R.roundPrice(l.originalPrice * (1 - s.pct / 100))) + (s.pct ? ' · ' + s.pct + '% off' : '') + '</span></li>';
        }).join('') + '</ul></section>';
    }

    const info = '<section class="section" style="margin-top:8px" aria-labelledby="info-h"><h2 id="info-h" class="sr-only">Food details</h2><dl class="dl">' +
      '<dt>Cafe</dt><dd>' + esc(c.name) + '</dd>' +
      '<dt>Location</dt><dd>' + esc(c.location) + '</dd>' +
      '<dt>Cooked at</dt><dd>' + time(l.cookedAt) + '</dd>' +
      '<dt>Collect by</dt><dd>' + time(l.collectBy) + '</dd>' +
      '<dt>Portions left</dt><dd>' + l.qtyLeft + '</dd></dl></section>';

    const head = '<div class="detail-hero"><div class="page-head" style="margin-bottom:0"><p class="eyebrow">' + (isBox ? 'Mystery box' : 'Surplus meal') + '</p><h1>' + esc(l.name) + '</h1>' +
      (isBox ? '<p>' + esc(l.note || 'A surprise mix of today\'s surplus dishes.') + '</p>' : '<p>' + esc(c.name) + '</p>') + '</div>' +
      '<div class="detail-price"><span class="price__now">' + rm(p.price) + '</span>' +
      (!isBox && p.pct ? '<span class="price__was">' + rm(l.originalPrice) + '</span>' : '') + '</div>' +
      (!isBox && p.nextDrop ? '<p class="next-drop">' + ICON.drop + 'Drops to ' + p.nextDrop.pct + '% off at ' + time(p.nextDrop.at) + '</p>' : '') +
      '<div class="detail-tags">' + (!isBox && p.pct ? '<span class="chip chip--accent">' + p.pct + '% off now</span>' : '') +
      (isBox ? '<span class="chip chip--brand">Fixed price</span>' : '') + listingChip(l, now) + '</div></div>';

    const cta = ok
      ? '<div class="cta-bar"><div class="cta-bar__inner">' +
        '<div class="qty-row"><span class="field__label">Quantity <span class="muted">(max ' + max + ')</span></span>' + stepper('qty-out', qty, max) + '</div>' +
        '<button type="button" class="btn btn--primary btn--lg btn--block" id="reserve-btn">Reserve · ' + rm(R.roundPrice(p.price * qty)) + '</button>' +
        '<p class="cta-bar__note">Pay at the cafe counter when you collect. Price is locked when you reserve.</p></div></div>'
      : '<div class="notice notice--warning" style="margin-top:16px">This item can no longer be reserved.</div>';

    return {
      cta: ok,
      html: back + '<div class="detail-layout"><div>' + head + info + '</div><div>' + schedule + cta + '</div></div>',
      after: () => {
        wireStepper(id, max, p.price, 'reserve-btn', 'Reserve');
        const btn = document.getElementById('reserve-btn');
        if (btn) btn.addEventListener('click', () => {
          const res = S.reserveListing(id, ui.qty[id]);
          if (!res.ok) { toast(res.error); render(); return; }
          ui.qty[id] = 1;
          location.hash = '#/order/' + res.order.id;
        });
      }
    };
  }

  // SKRIN: senarai pre-order untuk esok
  function viewPreorderList() {
    const now = S.now();
    const items = S.get().preorders.filter(p => new Date(p.pickupTo) > now)
      .sort((a, b) => new Date(a.pickupFrom) - new Date(b.pickupFrom));

    const rows = items.map(p => {
      const c = S.cafe(p.cafeId);
      const st = R.preorderStatus(p, now);
      const left = p.maxQty - p.reservedQty;
      const chip = st === 'open' ? '<span class="chip chip--success">Order by ' + time(p.cutoff) + '</span>'
        : st === 'full' ? '<span class="chip chip--neutral">Fully booked</span>' : '<span class="chip chip--danger">Orders closed</span>';
      const inner = '<div class="row__top"><div class="row__info"><h2 class="row__name">' + esc(p.name) + '</h2>' +
        '<p class="row__cafe">' + esc(c.name) + '</p></div><div class="price"><div class="price__now">' + rm(p.price) + '</div></div></div>' +
        '<div class="row__body"><div class="row__meta"><span>Pickup <strong>' + dayLabel(p.pickupFrom) + ', ' + time(p.pickupFrom) + ' to ' + time(p.pickupTo) + '</strong></span>' +
        '<span><strong>' + left + '</strong> left</span></div><div class="row__tags">' + chip + '</div></div>';
      return st === 'open'
        ? '<a class="row" href="#/preorder/' + esc(p.id) + '">' + inner + '</a>'
        : '<div class="row is-disabled" aria-disabled="true">' + inner + '</div>';
    }).join('');

    return {
      html: '<div class="page-head"><p class="eyebrow">Cook to order</p><h1>Pre-order for tomorrow</h1><p>Order early so cafes cook only what is needed.</p></div>' +
        (items.length ? '<div class="list">' + rows + '</div>' : '<div class="empty"><h3>No pre-order menu yet</h3><p>Cafes post tomorrow\'s menu in the evening.</p></div>')
    };
  }

  // SKRIN: detail pre-order + tempah
  function viewPreorderItem(id) {
    const p = S.preorder(id);
    const now = S.now();
    const back = '<a class="back" href="#/preorder">' + ICON.back + 'Back</a>';
    if (!p) return { html: back + '<div class="empty"><h3>Menu item not found</h3></div>' };
    const c = S.cafe(p.cafeId);
    const open = R.preorderStatus(p, now) === 'open';
    const left = p.maxQty - p.reservedQty;
    const max = Math.min(left, R.MAX_QTY_PER_ORDER);
    const key = 'p-' + id;
    const qty = Math.max(1, Math.min(ui.qty[key] || 1, max || 1));
    ui.qty[key] = qty;

    const html = back + '<div class="detail-layout"><div><div class="detail-hero"><div class="page-head" style="margin-bottom:0"><p class="eyebrow">Pre-order</p><h1>' + esc(p.name) + '</h1><p>' + esc(c.name) + '</p></div>' +
      '<div class="detail-price"><span class="price__now">' + rm(p.price) + '</span></div></div>' +
      '<section class="section" style="margin-top:8px"><h2 class="sr-only">Pre-order details</h2><dl class="dl">' +
      '<dt>Pickup</dt><dd>' + dayLabel(p.pickupFrom) + '</dd>' +
      '<dt>Pickup time</dt><dd>' + time(p.pickupFrom) + ' to ' + time(p.pickupTo) + '</dd>' +
      '<dt>Order closes</dt><dd>' + dayLabel(p.cutoff) + ', ' + time(p.cutoff) + '</dd>' +
      '<dt>Portions left</dt><dd>' + left + '</dd></dl></section></div><div>' +
      (open
        ? '<div class="cta-bar"><div class="cta-bar__inner"><div class="qty-row"><span class="field__label">Quantity <span class="muted">(max ' + max + ')</span></span>' + stepper('pqty-out', qty, max) + '</div>' +
          '<button type="button" class="btn btn--primary btn--lg btn--block" id="preorder-btn">Pre-order · ' + rm(R.roundPrice(p.price * qty)) + '</button>' +
          '<p class="cta-bar__note">Pay at the counter when you collect tomorrow.</p></div></div>'
        : '<div class="notice notice--warning" style="margin-top:16px">Pre-orders for this item are closed.</div>') +
      '</div></div>';

    return {
      cta: open, html: html,
      after: () => {
        wireStepper(key, max, p.price, 'preorder-btn', 'Pre-order');
        const btn = document.getElementById('preorder-btn');
        if (btn) btn.addEventListener('click', () => {
          const res = S.reservePreorder(id, ui.qty[key]);
          if (!res.ok) { toast(res.error); render(); return; }
          ui.qty[key] = 1;
          location.hash = '#/order/' + res.order.id;
        });
      }
    };
  }

  // function untuk chip status order
  function orderChip(o, now) {
    const s = R.orderStatus(o, now);
    if (s === 'reserved') return '<span class="chip chip--info">' + (o.kind === 'preorder' ? 'Pre-ordered' : 'Ready to collect') + '</span>';
    if (s === 'collected') return '<span class="chip chip--success">Collected</span>';
    if (s === 'cancelled') return '<span class="chip chip--neutral">Cancelled</span>';
    return '<span class="chip chip--danger">Expired</span>';
  }

  // SKRIN: order berjaya (tunjuk kod pickup)
  function viewOrderDone(id) {
    const o = S.order(id);
    if (!o) return { html: '<a class="back" href="#/orders">' + ICON.back + 'My orders</a><div class="empty"><h3>Order not found</h3></div>' };
    const c = S.cafe(o.cafeId);
    const isPre = o.kind === 'preorder';
    const when = isPre ? dayLabel(o.pickupFrom) + ', ' + time(o.pickupFrom) + ' to ' + time(o.collectBy) : 'by ' + time(o.collectBy) + ' today';
    return {
      html: '<div class="narrow"><div class="success-head"><span class="success-head__icon">' + ICON.check + '</span>' +
        '<h1>' + (isPre ? 'Pre-order confirmed' : 'Reserved') + '</h1><p class="muted">' + o.qty + ' × ' + esc(o.itemName) + '</p></div>' +
        '<p class="field__label" style="text-align:center;margin-bottom:8px">Your pickup code</p><div class="code" aria-label="Pickup code ' + o.code.split('').join(' ') + '">' + o.code + '</div>' +
        '<section class="section panel"><h2 style="margin-bottom:12px">How to collect</h2><ol class="steps">' +
        '<li>Go to <strong>' + esc(c.name) + '</strong>, ' + esc(c.location) + ', ' + when + '.</li>' +
        '<li>Show this code at the counter.</li>' +
        '<li>Pay <strong>' + rm(o.total) + '</strong> at the counter.</li></ol></section>' +
        '<div class="section btn-row"><a class="btn btn--secondary" href="#/orders">My orders</a><a class="btn btn--primary" href="#/browse">Browse more</a></div></div>'
    };
  }

  // SKRIN: order saya
  function viewOrders() {
    const now = S.now();
    const all = myOrders().slice().sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    const active = all.filter(o => R.orderStatus(o, now) === 'reserved');
    const past = all.filter(o => R.orderStatus(o, now) !== 'reserved');
    const list = ui.ordersTab === 'active' ? active : past;

    const seg = '<div class="segmented" role="group" aria-label="Order filter">' +
      '<button type="button" class="segmented__btn" data-otab="active" aria-pressed="' + (ui.ordersTab === 'active') + '">Active (' + active.length + ')</button>' +
      '<button type="button" class="segmented__btn" data-otab="past" aria-pressed="' + (ui.ordersTab === 'past') + '">Past (' + past.length + ')</button></div>';

    const rows = list.map(o => {
      const c = S.cafe(o.cafeId);
      const isPre = o.kind === 'preorder';
      const when = isPre ? dayLabel(o.pickupFrom) + ', ' + time(o.pickupFrom) + ' to ' + time(o.collectBy) : 'Collect by ' + time(o.collectBy);
      const active = R.orderStatus(o, now) === 'reserved';
      const cancel = R.canCancel(o, now) ? '<button type="button" class="btn btn--secondary btn--sm" data-cancel="' + esc(o.id) + '">Cancel order</button>' : '';
      const code = active ? '<a class="code code--sm" href="#/order/' + esc(o.id) + '" aria-label="Show pickup code ' + o.code + '">' + o.code + '</a>' : '';
      return '<div class="row"><div class="row__top"><div class="row__info"><h2 class="row__name">' + o.qty + ' × ' + esc(o.itemName) + '</h2>' +
        '<p class="row__cafe">' + esc(c.name) + '</p></div><div class="price"><div class="price__now">' + rm(o.total) + '</div><div class="price__note">pay at counter</div></div></div>' +
        '<div class="row__body"><div class="row__meta"><span>' + when + '</span></div>' +
        '<div class="row__tags">' + orderChip(o, now) + '</div>' +
        (code || cancel ? '<div class="row__actions">' + code + cancel + '</div>' : '') + '</div></div>';
    }).join('');

    const empty = ui.ordersTab === 'active'
      ? '<div class="empty"><h3>No active orders</h3><p>Reserve surplus food or pre-order for tomorrow.</p><a class="btn btn--primary" href="#/browse">Browse food</a></div>'
      : '<div class="empty"><h3>No past orders yet</h3><p>Collected, cancelled and expired orders show here.</p></div>';

    return {
      html: '<div class="page-head"><h1>My orders</h1><p>Show the pickup code at the counter and pay there.</p></div>' + seg + (list.length ? '<div class="list">' + rows + '</div>' : empty),
      after: () => {
        main.querySelectorAll('[data-otab]').forEach(b => b.addEventListener('click', () => { ui.ordersTab = b.dataset.otab; render(); }));
        main.querySelectorAll('[data-cancel]').forEach(b => b.addEventListener('click', () => {
          const res = S.cancelOrder(b.dataset.cancel);
          toast(res.ok ? 'Order cancelled. The portion is back on sale.' : res.error);
          render();
        }));
      }
    };
  }

  // ======================================================================
  // CAFE VIEWS
  // ======================================================================

  // SKRIN: dashboard cafe hari ni
  function viewCafeToday() {
    const now = S.now();
    const st = S.get();
    const me = S.cafe(S.MY_CAFE_ID);
    const mine = st.listings.filter(l => l.cafeId === S.MY_CAFE_ID && R.sameDay(l.cookedAt, now));
    const myOrd = st.orders.filter(o => o.cafeId === S.MY_CAFE_ID && o.kind !== 'preorder');
    const toCollect = st.orders.filter(o => o.cafeId === S.MY_CAFE_ID && R.orderStatus(o, now) === 'reserved' &&
      (o.kind !== 'preorder' || new Date(o.pickupFrom) <= now))
      .sort((a, b) => new Date(a.collectBy) - new Date(b.collectBy));

    const sum = (arr) => arr.reduce((n, o) => n + o.qty, 0);
    const listed = mine.reduce((n, l) => n + l.qty, 0);
    const reserved = sum(myOrd.filter(o => R.orderStatus(o, now) === 'reserved'));
    const collected = sum(myOrd.filter(o => o.status === 'collected'));

    // KPI: satu jalur dengan pemisah, bukan 3 kad berasingan
    const kpis = '<div class="kpis" role="list">' +
      '<div class="kpi" role="listitem"><div class="kpi__num">' + listed + '</div><div class="kpi__label">Portions listed</div></div>' +
      '<div class="kpi" role="listitem"><div class="kpi__num">' + reserved + '</div><div class="kpi__label">Reserved</div></div>' +
      '<div class="kpi" role="listitem"><div class="kpi__num">' + collected + '</div><div class="kpi__label">Collected</div></div></div>';

    // tugas utama cafe, jadi panel dibezakan supaya mata terus nampak
    const pickup = '<section class="pickup" aria-labelledby="pickup-h"><h2 id="pickup-h">Confirm pickup</h2>' +
      '<p>Type the code the student shows you.</p>' +
      '<form class="pickup-form" id="pickup-form" novalidate><label for="pickup-code" class="sr-only">Pickup code</label>' +
      '<input class="input" id="pickup-code" name="code" placeholder="SB-XXXX" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="7" required>' +
      '<button class="btn btn--primary" type="submit">Confirm</button></form><div class="pickup-result" id="pickup-result" role="status" aria-live="polite"></div></section>';

    // data-label: kat phone, jadual jadi rekod bertingkat & label ni keluar depan setiap nilai
    const queue = toCollect.length
      ? '<div class="table-wrap"><table class="table"><caption class="sr-only">Orders waiting for pickup</caption><thead><tr><th scope="col">Code</th><th scope="col">Item</th><th scope="col" class="num">Qty</th><th scope="col" class="num">Amount</th><th scope="col">Collect by</th></tr></thead><tbody>' +
        toCollect.map(o => '<tr><td class="is-primary mono" data-label="Code">' + o.code + '</td><td data-label="Item">' + esc(o.itemName) + '</td><td class="num" data-label="Qty">' + o.qty + '</td><td class="num strong" data-label="Amount">' + rm(o.total) + '</td><td data-label="Collect by">' + time(o.collectBy) + '</td></tr>').join('') +
        '</tbody></table></div>'
      : '<div class="empty"><h3>No orders waiting</h3><p>New reservations appear here.</p></div>';

    const listings = mine.length
      ? '<div class="table-wrap"><table class="table"><caption class="sr-only">Today\'s listings</caption><thead><tr><th scope="col">Item</th><th scope="col">Status</th><th scope="col" class="num">Price now</th><th scope="col" class="num">Left</th><th scope="col">Collect by</th></tr></thead><tbody>' +
        mine.slice().sort((a, b) => new Date(a.collectBy) - new Date(b.collectBy)).map(l => '<tr><td class="is-primary" data-label="Item">' + esc(l.name) + (l.type === 'mystery' ? ' <span class="chip chip--brand" style="margin-left:6px">Box</span>' : '') + '</td><td data-label="Status">' + listingChip(l, now) + '</td>' +
          '<td class="num strong" data-label="Price now">' + rm(R.currentPrice(l, now).price) + '</td><td class="num" data-label="Left">' + l.qtyLeft + ' / ' + l.qty + '</td><td data-label="Collect by">' + time(l.collectBy) + '</td></tr>').join('') +
        '</tbody></table></div>'
      : '<div class="empty"><h3>Nothing listed today</h3><p>List surplus food before closing so students can reserve it.</p><a class="btn btn--primary" href="#/cafe/add">Add surplus food</a></div>';

    return {
      html: '<div class="page-head"><p class="eyebrow">' + dayLabel(now) + ', ' + time(now) + '</p><h1>' + esc(me.name) + '</h1><p>' + esc(me.location) + '</p></div>' + kpis +
        '<div class="cafe-layout section">' + pickup +
        '<section class="section"><div class="section__head"><h2>Waiting for pickup</h2><span>' + toCollect.length + (toCollect.length === 1 ? ' order' : ' orders') + '</span></div>' + queue + '</section></div>' +
        '<section class="section"><div class="section__head"><h2>Today\'s listings</h2><a href="#/cafe/add">Add food</a></div>' + listings + '</section>',
      after: () => {
        document.getElementById('pickup-form').addEventListener('submit', (e) => {
          e.preventDefault();
          const input = document.getElementById('pickup-code');
          const out = document.getElementById('pickup-result');
          if (!input.value.trim()) {
            out.innerHTML = '<div class="notice notice--warning">Enter a pickup code first.</div>';
            input.focus();
            return;
          }
          const res = S.confirmPickup(input.value);
          if (!res.ok) {
            out.innerHTML = '<div class="error-summary">' + esc(res.error) + '</div>';
            input.setAttribute('aria-invalid', 'true');
            input.focus();
            return;
          }
          toast(res.order.code + ' collected. Payment: ' + rm(res.order.total));
          render();
        });
      }
    };
  }

  // function untuk tukar "HH:MM" jadi Date pada tarikh demo yang dipilih
  function atTime(baseDate, hhmm) {
    if (!/^\d{2}:\d{2}$/.test(hhmm || '')) return new Date(NaN);
    const d = new Date(baseDate);
    const [h, m] = hhmm.split(':').map(Number);
    d.setHours(h, m, 0, 0);
    return d;
  }
  function hhmm(d) { d = new Date(d); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); }
  // function untuk tukar input jadi nombor; kosong jadi NaN supaya validation tangkap
  function num(v) { return v === '' || v == null ? NaN : Number(v); }

  // function untuk tunjuk error kat form (summary atas + bawah setiap field)
  function showErrors(form, errors, summaryId) {
    form.querySelectorAll('.field__error').forEach(e => e.remove());
    form.querySelectorAll('[aria-invalid]').forEach(e => { e.removeAttribute('aria-invalid'); e.removeAttribute('aria-describedby'); });
    const sum = document.getElementById(summaryId);
    if (!errors.length) { sum.hidden = true; sum.innerHTML = ''; return; }

    const seen = {};
    errors.forEach(er => {
      if (seen[er.field]) return;
      seen[er.field] = true;
      const box = form.querySelector('[data-field="' + er.field + '"]');
      if (!box) return;
      const p = document.createElement('p');
      p.className = 'field__error';
      p.id = 'err-' + er.field;
      p.textContent = er.message;
      box.appendChild(p);
      const input = box.querySelector('input, select');
      if (input) { input.setAttribute('aria-invalid', 'true'); input.setAttribute('aria-describedby', p.id); }
    });
    // summary pendek je, detail dah ada bawah setiap field (elak teks berulang)
    const n = Object.keys(seen).length;
    sum.hidden = false;
    sum.innerHTML = '<strong>Please fix ' + n + (n > 1 ? ' fields' : ' field') + ' below.</strong>';
    sum.focus();
  }

  // function untuk satu row harga turun
  function dropRow(i, d) {
    const opts = [180, 150, 120, 90, 60, 45, 30, 15].map(m =>
      '<option value="' + m + '"' + (d.minsBefore === m ? ' selected' : '') + '>' + (m >= 60 && m % 60 === 0 ? (m / 60) + ' h' : (m > 60 ? Math.floor(m / 60) + ' h ' + (m % 60) + ' min' : m + ' min')) + ' before</option>').join('');
    return '<div class="drop-row" data-drop="' + i + '">' +
      '<div class="field"><label class="field__label" for="drop-m-' + i + '">Starts</label><select class="select" id="drop-m-' + i + '">' + opts + '</select></div>' +
      '<div class="field"><label class="field__label" for="drop-p-' + i + '">Discount %</label><input class="input" id="drop-p-' + i + '" type="number" inputmode="numeric" min="5" max="90" step="1" value="' + d.pct + '"></div>' +
      '<button type="button" class="icon-btn" data-remove-drop="' + i + '" aria-label="Remove price drop ' + (i + 1) + '">' + ICON.close + '</button></div>';
  }

  // SKRIN: cafe tambah makanan lebihan
  function viewCafeAdd() {
    const now = S.now();
    // default: masak sejam lepas, collect 2 jam lagi
    const cooked = new Date(now.getTime() - 60 * 60000);
    const collect = new Date(now.getTime() + 120 * 60000);
    let drops = R.DEFAULT_DROPS.map(d => Object.assign({}, d));

    const html = '<div class="narrow"><a class="back" href="#/cafe">' + ICON.back + 'Today</a>' +
      '<div class="page-head"><h1>Add surplus food</h1><p>Students see it right away.</p></div>' +
      '<div class="error-summary" id="add-errors" tabindex="-1" hidden></div>' +
      '<form class="form" id="add-form" novalidate>' +
      '<fieldset class="field" data-field="type" style="border:0;padding:0;margin:0"><legend class="field__label" style="margin-bottom:6px">Type</legend><div class="type-toggle">' +
      '<label><input type="radio" name="type" value="meal" checked><strong>Meal</strong><span>Price drops near closing</span></label>' +
      '<label><input type="radio" name="type" value="mystery"><strong>Mystery box</strong><span>Mixed items, fixed price</span></label></div></fieldset>' +
      '<div class="field" data-field="name"><label class="field__label" for="f-name">Food name</label><input class="input" id="f-name" maxlength="60" autocomplete="off" placeholder="e.g. Nasi Goreng Kampung"></div>' +
      '<div class="field" data-field="note" id="note-field" hidden><label class="field__label" for="f-note">What is usually inside <span class="muted">(optional)</span></label><input class="input" id="f-note" maxlength="80" placeholder="e.g. Rice with 2 side dishes"></div>' +
      '<div class="row-2"><div class="field" data-field="originalPrice" id="price-field"><label class="field__label" for="f-price" id="price-label">Normal price</label><div class="input-prefix"><span aria-hidden="true">RM</span><input class="input" id="f-price" type="number" inputmode="decimal" min="1" max="50" step="0.1"></div></div>' +
      '<div class="field" data-field="qty"><label class="field__label" for="f-qty">Portions</label><input class="input" id="f-qty" type="number" inputmode="numeric" min="1" max="100" step="1"></div></div>' +
      '<div class="row-2"><div class="field" data-field="cookedAt"><label class="field__label" for="f-cooked">Cooked at</label><input class="input" id="f-cooked" type="time" value="' + hhmm(cooked) + '"></div>' +
      '<div class="field" data-field="collectBy"><label class="field__label" for="f-collect">Collect by</label><input class="input" id="f-collect" type="time" value="' + hhmm(collect) + '"></div></div>' +
      '<p class="field__hint">Food safety: collection must end within 4 hours of cooking, on the same day.</p>' +
      '<fieldset class="field" data-field="drops" id="drops-field" style="border:0;padding:0;margin:0"><legend class="field__label">Price drops</legend>' +
      '<p class="field__hint" style="margin-bottom:8px">Up to 3. Each drop must be bigger than the last.</p><div class="drops" id="drops"></div>' +
      '<button type="button" class="btn btn--ghost" id="add-drop" style="align-self:flex-start">Add price drop</button></fieldset>' +
      '<button type="submit" class="btn btn--primary btn--lg btn--block">Post listing</button></form></div>';

    return {
      html: html,
      after: () => {
        const form = document.getElementById('add-form');
        const dropsBox = document.getElementById('drops');

        // function untuk baca nilai drop dari form (supaya tak hilang bila tambah/buang row)
        const readDrops = () => Array.from(dropsBox.querySelectorAll('[data-drop]')).map(row => {
          const i = row.dataset.drop;
          return { minsBefore: Number(document.getElementById('drop-m-' + i).value), pct: num(document.getElementById('drop-p-' + i).value) };
        });
        const drawDrops = () => {
          dropsBox.innerHTML = drops.map((d, i) => dropRow(i, d)).join('');
          document.getElementById('add-drop').hidden = drops.length >= R.MAX_PRICE_DROPS;
          dropsBox.querySelectorAll('[data-remove-drop]').forEach(b => b.addEventListener('click', () => {
            drops = readDrops(); drops.splice(Number(b.dataset.removeDrop), 1); drawDrops();
          }));
        };
        drawDrops();

        document.getElementById('add-drop').addEventListener('click', () => {
          drops = readDrops();
          const last = drops[drops.length - 1];
          drops.push({ minsBefore: last ? Math.max(15, last.minsBefore - 30) : 60, pct: last ? Math.min(90, (last.pct || 0) + 10) : 30 });
          drawDrops();
        });

        // tukar type: mystery box takde harga turun, guna harga tetap
        form.querySelectorAll('input[name="type"]').forEach(r => r.addEventListener('change', () => {
          const isBox = form.querySelector('input[name="type"]:checked').value === 'mystery';
          document.getElementById('drops-field').hidden = isBox;
          document.getElementById('note-field').hidden = !isBox;
          document.getElementById('price-label').textContent = isBox ? 'Box price' : 'Normal price';
          document.getElementById('price-field').dataset.field = isBox ? 'price' : 'originalPrice';
        }));

        form.addEventListener('submit', (e) => {
          e.preventDefault();
          const type = form.querySelector('input[name="type"]:checked').value;
          const day = S.now();
          const price = num(document.getElementById('f-price').value);
          const input = {
            type: type,
            name: document.getElementById('f-name').value,
            note: document.getElementById('f-note').value,
            qty: num(document.getElementById('f-qty').value),
            cookedAt: atTime(day, document.getElementById('f-cooked').value),
            collectBy: atTime(day, document.getElementById('f-collect').value),
            drops: type === 'meal' ? readDrops() : []
          };
          if (type === 'mystery') input.price = price; else input.originalPrice = price;

          const res = S.addListing(input);
          if (!res.ok) { showErrors(form, res.errors, 'add-errors'); return; }
          toast('Listed: ' + res.listing.name);
          location.hash = '#/cafe';
        });
      }
    };
  }

  // SKRIN: cafe pre-order (demand esok + tambah menu)
  function viewCafePreorder() {
    const now = S.now();
    const tmr = new Date(now); tmr.setDate(tmr.getDate() + 1);
    const items = S.get().preorders.filter(p => p.cafeId === S.MY_CAFE_ID && new Date(p.pickupTo) > now)
      .sort((a, b) => new Date(a.pickupFrom) - new Date(b.pickupFrom));

    const statusChip = (p) => {
      const s = R.preorderStatus(p, now);
      return s === 'open' ? '<span class="chip chip--success">Open</span>' : s === 'full' ? '<span class="chip chip--neutral">Full</span>' : '<span class="chip chip--info">Closed</span>';
    };
    const totalCook = items.reduce((n, p) => n + p.reservedQty, 0);

    const table = items.length
      ? '<div class="table-wrap"><table class="table"><caption class="sr-only">Pre-order demand</caption><thead><tr><th scope="col">Menu</th><th scope="col">Pickup</th><th scope="col">Orders</th><th scope="col" class="num">Booked</th><th scope="col" class="num">Cook</th></tr></thead><tbody>' +
        items.map(p => '<tr><td class="is-primary" data-label="Menu">' + esc(p.name) + '</td><td data-label="Pickup">' + dayLabel(p.pickupFrom) + ', ' + time(p.pickupFrom) + '</td><td data-label="Orders">' + statusChip(p) + '</td>' +
          '<td class="num" data-label="Booked">' + p.reservedQty + ' / ' + p.maxQty + '</td><td class="num cook" data-label="Cook">' + p.reservedQty + '</td></tr>').join('') +
        '</tbody></table></div>'
      : '<div class="empty"><h3>No pre-order menu yet</h3><p>Add tomorrow\'s menu below.</p></div>';

    const form = '<section class="section panel narrow" aria-labelledby="pre-h"><h2 id="pre-h" style="margin-bottom:12px">Add tomorrow\'s menu</h2>' +
      '<div class="error-summary" id="pre-errors" tabindex="-1" hidden style="margin-bottom:12px"></div>' +
      '<form class="form" id="pre-form" novalidate>' +
      '<div class="field" data-field="name"><label class="field__label" for="p-name">Menu name</label><input class="input" id="p-name" maxlength="60" autocomplete="off" placeholder="e.g. Nasi Lemak Ayam"></div>' +
      '<div class="row-2"><div class="field" data-field="price"><label class="field__label" for="p-price">Price</label><div class="input-prefix"><span aria-hidden="true">RM</span><input class="input" id="p-price" type="number" inputmode="decimal" min="1" max="50" step="0.1"></div></div>' +
      '<div class="field" data-field="maxQty"><label class="field__label" for="p-max">Max portions</label><input class="input" id="p-max" type="number" inputmode="numeric" min="1" max="200" step="1"></div></div>' +
      '<div class="field" data-field="cutoff"><label class="field__label" for="p-cutoff">Orders close today at</label><input class="input" id="p-cutoff" type="time" value="22:00"></div>' +
      '<div class="row-2"><div class="field" data-field="pickupFrom"><label class="field__label" for="p-from">Pickup from (' + dayLabel(tmr) + ')</label><input class="input" id="p-from" type="time" value="12:00"></div>' +
      '<div class="field" data-field="pickupTo"><label class="field__label" for="p-to">Pickup until</label><input class="input" id="p-to" type="time" value="14:00"></div></div>' +
      '<button type="submit" class="btn btn--primary btn--lg btn--block">Post menu</button></form></section>';

    return {
      html: '<div class="page-head"><p class="eyebrow">Cook to order</p><h1>Pre-orders</h1><p>Cook only what students have booked.</p></div>' +
        '<div class="kpis" style="grid-template-columns:1fr"><div class="kpi kpi--hero"><div class="kpi__num">' + totalCook + '</div><div class="kpi__label">Portions to cook for upcoming pickups</div></div></div>' +
        '<section class="section"><div class="section__head"><h2>Demand</h2><span>' + items.length + (items.length === 1 ? ' menu item' : ' menu items') + '</span></div>' + table + '</section>' + form,
      after: () => {
        const f = document.getElementById('pre-form');
        f.addEventListener('submit', (e) => {
          e.preventDefault();
          const today = S.now();
          const res = S.addPreorderItem({
            name: document.getElementById('p-name').value,
            price: num(document.getElementById('p-price').value),
            maxQty: num(document.getElementById('p-max').value),
            cutoff: atTime(today, document.getElementById('p-cutoff').value),
            pickupFrom: atTime(tmr, document.getElementById('p-from').value),
            pickupTo: atTime(tmr, document.getElementById('p-to').value)
          });
          if (!res.ok) { showErrors(f, res.errors, 'pre-errors'); return; }
          toast('Menu posted: ' + res.item.name);
          render({ noSkeleton: true });
        });
      }
    };
  }

  // ======================================================================
  // GLOBAL EVENTS
  // ======================================================================

  // tukar role
  document.querySelectorAll('.role-switch__btn').forEach(b => b.addEventListener('click', () => {
    location.hash = b.dataset.role === 'cafe' ? '#/cafe' : '#/browse';
  }));

  // panel demo
  const sheet = document.getElementById('demo-sheet');
  const confirmBox = document.getElementById('demo-reset-confirm');
  document.getElementById('demo-open').addEventListener('click', () => {
    confirmBox.hidden = true;
    renderClock();
    if (typeof sheet.showModal === 'function') sheet.showModal(); else sheet.setAttribute('open', '');
  });
  document.getElementById('demo-close').addEventListener('click', () => sheet.close());
  sheet.addEventListener('click', (e) => { if (e.target === sheet) sheet.close(); }); // tekan luar panel = tutup

  sheet.querySelectorAll('[data-advance]').forEach(b => b.addEventListener('click', () => {
    S.advance(Number(b.dataset.advance));
    renderClock();
    render({ noSkeleton: true });
    toast('Demo time: ' + time(S.now()));
  }));
  document.getElementById('demo-clock-reset').addEventListener('click', () => {
    S.resetClock(); renderClock(); render({ noSkeleton: true }); toast('Demo time set to 7:00 PM');
  });
  // reset data: confirm dalam panel (tak guna window.confirm)
  document.getElementById('demo-reset').addEventListener('click', () => { confirmBox.hidden = false; document.getElementById('demo-reset-no').focus(); });
  document.getElementById('demo-reset-no').addEventListener('click', () => { confirmBox.hidden = true; });
  document.getElementById('demo-reset-yes').addEventListener('click', () => {
    S.resetDemo(); ui.qty = {}; confirmBox.hidden = true; sheet.close();
    location.hash = '#/browse'; render({ noSkeleton: true }); toast('Demo data reset');
  });

  window.addEventListener('hashchange', () => render());

  // refresh harga & status setiap 30 saat, tapi jangan kacau kalau user tengah isi form
  setInterval(() => {
    renderClock();
    const a = document.activeElement;
    const typing = a && (a.tagName === 'INPUT' || a.tagName === 'SELECT');
    const onForm = /^#\/cafe\/(add|preorder)/.test(location.hash);
    if (!typing && !onForm && !sheet.open) render({ noSkeleton: true });
  }, 30000);

  // ---------- start ----------
  S.load();
  if (!S.isStorageOk()) {
    // localStorage tak boleh guna (contoh private mode): app masih jalan, cuma data tak simpan
    setTimeout(() => toast('Storage is off in this browser. Changes will not be saved.'), 800);
  }
  if (!location.hash) history.replaceState(null, '', '#/browse');
  render();
})();
