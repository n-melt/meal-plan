# Meal Planner v4.5.6 — Supabase authentication patch

Based on the supplied v4.5.5 delta ZIP. Apply these files on top of the complete v4.5.5 project; this is not a full project. Keep all existing files and directories not listed below.

## 1. Copy the changed files

```text
meal-plan/
├── index.html                       REPLACE
├── styles.css                       UNCHANGED
├── js/
│   ├── accounts.js                  KEEP (legacy migration only)
│   ├── app.js                       REPLACE (generated browser bundle)
│   ├── display.js                   REPLACE
│   ├── preferences.js               REPLACE
│   ├── supabase-auth.js              ADD
│   ├── supabase-config.js            ADD
│   └── ...                          KEEP all other existing files
├── tools/
│   └── build_browser_bundle.py      REPLACE (for future builds)
├── tests/
│   ├── accounts-455.test.js         KEEP
│   └── supabase-auth-456.test.js     ADD
├── data/                            UNCHANGED
└── assets/                          UNCHANGED
```

The original index embeds the application bundle, stylesheet, and recipe data. This patch preserves that structure and updates both the inline bundle and js/app.js. No bundling step is needed to deploy this patch. The updated generator assumes the rest of the complete project is present, just as before.

## 2. Enter the Supabase Project URL

Open the Supabase project's Connect dialog, copy the Project URL (for example `https://<project-ref>.supabase.co`), and replace `https://YOUR_PROJECT_REF.supabase.co` in **js/supabase-config.js**. The publishable key supplied by the owner and the GitHub Pages site URL are already present. Do not include a secret key or database password. The GitHub Pages URL is the Site URL, not the Supabase Project URL.

## 3. Configure Supabase Auth

- Allow new users to sign up: ON.
- Email provider: ON (used internally, no email requested from users).
- Confirm email: OFF (required for this username-only approach).
- Anonymous sign-ins: ON.
- Minimum password length: 6 (Supabase's documented minimum; the requested five-character minimum is not implemented).
- Password character requirements: none, if length alone is intended.
- Site URL: `https://n-melt.github.io/meal-plan/`.
- Redirect URL: `https://n-melt.github.io/meal-plan/`.

The username is normalized case-insensitively, hashed into a stable email-format identifier, and stored as display metadata. The alias domain is `n-melt.github.io`, derived from the site hostname. It is not a mailbox. Supabase does not support username/password natively; this approach must be tested on the hosted project, as its email validation may reject synthetic identifiers. Do not send password reset or confirmation emails to these aliases. If the hosted service rejects the domain, configure a suitable domain under your control before creating real users. Changing the alias domain or normalization after account creation changes the sign-in identifier. There is no email-based recovery; administrative password reset is required. Passwords are sent unchanged over HTTPS to Supabase and are not saved by this code.

## 4. Deploy and test

Commit the patch to the existing GitHub Pages repository and publish as before. Supabase's separate GitHub repository integration is not required for this Auth flow. Test a disposable account first:

1. Open the site in a fresh browser session. The login screen must appear before the welcome screen.
2. Sign up with a unique username and a six-character (or longer) password. Verify the display name and user record in Supabase Authentication > Users.
3. Sign out; log back in using a different capitalization of the username. Try an incorrect password, and try registering the same username twice.
4. Check Remember me, close and reopen the browser, and verify that the session normally restores. Sign out and repeat without Remember me; a reload in the same tab should restore the session, but opening a fresh tab/browser session should require login. Browser session-restore features can preserve sessionStorage.
5. Continue as guest. Browse and modify the planner, then reload. Verify that the login screen returns and guest changes are not restored.
6. If you have a v4.5.5 local account, select it explicitly in the import menu when signing up or signing in with its original username and password. Existing local data is copied into the Supabase user ID's local data namespace, without deleting old data or overwriting existing target records. Old local passwords/hashes are not uploaded. Earlier non-account profiles retain the original first-import-only shared-plan rule.

## Scope and limitations

- Authentication is now Supabase-based. Registered planner preferences, favorites, shopping lists, and edits are still stored locally, keyed by Supabase user ID. They are **not synchronized across browsers or devices** yet. No custom database tables or RLS policies are required for this auth-only patch.
- Guest tokens and planner changes are held in memory; page reload or logout discards them. Supabase still creates an anonymous user record on the server; it does not automatically delete that record. Consider CAPTCHA and periodic cleanup if public guest traffic becomes significant.
- GitHub Pages serves public static assets; the login gate is a UI feature, not a private file-access boundary. Internet access is required for authentication and the pinned Supabase SDK (2.120.1).
- Browser-backed session storage is per origin. Remembered sign-in is shared across tabs; starting another remembered account on the same browser can replace it.
- All 6 new Node unit tests passed with a mocked Supabase SDK; generated JavaScript passed syntax checks. Browser navigation in the test environment was blocked, and the live project was not tested (Project URL missing). The user should perform the above acceptance tests before rollout.

Run tests from the complete project with Node.js 22 or later:

```sh
node --test tests/supabase-auth-456.test.js
```

Official references:
- https://supabase.com/docs/guides/auth/passwords
- https://supabase.com/docs/guides/auth/auth-anonymous
- https://supabase.com/docs/guides/auth/general-configuration
- https://supabase.com/docs/reference/javascript/initializing
- https://github.com/supabase/supabase/blob/master/apps/ui-library/supabase/config.toml
