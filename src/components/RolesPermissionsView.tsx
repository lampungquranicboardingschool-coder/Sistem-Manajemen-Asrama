import { useEffect, useMemo, useState } from 'react';
import { Save } from 'lucide-react';
import { apiRequest, ApiError } from '../lib/api';
import type { PermissionItem, RoleSummary } from '../lib/types';

interface RolesPermissionsViewProps {
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

export function RolesPermissionsView({ onNotify }: RolesPermissionsViewProps) {
  const [roles, setRoles] = useState<RoleSummary[]>([]);
  const [permissions, setPermissions] = useState<PermissionItem[]>([]);
  const [selectedRoleId, setSelectedRoleId] = useState<string>('');
  const [draftPerms, setDraftPerms] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    apiRequest<{ roles: RoleSummary[]; permissions: PermissionItem[] }>('/api/admin/roles')
      .then((res) => {
        setRoles(res.roles);
        setPermissions(res.permissions);
        if (res.roles[0]) {
          setSelectedRoleId(res.roles[0].id);
          setDraftPerms(new Set(res.roles[0].permissions));
        }
      })
      .catch((err) => onNotify(err instanceof ApiError ? err.message : 'Gagal memuat role.', 'error'))
      .finally(() => setLoading(false));
  }, [onNotify]);

  const selectedRole = useMemo(() => roles.find((r) => r.id === selectedRoleId) ?? null, [roles, selectedRoleId]);

  const groupedPermissions = useMemo(() => {
    const groups = new Map<string, PermissionItem[]>();
    for (const p of permissions) {
      const list = groups.get(p.group) ?? [];
      list.push(p);
      groups.set(p.group, list);
    }
    return Array.from(groups.entries());
  }, [permissions]);

  function selectRole(role: RoleSummary) {
    setSelectedRoleId(role.id);
    setDraftPerms(new Set(role.permissions));
  }

  function togglePerm(name: string) {
    if (selectedRole?.role_name === 'SUPER_ADMIN' && name === 'roles.manage') return;
    setDraftPerms((prev) => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });
  }

  async function handleSave() {
    if (!selectedRole) return;
    setSaving(true);
    try {
      const res = await apiRequest<{ permissions: string[] }>(`/api/admin/roles/${selectedRole.id}/permissions`, {
        method: 'PUT',
        body: JSON.stringify({ permissions: Array.from(draftPerms) }),
      });
      setRoles((prev) =>
        prev.map((r) => (r.id === selectedRole.id ? { ...r, permissions: res.permissions } : r))
      );
      onNotify(`Permission untuk role ${selectedRole.label} berhasil diperbarui.`);
    } catch (err) {
      onNotify(err instanceof ApiError ? err.message : 'Gagal menyimpan permission.', 'error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-[#E2E8E5]">
        <div>
          <h1 className="font-display text-2xl font-semibold text-[#14201B] tracking-tight">
            Role &amp; Permission
          </h1>
          <p className="text-sm text-[#596861] mt-1">
            Atur matriks hak akses granular yang diperiksa langsung di sisi server.
          </p>
        </div>
        {selectedRole && (
          <button
            onClick={handleSave}
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-[#0F6B4C] hover:bg-[#0B573D] disabled:opacity-60 text-white text-sm font-medium whitespace-nowrap"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Menyimpan...' : 'Simpan Permission'}
          </button>
        )}
      </div>

      {loading ? (
        <div className="h-64 rounded-xl border border-[#E2E8E5] bg-white animate-pulse" />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Role selector */}
          <div className="lg:col-span-4 bg-white border border-[#E2E8E5] rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-[#E2E8E5] bg-[#F8FAF9]">
              <p className="text-xs font-medium text-[#596861]">Daftar Role ({roles.length})</p>
            </div>
            <div className="divide-y divide-[#EDF2EF]">
              {roles.map((role) => {
                const active = role.id === selectedRoleId;
                return (
                  <button
                    key={role.id}
                    onClick={() => selectRole(role)}
                    className={`w-full text-left px-4 py-3.5 transition-colors ${
                      active ? 'bg-[#EAF4F0]' : 'hover:bg-[#F9FBFA]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className={`text-sm font-semibold ${active ? 'text-[#0F6B4C]' : 'text-[#14201B]'}`}>
                        {role.label}
                      </span>
                      <span className="font-mono text-xs text-[#64746D] tabular-nums">
                        {role.userCount} akun
                      </span>
                    </div>
                    <p className="font-mono text-[11px] text-[#73827B] mt-0.5">{role.role_name}</p>
                    <p className="text-xs text-[#596861] mt-1 line-clamp-2">{role.description}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Permission checkboxes */}
          <div className="lg:col-span-8 bg-white border border-[#E2E8E5] rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E2E8E5] flex items-center justify-between">
              <div>
                <h2 className="font-display text-base font-semibold text-[#14201B]">
                  {selectedRole?.label}
                </h2>
                <p className="text-xs text-[#64746D] mt-0.5">
                  {draftPerms.size} dari {permissions.length} permission diaktifkan
                </p>
              </div>
            </div>
            <div className="divide-y divide-[#EDF2EF]">
              {groupedPermissions.map(([groupName, items]) => (
                <div key={groupName} className="p-5">
                  <h3 className="text-sm font-semibold text-[#14201B] mb-3">{groupName}</h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {items.map((perm) => {
                      const checked = draftPerms.has(perm.permission_name);
                      const locked =
                        selectedRole?.role_name === 'SUPER_ADMIN' && perm.permission_name === 'roles.manage';
                      return (
                        <label
                          key={perm.id}
                          className={`flex items-start gap-3 p-3 rounded-lg border transition-colors ${
                            checked
                              ? 'border-[#0F6B4C]/30 bg-[#F4FAF7]'
                              : 'border-[#E6ECE9] bg-white hover:bg-[#F9FBFA]'
                          } ${locked ? 'opacity-70 cursor-not-allowed' : 'cursor-pointer'}`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            disabled={locked}
                            onChange={() => togglePerm(perm.permission_name)}
                            className="mt-0.5 accent-[#0F6B4C] w-4 h-4 shrink-0"
                          />
                          <div>
                            <p className="font-mono text-xs font-medium text-[#14201B]">
                              {perm.permission_name}
                            </p>
                            <p className="text-xs text-[#596861] mt-0.5">{perm.description}</p>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
