import { useEffect, useState } from 'react';
import { ArrowRight, Building2, Calendar, DoorOpen, FileCheck2, ShieldAlert, Users, Wrench } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { formatDateTime, hasPermission, ROLE_LABELS, type AuthUser, type DashboardSummary } from '../lib/types';

interface DashboardHomeProps {
  user: AuthUser;
  onNavigate: (tab: string) => void;
}

export function DashboardHome({ user, onNavigate }: DashboardHomeProps) {
  const [data, setData] = useState<DashboardSummary | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    apiRequest<DashboardSummary>('/api/dashboard/summary')
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) setError(err.message || 'Gagal memuat ringkasan.');
      });
    return () => {
      active = false;
    };
  }, []);

  const isAdminOrLeader = user.roles.includes('SUPER_ADMIN') || user.roles.includes('PIMPINAN');
  const isGate = user.roles.includes('PETUGAS_GERBANG');
  const isSarpras = user.roles.includes('PETUGAS_SARPRAS');

  return (
    <div className="space-y-6">
      {/* Greeting Header */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 pb-5 border-b border-[#E2E8E5]">
        <div>
          <h1 className="font-display text-2xl font-semibold text-[#14201B] tracking-tight">
            Assalamu’alaikum, {user.full_name}
          </h1>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-[#596861]">
            <span>{user.roles.map((r) => ROLE_LABELS[r]).join(', ')}</span>
            {user.education_unit && (
              <>
                <span aria-hidden="true">·</span>
                <span>{user.education_unit}</span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span className="font-mono text-xs text-[#6B7A73]">@{user.username}</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {hasPermission(user, 'users.create') && (
            <button
              onClick={() => onNavigate('users')}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0F6B4C] hover:bg-[#0B573D] text-white text-sm font-medium transition-colors whitespace-nowrap"
            >
              Kelola Pengguna
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
          {hasPermission(user, 'gate.verify') && !hasPermission(user, 'users.create') && (
            <button
              onClick={() => onNavigate('gate')}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0F6B4C] hover:bg-[#0B573D] text-white text-sm font-medium transition-colors whitespace-nowrap"
            >
              Verifikasi Gerbang
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
          {hasPermission(user, 'permits.request') && !hasPermission(user, 'users.create') && (
            <button
              onClick={() => onNavigate('permits')}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0F6B4C] hover:bg-[#0B573D] text-white text-sm font-medium transition-colors whitespace-nowrap"
            >
              Ajukan Izin
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-[#DC2626]/25 bg-[#FEF2F2] px-4 py-3 text-sm text-[#991B1B]">
          {error}
        </div>
      )}

      {/* KPI Grid (Single Elevation Flat Cards) */}
      {!data ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[0, 1, 2, 3].map((idx) => (
            <div key={idx} className="h-28 rounded-xl border border-[#E2E8E5] bg-white animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {isAdminOrLeader ? (
            <>
              <StatCard
                label="Total Akun Aktif"
                value={data.stats.activeUsers}
                sub={`dari ${data.stats.totalUsers} total pengguna`}
                icon={<Users className="w-4 h-4" />}
              />
              <StatCard
                label="Sesi Login Aktif"
                value={data.stats.activeSessions}
                sub="session terverifikasi saat ini"
                icon={<ShieldAlert className="w-4 h-4" />}
              />
              <StatCard
                label="Izin Menunggu"
                value={data.stats.pendingPermits}
                sub={`${data.stats.activeOutside} santri di luar asrama`}
                icon={<FileCheck2 className="w-4 h-4" />}
              />
              <StatCard
                label="Laporan Fasilitas"
                value={data.stats.openReports}
                sub={`${data.stats.roomCount} kamar · ${data.stats.dormitoryCount} asrama`}
                icon={<Wrench className="w-4 h-4" />}
              />
            </>
          ) : isGate ? (
            <>
              <StatCard
                label="Siap Keluar"
                value={data.stats.approvedReady}
                sub="izin disetujui menunggu verifikasi"
                icon={<FileCheck2 className="w-4 h-4" />}
              />
              <StatCard
                label="Sedang Di Luar"
                value={data.stats.activeOutside}
                sub="belum tercatat kembali"
                icon={<DoorOpen className="w-4 h-4" />}
              />
              <StatCard
                label="Asrama Aktif"
                value={data.stats.dormitoryCount}
                sub="kompleks asrama LQBS"
                icon={<Building2 className="w-4 h-4" />}
              />
              <StatCard
                label="Menunggu Persetujuan"
                value={data.stats.pendingPermits}
                sub="belum dapat keluar gerbang"
                icon={<ShieldAlert className="w-4 h-4" />}
              />
            </>
          ) : isSarpras ? (
            <>
              <StatCard
                label="Laporan Terbuka"
                value={data.stats.openReports}
                sub="perlu penanganan sarpras"
                icon={<Wrench className="w-4 h-4" />}
              />
              <StatCard
                label="Total Inventaris"
                value={data.stats.totalInventory}
                sub="item tercatat di asrama"
                icon={<Building2 className="w-4 h-4" />}
              />
              <StatCard
                label="Jumlah Kamar"
                value={data.stats.roomCount}
                sub={`${data.stats.dormitoryCount} kompleks asrama`}
                icon={<DoorOpen className="w-4 h-4" />}
              />
              <StatCard
                label="Izin Aktif"
                value={data.stats.activeOutside}
                sub="pantauan umum operasional"
                icon={<FileCheck2 className="w-4 h-4" />}
              />
            </>
          ) : (
            <>
              <StatCard
                label={user.roles.includes('ORANG_TUA') ? 'Anak Terhubung' : user.roles.includes('SANTRI') ? 'Status Profil' : 'Santri Binaan'}
                value={data.stats.accessibleStudentCount}
                sub="dalam cakupan akses akun"
                icon={<Users className="w-4 h-4" />}
              />
              <StatCard
                label="Izin Menunggu"
                value={data.stats.pendingPermits}
                sub={`${data.stats.activeOutside} sedang di luar`}
                icon={<FileCheck2 className="w-4 h-4" />}
              />
              <StatCard
                label="Kehadiran Hari Ini"
                value={data.stats.todayAttendance}
                sub="catatan kegiatan tercatat"
                icon={<Calendar className="w-4 h-4" />}
              />
              <StatCard
                label="Laporan Fasilitas"
                value={data.stats.openReports}
                sub="laporan belum selesai"
                icon={<Wrench className="w-4 h-4" />}
              />
            </>
          )}
        </div>
      )}

      {/* Content Grid */}
      {data && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left main table/list */}
          <div className="lg:col-span-7 space-y-6">
            {isAdminOrLeader && data.roleBreakdown.length > 0 && (
              <section className="bg-white border border-[#E2E8E5] rounded-xl overflow-hidden">
                <div className="px-5 py-4 border-b border-[#E2E8E5] flex items-center justify-between">
                  <h2 className="font-display text-base font-semibold text-[#14201B]">
                    Distribusi Akun per Role
                  </h2>
                  {hasPermission(user, 'roles.manage') && (
                    <button
                      onClick={() => onNavigate('roles')}
                      className="text-xs font-medium text-[#0F6B4C] hover:underline whitespace-nowrap"
                    >
                      Atur Permission
                    </button>
                  )}
                </div>
                <div className="divide-y divide-[#EDF2EF]">
                  {data.roleBreakdown.map((item) => (
                    <div key={item.roleName} className="px-5 py-3 flex items-center justify-between text-sm">
                      <div>
                        <span className="font-medium text-[#14201B]">{item.label}</span>
                        <span className="ml-2 font-mono text-xs text-[#73827B]">{item.roleName}</span>
                      </div>
                      <span className="font-mono text-sm font-medium text-[#14201B] tabular-nums">
                        {item.count} akun
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            )}

            <section className="bg-white border border-[#E2E8E5] rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-[#E2E8E5] flex items-center justify-between">
                <h2 className="font-display text-base font-semibold text-[#14201B]">
                  Jadwal Harian Asrama
                </h2>
                {hasPermission(user, 'schedules.read') && (
                  <button
                    onClick={() => onNavigate('info')}
                    className="text-xs font-medium text-[#0F6B4C] hover:underline whitespace-nowrap"
                  >
                    Lihat Semua
                  </button>
                )}
              </div>
              <div className="divide-y divide-[#EDF2EF]">
                {data.nextSchedules.map((sch) => (
                  <div key={sch.id} className="px-5 py-3.5 flex items-start justify-between gap-4">
                    <div>
                      <p className="text-sm font-medium text-[#14201B]">{sch.activity}</p>
                      <p className="text-xs text-[#64746D] mt-0.5">
                        {sch.location} · {sch.day_of_week}
                      </p>
                    </div>
                    <span className="font-mono text-xs font-medium text-[#0F6B4C] tabular-nums whitespace-nowrap shrink-0 mt-0.5">
                      {sch.start_time} – {sch.end_time}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          </div>

          {/* Right column: Recent audit or security info */}
          <div className="lg:col-span-5">
            {data.recentAudit.length > 0 ? (
              <section className="bg-white border border-[#E2E8E5] rounded-xl overflow-hidden">
                <div className="px-5 py-4 border-b border-[#E2E8E5] flex items-center justify-between">
                  <h2 className="font-display text-base font-semibold text-[#14201B]">
                    Aktivitas Autentikasi Terbaru
                  </h2>
                  <button
                    onClick={() => onNavigate('audit')}
                    className="text-xs font-medium text-[#0F6B4C] hover:underline whitespace-nowrap"
                  >
                    Audit Log
                  </button>
                </div>
                <div className="divide-y divide-[#EDF2EF]">
                  {data.recentAudit.map((log) => (
                    <div key={log.id} className="px-5 py-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-medium text-[#14201B] truncate">
                          {formatAuditAction(log.action)}
                        </span>
                        <span className="font-mono text-[11px] text-[#73827B] tabular-nums whitespace-nowrap shrink-0">
                          {formatDateTime(log.created_at)}
                        </span>
                      </div>
                      <p className="text-xs text-[#64746D] mt-0.5">
                        {log.actor_username ? `@${log.actor_username}` : 'Sistem'}
                        {log.ip_address ? ` · ${log.ip_address}` : ''}
                      </p>
                    </div>
                  ))}
                </div>
              </section>
            ) : (
              <section className="bg-white border border-[#E2E8E5] rounded-xl p-5">
                <h2 className="font-display text-base font-semibold text-[#14201B]">
                  Informasi Akun Internal
                </h2>
                <dl className="mt-4 space-y-3 text-sm">
                  <div className="flex items-center justify-between border-b border-[#EDF2EF] pb-2.5">
                    <dt className="text-[#64746D]">Username</dt>
                    <dd className="font-mono text-xs text-[#14201B]">@{user.username}</dd>
                  </div>
                  <div className="flex items-center justify-between border-b border-[#EDF2EF] pb-2.5">
                    <dt className="text-[#64746D]">Unit</dt>
                    <dd className="text-[#14201B]">{user.education_unit || '—'}</dd>
                  </div>
                  <div className="flex items-center justify-between border-b border-[#EDF2EF] pb-2.5">
                    <dt className="text-[#64746D]">Login Terakhir</dt>
                    <dd className="font-mono text-xs text-[#14201B] tabular-nums">
                      {formatDateTime(user.last_login_at)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between">
                    <dt className="text-[#64746D]">Keamanan</dt>
                    <dd className="text-[#0F6B4C] font-medium">Session Internal Aktif</dd>
                  </div>
                </dl>
                <button
                  onClick={() => onNavigate('security')}
                  className="mt-5 w-full py-2.5 px-4 rounded-lg border border-[#D4DDD8] text-sm font-medium text-[#14201B] hover:bg-[#F3F6F4] transition-colors"
                >
                  Ubah Password Akun
                </button>
              </section>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function StatCard({
  label,
  value,
  sub,
  icon,
}: {
  label: string;
  value: number;
  sub: string;
  icon: React.ReactNode;
}) {
  return (
    <div className="bg-white border border-[#E2E8E5] rounded-xl p-5 flex flex-col justify-between">
      <div className="flex items-center justify-between text-[#596861]">
        <span className="text-xs font-medium">{label}</span>
        <span className="text-[#0F6B4C]">{icon}</span>
      </div>
      <div className="mt-3">
        <p className="font-display text-3xl font-semibold text-[#14201B] tabular-nums leading-none">
          {value}
        </p>
        <p className="mt-2 text-xs text-[#6B7A73]">{sub}</p>
      </div>
    </div>
  );
}

function formatAuditAction(action: string): string {
  const map: Record<string, string> = {
    BOOTSTRAP_SUPER_ADMIN: 'Inisialisasi Super Admin',
    LOGIN_SUCCESS: 'Login berhasil',
    LOGIN_FAILED: 'Login gagal',
    LOGIN_RATE_LIMITED: 'Pembatasan percobaan login',
    LOGIN_BLOCKED_INACTIVE: 'Login akun nonaktif',
    LOGOUT: 'Logout',
    PASSWORD_CHANGED: 'Perubahan password',
    PASSWORD_RESET: 'Reset password oleh admin',
    SESSIONS_REVOKED: 'Pencabutan seluruh sesi',
    USER_CREATED: 'Pembuatan akun baru',
    USER_UPDATED: 'Pembaruan data akun',
    USER_ACTIVATED: 'Pengaktifan akun',
    USER_DEACTIVATED: 'Penonaktifan akun',
    USER_DELETED: 'Penghapusan akun',
    ROLE_CHANGED: 'Perubahan role pengguna',
    PERMISSIONS_UPDATED: 'Perubahan matriks permission',
    BULK_IMPORT_STUDENTS: 'Impor massal santri (Excel)',
    PARENT_STUDENT_LINKED: 'Tautan orang tua & santri',
    PERMIT_REQUESTED: 'Pengajuan izin santri',
    PERMIT_APPROVED: 'Persetujuan izin santri',
    PERMIT_REJECTED: 'Penolakan izin santri',
    GATE_CHECK_OUT: 'Santri keluar gerbang',
    GATE_RETURN: 'Santri kembali ke asrama',
  };
  return map[action] || action;
}
