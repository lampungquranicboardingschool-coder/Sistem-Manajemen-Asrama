import { useState, type FormEvent } from 'react';
import { Eye, EyeOff, KeyRound, LogOut } from 'lucide-react';
import { apiRequest, ApiError } from '../lib/api';
import type { AuthUser } from '../lib/types';

interface ChangePasswordProps {
  user: AuthUser;
  forced?: boolean;
  onSuccess: (updatedUser: AuthUser, message?: string) => void;
  onLogout?: () => void;
}

export function ChangePasswordCard({ user, forced = false, onSuccess, onLogout }: ChangePasswordProps) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (newPassword.length < 8) {
      setError('Password baru minimal 8 karakter.');
      return;
    }
    if (!/[A-Za-z]/.test(newPassword) || !/\d/.test(newPassword)) {
      setError('Password baru harus mengandung kombinasi huruf dan angka.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Konfirmasi password baru tidak cocok.');
      return;
    }

    setLoading(true);
    try {
      const res = await apiRequest<{ user: AuthUser; message?: string }>('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword, confirmPassword }),
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      onSuccess(res.user, res.message);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Gagal memperbarui password.');
    } finally {
      setLoading(false);
    }
  }

  const formContent = (
    <div className={forced ? 'w-full max-w-md bg-white border border-[#DCE4DF] rounded-xl p-8' : 'bg-white border border-[#E2E8E5] rounded-xl p-6 max-w-lg'}>
      <div className="flex items-start gap-3 mb-6">
        <div className="w-10 h-10 rounded-lg bg-[#EAF4F0] text-[#0F6B4C] flex items-center justify-center shrink-0">
          <KeyRound className="w-5 h-5" />
        </div>
        <div>
          <h2 className="font-display text-lg font-semibold text-[#14201B]">
            {forced ? 'Wajib Ganti Password Awal' : 'Ubah Password Akun'}
          </h2>
          <p className="text-sm text-[#596861] mt-1">
            {forced
              ? `Halo ${user.full_name}. Demi keamanan akun internal, Anda wajib mengganti password awal sebelum menggunakan sistem.`
              : 'Setelah password diubah, seluruh sesi aktif lainnya akan otomatis dicabut.'}
          </p>
        </div>
      </div>

      {error && (
        <div role="alert" className="mb-4 rounded-lg border border-[#DC2626]/25 bg-[#FEF2F2] px-3.5 py-2.5 text-sm text-[#991B1B]">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="cp-current" className="block text-sm font-medium text-[#22322B] mb-1.5">
            Password Saat Ini
          </label>
          <div className="relative">
            <input
              id="cp-current"
              type={showCurrent ? 'text' : 'password'}
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              autoComplete="current-password"
              className="w-full h-10 rounded-lg border border-[#D4DDD8] bg-[#FAFBFB] px-3.5 pr-10 text-sm text-[#14201B] focus:border-[#0F6B4C] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0F6B4C]/15"
              required
            />
            <button
              type="button"
              onClick={() => setShowCurrent((v) => !v)}
              aria-label="Tampilkan password saat ini"
              className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-[#64746D] hover:text-[#14201B]"
            >
              {showCurrent ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
        </div>

        <div>
          <label htmlFor="cp-new" className="block text-sm font-medium text-[#22322B] mb-1.5">
            Password Baru
          </label>
          <div className="relative">
            <input
              id="cp-new"
              type={showNew ? 'text' : 'password'}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              autoComplete="new-password"
              placeholder="Minimal 8 karakter, huruf & angka"
              className="w-full h-10 rounded-lg border border-[#D4DDD8] bg-[#FAFBFB] px-3.5 pr-10 text-sm text-[#14201B] focus:border-[#0F6B4C] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0F6B4C]/15"
              required
            />
            <button
              type="button"
              onClick={() => setShowNew((v) => !v)}
              aria-label="Tampilkan password baru"
              className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-[#64746D] hover:text-[#14201B]"
            >
              {showNew ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
        </div>

        <div>
          <label htmlFor="cp-confirm" className="block text-sm font-medium text-[#22322B] mb-1.5">
            Konfirmasi Password Baru
          </label>
          <input
            id="cp-confirm"
            type="password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            autoComplete="new-password"
            className="w-full h-10 rounded-lg border border-[#D4DDD8] bg-[#FAFBFB] px-3.5 text-sm text-[#14201B] focus:border-[#0F6B4C] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0F6B4C]/15"
            required
          />
        </div>

        <div className="pt-2 flex items-center justify-between gap-3">
          {forced && onLogout ? (
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-[#596861] hover:text-[#14201B] rounded-lg border border-[#D4DDD8] hover:bg-[#F3F6F4] transition-colors whitespace-nowrap"
            >
              <LogOut className="w-4 h-4" />
              Keluar
            </button>
          ) : <div />}
          <button
            type="submit"
            disabled={loading}
            className="px-5 py-2.5 rounded-lg bg-[#0F6B4C] hover:bg-[#0B573D] disabled:opacity-60 text-white text-sm font-medium transition-colors whitespace-nowrap"
          >
            {loading ? 'Menyimpan...' : 'Simpan Password Baru'}
          </button>
        </div>
      </form>
    </div>
  );

  if (forced) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F6F8F7] px-4 py-12">
        {formContent}
      </div>
    );
  }
  return formContent;
}
