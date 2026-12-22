# Kakisha Core

Internal order-management web app (React + Supabase, Georgian UI) for a door and gate workshop, also shipped as an Android app (Capacitor wrapper that loads the live site). Read `docs/ARCHITECTURE.md` for the data model and money logic, and `docs/RUNBOOK.md` for how to test, run SQL, build the APK and deploy.

## Owner's rules (always)
- **Everything must be free.** Free tiers only (Supabase Free, Netlify Free, Firebase Spark). Never suggest a paid plan. Backups/export and paid plans are postponed by the owner: do not bring them up.
- **UI text is Georgian.** Strings live in `src/lib/strings.ts`. Talk to the owner in English.
- **No prefilled amounts.** Money and number inputs start empty (use `NumberInput`). Never pre-fill a "whole remaining sum".
- **Test in demo mode before pushing**, at phone size too (see runbook). Say plainly what was and was not tested (for example "not tried on a real phone").

## Git and release
- Work and push on **`develop`**. **Merge to `main` only when the owner asks.** A production deploy costs 15 of 300 monthly Netlify credits; branch deploys are free.
- Today `develop` is the real site: the Android app (`apk/kakisha-core-develop-test.apk`) loads the develop site, and **production and develop share one Supabase project** (so `docs/ENVIRONMENTS.md` describes the future split, not today). A bad change reaches the father's phone at once.
- Commit messages end with the `Co-Authored-By` line the harness gives. Use the GitHub identity `kobakoba7770`, never a work identity.
- A hook (`.claude/hooks/kit-check.mjs`) blocks `git push` when code changed but this kit did not. Update `CLAUDE.md` / `docs/` in the same push, or add a commit with the line `Kit: no-update-needed` when nothing in the kit is affected.

## Database changes
- Shared live database: **apply the migration to Supabase before or with the push**, and tell the owner when live data changes (backfills, test data).
- Add a numbered file in `supabase/migrations/` and append the same SQL to `supabase/schema.sql` (it is an append-only history; the latest definition of a function wins).
- Specialists are restricted by trigger/guard functions. A new column or status must be added to those guards, or specialists can edit it.

## Safety
- Never handle, print or store secrets: Firebase key, Supabase secret/service keys, passwords. The owner pastes secrets into Supabase themselves. The anon/publishable key is the only key that may appear in client config.
- Keep the owner's email and personal details out of any external request.
- Do not switch off the edge function's "Verify JWT"; the cron job uses the public anon JWT.
- Do not touch the owner's dev server on port 5173. Stop only processes you started (the demo server uses port 5174).

## Code conventions
- Money is per currency (GEL, USD, EUR); never add different currencies together.
- "Dead" orders (`cancelled`, `problem`, see `isDead` in `src/types.ts`) are excluded from expected income, expenses, salary, counters, reminders and the kanban board. Any new total must decide how it treats them.
- Capital and debt data (`capital_entries`, `debts`, `debt_entries`) is manager-only; keep new money pages behind `isManager` and RLS, and keep specialists out of the Employees and Capital pages.
- Dialogs use `Modal` / `ConfirmDialog` from `src/components/ui.tsx`; they register with `src/lib/backLayer.ts` so the Android back button closes them. New overlays must do the same.
- Keep code comments short.
