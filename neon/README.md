# MyLifeIndex on Neon Free

This branch starts with empty account and log tables. The files under `supabase/` document the old deployment and are not executed. There is no import, dual write, or connection to Supabase.

## Running the app

Use Node 22.17 or newer. Run `npm ci`, then `npm run dev` and open http://localhost:5173/. Use **Sign up**, choose a new password and enter the code sent to your inbox. The old Supabase session and password do not sign you in here.

The Vite server and Vercel both serve `POST /api/mli`. A static copy of `dist/` alone cannot serve the API. The handler uses Neon Auth and the Data API over HTTPS. Only the two public service addresses per branch are needed. Do not put an owner connection string, a service key or a password in Vite variables.

## Environments

- Local development and Vercel production use the production branch by default. To work with the test database locally, put `MLI_NEON_BRANCH=preview` in `.env.local` and restart Vite.
- Vercel previews use the separate `neon-free-test` database branch when `VERCEL_ENV=preview`. Use the stable branch URL for authentication. Add exact HTTPS origins under Neon Auth trusted domains for the matching branch before using a new host.
- The two environments have separate accounts. Keep real personal entries on the production branch. Test accounts do not move across.
- The project uses shared email delivery and one-time verification codes. Configure a dedicated email provider before public rollout. Idle compute can wake on demand within the Free plan limits.

## Database

The configured databases already have `schema.sql`. Only run it once on a new, empty branch with Managed Better Auth, required email verification by code, and Data API enabled for public without automatic grants. Refresh the Data API schema cache after applying it. Database ownership and XP values are assigned in Postgres. Dates follow Europe/Stockholm.

## Monthly check-in

Apply `flourishing.sql` once after `schema.sql` on each target database before deploying this feature. Refresh the Data API schema cache. No changes to existing profile or daily log rows are needed. Run `test-flourishing.sql` with two fresh test UUIDs on a disposable branch to check grants, ownership, answer validation, uniqueness and past-month protection. It rolls back all fixtures.

The profile offers a check-in after sign-in. Guests can try it entirely in memory. An explicit save stores 12 integer responses in published order, associated with the verified account and calendar month in Europe/Stockholm. The current month can be corrected. Revision checks detect stale edits. Past months are read-only, and skipped months stay absent. Account deletion cascades to the assessments.

Each adjacent pair contributes its mean to one hexagon axis. The overall score is the sum of all 12 answers divided by 12, rounded only for display. The raw total ranges from 0 to 120. The two worry items already score less frequent worry higher. Neither XP nor activity data enters the calculation.

The [Secure Flourish measure from the Human Flourishing Program at Harvard University](https://hfh.fas.harvard.edu/measuring-flourishing) is used under [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/). My Life Index uses a monthly schedule, a six-step layout, shortened scale labels and a radar chart. [Commercial use requires permission](https://hfh.fas.harvard.edu/contact).

VanderWeele, T. J. (2017). [On the promotion of human flourishing](https://doi.org/10.1073/pnas.1702996114). Proceedings of the National Academy of Sciences, 114(31), 8148–8156.

## Verification

Run `npm run build`, `npm run lint` and `npm test`. The API tests mock upstream HTTP responses. The SQL test is separate. Use only a disposable database branch with two throwaway Auth users, substitute their UUIDs in `test-privacy.sql` and run the entire script as owner. The transaction rolls back its writes.

For a real browser check, register a test account, verify its code, save an activity, reload, sign out, then sign in again. Confirm another account cannot see the activity. Test the final production origin independently before launch.
