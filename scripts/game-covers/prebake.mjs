import { appendFile, mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { S3Client, ListObjectsV2Command, PutObjectCommand } from '@aws-sdk/client-s3';
import { loadCovers, selectCovers, processCover, integer, boolean, SourceError, readSource, VARIANTS } from './core.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const covers = await loadCovers(path.join(root, 'public/data/catalog/search-index.json'));
const env = process.env;
const limit = integer(env.LIMIT, 'LIMIT', 0, 0, covers.length);
const shard = env.SHARD || '1/1';
const items = selectCovers(covers, limit, shard);
const dryRun = boolean(env.DRY_RUN, 'DRY_RUN');
const overwrite = boolean(env.OVERWRITE, 'OVERWRITE');
const quality = integer(env.QUALITY, 'QUALITY', 75, 1, 100);
const concurrency = integer(env.CONCURRENCY, 'CONCURRENCY', 4, 1, 8);
const timeout = integer(env.FETCH_TIMEOUT_MS, 'FETCH_TIMEOUT_MS', 30000, 1000, 120000);
const attempts = integer(env.FETCH_ATTEMPTS, 'FETCH_ATTEMPTS', 3, 1, 3);
const hosts = Object.fromEntries([...new Set(covers.map((c) => new URL(c.source).hostname))]
  .map((host) => [host, covers.filter((c) => new URL(c.source).hostname === host).length]));
if (process.argv.includes('--inventory')) {
  console.log(JSON.stringify({ uniqueCovers: covers.length, webpObjects: covers.length * 2, variants: VARIANTS, quality, hosts, selectedInThisShard: items.length, shard, limit }, null, 2));
  process.exit(0);
}
const reports = env.REPORT_DIR ? path.resolve(env.REPORT_DIR) : path.join(root, 'scripts/game-covers/reports');
await mkdir(reports, { recursive: true });
const report = path.join(reports, `covers-${shard.replace('/', '-of-')}.jsonl`);
const summaryFile = path.join(reports, `summary-${shard.replace('/', '-of-')}.json`);
await writeFile(report, '');
const started = Date.now();
const summary = { uniqueCovers: covers.length, selected: items.length, shard, limit, dryRun, overwrite, quality, completed: 0, failed: 0, unavailable: 0, uploaded: 0, existing: 0, sourceBytes: 0, outputBytes: 0, outputObjects: 0, fatal: null };
async function saveSummary() {
  const seconds = (Date.now() - started) / 1000;
  await writeFile(summaryFile, JSON.stringify({ ...summary, elapsedSeconds: seconds,
    meanWebpBytes: summary.outputObjects ? Math.round(summary.outputBytes / summary.outputObjects) : null,
    // Estimates, not promises: use pilot totals from all eight reports for planning.
    estimatedFullOutputBytes: summary.outputObjects ? Math.round(summary.outputBytes / summary.outputObjects * covers.length * 2) : null,
    estimatedFullShardSeconds: summary.completed && !summary.existing ? Math.round(seconds / summary.completed * covers.length / Number(shard.split('/')[1])) : null,
  }, null, 2));
}
function bucketError(error) {
  const status = error?.$metadata?.httpStatusCode;
  return status === 403 ? 'R2 HTTP 403: check the matching key pair and bucket write permission'
    : status === 404 ? 'R2 HTTP 404: check the bucket and Cloudflare account'
    : `R2 request failed (${status ?? error?.name ?? 'unknown'}); retry the workflow after checking R2`;
}
let client;
try {
  await saveSummary();
  let store = { put: async () => { throw new Error('Uploads disabled'); } }; const existing = new Set();
  if (!dryRun) {
    const missing = ['R2_ACCOUNT_ID', 'R2_ACCESS_KEY_ID', 'R2_SECRET_ACCESS_KEY', 'R2_BUCKET_NAME'].filter((key) => !env[key]);
    if (missing.length) throw new Error(`Missing GitHub Actions settings: ${missing.join(', ')}`);
    if (!/^[a-f0-9]{32}$/i.test(env.R2_ACCOUNT_ID)) throw new Error('R2_ACCOUNT_ID must be a 32-character Cloudflare account ID');
    client = new S3Client({ region: 'auto', endpoint: `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
      credentials: { accessKeyId: env.R2_ACCESS_KEY_ID, secretAccessKey: env.R2_SECRET_ACCESS_KEY }, maxAttempts: 3,
      requestHandler: { connectionTimeout: 10000, requestTimeout: 60000 } });
    for (const variant of Object.keys(VARIANTS)) {
      let token;
      do {
        const page = await client.send(new ListObjectsV2Command({ Bucket: env.R2_BUCKET_NAME, Prefix: `games/${variant}/`, ContinuationToken: token })).catch((error) => { throw new Error(bucketError(error)); });
        for (const item of page.Contents ?? []) if (item.Key && item.Size > 0) existing.add(item.Key);
        token = page.IsTruncated ? page.NextContinuationToken : undefined;
        if (page.IsTruncated && !token) throw new Error('R2 listing returned an incomplete page without a continuation token');
      } while (token);
    }
    store = { put: async (key, body) => {
      await client.send(new PutObjectCommand({ Bucket: env.R2_BUCKET_NAME, Key: key, Body: body, ContentType: 'image/webp', CacheControl: 'public, max-age=31536000, immutable' }))
        .catch((error) => { throw new Error(bucketError(error)); });
    } };
  }
  let cursor = 0;
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (cursor < items.length && !summary.fatal) {
      const item = items[cursor++];
      let record;
      try {
        record = await processCover(item, { existing, store, dryRun, overwrite, quality, read: (source) => readSource(source, { timeout, attempts }) });
        summary.completed++;
        summary.sourceBytes += record.sourceBytes;
        for (const entry of record.variants) {
          if (entry.status === 'existing') summary.existing++;
          if (entry.status === 'uploaded') summary.uploaded++;
          if (entry.bytes) { summary.outputBytes += entry.bytes; summary.outputObjects++; }
        }
      } catch (error) {
        summary.failed++;
        if (error instanceof SourceError) summary.unavailable++;
        // Permission/bucket failures must stop the run, not become thousands of source failures.
        if (error.message.startsWith('R2 ')) summary.fatal = error.message;
        record = { ...item, error: error instanceof SourceError || error.message.startsWith('R2 ') ? error.message : `Conversion failed (${error.name}); inspect source image` };
      }
      // Durable progress per cover; a killed job still leaves a useful artifact.
      await appendFile(report, `${JSON.stringify(record)}\n`);
      if ((summary.completed + summary.failed) % 25 === 0) console.log(`${shard}: ${summary.completed} complete, ${summary.failed} failed, ${summary.uploaded} uploaded, ${summary.existing} existing`);
    }
  }));
} catch (error) { summary.fatal = error.message; }
finally {
  client?.destroy();
  await saveSummary();
  console.log(JSON.stringify(summary, null, 2));
  if (env.GITHUB_STEP_SUMMARY) await appendFile(env.GITHUB_STEP_SUMMARY, `### Game covers ${shard}\n- Selected: ${items.length}\n- Completed: ${summary.completed}\n- Uploaded: ${summary.uploaded}\n- Existing: ${summary.existing}\n- Failed: ${summary.failed}\n- Output bytes: ${summary.outputBytes}\n- Reports include confirmed keys for future app integration.\n`);
}
if (summary.fatal || summary.failed) process.exitCode = 1;
