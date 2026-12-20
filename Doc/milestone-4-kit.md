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

Copy the answers from the form's Responses tab. "Our fix" is what we changed, or will change, because of it.

| # | Tester | Device | Got to | Fun (1–5) | Main issue | Our fix |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | | | | | | |
| 2 | | | | | | |
| 3 | | | | | | |
| 4 | | | | | | |
| 5 | | | | | | |
| 6 | | | | | | |
| 7 | | | | | | |
| 8 | | | | | | |
| 9 | | | | | | |
| 10 | | | | | | |

**What we learned:** three lines summarising the patterns, for example "4 of 10 didn't notice the timer".
