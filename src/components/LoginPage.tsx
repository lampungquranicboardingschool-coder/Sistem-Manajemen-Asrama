import { useState, type FormEvent } from 'react';
import { Eye, EyeOff, Lock, ShieldCheck, User } from 'lucide-react';
import { apiRequest, ApiError } from '../lib/api';
import type { AuthUser } from '../lib/types';

interface LoginPageProps {
  needsSetup: boolean;
  appTitle: string;
  institutionName: string;
  onAuthenticated: (user: AuthUser) => void;
}

const CAMPUS_IMAGE = '/src/assets/images/lqbs_campus_hero_1797992216184.jpg';
const CREST_LOGO = '/assets/aistudio/WhatsApp_Image_2026-12-21_at_09.19.10_53e92aa4.jpeg';

export function LoginPage({ needsSetup, appTitle, institutionName, onAuthenticated }: LoginPageProps) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [heroError, setHeroError] = useState(false);
  const [logoError, setLogoError] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (needsSetup) {
      if (fullName.trim().length < 3) {
        setError('Nama lengkap minimal 3 karakter.');
        return;
      }
      if (username.trim().length < 3) {
        setError('Username minimal 3 karakter.');
        return;
      }
      if (password.length < 8) {
        setError('Password minimal 8 karakter dengan kombinasi huruf dan angka.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Konfirmasi password tidak cocok.');
        return;
      }
      setLoading(true);
      try {
        const res = await apiRequest<{ user: AuthUser }>('/api/auth/bootstrap', {
          method: 'POST',
          body: JSON.stringify({ fullName: fullName.trim(), username: username.trim(), password, confirmPassword }),
        });
        onAuthenticated(res.user);
      } catch (err) {
        setError(err instanceof ApiError ? err.message : 'Gagal membuat akun Super Admin.');
      } finally {
        setLoading(false);
      }
      return;
    }

    if (!username.trim() || !password) {
      setError('Username dan password wajib diisi.');
      return;
    }

    setLoading(true);
    try {
      const res = await apiRequest<{ user: AuthUser }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username: username.trim(), password }),
      });
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Username atau password salah.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 items-stretch bg-[#F6F8F7]">
      {/* Left Architectural Panel */}
      <div className="relative hidden lg:flex lg:col-span-6 xl:col-span-7 flex-col justify-between overflow-hidden bg-[#11221B] text-white">
        {!heroError ? (
          <img
            src={CAMPUS_IMAGE}
            alt="Kompleks Asrama Lampung Quranic Boarding School"
            referrerPolicy="no-referrer"
            onError={() => setHeroError(true)}
            className="absolute inset-0 h-full w-full object-cover object-center"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-[#0F241C] via-[#17362A] to-[#0B1712]" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#0D1C16]/95 via-[#0D1C16]/55 to-[#0D1C16]/35" />

        <div className="relative z-10 p-10 xl:p-12 flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl overflow-hidden bg-white border border-white/40 shrink-0 flex items-center justify-center p-0.5">
            {!logoError ? (
              <img
                src={CREST_LOGO}
                alt="Logo LQBS"
                referrerPolicy="no-referrer"
                onError={() => setLogoError(true)}
                className="w-full h-full object-contain"
              />
            ) : (
              <ShieldCheck className="w-6 h-6 text-[#0F6B4C]" />
            )}
          </div>
          <div>
            <p className="font-display text-sm font-semibold tracking-wide text-[#E8DFC8]">
              {institutionName}
            </p>
            <p className="text-xs text-white/75 mt-0.5">Portal Operasional Asrama Internal</p>
          </div>
        </div>

        <div className="relative z-10 p-10 xl:p-12 max-w-xl">
          <h1 className="font-display text-3xl xl:text-[2.35rem] font-semibold leading-tight tracking-tight text-white [text-wrap:balance]">
            Tata Kelola Asrama yang Aman, Tertib, dan Terintegrasi
          </h1>
          <p className="mt-4 text-sm xl:text-[15px] leading-relaxed text-white/80">
            Sistem autentikasi internal dengan pembatasan hak akses berbasis peran bagi pimpinan,
            kepala asrama, pembina, petugas gerbang, sarpras, santri, dan orang tua tanpa ketergantungan akun eksternal.
          </p>
          <div className="mt-8 pt-6 border-t border-white/15 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-white/75">
            <span>Akses Username Internal</span>
            <span aria-hidden="true">·</span>
            <span>Kontrol RBAC Server</span>
            <span aria-hidden="true">·</span>
            <span>Audit Aktivitas Lengkap</span>
          </div>
        </div>
      </div>

      {/* Right Authentication Form */}
      <div className="lg:col-span-6 xl:col-span-5 flex flex-col justify-center px-6 py-10 sm:px-12 xl:px-16 bg-white border-l border-[#E2E8E5]">
        <div className="w-full max-w-[420px] mx-auto">
          <div className="flex items-center gap-3.5 mb-8">
            <div className="w-14 h-14 rounded-xl overflow-hidden bg-white shrink-0 flex items-center justify-center border border-[#E2E8E5] p-1">
              {!logoError ? (
                <img
                  src={CREST_LOGO}
                  alt="Logo LQBS"
                  referrerPolicy="no-referrer"
                  onError={() => setLogoError(true)}
                  className="w-full h-full object-contain"
                />
              ) : (
                <ShieldCheck className="w-6 h-6 text-[#0F6B4C]" />
              )}
            </div>
            <div>
              <h2 className="font-display text-lg font-semibold text-[#14201B] leading-snug">
                {appTitle}
              </h2>
              <p className="text-xs text-[#596861]">{institutionName}</p>
            </div>
          </div>

          <div className="mb-7">
            <h3 className="font-display text-2xl font-semibold text-[#14201B] tracking-tight">
              {needsSetup ? 'Inisialisasi Super Admin' : 'Masuk ke Akun Internal'}
            </h3>
            <p className="mt-1.5 text-sm text-[#596861] leading-relaxed">
              {needsSetup
                ? 'Belum ada akun administrator pada basis data ini. Buat akun Super Admin pertama untuk mengaktifkan sistem.'
                : 'Gunakan username dan password internal yang diberikan oleh administrator asrama.'}
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="mb-5 rounded-lg border border-[#DC2626]/25 bg-[#FEF2F2] px-4 py-3 text-sm text-[#991B1B]"
            >
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            {needsSetup && (
              <div>
                <label htmlFor="full-name" className="block text-sm font-medium text-[#22322B] mb-1.5">
                  Nama Lengkap
                </label>
                <input
                  id="full-name"
                  type="text"
                  autoComplete="name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Contoh: Ustadz Ahmad Fauzi"
                  className="w-full h-11 rounded-lg border border-[#D4DDD8] bg-[#FAFBFB] px-3.5 text-sm text-[#14201B] placeholder:text-[#86948D] focus:border-[#0F6B4C] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0F6B4C]/15 transition-colors"
                  required
                />
              </div>
            )}

            <div>
              <label htmlFor="username" className="block text-sm font-medium text-[#22322B] mb-1.5">
                Username
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-[#73827B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="username"
                  type="text"
                  autoComplete="username"
                  autoCapitalize="none"
                  spellCheck={false}
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder={needsSetup ? 'admin.lqbs' : 'Masukkan username Anda'}
                  className="w-full h-11 rounded-lg border border-[#D4DDD8] bg-[#FAFBFB] pl-10 pr-3.5 text-sm text-[#14201B] placeholder:text-[#86948D] focus:border-[#0F6B4C] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0F6B4C]/15 transition-colors"
                  required
                />
              </div>
            </div>

            <div>
              <label htmlFor="password" className="block text-sm font-medium text-[#22322B] mb-1.5">
                {needsSetup ? 'Password Awal' : 'Password'}
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#73827B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={needsSetup ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={needsSetup ? 'Minimal 8 karakter (huruf & angka)' : 'Masukkan password Anda'}
                  className="w-full h-11 rounded-lg border border-[#D4DDD8] bg-[#FAFBFB] pl-10 pr-11 text-sm text-[#14201B] placeholder:text-[#86948D] focus:border-[#0F6B4C] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0F6B4C]/15 transition-colors"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-[#64746D] hover:text-[#14201B] rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F6B4C]"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {needsSetup && (
              <div>
                <label htmlFor="confirm-password" className="block text-sm font-medium text-[#22322B] mb-1.5">
                  Konfirmasi Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#73827B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="confirm-password"
                    type={showConfirm ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Ulangi password"
                    className="w-full h-11 rounded-lg border border-[#D4DDD8] bg-[#FAFBFB] pl-10 pr-11 text-sm text-[#14201B] placeholder:text-[#86948D] focus:border-[#0F6B4C] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0F6B4C]/15 transition-colors"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirm((prev) => !prev)}
                    aria-label={showConfirm ? 'Sembunyikan konfirmasi password' : 'Tampilkan konfirmasi password'}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-[#64746D] hover:text-[#14201B] rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F6B4C]"
                  >
                    {showConfirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="mt-2 w-full h-11 rounded-lg bg-[#0F6B4C] hover:bg-[#0B573D] disabled:opacity-60 disabled:cursor-not-allowed text-white font-medium text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F6B4C] focus-visible:ring-offset-2"
            >
              {loading
                ? 'Memproses...'
                : needsSetup
                  ? 'Aktifkan Akun Super Admin'
                  : 'Masuk'}
            </button>
          </form>

          <div className="mt-8 pt-6 border-t border-[#E6ECE9] text-xs text-[#64746D] leading-relaxed">
            <p>
              {needsSetup
                ? 'Formulir ini akan otomatis dikunci permanen setelah akun Super Admin pertama berhasil dibuat.'
                : 'Tidak tersedia pendaftaran publik. Apabila lupa password atau belum memiliki akun, hubungi Super Admin asrama untuk reset internal.'}
            </p>
            <p className="mt-2 text-[#7A8882]">
              © {new Date().getFullYear()} {institutionName}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
