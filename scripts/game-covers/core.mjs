import { createHash } from 'node:crypto';
import { readFile, mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import sharp from 'sharp';

const exec = promisify(execFile);
export const VARIANTS = Object.freeze({ card: 384, poster: 512 });
const ALLOWED_HOSTS = new Set(['img.gamemonetize.com', 'macvg-games.github.io']);
export const MAX_SOURCE_BYTES = 20 * 1024 * 1024;
export class SourceError extends Error {}

// Match Fresh Teacher's stable, 20-character SHA-1 address naming.
export function coverKey(source, variant) {
  if (!Object.hasOwn(VARIANTS, variant)) throw new Error('Unknown cover variant');
  return `games/${variant}/${createHash('sha1').update(source).digest('hex').slice(0, 20)}.webp`;
}
export function validateSource(source) {
  const url = new URL(source);
  if (url.protocol !== 'https:' || !ALLOWED_HOSTS.has(url.hostname) || url.username || url.password || url.port) {
    throw new SourceError('Cover address must use an approved HTTPS catalog host');
  }
  return url;
}
export async function loadCovers(filename) {
  const rows = JSON.parse(await readFile(filename, 'utf8'));
  if (!Array.isArray(rows)) throw new Error('Catalog index must be an array');
  const covers = new Map();
  for (const row of rows) {
    if (!Array.isArray(row) || typeof row[0] !== 'string' || typeof row[3] !== 'string') throw new Error('Invalid catalog row');
    validateSource(row[3]);
    const entry = covers.get(row[3]) ?? { source: row[3], slugs: [] };
    entry.slugs.push(row[0]);
    covers.set(row[3], entry);
  }
  return [...covers.values()].sort((a, b) => a.source < b.source ? -1 : a.source > b.source ? 1 : 0);
}
export function integer(value, name, fallback, min, max) {
  const raw = value === undefined || value === '' ? String(fallback) : value;
  if (!/^\d+$/.test(raw)) throw new Error(`${name} must be an integer`);
  const number = Number(raw);
  if (!Number.isSafeInteger(number) || number < min || number > max) throw new Error(`${name} must be between ${min} and ${max}`);
  return number;
}
export function boolean(value, name) {
  if (value === undefined || value === '' || value === 'false') return false;
  if (value === 'true') return true;
  throw new Error(`${name} must be true or false`);
}
export function selectCovers(covers, limit, shard = '1/1') {
  const match = /^(\d+)\/(\d+)$/.exec(shard);
  if (!match) throw new Error('SHARD must look like 1/8');
  const index = integer(match[1], 'Shard index', 1, 1, 64);
  const count = integer(match[2], 'Shard count', 1, 1, 64);
  if (index > count) throw new Error('Shard index exceeds shard count');
  // Apply the GLOBAL pilot limit before sharding; spread it across both providers.
  const selected = limit > 0 && limit < covers.length
    ? Array.from({ length: limit }, (_, i) => covers[Math.floor(i * covers.length / limit)])
    : covers;
  return selected.filter((_, i) => i % count === index - 1);
}
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
export async function readSource(source, { timeout = 30000, attempts = 3, fetcher = fetch, wait = pause } = {}) {
  validateSource(source);
  let last;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      let address = source;
      let response;
      for (let redirects = 0; redirects <= 5; redirects++) {
        validateSource(address);
        response = await fetcher(address, {
          redirect: 'manual', signal: AbortSignal.timeout(timeout),
          headers: { 'User-Agent': 'FreshGames-CoverPrebake/1.0', Accept: 'image/*' },
        });
        if (response.status >= 300 && response.status < 400) {
          const location = response.headers.get('location');
          await response.body?.cancel();
          if (!location || redirects === 5) throw new SourceError('Invalid or excessive source redirects');
          address = new URL(location, address).href;
        } else break;
      }
      if (!response.ok) {
        await response.body?.cancel();
        const error = new SourceError(`Source HTTP ${response.status}`);
        if (![408, 429].includes(response.status) && response.status < 500) throw error;
        throw new Error(error.message);
      }
      if (Number(response.headers.get('content-length')) > MAX_SOURCE_BYTES) {
        await response.body?.cancel();
        throw new SourceError('Source exceeds 20 MiB limit');
      }
      const chunks = []; let bytes = 0;
      if (!response.body) throw new SourceError('Empty source body');
      for await (const chunk of response.body) {
        bytes += chunk.length;
        if (bytes > MAX_SOURCE_BYTES) throw new SourceError('Source exceeds 20 MiB limit');
        chunks.push(chunk);
      }
      if (!bytes) throw new SourceError('Empty source image');
      return Buffer.concat(chunks);
    } catch (error) {
      if (error instanceof SourceError) throw error;
      last = error;
      if (attempt < attempts) await wait(1000 * 2 ** (attempt - 1));
    }
  }
  throw new SourceError(`Source unavailable after ${attempts} attempts: ${last?.name ?? 'network error'}`);
}
export async function encodeCover(body, width, quality = 75) {
  const folder = await mkdtemp(path.join(tmpdir(), 'fresh-game-cover-'));
  try {
    const png = path.join(folder, 'input.png'); const webp = path.join(folder, 'cover.webp');
    // Decode AVIF/GIF/JPEG/PNG too, strip metadata, fix rotation, never upscale or crop.
    const resized = await sharp(body, { limitInputPixels: 40000000, animated: false })
      .rotate().resize({ width, withoutEnlargement: true }).png().toBuffer();
    await writeFile(png, resized);
    await exec('cwebp', ['-quiet', '-q', String(quality), '-m', '4', png, '-o', webp], { timeout: 60000, maxBuffer: 1024 * 1024 });
    const result = await readFile(webp);
    const metadata = await sharp(result).metadata();
    if (metadata.format !== 'webp') throw new Error('Encoder did not produce WebP');
    return { body: result, width: metadata.width, height: metadata.height };
  } finally { await rm(folder, { recursive: true, force: true }); }
}
export async function processCover(item, { existing, store, dryRun, overwrite, quality = 75, read = readSource, encode = encodeCover }) {
  const variants = []; let sourceBody;
  for (const [variant, width] of Object.entries(VARIANTS)) {
    const key = coverKey(item.source, variant);
    if (!overwrite && existing.has(key)) { variants.push({ variant, key, status: 'existing' }); continue; }
    sourceBody ??= await read(item.source);
    const encoded = await encode(sourceBody, width, quality);
    if (!dryRun) { await store.put(key, encoded.body); existing.add(key); }
    variants.push({ variant, key, status: dryRun ? 'dry-run' : 'uploaded', bytes: encoded.body.length, width: encoded.width, height: encoded.height });
  }
  return { ...item, sourceBytes: sourceBody?.length ?? 0, variants };
}
