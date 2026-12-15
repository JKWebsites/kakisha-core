# Environments

| | Develop | Production |
|---|---|---|
| Git branch | `develop` | `main` |
| Supabase project | `kakisha-core` (the original, holds the test data) | a separate project, starts empty |
| Netlify | branch deploy of `develop` | production deploy of `main` |
| `VITE_APP_ENV` | `develop` (shows a pink DEV banner and `[DEV]` in the tab title) | `production` |

Work happens on `develop`. To release, merge `develop` into `main` and apply any new
`supabase/migrations/*.sql` to the production project (SQL Editor) **before** the deploy goes live.

## One-time: production Supabase project
1. supabase.com -> New project (name e.g. `kakisha-core-production`, free plan, pick a region near the users).
2. SQL Editor -> run `supabase/schema.sql` once on the empty project.
3. Authentication -> Users -> Add user (tick *Auto Confirm User*) for each real person, then set
   roles with `supabase/create-user.sql` (see the comments in that file) or the update statement at the bottom of `schema.sql`.
4. Authentication -> URL Configuration -> Site URL = the production Netlify URL.

## One-time: Netlify
1. Add new site -> import `JKWebsites/kakisha-core`, production branch `main` (build settings come from `netlify.toml`).
2. Site configuration -> Environment variables, add each variable twice with different scopes:
   - `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (publishable key only, never the secret key)
     - scope **Production** -> the production project's values
     - scope **Branch deploys** (and Deploy previews) -> the develop project's values
3. Authentication -> URL Configuration in the **develop** project: add the branch-deploy URL
   (`https://develop--<site-name>.netlify.app`) to Redirect URLs.

## Rules of thumb
- Never put production keys in `.env.local`; local work always talks to develop.
- Never copy develop data into production; production users are created fresh.
- Schema changes: write a numbered file in `supabase/migrations/`, run it on develop first,
  test, then run the same file on production at release time.
