# Prebake game covers to Cloudflare R2

This is offline GitHub Actions tooling, adapted from Fresh Teacher's manual,
sharded R2 image and PDF-cover workflows. It does **not** deploy or change the
app, start games, create a bucket, or delete anything. The UI and current image
addresses are unchanged. Switching the app to confirmed uploaded covers is a
separate step after the pilot succeeds.

## What it makes

The current `public/data/catalog/search-index.json` has **39,596 unique covers**:
39,146 from GameMonetize and 450 from MacVG. Every unique source gets two files:

| Key | Width | Use |
| --- | --- | --- |
| `games/card/<hash>.webp` | up to 384 px | Game cards |
| `games/poster/<hash>.webp` | up to 512 px | Future tap-to-play poster |

That is **79,192 objects** in a full successful run. The hash is the first 20
hex characters of SHA-1 of the exact original address, like Fresh Teacher's
script. Width preserves aspect ratio: no cropping, no stretching, no upscaling.
Sharp decodes the source's first frame, removes metadata, fixes orientation and
resizes; `cwebp` encodes at quality 75. This supports JPEG, PNG, WebP, GIF and AVIF.

The whole catalog is read only in the offline script, never in app requests.
Images are held one source at a time per worker; there are four workers per
job, with source-size and decoded-pixel limits. No converted binary files are
committed to GitHub or added to the published app's output.

## 1. Set up this separate GitHub repository

Open:
https://github.com/Fresh-Gamez/remix-of-remix-of-remix-of-remix-of-remix-of-haha-games-arcade

Confirm `.github/workflows/prebake-game-covers.yml` is on the default branch.
In **Settings → Secrets and variables → Actions → Secrets**, add:

- `R2_ACCESS_KEY_ID`
- `R2_SECRET_ACCESS_KEY`

They must be the **matching pair** from an R2 token allowed to read/list and write
the `thumbnails` bucket. Use a bucket-scoped token. Do not grant deletion unless
needed for another purpose: this script never deletes objects. Obtain these in
Cloudflare's R2 token settings; never paste keys into chat or source files.
Fresh Teacher's repository secrets do not automatically carry into Fresh-Gamez.
A Lovable Cloudflare connection or Lovable project secrets are not used by this
GitHub-hosted tool.

The workflow uses the same account and bucket as Fresh Teacher's verified
PDF-cover workflow:

- Cloudflare account: `e4ba93e271c09f884cdba8b98d7e1060`
- Bucket: `thumbnails`
- Existing public base address from that workflow:
  `https://pub-7b75faf17883423fb426cb533f205a42.r2.dev`

These are non-secret configuration, not credentials. Existing access from your
new token and current public bucket availability have not been verified here.
To override them, set `R2_ACCOUNT_ID` as an Actions secret or variable and
`R2_BUCKET_NAME` as an Actions variable. The account ID must belong to the token.
Do not rename the bucket to a new name unless you have already created it.

Uploads go **only** under `games/card/` and `games/poster/`, leaving Fresh
Teacher's other files untouched. They inherit the bucket's public availability.
Uploading stores additional objects and uses R2 operations, which may incur
Cloudflare charges; private-repository GitHub Actions usage may also consume
your included minutes. Check your account's allowances before the full run.

## 2. Run a safe representative test

Go to **Actions → Prebake Game Covers to Cloudflare R2 → Run workflow**.
If Actions is disabled, enable it in this repository's Actions settings first.
Use the default branch and:

- `limit`: `200` (total across all jobs, **not** 200 per job)
- `dry_run`: checked
- `overwrite`: unchecked

This downloads and converts a deterministic sample spread across the catalog,
25 covers in each of eight jobs. It uploads nothing and needs no R2 keys.
Each cover is downloaded once to produce both variants. Missing provider images
make a job fail visibly but do not prevent the other covers or jobs completing.

Download the eight `game-covers-*` artifacts from the run page. Check failure
reasons, output size and time. Then repeat `limit=200`, with `dry_run` unchecked,
using your R2 secrets. Check a successful report's key at:
`<public base address>/<key>`.
This upload test verifies that the matching keys, bucket, and public images work.

## 3. Run the full catalog

After checking the pilot, run again with:

- `limit`: `0`
- `dry_run`: unchecked
- `overwrite`: unchecked

Eight jobs each handle about 4,950 covers; each job has a 350-minute timeout.
The run is on GitHub's machines, independent of the Lovable sandbox or your
browser being open. Eight simultaneous jobs use up to 32 source downloads at a
time. If providers throttle, lower `CONCURRENCY` in the workflow to 1 or 2.

Run again with the same settings if interrupted: existing nonempty R2 objects
are listed and skipped before any download. If only one size was uploaded,
only the missing size is made. No automatic next-run loop or GitHub write token
is needed. Use `overwrite=true` **only deliberately**: it replaces existing game
cover objects; immutable browser/CDN caches may keep old copies. A new prefix is
preferable for a future global encoding change.

## Reports and realistic estimates

Every completed or failed cover immediately adds one line to
`reports/covers-<shard>.jsonl`. Successful entries contain original addresses,
game slugs, stable keys, variant status (`uploaded`, `existing`, `dry-run`),
encoded dimensions and sizes. Only `uploaded` and `existing` statuses confirm
R2 availability; dry-run keys must never be treated as uploaded by the app.

Each `summary-<shard>.json` includes selected/completed/failed counts,
downloaded bytes, generated bytes, elapsed seconds and pilot extrapolations.
The GitHub run also has a short job summary. Artifacts are retained for 30 days.
A cancelled run may lack its final summary but the per-cover progress written
before cancellation is still available if GitHub completes the artifact step.

For a clean **dry-run pilot**, sum the eight reports:

- Mean bytes per WebP = total output bytes / total output objects.
- Estimated full storage = mean bytes per WebP × 79,192.
- Estimated wall time with eight equally busy jobs = the slowest pilot job's
  seconds per completed cover × approximately 4,950, plus installation overhead.
- Actual upload runs add R2 upload time. Throttling, missing files, retries and
  GitHub queueing can make the full run substantially slower.

The historical sample suggested roughly 1 GB for both sizes, but that is **not a
measurement of this workflow**. Do not promise 5–15 minutes for 39,596 covers.
Use this pilot's measured reports to make the time and space estimate; a resumed
run with many skipped files is not a representative timing sample.

Permission/bucket failures stop new work in that job rather than being ignored.
Source 404/403 failures are not retried; temporary source errors get at most
three attempts. All jobs save reports even on failure. Reports are only in
GitHub artifacts and do not modify catalog JSON or automatically switch images.

## Local checks (no R2 required)

From the project root, with Node 22, Bun and `cwebp` installed:

```sh
cd scripts/game-covers
bun install --frozen-lockfile
bun run test
bun run inventory
LIMIT=8 SHARD=1/1 DRY_RUN=true bun run prebake
```

The isolated package has its own lockfile; the app's dependencies are unchanged.
Tests cover stable naming, global pilot/shard counts, no duplicate work,
resuming one missing size, no uploads during dry run, explicit overwrite,
source retry/redirect/size safeguards and real aspect-preserving WebP conversion.
