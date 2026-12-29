import { SymbolIcon } from '../../shared/components/Visuals';
import { MoreLink } from '../navigation/MorePage';
import { Ellipsis, Search } from 'lucide-react';
import { useQuickAdd } from '../layout/AppShell';
import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';

import { Loader2, Pencil, Plus, RefreshCcw, Trash2 } from 'lucide-react';
import { apiFetch, getApiErrorMessage, readApiBody } from '../../shared/api/api-client';
import { ConfirmDialog } from '../../shared/components/ConfirmDialog';
import { Modal } from '../../shared/components/Modal';
import { formatLocalDateTime } from '../../shared/utils/date';

interface TagResponse {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
}

function TagsPage() {
  const [tags, setTags] = useState<TagResponse[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingTag, setEditingTag] = useState<TagResponse | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<TagResponse | null>(null);
  const [tagName, setTagName] = useState('');
  const { revision } = useQuickAdd();
  const [query, setQuery] = useState('');
  const [item, select] = useState<TagResponse | null>(null);
  const [pageError, setPageError] = useState('');
  const [formError, setFormError] = useState('');

  useEffect(() => {
    const controller = new AbortController();

    loadTags(controller.signal);

    return () => {
      controller.abort();
    };
  }, [revision]);

  async function loadTags(signal?: AbortSignal) {
    setIsLoading(true);
    setPageError('');

    try {
      const response = await apiFetch('/tags', { signal });
      const data = await readApiBody(response);

      if (!response.ok) {
        setPageError(getApiErrorMessage(data, 'Unable to load tags.'));
        return;
      }

      if (!signal?.aborted) {
        setTags(Array.isArray(data) ? data : []);
      }
    } catch {
      if (!signal?.aborted) {
        setPageError('Unable to reach the API. Please try again.');
      }
    } finally {
      if (!signal?.aborted) {
        setIsLoading(false);
      }
    }
  }

  function openCreateModal() {
    setEditingTag(null);
    setTagName('');
    setFormError('');
    setIsFormOpen(true);
  }

  function openEditModal(tag: TagResponse) {
    setEditingTag(tag);
    setTagName(tag.name);
    setFormError('');
    setIsFormOpen(true);
  }

  function closeFormModal() {
    if (isSaving) {
      return;
    }

    setIsFormOpen(false);
    setEditingTag(null);
    setTagName('');
    setFormError('');
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError('');

    const name = tagName.trim();

    if (!name) {
      setFormError('Tag name is required.');
      return;
    }

    setIsSaving(true);

    try {
      const response = await apiFetch(editingTag ? `/tags/${editingTag.id}` : '/tags', {
        method: editingTag ? 'PATCH' : 'POST',
        body: JSON.stringify({ name }),
      });
      const data = await readApiBody(response);

      if (!response.ok) {
        setFormError(getApiErrorMessage(data, 'Unable to save tag.'));
        return;
      }

      const savedTag = data as TagResponse;

      setTags((currentTags) =>
        editingTag
          ? currentTags.map((tag) => (tag.id === savedTag.id ? savedTag : tag))
          : [savedTag, ...currentTags],
      );
      setIsFormOpen(false);
      setEditingTag(null);
      setTagName('');
      setFormError('');
    } catch {
      setFormError('Unable to reach the API. Please try again.');
    } finally {
      setIsSaving(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) {
      return;
    }

    setIsDeleting(true);
    setPageError('');

    try {
      const response = await apiFetch(`/tags/${deleteTarget.id}`, {
        method: 'DELETE',
      });
      const data = await readApiBody(response);

      if (!response.ok) {
        setPageError(getApiErrorMessage(data, 'Unable to delete tag.'));
        return;
      }

      setTags((currentTags) => currentTags.filter((tag) => tag.id !== deleteTarget.id));
      setDeleteTarget(null);
    } catch {
      setPageError('Unable to reach the API. Please try again.');
    } finally {
      setIsDeleting(false);
    }
  }

  const filtered = tags.filter((row) =>
    row.name.toLowerCase().includes(query.trim().toLowerCase()),
  );
  return (
    <section className="manage-page">
      <MoreLink />
      <header className="page-head">
        <h1>Tags</h1>
        <button className="soft-btn" onClick={openCreateModal}>
          <Plus size={17} />
          New tag
        </button>
      </header>
      <label className="search-box">
        <Search size={19} />
        <input
          type="search"
          aria-label="Search tags"
          placeholder="Search tags"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </label>
      <div className="section-head mt-3">
        <small>{filtered.length} tags</small>
        <button
          className="round"
          disabled={isLoading}
          aria-label="Refresh tags"
          onClick={() => loadTags()}
        >
          <RefreshCcw size={16} className={isLoading ? 'animate-spin' : ''} />
        </button>
      </div>
      {pageError && (
        <p role="alert" className="danger">
          {pageError}
        </p>
      )}
      {!filtered.length && !isLoading && (
        <p className="empty">{query ? 'No matches.' : 'No tags yet.'}</p>
      )}
      {filtered.map((row) => (
        <button key={row.id} className="line-row" onClick={() => select(row)}>
          <SymbolIcon kind={'tags'} text={row.name} />
          <div className="line-copy">
            <b>{row.name}</b>
            <small className="truncate">{'Created ' + formatLocalDateTime(row.createdAt)}</small>
          </div>

          <Ellipsis size={20} className="text-zinc-500" />
        </button>
      ))}

      <Modal title="Tag details" isOpen={!!item} onClose={() => select(null)}>
        {item && (
          <div className="break-words">
            <h3>{item.name}</h3>

            <small>Created {formatLocalDateTime(item.createdAt)}</small>
            <div className="actions mt-6 justify-between">
              <button
                className="pill danger"
                onClick={() => {
                  setDeleteTarget(item);
                  select(null);
                }}
              >
                <Trash2 size={17} />
                Delete tag
              </button>
              <button
                className="primary-btn"
                onClick={() => {
                  openEditModal(item);
                  select(null);
                }}
              >
                <Pencil size={17} />
                Edit tag
              </button>
            </div>
          </div>
        )}
      </Modal>
      <Modal
        description="Use a short label like UPI, Food, Movie, or Clothes."
        isOpen={isFormOpen}
        onClose={closeFormModal}
        title={editingTag ? 'Edit tag' : 'Create tag'}
      >
        <form className="space-y-5" onSubmit={handleSubmit}>
          <label className="block">
            <span className="text-sm font-semibold text-zinc-800">Tag name</span>
            <input
              className="mt-2 w-full rounded-md border border-zinc-200 bg-white px-4 py-3 text-sm text-zinc-950 outline-none transition placeholder:text-zinc-400 focus:border-[#00776f] focus:ring-4 focus:ring-[#00776f]/10"
              maxLength={40}
              onChange={(event) => setTagName(event.target.value)}
              placeholder="Food"
              required
              value={tagName}
            />
          </label>

          {formError ? (
            <div className="rounded-md border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
              {formError}
            </div>
          ) : null}

          <div className="flex justify-end gap-3">
            <button
              className="rounded-md border border-zinc-200 bg-white px-4 py-2 text-sm font-semibold text-zinc-700 transition hover:border-zinc-300 hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-60"
              disabled={isSaving}
              onClick={closeFormModal}
              type="button"
            >
              Cancel
            </button>
            <button
              className="inline-flex items-center gap-2 rounded-md bg-[#00776f] px-4 py-2 text-sm font-bold text-white transition hover:bg-[#005950] disabled:cursor-not-allowed disabled:opacity-60"
              disabled={isSaving}
              type="submit"
            >
              {isSaving ? <Loader2 className="animate-spin" size={16} /> : null}
              {editingTag ? 'Save changes' : 'Create tag'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        confirmLabel="Delete tag"
        description={
          deleteTarget
            ? `Delete "${deleteTarget.name}"? Old expenses will no longer show this tag.`
            : ''
        }
        isLoading={isDeleting}
        isOpen={Boolean(deleteTarget)}
        onClose={() => {
          if (!isDeleting) {
            setDeleteTarget(null);
          }
        }}
        onConfirm={handleDelete}
        title="Delete tag?"
      />
    </section>
  );
}

export default TagsPage;
