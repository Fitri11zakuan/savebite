/*
  rules.js
  Semua business rules SaveBite duduk sini.
  File ni TAK sentuh UI langsung (takde document, takde localStorage),
  so boleh test sendiri guna Node.
*/
(function (root) {
  'use strict';

  // ---------- setting utama ----------
  // limit keselamatan makanan: food mesti di-collect dalam 4 jam lepas siap masak
  // (ikut panduan antarabangsa "2-hour/4-hour rule", bukan undang-undang Malaysia)
  const MAX_HOLD_MINUTES = 240;
  // sorang boleh tempah max 5 portion satu order, supaya sorang tak borong semua
  const MAX_QTY_PER_ORDER = 5;
  // max 3 step harga turun untuk satu item
  const MAX_PRICE_DROPS = 3;
  // "ending soon" kalau tinggal kurang dari 30 minit
  const ENDING_SOON_MINUTES = 30;
  // diskaun paling tinggi 60%, supaya tak berbaloi sangat tunggu sampai last minit
  const MAX_DISCOUNT_PCT = 60;
  // cafe hanya boleh list makanan lebihan dalam 3 jam terakhir sebelum tutup
  const LISTING_WINDOW_MINUTES = 180;
  // makanan mesti dah masak sekurang-kurangnya 1 jam (dah dijual tapi tak habis), bukan baru masak
  const MIN_UNSOLD_MINUTES = 60;
  // default step harga turun, based on survey (14/30 orang nak diskaun 50% ke atas)
  const DEFAULT_DROPS = [
    { minsBefore: 120, pct: 30 },
    { minsBefore: 60, pct: 50 },
    { minsBefore: 30, pct: 60 }
  ];

  const MIN = 60 * 1000;

  // ---------- helper kecil ----------

  // function untuk tukar apa-apa (string ISO / Date) jadi Date
  function toDate(v) {
    return v instanceof Date ? v : new Date(v);
  }

  // function untuk dapat key tarikh tempatan, contoh "2026-12-14"
  function dateKey(d) {
    d = toDate(d);
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return d.getFullYear() + '-' + m + '-' + day;
  }

  // function untuk check dua masa tu hari yang sama ke tak
  function sameDay(a, b) {
    return dateKey(a) === dateKey(b);
  }

  // function untuk round harga ke 10 sen terdekat (senang bayar cash)
  function roundPrice(rm) {
    return Math.round(rm * 10) / 10;
  }

  function isWholeNumber(n) {
    return typeof n === 'number' && Number.isFinite(n) && Math.floor(n) === n;
  }

  function isValidDate(d) {
    return d instanceof Date && !isNaN(d.getTime());
  }

  // function untuk format masa jadi "9:30 PM" (untuk mesej error)
  function fmtTime(d) {
    d = toDate(d);
    let h = d.getHours();
    const m = String(d.getMinutes()).padStart(2, '0');
    const ap = h >= 12 ? 'PM' : 'AM';
    h = h % 12 || 12;
    return h + ':' + m + ' ' + ap;
  }

  // function untuk dapat masa tutup cafe pada hari yang sama dengan "now"
  // cafe.closesAt format "HH:MM", contoh "21:30"
  function closingTime(cafe, now) {
    const d = new Date(toDate(now));
    const parts = String(cafe && cafe.closesAt || '').split(':').map(Number);
    if (parts.length !== 2 || parts.some(n => !Number.isFinite(n))) return new Date(NaN);
    d.setHours(parts[0], parts[1], 0, 0);
    return d;
  }

  // function untuk dapat waktu cafe boleh list makanan hari ni: { start, end }
  function listingWindow(cafe, now) {
    const end = closingTime(cafe, now);
    return { start: new Date(end.getTime() - LISTING_WINDOW_MINUTES * MIN), end: end };
  }

  // ---------- harga turun ikut masa ----------

  // function untuk kira harga semasa satu listing ikut masa sekarang
  // return { price, pct, nextDrop } -> nextDrop null kalau dah takde step lagi
  function currentPrice(listing, now) {
    now = toDate(now);

    // mystery box harga tetap, takde turun
    if (listing.type === 'mystery') {
      return { price: roundPrice(listing.price), pct: 0, nextDrop: null };
    }

    const collectBy = toDate(listing.collectBy).getTime();
    // susun step dari paling awal (minsBefore paling besar) ke paling lewat
    const drops = (listing.drops || []).slice().sort((a, b) => b.minsBefore - a.minsBefore);

    let pct = 0;
    let nextDrop = null;
    for (const d of drops) {
      const startsAt = collectBy - d.minsBefore * MIN;
      if (now.getTime() >= startsAt) {
        pct = d.pct; // step ni dah start, ambik yang paling latest
      } else if (!nextDrop) {
        nextDrop = { at: new Date(startsAt), pct: d.pct };
      }
    }

    const price = roundPrice(listing.originalPrice * (1 - pct / 100));
    return { price: price, pct: pct, nextDrop: nextDrop };
  }

  // ---------- status listing ----------

  // function untuk tentukan status listing: available / ending / soldout / expired
  function listingStatus(listing, now) {
    now = toDate(now).getTime();
    const collectBy = toDate(listing.collectBy).getTime();
    if (now > collectBy) return 'expired';
    if (listing.qtyLeft <= 0) return 'soldout';
    if (collectBy - now <= ENDING_SOON_MINUTES * MIN) return 'ending';
    return 'available';
  }

  // function untuk check student boleh nampak & tempah listing ni ke tak
  function isReservable(listing, now) {
    const s = listingStatus(listing, now);
    return s === 'available' || s === 'ending';
  }

  // ---------- validation: cafe tambah makanan lebihan ----------

  // function untuk validate form tambah makanan
  // cafe = { closesAt: "HH:MM" } -> untuk check waktu list makanan lebihan
  // return array of { field, message }. Kosong = semua ok
  function validateListing(input, now, cafe) {
    now = toDate(now);
    const errors = [];

    // --- waktu list: 3 jam terakhir sebelum cafe tutup je ---
    // supaya SaveBite tak jadi tempat jual murah makanan biasa waktu siang
    const win = listingWindow(cafe, now);
    if (!isValidDate(win.end)) {
      errors.push({ field: 'window', message: 'This cafe has no closing time set.' });
    } else if (now.getTime() < win.start.getTime() || now.getTime() >= win.end.getTime()) {
      errors.push({
        field: 'window',
        message: 'Surplus food can only be listed from ' + fmtTime(win.start) + ' to ' + fmtTime(win.end) + ', the last 3 hours before your cafe closes.'
      });
    }
    const name = (input.name || '').trim();

    if (name.length < 2 || name.length > 60) {
      errors.push({ field: 'name', message: 'Food name must be 2 to 60 characters.' });
    }

    if (input.type !== 'meal' && input.type !== 'mystery') {
      errors.push({ field: 'type', message: 'Choose Meal or Mystery box.' });
    }

    // harga: meal guna harga asal, mystery guna harga tetap
    const priceField = input.type === 'mystery' ? 'price' : 'originalPrice';
    const price = input.type === 'mystery' ? input.price : input.originalPrice;
    if (typeof price !== 'number' || !Number.isFinite(price) || price < 1 || price > 50) {
      errors.push({ field: priceField, message: 'Price must be between RM 1.00 and RM 50.00.' });
    }

    if (!isWholeNumber(input.qty) || input.qty < 1 || input.qty > 100) {
      errors.push({ field: 'qty', message: 'Quantity must be a whole number from 1 to 100.' });
    }

    // --- keselamatan makanan ---
    const cooked = toDate(input.cookedAt);
    const collectBy = toDate(input.collectBy);

    if (!isValidDate(cooked)) {
      errors.push({ field: 'cookedAt', message: 'Enter the time the food was cooked.' });
    } else if (cooked.getTime() > now.getTime()) {
      errors.push({ field: 'cookedAt', message: 'Cooked time cannot be in the future.' });
    } else if (!sameDay(cooked, now)) {
      errors.push({ field: 'cookedAt', message: 'Only food cooked today can be listed.' });
    } else if ((now.getTime() - cooked.getTime()) / MIN < MIN_UNSOLD_MINUTES) {
      errors.push({ field: 'cookedAt', message: 'Only food cooked at least 1 hour ago can be listed. SaveBite is for food that did not sell, not freshly cooked food.' });
    }

    if (!isValidDate(collectBy)) {
      errors.push({ field: 'collectBy', message: 'Enter the latest collection time.' });
    } else {
      if (collectBy.getTime() <= now.getTime()) {
        errors.push({ field: 'collectBy', message: 'Collection time must be later than now.' });
      } else if (isValidDate(win.end) && collectBy.getTime() > win.end.getTime()) {
        errors.push({ field: 'collectBy', message: 'Collection must end by your closing time (' + fmtTime(win.end) + ').' });
      }
      if (isValidDate(cooked)) {
        const held = (collectBy.getTime() - cooked.getTime()) / MIN;
        if (!sameDay(cooked, collectBy)) {
          errors.push({ field: 'collectBy', message: 'Food must be collected on the same day it was cooked.' });
        } else if (held > MAX_HOLD_MINUTES) {
          errors.push({
            field: 'collectBy',
            message: 'For food safety, collection must be within 4 hours of cooking.'
          });
        }
      }
    }

    // --- step harga turun (meal je) ---
    if (input.type === 'meal') {
      const drops = input.drops || [];
      if (drops.length > MAX_PRICE_DROPS) {
        errors.push({ field: 'drops', message: 'You can set up to 3 price drops.' });
      }
      const sorted = drops.slice().sort((a, b) => b.minsBefore - a.minsBefore);
      let lastPct = 0;
      const seenMins = {};
      for (const d of sorted) {
        if (!isWholeNumber(d.pct) || d.pct < 5 || d.pct > MAX_DISCOUNT_PCT) {
          errors.push({ field: 'drops', message: 'Each discount must be a whole number from 5% to ' + MAX_DISCOUNT_PCT + '%.' });
          break;
        }
        if (!isWholeNumber(d.minsBefore) || d.minsBefore < 10 || d.minsBefore > MAX_HOLD_MINUTES) {
          errors.push({ field: 'drops', message: 'Each drop must start 10 to 240 minutes before collection ends.' });
          break;
        }
        if (seenMins[d.minsBefore]) {
          errors.push({ field: 'drops', message: 'Two price drops cannot start at the same time.' });
          break;
        }
        seenMins[d.minsBefore] = true;
        // harga mesti makin murah bila makin dekat tutup
        if (d.pct <= lastPct) {
          errors.push({ field: 'drops', message: 'Later price drops must give a bigger discount.' });
          break;
        }
        lastPct = d.pct;
      }
    }

    return errors;
  }

  // ---------- validation: student tempah makanan lebihan ----------

  // function untuk validate tempahan student
  function validateReservation(listing, qty, now) {
    if (!listing) return 'This item no longer exists.';
    const s = listingStatus(listing, now);
    if (s === 'expired') return 'Collection time has passed. This item can no longer be reserved.';
    if (s === 'soldout') return 'Sorry, this item is sold out.';
    if (!isWholeNumber(qty) || qty < 1) return 'Choose at least 1 portion.';
    if (qty > MAX_QTY_PER_ORDER) return 'You can reserve up to ' + MAX_QTY_PER_ORDER + ' portions per order.';
    if (qty > listing.qtyLeft) return 'Only ' + listing.qtyLeft + ' left. Please lower the quantity.';
    return null;
  }

  // ---------- pre-order ----------

  // function untuk validate menu pre-order yang cafe post untuk esok
  function validatePreorderItem(input, now) {
    now = toDate(now);
    const errors = [];
    const name = (input.name || '').trim();
    if (name.length < 2 || name.length > 60) {
      errors.push({ field: 'name', message: 'Menu name must be 2 to 60 characters.' });
    }
    if (typeof input.price !== 'number' || !Number.isFinite(input.price) || input.price < 1 || input.price > 50) {
      errors.push({ field: 'price', message: 'Price must be between RM 1.00 and RM 50.00.' });
    }
    if (!isWholeNumber(input.maxQty) || input.maxQty < 1 || input.maxQty > 200) {
      errors.push({ field: 'maxQty', message: 'Maximum portions must be a whole number from 1 to 200.' });
    }

    const cutoff = toDate(input.cutoff);
    const from = toDate(input.pickupFrom);
    const to = toDate(input.pickupTo);

    if (!isValidDate(cutoff)) {
      errors.push({ field: 'cutoff', message: 'Enter the order closing time.' });
    } else if (cutoff.getTime() <= now.getTime()) {
      errors.push({ field: 'cutoff', message: 'Order closing time must be later than now.' });
    }

    if (!isValidDate(from) || !isValidDate(to)) {
      errors.push({ field: 'pickupFrom', message: 'Enter the pickup start and end time.' });
    } else {
      if (sameDay(from, now) || from.getTime() < now.getTime()) {
        errors.push({ field: 'pickupFrom', message: 'Pre-orders are for a future day, not today.' });
      }
      if (to.getTime() <= from.getTime()) {
        errors.push({ field: 'pickupTo', message: 'Pickup end must be after pickup start.' });
      }
      if (isValidDate(cutoff) && cutoff.getTime() >= from.getTime()) {
        errors.push({ field: 'cutoff', message: 'Orders must close before pickup starts, so the cafe knows how much to cook.' });
      }
    }
    return errors;
  }

  // function untuk check pre-order masih buka ke
  function preorderStatus(item, now) {
    now = toDate(now).getTime();
    if (now >= toDate(item.cutoff).getTime()) return 'closed';
    if (item.reservedQty >= item.maxQty) return 'full';
    return 'open';
  }

  // function untuk validate student buat pre-order
  function validatePreorderReservation(item, qty, now) {
    if (!item) return 'This menu item no longer exists.';
    const s = preorderStatus(item, now);
    if (s === 'closed') return 'Pre-orders for this item have closed.';
    if (s === 'full') return 'Sorry, this item is fully booked.';
    if (!isWholeNumber(qty) || qty < 1) return 'Choose at least 1 portion.';
    if (qty > MAX_QTY_PER_ORDER) return 'You can pre-order up to ' + MAX_QTY_PER_ORDER + ' portions per order.';
    const left = item.maxQty - item.reservedQty;
    if (qty > left) return 'Only ' + left + ' portions left to pre-order.';
    return null;
  }

  // ---------- order & pickup ----------

  // function untuk tentukan status order ikut masa (reserved jadi expired bila lepas masa)
  function orderStatus(order, now) {
    if (order.status !== 'reserved') return order.status;
    if (toDate(now).getTime() > toDate(order.collectBy).getTime()) return 'expired';
    return 'reserved';
  }

  // function untuk check cafe boleh confirm pickup ni ke
  function validatePickup(order, now) {
    if (!order) return 'No order found with this code. Check the code and try again.';
    const s = orderStatus(order, now);
    if (s === 'collected') return 'This order has already been collected.';
    if (s === 'cancelled') return 'This order was cancelled by the student.';
    if (s === 'expired') return 'Collection time has passed for this order.';
    if (order.pickupFrom && toDate(now).getTime() < toDate(order.pickupFrom).getTime()) {
      return 'Pickup for this pre-order has not started yet.';
    }
    return null;
  }

  // function untuk check student boleh cancel order ke
  function canCancel(order, now) {
    return orderStatus(order, now) === 'reserved';
  }

  // function untuk generate kod pickup, contoh "SB-7KQ4"
  // takde huruf yang mengelirukan macam O/0, I/1
  function makePickupCode(existingCodes, rand) {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    rand = rand || Math.random;
    for (let tries = 0; tries < 50; tries++) {
      let code = 'SB-';
      for (let i = 0; i < 4; i++) code += chars[Math.floor(rand() * chars.length)];
      if (!existingCodes.includes(code)) return code;
    }
    throw new Error('Could not create a unique pickup code.');
  }

  // function untuk cleanup kod yang user taip (huruf kecil, space, takde "SB-")
  function normaliseCode(raw) {
    let c = String(raw || '').toUpperCase().replace(/\s+/g, '');
    if (c && !c.startsWith('SB-')) c = 'SB-' + c.replace(/^SB/, '');
    return c;
  }

  const SBRules = {
    MAX_HOLD_MINUTES, MAX_QTY_PER_ORDER, MAX_PRICE_DROPS, ENDING_SOON_MINUTES, DEFAULT_DROPS,
    MAX_DISCOUNT_PCT, LISTING_WINDOW_MINUTES, MIN_UNSOLD_MINUTES,
    dateKey, sameDay, roundPrice, fmtTime, closingTime, listingWindow,
    currentPrice, listingStatus, isReservable,
    validateListing, validateReservation,
    validatePreorderItem, preorderStatus, validatePreorderReservation,
    orderStatus, validatePickup, canCancel, makePickupCode, normaliseCode
  };

  // boleh guna dalam browser (window.SBRules) dan Node (require)
  if (typeof module !== 'undefined' && module.exports) module.exports = SBRules;
  else root.SBRules = SBRules;
})(typeof window !== 'undefined' ? window : this);
