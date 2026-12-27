import { apiFetch, getApiErrorMessage, readApiBody } from '../../shared/api/api-client';
import type { Overview } from './model';
import {
  account,
  checkOwner,
  isLocal,
  localIds,
  locked,
  prepare,
  readLocal,
  removeLocal,
  storeLocal,
} from './localReceipts';

export class StaleBillError extends Error {}

export async function currentHouse(owner: string, signal?: AbortSignal): Promise<Overview> {
  checkOwner(owner);
  const response = await apiFetch('/house', { signal, cache: 'no-store' });
  if (!response.ok) throw new Error('Could not load your house project.');
  const result = await response.json();
  checkOwner(owner);
  return result;
}

// Write a small recovery record before touching files. Only a fresh, successful
// owner-scoped overview can authorize cleanup after an interrupted request.
const prefix = (owner: string) => 'house.pending.' + owner + '.';
async function reconcile(owner: string, data: Overview) {
  const linked = localIds(data.bills);
  for (const key of Object.keys(localStorage).filter((k) => k.startsWith(prefix(owner)))) {
    const id = key.slice(prefix(owner).length);
    if (!isLocal(id)) continue;
    const waitUntil = Number(localStorage.getItem(key));
    if (!linked.has(id)) {
      if (waitUntil > Date.now()) continue;
      await removeLocal(owner, id);
    }
    localStorage.removeItem(key);
  }
}

export async function loadHouse(signal?: AbortSignal): Promise<Overview> {
  const owner = account();
  return locked(owner, async () => {
    const data = await currentHouse(owner, signal);
    try {
      await reconcile(owner, data);
    } catch {
      data.cleanupPending = true;
    }
    checkOwner(owner);
    return data;
  });
}

export async function saveHouse(
  path: string,
  data: object,
  receipt?: File,
  paymentReceipt?: File,
  method = path.startsWith('bills') ? 'POST' : 'PATCH',
  retire: string[] = [],
) {
  const owner = account();
  if (receipt || paymentReceipt) void navigator.storage?.persist?.().catch(() => false);
  return locked(owner, async () => {
    const payload = { ...data } as { receipt?: string; payment?: { receipt?: string } };
    const created: string[] = [];
    const mark = (id: string, delay = 0) =>
      localStorage.setItem(prefix(owner) + id, String(Date.now() + delay));
    async function stage(file: File) {
      const { id, blob } = await prepare(file);
      checkOwner(owner);
      mark(id, 60000);
      created.push(id);
      await storeLocal(owner, id, blob);
      return id;
    }
    let uncertain = false;
    try {
      if (receipt) payload.receipt = await stage(receipt);
      if (paymentReceipt) {
        if (!payload.payment) throw new Error('A receipt needs a payment.');
        payload.payment = { ...payload.payment, receipt: await stage(paymentReceipt) };
      }
      const old = retire.filter(isLocal);
      for (const id of old) mark(id, 60000);
      checkOwner(owner);
      uncertain = true;
      const response = await apiFetch('/house/' + path, { method, body: JSON.stringify(payload) });
      if (!response.ok) {
        uncertain = response.status >= 500 || response.status === 408;
        if ([404, 409].includes(response.status))
          throw new StaleBillError('This bill changed. Reload to see the latest records.');
        throw new Error(getApiErrorMessage(await readApiBody(response), 'Could not save. Try again.'));
      }
      // The next refresh checks all references, including duplicate submissions.
      for (const id of [...created, ...old]) mark(id);
      checkOwner(owner);
      return await response.json();
    } catch (error) {
      if (uncertain)
        throw new StaleBillError(
          'Save not confirmed. Reload and check this bill before retrying. Local receipts are retained until checked.',
        );
      for (const id of created) {
        try {
          await removeLocal(owner, id);
          localStorage.removeItem(prefix(owner) + id);
        } catch {
          /* retry on refresh */
        }
      }
      if (error instanceof DOMException || error instanceof TypeError)
        throw new Error('Device storage is full or unavailable. Free space or save without a receipt.');
      throw error;
    }
  });
}

export async function fetchReceipt(id: string) {
  const owner = account();
  if (isLocal(id)) {
    const file = await readLocal(owner, id);
    checkOwner(owner);
    if (!file) throw new Error('Missing receipt');
    return file;
  }
  if (!/^[a-f0-9]{24}$/.test(id)) throw new Error('Invalid receipt');
  const response = await apiFetch('/house/receipts/' + id);
  if (!response.ok) throw new Error('Could not load the receipt.');
  const file = await response.blob();
  checkOwner(owner);
  return file;
}

export function changeBill(
  path: string,
  method: 'PUT' | 'DELETE',
  data: object,
  receipt?: File,
  retire?: string[],
) {
  return saveHouse('bills/' + path, data, receipt, undefined, method, retire);
}
