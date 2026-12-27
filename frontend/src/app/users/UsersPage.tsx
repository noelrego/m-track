import { MoreLink } from '../navigation/MorePage';
import { Search, ChevronRight } from 'lucide-react';

import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';

import { Loader2, Pencil, Plus, RefreshCcw, UserX } from 'lucide-react';
import type { FeatureSettings } from '../../common/features';
import { useAuthStore } from '../store/auth.store';
import { FeatureAccess } from './FeatureAccess';
import { UserRole } from '../../common';
import { apiFetch, getApiErrorMessage, readApiBody } from '../../shared/api/api-client';
import { ConfirmDialog } from '../../shared/components/ConfirmDialog';
import { Modal } from '../../shared/components/Modal';
import { formatLocalDateTime } from '../../shared/utils/date';

enum UserStatus {
  Active = 'active',
  Disabled = 'disabled',
}

interface AdminUserResponse {
  featureAccess: FeatureSettings;
  featureOverrides: FeatureSettings;
  id: string;
  username: string;
  emailId: string;
  firstName: string;
  lastName?: string;
  role: UserRole;
  isRootAdmin: boolean;
  status: UserStatus;
  createdByUserId?: string;
  createdAt: string;
  updatedAt: string;
}

interface UserFormState {
  changes: FeatureSettings;
  confirmPassword: string;
  emailId: string;
  firstName: string;
  lastName: string;
  password: string;
  role: UserRole;
  username: string;
}

interface UserPayload {
  featureAccess?: FeatureSettings;
  emailid: string;
  firstName?: string;
  lastName?: string;
  password?: string;
  role: UserRole;
  username: string;
}

type UserPayloadResult = { error: string; ok: false } | { ok: true; payload: Partial<UserPayload> };

const emptyUserForm: UserFormState = {
  changes: {},
  confirmPassword: '',
  emailId: '',
  firstName: '',
  lastName: '',
  password: '',
  role: UserRole.User,
  username: '',
};

function getUserName(user: AdminUserResponse) {
  return `${user.firstName ?? ''} ${user.lastName ?? ''}`.trim() || user.username;
}

function getRoleLabel(role: UserRole) {
  return role === UserRole.Admin ? 'Admin' : 'User';
}

function getStatusLabel(status: UserStatus) {
  return status === UserStatus.Active ? 'Active' : 'Disabled';
}

function sortUsers(users: AdminUserResponse[]) {
  return [...users].sort(
    (first, second) => new Date(second.createdAt).getTime() - new Date(first.createdAt).getTime(),
  );
}

