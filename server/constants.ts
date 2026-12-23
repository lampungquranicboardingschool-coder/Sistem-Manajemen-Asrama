export type RoleName =
  | 'SUPER_ADMIN'
  | 'KEPALA_ASRAMA'
  | 'PEMBINA_ASRAMA'
  | 'PETUGAS_GERBANG'
  | 'PETUGAS_SARPRAS'
  | 'SANTRI'
  | 'ORANG_TUA'
  | 'PIMPINAN';

export const ROLE_DEFINITIONS: Array<{
  role_name: RoleName;
  label: string;
  description: string;
}> = [
  {
    role_name: 'SUPER_ADMIN',
    label: 'Super Admin',
    description: 'Akses penuh ke seluruh modul, manajemen akun, role, permission, konfigurasi sistem, dan laporan.',
  },
  {
    role_name: 'KEPALA_ASRAMA',
    label: 'Kepala Asrama',
    description: 'Mengelola operasional asrama sesuai penugasan, mengawasi penghuni, kamar, perizinan, dan laporan asrama.',
  },
  {
    role_name: 'PEMBINA_ASRAMA',
    label: 'Pembina Asrama',
    description: 'Mengelola santri binaan, mencatat kehadiran, memverifikasi kegiatan, catatan pembinaan, dan kamar binaan.',
  },
  {
    role_name: 'PETUGAS_GERBANG',
    label: 'Petugas Gerbang',
    description: 'Memverifikasi izin keluar/masuk, memindai QR Code santri, dan mencatat waktu keluar serta kembali.',
  },
  {
    role_name: 'PETUGAS_SARPRAS',
    label: 'Petugas Sarpras',
    description: 'Mengelola inventaris, memproses laporan kerusakan, dan pemeliharaan fasilitas asrama.',
  },
  {
    role_name: 'SANTRI',
    label: 'Santri',
    description: 'Melihat profil pribadi, nomor kamar, mengajukan izin, melihat jadwal, pengumuman, dan mengirim laporan fasilitas.',
  },
  {
    role_name: 'ORANG_TUA',
    label: 'Orang Tua',
    description: 'Melihat informasi anak terhubung, status perizinan, informasi kepulangan, dan pengumuman orang tua.',
  },
  {
    role_name: 'PIMPINAN',
    label: 'Pimpinan',
    description: 'Melihat dashboard eksekutif, statistik seluruh asrama, laporan operasional, dan persetujuan sesuai kewenangan.',
  },
];

