import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Check, QrCode, Save, X } from 'lucide-react';
import { apiRequest, ApiError } from '../lib/api';
import {
  formatDateTime,
  hasPermission,
  type AnnouncementItem,
  type AuthUser,
  type FacilityReportItem,
  type InventoryItem,
  type LeavePermitItem,
  type ScheduleItem,
  type StructureMeta,
  type StudentRecord,
} from '../lib/types';

/* ------------------- 1. STUDENTS & PEMBINAAN ------------------- */
export function StudentsView({
  user,
  onNotify,
}: {
  user: AuthUser;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}) {
  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<StudentRecord | null>(null);
  const [activityName, setActivityName] = useState('Halaqah Tahfidz Pagi');
  const [attStatus, setAttStatus] = useState('HADIR');
  const [noteCategory, setNoteCategory] = useState('Pembinaan Ibadah');
  const [noteText, setNoteText] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ students: StudentRecord[] }>('/api/students');
      setStudents(res.students);
      if (selected) {
        const refreshed = res.students.find((s) => s.id === selected.id) ?? null;
        setSelected(refreshed);
      }
    } catch (err) {
      onNotify(err instanceof ApiError ? err.message : 'Gagal memuat data santri.', 'error');
    } finally {
      setLoading(false);
    }
  }, [onNotify, selected]);

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function submitAttendance(e: FormEvent) {
    e.preventDefault();
    if (!selected) return;
    try {
      await apiRequest('/api/attendance', {
        method: 'POST',
        body: JSON.stringify({ studentUserId: selected.id, activityName, status: attStatus }),
      });
      onNotify('Kehadiran santri berhasil dicatat.');
      load();
    } catch (err) {
      onNotify(err instanceof ApiError ? err.message : 'Gagal mencatat kehadiran.', 'error');
    }
  }

  async function submitNote(e: FormEvent) {
    e.preventDefault();
    if (!selected || noteText.trim().length < 3) return;
    try {
      await apiRequest('/api/counseling', {
        method: 'POST',
        body: JSON.stringify({ studentUserId: selected.id, category: noteCategory, note: noteText.trim() }),
      });
      setNoteText('');
      onNotify('Catatan pembinaan berhasil disimpan.');
      load();
    } catch (err) {
      onNotify(err instanceof ApiError ? err.message : 'Gagal menyimpan catatan.', 'error');
    }
  }

  const title = user.roles.includes('SANTRI')
    ? 'Profil & Kamar Saya'
    : user.roles.includes('ORANG_TUA')
      ? 'Informasi Anak Terhubung'
      : 'Data Santri & Pembinaan';

  return (
    <div className="space-y-5">
      <div className="pb-4 border-b border-[#E2E8E5]">
        <h1 className="font-display text-2xl font-semibold text-[#14201B] tracking-tight">{title}</h1>
        <p className="text-sm text-[#596861] mt-1">
          Data yang ditampilkan dibatasi secara otomatis oleh otorisasi server sesuai role dan penugasan Anda.
        </p>
      </div>

      {loading ? (
        <div className="h-48 rounded-xl border border-[#E2E8E5] bg-white animate-pulse" />
      ) : students.length === 0 ? (
        <div className="bg-white border border-[#E2E8E5] rounded-xl p-10 text-center">
          <p className="text-sm font-medium text-[#14201B]">Belum ada data santri dalam cakupan akses Anda.</p>
          <p className="text-xs text-[#6B7A73] mt-1">
            Hubungi Super Admin atau Kepala Asrama untuk pengaturan penugasan kamar atau tautan orang tua.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className={`${selected ? 'lg:col-span-6' : 'lg:col-span-12'} bg-white border border-[#E2E8E5] rounded-xl overflow-hidden`}>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E2E8E5] bg-[#F8FAF9] text-xs font-medium text-[#596861]">
                    <th className="py-3 px-4">Santri</th>
                    <th className="py-3 px-4">Asrama &amp; Kamar</th>
                    <th className="py-3 px-4">Kelas</th>
                    <th className="py-3 px-4">Unit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EDF2EF] text-sm">
                  {students.map((st) => (
                    <tr
                      key={st.id}
                      onClick={() => setSelected(st)}
                      className={`cursor-pointer transition-colors ${
                        selected?.id === st.id ? 'bg-[#EAF4F0]' : 'hover:bg-[#F9FBFA]'
                      }`}
                    >
                      <td className="py-3 px-4">
                        <p className="font-medium text-[#14201B]">{st.full_name}</p>
                        <p className="font-mono text-xs text-[#64746D]">@{st.username}</p>
                      </td>
                      <td className="py-3 px-4">
                        <p className="text-[#14201B]">{st.dormitoryName}</p>
                        <p className="text-xs text-[#64746D]">{st.roomLabel}</p>
                      </td>
                      <td className="py-3 px-4 text-[#22322B]">{st.classId}</td>
                      <td className="py-3 px-4 text-[#596861]">{st.education_unit || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {selected && (
            <div className="lg:col-span-6 space-y-4">
              <div className="bg-white border border-[#E2E8E5] rounded-xl p-5">
                <div className="flex items-start justify-between">
                  <div>
                    <h2 className="font-display text-lg font-semibold text-[#14201B]">{selected.full_name}</h2>
                    <p className="text-xs text-[#64746D] mt-0.5">
                      {selected.dormitoryName} · {selected.roomLabel} · {selected.classId}
                    </p>
                  </div>
                  <button onClick={() => setSelected(null)} className="p-1 text-[#64746D] hover:text-[#14201B]">
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {hasPermission(user, 'attendance.manage') && (
                  <form onSubmit={submitAttendance} className="mt-4 pt-4 border-t border-[#EDF2EF] space-y-3">
                    <p className="text-xs font-semibold text-[#14201B]">Catat Kehadiran Kegiatan</p>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <input
                        type="text"
                        value={activityName}
                        onChange={(e) => setActivityName(e.target.value)}
                        className="sm:col-span-2 h-9 rounded-lg border border-[#D4DDD8] px-3 text-sm"
                        required
                      />
                      <select
                        value={attStatus}
                        onChange={(e) => setAttStatus(e.target.value)}
                        className="h-9 rounded-lg border border-[#D4DDD8] px-2 text-sm"
                      >
                        <option value="HADIR">Hadir</option>
                        <option value="IZIN">Izin</option>
                        <option value="SAKIT">Sakit</option>
                        <option value="ALPHA">Alpha</option>
                      </select>
                    </div>
                    <button type="submit" className="px-4 py-1.5 rounded-lg bg-[#0F6B4C] text-white text-xs font-medium">
                      Simpan Kehadiran
                    </button>
                  </form>
                )}

                {hasPermission(user, 'counseling.manage') && (
                  <form onSubmit={submitNote} className="mt-4 pt-4 border-t border-[#EDF2EF] space-y-3">
                    <p className="text-xs font-semibold text-[#14201B]">Tambah Catatan Pembinaan</p>
                    <select
                      value={noteCategory}
                      onChange={(e) => setNoteCategory(e.target.value)}
                      className="w-full h-9 rounded-lg border border-[#D4DDD8] px-3 text-sm"
                    >
                      <option value="Pembinaan Ibadah">Pembinaan Ibadah</option>
                      <option value="Tahfidz Al-Quran">Tahfidz Al-Quran</option>
                      <option value="Kedisiplinan">Kedisiplinan</option>
                      <option value="Kesehatan">Kesehatan</option>
                    </select>
                    <textarea
                      rows={2}
                      value={noteText}
                      onChange={(e) => setNoteText(e.target.value)}
                      placeholder="Tuliskan catatan perkembangan santri..."
                      className="w-full rounded-lg border border-[#D4DDD8] px-3 py-2 text-sm"
                      required
                    />
                    <button type="submit" className="px-4 py-1.5 rounded-lg bg-[#0F6B4C] text-white text-xs font-medium">
                      Simpan Catatan
                    </button>
                  </form>
                )}

                {selected.attendance.length > 0 && (
                  <div className="mt-5 pt-4 border-t border-[#EDF2EF]">
                    <p className="text-xs font-semibold text-[#14201B] mb-2">Riwayat Kehadiran Terbaru</p>
                    <div className="space-y-1.5">
                      {selected.attendance.map((a) => (
                        <div key={a.id} className="flex items-center justify-between text-xs">
                          <span className="text-[#22322B]">
                            {a.activity_name} · <span className="font-mono text-[#73827B]">{a.date}</span>
                          </span>
                          <span className="font-medium text-[#0F6B4C]">{a.status}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {selected.counselingNotes.length > 0 && (
                  <div className="mt-5 pt-4 border-t border-[#EDF2EF]">
                    <p className="text-xs font-semibold text-[#14201B] mb-2">Catatan Pembinaan</p>
                    <div className="space-y-2.5">
                      {selected.counselingNotes.map((cn) => (
                        <div key={cn.id} className="text-xs bg-[#F8FAF9] border border-[#E6ECE9] rounded-lg p-3">
                          <p className="font-medium text-[#14201B]">
                            {cn.category} · {cn.authorName}
                          </p>
                          <p className="text-[#4A5952] mt-1">{cn.note}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/* ------------------- 2. LEAVE PERMITS ------------------- */
export function PermitsView({
  user,
  onNotify,
}: {
  user: AuthUser;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}) {
  const [permits, setPermits] = useState<LeavePermitItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [permitType, setPermitType] = useState('KELUAR_SEMENTARA');
  const [destination, setDestination] = useState('');
  const [reason, setReason] = useState('');
  const [departureAt, setDepartureAt] = useState('');
  const [expectedReturnAt, setExpectedReturnAt] = useState('');
  const [qrModal, setQrModal] = useState<{ ref: string; url: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ permits: LeavePermitItem[] }>('/api/permits');
      setPermits(res.permits);
    } catch (err) {
      onNotify(err instanceof ApiError ? err.message : 'Gagal memuat perizinan.', 'error');
    } finally {
      setLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    load();
  }, [load]);

  async function handleRequest(e: FormEvent) {
    e.preventDefault();
    try {
      await apiRequest('/api/permits', {
        method: 'POST',
        body: JSON.stringify({ permitType, destination, reason, departureAt, expectedReturnAt }),
      });
      setDestination('');
      setReason('');
      onNotify('Pengajuan izin berhasil dikirim.');
      load();
    } catch (err) {
      onNotify(err instanceof ApiError ? err.message : 'Gagal mengajukan izin.', 'error');
    }
  }

  async function handleDecision(id: string, decision: 'APPROVED' | 'REJECTED') {
    try {
      await apiRequest(`/api/permits/${id}/decision`, {
        method: 'PATCH',
        body: JSON.stringify({ decision }),
      });
      onNotify(decision === 'APPROVED' ? 'Izin berhasil disetujui.' : 'Izin ditolak.');
      load();
    } catch (err) {
      onNotify(err instanceof ApiError ? err.message : 'Gagal memproses izin.', 'error');
    }
  }

  async function openQr(id: string) {
    try {
      const res = await apiRequest<{ qrCodeRef: string; qrDataUrl: string }>(`/api/permits/${id}/qr`);
      setQrModal({ ref: res.qrCodeRef, url: res.qrDataUrl });
    } catch (err) {
      onNotify(err instanceof ApiError ? err.message : 'Gagal memuat QR Code.', 'error');
    }
  }

  return (
    <div className="space-y-6">
      <div className="pb-4 border-b border-[#E2E8E5]">
        <h1 className="font-display text-2xl font-semibold text-[#14201B] tracking-tight">Perizinan Santri</h1>
        <p className="text-sm text-[#596861] mt-1">
          Pengajuan izin keluar, persetujuan pimpinan/kepala asrama, serta kode QR verifikasi gerbang.
        </p>
      </div>

      {hasPermission(user, 'permits.request') && (
        <form onSubmit={handleRequest} className="bg-white border border-[#E2E8E5] rounded-xl p-5 space-y-4">
          <h2 className="font-display text-base font-semibold text-[#14201B]">Ajukan Izin Baru</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#374840] mb-1">Jenis Izin</label>
              <select value={permitType} onChange={(e) => setPermitType(e.target.value)} className="w-full h-10 rounded-lg border border-[#D4DDD8] px-3 text-sm">
                <option value="KELUAR_SEMENTARA">Keluar Sementara</option>
                <option value="IZIN_PULANG">Izin Pulang</option>
                <option value="KESEHATAN">Pemeriksaan Kesehatan</option>
                <option value="KEGIATAN_LUAR">Kegiatan Luar</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#374840] mb-1">Tujuan</label>
              <input value={destination} onChange={(e) => setDestination(e.target.value)} className="w-full h-10 rounded-lg border border-[#D4DDD8] px-3 text-sm" required />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#374840] mb-1">Waktu Berangkat</label>
              <input type="datetime-local" value={departureAt} onChange={(e) => setDepartureAt(e.target.value)} className="w-full h-10 rounded-lg border border-[#D4DDD8] px-3 text-sm" required />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#374840] mb-1">Rencana Kembali</label>
              <input type="datetime-local" value={expectedReturnAt} onChange={(e) => setExpectedReturnAt(e.target.value)} className="w-full h-10 rounded-lg border border-[#D4DDD8] px-3 text-sm" required />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#374840] mb-1">Alasan Izin</label>
            <textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} className="w-full rounded-lg border border-[#D4DDD8] px-3 py-2 text-sm" required />
          </div>
          <button type="submit" className="px-5 py-2 rounded-lg bg-[#0F6B4C] text-white text-sm font-medium hover:bg-[#0B573D]">
            Kirim Pengajuan
          </button>
        </form>
      )}

      <div className="bg-white border border-[#E2E8E5] rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[780px]">
            <thead>
              <tr className="border-b border-[#E2E8E5] bg-[#F8FAF9] text-xs font-medium text-[#596861]">
                <th className="py-3 px-4">Santri &amp; Kamar</th>
                <th className="py-3 px-4">Tujuan &amp; Jenis</th>
                <th className="py-3 px-4">Jadwal</th>
                <th className="py-3 px-4">Kode QR</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EDF2EF] text-sm">
              {loading ? (
                <tr><td colSpan={6} className="py-10 text-center text-[#6B7A73]">Memuat data izin...</td></tr>
              ) : permits.length === 0 ? (
                <tr><td colSpan={6} className="py-10 text-center text-[#6B7A73]">Belum ada pengajuan izin.</td></tr>
              ) : (
                permits.map((p) => (
                  <tr key={p.id}>
                    <td className="py-3 px-4">
                      <p className="font-medium text-[#14201B]">{p.studentName}</p>
                      <p className="text-xs text-[#64746D]">{p.roomLabel}</p>
                    </td>
                    <td className="py-3 px-4">
                      <p className="text-[#14201B]">{p.destination}</p>
                      <p className="text-xs text-[#64746D]">{p.permit_type.replace('_', ' ')}</p>
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-[#596861] tabular-nums">
                      <p>{formatDateTime(p.departure_at)}</p>
                      <p className="text-[#73827B]">s.d. {formatDateTime(p.expected_return_at)}</p>
                    </td>
                    <td className="py-3 px-4">
                      <button onClick={() => openQr(p.id)} className="inline-flex items-center gap-1.5 font-mono text-xs text-[#0F6B4C] hover:underline">
                        <QrCode className="w-3.5 h-3.5" />
                        {p.qr_code_ref}
                      </button>
                    </td>
                    <td className="py-3 px-4 text-xs font-medium text-[#14201B]">{p.status}</td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      {hasPermission(user, 'permits.approve') && p.status === 'PENDING' && (
                        <div className="inline-flex gap-2">
                          <button onClick={() => handleDecision(p.id, 'APPROVED')} className="px-2.5 py-1 rounded bg-[#0F6B4C] text-white text-xs font-medium">
                            Setujui
                          </button>
                          <button onClick={() => handleDecision(p.id, 'REJECTED')} className="px-2.5 py-1 rounded border border-[#DC2626]/30 text-[#B91C1C] text-xs font-medium">
                            Tolak
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {qrModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => setQrModal(null)}>
          <div className="bg-white rounded-xl border border-[#DCE4DF] p-6 max-w-xs w-full text-center" onClick={(e) => e.stopPropagation()}>
            <h3 className="font-display text-base font-semibold text-[#14201B]">QR Code Izin Santri</h3>
            <img src={qrModal.url} alt={qrModal.ref} className="w-56 h-56 mx-auto my-4 border border-[#E2E8E5] rounded-lg" />
            <p className="font-mono text-sm font-semibold text-[#0F6B4C]">{qrModal.ref}</p>
            <button onClick={() => setQrModal(null)} className="mt-5 w-full py-2 rounded-lg border border-[#D4DDD8] text-sm font-medium text-[#14201B]">
              Tutup
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/* ------------------- 3. GATE VERIFICATION ------------------- */
export function GateVerifyView({ onNotify }: { onNotify: (msg: string, type?: 'success' | 'error') => void }) {
  const [qrInput, setQrInput] = useState('');
  const [result, setResult] = useState<LeavePermitItem | null>(null);
  const [loading, setLoading] = useState(false);

  async function lookup(e: FormEvent) {
    e.preventDefault();
    if (!qrInput.trim()) return;
    setLoading(true);
    try {
      const res = await apiRequest<{ permit: LeavePermitItem }>('/api/gate/verify', {
        method: 'POST',
        body: JSON.stringify({ qrCodeRef: qrInput.trim() }),
      });
      setResult(res.permit);
    } catch (err) {
      setResult(null);
      onNotify(err instanceof ApiError ? err.message : 'Kode izin tidak ditemukan.', 'error');
    } finally {
      setLoading(false);
    }
  }

  async function recordAction(action: 'CHECK_OUT' | 'RETURN') {
    if (!result) return;
    try {
      const res = await apiRequest<{ permit: LeavePermitItem }>('/api/gate/verify', {
        method: 'POST',
        body: JSON.stringify({ qrCodeRef: result.qr_code_ref, action }),
      });
      setResult(res.permit);
      onNotify(action === 'CHECK_OUT' ? 'Waktu keluar gerbang tercatat.' : 'Waktu kembali santri tercatat.');
    } catch (err) {
      onNotify(err instanceof ApiError ? err.message : 'Gagal mencatat aktivitas gerbang.', 'error');
    }
  }

  return (
    <div className="space-y-6 max-w-2xl">
      <div className="pb-4 border-b border-[#E2E8E5]">
        <h1 className="font-display text-2xl font-semibold text-[#14201B] tracking-tight">Verifikasi Gerbang</h1>
        <p className="text-sm text-[#596861] mt-1">
          Masukkan atau pindai kode referensi QR izin santri untuk mencatat waktu keluar dan kembali.
        </p>
      </div>

      <form onSubmit={lookup} className="bg-white border border-[#E2E8E5] rounded-xl p-5 flex gap-3">
        <input
          type="text"
          value={qrInput}
          onChange={(e) => setQrInput(e.target.value.toUpperCase())}
          placeholder="Contoh: LQBS-A1B2C3D4"
          className="flex-1 h-11 rounded-lg border border-[#D4DDD8] px-3.5 font-mono text-sm uppercase focus:border-[#0F6B4C] focus:outline-none"
          required
        />
        <button type="submit" disabled={loading} className="px-5 h-11 rounded-lg bg-[#0F6B4C] text-white text-sm font-medium whitespace-nowrap">
          {loading ? 'Memeriksa...' : 'Cek Izin'}
        </button>
      </form>

      {result && (
        <div className="bg-white border border-[#E2E8E5] rounded-xl p-6 space-y-4">
          <div className="flex items-start justify-between">
            <div>
              <p className="font-mono text-xs text-[#0F6B4C]">{result.qr_code_ref}</p>
              <h2 className="font-display text-lg font-semibold text-[#14201B] mt-0.5">{result.studentName}</h2>
              <p className="text-sm text-[#596861]">{result.roomLabel} · Tujuan: {result.destination}</p>
            </div>
            <span className="text-xs font-semibold text-[#14201B]">{result.status}</span>
          </div>

          <div className="grid grid-cols-2 gap-4 text-xs text-[#596861] pt-3 border-t border-[#EDF2EF]">
            <div>
              <p>Keluar Tercatat</p>
              <p className="font-mono text-[#14201B] mt-0.5 tabular-nums">{formatDateTime(result.checked_out_at)}</p>
            </div>
            <div>
              <p>Kembali Tercatat</p>
              <p className="font-mono text-[#14201B] mt-0.5 tabular-nums">{formatDateTime(result.returned_at)}</p>
            </div>
          </div>

          <div className="pt-3 flex gap-3">
            {result.status === 'APPROVED' && (
              <button onClick={() => recordAction('CHECK_OUT')} className="px-4 py-2 rounded-lg bg-[#0F6B4C] text-white text-sm font-medium">
                Catat Keluar Gerbang
              </button>
            )}
            {result.status === 'CHECKED_OUT' && (
              <button onClick={() => recordAction('RETURN')} className="px-4 py-2 rounded-lg bg-[#14201B] text-white text-sm font-medium">
                Catat Kembali ke Asrama
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/* ------------------- 4. FACILITIES & INVENTORY ------------------- */
export function FacilitiesView({
  user,
  structure,
  onNotify,
}: {
  user: AuthUser;
  structure: StructureMeta | null;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}) {
  const [reports, setReports] = useState<FacilityReportItem[]>([]);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [itemName, setItemName] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState('NORMAL');
  const [roomId, setRoomId] = useState('');

  const [invCode, setInvCode] = useState('');
  const [invName, setInvName] = useState('');
  const [invQty, setInvQty] = useState(1);

  const canManage = hasPermission(user, 'facility_reports.manage');
  const canInv = hasPermission(user, 'inventory.manage');

  const load = useCallback(async () => {
    const r = await apiRequest<{ reports: FacilityReportItem[] }>('/api/facility-reports');
    setReports(r.reports);
    if (canInv) {
      const inv = await apiRequest<{ items: InventoryItem[] }>('/api/inventory');
      setInventory(inv.items);
    }
  }, [canInv]);

  useEffect(() => {
    load().catch(() => {});
  }, [load]);

  async function submitReport(e: FormEvent) {
    e.preventDefault();
    try {
      await apiRequest('/api/facility-reports', {
        method: 'POST',
        body: JSON.stringify({ itemName, description, priority, roomId: roomId || null }),
      });
      setItemName('');
      setDescription('');
      onNotify('Laporan fasilitas berhasil dikirim.');
      load();
    } catch (err) {
      onNotify(err instanceof ApiError ? err.message : 'Gagal mengirim laporan.', 'error');
    }
  }

  async function updateReport(id: string, status: string) {
    try {
      await apiRequest(`/api/facility-reports/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      onNotify('Status laporan diperbarui.');
      load();
    } catch (err) {
      onNotify(err instanceof ApiError ? err.message : 'Gagal memperbarui laporan.', 'error');
    }
  }

  async function addInventory(e: FormEvent) {
    e.preventDefault();
    try {
      await apiRequest('/api/inventory', {
        method: 'POST',
        body: JSON.stringify({ code: invCode, name: invName, quantity: invQty }),
      });
      setInvCode('');
      setInvName('');
      setInvQty(1);
      onNotify('Inventaris ditambahkan.');
      load();
    } catch (err) {
      onNotify(err instanceof ApiError ? err.message : 'Gagal menambah inventaris.', 'error');
    }
  }

  return (
    <div className="space-y-6">
      <div className="pb-4 border-b border-[#E2E8E5]">
        <h1 className="font-display text-2xl font-semibold text-[#14201B] tracking-tight">Sarpras &amp; Fasilitas</h1>
        <p className="text-sm text-[#596861] mt-1">Pelaporan kerusakan kamar dan pengelolaan inventaris asrama.</p>
      </div>

      {hasPermission(user, 'facility_reports.create') && (
        <form onSubmit={submitReport} className="bg-white border border-[#E2E8E5] rounded-xl p-5 space-y-3">
          <h2 className="font-display text-base font-semibold text-[#14201B]">Kirim Laporan Kerusakan</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <input placeholder="Nama fasilitas (mis. Lampu kamar)" value={itemName} onChange={(e) => setItemName(e.target.value)} className="h-10 rounded-lg border border-[#D4DDD8] px-3 text-sm" required />
            <select value={roomId} onChange={(e) => setRoomId(e.target.value)} className="h-10 rounded-lg border border-[#D4DDD8] px-3 text-sm">
              <option value="">Kamar otomatis / umum</option>
              {(structure?.rooms ?? []).map((r) => (
                <option key={r.id} value={r.id}>{r.label}</option>
              ))}
            </select>
            <select value={priority} onChange={(e) => setPriority(e.target.value)} className="h-10 rounded-lg border border-[#D4DDD8] px-3 text-sm">
              <option value="RENDAH">Prioritas Rendah</option>
              <option value="NORMAL">Prioritas Normal</option>
              <option value="TINGGI">Prioritas Tinggi</option>
            </select>
          </div>
          <textarea rows={2} placeholder="Deskripsi singkat kerusakan..." value={description} onChange={(e) => setDescription(e.target.value)} className="w-full rounded-lg border border-[#D4DDD8] px-3 py-2 text-sm" required />
          <button type="submit" className="px-4 py-2 rounded-lg bg-[#0F6B4C] text-white text-sm font-medium">Kirim Laporan</button>
        </form>
      )}

      <div className="bg-white border border-[#E2E8E5] rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E2E8E5] bg-[#F8FAF9]">
          <h2 className="text-sm font-semibold text-[#14201B]">Daftar Laporan Kerusakan</h2>
        </div>
        <div className="divide-y divide-[#EDF2EF]">
          {reports.length === 0 ? (
            <p className="p-6 text-sm text-[#6B7A73] text-center">Belum ada laporan fasilitas.</p>
          ) : (
            reports.map((r) => (
              <div key={r.id} className="p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div>
                  <p className="text-sm font-medium text-[#14201B]">{r.item_name} · <span className="text-[#596861] font-normal">{r.roomLabel}</span></p>
                  <p className="text-xs text-[#64746D] mt-0.5">{r.description}</p>
                  <p className="text-[11px] text-[#73827B] mt-1">Pelapor: {r.reporterName} · Prioritas: {r.priority} · {formatDateTime(r.created_at)}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-xs font-medium text-[#14201B]">{r.status}</span>
                  {canManage && r.status !== 'RESOLVED' && (
                    <button
                      onClick={() => updateReport(r.id, r.status === 'OPEN' ? 'IN_PROGRESS' : 'RESOLVED')}
                      className="px-3 py-1 rounded bg-[#0F6B4C] text-white text-xs font-medium"
                    >
                      {r.status === 'OPEN' ? 'Proses' : 'Selesaikan'}
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {canInv && (
        <div className="bg-white border border-[#E2E8E5] rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#E2E8E5] bg-[#F8FAF9]">
            <h2 className="text-sm font-semibold text-[#14201B]">Inventaris Asrama</h2>
          </div>
          <form onSubmit={addInventory} className="p-4 border-b border-[#EDF2EF] flex flex-wrap gap-2">
            <input placeholder="Kode (INV-01)" value={invCode} onChange={(e) => setInvCode(e.target.value)} className="h-9 rounded-lg border border-[#D4DDD8] px-3 text-sm font-mono w-36" required />
            <input placeholder="Nama barang" value={invName} onChange={(e) => setInvName(e.target.value)} className="h-9 rounded-lg border border-[#D4DDD8] px-3 text-sm flex-1 min-w-[180px]" required />
            <input type="number" min={1} value={invQty} onChange={(e) => setInvQty(Number(e.target.value))} className="h-9 rounded-lg border border-[#D4DDD8] px-3 text-sm w-20 tabular-nums" />
            <button type="submit" className="h-9 px-4 rounded-lg bg-[#0F6B4C] text-white text-xs font-medium">Tambah</button>
          </form>
          <div className="divide-y divide-[#EDF2EF]">
            {inventory.length === 0 ? (
              <p className="p-6 text-sm text-[#6B7A73] text-center">Belum ada data inventaris.</p>
            ) : (
              inventory.map((i) => (
                <div key={i.id} className="px-5 py-3 flex items-center justify-between text-sm">
                  <div>
                    <span className="font-mono text-xs text-[#0F6B4C] mr-2">{i.code}</span>
                    <span className="font-medium text-[#14201B]">{i.name}</span>
                  </div>
                  <span className="font-mono text-xs text-[#596861] tabular-nums">{i.quantity} unit · {i.condition}</span>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/* ------------------- 5. ANNOUNCEMENTS & SCHEDULES ------------------- */
export function InfoView({
  user,
  onNotify,
}: {
  user: AuthUser;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}) {
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [schedules, setSchedules] = useState<ScheduleItem[]>([]);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [audience, setAudience] = useState('ALL');

  const load = useCallback(async () => {
    const [a, s] = await Promise.all([
      apiRequest<{ announcements: AnnouncementItem[] }>('/api/announcements'),
      apiRequest<{ schedules: ScheduleItem[] }>('/api/schedules'),
    ]);
    setAnnouncements(a.announcements);
    setSchedules(s.schedules);
  }, []);

  useEffect(() => {
    load().catch(() => {});
  }, [load]);

  async function publish(e: FormEvent) {
    e.preventDefault();
    try {
      await apiRequest('/api/announcements', {
        method: 'POST',
        body: JSON.stringify({ title, content, audience }),
      });
      setTitle('');
      setContent('');
      onNotify('Pengumuman diterbitkan.');
      load();
    } catch (err) {
      onNotify(err instanceof ApiError ? err.message : 'Gagal menerbitkan pengumuman.', 'error');
    }
  }

  return (
    <div className="space-y-6">
      <div className="pb-4 border-b border-[#E2E8E5]">
        <h1 className="font-display text-2xl font-semibold text-[#14201B] tracking-tight">Pengumuman &amp; Jadwal</h1>
        <p className="text-sm text-[#596861] mt-1">Informasi resmi asrama dan jadwal kegiatan harian santri.</p>
      </div>

      {hasPermission(user, 'announcements.manage') && (
        <form onSubmit={publish} className="bg-white border border-[#E2E8E5] rounded-xl p-5 space-y-3">
          <h2 className="font-display text-base font-semibold text-[#14201B]">Buat Pengumuman</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <input placeholder="Judul pengumuman" value={title} onChange={(e) => setTitle(e.target.value)} className="md:col-span-2 h-10 rounded-lg border border-[#D4DDD8] px-3 text-sm" required />
            <select value={audience} onChange={(e) => setAudience(e.target.value)} className="h-10 rounded-lg border border-[#D4DDD8] px-3 text-sm">
              <option value="ALL">Semua Pengguna</option>
              <option value="SANTRI">Khusus Santri</option>
              <option value="ORANG_TUA">Khusus Orang Tua</option>
              <option value="STAFF">Khusus Pengurus/Staf</option>
            </select>
          </div>
          <textarea rows={2} placeholder="Isi pengumuman..." value={content} onChange={(e) => setContent(e.target.value)} className="w-full rounded-lg border border-[#D4DDD8] px-3 py-2 text-sm" required />
          <button type="submit" className="px-4 py-2 rounded-lg bg-[#0F6B4C] text-white text-sm font-medium">Terbitkan</button>
        </form>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 bg-white border border-[#E2E8E5] rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#E2E8E5] bg-[#F8FAF9]">
            <h2 className="text-sm font-semibold text-[#14201B]">Pengumuman</h2>
          </div>
          <div className="divide-y divide-[#EDF2EF]">
            {announcements.length === 0 ? (
              <p className="p-6 text-sm text-[#6B7A73] text-center">Belum ada pengumuman aktif.</p>
            ) : (
              announcements.map((a) => (
                <article key={a.id} className="p-5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-[#14201B]">{a.title}</h3>
                    <span className="text-[11px] text-[#64746D]">{a.audience}</span>
                  </div>
                  <p className="text-sm text-[#4A5952] mt-1.5 leading-relaxed">{a.content}</p>
                  <p className="text-xs text-[#73827B] mt-2">{a.authorName} · {formatDateTime(a.created_at)}</p>
                </article>
              ))
            )}
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-[#E2E8E5] rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#E2E8E5] bg-[#F8FAF9]">
            <h2 className="text-sm font-semibold text-[#14201B]">Jadwal Harian Asrama</h2>
          </div>
          <div className="divide-y divide-[#EDF2EF]">
            {schedules.map((s) => (
              <div key={s.id} className="px-5 py-3 flex items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-medium text-[#14201B]">{s.activity}</p>
                  <p className="text-xs text-[#64746D]">{s.location} · {s.day_of_week}</p>
                </div>
                <span className="font-mono text-xs text-[#0F6B4C] tabular-nums whitespace-nowrap">{s.start_time}–{s.end_time}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ------------------- 6. SYSTEM SETTINGS ------------------- */
export function SystemSettingsView({ onNotify }: { onNotify: (msg: string, type?: 'success' | 'error') => void }) {
  const [settings, setSettings] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    apiRequest<{ settings: Record<string, string> }>('/api/admin/settings')
      .then((res) => setSettings(res.settings))
      .catch(() => {});
  }, []);

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await apiRequest('/api/admin/settings', {
        method: 'PUT',
        body: JSON.stringify({ settings }),
      });
      onNotify('Konfigurasi sistem berhasil disimpan.');
    } catch (err) {
      onNotify(err instanceof ApiError ? err.message : 'Gagal menyimpan konfigurasi.', 'error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5 max-w-2xl">
      <div className="pb-4 border-b border-[#E2E8E5]">
        <h1 className="font-display text-2xl font-semibold text-[#14201B] tracking-tight">Konfigurasi Sistem</h1>
        <p className="text-sm text-[#596861] mt-1">Atur kebijakan session, pembatasan login gagal, dan identitas asrama.</p>
      </div>

      <form onSubmit={handleSave} className="bg-white border border-[#E2E8E5] rounded-xl p-6 space-y-4">
        <SettingInput
          label="Nama Lembaga"
          value={settings.institution_name || ''}
          onChange={(v) => setSettings((s) => ({ ...s, institution_name: v }))}
        />
        <SettingInput
          label="Nama Aplikasi"
          value={settings.app_title || ''}
          onChange={(v) => setSettings((s) => ({ ...s, app_title: v }))}
        />
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <SettingInput
            label="Masa Berlaku Sesi (Jam)"
            type="number"
            value={settings.session_ttl_hours || '12'}
            onChange={(v) => setSettings((s) => ({ ...s, session_ttl_hours: v }))}
          />
          <SettingInput
            label="Maks. Gagal Login"
            type="number"
            value={settings.max_login_attempts || '5'}
            onChange={(v) => setSettings((s) => ({ ...s, max_login_attempts: v }))}
          />
          <SettingInput
            label="Durasi Kunci (Menit)"
            type="number"
            value={settings.lockout_minutes || '15'}
            onChange={(v) => setSettings((s) => ({ ...s, lockout_minutes: v }))}
          />
        </div>
        <SettingInput
          label="Batas Jam Malam Gerbang"
          type="time"
          value={settings.gate_curfew_time || '21:00'}
          onChange={(v) => setSettings((s) => ({ ...s, gate_curfew_time: v }))}
        />
        <div className="pt-3 border-t border-[#E2E8E5] flex justify-end">
          <button type="submit" disabled={saving} className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-[#0F6B4C] text-white text-sm font-medium disabled:opacity-60">
            {saving ? <Save className="w-4 h-4" /> : <Check className="w-4 h-4" />}
            {saving ? 'Menyimpan...' : 'Simpan Konfigurasi'}
          </button>
        </div>
      </form>
    </div>
  );
}

function SettingInput({
  label,
  value,
  onChange,
  type = 'text',
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
}) {
  return (
    <div>
      <label className="block text-xs font-medium text-[#374840] mb-1.5">{label}</label>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full h-10 rounded-lg border border-[#D4DDD8] bg-[#FAFBFB] px-3 text-sm text-[#14201B] focus:border-[#0F6B4C] focus:bg-white focus:outline-none"
      />
    </div>
  );
}
