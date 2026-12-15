# SaveBite

Web app prototype for **BIK20803 Creativity and Innovation**, Universiti Tun Hussein Onn Malaysia (UTHM), Section 2, Group 3.

SaveBite lets campus cafeterias sell surplus food at a lower price before closing time. Students reserve the food on their phone, collect it at the counter with a pickup code, and pay there.

**Live demo:** https://fitri11zakuan.github.io/savebite/

> All cafes, food and orders in this app are **sample data** for demonstration. Cafe names are fictional.

## Features

The three features below were chosen through the group's weighted decision matrix (report section 5.3).

| Feature | What it does |
| --- | --- |
| Dynamic pricing | Each meal gets cheaper in up to 3 steps as collection time gets closer, up to a maximum of 60% off. The default steps (30%, 50%, 60%) come from our survey: 14 of 30 students wanted at least 50% off. Students see only the current price, not when or how much it will drop next. |
| Mystery box | Cafes bundle mixed surplus items at one fixed price. |
| Pre-order | Students order tomorrow's menu before a cutoff time, so cafes cook only what is booked. |

Supporting rules enforced by the system:

- **Food safety:** cafes must enter the time food was cooked. Collection must end on the same day and within 4 hours of cooking, based on the international "2-hour/4-hour rule". Expired food disappears from the list automatically.
- **Fair stock:** up to 5 portions per order, and never more than what is left.
- **Pickup:** every order gets a unique code (for example `SB-7KQ4`). The cafe confirms it once, and a code cannot be used twice.
- **No payment in the app:** students pay at the counter.
- **Surplus only:** cafes can list food only in the last 3 hours before their closing time, and only food cooked at least 1 hour earlier. Collection must end by closing time. This stops SaveBite from being used to sell fresh food cheaply during the day.

### Why students cannot see the price schedule

If students knew exactly when prices drop, many would wait for the lowest price and stop buying at full price. To reduce this, the app hides the schedule from students and shows only: "Price may drop later, or sell out first. Reserve now to lock this price." Stock is limited, the price is locked when a student reserves, and the cafe decides when and how much each price drops. Cafes still see their full schedule when they list food.

This lowers the risk but cannot remove it completely: the app has no student login, so it cannot track or limit individual students.

## How to use the demo

1. **Student** view: browse food, reserve, pre-order, and see your pickup codes under *My orders*.
2. Switch to **Cafe** at the top: confirm pickups by code, add surplus food, and post tomorrow's pre-order menu.
3. Open **Demo** (top right) to move the clock forward (+15 min, +30 min, +1 hour) and watch prices drop, or to reset all demo data.

Data is saved only in your browser (localStorage), so the student and cafe views must be used on the same device.

## Files

| File | Purpose |
| --- | --- |
| `index.html` | Page structure |
| `styles.css` | Design: mobile first, then tablet and desktop |
| `rules.js` | Business rules only (pricing, validation, food safety, stock). No UI code, so it can be tested on its own |
| `store.js` | Saving and loading data, sample data, demo clock |
| `app.js` | Screens, navigation and buttons |

No framework and no build step. Open `index.html` in a browser, or host the folder on GitHub Pages.

## Not included (future enhancements)

Login with UTHM email, online payment, push notifications, food-saved tracker, points and badges, residential college leaderboard, donation to asnaf students, and a real server and database.
