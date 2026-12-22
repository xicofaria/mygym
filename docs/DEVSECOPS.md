# DevSecOps pipeline

The repository uses blocking GitHub Actions checks to keep product quality and
security controls in the same delivery path.

## CI controls

`CI` runs on pull requests and pushes to `main`:

- published migrations unchanged (pull requests only);
- workflow files checked with actionlint;
- release notes present for the version in `package.json`;
- ESLint;
- TypeScript typechecking;
- unit tests;
- a production Next.js build;
- the Playwright suite in three parallel parts, and the main flows on an emulated
  iPhone, each with its own build and isolated SQLite database.
  `End-to-end workout flow` passes only when all of them do.

A new push cancels the running CI of a pull request, never that of `main`.

## Releases and production checks

`Release` runs after `CI` succeeds on `main`. It waits for the Vercel production
deployment of that commit and checks that the live app answers. If the version in
`package.json` has no release yet, it creates the tag and the GitHub release from
its `CHANGELOG.md` section. It is the only workflow with `contents: write` and
installs no dependencies. It reports a broken deployment but does not roll it
back: use Vercel Instant Rollback. A plain `git revert` of a commit with
migrations fails to build, because the ledger would have unknown entries.
See [how to publish a version](../CONTRIBUTING.md#versões).

`Production check` runs the same live check every day. It opens public pages
only, with no account and no secrets.

## Security controls

`Security` runs on pull requests, pushes to `main`, and every Monday:

- CodeQL with the `security-extended` query suite;
- dependency review, blocking newly introduced vulnerabilities of moderate
  severity or higher;
- Gitleaks over complete Git history;
- `npm audit` for high or critical production dependency vulnerabilities.

All third-party actions are pinned to immutable commit SHAs. The Playwright image
of the browser tests is pinned to a digest: update it by hand with `@playwright/test`,
because Dependabot does not. Dependabot checks
both npm and GitHub Actions dependencies weekly.

## Database schema delivery

After a production Vercel build compiles successfully, its npm `postbuild`
verifies the Drizzle migration ledger and applies pending versioned migrations
before Vercel can activate that build. The runner accepts only an empty,
recognised legacy, or current schema, checks foreign keys and indexes after the
transaction, and exits non-zero on any mismatch. The guard requires Vercel's
production markers and a `libsql://` URL; preview and ordinary `npm run build`
runs skip it.

This guarantee requires **Automatically expose System Environment Variables**
to stay enabled in Vercel and the package build command (`npm run build`) not to
be overridden. Treat a local `vercel build --prod` as a real production
operation because it can receive those production markers and credentials.

`Database schema` is a manual recovery workflow restricted to `main` and the
GitHub `production` environment. Its database secrets are exposed only to the
validation and migration steps, not dependency installation. Both paths use
the same migration runner. Back up production before introducing a migration
that rewrites or removes data (`turso db shell <db> .dump > backup.sql`).

## Recommended branch protection

After the workflows have run once on `main`, configure the branch ruleset to:

1. require a pull request before merging;
2. require the `Lint, types, tests and build`, `End-to-end workout flow`,
   `CodeQL`, `Dependency review`, `Secret scan`, and
   `Production dependency audit` checks;
3. require branches to be up to date;
4. block force pushes and branch deletion;
5. require code-owner review when a second maintainer is added.

Repository settings are intentionally not changed by the workflow itself.

## Runtime controls in the application

`next.config.ts` sets `X-Content-Type-Options`, `X-Frame-Options`,
`Referrer-Policy`, `Permissions-Policy` and HSTS on every route.

The Content-Security-Policy is separate because it is nonce-based, and a nonce
has to be minted per request: `src/proxy.ts` generates one, puts it on the
request so Next can stamp it onto the scripts it emits during SSR, and sets the
matching header on the response. `script-src` therefore needs no
`'unsafe-inline'` — it is `'nonce-…' 'strict-dynamic'`, so an injected script
without the nonce does not execute.

Two consequences worth knowing before changing this:

- **Every HTML route must render dynamically.** A prerendered page has no
  nonce, so its scripts would all be blocked. `src/app/not-found.tsx` calls
  `connection()` for this reason; any new statically rendered page needs the
  same treatment.
- **`style-src` keeps `'unsafe-inline'`.** A nonce only whitelists `<style>`
  elements, never `style="…"` attributes, and Recharts styles its SVG that way.
  `style-src-attr` would be the surgical fix but Safari support is patchy, and
  this is a phone-first PWA.

## Offline boundary

`public/sw.js` caches only the public `/offline` response and immutable
`/_next/static/` assets. It deliberately bypasses authenticated HTML, RSC/API
responses, Server Actions, non-GET requests and cross-origin resources. Do not
expand that cache to user-specific pages: multiple accounts can use the same installed
PWA and a shared HTML cache would leak one person's history to the other.

At install the worker also stores the immutable scripts and styles that the
`/offline` HTML references, so the page can read local drafts without a network.
It is public and has no session, so it lists them (kind and date only, no
contents or links) solely for the account in `gym-tracker:draft-owner`
(`src/lib/draft-owner.ts`): written by the protected layout, removed when
`/login` renders, i.e. after sign-out, account deletion or an expired session.
Without that marker nothing is listed; other accounts' drafts are never read.

Workout and body-measurement forms persist drafts in device-local storage. A
draft is convenience recovery, not a confirmed write: it only becomes part of
the database after the authenticated Server Action succeeds.

Worker updates wait for an explicit Atualizar agora confirmation. Mais tarde
keeps the current document; activation by another tab never forces its reload.
Known pending form operations block the update action. Unsaved food data still
has no persistent draft: the confirmation warns about reload and its native
beforeunload guard remains active. This does not add private HTML caching or
offline editing after navigation/reload.

## Production controls outside GitHub

The deployment platform should provide:

- rate limiting or a firewall rule for `/login`;
- separate preview and production secrets;
- Turso backup/restore procedures;
- deployment protection so only a green commit can reach production.

The backup and recovery procedure, including a local integrity-checking restore,
is documented in [`BACKUP_RESTORE.md`](BACKUP_RESTORE.md).
