/*
  store.js
  Simpan & baca data dalam localStorage, sample data, dan demo clock.
  Semua perubahan data lalu sini, dan setiap satu check rules dulu (SBRules).
*/
(function (root) {
  'use strict';

  const R = root.SBRules;
  const KEY = 'savebite-demo-v2'; // v2: peraturan waktu list + jadual harga disorok
  const MIN = 60 * 1000;

  // nama cafe ni rekaan, sample data je
  // closesAt = waktu tutup (sample). Cafe boleh list makanan dalam 3 jam terakhir sebelum tutup
  const CAFES = [
    { id: 'c1', name: 'Dapur Siswa', location: 'Near Library', closesAt: '21:30' },
    { id: 'c2', name: 'Kafe Laman Ilmu', location: 'Faculty Block B', closesAt: '21:00' },
    { id: 'c3', name: 'Selera Kolej', location: 'Residential College', closesAt: '22:00' }
  ];
  // cafe yang "login" bila tukar ke role Cafe
  const MY_CAFE_ID = 'c1';

  let state = null;
  let storageOk = true;

  // ---------- demo clock ----------
  // demo time = masa yang kita set + berapa lama dah lalu sebenarnya
  // so masa tetap jalan, tapi boleh lompat ke depan untuk demo harga turun

  // function untuk dapat masa "sekarang" dalam demo
  function now() {
    const c = state.clock;
    return new Date(c.anchorDemo + (Date.now() - c.anchorReal));
  }

  // function untuk set demo time ke hari ni pukul 7 malam (waktu makan malam paling ramai ikut survey)
  function eveningToday() {
    const d = new Date();
    d.setHours(19, 0, 0, 0);
    return d.getTime();
  }

  // function untuk lompat masa ke depan, contoh +30 minit
  function advance(minutes) {
    state.clock.anchorDemo += minutes * MIN;
    save();
  }

  // function untuk reset demo time balik ke 7 malam
  function resetClock() {
    state.clock = { anchorReal: Date.now(), anchorDemo: eveningToday() };
    save();
  }

  // ---------- sample data ----------

  // function untuk buat sample data baru, relative kepada demo time
  function seed() {
    const t = eveningToday();
    const at = (mins) => new Date(t + mins * MIN).toISOString();
    const tmr = new Date(t);
    tmr.setDate(tmr.getDate() + 1);
    const tmrAt = (h, m) => { const d = new Date(tmr); d.setHours(h, m || 0, 0, 0); return d.toISOString(); };

    return {
      version: 1,
      clock: { anchorReal: Date.now(), anchorDemo: t },
      listings: [
        { id: 'l1', cafeId: 'c1', type: 'meal', name: 'Nasi Ayam Penyet', originalPrice: 8, qty: 8, qtyLeft: 6,
          cookedAt: at(-90), collectBy: at(120), drops: R.DEFAULT_DROPS.slice(), createdAt: at(-25) },
        { id: 'l2', cafeId: 'c1', type: 'mystery', name: 'Mystery Box', price: 4, qty: 5, qtyLeft: 5,
          note: 'Mix of 2 to 3 dishes from today\'s menu', cookedAt: at(-80), collectBy: at(90), drops: [], createdAt: at(-15) },
        { id: 'l3', cafeId: 'c2', type: 'meal', name: 'Mee Goreng Mamak', originalPrice: 6, qty: 10, qtyLeft: 4,
          cookedAt: at(-120), collectBy: at(60), drops: R.DEFAULT_DROPS.slice(), createdAt: at(-50) },
        { id: 'l4', cafeId: 'c3', type: 'meal', name: 'Nasi Campur Set', originalPrice: 9, qty: 6, qtyLeft: 6,
          cookedAt: at(-85), collectBy: at(150), drops: [{ minsBefore: 90, pct: 30 }, { minsBefore: 45, pct: 50 }], createdAt: at(0) },
        { id: 'l5', cafeId: 'c2', type: 'mystery', name: 'Mystery Box', price: 3.5, qty: 4, qtyLeft: 2,
          note: 'Rice with 2 side dishes', cookedAt: at(-110), collectBy: at(45), drops: [], createdAt: at(-40) }
      ],
      preorders: [
        { id: 'p1', cafeId: 'c1', name: 'Nasi Lemak Ayam', price: 6, maxQty: 30, reservedQty: 12,
          cutoff: at(180), pickupFrom: tmrAt(12), pickupTo: tmrAt(14) },
        { id: 'p2', cafeId: 'c1', name: 'Bihun Sup', price: 5, maxQty: 20, reservedQty: 5,
          cutoff: at(180), pickupFrom: tmrAt(12), pickupTo: tmrAt(14) },
        { id: 'p3', cafeId: 'c3', name: 'Chicken Rice', price: 7, maxQty: 25, reservedQty: 25,
          cutoff: at(180), pickupFrom: tmrAt(11, 30), pickupTo: tmrAt(13, 30) }
      ],
      orders: [
        // satu order sample untuk cafe ada benda nak confirm
        { id: 'o1', code: 'SB-7KQ4', kind: 'surplus', refId: 'l1', cafeId: 'c1', itemName: 'Nasi Ayam Penyet',
          qty: 2, unitPrice: 8, total: 16, status: 'reserved', student: 'Other student (sample)',
          createdAt: at(-20), collectBy: at(120) }
      ]
    };
  }

  // ---------- save / load ----------

  // function untuk load data. Kalau localStorage rosak/disable, guna memory je
  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.version === 1) { state = parsed; return; }
      }
    } catch (e) {
      storageOk = false;
    }
    state = seed();
    save();
  }

  // function untuk save data. Error tak crash app, cuma set flag
  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
      storageOk = true;
    } catch (e) {
      storageOk = false;
    }
  }

  // function untuk reset semua demo data
  function resetDemo() {
    state = seed();
    save();
  }

  // ---------- query ----------

  function cafe(id) { return CAFES.find(c => c.id === id); }
  function listing(id) { return state.listings.find(l => l.id === id); }
  function preorder(id) { return state.preorders.find(p => p.id === id); }
  function order(id) { return state.orders.find(o => o.id === id); }

  function newId(prefix) { return prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

  // ---------- student actions ----------

  // function untuk student tempah makanan lebihan. Harga dikunci masa tempah
  function reserveListing(listingId, qty) {
    const l = listing(listingId);
    const t = now();
    const err = R.validateReservation(l, qty, t);
    if (err) return { ok: false, error: err };

    const unit = R.currentPrice(l, t).price;
    const o = {
      id: newId('o'), code: R.makePickupCode(state.orders.map(x => x.code)),
      kind: l.type === 'mystery' ? 'mystery' : 'surplus', refId: l.id, cafeId: l.cafeId, itemName: l.name,
      qty: qty, unitPrice: unit, total: R.roundPrice(unit * qty), status: 'reserved', student: 'You',
      createdAt: t.toISOString(), collectBy: l.collectBy
    };
    l.qtyLeft -= qty;
    state.orders.push(o);
    save();
    return { ok: true, order: o };
  }

  // function untuk student buat pre-order menu esok
  function reservePreorder(itemId, qty) {
    const p = preorder(itemId);
    const t = now();
    const err = R.validatePreorderReservation(p, qty, t);
    if (err) return { ok: false, error: err };

    const o = {
      id: newId('o'), code: R.makePickupCode(state.orders.map(x => x.code)),
      kind: 'preorder', refId: p.id, cafeId: p.cafeId, itemName: p.name,
      qty: qty, unitPrice: p.price, total: R.roundPrice(p.price * qty), status: 'reserved', student: 'You',
      createdAt: t.toISOString(), pickupFrom: p.pickupFrom, collectBy: p.pickupTo
    };
    p.reservedQty += qty;
    state.orders.push(o);
    save();
    return { ok: true, order: o };
  }

  // function untuk student cancel order. Stok dipulangkan
  function cancelOrder(orderId) {
    const o = order(orderId);
    if (!o || !R.canCancel(o, now())) return { ok: false, error: 'This order can no longer be cancelled.' };
    o.status = 'cancelled';
    if (o.kind === 'preorder') {
      const p = preorder(o.refId);
      if (p) p.reservedQty = Math.max(0, p.reservedQty - o.qty);
    } else {
      const l = listing(o.refId);
      if (l) l.qtyLeft += o.qty;
    }
    save();
    return { ok: true };
  }

  // ---------- cafe actions ----------

  // function untuk cafe tambah makanan lebihan
  function addListing(input) {
    const t = now();
    const errors = R.validateListing(input, t, cafe(MY_CAFE_ID));
    if (errors.length) return { ok: false, errors: errors };

    const l = {
      id: newId('l'), cafeId: MY_CAFE_ID, type: input.type, name: input.name.trim(),
      qty: input.qty, qtyLeft: input.qty,
      cookedAt: new Date(input.cookedAt).toISOString(), collectBy: new Date(input.collectBy).toISOString(),
      createdAt: t.toISOString()
    };
    if (input.type === 'mystery') {
      l.price = input.price; l.drops = []; l.note = (input.note || '').trim().slice(0, 80);
    } else {
      l.originalPrice = input.originalPrice; l.drops = input.drops.slice();
    }
    state.listings.push(l);
    save();
    return { ok: true, listing: l };
  }

  // function untuk cafe post menu pre-order esok
  function addPreorderItem(input) {
    const errors = R.validatePreorderItem(input, now());
    if (errors.length) return { ok: false, errors: errors };
    const p = {
      id: newId('p'), cafeId: MY_CAFE_ID, name: input.name.trim(), price: input.price,
      maxQty: input.maxQty, reservedQty: 0,
      cutoff: new Date(input.cutoff).toISOString(),
      pickupFrom: new Date(input.pickupFrom).toISOString(),
      pickupTo: new Date(input.pickupTo).toISOString()
    };
    state.preorders.push(p);
    save();
    return { ok: true, item: p };
  }

  // function untuk cafe confirm pickup guna kod
  function confirmPickup(rawCode) {
    const code = R.normaliseCode(rawCode);
    const o = state.orders.find(x => x.code === code && x.cafeId === MY_CAFE_ID);
    const err = R.validatePickup(o, now());
    if (err) return { ok: false, error: err, code: code };
    o.status = 'collected';
    o.collectedAt = now().toISOString();
    save();
    return { ok: true, order: o };
  }

  root.SBStore = {
    CAFES, MY_CAFE_ID,
    load, resetDemo, now, advance, resetClock,
    isStorageOk: () => storageOk,
    get: () => state,
    cafe, listing, preorder, order,
    reserveListing, reservePreorder, cancelOrder,
    addListing, addPreorderItem, confirmPickup
  };
})(window);
