# Put the game online (about 15 minutes, free, no API key needed)

You sign in to each site yourself. Nothing here costs money. Without an AI key, the game runs on the hand-written cards and the rule-based coach.

## 1. GitHub (Milestone 3 needs the repo)

The simplest route is **GitHub Desktop** (no command line):

1. Install GitHub Desktop from https://desktop.github.com and sign in (create a free GitHub account if needed).
2. **File → Add local repository →** choose the `Salary Survival` folder. It will say "not a Git repository": click **create a repository** there. Keep the name `salary-survival`, Git ignore "None" (the project already has a `.gitignore`).
3. Write a summary such as "Level 1 playable" and click **Commit to main**.
4. Click **Publish repository**. Untick "Keep this code private" if Mesa needs to see it, then **Publish**.

Check on github.com that you do **not** see `node_modules`, `.next` or any `.env.local` file in the repo.

## 2. Vercel (the live link)

1. Go to https://vercel.com, **Sign up with GitHub**, pick the free Hobby plan.
2. **Add New → Project →** import `salary-survival`. Leave every setting as it is and click **Deploy**.
3. After about 2 minutes you get a link like `salary-survival.vercel.app`. Open it on your phone.

Every later push to GitHub (GitHub Desktop: **Commit**, then **Push origin**) updates the live site by itself.

## 3. Tester proof (5+ players)

1. Make a Google Form (forms.google.com) with three questions: "Did you finish Level 1?", "What was confusing?", "Would you play again? (1–5)". Copy its share link.
2. In Vercel: **Project → Settings → Environment Variables →** add `NEXT_PUBLIC_FEEDBACK_URL` = the form link, then **Deployments → ⋯ → Redeploy**. The end screen now shows a feedback button.
3. Send the Vercel link to 5+ people. Proof that counts: the form responses, plus a screenshot or screen recording of at least one person playing.

## 4. Turning the AI on later

When you get a key (Mesa's, or your own), add `ANTHROPIC_API_KEY` in **Vercel → Settings → Environment Variables** (never in code, never with `NEXT_PUBLIC_`), then redeploy. For local play, put the same line in `.env.local`.
