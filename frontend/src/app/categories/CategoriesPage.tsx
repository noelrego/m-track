import { SymbolIcon } from '../../shared/components/Visuals';
import { MoreLink } from '../navigation/MorePage';
import { Ellipsis } from 'lucide-react';

import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';

import { Loader2, Pencil, Plus, RefreshCcw, Trash2 } from 'lucide-react';
import { apiFetch, getApiErrorMessage, readApiBody } from '../../shared/api/api-client';
import { ConfirmDialog } from '../../shared/components/ConfirmDialog';
import { Modal } from '../../shared/components/Modal';
import { formatLocalDateTime } from '../../shared/utils/date';

interface CategoryResponse {
  id: string;
  name: string;
  description?: string;
  isActive: boolean;
  sortOrder: number;
  createdByUserId?: string;
  createdAt: string;
  updatedAt: string;
}

interface CategoryFormState {
  description: string;
  isActive: boolean;
  name: string;
  sortOrder: string;
}

interface CategoryPayload {
  description?: string;
  isActive?: boolean;
  name: string;
  sortOrder?: number;
}

type CategoryPayloadResult = { error: string; ok: false } | { ok: true; payload: CategoryPayload };

const emptyCategoryForm: CategoryFormState = {
  description: '',
  isActive: true,
  name: '',
  sortOrder: '',
};

function sortCategories(categories: CategoryResponse[]) {
  return [...categories].sort((first, second) => {
    if (first.sortOrder !== second.sortOrder) {
      return first.sortOrder - second.sortOrder;
    }

    return first.name.localeCompare(second.name);
  });
}

