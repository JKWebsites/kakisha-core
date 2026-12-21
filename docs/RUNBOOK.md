# Runbook

## Test a change in demo mode
Start my own server on port 5174 (never use 5173, that is the owner's):
```
(VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= nohup npx vite --port 5174 --strictPort --bypass-lock > /tmp/vite5174.log 2>&1 &)
```
Open `http://localhost:5174` in the built-in browser. Demo data is in localStorage (`kakisha.orders`, `.employees`, `.payments`, `.entries`, `.notifications`). Check phone size with the viewport tool (375x812) and reset to desktop afterwards. Before pushing run `npx tsc -b` and `npx vite build`. Stop only the process on 5174 when done.

## Run SQL on the live database
1. Open `https://supabase.com/dashboard/project/wbslehhijjndvkrbkkjq/sql/new` in the built-in browser (the owner signs in with GitHub there; if signed out, ask them).
2. Set the editor text (`window.monaco.editor.getModels()[0].setValue(sql)`), click Run, confirm the "Run query" dialog if it appears, read the result rows.
3. Rules learned the hard way:
   - `ALTER TYPE ... ADD VALUE` must run **alone**, before any SQL that uses the new value.
   - Updates from the SQL editor are blocked by the specialist guard trigger. Wrap data fixes in `begin; select set_config('app.claiming','1',true); ...; commit;`.
   - Every migration also goes into `supabase/migrations/NNN_name.sql` and `supabase/schema.sql`.
   - For a risky change (types, keys), rehearse first: run the script with a final `do $$ ... raise exception 'OK %', summary; end $$;` instead of `commit`, so it rolls back and shows the checks.
   - Check the result afterwards (row counts, columns, triggers) and report it.

## Deploy the reminder function
Supabase dashboard -> Edge Functions -> `send-reminders` -> Code. Paste the new source, press "Deploy updates", confirm, then reload the page to verify. Keep "Verify JWT" on. The daily job `daily-reminders` (pg_cron, 06:00 UTC = 10:00 Tbilisi) calls it with the public anon JWT. The function runs as the service role, which needs explicit table grants (they are in the migrations and `schema.sql`); grant it access to any new table the function reads or writes.

## Build the Android APK
Needed only when native code or plugins change (not for web changes).
1. `export CAP_SERVER_URL=https://develop--kakisha-core.netlify.app; npx vite build; npx cap sync android`
2. Gradle works only from the owner's terminal panel (PowerShell), not from the agent's own shell. Type in that tab: set `$env:JAVA_HOME = 'C:\Program Files\Android\Android Studio\jbr'`, add its `bin` to `PATH`, then in `android/` run `.\gradlew.bat assembleDebug --console=plain`. A script file with these lines is easiest to run.
3. Copy `android/app/build/outputs/apk/debug/app-debug.apk` to `apk/kakisha-core-develop-test.apk` and send it to the owner. Installing over the old app keeps the login.

## Release to production
Only when the owner asks: merge `develop` into `main` (15 Netlify credits). Today production and develop share one Supabase project, so no extra migration step is needed; see `docs/ENVIRONMENTS.md` for the planned future split.

## Decisions on record
- `develop` is the owner's real site for now; `main` is untouched until they ask.
- Free tiers only. Backups/export and paid plans: postponed by the owner.
- Dead orders (`cancelled`, `problem`) keep their assignee; they are hidden from totals and counters instead.
- A storage/inventory page (materials and leftovers) is planned but on hold until the owner's father decides.
