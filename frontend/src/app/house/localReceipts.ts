import { LOCAL_STORAGE_KEYS } from '../../common';
import { useAuthStore } from '../store/auth.store';
import type { Bill } from './model';

export const acceptReceipt =
  'application/pdf,image/jpeg,image/png,image/webp,image/avif,image/heic,image/heif,.jpg,.jpeg,.png,.pdf';
export const storageHelp =
  'Saved in this browser only. Clearing site data can erase receipts. Back up from Receipts.';
export const maxBytes = 20 * 1024 * 1024;
export const isLocal = (id: string) => /^local-[a-f0-9]{32}-[a-f0-9]{64}\.(jpg|png|webp|pdf)$/.test(id);
export function localIds(bills: Bill[]) {
  return new Set(
    bills
      .flatMap((b) => [b.receipt, ...b.payments.map((p) => p.receipt)])
      .filter((id): id is string => !!id && isLocal(id)),
  );
}

export function account() {
  const { user, token } = useAuthStore.getState();
  if (
    !user?.featureAccess.houseConstruction ||
    !/^[a-f0-9]{24}$/.test(user.id) ||
    !token ||
    localStorage.getItem(LOCAL_STORAGE_KEYS.AUTH_TOKEN) !== token
  )
    throw new Error('Session changed. Reload before continuing.');
  return user.id;
}

export function checkOwner(owner: string) {
  if (account() !== owner) throw new Error('Account changed. Reload before continuing.');
}
export async function locked<T>(owner: string, job: () => Promise<T>): Promise<T> {
  const run = () => {
    checkOwner(owner);
    return job();
  };
  return navigator.locks ? navigator.locks.request('house-files-' + owner, run) : run();
}

const hex = (bytes: Uint8Array) => Array.from(bytes, (x) => x.toString(16).padStart(2, '0')).join('');
async function digest(nonce: string, blob: Blob) {
  const input = await new Blob([nonce, blob]).arrayBuffer();
  return hex(new Uint8Array(await crypto.subtle.digest('SHA-256', input)));
}

const mime = { pdf: 'application/pdf', jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };
async function format(blob: Blob) {
  const head = hex(new Uint8Array(await blob.slice(0, 12).arrayBuffer()));
  if (head.startsWith('255044462d')) return 'pdf';
  if (head.startsWith('ffd8ff')) return 'jpg';
  if (head.startsWith('89504e470d0a1a0a')) return 'png';
  if (head.startsWith('52494646') && head.endsWith('57454250')) return 'webp';
  return undefined;
}

export async function prepare(file: File) {
  if (!globalThis.isSecureContext || !crypto.subtle)
    throw new Error('Use HTTPS or localhost to store receipts securely.');
  if (!file.size || file.size > maxBytes)
    throw new Error('Choose a non-empty photo or PDF up to 20 MB.');
  let ext = await format(file);
  let blob: Blob = file;
  if (ext !== 'pdf') {
    if (!ext && !['image/avif', 'image/heif', 'image/heic'].includes(file.type))
      throw new Error('Choose a JPG, PNG, WebP, supported phone photo or PDF.');
    const image = await createImageBitmap(file).catch(() => {
      throw new Error('Cannot decode this photo. Try JPG or PNG.');
    });
    try {
      const scale = Math.min(1, 2560 / Math.max(image.width, image.height));
      if (!ext || scale < 1 || file.size > 1500000) {
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(image.width * scale));
        canvas.height = Math.max(1, Math.round(image.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Cannot process this photo. Try a smaller one.');
        ctx.fillStyle = 'white';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
        const jpeg = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob(resolve, 'image/jpeg', 0.9),
        );
        if (!jpeg) throw new Error('Cannot process this photo. Try a smaller one.');
        if (!ext || jpeg.size < file.size) {
          blob = jpeg;
          ext = 'jpg';
        }
      }
    } finally {
      image.close();
    }
  }
  const nonce = hex(crypto.getRandomValues(new Uint8Array(16)));
  const id = 'local-' + nonce + '-' + (await digest(nonce, blob)) + '.' + ext;
  return { id, blob };
}

export async function verify(id: string, data: Blob) {
  if (!isLocal(id) || !data.size || data.size > maxBytes) throw new Error('Invalid receipt.');
  const ext = await format(data);
  if (!ext || !id.endsWith('.' + ext) || (await digest(id.slice(6, 38), data)) !== id.slice(39, 103))
    throw new Error('Receipt integrity check failed.');
  return data.slice(0, data.size, mime[ext]);
}

function validate(owner: string, id: string) {
  if (!isLocal(id) || !/^[a-f0-9]{24}$/.test(owner)) throw new Error('Invalid receipt identifier.');
}

async function directory(owner: string) {
  try {
    const root = await navigator.storage.getDirectory();
    return await root.getDirectoryHandle('spendwise-' + owner, { create: true });
  } catch {
    return undefined;
  }
}

// IndexedDB fallback also remains readable if the browser later gains OPFS support.
async function fallback(
  owner: string,
  id: string,
  op: 'get' | 'add' | 'delete',
  blob?: Blob,
): Promise<Blob | undefined> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('spendwise-house-' + owner, 1);
    open.onupgradeneeded = () => open.result.createObjectStore('files');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      try {
        const tx = db.transaction('files', op === 'get' ? 'readonly' : 'readwrite');
        const store = tx.objectStore('files');
        const request =
          op === 'add' ? store.add(blob, id) : op === 'delete' ? store.delete(id) : store.get(id);
        tx.oncomplete = () => resolve(op === 'get' ? request.result : undefined);
        tx.onabort = () => reject(tx.error);
      } catch (e) {
        reject(e);
      } finally {
        db.close();
      }
    };
  });
}
async function existing(dir: FileSystemDirectoryHandle, id: string) {
  try {
    return await (await dir.getFileHandle(id)).getFile();
  } catch (e) {
    if ((e as DOMException).name !== 'NotFoundError') throw e;
  }
}
export async function available(owner: string, id: string) {
  validate(owner, id);
  const dir = await directory(owner);
  return !!((dir && (await existing(dir, id))) ?? (await fallback(owner, id, 'get')));
}

export async function readLocal(owner: string, id: string) {
  validate(owner, id);
  const dir = await directory(owner);
  const file = (dir && (await existing(dir, id))) ?? (await fallback(owner, id, 'get'));
  return file ? verify(id, file) : undefined;
}

export async function removeLocal(owner: string, id: string) {
  validate(owner, id);
  const dir = await directory(owner);
  if (dir && (await existing(dir, id))) {
    await dir.removeEntry(id);
    return;
  }
  await fallback(owner, id, 'delete');
}

export async function storeLocal(owner: string, id: string, blob: Blob) {
  validate(owner, id);
  checkOwner(owner);
  const dir = await directory(owner);
  if (dir && typeof globalThis.FileSystemFileHandle?.prototype.createWritable === 'function') {
    if (await existing(dir, id)) throw new Error('A receipt already exists here.');
    try {
      const entry = await dir.getFileHandle(id, { create: true });
      const writer = await entry.createWritable();
      try {
        await writer.write(blob);
        await writer.close();
      } catch (error) {
        await writer.abort().catch(() => {});
        throw error;
      }
      await verify(id, await entry.getFile());
    } catch (e) {
      await dir.removeEntry(id).catch(() => {});
      throw e;
    }
  } else {
    await fallback(owner, id, 'add', blob);
    try {
      await verify(id, (await fallback(owner, id, 'get'))!);
    } catch (e) {
      await fallback(owner, id, 'delete');
      throw e;
    }
  }
}
