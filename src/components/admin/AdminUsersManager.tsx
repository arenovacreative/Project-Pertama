import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Edit3,
  KeyRound,
  Loader2,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserX,
  X,
} from 'lucide-react';
import { formatJakartaDateTime } from '../../lib/format';
import { canModifyOrDeleteTargetUser, getRoleLabel } from '../../lib/rbac';
import { supabase } from '../../lib/supabase';
import type { AppUser, Outlet, UserRole } from '../../types/database';

interface AdminUsersManagerProps {
  outlet: Outlet;
  currentUser: AppUser;
  onAuditChanged: () => void;
}

export function AdminUsersManager({
  outlet,
  currentUser,
  onAuditChanged,
}: AdminUsersManagerProps) {
  const [users, setUsers] = useState<AppUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [roleFilter, setRoleFilter] = useState<'ALL' | UserRole>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  // Create modal state
  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newUsername, setNewUsername] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newRole, setNewRole] = useState<'OWNER' | 'KASIR'>('KASIR');
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Edit modal state
  const [editingUser, setEditingUser] = useState<AppUser | null>(null);
  const [editName, setEditName] = useState('');
  const [editUsername, setEditUsername] = useState('');
  const [editRole, setEditRole] = useState<UserRole>('KASIR');
  const [editActive, setEditActive] = useState(true);

  // Reset password modal state
  const [resetUser, setResetUser] = useState<AppUser | null>(null);
  const [resetPasswordVal, setResetPasswordVal] = useState('');

  const fetchUsers = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    setError(null);
    const { data, error: rpcErr } = await supabase.rpc('rbac_list_users', {
      p_role: roleFilter === 'ALL' ? null : roleFilter,
    });
    setLoading(false);
    if (rpcErr) {
      setError(rpcErr.message);
      return;
    }
    setUsers(Array.isArray(data) ? (data as AppUser[]) : []);
  }, [roleFilter]);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.username.toLowerCase().includes(q)
    );
  }, [users, searchQuery]);

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    setSubmitting(true);
    setFormError(null);

    const { error: rpcErr } = await supabase.rpc('rbac_create_user', {
      p_outlet_id: outlet.id,
      p_name: newName.trim(),
      p_email: newEmail.trim(),
      p_username: newUsername.trim(),
      p_password: newPassword,
      p_role: newRole,
    });

    setSubmitting(false);
    if (rpcErr) {
      setFormError(rpcErr.message);
      return;
    }

    setCreateOpen(false);
    setNewName('');
    setNewEmail('');
    setNewUsername('');
    setNewPassword('');
    setNewRole('KASIR');
    await fetchUsers();
    onAuditChanged();
  };

  const openEditModal = (user: AppUser) => {
    setFormError(null);
    setEditingUser(user);
    setEditName(user.name);
    setEditUsername(user.username);
    setEditRole(user.role);
    setEditActive(user.is_active);
  };

  const handleUpdateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !editingUser) return;
    setSubmitting(true);
    setFormError(null);

    const { error: rpcErr } = await supabase.rpc('rbac_update_user', {
      p_user_id: editingUser.id,
      p_name: editName.trim(),
      p_username: editUsername.trim(),
      p_role: editRole,
      p_is_active: editActive,
    });

    setSubmitting(false);
    if (rpcErr) {
      setFormError(rpcErr.message);
      return;
    }

    setEditingUser(null);
    await fetchUsers();
    onAuditChanged();
  };

  const handleToggleActive = async (user: AppUser) => {
    if (!supabase) return;
    const guard = canModifyOrDeleteTargetUser(currentUser, user);
    if (!guard.allowed) {
      setError(guard.reason || 'Aksi tidak diizinkan.');
      return;
    }

    setBusyId(user.id);
    setError(null);
    const { error: rpcErr } = await supabase.rpc('rbac_update_user', {
      p_user_id: user.id,
      p_name: user.name,
      p_username: user.username,
      p_role: user.role,
      p_is_active: !user.is_active,
    });
    setBusyId(null);

    if (rpcErr) {
      setError(rpcErr.message);
      return;
    }
    await fetchUsers();
    onAuditChanged();
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !resetUser) return;
    setSubmitting(true);
    setFormError(null);

    const { error: rpcErr } = await supabase.rpc('rbac_reset_user_password', {
      p_user_id: resetUser.id,
      p_new_password: resetPasswordVal,
    });

    setSubmitting(false);
    if (rpcErr) {
      setFormError(rpcErr.message);
      return;
    }

    setResetUser(null);
    setResetPasswordVal('');
    onAuditChanged();
  };

  const handleDeleteUser = async (user: AppUser) => {
    if (!supabase) return;
    const guard = canModifyOrDeleteTargetUser(currentUser, user);
    if (!guard.allowed) {
      setError(guard.reason || 'Aksi tidak diizinkan.');
      return;
    }
    if (!window.confirm(`Hapus permanen akun "${user.name}" (${user.email})?`)) return;

    setBusyId(user.id);
    setError(null);
    const { error: rpcErr } = await supabase.rpc('rbac_delete_user', {
      p_user_id: user.id,
    });
    setBusyId(null);

    if (rpcErr) {
      setError(rpcErr.message);
      return;
    }
    await fetchUsers();
    onAuditChanged();
  };

  const roleBadgeClass = (role: UserRole) => {
    switch (role) {
      case 'SUPER_ADMIN':
        return 'bg-purple-100 text-purple-800 border-purple-200';
      case 'OWNER':
        return 'bg-amber-100 text-amber-800 border-amber-200';
      case 'KASIR':
        return 'bg-sky-100 text-sky-800 border-sky-200';
    }
  };

  return (
    <div className="space-y-4">
      {/* Header & Controls */}
      <div className="bg-white rounded-2xl border border-stone-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-xl bg-purple-100 text-purple-700 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-extrabold text-stone-900">Manajemen Akun (RBAC)</h2>
            <p className="text-xs text-stone-500">
              Khusus Super Admin • Kelola akun Owner & Kasir secara aman.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setFormError(null);
            setCreateOpen(true);
          }}
          className="min-h-[44px] px-4 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Tambah Akun
        </button>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-2xl border border-stone-200 p-4 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari nama, email, atau username..."
            className="w-full min-h-[44px] pl-10 pr-3 rounded-xl border border-stone-300 text-sm"
          />
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(['ALL', 'SUPER_ADMIN', 'OWNER', 'KASIR'] as const).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRoleFilter(r)}
              className={`min-h-[44px] px-3.5 rounded-xl text-xs font-bold cursor-pointer ${
                roleFilter === r
                  ? 'bg-stone-900 text-white'
                  : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
              }`}
            >
              {r === 'ALL' ? 'Semua Role' : getRoleLabel(r)}
            </button>
          ))}
        </div>
      </div>

      {error ? (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-red-700">
          {error}
        </div>
      ) : null}

      {/* Users Table */}
      <div className="bg-white rounded-2xl border border-stone-200 overflow-hidden">
        {loading ? (
          <div className="p-10 flex justify-center">
            <Loader2 className="w-6 h-6 animate-spin text-amber-600" />
          </div>
        ) : filteredUsers.length === 0 ? (
          <div className="p-10 text-center text-sm text-stone-500">
            Tidak ada akun yang cocok dengan filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-stone-50 border-b border-stone-200 text-xs uppercase text-stone-500">
                <tr>
                  <th className="px-4 py-3">Nama & Username</th>
                  <th className="px-4 py-3">Email</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Dibuat Oleh</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {filteredUsers.map((u) => {
                  const isProtected = u.role === 'SUPER_ADMIN';
                  return (
                    <tr key={u.id} className="hover:bg-stone-50/70">
                      <td className="px-4 py-3">
                        <div className="font-bold text-stone-900">{u.name}</div>
                        <div className="text-xs text-stone-500">@{u.username}</div>
                      </td>
                      <td className="px-4 py-3 text-xs text-stone-700">{u.email}</td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-bold border ${roleBadgeClass(
                            u.role
                          )}`}
                        >
                          {getRoleLabel(u.role)}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-bold ${
                            u.is_active
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-red-100 text-red-700'
                          }`}
                        >
                          {u.is_active ? 'Aktif' : 'Nonaktif'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs text-stone-500">
                        <div>{u.created_by_name || 'Sistem'}</div>
                        <div className="text-[11px] text-stone-400">
                          {formatJakartaDateTime(u.created_at)}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            disabled={isProtected || busyId === u.id}
                            onClick={() => openEditModal(u)}
                            title="Edit Akun & Role"
                            className="min-w-[40px] min-h-[40px] rounded-xl border border-stone-200 text-stone-700 hover:bg-stone-100 disabled:opacity-40 flex items-center justify-center cursor-pointer"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            disabled={isProtected || busyId === u.id}
                            onClick={() => handleToggleActive(u)}
                            title={u.is_active ? 'Nonaktifkan (Suspend)' : 'Aktifkan'}
                            className={`min-w-[40px] min-h-[40px] rounded-xl border flex items-center justify-center disabled:opacity-40 cursor-pointer ${
                              u.is_active
                                ? 'border-amber-200 text-amber-700 hover:bg-amber-50'
                                : 'border-emerald-200 text-emerald-700 hover:bg-emerald-50'
                            }`}
                          >
                            {u.is_active ? (
                              <UserX className="w-4 h-4" />
                            ) : (
                              <UserCheck className="w-4 h-4" />
                            )}
                          </button>
                          <button
                            type="button"
                            disabled={busyId === u.id}
                            onClick={() => {
                              setFormError(null);
                              setResetUser(u);
                              setResetPasswordVal('');
                            }}
                            title="Reset Password"
                            className="min-w-[40px] min-h-[40px] rounded-xl border border-stone-200 text-stone-700 hover:bg-stone-100 flex items-center justify-center cursor-pointer"
                          >
                            <KeyRound className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            disabled={isProtected || busyId === u.id}
                            onClick={() => handleDeleteUser(u)}
                            title="Hapus Akun"
                            className="min-w-[40px] min-h-[40px] rounded-xl border border-red-200 text-red-600 hover:bg-red-50 disabled:opacity-40 flex items-center justify-center cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal: Create User */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-stone-900">Tambah Akun Baru</h3>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-stone-500 hover:bg-stone-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateUser} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">Nama Lengkap *</label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-stone-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">Email *</label>
                <input
                  type="email"
                  required
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-stone-300 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">Username *</label>
                  <input
                    type="text"
                    required
                    value={newUsername}
                    onChange={(e) => setNewUsername(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-stone-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">Role *</label>
                  <select
                    value={newRole}
                    onChange={(e) => setNewRole(e.target.value as 'OWNER' | 'KASIR')}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-stone-300 text-sm bg-white"
                  >
                    <option value="KASIR">Kasir</option>
                    <option value="OWNER">Owner</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">
                  Password (min. 6 karakter) *
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-stone-300 text-sm"
                />
              </div>

              {formError ? <p className="text-xs text-red-600 font-semibold">{formError}</p> : null}

              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[44px] rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-sm cursor-pointer"
              >
                {submitting ? 'Menyimpan...' : 'Buat Akun'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Edit User */}
      {editingUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-stone-900">Edit Akun: {editingUser.email}</h3>
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-stone-500 hover:bg-stone-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleUpdateUser} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">Nama Lengkap *</label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-stone-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">Username *</label>
                <input
                  type="text"
                  required
                  value={editUsername}
                  onChange={(e) => setEditUsername(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-stone-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">Role</label>
                <select
                  value={editRole}
                  onChange={(e) => setEditRole(e.target.value as UserRole)}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-stone-300 text-sm bg-white"
                >
                  <option value="KASIR">Kasir</option>
                  <option value="OWNER">Owner</option>
                </select>
              </div>
              <label className="inline-flex items-center gap-2 text-xs font-bold text-stone-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editActive}
                  onChange={(e) => setEditActive(e.target.checked)}
                />
                Akun Aktif
              </label>

              {formError ? <p className="text-xs text-red-600 font-semibold">{formError}</p> : null}

              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[44px] rounded-xl bg-stone-900 hover:bg-stone-800 text-white font-bold text-sm cursor-pointer"
              >
                {submitting ? 'Menyimpan...' : 'Simpan Perubahan'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Reset Password */}
      {resetUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-stone-900">
                Reset Password: {resetUser.name}
              </h3>
              <button
                type="button"
                onClick={() => setResetUser(null)}
                className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-stone-500 hover:bg-stone-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleResetPassword} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">
                  Password Baru (min. 6 karakter) *
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={resetPasswordVal}
                  onChange={(e) => setResetPasswordVal(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-stone-300 text-sm"
                />
              </div>

              {formError ? <p className="text-xs text-red-600 font-semibold">{formError}</p> : null}

              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[44px] rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-sm cursor-pointer"
              >
                {submitting ? 'Memproses...' : 'Reset Password'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
