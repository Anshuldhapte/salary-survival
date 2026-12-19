# QA report: Level 1 (15 Dec 2026)

Tested on the local dev build in a phone-sized browser (390×844 and 320×640), plus the automated scripts.

## Automated checks
| Check | Result |
| --- | --- |
| `npx tsc --noEmit` | pass |
| `npx eslint .` | pass |
| `npx tsx scripts/test-engine.ts` | all pass (5 new tests: third strike, burnout, missed EMI, no-debt EMI, last month decides the level) |
| `npx tsx scripts/simulate.ts` | overspender loses 100%; saver, balanced and yes-to-all players win 100% |
| `npm run build` | pass |

## What was played
| Area | Test | Result |
| --- | --- | --- |
| Welcome | Start, Continue · Month n, best score shown | pass |
| Settings | Sound and Reduce motion toggles save to storage | pass |
| Phone / Payday | Mom's goal (₹ saved of ₹25,000), bank SMS, counter | pass |
| Budget | Needs below ₹18,000 blocks "Looks good"; a jar can't exceed what's unallocated; ₹500 steps | pass |
| City cards | Accept, decline, and timeout (timeout counts as a decline) | pass |
| Mom's call | Answer opens her card | pass |
| Bus-stop scam | Reading out the OTP costs money and is a strike; coach explains it | pass |
| Raju's chai | Tip panel opens and closes | pass |
| Month end | Score change, money split, strikes bar, coach line | pass |
| Save / resume | Reload at month 2, Continue restores month and jars | pass |
| Win | 4 months, score 725: "You survived", 1 star, new best saved, run cleared | pass |
| Lose | 2 strikes + burnout: "Run over", three strikes message, run cleared | pass |
| Delivery rush | Magnet, streak popup, HUD, stars, best ride | pass (earlier pass) |
| Collisions | Trees, lamps, benches, fountain, cars, cow | pass (earlier pass) |
| Tap targets | Every visible button and slider is at least 44 px | pass |
| Layout | No sideways scrolling at 390 or 320 px; main button always on screen | pass |

## Bugs found and fixed
1. **Card cost unreadable:** the "−₹12,000" under the green accept button was light text on green. It is now dark.
2. **Screen readers read a stray "."** on every card (the empty drag hint). It is now hidden until you drag.
3. **Strikes and stars had no accessible label:** the label sat on a plain element that screen readers skip. Both now have `role="img"`.
4. **HUD wrapped and overlapped at 320 px:** "MONTH 1" broke onto two lines, then overlapped "Wants". The row now uses a smaller font on narrow phones.
5. **Level-end copy repeated itself:** "You survived." was followed by "You survived your first four months". The subtitle now reads "Four months of salary, and you're still standing."
6. **Crash buzz error:** `navigator.vibrate` logged an error before the first real tap. It now only fires after one.

## Open findings (not fixed)
1. **Spec gap:** CLAUDE.md says friends stop inviting you when mood is below 30. Nothing implements this: Rohan still invited at mood 1.
2. **AI Event Director:** built since this report (cards from month 2, checked and clamped by code). The AI month-end coach is built too (one line with a source chip). The Talk it out judge and Future You are still not built.
3. **UX:** a card can cost more than your Wants (Goa at ₹12,000 with ₹6,000 in Wants), and the card doesn't warn that the rest comes from cash, savings or debt.
4. **UX:** in month 1 the EMI jar says "Pays off debt" when there is no debt; the money quietly returns to cash.
5. **Balance note:** after a scam strike, the score still went up that month (strikes don't affect the score). This is by design, but it may confuse players.
6. **Not yet tested:** a real phone (touch, performance, vibration, audio unlock), Safari/iOS, and landscape.
