export type RoleName =
  | 'SUPER_ADMIN'
  | 'KEPALA_ASRAMA'
  | 'PEMBINA_ASRAMA'
  | 'PETUGAS_GERBANG'
  | 'PETUGAS_SARPRAS'
  | 'SANTRI'
  | 'ORANG_TUA'
  | 'PIMPINAN';

export interface UserAssignment {
  id: string;
  user_id: string;
  dormitory_id: string | null;
  building_id: string | null;
  room_id: string | null;
  class_id: string | null;
  assignment_type: string;
  created_at: string;
}

export interface AuthUser {
  id: string;
  full_name: string;
  username: string;
  education_unit: string | null;
  is_active: boolean;
  must_change_password: boolean;
  last_login_at: string | null;
  created_at: string;
  updated_at: string;
  roles: RoleName[];
  permissions: string[];
  assignments: UserAssignment[];
}

export interface ManagedUser {
  id: string;
  full_name: string;
  username: string;
  education_unit: string | null;
  is_active: boolean;
  must_change_password: boolean;
  last_login_at: string | null;
  created_at: string;
  updated_at: string;
  roles: RoleName[];
  assignments: UserAssignment[];
  activeSessions: number;
  linkedChildren: Array<{
    linkId: string;
    studentId: string;
    fullName: string;
    username: string;
    relationship: string;
  }>;
}

export interface RoleSummary {
  id: string;
  role_name: RoleName;
  label: string;
  description: string;
  userCount: number;
  permissions: string[];
}

export interface PermissionItem {
  id: string;
  permission_name: string;
  group: string;
  description: string;
}

export interface StructureMeta {
  dormitories: Array<{ id: string; code: string; name: string; gender: string }>;
  buildings: Array<{ id: string; dormitory_id: string; code: string; name: string }>;
  rooms: Array<{ id: string; building_id: string; room_number: string; capacity: number; floor: number; label: string }>;
  educationUnits: string[];
  classGroups: string[];
  roles: Array<{ role_name: RoleName; label: string; description: string }>;
}

export interface DashboardSummary {
  storageMode: 'postgresql' | 'local';
  stats: {
    totalUsers: number;
    activeUsers: number;
    activeSessions: number;
    dormitoryCount: number;
    roomCount: number;
    accessibleStudentCount: number;
    pendingPermits: number;
    approvedReady: number;
    activeOutside: number;
    openReports: number;
    totalInventory: number;
    todayAttendance: number;
  };
  roleBreakdown: Array<{ roleName: RoleName; label: string; count: number }>;
  recentAudit: AuditLogItem[];
  nextSchedules: ScheduleItem[];
}

export interface AuditLogItem {
  id: string;
  actor_user_id: string | null;
  actor_username: string | null;
  action: string;
  target_type: string | null;
  target_id: string | null;
  metadata_json: Record<string, unknown> | null;
  ip_address: string | null;
  created_at: string;
}

export interface PasswordResetLogItem {
  id: string;
  user_id: string;
  reset_by: string;
  targetName: string;
  targetUsername: string;
  resetByName: string;
  resetByUsername: string;
  created_at: string;
}

export interface StudentRecord {
  id: string;
  full_name: string;
  username: string;
  education_unit: string | null;
  is_active: boolean;
  dormitoryName: string;
  buildingName: string;
  roomId: string | null;
  roomLabel: string;
  classId: string;
  permitCount: number;
  activePermitStatus: string | null;
  attendance: Array<{
    id: string;
    activity_name: string;
    date: string;
    status: string;
    notes: string | null;
  }>;
  counselingNotes: Array<{
    id: string;
    category: string;
    note: string;
    authorName: string;
    created_at: string;
  }>;
}

export interface LeavePermitItem {
  id: string;
  student_user_id: string;
  studentName: string;
  studentUsername: string;
  roomLabel: string;
  permit_type: string;
  destination: string;
  reason: string;
  departure_at: string;
  expected_return_at: string;
  status: string;
  qr_code_ref: string;
  approvedByName: string | null;
  approved_at: string | null;
  checked_out_at: string | null;
  returned_at: string | null;
  notes: string | null;
  created_at: string;
}

export interface FacilityReportItem {
  id: string;
  reported_by: string;
  reporterName: string;
  room_id: string | null;
  roomLabel: string;
  item_name: string;
  description: string;
  priority: string;
  status: string;
  resolution_note: string | null;
  created_at: string;
  updated_at: string;
}

export interface InventoryItem {
  id: string;
  room_id: string | null;
  roomLabel: string;
  code: string;
  name: string;
  category: string;
  quantity: number;
  condition: string;
  updated_at: string;
}

export interface AnnouncementItem {
  id: string;
  title: string;
  content: string;
  audience: string;
  authorName: string;
  created_at: string;
}

export interface ScheduleItem {
  id: string;
  day_of_week: string;
  start_time: string;
  end_time: string;
  activity: string;
  location: string;
}

export const ROLE_LABELS: Record<RoleName, string> = {
  SUPER_ADMIN: 'Super Admin',
  KEPALA_ASRAMA: 'Kepala Asrama',
  PEMBINA_ASRAMA: 'Pembina Asrama',
  PETUGAS_GERBANG: 'Petugas Gerbang',
  PETUGAS_SARPRAS: 'Petugas Sarpras',
  SANTRI: 'Santri',
  ORANG_TUA: 'Orang Tua',
  PIMPINAN: 'Pimpinan',
};

export function hasPermission(user: AuthUser | null, permission: string): boolean {
  if (!user) return false;
  return user.roles.includes('SUPER_ADMIN') || user.permissions.includes(permission);
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}
