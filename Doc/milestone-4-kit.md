# Milestone 4 kit: Loom walkthrough and 10-user feedback

Due Sun 20 Dec. Two things to hand in: a Loom of the AI agents, and feedback from 10 new users.

## Order of work (today and tomorrow)

**Status (20 Dec):** steps 1–3 are done. The Gemini key works, the AI writes cards on the live site, and the game is at https://salary-survival-azure.vercel.app. The feedback form is live and linked from the game's level-end screen.
- Form (send to testers): https://docs.google.com/forms/d/e/1FAIpQLSdgazit2DKZgddMdOXunhPGt3qQqR4goHMZ3NHeFqcmZaLFpw/viewform
- Responses sheet (the proof): https://docs.google.com/spreadsheets/d/1aCscGCVi9efY0us9oCKqRruQ7aXEdwLuzGW5bQc27ac/edit

Next: send the message below to 10 people, then record the Loom.

1. **Get an AI key.** Without one the agents never appear. Either works; the game picks whichever is set:
   - **Free: Google Gemini.** Go to aistudio.google.com, sign in, click **Get API key → Create API key**, copy it. Put `GEMINI_API_KEY=...` in `.env.local`. Note: on the free tier, Google may use the prompts to improve its products (they're game text only, no personal data).
   - **Paid: Claude.** console.anthropic.com → Billing → API Keys. Put `ANTHROPIC_API_KEY=...` in `.env.local`. About $2–3 for all the testing.
   - Add the same name and key in **Vercel → Settings → Environment Variables** (tick Sensitive), then **Deployments → ⋯ → Redeploy**.
2. **Check the AI works:** `npm run dev`, play to month 2, and look for cards you have never seen before. Then run `npx tsx scripts/sample-ai.ts` and read the review sheet it writes.
3. **Put the game online** (GitHub + Vercel, steps in `DEPLOY.md`), with the key and the feedback form link set in Vercel.
4. **Send the link to 10 people who have not played before**, and ask each to fill the form.
5. **Record the Loom** (about 4 minutes, script below).
6. **Fill in the feedback log** at the bottom of this file and hand it in with the Loom link.

## Message to send testers (WhatsApp)

> Hey! I made a small game for my AI course: your first year of salary in an Indian city. Takes about 5 minutes on your phone.
> Play: https://salary-survival-azure.vercel.app
> Then please fill this 2-minute form (no email needed): https://docs.google.com/forms/d/e/1FAIpQLSdgazit2DKZgddMdOXunhPGt3qQqR4goHMZ3NHeFqcmZaLFpw/viewform
> Be brutally honest, it helps us a lot. Tip: play at least to month 2, that's when the AI starts aiming cards at your habits 🙂

Send it to people who haven't played before, a few at a time: the free AI tier handles only a few players per minute.

## Loom script (about 4 minutes)

Record the browser in a phone-sized window (390 px wide), with your face in the corner.

| Time | Show | Say (in your own words) |
| --- | --- | --- |
| 0:00–0:20 | Title screen | "Salary Survival is a 12-minute game about your first salary. Two AI agents play against your money habits." |
| 0:20–0:50 | `Doc/component-map.pdf` | "The rule: code decides every rupee, score and strike. The AI only writes words, and code checks everything it writes." Point at steps 4, 7 and 8. |
| 0:50–1:40 | Play month 1 fast: tap a person to walk to them, say yes to Rohan's plans | "In month 1 the cards are hand-written. I'm overspending on purpose, so the agent has a habit to aim at." |
| 1:40–2:40 | **Agent 1, the Event Director.** Month 2's cards | "Code noticed I say yes to everything and picked that as my weak spot. The Director wrote these cards for me; it remembers what I did in month 1." Show `lib/engine/director.ts` (`pickTarget`) for 10 seconds. |
| 2:40–3:20 | **Agent 2, the Coach.** The month-end screen | "The Coach wrote a one-line debrief about my actual choices, and the Source chip shows the RBI or SEBI tip it used." Tap the chip. |
| 3:20–3:50 | `app/api/director/route.ts` | "If the AI breaks a rule, like a number in the text or a cost too high, the reply is retried once, then hand-written cards are used. Money effects are clamped by code." |
| 3:50–4:10 | The review sheet from `sample-ai.ts` | "Before a prompt goes live, our team reads a sample of what it writes. That's our human review gate." Only say this if you've actually read the sheet. |

**If the AI fails during recording:** the game silently uses hand-written cards. Restart the take; don't present hand-written cards as AI-written.

## Feedback form (Google Forms, about 2 minutes to fill)

**Fastest:** `scripts/make-feedback-form.gs` builds this whole form and a responses sheet for you (open script.google.com → New project → paste → Run; instructions are at the top of the file). Or create it by hand at forms.google.com with "Collect email addresses" off. Then add the form link in Vercel as `NEXT_PUBLIC_FEEDBACK_URL`, so the game's end screen shows a feedback button.

1. Your first name (short answer)
2. Had you played Salary Survival before today? (Yes / No) *keeps the 10 "new"*
3. Phone or laptop? (Phone / Laptop)
4. How far did you get? (Quit in month 1 / Months 2–3 / Finished Level 1 / Lost the run)
5. How fun was it? (1–5)
6. Did month 2's cards feel aimed at your habits? (Yes / A bit / No)
7. Did the coach's month-end line make sense? (Yes / Partly / No)
8. What confused you or felt broken? (paragraph)
9. What one thing would make it better? (paragraph)
10. Would you play again? (1–5)

## Feedback log (what you hand in)

Answers copied from the form's responses sheet (10 responses, 20 Dec 2026). "Our fix" is what we changed because of it. Blank form answers are shown as "—".

| # | Tester | Device | Got to | Fun (1–5) | Cards aimed at habits? | Coach made sense? | Play again (1–5) | Main issue (their words) | Our fix |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | Atharva | Phone | Lost (3 strikes) | 5 | — | — | 5 | — (lost to strikes) | Rules for strikes now explained on the start screen; scam now shows a lesson |
| 2 | Harshitaa | Phone | Months 2–3 | 5 | Didn't notice | No | 3 | "Every thing good" | Coach no longer repeats one line; calls out overspending honestly |
| 3 | Tanish | Phone | Months 2–3 | 4 | Yes | Partly | 4 | — | Coach lines varied and tied to what you actually did |
| 4 | Bhavya | Phone | Quit in month 1 | 2 | A bit | Partly | 3 | — (quit early) | Tap a goal to walk there; Relaxed mode (no timer) for a gentler start |
| 5 | Anam | Phone | Months 2–3 | 3 | A bit | — | 3 | — | Clearer jars, score and strike rules up front |
| 6 | Devansh | Phone | Won Level 1 | 5 | A bit | Yes | 5 | "Graphics" (one thing to improve) | Calm blue sky (no white glare), traffic from one depot on a loop |
| 7 | Adnaan | Phone | Won Level 1 | 5 | Didn't notice | Partly | 5 | "Too many buildings… hard to navigate through the city" | Tap a goal to auto-walk with route finding round obstacles |
| 8 | Kethan | Laptop | Months 2–3 | 5 | A bit | Partly | 5 | "No" | — |
| 9 | Priyanka | Laptop | Quit in month 1 | 5 | Didn't notice | Partly | 4 | "None" | Tap a goal to walk there (less time walking in month 1) |
| 10 | Harsh | Phone | Months 2–3 | 5 | Yes | No | 4 | — | Coach: honest about overspending, varied lines |

**Summary numbers:** average fun **4.4 / 5**, average play-again **4.1 / 5**. 8 of 10 played on a phone. 2 won Level 1, 1 lost on strikes, 5 reached months 2–3, 2 quit in month 1.

**What we learned:**
1. **Players enjoyed it but didn't feel the AI.** Only 2 of 10 clearly felt month 2's cards were aimed at their habits (3 "didn't notice"). The Director works in code, but the player can't see it. Next step: show a short line on the card, e.g. "Because you said yes to everything last month…".
2. **The coach half-lands.** 7 of the 8 who answered said "Partly" or "No". It repeated the same line and praised a month where the player overspent. We fixed both: lines now vary, and overspending past the Wants jar is called out.
3. **Moving around the city was the main pain.** The only concrete complaint (Adnaan) was navigation, and the 2 players who quit did so in month 1. We added tap-a-goal auto-walking with route finding round lamp posts, benches and cars.
4. **Testers wrote very little.** Most text boxes were blank or "none". Next round we'll ask one specific question ("Which moment confused you?") instead of open boxes.

## Expert review (mentor / AI review — NOT one of the 10 testers)

This review came from a reviewer who did not play as a tester. It is kept separate from the feedback log above.

| # | Point raised | What we did | Status |
|---|---|---|---|
| 1 | Explain the five jars before allocating | Start screen now names each jar and its purpose; budget screen adds a suggested split | Done (commit 5620261) |
| 2 | Explain the 700-point target | Start screen explains the 300–900 Money Health Score and what it measures | Done |
| 3 | Explain strikes before the game starts | Start screen lists what counts as a strike and that three ends the run | Done |
| 4 | 10-second timer rewards reflexes, not thinking | Added **Relaxed mode** in Settings: no card timer | Done |
| 5 | Make consequences of decisions visible | Already shown: each card lists the cost of yes and no | Already built |
| 6 | Say what each month teaches | Coach line at month end, with an RBI/SEBI source chip | Partly built |
| 7 | Month-end breakdown of where money went | Meters animate at month end; no itemised list yet | Planned |
| 8 | Difficulty levels / city-based scenarios | Out of scope for this sprint | Later |
| 9 | Final financial health report | Level-end screen shows score and stars only | Planned |
| 10 | Burnout and scams shouldn't equal missed payments as strikes; teach recovery | Design decision for the team | Under discussion |
