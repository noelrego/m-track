import { apiFetch, getApiErrorMessage, readApiBody } from '../../shared/api/api-client';

export async function journalRequest<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await apiFetch(path, options);
  const body = await readApiBody(response);
  if (!response.ok) throw new Error(getApiErrorMessage(body, 'Unable to load spending journals.'));
  return body as T;
}
