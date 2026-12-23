import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  Download,
  FileSpreadsheet,
  KeyRound,
  Link2,
  Pencil,
  Plus,
  Power,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { apiRequest, ApiError } from '../lib/api';
import {
  formatDateTime,
  hasPermission,
  ROLE_LABELS,
  type AuthUser,
  type ManagedUser,
  type RoleName,
  type StructureMeta,
} from '../lib/types';

interface UsersViewProps {
  currentUser: AuthUser;
  structure: StructureMeta | null;
  onNotify: (message: string, type?: 'success' | 'error') => void;
}

interface ImportedCredential {
  fullName: string;
  username: string;
  initialPassword: string;
  educationUnit: string | null;
  roomLabel: string;
  classId: string | null;
}

export function UsersView({ currentUser, structure, onNotify }: UsersViewProps) {
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editingUser, setEditingUser] = useState<ManagedUser | null>(null);
  const [resetTarget, setResetTarget] = useState<ManagedUser | null>(null);
  const [linkTarget, setLinkTarget] = useState<ManagedUser | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ user: ManagedUser; hasRelations?: boolean; message?: string } | null>(null);
  const [showImportModal, setShowImportModal] = useState(false);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set('search', search.trim());
      if (roleFilter !== 'ALL') qs.set('role', roleFilter);
      if (statusFilter !== 'ALL') qs.set('status', statusFilter);
      const res = await apiRequest<{ users: ManagedUser[] }>(`/api/admin/users?${qs.toString()}`);
      setUsers(res.users);
    } catch (err) {
      onNotify(err instanceof ApiError ? err.message : 'Gagal memuat pengguna.', 'error');
    } finally {
      setLoading(false);
    }
  }, [search, roleFilter, statusFilter, onNotify]);

  useEffect(() => {
    const timer = setTimeout(loadUsers, 180);
    return () => clearTimeout(timer);
  }, [loadUsers]);

  async function handleToggleActive(target: ManagedUser) {
    try {
      await apiRequest(`/api/admin/users/${target.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !target.is_active }),
      });
      onNotify(
        target.is_active
          ? `Akun @${target.username} dinonaktifkan dan sesi aktif telah dicabut.`
          : `Akun @${target.username} diaktifkan kembali.`
      );
      loadUsers();
    } catch (err) {
      onNotify(err instanceof ApiError ? err.message : 'Gagal mengubah status akun.', 'error');
    }
  }

  async function handleRevokeSessions(target: ManagedUser) {
    try {
      const res = await apiRequest<{ sessionsRevoked: number }>(`/api/admin/users/${target.id}/revoke-sessions`, {
        method: 'POST',
      });
      onNotify(`${res.sessionsRevoked} sesi aktif @${target.username} telah diakhiri.`);
      loadUsers();
    } catch (err) {
      onNotify(err instanceof ApiError ? err.message : 'Gagal mencabut sesi.', 'error');
    }
  }

  function handleDelete(target: ManagedUser) {
    setDeleteTarget({ user: target });
  }

  async function confirmDelete(force = false) {
    if (!deleteTarget) return;
    const target = deleteTarget.user;
    try {
      await apiRequest(`/api/admin/users/${target.id}${force ? '?force=true' : ''}`, { method: 'DELETE' });
      onNotify(`Akun @${target.username} berhasil dihapus.`);
      setDeleteTarget(null);
      loadUsers();
    } catch (err) {
      if (err instanceof ApiError && err.code === 'HAS_RELATIONS' && !force) {
        setDeleteTarget({ user: target, hasRelations: true, message: err.message });
      } else {
        onNotify(err instanceof ApiError ? err.message : 'Gagal menghapus akun.', 'error');
        setDeleteTarget(null);
      }
    }
  }

  const studentsList = users.filter((u) => u.roles.includes('SANTRI'));

  function getAssignmentSummary(user: ManagedUser): string {
    const a = user.assignments[0];
    if (!a) return '—';
    const parts: string[] = [];
    if (a.dormitory_id) {
      const d = structure?.dormitories.find((item) => item.id === a.dormitory_id);
      if (d) parts.push(d.name);
    }
    if (a.room_id) {
      const r = structure?.rooms.find((item) => item.id === a.room_id);
      if (r) parts.push(`Kamar ${r.room_number}`);
    }
    if (a.class_id) parts.push(a.class_id);
    return parts.length ? parts.join(' · ') : '—';
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-[#E2E8E5]">
        <div>
          <h1 className="font-display text-2xl font-semibold text-[#14201B] tracking-tight">
            Manajemen Pengguna
          </h1>
          <p className="text-sm text-[#596861] mt-1">
            Buat, ubah role, atur penugasan, reset password, dan impor akun santri secara internal.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {hasPermission(currentUser, 'users.import') && (
            <button
              onClick={() => setShowImportModal(true)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[#D4DDD8] bg-white hover:bg-[#F3F6F4] text-[#14201B] text-sm font-medium transition-colors whitespace-nowrap"
            >
              <FileSpreadsheet className="w-4 h-4 text-[#0F6B4C]" />
              Impor Excel
            </button>
          )}
          {hasPermission(currentUser, 'users.create') && (
            <button
              onClick={() => setShowCreateModal(true)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0F6B4C] hover:bg-[#0B573D] text-white text-sm font-medium transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              Tambah Akun
            </button>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#73827B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama lengkap, username, atau unit pendidikan..."
            className="w-full h-10 rounded-lg border border-[#D4DDD8] bg-white pl-10 pr-3.5 text-sm text-[#14201B] placeholder:text-[#86948D] focus:border-[#0F6B4C] focus:outline-none focus:ring-2 focus:ring-[#0F6B4C]/15"
          />
        </div>
        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
          aria-label="Filter role"
          className="h-10 rounded-lg border border-[#D4DDD8] bg-white px-3 text-sm text-[#14201B] focus:border-[#0F6B4C] focus:outline-none"
        >
          <option value="ALL">Semua Role</option>
          {(Object.keys(ROLE_LABELS) as RoleName[]).map((r) => (
            <option key={r} value={r}>
              {ROLE_LABELS[r]}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          aria-label="Filter status"
          className="h-10 rounded-lg border border-[#D4DDD8] bg-white px-3 text-sm text-[#14201B] focus:border-[#0F6B4C] focus:outline-none"
        >
          <option value="ALL">Semua Status</option>
          <option value="ACTIVE">Aktif</option>
          <option value="INACTIVE">Nonaktif</option>
        </select>
      </div>

      {/* Table */}
      <div className="bg-white border border-[#E2E8E5] rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[860px]">
            <thead>
              <tr className="border-b border-[#E2E8E5] bg-[#F8FAF9] text-xs font-medium text-[#596861]">
                <th className="py-3 px-4">Pengguna</th>
                <th className="py-3 px-4">Role</th>
                <th className="py-3 px-4">Unit &amp; Penugasan</th>
                <th className="py-3 px-4">Login Terakhir</th>
                <th className="py-3 px-4 text-right">Sesi</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EDF2EF] text-sm">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-[#6B7A73]">
                    Memuat data akun...
                  </td>
                </tr>
              ) : users.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center">
                    <p className="text-sm font-medium text-[#14201B]">Tidak ada akun ditemukan</p>
                    <p className="text-xs text-[#6B7A73] mt-1">
                      Sesuaikan filter pencarian atau tambahkan akun baru.
                    </p>
                  </td>
                </tr>
              ) : (
                users.map((u) => (
                  <tr key={u.id} className="hover:bg-[#F9FBFA] transition-colors">
                    <td className="py-3 px-4">
                      <p className="font-medium text-[#14201B]">{u.full_name}</p>
                      <p className="font-mono text-xs text-[#64746D]">@{u.username}</p>
                    </td>
                    <td className="py-3 px-4 text-[#22322B]">
                      {u.roles.map((r) => ROLE_LABELS[r]).join(', ')}
                    </td>
                    <td className="py-3 px-4">
                      <p className="text-[#14201B]">{u.education_unit || '—'}</p>
                      <p className="text-xs text-[#64746D]">{getAssignmentSummary(u)}</p>
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-[#596861] tabular-nums whitespace-nowrap">
                      {formatDateTime(u.last_login_at)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs tabular-nums">
                      {u.activeSessions > 0 ? (
                        <button
                          onClick={() => handleRevokeSessions(u)}
                          title="Klik untuk mengakhiri seluruh sesi aktif"
                          className="text-[#0F6B4C] hover:underline font-medium"
                        >
                          {u.activeSessions} aktif
                        </button>
                      ) : (
                        <span className="text-[#86948D]">0</span>
                      )}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span
                        className={
                          u.is_active
                            ? 'text-xs font-medium text-[#15803D]'
                            : 'text-xs font-medium text-[#B91C1C]'
                        }
                      >
                        {u.is_active ? 'Aktif' : 'Nonaktif'}
                      </span>
                      {u.must_change_password && (
                        <span className="block text-[11px] text-[#B45309] mt-0.5">
                          Wajib ganti password
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        {u.roles.includes('ORANG_TUA') && hasPermission(currentUser, 'parents.link') && (
                          <button
                            onClick={() => setLinkTarget(u)}
                            title="Hubungkan Anak"
                            className="p-2 rounded-md text-[#596861] hover:text-[#0F6B4C] hover:bg-[#EAF4F0] transition-colors"
                          >
                            <Link2 className="w-4 h-4" />
                          </button>
                        )}
                        {hasPermission(currentUser, 'users.update') && (
                          <button
                            onClick={() => setEditingUser(u)}
                            title="Edit Akun"
                            className="p-2 rounded-md text-[#596861] hover:text-[#14201B] hover:bg-[#EDF2EF] transition-colors"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                        )}
                        {hasPermission(currentUser, 'users.reset_password') && (
                          <button
                            onClick={() => setResetTarget(u)}
                            title="Reset Password"
                            className="p-2 rounded-md text-[#596861] hover:text-[#B45309] hover:bg-[#FEF3C7]/60 transition-colors"
                          >
                            <KeyRound className="w-4 h-4" />
                          </button>
                        )}
                        {hasPermission(currentUser, 'users.toggle_active') && u.id !== currentUser.id && (
                          <button
                            onClick={() => handleToggleActive(u)}
                            title={u.is_active ? 'Nonaktifkan Akun' : 'Aktifkan Akun'}
                            className="p-2 rounded-md text-[#596861] hover:text-[#14201B] hover:bg-[#EDF2EF] transition-colors"
                          >
                            <Power className="w-4 h-4" />
                          </button>
                        )}
                        {hasPermission(currentUser, 'users.delete') && u.id !== currentUser.id && (
                          <button
                            onClick={() => handleDelete(u)}
                            title="Hapus Akun"
                            className="p-2 rounded-md text-[#596861] hover:text-[#B91C1C] hover:bg-[#FEE2E2]/70 transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create / Edit Modal */}
      {(showCreateModal || editingUser) && (
        <UserFormModal
          user={editingUser}
          structure={structure}
          onClose={() => {
            setShowCreateModal(false);
            setEditingUser(null);
          }}
          onSaved={(msg) => {
            setShowCreateModal(false);
            setEditingUser(null);
            onNotify(msg);
            loadUsers();
          }}
        />
      )}

      {/* Reset Password Modal */}
      {resetTarget && (
        <ResetPasswordModal
          target={resetTarget}
          onClose={() => setResetTarget(null)}
          onDone={(msg) => {
            setResetTarget(null);
            onNotify(msg);
            loadUsers();
          }}
        />
      )}

      {/* Parent Link Modal */}
      {linkTarget && (
        <ParentLinkModal
          parent={linkTarget}
          students={studentsList}
          onClose={() => setLinkTarget(null)}
          onChanged={() => {
            onNotify('Relasi orang tua & santri diperbarui.');
            loadUsers();
          }}
        />
      )}

      {/* Excel Bulk Import Modal */}
      {showImportModal && (
        <ExcelImportModal
          onClose={() => setShowImportModal(false)}
          onImported={(count) => {
            onNotify(`${count} akun santri berhasil diimpor.`);
            loadUsers();
          }}
        />
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <ModalShell title="Konfirmasi Hapus Akun" onClose={() => setDeleteTarget(null)}>
          <p className="text-sm text-[#374840] leading-relaxed">
            {deleteTarget.hasRelations
              ? deleteTarget.message
              : `Anda yakin ingin menghapus akun @${deleteTarget.user.username} (${deleteTarget.user.full_name}) secara permanen? Tindakan ini tidak dapat dibatalkan.`}
          </p>
          <div className="mt-5 pt-4 border-t border-[#E2E8E5] flex justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setDeleteTarget(null)}
              className="px-4 py-2 rounded-lg border border-[#D4DDD8] text-sm font-medium text-[#596861] hover:bg-[#F3F6F4]"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={() => confirmDelete(Boolean(deleteTarget.hasRelations))}
              className="px-4 py-2 rounded-lg bg-[#B91C1C] hover:bg-[#991B1B] text-white text-sm font-medium"
            >
              {deleteTarget.hasRelations ? 'Tetap Hapus Permanen' : 'Hapus Akun'}
            </button>
          </div>
        </ModalShell>
      )}
    </div>
  );
}

function UserFormModal({
  user,
  structure,
  onClose,
  onSaved,
}: {
  user: ManagedUser | null;
  structure: StructureMeta | null;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const isEdit = Boolean(user);
  const initialAssign = user?.assignments[0];

  const [fullName, setFullName] = useState(user?.full_name || '');
  const [username, setUsername] = useState(user?.username || '');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [role, setRole] = useState<RoleName>(user?.roles[0] || 'SANTRI');
  const [educationUnit, setEducationUnit] = useState(user?.education_unit || 'SMP LQBS');
  const [dormitoryId, setDormitoryId] = useState(initialAssign?.dormitory_id || '');
  const [buildingId, setBuildingId] = useState(initialAssign?.building_id || '');
  const [roomId, setRoomId] = useState(initialAssign?.room_id || '');
  const [classId, setClassId] = useState(initialAssign?.class_id || '');
  const [isActive, setIsActive] = useState(user?.is_active ?? true);
  const [mustChangePassword, setMustChangePassword] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const filteredBuildings = structure?.buildings.filter((b) => !dormitoryId || b.dormitory_id === dormitoryId) ?? [];
  const filteredRooms = structure?.rooms.filter((r) => !buildingId || r.building_id === buildingId) ?? [];

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const assignment =
        dormitoryId || buildingId || roomId || classId
          ? {
              dormitory_id: dormitoryId || null,
              building_id: buildingId || null,
              room_id: roomId || null,
              class_id: classId || null,
              assignment_type: role,
            }
          : null;

      if (isEdit && user) {
        await apiRequest(`/api/admin/users/${user.id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            fullName: fullName.trim(),
            username: username.trim(),
            role,
            educationUnit: educationUnit || null,
            isActive,
            assignment,
          }),
        });
        onSaved(`Akun @${username.trim()} berhasil diperbarui.`);
      } else {
        await apiRequest('/api/admin/users', {
          method: 'POST',
          body: JSON.stringify({
            fullName: fullName.trim(),
            username: username.trim(),
            password,
            confirmPassword,
            role,
            educationUnit: educationUnit || null,
            isActive,
            mustChangePassword,
            assignment,
          }),
        });
        onSaved(`Akun @${username.trim()} berhasil dibuat.`);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Gagal menyimpan akun.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <ModalShell title={isEdit ? 'Edit Akun Pengguna' : 'Buat Akun Pengguna Baru'} onClose={onClose}>
      {error && (
        <div className="mb-4 rounded-lg border border-[#DC2626]/25 bg-[#FEF2F2] px-3.5 py-2.5 text-sm text-[#991B1B]">
          {error}
        </div>
      )}
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field label="Nama Lengkap">
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="input-base"
              required
            />
          </Field>
          <Field label="Username Unik">
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="input-base font-mono"
              placeholder="nama.pengguna"
              required
            />
          </Field>
        </div>

        {!isEdit && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Password Awal">
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="input-base"
                placeholder="Min. 8 karakter (huruf & angka)"
                required
              />
            </Field>
            <Field label="Konfirmasi Password">
              <input
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="input-base"
                required
              />
            </Field>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field label="Role Pengguna">
            <select value={role} onChange={(e) => setRole(e.target.value as RoleName)} className="input-base">
              {(Object.keys(ROLE_LABELS) as RoleName[]).map((r) => (
                <option key={r} value={r}>
                  {ROLE_LABELS[r]}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Unit Pendidikan">
            <select value={educationUnit} onChange={(e) => setEducationUnit(e.target.value)} className="input-base">
              <option value="">—</option>
              {(structure?.educationUnits ?? []).map((unit) => (
                <option key={unit} value={unit}>
                  {unit}
                </option>
              ))}
            </select>
          </Field>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field label="Asrama">
            <select
              value={dormitoryId}
              onChange={(e) => {
                setDormitoryId(e.target.value);
                setBuildingId('');
                setRoomId('');
              }}
              className="input-base"
            >
              <option value="">Tidak ditentukan</option>
              {(structure?.dormitories ?? []).map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Gedung">
            <select
              value={buildingId}
              onChange={(e) => {
                setBuildingId(e.target.value);
                setRoomId('');
              }}
              className="input-base"
            >
              <option value="">Tidak ditentukan</option>
              {filteredBuildings.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </Field>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field label="Kamar">
            <select value={roomId} onChange={(e) => setRoomId(e.target.value)} className="input-base">
              <option value="">Tidak ditentukan</option>
              {filteredRooms.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.room_number}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Kelas / Kelompok Binaan">
            <select value={classId} onChange={(e) => setClassId(e.target.value)} className="input-base">
              <option value="">Tidak ditentukan</option>
              {(structure?.classGroups ?? []).map((cg) => (
                <option key={cg} value={cg}>
                  {cg}
                </option>
              ))}
            </select>
          </Field>
        </div>

        <div className="flex flex-wrap items-center gap-6 pt-1 text-sm text-[#22322B]">
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="accent-[#0F6B4C] w-4 h-4"
            />
            Akun Aktif
          </label>
          {!isEdit && (
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={mustChangePassword}
                onChange={(e) => setMustChangePassword(e.target.checked)}
                className="accent-[#0F6B4C] w-4 h-4"
              />
              Wajib ganti password saat login pertama
            </label>
          )}
        </div>

        <div className="pt-4 border-t border-[#E2E8E5] flex items-center justify-end gap-2.5">
          <button type="button" onClick={onClose} className="px-4 py-2 rounded-lg border border-[#D4DDD8] text-sm font-medium text-[#596861] hover:bg-[#F3F6F4]">
            Batal
          </button>
          <button type="submit" disabled={saving} className="px-5 py-2 rounded-lg bg-[#0F6B4C] hover:bg-[#0B573D] disabled:opacity-60 text-white text-sm font-medium">
            {saving ? 'Menyimpan...' : isEdit ? 'Simpan Perubahan' : 'Buat Akun'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

function ResetPasswordModal({
  target,
  onClose,
  onDone,
}: {
  target: ManagedUser;
  onClose: () => void;
  onDone: (msg: string) => void;
}) {
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const res = await apiRequest<{ message: string }>(`/api/admin/users/${target.id}/reset-password`, {
        method: 'POST',
        body: JSON.stringify({ newPassword, confirmPassword }),
      });
      onDone(res.message);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Gagal mereset password.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <ModalShell title={`Reset Password · @${target.username}`} onClose={onClose}>
      <p className="text-sm text-[#596861] mb-4">
        Seluruh sesi aktif milik <strong>{target.full_name}</strong> akan dicabut otomatis, dan pengguna
        wajib mengganti password saat login berikutnya. Password tidak disimpan atau ditampilkan ulang.
      </p>
      {error && (
        <div className="mb-4 rounded-lg border border-[#DC2626]/25 bg-[#FEF2F2] px-3.5 py-2.5 text-sm text-[#991B1B]">
          {error}
        </div>
      )}
      <form onSubmit={handleSubmit} className="space-y-4">
        <Field label="Password Sementara Baru">
          <input
            type="password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            className="input-base"
            placeholder="Minimal 8 karakter (huruf & angka)"
            required
          />
        </Field>
        <Field label="Konfirmasi Password Baru">
          <input
            type="password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            className="input-base"
            required
          />
        </Field>
        <div className="pt-3 border-t border-[#E2E8E5] flex justify-end gap-2.5">
          <button type="button" onClick={onClose} className="px-4 py-2 rounded-lg border border-[#D4DDD8] text-sm font-medium text-[#596861] hover:bg-[#F3F6F4]">
            Batal
          </button>
          <button type="submit" disabled={saving} className="px-5 py-2 rounded-lg bg-[#B45309] hover:bg-[#92400E] disabled:opacity-60 text-white text-sm font-medium">
            {saving ? 'Mereset...' : 'Reset & Cabut Sesi'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

function ParentLinkModal({
  parent,
  students,
  onClose,
  onChanged,
}: {
  parent: ManagedUser;
  students: ManagedUser[];
  onClose: () => void;
  onChanged: () => void;
}) {
  const [studentId, setStudentId] = useState(students[0]?.id || '');
  const [relationship, setRelationship] = useState('Ayah');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function handleAdd(e: FormEvent) {
    e.preventDefault();
    if (!studentId) return;
    setError(null);
    setSaving(true);
    try {
      await apiRequest('/api/admin/parent-links', {
        method: 'POST',
        body: JSON.stringify({ studentUserId: studentId, parentUserId: parent.id, relationship }),
      });
      onChanged();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Gagal menghubungkan anak.');
    } finally {
      setSaving(false);
    }
  }

  async function handleUnlink(linkId: string) {
    try {
      await apiRequest(`/api/admin/parent-links/${linkId}`, { method: 'DELETE' });
      onChanged();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Gagal menghapus tautan.');
    }
  }

  return (
    <ModalShell title={`Tautan Anak · ${parent.full_name}`} onClose={onClose}>
      {error && (
        <div className="mb-4 rounded-lg border border-[#DC2626]/25 bg-[#FEF2F2] px-3.5 py-2.5 text-sm text-[#991B1B]">
          {error}
        </div>
      )}
      <div className="mb-5">
        <p className="text-xs font-medium text-[#596861] mb-2">Anak yang sudah terhubung:</p>
        {parent.linkedChildren.length === 0 ? (
          <p className="text-sm text-[#73827B]">Belum ada santri yang terhubung.</p>
        ) : (
          <ul className="divide-y divide-[#EDF2EF] border border-[#E2E8E5] rounded-lg">
            {parent.linkedChildren.map((child) => (
              <li key={child.linkId} className="px-3.5 py-2.5 flex items-center justify-between text-sm">
                <div>
                  <span className="font-medium text-[#14201B]">{child.fullName}</span>
                  <span className="ml-2 text-xs text-[#64746D]">
                    @{child.username} · {child.relationship}
                  </span>
                </div>
                <button
                  onClick={() => handleUnlink(child.linkId)}
                  className="text-xs text-[#B91C1C] hover:underline"
                >
                  Putus
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <form onSubmit={handleAdd} className="space-y-3 pt-4 border-t border-[#E2E8E5]">
        <Field label="Pilih Akun Santri">
          <select value={studentId} onChange={(e) => setStudentId(e.target.value)} className="input-base" required>
            {students.length === 0 && <option value="">Belum ada akun santri</option>}
            {students.map((s) => (
              <option key={s.id} value={s.id}>
                {s.full_name} (@{s.username})
              </option>
            ))}
          </select>
        </Field>
        <Field label="Hubungan">
          <select value={relationship} onChange={(e) => setRelationship(e.target.value)} className="input-base">
            <option value="Ayah">Ayah</option>
            <option value="Ibu">Ibu</option>
            <option value="Wali">Wali</option>
          </select>
        </Field>
        <div className="pt-2 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="px-4 py-2 rounded-lg border border-[#D4DDD8] text-sm font-medium text-[#596861]">
            Tutup
          </button>
          <button type="submit" disabled={saving || students.length === 0} className="px-4 py-2 rounded-lg bg-[#0F6B4C] text-white text-sm font-medium disabled:opacity-60">
            Hubungkan
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

function ExcelImportModal({
  onClose,
  onImported,
}: {
  onClose: () => void;
  onImported: (count: number) => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{
    importedCount: number;
    errorCount: number;
    credentials: ImportedCredential[];
    errors: Array<{ row: number; reason: string }>;
  } | null>(null);

  async function handleDownloadTemplate() {
    const res = await fetch('/api/admin/users/import-template', {
      credentials: 'include',
      headers: { 'X-Requested-With': 'LQBS-Web' },
    });
    if (!res.ok) {
      setError('Gagal mengunduh template Excel.');
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'template-impor-santri-lqbs.xlsx';
    link.click();
    URL.revokeObjectURL(url);
  }

  async function handleUpload(e: FormEvent) {
    e.preventDefault();
    if (!file) {
      setError('Pilih file Excel (.xlsx) terlebih dahulu.');
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('Gagal membaca file.'));
        reader.readAsDataURL(file);
      });

      const res = await apiRequest<{
        importedCount: number;
        errorCount: number;
        credentials: ImportedCredential[];
        errors: Array<{ row: number; reason: string }>;
      }>('/api/admin/users/import-excel', {
        method: 'POST',
        body: JSON.stringify({ fileBase64: base64 }),
      });

      setResult(res);
      if (res.importedCount > 0) {
        onImported(res.importedCount);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Gagal mengimpor file Excel.');
    } finally {
      setLoading(false);
    }
  }

  function exportCsv() {
    if (!result) return;
    const rows = [
      ['Nama Lengkap', 'Username', 'Password Awal', 'Unit Pendidikan', 'Kamar', 'Kelas'],
      ...result.credentials.map((c) => [
        c.fullName,
        c.username,
        c.initialPassword,
        c.educationUnit || '',
        c.roomLabel,
        c.classId || '',
      ]),
    ];
    const safeCell = (raw: string | null | undefined) => {
      const str = String(raw ?? '');
      const neutralized = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
      return `"${neutralized.replace(/"/g, '""')}"`;
    };
    const csv = rows.map((row) => row.map(safeCell).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'distribusi-kredensial-santri-lqbs.csv';
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <ModalShell title="Impor Massal Akun Santri (Excel)" onClose={onClose} wide>
      {!result ? (
        <form onSubmit={handleUpload} className="space-y-4">
          <p className="text-sm text-[#596861]">
            Unggah file <code className="font-mono text-xs">.xlsx</code> sesuai template resmi. Sistem akan
            membuat username unik secara otomatis, menghasilkan password awal kuat, dan mewajibkan pergantian
            password saat login pertama.
          </p>

          <button
            type="button"
            onClick={handleDownloadTemplate}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-[#D4DDD8] text-sm font-medium text-[#0F6B4C] hover:bg-[#EAF4F0] transition-colors"
          >
            <Download className="w-4 h-4" />
            Unduh Template Excel (.xlsx)
          </button>

          {error && (
            <div className="rounded-lg border border-[#DC2626]/25 bg-[#FEF2F2] px-3.5 py-2.5 text-sm text-[#991B1B]">
              {error}
            </div>
          )}

          <div>
            <label htmlFor="excel-file" className="block text-sm font-medium text-[#22322B] mb-1.5">
              Pilih File Excel (.xlsx)
            </label>
            <input
              id="excel-file"
              type="file"
              accept=".xlsx"
              onChange={(e) => setFile(e.target.files?.[0] || null)}
              className="block w-full text-sm text-[#596861] file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border file:border-[#D4DDD8] file:bg-[#F8FAF9] file:text-sm file:font-medium file:text-[#14201B] hover:file:bg-[#EDF2EF]"
              required
            />
          </div>

          <div className="pt-3 border-t border-[#E2E8E5] flex justify-end gap-2.5">
            <button type="button" onClick={onClose} className="px-4 py-2 rounded-lg border border-[#D4DDD8] text-sm font-medium text-[#596861]">
              Batal
            </button>
            <button type="submit" disabled={loading || !file} className="px-5 py-2 rounded-lg bg-[#0F6B4C] text-white text-sm font-medium disabled:opacity-60">
              {loading ? 'Memproses...' : 'Impor Akun'}
            </button>
          </div>
        </form>
      ) : (
        <div className="space-y-4">
          <div className="rounded-lg border border-[#B45309]/25 bg-[#FFFBEB] px-4 py-3 text-sm text-[#92400E]">
            <strong>Distribusi Sekali Tampil:</strong> Unduh daftar kredensial awal di bawah ini sekarang.
            Password hanya disimpan dalam bentuk hash bcrypt di database dan tidak akan ditampilkan kembali.
          </div>

          <div className="flex items-center justify-between">
            <p className="text-sm text-[#14201B]">
              Berhasil: <strong>{result.importedCount}</strong> · Gagal: <strong>{result.errorCount}</strong>
            </p>
            {result.credentials.length > 0 && (
              <button
                type="button"
                onClick={exportCsv}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#0F6B4C] text-white text-xs font-medium hover:bg-[#0B573D]"
              >
                <Download className="w-3.5 h-3.5" />
                Unduh CSV Kredensial
              </button>
            )}
          </div>

          {result.credentials.length > 0 && (
            <div className="max-h-72 overflow-y-auto border border-[#E2E8E5] rounded-lg">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F8FAF9] border-b border-[#E2E8E5] text-[#596861]">
                  <tr>
                    <th className="py-2 px-3">Nama</th>
                    <th className="py-2 px-3">Username</th>
                    <th className="py-2 px-3">Password Awal</th>
                    <th className="py-2 px-3">Kamar</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EDF2EF]">
                  {result.credentials.map((c) => (
                    <tr key={c.username}>
                      <td className="py-2 px-3 text-[#14201B]">{c.fullName}</td>
                      <td className="py-2 px-3 font-mono text-[#0F6B4C]">{c.username}</td>
                      <td className="py-2 px-3 font-mono text-[#14201B]">{c.initialPassword}</td>
                      <td className="py-2 px-3 text-[#596861]">{c.roomLabel}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {result.errors.length > 0 && (
            <div className="text-xs text-[#991B1B] space-y-1">
              {result.errors.map((errItem) => (
                <p key={errItem.row}>
                  Baris {errItem.row}: {errItem.reason}
                </p>
              ))}
            </div>
          )}

          <div className="pt-3 border-t border-[#E2E8E5] flex justify-end">
            <button onClick={onClose} className="px-5 py-2 rounded-lg border border-[#D4DDD8] text-sm font-medium text-[#14201B]">
              Selesai
            </button>
          </div>
        </div>
      )}
    </ModalShell>
  );
}

function ModalShell({
  title,
  onClose,
  children,
  wide = false,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  wide?: boolean;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 overflow-y-auto">
      <div className={`w-full ${wide ? 'max-w-2xl' : 'max-w-lg'} bg-white rounded-xl border border-[#DCE4DF] overflow-hidden my-8`}>
        <div className="px-6 py-4 border-b border-[#E2E8E5] flex items-center justify-between">
          <h3 className="font-display text-base font-semibold text-[#14201B]">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="p-1.5 rounded-md text-[#64746D] hover:text-[#14201B] hover:bg-[#EDF2EF]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-6 max-h-[80vh] overflow-y-auto [&_input.input-base]:w-full [&_input.input-base]:h-10 [&_input.input-base]:rounded-lg [&_input.input-base]:border [&_input.input-base]:border-[#D4DDD8] [&_input.input-base]:bg-[#FAFBFB] [&_input.input-base]:px-3 [&_input.input-base]:text-sm [&_select.input-base]:w-full [&_select.input-base]:h-10 [&_select.input-base]:rounded-lg [&_select.input-base]:border [&_select.input-base]:border-[#D4DDD8] [&_select.input-base]:bg-[#FAFBFB] [&_select.input-base]:px-3 [&_select.input-base]:text-sm">
          {children}
        </div>
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="block text-xs font-medium text-[#374840] mb-1.5">{label}</label>
      {children}
    </div>
  );
}