export const PERMISSION_DEFINITIONS: Array<{
  permission_name: string;
  group: string;
  description: string;
}> = [
  { permission_name: 'users.read', group: 'Akun & Akses', description: 'Melihat daftar dan detail pengguna' },
  { permission_name: 'users.create', group: 'Akun & Akses', description: 'Membuat akun pengguna baru' },
  { permission_name: 'users.update', group: 'Akun & Akses', description: 'Mengubah data akun, username, dan penugasan' },
  { permission_name: 'users.toggle_active', group: 'Akun & Akses', description: 'Menonaktifkan atau mengaktifkan kembali akun' },
  { permission_name: 'users.reset_password', group: 'Akun & Akses', description: 'Mereset password pengguna dan mencabut session' },
  { permission_name: 'users.delete', group: 'Akun & Akses', description: 'Menghapus akun sesuai prosedur relasi data' },
  { permission_name: 'users.import', group: 'Akun & Akses', description: 'Impor massal akun santri melalui Excel' },
  { permission_name: 'roles.manage', group: 'Akun & Akses', description: 'Mengatur role dan matriks permission' },
  { permission_name: 'settings.manage', group: 'Sistem', description: 'Mengatur konfigurasi sistem asrama' },
  { permission_name: 'audit.read', group: 'Sistem', description: 'Melihat catatan audit log aktivitas sistem' },
  { permission_name: 'sessions.revoke', group: 'Sistem', description: 'Mengakhiri session aktif pengguna' },
  { permission_name: 'dashboard.executive', group: 'Operasional', description: 'Melihat ringkasan statistik seluruh asrama' },
  { permission_name: 'dormitory.read', group: 'Operasional', description: 'Melihat data asrama, gedung, dan kamar' },
  { permission_name: 'dormitory.manage', group: 'Operasional', description: 'Mengelola data asrama, gedung, dan kamar' },
  { permission_name: 'students.read_assigned', group: 'Pembinaan', description: 'Melihat data santri binaan atau asrama penugasan' },
  { permission_name: 'students.read_self', group: 'Pembinaan', description: 'Melihat profil pribadi santri' },
  { permission_name: 'parents.read_children', group: 'Pembinaan', description: 'Melihat informasi anak yang terhubung' },
  { permission_name: 'parents.link', group: 'Pembinaan', description: 'Menghubungkan akun orang tua dengan santri' },
  { permission_name: 'attendance.manage', group: 'Pembinaan', description: 'Mencatat kehadiran dan verifikasi kegiatan santri' },
  { permission_name: 'counseling.manage', group: 'Pembinaan', description: 'Memberikan dan mengelola catatan pembinaan santri' },
  { permission_name: 'permits.request', group: 'Perizinan', description: 'Mengajukan izin keluar atau kepulangan' },
  { permission_name: 'permits.read', group: 'Perizinan', description: 'Melihat daftar izin sesuai kewenangan' },
  { permission_name: 'permits.approve', group: 'Perizinan', description: 'Menyetujui atau menolak pengajuan izin' },
  { permission_name: 'gate.verify', group: 'Gerbang', description: 'Memindai QR Code dan mencatat keluar/kembali santri' },
  { permission_name: 'inventory.manage', group: 'Sarpras', description: 'Mengelola inventaris asrama' },
  { permission_name: 'facility_reports.create', group: 'Sarpras', description: 'Mengirim laporan kerusakan fasilitas' },
  { permission_name: 'facility_reports.manage', group: 'Sarpras', description: 'Memproses dan menyelesaikan laporan kerusakan' },
  { permission_name: 'announcements.read', group: 'Informasi', description: 'Melihat pengumuman sesuai audiens' },
  { permission_name: 'announcements.manage', group: 'Informasi', description: 'Membuat dan mengelola pengumuman asrama' },
  { permission_name: 'schedules.read', group: 'Informasi', description: 'Melihat jadwal kegiatan harian asrama' },
];

export const DEFAULT_ROLE_PERMISSIONS: Record<RoleName, string[]> = {
  SUPER_ADMIN: PERMISSION_DEFINITIONS.map((p) => p.permission_name),
  KEPALA_ASRAMA: [
    'dashboard.executive',
    'dormitory.read',
    'dormitory.manage',
    'students.read_assigned',
    'attendance.manage',
    'counseling.manage',
    'permits.read',
    'permits.approve',
    'facility_reports.create',
    'announcements.read',
    'announcements.manage',
    'schedules.read',
    'parents.link',
  ],
  PEMBINA_ASRAMA: [
    'dormitory.read',
    'students.read_assigned',
    'attendance.manage',
    'counseling.manage',
    'permits.read',
    'facility_reports.create',
    'announcements.read',
    'schedules.read',
  ],
  PETUGAS_GERBANG: [
    'permits.read',
    'gate.verify',
    'announcements.read',
    'schedules.read',
  ],
  PETUGAS_SARPRAS: [
    'dormitory.read',
    'inventory.manage',
    'facility_reports.create',
    'facility_reports.manage',
    'announcements.read',
    'schedules.read',
  ],
  SANTRI: [
    'students.read_self',
    'permits.request',
    'permits.read',
    'facility_reports.create',
    'announcements.read',
    'schedules.read',
  ],
  ORANG_TUA: [
    'parents.read_children',
    'permits.read',
    'announcements.read',
    'schedules.read',
  ],
  PIMPINAN: [
    'dashboard.executive',
    'dormitory.read',
    'students.read_assigned',
    'permits.read',
    'permits.approve',
    'audit.read',
    'announcements.read',
    'announcements.manage',
    'schedules.read',
  ],
};

export const INITIAL_DORMITORIES = [
  { id: '11111111-1111-4111-8111-111111111101', code: 'ASR-PA', name: 'Asrama Putra Al-Farabi', gender: 'PUTRA' },
  { id: '11111111-1111-4111-8111-111111111102', code: 'ASR-PI', name: 'Asrama Putri Khadijah', gender: 'PUTRI' },
];

