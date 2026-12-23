import { useCallback, useEffect, useState } from 'react';
import { RefreshCw, Search } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { formatDateTime, type AuditLogItem, type PasswordResetLogItem } from '../lib/types';

export function AuditLogsView() {
  const [tab, setTab] = useState<'audit' | 'resets'>('audit');
  const [logs, setLogs] = useState<AuditLogItem[]>([]);
  const [resets, setResets] = useState<PasswordResetLogItem[]>([]);
  const [actionFilter, setActionFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      if (tab === 'audit') {
        const qs = new URLSearchParams();
        if (actionFilter !== 'ALL') qs.set('action', actionFilter);
        if (search.trim()) qs.set('search', search.trim());
        const res = await apiRequest<{ logs: AuditLogItem[] }>(`/api/admin/audit-logs?${qs.toString()}`);
        setLogs(res.logs);
      } else {
        const res = await apiRequest<{ logs: PasswordResetLogItem[] }>('/api/admin/password-reset-logs');
        setResets(res.logs);
      }
    } finally {
      setLoading(false);
    }
  }, [tab, actionFilter, search]);

  useEffect(() => {
    const t = setTimeout(loadData, 150);
    return () => clearTimeout(t);
  }, [loadData]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-[#E2E8E5]">
        <div>
          <h1 className="font-display text-2xl font-semibold text-[#14201B] tracking-tight">
            Audit Log Keamanan
          </h1>
          <p className="text-sm text-[#596861] mt-1">
            Catatan aktivitas autentikasi dan manajemen akun. Password dan token sesi tidak pernah dicatat.
          </p>
        </div>
        <button
          onClick={loadData}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-[#D4DDD8] bg-white hover:bg-[#F3F6F4] text-sm font-medium text-[#14201B] whitespace-nowrap"
        >
          <RefreshCw className="w-4 h-4" />
          Muat Ulang
        </button>
      </div>

      {/* Tabs */}
      <div className="inline-flex items-center gap-1 p-1 bg-[#EAEFED] rounded-lg">
        <button
          onClick={() => setTab('audit')}
          className={`px-4 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
            tab === 'audit' ? 'bg-white text-[#14201B] shadow-sm' : 'text-[#596861] hover:text-[#14201B]'
          }`}
        >
          Aktivitas Sistem
        </button>
        <button
          onClick={() => setTab('resets')}
          className={`px-4 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
            tab === 'resets' ? 'bg-white text-[#14201B] shadow-sm' : 'text-[#596861] hover:text-[#14201B]'
          }`}
        >
          Riwayat Reset Password
        </button>
      </div>

      {tab === 'audit' ? (
        <>
          <div className="flex flex-col md:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#73827B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari username, aksi, atau target..."
                className="w-full h-10 rounded-lg border border-[#D4DDD8] bg-white pl-10 pr-3.5 text-sm focus:border-[#0F6B4C] focus:outline-none"
              />
            </div>
            <select
              value={actionFilter}
              onChange={(e) => setActionFilter(e.target.value)}
              className="h-10 rounded-lg border border-[#D4DDD8] bg-white px-3 text-sm focus:border-[#0F6B4C] focus:outline-none"
            >
              <option value="ALL">Semua Aktivitas</option>
              <option value="LOGIN_SUCCESS">Login Berhasil</option>
              <option value="LOGIN_FAILED">Login Gagal</option>
              <option value="LOGIN_RATE_LIMITED">Rate Limit Login</option>
              <option value="LOGOUT">Logout</option>
              <option value="USER_CREATED">Pembuatan Akun</option>
              <option value="USER_UPDATED">Pembaruan Akun</option>
              <option value="ROLE_CHANGED">Perubahan Role</option>
              <option value="PERMISSIONS_UPDATED">Perubahan Permission</option>
              <option value="PASSWORD_RESET">Reset Password</option>
              <option value="PASSWORD_CHANGED">Ubah Password</option>
              <option value="USER_DEACTIVATED">Nonaktifkan Akun</option>
              <option value="USER_ACTIVATED">Aktifkan Akun</option>
              <option value="BULK_IMPORT_STUDENTS">Impor Excel Santri</option>
            </select>
          </div>

          <div className="bg-white border border-[#E2E8E5] rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[780px]">
                <thead>
                  <tr className="border-b border-[#E2E8E5] bg-[#F8FAF9] text-xs font-medium text-[#596861]">
                    <th className="py-3 px-4">Waktu</th>
                    <th className="py-3 px-4">Aktor</th>
                    <th className="py-3 px-4">Aktivitas</th>
                    <th className="py-3 px-4">Detail</th>
                    <th className="py-3 px-4">IP Address</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EDF2EF] text-sm">
                  {loading ? (
                    <tr>
                      <td colSpan={5} className="py-10 text-center text-[#6B7A73]">
                        Memuat audit log...
                      </td>
                    </tr>
                  ) : logs.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-10 text-center text-[#6B7A73]">
                        Belum ada catatan aktivitas untuk filter ini.
                      </td>
                    </tr>
                  ) : (
                    logs.map((log) => (
                      <tr key={log.id} className="hover:bg-[#F9FBFA]">
                        <td className="py-3 px-4 font-mono text-xs text-[#596861] tabular-nums whitespace-nowrap">
                          {formatDateTime(log.created_at)}
                        </td>
                        <td className="py-3 px-4 font-mono text-xs text-[#14201B]">
                          {log.actor_username ? `@${log.actor_username}` : 'sistem'}
                        </td>
                        <td className="py-3 px-4 font-medium text-[#14201B]">{log.action}</td>
                        <td className="py-3 px-4 font-mono text-xs text-[#596861] max-w-[320px] truncate">
                          {log.metadata_json ? JSON.stringify(log.metadata_json) : '—'}
                        </td>
                        <td className="py-3 px-4 font-mono text-xs text-[#73827B] tabular-nums">
                          {log.ip_address || '—'}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : (
        <div className="bg-white border border-[#E2E8E5] rounded-xl overflow-hidden">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E2E8E5] bg-[#F8FAF9] text-xs font-medium text-[#596861]">
                <th className="py-3 px-4">Waktu Reset</th>
                <th className="py-3 px-4">Akun Direset</th>
                <th className="py-3 px-4">Dilakukan Oleh</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EDF2EF] text-sm">
              {loading ? (
                <tr>
                  <td colSpan={3} className="py-10 text-center text-[#6B7A73]">
                    Memuat riwayat...
                  </td>
                </tr>
              ) : resets.length === 0 ? (
                <tr>
                  <td colSpan={3} className="py-10 text-center text-[#6B7A73]">
                    Belum ada riwayat reset password oleh administrator.
                  </td>
                </tr>
              ) : (
                resets.map((r) => (
                  <tr key={r.id}>
                    <td className="py-3 px-4 font-mono text-xs text-[#596861] tabular-nums">
                      {formatDateTime(r.created_at)}
                    </td>
                    <td className="py-3 px-4">
                      <span className="font-medium text-[#14201B]">{r.targetName}</span>
                      <span className="ml-2 font-mono text-xs text-[#64746D]">@{r.targetUsername}</span>
                    </td>
                    <td className="py-3 px-4">
                      <span className="text-[#14201B]">{r.resetByName}</span>
                      <span className="ml-2 font-mono text-xs text-[#64746D]">@{r.resetByUsername}</span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
