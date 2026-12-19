# Salary Survival: jam plan

Kept up to date during the hackathon (game-jam skill). The full design is `Doc/MVP.md`.

**Event:** Mesa PGP in Venture Building, AI Hackathon (Basic track). Team: Akassh and Anshul.
**Times:** all India time (IST, UTC+5:30).

| When (IST) | Milestone | What we submit | Status |
| --- | --- | --- | --- |
| Sat 19 Dec (course page) | 2. Component map (individual, 5 marks) | `Doc/component-map.png` | Made; to submit |
| Fri 18 Dec (course page) | 3. First players (individual, 5 marks) | Push to GitHub + proof that 5+ users tested it: login/usage data, their feedback, or a recording/screenshot of someone playing | Level 1 playable locally; not on Vercel or GitHub yet |
| Tue 15 Dec, 20:00 | 4. Agent walkthrough | Loom of the Director, 10 users logged, 5 Mesa staff playing | To do |
| Thu 17 Dec, 20:00 | 5. Go live | Live Vercel link, AI logic doc, reflection doc | To do |
| Fri 18 Dec, 12:00 | **Feature freeze** | Only crash and soft-lock fixes after this | |
| Fri 18 Dec, 23:59 | Final submission | Final versions. **Aim to submit by 20:00** (ship buffer) | |
| Mon 21 – Tue 22 Dec | Viva | 7 minutes each, solo | |

**Rules to check with Mesa:** whether the AI must use Mesa's key only; whether AI-made art is allowed;
whether builds can change after the deadline. (Not yet confirmed. Write the answers here.)

## Concept (one sentence)

You **budget your first salary** to **reach month 12 with a healthy score** while **an AI aims
temptations, emergencies and scams at your weakest habit**.

## MVP (the vertical slice, done first)

- [x] Level 1: payday → budget → 2 swipe cards → month end, 4 months
- [x] Meters, strikes, score, stars, Level complete / Game over, restart, best score
- [x] Save and Continue, sound, game feel, settings (sound, reduce motion)
- [ ] Live on Vercel (needs the GitHub repo first)
- [x] Event logger (built with PostHog instead of Supabase; needs its key set on Vercel to record anything)
- [x] AI Event Director writing Level 1 cards (the AI requirement): from month 2; falls back to hand-written cards without a key

## Stretch, in cut order (cut from the TOP first when late)

Each was checked with: does the loop work without it? would a player notice? under 30 minutes?

1. Daily Payday (seeded daily month). The seed system is ready, but cut first.
2. Background music: 2–3 short loops made with ACE-Step 1.5 (acemusic.ai), MP3 ~1 MB each, behind the mute setting. Ask Mesa first whether AI-made audio is allowed.
3. Lottie coin animations, canvas-confetti (CSS versions already ship)
4. Five collectable endings
5. Year-in-review share card
6. Future You message
7. Levels 2 and 3
8. Talk it out judge + RAG source chips (these two carry the "AI does real work" story, so cut last)

## Cut log

| When | Cut | Why |
| --- | --- | --- |
| 11 Dec | Sound files from Kenney.nl | Sounds are synthesized in code instead: no licences to track, nothing to load |
| 11 Dec | Haptics (Android vibration) | Not started; a stretch item if time allows |

## Before every submission (Verify)

1. `npx tsx scripts/test-engine.ts` (engine and save checks) and `npx tsx scripts/simulate.ts` (balance).
2. `npm run build` must succeed, then `npm start` and play the production build, not the dev server.
3. Open the deployed URL on a real phone: play start → Level complete/Game over → Play again.
4. Re-read the rules above against the build; check that every asset is ours or credited.
5. Submit, then confirm the entry shows on Mesa's side.
