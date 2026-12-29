# MyLifeIndex

[Open MyLifeIndex](https://my-life-index-eight.vercel.app/)

MyLifeIndex helps you track how your well-being changes from month to month. A 12-question check-in turns your answers into a six-sided chart. You can compare past months, look at one area of life in more detail, and keep a separate log of daily activities.

## Try your first check-in

- **To explore without an account**, select **Try the check-in**. You can review your answers and see your score. Practice answers disappear when you reload, leave the profile, or sign in.
- **To keep a history**, select **Login** before you start. New users can choose **Sign up** and verify their email with the code they receive.

Once signed in, choose **Start monthly check-in**. Answer two questions per area, review all 12 answers, then select **Save check-in**. You can correct your answers until the end of the calendar month in Stockholm time. Earlier months are read-only.

## Read your well-being profile

Each point on the hexagon represents the average of two answers, both rated from 0 to 10. The farther a point sits from the center, the higher the score for that area.

For example, these answers would produce an overall score of **7.3 out of 10**.

| Area of life | Answers | Score |
| --- | ---: | ---: |
| Happiness and life satisfaction | 7 and 9 | 8.0 |
| Mental and physical health | 7 and 5 | 6.0 |
| Meaning and purpose | 8 and 9 | 8.5 |
| Character and virtue | 8 and 6 | 7.0 |
| Close social relationships | 9 and 7 | 8.0 |
| Financial and material stability | 6 and 7 | 6.5 |

The 12 answers add up to **88 out of 120**. MyLifeIndex divides the total by 12 and rounds the result to one decimal place for display. On the two questions about financial worries, a higher number means you worry less often.

In **Monthly history**, choose a month to view its hexagon or select one area to compare across months. Only completed check-ins appear. Skipped months are omitted. An answer of zero counts toward your score.

## Log daily activities

Select **Add daily activity** on your profile or open [Daily logs](https://my-life-index-eight.vercel.app/#/daily-logs) from the menu. Enter the activity name, activity duration, study time, and screen time. After you save, you’ll see how many experience points (XP) you earned. You can revisit each entry under **Previous logs**.

**Only your monthly answers affect your flourishing score.** Daily logs and XP are tracked separately.

## Run locally

The app uses React, TypeScript, and Vite. Vite serves the same [API handler](api/mli.ts) locally that Vercel runs in production. Neon Auth manages sign-in, and PostgreSQL row-level security limits each account to its own check-ins and daily logs.

Use Node.js 22.17 or newer. From the repository root, install the dependencies with `npm ci`.

**Local development uses the production database by default.** To use the separate test database, add this line to `.env.local` before starting Vite.

```dotenv
MLI_NEON_BRANCH=preview
```

Run `npm run dev` and open [localhost:5173](http://localhost:5173/). Use a test account and sample answers on the preview branch. See the [Neon setup guide](neon/README.md) for database configuration, deployment, and privacy tests.

Run `npm test` for scoring and API tests, `npm run lint` for lint checks, and `npm run build` for type checking and the production build.

## About the measure

MyLifeIndex uses the [Secure Flourish measure from the Human Flourishing Program at Harvard University](https://hfh.fas.harvard.edu/measuring-flourishing) under [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/). The app presents it as a monthly check-in with shortened scale labels and a hexagon chart for personal reflection. See Harvard’s [guidance on commercial use](https://hfh.fas.harvard.edu/contact).

VanderWeele, T. J. (2017). [On the promotion of human flourishing](https://doi.org/10.1073/pnas.1702996114). *Proceedings of the National Academy of Sciences*, 114(31), 8148–8156.