export const INITIAL_BUILDINGS = [
  { id: '22222222-2222-4222-8222-222222222201', dormitory_id: '11111111-1111-4111-8111-111111111101', code: 'GDG-PA-A', name: 'Gedung Ibnu Sina' },
  { id: '22222222-2222-4222-8222-222222222202', dormitory_id: '11111111-1111-4111-8111-111111111101', code: 'GDG-PA-B', name: 'Gedung Al-Khawarizmi' },
  { id: '22222222-2222-4222-8222-222222222203', dormitory_id: '11111111-1111-4111-8111-111111111102', code: 'GDG-PI-A', name: 'Gedung Aisyah' },
  { id: '22222222-2222-4222-8222-222222222204', dormitory_id: '11111111-1111-4111-8111-111111111102', code: 'GDG-PI-B', name: 'Gedung Fatimah' },
];

export const INITIAL_ROOMS = [
  { id: '33333333-3333-4333-8333-333333333301', building_id: '22222222-2222-4222-8222-222222222201', room_number: 'A-101', capacity: 8, floor: 1 },
  { id: '33333333-3333-4333-8333-333333333302', building_id: '22222222-2222-4222-8222-222222222201', room_number: 'A-102', capacity: 8, floor: 1 },
  { id: '33333333-3333-4333-8333-333333333303', building_id: '22222222-2222-4222-8222-222222222202', room_number: 'B-201', capacity: 8, floor: 2 },
  { id: '33333333-3333-4333-8333-333333333304', building_id: '22222222-2222-4222-8222-222222222203', room_number: 'C-101', capacity: 6, floor: 1 },
  { id: '33333333-3333-4333-8333-333333333305', building_id: '22222222-2222-4222-8222-222222222203', room_number: 'C-102', capacity: 6, floor: 1 },
  { id: '33333333-3333-4333-8333-333333333306', building_id: '22222222-2222-4222-8222-222222222204', room_number: 'D-201', capacity: 6, floor: 2 },
];

export const INITIAL_SCHEDULES = [
  { id: '44444444-4444-4444-8444-444444444401', day_of_week: 'Setiap Hari', start_time: '04:00', end_time: '05:15', activity: 'Qiyamul Lail & Shalat Subuh Berjamaah', location: 'Masjid Utama LQBS' },
  { id: '44444444-4444-4444-8444-444444444402', day_of_week: 'Setiap Hari', start_time: '05:15', end_time: '06:30', activity: 'Halaqah Tahfidz Pagi (Ziyadah)', location: 'Selasar Asrama & Masjid' },
  { id: '44444444-4444-4444-8444-444444444403', day_of_week: 'Senin - Jumat', start_time: '07:30', end_time: '14:30', activity: 'Kegiatan Belajar Mengajar Formal', location: 'Gedung Akademik' },
  { id: '44444444-4444-4444-8444-444444444404', day_of_week: 'Setiap Hari', start_time: '16:00', end_time: '17:15', activity: 'Olahraga Sore & Kebersihan Kamar', location: 'Lapangan & Asrama' },
  { id: '44444444-4444-4444-8444-444444444405', day_of_week: 'Setiap Hari', start_time: '18:15', end_time: '19:30', activity: 'Shalat Maghrib & Murajaah Bersama', location: 'Masjid Utama LQBS' },
  { id: '44444444-4444-4444-8444-444444444406', day_of_week: 'Setiap Hari', start_time: '20:00', end_time: '21:15', activity: 'Belajar Mandiri Terbimbing', location: 'Ruang Belajar Gedung' },
  { id: '44444444-4444-4444-8444-444444444407', day_of_week: 'Setiap Hari', start_time: '22:00', end_time: '03:45', activity: 'Istirahat Malam & Penguncian Gerbang', location: 'Seluruh Asrama' },
];

export const EDUCATION_UNITS = ['SMP LQBS', 'SMA LQBS', 'Program Tahfidz', 'Manajemen Asrama', 'Sarana & Prasarana', 'Keamanan & Gerbang'];
export const CLASS_GROUPS = ['VII-A', 'VII-B', 'VIII-A', 'VIII-B', 'IX-A', 'X-IPA', 'X-IPS', 'XI-IPA', 'XII-IPA', 'Halaqah 1', 'Halaqah 2', 'Halaqah 3'];
export const DEFAULT_SYSTEM_SETTINGS: Record<string, string> = {
  institution_name: 'Lampung Quranic Boarding School',
  app_title: 'LQBS Dormitory Management System',
  session_ttl_hours: '12',
  max_login_attempts: '5',
  lockout_minutes: '15',
  force_password_change_on_first_login: 'true',
  gate_curfew_time: '21:00',
};