function UsersPage() {
  const currentUser = useAuthStore((state) => state.user);
  const catalog = currentUser?.featureCatalog ?? [];
  const [users, setUsers] = useState<AdminUserResponse[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isDeactivating, setIsDeactivating] = useState(false);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<AdminUserResponse | null>(null);
  const [deactivateTarget, setDeactivateTarget] = useState<AdminUserResponse | null>(null);
  const [userForm, setUserForm] = useState<UserFormState>(emptyUserForm);

  const [query, setQuery] = useState('');
  const [item, select] = useState<AdminUserResponse | null>(null);
  const [pageError, setPageError] = useState('');
  const [formError, setFormError] = useState('');

  useEffect(() => {
    const controller = new AbortController();

    loadUsers(controller.signal);

    return () => {
      controller.abort();
    };
  }, []);

  async function loadUsers(signal?: AbortSignal) {
    setIsLoading(true);
    setPageError('');

    try {
      const response = await apiFetch('/admin/users', { signal });
      const data = await readApiBody(response);

      if (!response.ok) {
        setPageError(getApiErrorMessage(data, 'Unable to load users.'));
        return;
      }

      if (!signal?.aborted) {
        setUsers(sortUsers(Array.isArray(data) ? data : []));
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
    setEditingUser(null);
    setUserForm(emptyUserForm);
    setFormError('');
    setIsFormOpen(true);
  }

  function openEditModal(user: AdminUserResponse) {
    setEditingUser(user);
    setUserForm({
      changes: {},
      confirmPassword: '',
      emailId: user.emailId,
      firstName: user.firstName ?? '',
      lastName: user.lastName ?? '',
      password: '',
      role: user.role,
      username: user.username,
    });
    setFormError('');
    setIsFormOpen(true);
  }

  function closeFormModal() {
    if (isSaving) {
      return;
    }

    setIsFormOpen(false);
    setEditingUser(null);
    setUserForm(emptyUserForm);
    setFormError('');
  }

  function updateFormField<Field extends keyof UserFormState>(
    field: Field,
    value: UserFormState[Field],
  ) {
    setUserForm((currentForm) => ({
      ...currentForm,
      [field]: value,
    }));
  }

  function buildUserPayload(): UserPayloadResult {
    const username = userForm.username.trim();
    const emailid = userForm.emailId.trim();
    const firstName = userForm.firstName.trim();
    const lastName = userForm.lastName.trim();
    const password = userForm.password;
    const confirmPassword = userForm.confirmPassword;
    const isEditing = Boolean(editingUser);

    if (!username) {
      return { error: 'Username is required.', ok: false };
    }

    if (!emailid) {
      return { error: 'Email is required.', ok: false };
    }

    if (!isEditing && !password) {
      return { error: 'Password is required.', ok: false };
    }

    if (password || confirmPassword) {
      if (password.length < 8) {
        return {
          error: 'Password must be at least 8 characters.',
          ok: false,
        };
      }

      if (password !== confirmPassword) {
        return { error: 'Password and confirm password must match.', ok: false };
      }
    }

    return {
      ok: true,
      payload: {
        ...(username !== editingUser?.username ? { username } : {}),
        ...(emailid !== editingUser?.emailId ? { emailid } : {}),
        ...(userForm.role !== editingUser?.role ? { role: userForm.role } : {}),
        ...(Object.keys(userForm.changes).length ? { featureAccess: userForm.changes } : {}),
        ...(firstName && firstName !== editingUser?.firstName ? { firstName } : {}),
        ...(lastName && lastName !== editingUser?.lastName ? { lastName } : {}),
        ...(password ? { password } : {}),
      },
    };
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError('');

    const result = buildUserPayload();

    if (!result.ok) {
      setFormError(result.error);
      return;
    }

    setIsSaving(true);

    try {
      const response = await apiFetch(
        editingUser ? `/admin/users/${editingUser.id}` : '/admin/users',
        {
          method: editingUser ? 'PATCH' : 'POST',
          body: JSON.stringify(result.payload),
        },
      );
      const data = await readApiBody(response);

      if (!response.ok) {
        setFormError(getApiErrorMessage(data, 'Unable to save user.'));
        return;
      }

      const savedUser = data as AdminUserResponse;

      setUsers((currentUsers) =>
        sortUsers(
          editingUser
            ? currentUsers.map((user) => (user.id === savedUser.id ? savedUser : user))
            : [savedUser, ...currentUsers],
        ),
      );
      setIsFormOpen(false);
      setEditingUser(null);
      setUserForm(emptyUserForm);
      setFormError('');
    } catch {
      setFormError('Unable to reach the API. Please try again.');
    } finally {
      setIsSaving(false);
    }
  }

  async function handleDeactivate() {
    if (!deactivateTarget) {
      return;
    }

    setIsDeactivating(true);
    setPageError('');

    try {
      const response = await apiFetch(`/admin/users/${deactivateTarget.id}/deactivate`, {
        method: 'PATCH',
      });
      const data = await readApiBody(response);

      if (!response.ok) {
        setPageError(getApiErrorMessage(data, 'Unable to deactivate user.'));
        return;
      }

      const updatedUser = data as AdminUserResponse;

      setUsers((currentUsers) =>
        sortUsers(currentUsers.map((user) => (user.id === updatedUser.id ? updatedUser : user))),
      );
      setDeactivateTarget(null);
    } catch {
      setPageError('Unable to reach the API. Please try again.');
    } finally {
      setIsDeactivating(false);
    }
  }

  const filtered = users.filter((row) =>
    [getUserName(row), row.username, row.emailId]
      .join(' ')
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  return (
    <section className="manage-page">
      <MoreLink />
      <header className="page-head">
        <h1>Users</h1>
        <button className="soft-btn" onClick={openCreateModal}>
          <Plus size={17} />
          New user
        </button>
      </header>
      <label className="search-box">
        <Search size={19} />
        <input
          type="search"
          aria-label="Search users"
          placeholder="Search users"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </label>
      <div className="section-head mt-3">
        <small>{filtered.length} accounts</small>
        <button
          className="round"
          disabled={isLoading}
          aria-label="Refresh users"
          onClick={() => loadUsers()}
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
        <p className="empty">{query ? 'No matches.' : 'No users yet.'}</p>
      )}
      {filtered.map((row) => (
        <button key={row.id} className="line-row" onClick={() => select(row)}>
          <span className="avatar">
            {getUserName(row)
              .split(' ')
              .slice(0, 2)
              .map((word) => word[0])
              .join('')
              .toUpperCase()}
          </span>
          <div className="line-copy">
            <b>{getUserName(row)}</b>
            <small className="truncate">
              {row.isRootAdmin ? 'Root admin' : getRoleLabel(row.role)}
            </small>
          </div>
          <small className="status-label" data-active={row.status === UserStatus.Active}>
            {getStatusLabel(row.status)}
          </small>
          <ChevronRight size={20} className="text-zinc-500" />
        </button>
      ))}
      <p className="muted mt-6">
        Edit an account to manage access to House construction and AI Assist.
      </p>
      <Modal title="User details" isOpen={!!item} onClose={() => select(null)}>
        {item && (
          <div className="break-words">
            <h3>{getUserName(item)}</h3>
            <p>
              @{item.username} · {item.emailId}
            </p>
            <p>
              {item.isRootAdmin ? 'Root admin' : getRoleLabel(item.role)} ·{' '}
              {getStatusLabel(item.status)}
            </p>
            <p>
              {item.isRootAdmin
                ? 'All features · Always on'
                : catalog
                    .filter((f) => item.featureAccess?.[f.key])
                    .map((f) => f.label)
                    .join(' · ') || 'No optional features'}
            </p>
            <small>Created {formatLocalDateTime(item.createdAt)}</small>
            <div className="actions mt-6 justify-between">
              <button
                className="pill danger"
                disabled={item.isRootAdmin || item.status !== UserStatus.Active}
                onClick={() => {
                  setDeactivateTarget(item);
                  select(null);
                }}
              >
                <UserX size={17} />
                Deactivate user
              </button>
              <button
                className="primary-btn"
                disabled={item.isRootAdmin}
                onClick={() => {
                  openEditModal(item);
                  select(null);
                }}
              >
                <Pencil size={17} />
                Edit user
              </button>
            </div>
          </div>
        )}
      </Modal>
      <Modal
        description="Choose a role, sign-in details and feature access."
        isOpen={isFormOpen}
        onClose={closeFormModal}
        title={editingUser ? 'Edit user' : 'Create user'}
      >
        <form className="space-y-5" onSubmit={handleSubmit}>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="text-sm font-semibold text-zinc-800">Username</span>
              <input
                autoComplete="username"
                className="mt-2 w-full rounded-md border border-zinc-200 bg-white px-4 py-3 text-sm text-zinc-950 outline-none transition placeholder:text-zinc-400 focus:border-[#f36f4e] focus:ring-4 focus:ring-[#f36f4e]/10"
                maxLength={40}
                onChange={(event) => updateFormField('username', event.target.value)}
                placeholder="jane.user"
                required
                value={userForm.username}
              />
            </label>

            <label className="block">
              <span className="text-sm font-semibold text-zinc-800">Role</span>
              <select
                className="mt-2 w-full rounded-md border border-zinc-200 bg-white px-4 py-3 text-sm text-zinc-950 outline-none transition focus:border-[#f36f4e] focus:ring-4 focus:ring-[#f36f4e]/10"
                onChange={(event) => updateFormField('role', event.target.value as UserRole)}
                value={userForm.role}
              >
                <option value={UserRole.User}>User</option>
                <option value={UserRole.Admin}>Admin</option>
              </select>
            </label>
          </div>

          <label className="block">
            <span className="text-sm font-semibold text-zinc-800">Email</span>
            <input
              autoComplete="email"
              className="mt-2 w-full rounded-md border border-zinc-200 bg-white px-4 py-3 text-sm text-zinc-950 outline-none transition placeholder:text-zinc-400 focus:border-[#f36f4e] focus:ring-4 focus:ring-[#f36f4e]/10"
              maxLength={254}
              onChange={(event) => updateFormField('emailId', event.target.value)}
              placeholder="jane@example.com"
              required
              type="email"
              value={userForm.emailId}
            />
          </label>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="text-sm font-semibold text-zinc-800">First name</span>
              <input
                autoComplete="given-name"
                className="mt-2 w-full rounded-md border border-zinc-200 bg-white px-4 py-3 text-sm text-zinc-950 outline-none transition placeholder:text-zinc-400 focus:border-[#f36f4e] focus:ring-4 focus:ring-[#f36f4e]/10"
                maxLength={80}
                onChange={(event) => updateFormField('firstName', event.target.value)}
                placeholder="Jane"
                value={userForm.firstName}
              />
            </label>

            <label className="block">
              <span className="text-sm font-semibold text-zinc-800">Last name</span>
              <input
                autoComplete="family-name"
                className="mt-2 w-full rounded-md border border-zinc-200 bg-white px-4 py-3 text-sm text-zinc-950 outline-none transition placeholder:text-zinc-400 focus:border-[#f36f4e] focus:ring-4 focus:ring-[#f36f4e]/10"
                maxLength={80}
                onChange={(event) => updateFormField('lastName', event.target.value)}
                placeholder="User"
                value={userForm.lastName}
              />
            </label>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="text-sm font-semibold text-zinc-800">Password</span>
              <input
                autoComplete={editingUser ? 'new-password' : 'new-password'}
                className="mt-2 w-full rounded-md border border-zinc-200 bg-white px-4 py-3 text-sm text-zinc-950 outline-none transition placeholder:text-zinc-400 focus:border-[#f36f4e] focus:ring-4 focus:ring-[#f36f4e]/10"
                maxLength={128}
                minLength={editingUser ? undefined : 8}
                onChange={(event) => updateFormField('password', event.target.value)}
                placeholder="Enter password"
                required={!editingUser}
                type="password"
                value={userForm.password}
              />
            </label>

            <label className="block">
              <span className="text-sm font-semibold text-zinc-800">Confirm password</span>
              <input
                autoComplete="new-password"
                className="mt-2 w-full rounded-md border border-zinc-200 bg-white px-4 py-3 text-sm text-zinc-950 outline-none transition placeholder:text-zinc-400 focus:border-[#f36f4e] focus:ring-4 focus:ring-[#f36f4e]/10"
                maxLength={128}
                minLength={editingUser ? undefined : 8}
                onChange={(event) => updateFormField('confirmPassword', event.target.value)}
                placeholder="Confirm password"
                required={!editingUser}
                type="password"
                value={userForm.confirmPassword}
              />
            </label>
          </div>

          <FeatureAccess
            catalog={catalog}
            role={userForm.role}
            overrides={editingUser?.featureOverrides}
            changes={userForm.changes}
            locked={!!editingUser && editingUser.id === currentUser?.id}
            onChange={(changes) => updateFormField('changes', changes)}
          />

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
              {editingUser ? 'Save changes' : 'Create user'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        confirmLabel="Deactivate user"
        description={deactivateTarget ? `Deactivate "${getUserName(deactivateTarget)}"?` : ''}
        isLoading={isDeactivating}
        isOpen={Boolean(deactivateTarget)}
        onClose={() => {
          if (!isDeactivating) {
            setDeactivateTarget(null);
          }
        }}
        onConfirm={handleDeactivate}
        title="Deactivate user?"
      />
    </section>
  );
}

export default UsersPage;
