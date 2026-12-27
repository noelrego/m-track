import { isLocal, maxBytes } from './localReceipts';

// A strict, uncompressed ZIP32 subset. Photos and PDFs are already compressed.
// Rebuild every header (including the central directory) on import. Never
// extract paths, follow links, decompress streams or trust an entry's size.
const encoder = new TextEncoder();
const table = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let i = 0; i < 8; i++) n = (n >>> 1) ^ (n & 1 ? 0xedb88320 : 0);
  return n;
});
async function crc32(file: Blob) {
  let crc = 0xffffffff;
  for (const byte of new Uint8Array(await file.arrayBuffer()))
    crc = (crc >>> 8) ^ table[(crc ^ byte) & 255];
  return ~crc >>> 0;
}
function fields(...values: number[]) {
  const bytes = new Uint8Array(values.length * 2);
  const view = new DataView(bytes.buffer);
  values.forEach((v, i) => view.setUint16(i * 2, v, true));
  return bytes;
}
const parts = (n: number) => [n & 65535, n >>> 16];
export const partSize = 96 * 1024 * 1024;
export const maxFiles = 500;
const prefix = (owner: string) => 'spendwise-v1/' + owner + '/';
type Entry = { id: string; blob: Blob };
async function headers(owner: string, { id, blob }: Entry, offset: number) {
  if (!isLocal(id) || !blob.size || blob.size > maxBytes) throw new Error('Invalid backup entry.');
  const name = encoder.encode(prefix(owner) + id);
  const info = [
    20,
    0,
    0,
    0,
    33,
    ...parts(await crc32(blob)),
    ...parts(blob.size),
    ...parts(blob.size),
    name.length,
    0,
  ];
  return {
    local: new Blob([fields(0x4b50, 0x0403, ...info), name]),
    central: new Blob([fields(0x4b50, 0x0201, 20, ...info, 0, 0, 0, 0, 0, ...parts(offset)), name]),
  };
}
function end(directory: Blob[], offset: number) {
  const index = new Blob(directory);
  return new Blob([
    index,
    fields(
      0x4b50,
      0x0605,
      0,
      0,
      directory.length,
      directory.length,
      ...parts(index.size),
      ...parts(offset),
      0,
    ),
  ]);
}
export async function archive(owner: string, entries: Entry[]) {
  const chunks: Blob[] = [],
    directory: Blob[] = [];
  let offset = 0;
  for (const entry of entries) {
    const { local, central } = await headers(owner, entry, offset);
    chunks.push(local, entry.blob);
    directory.push(central);
    offset += local.size + entry.blob.size;
  }
  return new Blob([...chunks, end(directory, offset)], { type: 'application/zip' });
}
const invalid = () => new Error('Invalid or damaged backup. Select the original SpendWise ZIP.');
async function match(zip: Blob, offset: number, expected: Blob) {
  const a = new Uint8Array(await zip.slice(offset, offset + expected.size).arrayBuffer());
  const b = new Uint8Array(await expected.arrayBuffer());
  if (a.length !== b.length || a.some((x, i) => x !== b[i])) throw invalid();
}
export async function unpack(owner: string, zip: Blob) {
  if (zip.size > partSize + 1024 * 1024 || zip.size < 22) throw invalid();
  const directory: Blob[] = [];
  const entries = new Map<string, Blob>();
  let offset = 0;
  while (offset + 30 <= zip.size) {
    const head = new DataView(await zip.slice(offset, offset + 30).arrayBuffer());
    if (head.getUint32(0, true) !== 0x04034b50) break;
    const length = head.getUint32(18, true),
      nameSize = head.getUint16(26, true);
    if (length > maxBytes || nameSize > 180 || entries.size >= maxFiles) throw invalid();
    const start = offset + 30 + nameSize;
    const name = await zip.slice(offset + 30, start).text();
    if (!name.startsWith(prefix(owner))) throw new Error('Choose a SpendWise backup for this account.');
    const id = name.slice(prefix(owner).length);
    if (entries.has(id) || !isLocal(id)) throw invalid();
    const blob = zip.slice(start, start + length);
    const { local, central } = await headers(owner, { id, blob }, offset);
    await match(zip, offset, local);
    directory.push(central);
    entries.set(id, blob);
    offset = start + length;
  }
  const footer = end(directory, offset);
  if (!entries.size || offset + footer.size !== zip.size) throw invalid();
  await match(zip, offset, footer);
  return entries;
}
