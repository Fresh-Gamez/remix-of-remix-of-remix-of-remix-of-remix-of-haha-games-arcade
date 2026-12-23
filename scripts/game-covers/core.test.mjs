import test from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { coverKey, selectCovers, encodeCover, processCover, readSource, validateSource, integer, boolean, SourceError } from './core.mjs';
const source = 'https://img.gamemonetize.com/example/512x384.jpg';
const item = { source, slugs: ['example'] };

test('Fresh Teacher hash convention yields fixed card and poster keys', () => {
  assert.equal(coverKey(source, 'card'), 'games/card/9e7cf5a78bc2d529b916.webp');
  assert.equal(coverKey(source, 'poster'), 'games/poster/9e7cf5a78bc2d529b916.webp');
  assert.throws(() => coverKey(source, 'other'));
});
test('eight shards partition a global representative 200-cover pilot without duplicates', () => {
  const all = Array.from({ length: 39596 }, (_, i) => i);
  const chunks = Array.from({ length: 8 }, (_, i) => selectCovers(all, 200, `${i + 1}/8`));
  assert.ok(chunks.every((chunk) => chunk.length === 25));
  const selected = chunks.flat();
  assert.equal(new Set(selected).size, 200);
  assert.ok(Math.max(...selected) > 39000);
  assert.equal(Array.from({ length: 8 }, (_, i) => selectCovers(all, 0, `${i + 1}/8`)).flat().length, 39596);
  assert.throws(() => selectCovers(all, 0, '9/8'));
});
test('inputs reject unsafe sizes and malformed flags', () => {
  assert.equal(integer('200', 'LIMIT', 0, 0, 39596), 200);
  assert.throws(() => integer('-1', 'LIMIT', 0, 0, 39596));
  assert.throws(() => integer('999999', 'LIMIT', 0, 0, 39596));
  assert.equal(boolean('false', 'DRY_RUN'), false);
  assert.throws(() => boolean('yes', 'DRY_RUN'));
  assert.throws(() => validateSource('https://example.com/private.png'));
});
test('skip existing variants without downloading; partial resume uploads only missing poster', async () => {
  const existing = new Set([coverKey(source, 'card'), coverKey(source, 'poster')]);
  let reads = 0; const puts = [];
  const options = { existing, store: { put: async (key) => puts.push(key) }, dryRun: false, overwrite: false,
    read: async () => { reads++; return Buffer.from('source'); },
    encode: async () => ({ body: Buffer.from('webp'), width: 384, height: 288 }) };
  await processCover(item, options);
  assert.equal(reads, 0); assert.equal(puts.length, 0);
  existing.delete(coverKey(source, 'poster'));
  await processCover(item, options);
  assert.equal(reads, 1); assert.deepEqual(puts, [coverKey(source, 'poster')]);
  assert.ok(existing.has(coverKey(source, 'poster')));
});
test('dry-run converts both sizes using one download and never uploads', async () => {
  let reads = 0; let uploads = 0; const widths = [];
  const result = await processCover(item, { existing: new Set(), dryRun: true, overwrite: false,
    store: { put: async () => { uploads++; } }, read: async () => { reads++; return Buffer.from('source'); },
    encode: async (_, width) => { widths.push(width); return { body: Buffer.from('webp'), width, height: 100 }; } });
  assert.equal(reads, 1); assert.equal(uploads, 0); assert.deepEqual(widths, [384, 512]);
  assert.ok(result.variants.every((v) => v.status === 'dry-run'));
});
test('overwrite regenerates both existing variants', async () => {
  let writes = 0;
  await processCover(item, { existing: new Set([coverKey(source, 'card'), coverKey(source, 'poster')]), dryRun: false, overwrite: true,
    store: { put: async () => { writes++; } }, read: async () => Buffer.from('source'),
    encode: async () => ({ body: Buffer.from('webp'), width: 100, height: 100 }) });
  assert.equal(writes, 2);
});
test('temporary failures retry; permanent HTTP errors do not', async () => {
  let calls = 0;
  const body = await readSource(source, { wait: async () => {}, fetcher: async () => {
    calls++; return calls === 1 ? new Response('', { status: 503 }) : new Response('image');
  } });
  assert.equal(body.toString(), 'image'); assert.equal(calls, 2);
  calls = 0;
  await assert.rejects(readSource(source, { wait: async () => {}, fetcher: async () => { calls++; return new Response('', { status: 404 }); } }), SourceError);
  assert.equal(calls, 1);
});
test('redirects cannot escape catalog hosts and oversized bodies are refused', async () => {
  let calls = 0;
  await assert.rejects(readSource(source, { fetcher: async () => { calls++; return new Response(null, { status: 302, headers: { location: 'https://example.com/private.png' } }); } }), SourceError);
  assert.equal(calls, 1);
  await assert.rejects(readSource(source, { fetcher: async () => new Response('body', { headers: { 'content-length': String(21 * 1024 * 1024) } }) }), SourceError);
});
test('real encoder makes 384/512 WebP without cropping or upscaling', async () => {
  const input = await sharp({ create: { width: 1024, height: 768, channels: 3, background: '#6750a4' } }).png().toBuffer();
  for (const width of [384, 512]) {
    const result = await encodeCover(input, width);
    assert.equal(result.width, width); assert.equal(result.height, width * 3 / 4);
    assert.equal((await sharp(result.body).metadata()).format, 'webp');
  }
  const small = await sharp({ create: { width: 80, height: 60, channels: 3, background: '#6750a4' } }).png().toBuffer();
  const result = await encodeCover(small, 384);
  assert.equal(result.width, 80); assert.equal(result.height, 60);
});