function CategoriesPage() {
  const [categories, setCategories] = useState<CategoryResponse[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<CategoryResponse | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CategoryResponse | null>(null);
  const [categoryForm, setCategoryForm] = useState<CategoryFormState>(emptyCategoryForm);

  const [query, setQuery] = useState('');
  const [item, select] = useState<CategoryResponse | null>(null);
  const [pageError, setPageError] = useState('');
  const [formError, setFormError] = useState('');

  useEffect(() => {
    const controller = new AbortController();

    loadCategories(controller.signal);

    return () => {
      controller.abort();
    };
  }, []);

  async function loadCategories(signal?: AbortSignal) {
    setIsLoading(true);
    setPageError('');

    try {
      const response = await apiFetch('/admin/categories', { signal });
      const data = await readApiBody(response);

      if (!response.ok) {
        setPageError(getApiErrorMessage(data, 'Unable to load categories.'));
        return;
      }

      if (!signal?.aborted) {
        setCategories(sortCategories(Array.isArray(data) ? data : []));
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
    setEditingCategory(null);
    setCategoryForm(emptyCategoryForm);
    setFormError('');
    setIsFormOpen(true);
  }

  function openEditModal(category: CategoryResponse) {
    setEditingCategory(category);
    setCategoryForm({
      description: category.description ?? '',
      isActive: category.isActive,
      name: category.name,
      sortOrder: String(category.sortOrder ?? ''),
    });
    setFormError('');
    setIsFormOpen(true);
  }

  function closeFormModal() {
    if (isSaving) {
      return;
    }

    setIsFormOpen(false);
    setEditingCategory(null);
    setCategoryForm(emptyCategoryForm);
    setFormError('');
  }

  function updateFormField<Field extends keyof CategoryFormState>(
    field: Field,
    value: CategoryFormState[Field],
  ) {
    setCategoryForm((currentForm) => ({
      ...currentForm,
      [field]: value,
    }));
  }

  function buildCategoryPayload(): CategoryPayloadResult {
    const name = categoryForm.name.trim();
    const description = categoryForm.description.trim();
    const sortOrder =
      categoryForm.sortOrder.trim() === '' ? undefined : Number(categoryForm.sortOrder);

    if (!name) {
      return { error: 'Category name is required.', ok: false };
    }

    if (
      sortOrder !== undefined &&
      (!Number.isInteger(sortOrder) || sortOrder < 0 || sortOrder > 1000)
    ) {
      return {
        error: 'Sort order must be a whole number from 0 to 1000.',
        ok: false,
      };
    }

    return {
      ok: true,
      payload: {
        name,
        ...(description ? { description } : {}),
        ...(sortOrder !== undefined ? { sortOrder } : {}),
        ...(editingCategory ? { isActive: categoryForm.isActive } : {}),
      },
    };
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError('');

    const result = buildCategoryPayload();

    if (!result.ok) {
      setFormError(result.error);
      return;
    }

    setIsSaving(true);

    try {
      const response = await apiFetch(
        editingCategory ? `/admin/categories/${editingCategory.id}` : '/admin/categories',
        {
          method: editingCategory ? 'PATCH' : 'POST',
          body: JSON.stringify(result.payload),
        },
      );
      const data = await readApiBody(response);

      if (!response.ok) {
        setFormError(getApiErrorMessage(data, 'Unable to save category.'));
        return;
      }

      const savedCategory = data as CategoryResponse;

      setCategories((currentCategories) =>
        sortCategories(
          editingCategory
            ? currentCategories.map((category) =>
                category.id === savedCategory.id ? savedCategory : category,
              )
            : [savedCategory, ...currentCategories],
        ),
      );
      setIsFormOpen(false);
      setEditingCategory(null);
      setCategoryForm(emptyCategoryForm);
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
      const response = await apiFetch(`/admin/categories/${deleteTarget.id}`, {
        method: 'DELETE',
      });
      const data = await readApiBody(response);

      if (!response.ok) {
        setPageError(getApiErrorMessage(data, 'Unable to delete category.'));
        return;
      }

      const updatedCategory = data as CategoryResponse;

      setCategories((currentCategories) =>
        sortCategories(
          currentCategories.map((category) =>
            category.id === updatedCategory.id ? updatedCategory : category,
          ),
        ),
      );
      setDeleteTarget(null);
    } catch {
      setPageError('Unable to reach the API. Please try again.');
    } finally {
      setIsDeleting(false);
    }
  }

  const filtered = categories.filter((row) => !query || row.isActive === (query === 'Active'));
  return (
    <section className="manage-page">
      <MoreLink />
      <header className="page-head">
        <h1>Categories</h1>
        <button className="soft-btn" onClick={openCreateModal}>
          <Plus size={17} />
          New category
        </button>
      </header>
      <div className="segmented" role="group" aria-label="Category status">
        {['', 'Active', 'Inactive'].map((k) => (
          <button key={k} onClick={() => setQuery(k)} aria-pressed={query === k}>
            {k || 'All'}
          </button>
        ))}
      </div>
      <div className="section-head mt-3">
        <small>{filtered.length} categories</small>
        <button
          className="round"
          disabled={isLoading}
          aria-label="Refresh categories"
          onClick={() => loadCategories()}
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
        <p className="empty">{query ? 'No matches.' : 'No categories yet.'}</p>
      )}
      {filtered.map((row) => (
        <button key={row.id} className="line-row" onClick={() => select(row)}>
          <SymbolIcon kind={row.name.toLowerCase()} text={row.name} />
          <div className="line-copy">
            <b>{row.name}</b>
            <small className="truncate">
              {row.description || 'Created ' + formatLocalDateTime(row.createdAt)}
            </small>
          </div>
          <small className="status-label" data-active={row.isActive}>
            {row.isActive ? 'Active' : 'Inactive'}
          </small>
          <Ellipsis size={20} className="text-zinc-500" />
        </button>
      ))}

      <Modal title="Category details" isOpen={!!item} onClose={() => select(null)}>
        {item && (
          <div className="break-words">
            <h3>{item.name}</h3>
            <p>{item.description}</p>
            <small>Created {formatLocalDateTime(item.createdAt)}</small>
            <div className="actions mt-6 justify-between">
              <button
                className="pill danger"
                disabled={!item.isActive}
                onClick={() => {
                  setDeleteTarget(item);
                  select(null);
                }}
              >
                <Trash2 size={17} />
                Delete category
              </button>
              <button
                className="primary-btn"
                onClick={() => {
                  openEditModal(item);
                  select(null);
                }}
              >
                <Pencil size={17} />
                Edit category
              </button>
            </div>
          </div>
        )}
      </Modal>
      <Modal
        description="Categories become the main grouping for expenses and reports."
        isOpen={isFormOpen}
        onClose={closeFormModal}
        title={editingCategory ? 'Edit category' : 'Create category'}
      >
        <form className="space-y-5" onSubmit={handleSubmit}>
          <label className="block">
            <span className="text-sm font-semibold text-zinc-800">Category name</span>
            <input
              className="mt-2 w-full rounded-md border border-zinc-200 bg-white px-4 py-3 text-sm text-zinc-950 outline-none transition placeholder:text-zinc-400 focus:border-[#f36f4e] focus:ring-4 focus:ring-[#f36f4e]/10"
              maxLength={60}
              onChange={(event) => updateFormField('name', event.target.value)}
              placeholder="Needs"
              required
              value={categoryForm.name}
            />
          </label>

          <label className="block">
            <span className="text-sm font-semibold text-zinc-800">Description</span>
            <textarea
              className="mt-2 min-h-24 w-full resize-none rounded-md border border-zinc-200 bg-white px-4 py-3 text-sm text-zinc-950 outline-none transition placeholder:text-zinc-400 focus:border-[#f36f4e] focus:ring-4 focus:ring-[#f36f4e]/10"
              maxLength={240}
              onChange={(event) => updateFormField('description', event.target.value)}
              placeholder="Daily essentials like food and groceries"
              value={categoryForm.description}
            />
          </label>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="text-sm font-semibold text-zinc-800">Sort order</span>
              <input
                className="mt-2 w-full rounded-md border border-zinc-200 bg-white px-4 py-3 text-sm text-zinc-950 outline-none transition placeholder:text-zinc-400 focus:border-[#f36f4e] focus:ring-4 focus:ring-[#f36f4e]/10"
                min={0}
                max={1000}
                onChange={(event) => updateFormField('sortOrder', event.target.value)}
                placeholder="10"
                type="number"
                value={categoryForm.sortOrder}
              />
            </label>

            {editingCategory ? (
              <label className="flex items-center justify-between gap-4 rounded-md border border-zinc-200 bg-white px-4 py-3">
                <span>
                  <span className="block text-sm font-semibold text-zinc-800">Active</span>
                  <span className="mt-1 block text-xs text-zinc-500">Show in expense forms</span>
                </span>
                <input
                  checked={categoryForm.isActive}
                  className="size-5 accent-[#f36f4e]"
                  onChange={(event) => updateFormField('isActive', event.target.checked)}
                  type="checkbox"
                />
              </label>
            ) : null}
          </div>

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
              className="inline-flex items-center gap-2 rounded-md bg-[#f36f4e] px-4 py-2 text-sm font-bold text-white transition hover:bg-[#dc5f42] disabled:cursor-not-allowed disabled:opacity-60"
              disabled={isSaving}
              type="submit"
            >
              {isSaving ? <Loader2 className="animate-spin" size={16} /> : null}
              {editingCategory ? 'Save changes' : 'Create category'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        confirmLabel="Delete category"
        description={
          deleteTarget
            ? `Delete "${deleteTarget.name}"? It will be marked inactive so old expenses keep their history.`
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
        title="Delete category?"
      />
    </section>
  );
}

export default CategoriesPage;
