# How to publish premium window data

The 10-day and All Time artefacts, and the full meta share movement of the 20-day and 30-day artefacts, are the paid part of the site. They are not committed to the repository and they are not served from Hosting. The refresh writes them to `analysis/out/premium/`, the refresh job uploads them to Firestore at step 10, and the app reads them back only for signed-in users who hold an entitlement. Premium time is granted by tips through [Ko-fi](https://ko-fi.com/dalin) or by hand with the Admin SDK. This guide covers the order of work, the one-off set-up, granting access, and rollback. The manual commands below remain for recovery when the job has already run.

## What lives where

| Data | Location | Who can read it |
| --- | --- | --- |
| `best-decks-{20d,30d}`, `best-decks.json`, `card-scores.json`, `card-scores-20d.json`, `historical-trends.json`, `historical-trends-20d.json` | `public/data/`, committed | Everyone |
| `matchup-data-{20d,30d}` and the un-suffixed `matchup-data.json`, with every deck's rows | `public/data/`, committed | Everyone |
| `meta-share-{20d,30d}` and the un-suffixed `meta-share.json`, trimmed to the free tier | `public/data/`, committed | Everyone |
| The full `meta-share-{20d,30d}` | `analysis/out/premium/`, gitignored, then Firestore | Signed-in users with an active entitlement |
| `best-decks-{10d,all}`, `matchup-data-{10d,all}`, `meta-share-{10d,all}`, `card-scores-{10d,all}`, `historical-trends-{10d,all}` | `analysis/out/premium/`, gitignored, then Firestore | Signed-in users with an active entitlement |
| `data-version.json` | `public/data/`, committed | Everyone |
| `entitlements/{uid}` | Firestore, written by trusted server tools | Only the signed-in user it belongs to |
| `premiumCodes/{code}` | Firestore, created by the signed-in user | Only the signed-in user it belongs to |

`data-version.json` holds `{ "premium": "<16 hex characters>" }`, the first 16 characters of a SHA-256 over the length-prefixed names and contents of the twelve premium artefacts. The publisher recomputes that value before uploading and refuses a mismatch. The refresh rewrites it whenever the premium files change. The app reads it to find the matching documents, and CI uses it to confirm that the upload happened

Firestore holds one document per version at `premiumData/{version}`, with `createdAt` and the SHA-256 of every artefact, and one document per artefact at `premiumData/{version}/artefacts/{name}` with the JSON text as `payload` and its `sha256`. The client checks the hash before it parses anything

## What the free tier gets

Every deck's strengths and weaknesses are free in the 20-day and 30-day windows. Meta share movement is free for the top 10 decks of those windows. The ten are the first ten of that window's `best-decks` ranked by Power Score, the same ranking the statistics matrix has always used. The code is `freeDeckNames` in `src/app/free-tier.ts`, and the pipeline imports it so the site and the data cannot disagree

For the 20-day and 30-day windows only the meta share file is trimmed at refresh time:

- `matchup-data-{20d,30d}.json` and `matchup-data.json` are not trimmed. Every deck keeps all its rows.
- `meta-share-{20d,30d}.json` and `meta-share.json` keep the full entry for the ten free decks and `{ name, share, windowGames }` for every other deck. The movement fields `sharePrev`, `delta`, `firstSeen` and `isNew` are therefore public only for the free decks.
- `best-decks-{20d,30d}.json` and `best-decks.json` stay whole and public.

The untrimmed meta share files become the premium artefacts `meta-share-20d` and `meta-share-30d`. The 10-day and All Time windows have no public files at all. Matchups for 20d and 30d are read from the public files by everyone, and the 10d and All Time matchups come from the premium artefacts. A premium viewer reads the full meta share artefact for every window; anyone else reads the trimmed public file for 20d and 30d. If a premium read is denied on 20d or 30d, the app falls back to the trimmed public meta share file and stays on that window. A denied read in the 10d or All Time window falls back to the default 30d window

`scripts/__tests__/free-tier-data.test.js` fails when a committed public matchup file lacks rows for a deck, or a public meta share file carries a movement field for a deck outside the free ten

## The order of work for every refresh

The scheduled refresh job (`docs/how-to/running-the-scheduled-refresh.md`) runs these steps for you: starting the refresh, validating it, then `yarn publish:premium --dry-run`, `yarn publish:premium` and `yarn verify:premium`, and it reports the published version in the pull request body. The manual order below is the recovery path: if the job is interrupted, run the steps yourself

1. Run the refresh in `analysis` (`yarn start`). It writes the JSON files atomically, then commits OG images separately. The image commit can fail after JSON publication. In that case the rendered staging directory is kept and the refusal names its exact path; finish the swap before starting another run.
2. Run `yarn validate:refresh`. It reads the 20d and 30d rankings from `public/data/` and the 10d and all rankings from `analysis/out/premium/`.
3. Authenticate once per machine with `gcloud auth application-default login`. The upload uses Application Default Credentials. Never put a key file in the repository and never put credentials in `.env`.
4. Run `yarn publish:premium --dry-run` in `analysis` to see what would be written. The dry run does not contact Firebase.
5. Run `yarn publish:premium`. It checks that the premium files match the committed `data-version.json`, writes artefacts first and the complete version manifest last, then prunes unreferenced versions outside the newest five. It protects the version on canonical `PocketDecks` `main`, the deployed version at `pocketdecks.top`, versions from open pull requests targeting `main` when their version file is readable, and versions on every local or remote `automated/*` ref, including nested branch names. A branch with no version file protects nothing. A branch whose file is not valid JSON or has no valid premium version is skipped with a warning that names the ref, so one broken branch does not stop pruning, but a failure to read a branch from Git stops pruning and its warning names the ref. A missing pull request version file is reported and contributes no protected version. If Git, Hosting or GitHub cannot supply any retention source, the upload can finish and cloud pruning is skipped, and a warning names the source that could not be read, including a missing canonical remote and an unreadable version on canonical `main`.

   Each publisher takes Firestore document `premiumPublishLocks/global` before discovery, before listing existing versions, and holds it until upload, pruning and local snapshot cleanup finish. A crashed publisher can leave the lock in place. Check its host, process ID and acquisition time; confirm no publisher process is still running before deleting the document in the Firebase console. The lock has no expiry because a paused process could resume after a lease was reused

   The deployed `data-version.json` is served with `no-store`, so the deployed version is not read through the 300 s `/data/**` CDN cache. Discovery requests are bounded by a timeout, and a changed pull request list during pagination stops pruning from an incomplete protection set.

   When all retention sources are readable, local version directories keep canonical main, the deployed version, pending pull request versions, automated-branch versions and the newly published version. Unknown entries and loose files remain; only versioned directories are read as baselines. A fresh checkout has no snapshot for the version canonical `main` currently serves, because snapshots are written locally by `publish:premium` and are not committed. That is a normal first publish: `yarn start` logs the missing snapshot and skips only the previous-archetype-count ratio for the 10d and all windows, while 20d and 30d still compare against their committed public baselines; the configured archetype floors still apply. `publish:premium` then writes the snapshot for the new version. A missing `data-version.json` on canonical `main` is also a first publish. A malformed or unreadable committed file is a refusal that names the source and reason; fetch the canonical remote's `main`, or repair `public/data/data-version.json` on `main`, and run again. A refusal also happens when the canonical `main` remote cannot be resolved at all, which means the checkout has no remote pointing at `PocketDecks/pokemon-tcg-pocket-tier-list`.
6. Run `yarn verify:premium`. It exits non-zero unless the version document and all twelve artefacts exist and every stored hash matches its payload.
7. Commit and merge. The merge workflow runs `yarn verify:premium` again before it deploys, so a version that was never uploaded cannot go live.

Upload before you merge. A deployed site that points at a version Firestore does not hold shows the premium windows as unavailable

## Entitlements

An entitlement is the document `entitlements/{uid}`, keyed by the Firebase Authentication uid of the user:

| Field | Type | Meaning |
| --- | --- | --- |
| `premium` | boolean | `true` grants access, `false` withdraws it |
| `source` | string | Free-form label for where the grant came from, such as `manual` |
| `expiresAt` | timestamp, optional | Access ends at this instant; absent or null means no expiry |
| `updatedAt` | timestamp | When the document was last written |
| `email` | string, optional | The account's email in lower case, so the document is easy to recognise in the console. Access does not depend on it |

Only trusted server tools write these documents: the publisher and manual grant command use the Admin SDK, while the Ko-fi Worker uses Firestore REST with an OAuth access token. The security rules deny every client write, and a signed-in user may read only their own document. The app reads that document through `useIsPremium()` and grants access only when it is active. Ko-fi tips grant months through the Worker; an owner can grant or revoke access with `yarn grant:premium`.

Grant and revoke access from `analysis` with `yarn grant:premium`. It uses Application Default Credentials and the project in `.firebaserc`

```
yarn grant:premium --uid <uid> --dry-run
yarn grant:premium --uid <uid>
yarn grant:premium --uid <uid> --until 2027-03-31 --source gift
yarn grant:premium --uid <uid> --revoke
```

- `--uid` is required and is the uid shown for the user in the Firebase console under Authentication.
- `--until YYYY-MM-DD` sets the last day of access, inclusive, in UTC. It must be in the future and before 2100-01-01, because later dates are treated as lifetime access. Leave it out for access with no expiry.
- `--source` labels the grant and defaults to `manual`.
- `--revoke` writes `premium: false` and sets `expiresAt` to null. It cannot be combined with `--until`.
- `--dry-run` prints the document that would be written without contacting Firebase.
- A real write reads the account's email from Firebase Authentication, so the signed-in credentials need permission to read Authentication. It also sets `GOOGLE_CLOUD_QUOTA_PROJECT` to the Firebase project unless you have set that variable yourself, which replaces any quota project stored with your credentials.

A grant merges `premium`, `source`, `expiresAt` and `updatedAt` into the document, plus `email` when the account has one, the same fields the Ko-fi Worker writes, so running it again for the same uid updates the expiry or source and leaves other fields alone. The email is read from the account when the grant is written, and a uid with no account is refused. A revoke leaves the email as it is. Run it with `--dry-run` first when you are unsure of the uid

## First-time set-up

Do these once, in this order

1. The Firestore rules live in `firestore.rules` at the repository root and are referenced from `firebase.json`. They have three blocks: `entitlements/{uid}` (a signed-in user reads only their own document, no client writes), `premiumCodes/{code}` and `premiumData/**`. Premium data is readable only while the caller's entitlement is active: `premium` is `true` and `expiresAt` is absent, null or in the future. An expired or malformed expiry is denied, and there is no `stripeRole` fallback. The file matches the console rules as checked on 11 November 2026.

   `yarn test:rules` runs them against the Firestore emulator. No workflow deploys them. After changing the file, the owner publishes it with `firebase deploy --only firestore:rules` and checks that the 30-day window still loads while signed in. The file also holds the feedback rules, so it is the whole rule set for the project.

   The Admin SDK ignores these rules, so the grant and publish scripts still write. The `premiumCodes` rule lets a signed-in account query and read its own code, and permits the client SDK's `setDoc` only when it creates a correctly shaped code for that same uid. Existing codes cannot be changed or deleted. If a randomly generated code already exists, the attempted overwrite is denied and the client tries another code. Each premium data read evaluates the entitlement lookup, which Firestore bills as one extra document read.
2. Grant yourself access with `yarn grant:premium --uid <your uid>`, then check the 30-day window loads when you are signed in.
3. Bootstrap the first version. `analysis/out/premium/` must hold all twelve files before the first publish: `best-decks-10d`, `best-decks-all`, `card-scores-10d`, `card-scores-all`, `historical-trends-10d`, `historical-trends-all`, `matchup-data-10d`, `matchup-data-all`, `meta-share-10d`, `meta-share-all`, `meta-share-20d` and `meta-share-30d`. A normal `yarn start` run on the current raw store writes all twelve. To reconstruct them from git history when the raw store is unavailable, take the 10d and all rankings, matchups and meta share from the last commit that still carried them under `public/data/`: find it with `git log --oneline -- public/data/best-decks-10d.json` and read each file with `git show <commit>:public/data/best-decks-10d.json`. The full `meta-share-20d` and `meta-share-30d` files come from the commit before free-tier trimming landed: find it with `git log --oneline -- public/data/meta-share-30d.json` and read each file from its parent, for example `git show <parent>:public/data/meta-share-30d.json`. The 10d and all card scores and trends were never committed under `public/data/`, so those four files must come from a pipeline run. Copy the files into `analysis/out/premium/` unchanged, then run the publish and verify steps above. `yarn publish:premium` refuses to start when the twelve files do not hash to the committed `data-version.json`, so a wrong copy is caught before anything is uploaded. Any later refresh regenerates all twelve files.
4. Create the GitHub secret `FIREBASE_PREMIUM_VERIFIER`: the JSON key of a service account whose only role is Cloud Datastore Viewer. Only the merge workflow uses it, so pull request checks need no new secret.

## Ko-fi tips and manual grants

The Ko-fi Worker matches a tip to the signed-in account using the code shown in the Premium popup or the account's verified Google email. Eligible GBP tips grant one calendar month per whole pound, up to 120 months per tip; fractional pounds do not count. GBP £121 or more and other currencies require review and grant no Premium automatically. Later eligible tips extend the existing expiry. The [Ko-fi receiving guide](receive-ko-fi-payments.md) covers Worker setup and how to resolve payments that need manual review. For a gift or another manual grant, use `yarn grant:premium` as described above. Both methods write the same `entitlements/{uid}` document; the browser does not grant access itself.

## Rollback

Each upload is a new version. The newest five stay in Firestore, along with versions referenced by canonical `PocketDecks` `main`, the deployed site and open pull requests targeting `main`. To go back, restore the earlier commit version of `data-version.json`. If that version is still in Firestore, `yarn verify:premium` passes and the site serves it once deployed. If it has been pruned, restore its files into `analysis/out/premium/` and publish again; the version is a hash of the contents, so the same files give the same version

## Troubleshooting

- `the premium files hash to X but data-version.json says Y`: the premium files and the committed version differ. Rerun the refresh; keep both files unchanged.
- `... is N bytes, the limit is 900000`: an artefact is approaching the Firestore document cap of 1 MiB. The largest files today are the two `matchup-data-*` artefacts at about 268 KB each. Trim the artefact or split it before raising the limit.
- A premium user sees the trimmed movement on the 20-day or 30-day window: the read of the full artefact was denied twice, even after a forced token refresh, and the app fell back to the public file. The cause below applies here too.
- A premium user sees the 30-day window after choosing 10d or All Time: the read was denied twice, even after a forced token refresh. Check that `entitlements/{uid}` exists for that uid with `premium: true` and an `expiresAt` that has not passed, and check the console rules.
- `refusing to publish against an unreadable baseline` from `yarn start`, or `refusing to validate against an unreadable baseline` from `yarn validate:refresh`: the premium version committed on canonical `main` could not be read. Fetch the canonical remote's `main`, or repair `public/data/data-version.json` on `main`. `yarn validate:refresh` also accepts `--previous <dir>` or `--no-previous`, while `yarn start` has no override.
- `yarn grant:premium` fails with a message about default credentials: run `gcloud auth application-default login` and try again.
- `yarn grant:premium` fails with `no account exists for uid ...`: the uid is wrong. Copy it from the User UID column under Authentication in the Firebase console.
- `yarn grant:premium` fails on the account lookup with a quota project or permission error: the signed-in credentials need permission to use the Firebase project's APIs and to read Authentication. Set `GOOGLE_CLOUD_QUOTA_PROJECT` to a project you can use to override the default.
- A user who was granted access still sees the free interface: the entitlement is cached in the browser for up to an hour. Ask them to reload the page.
- The build fails with `Premium window data shipped in the build output`: a 10-day or All Time file has been put back under `public/data/`. Remove it.
- `scripts/__tests__/free-tier-data.test.js` fails: a public matchup file lacks rows for a deck, or a public 20d or 30d meta share file carries movement for a deck outside the free ten. Rerun the refresh; keep the generated file under pipeline control.

## Related

[Data and analysis pipeline reference](../reference/analysis-pipeline.md) covers how the artefacts are computed. [Advertising, premium and consent](../explanation/ads-premium-and-consent.md) explains what Premium unlocks
