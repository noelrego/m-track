import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({
  server: { middlewareMode: true, watch: null, hmr: false, ws: false },
  optimizeDeps: { noDiscovery: true },
  appType: 'custom',
  logLevel: 'error',
});
after(() => vite.close());
const load = (name) => vite.ssrLoadModule('/src/app/house/' + name + '.ts');
const { prepare, verify, isLocal, localIds, maxBytes } = await load('localReceipts');
const { archive, unpack } = await load('receiptZip');
globalThis.isSecureContext = true;
const owner = 'a'.repeat(24);
const source = new File(['%PDF-1.4\nprivate test\n%%EOF'], 'hidden-name.pdf', {
  type: 'application/pdf',
});

test('local handles contain no original names and PDF content is preserved and verified', async () => {
  const { id, blob } = await prepare(source);
  assert(isLocal(id));
  assert(!id.includes('hidden-name'));
  assert.equal(await (await verify(id, blob)).text(), await source.text());
  assert.notEqual((await prepare(source)).id, id);
  for (const bad of [
    '../' + id,
    id + '/other',
    owner,
    id + '.svg',
    '',
    'data:application/pdf;base64,AAAA',
  ])
    assert(!isLocal(bad));
  await assert.rejects(verify(id, new Blob(['%PDF-1.4\nchanged'])));
  await assert.rejects(prepare(new File(['not a PDF'], 'wrong.pdf', { type: 'application/pdf' })));
  await assert.rejects(prepare(new File([new Uint8Array(maxBytes + 1)], 'big.pdf')));
  assert.deepEqual(
    [...localIds([{ receipt: owner, payments: [{ receipt: id }, { receipt: id }] }])],
    [id],
  );
});

test('ZIP round trip verifies account, paths, duplicates, CRC, sizes and central directory', async () => {
  const files = [await prepare(source), await prepare(source)];
  const zip = await archive(owner, files);
  const recovered = await unpack(owner, zip);
  assert.equal(recovered.size, 2);
  for (const { id } of files)
    assert.equal(await (await verify(id, recovered.get(id))).text(), await source.text());
  await assert.rejects(unpack('b'.repeat(24), zip));
  await assert.rejects(unpack(owner, await archive(owner, [files[0], files[0]])));
  await assert.rejects(unpack(owner, zip.slice(0, -1)));
  await assert.rejects(unpack(owner, new Blob([zip, 'extra'])));
  const data = new Uint8Array(await zip.arrayBuffer());
  const text = new TextDecoder('latin1').decode(data);
  for (const offset of [
    0,
    8,
    20,
    30,
    text.indexOf('private'),
    text.indexOf(files[0].id),
    data.length - 12,
  ]) {
    assert(offset >= 0);
    const invalid = data.slice();
    invalid[offset] ^= 1;
    await assert.rejects(unpack(owner, new Blob([invalid])));
  }
});
