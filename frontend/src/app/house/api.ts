import { apiFetch, getApiErrorMessage, readApiBody } from '../../shared/api/api-client';
import type { Overview } from './model';

export async function loadHouse(signal?: AbortSignal): Promise<Overview> {
  const response = await apiFetch('/house', { signal, cache: 'no-store' });
  if (!response.ok) throw new Error('Could not load your house project.');
  return response.json();
}

export async function saveHouse(path: string, data: object, receipt?: File, paymentReceipt?: File) {
  let body: BodyInit = JSON.stringify(data);
  if (receipt || paymentReceipt) {
    if ([receipt, paymentReceipt].some((file) => file && file.size > 8388608))
      throw new Error('Choose a receipt up to 8 MB.');
    const form = new FormData();
    form.append('payload', body);
    if (receipt) form.append('receipt', receipt);
    if (paymentReceipt) form.append('paymentReceipt', paymentReceipt);
    body = form;
  }
  const response = await apiFetch('/house/' + path, {
    method: path.startsWith('bills') ? 'POST' : 'PATCH',
    body,
  });
  if (!response.ok)
    throw new Error(getApiErrorMessage(await readApiBody(response), 'Could not save. Try again.'));
  return response.json();
}

export async function fetchReceipt(id: string) {
  const response = await apiFetch('/house/receipts/' + id);
  if (!response.ok) throw new Error('Could not load the receipt.');
  return response.blob();
}
