import { useEffect, useState } from 'react';
import { Download, FolderOpen, HardDrive } from 'lucide-react';
import { currentHouse } from './api';
import { account, checkOwner, localIds, locked, readLocal, storeLocal, verify } from './localReceipts';
import { archive, maxFiles, partSize, unpack } from './receiptZip';

async function exportFiles(owner: string, ids: Set<string>) {
  const parts: Blob[] = [];
  let entries: { id: string; blob: Blob }[] = [],
    size = 0,
    skipped = 0;
  for (const id of ids) {
    const blob = await readLocal(owner, id);
    if (!blob) {
      skipped++;
      continue;
    }
    if (size + blob.size > partSize || entries.length === maxFiles) {
      parts.push(await archive(owner, entries));
      entries = [];
      size = 0;
    }
    entries.push({ id, blob });
    size += blob.size;
  }
  if (entries.length) parts.push(await archive(owner, entries));
  checkOwner(owner);
  return { parts, skipped };
}
async function restore(owner: string, ids: Set<string>, zip: File) {
  const entries = await unpack(owner, zip);
  const missing = new Map<string, Blob>();
  for (const [id, file] of entries) {
    const blob = await verify(id, file);
    if (ids.has(id) && !(await readLocal(owner, id))) missing.set(id, blob);
  }
  let restored = 0;
  for (const [id, file] of missing) {
    checkOwner(owner);
    try {
      await storeLocal(owner, id, file);
      restored++;
    } catch {
      throw new Error(
        'Restored ' + restored + ' files. Check available space and retry the ZIP to finish.',
      );
    }
  }
  return (
    'Restored ' +
    restored +
    ' · Skipped ' +
    (entries.size - restored) +
    ' already saved or no longer linked.'
  );
}
export function ReceiptBackup({ bills }: { bills: import('./model').Bill[] }) {
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [downloads, setDownloads] = useState<Blob[]>([]);
  useEffect(() => {
    setDownloads([]);
    setNotice('');
  }, [bills]);
  async function run(zip?: File) {
    setBusy(true);
    setDownloads([]);
    setNotice(zip ? 'Checking backup…' : 'Preparing backup…');
    try {
      const owner = account();
      if (zip) void navigator.storage?.persist?.().catch(() => false);
      await locked(owner, async () => {
        const ids = localIds((await currentHouse(owner)).bills);
        if (zip) {
          setNotice(await restore(owner, ids, zip));
          return;
        }
        const { parts, skipped } = await exportFiles(owner, ids);
        setNotice(
          (parts.length
            ? 'Ready to download. Save every part privately.'
            : 'No local files available.') +
            (skipped ? ' ' + skipped + ' unavailable on this device.' : ''),
        );
        setDownloads(parts);
      });
    } catch (e) {
      setNotice(e instanceof Error ? e.message : 'Cannot access receipt storage.');
    } finally {
      setBusy(false);
    }
  }
  function download(zip: Blob, index: number) {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(zip);
    link.download =
      'SpendWise-receipts-' + new Date().toISOString().slice(0, 10) + '-' + (index + 1) + '.zip';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 60000);
  }
  return (
    <section className="subcard stack compact local-backup">
      <h3>
        <HardDrive size={18} /> Device receipts
      </h3>
      <small>
        New files stay in this browser. Clearing site data or changing phones can make them unavailable.
        Keep a private ZIP backup before switching devices.
      </small>
      <div className="record-actions">
        <button disabled={busy} onClick={() => run()}>
          <Download size={16} />
          Export ZIP
        </button>
        <label className="attach">
          <FolderOpen size={16} />
          Restore ZIP
          <input
            type="file"
            accept=".zip,application/zip"
            disabled={busy}
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (file) void run(file);
            }}
          />
        </label>
      </div>
      <small>
        Unencrypted · Local receipts only. Restore fills missing files for this account and leaves
        existing files untouched.
      </small>
      {notice && <p role="status">{notice}</p>}
      {downloads.map((zip, i) => (
        <button key={i} className="bill-action" onClick={() => download(zip, i)}>
          Download ZIP {downloads.length > 1 ? i + 1 + ' of ' + downloads.length : ''} ·{' '}
          {Math.ceil(zip.size / 1024)} KB
        </button>
      ))}
    </section>
  );
}
