import type { RoleName } from './constants.ts';

export interface UserRow {
  id: string;
  full_name: string;
  username: string;
  password_hash: string;
  education_unit: string | null;
  is_active: boolean;
  must_change_password: boolean;
  last_login_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface RoleRow {
  id: string;
  role_name: RoleName;
  description: string;
  created_at: string;
}

export interface PermissionRow {
  id: string;
  permission_name: string;
  description: string;
}

export interface UserRoleRow {
  id: string;
  user_id: string;
  role_id: string;
  created_at: string;
}

export interface RolePermissionRow {
  id: string;
  role_id: string;
  permission_id: string;
}

export interface UserAssignmentRow {
  id: string;
  user_id: string;
  dormitory_id: string | null;
  building_id: string | null;
  room_id: string | null;
  class_id: string | null;
  assignment_type: string;
  created_at: string;
}

export interface UserSessionRow {
  id: string;
  user_id: string;
  session_token_hash: string;
  expires_at: string;
  revoked_at: string | null;
  user_agent: string | null;
  ip_address: string | null;
  created_at: string;
}

export interface PasswordResetLogRow {
  id: string;
  user_id: string;
  reset_by: string;
  created_at: string;
}

export interface AuditLogRow {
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

export interface DormitoryRow {
  id: string;
  code: string;
  name: string;
  gender: string;
  created_at: string;
}

export interface BuildingRow {
  id: string;
  dormitory_id: string;
  code: string;
  name: string;
}

export interface RoomRow {
  id: string;
  building_id: string;
  room_number: string;
  capacity: number;
  floor: number;
}

export interface StudentParentRow {
  id: string;
  student_user_id: string;
  parent_user_id: string;
  relationship: string;
  created_at: string;
}

export interface LeavePermitRow {
  id: string;
  student_user_id: string;
  room_id: string | null;
  permit_type: string;
  destination: string;
  reason: string;
  departure_at: string;
  expected_return_at: string;
  status: string;
  qr_code_ref: string;
  qr_token_hash: string;
  approved_by: string | null;
  approved_at: string | null;
  checked_out_at: string | null;
  checked_out_by: string | null;
  returned_at: string | null;
  returned_by: string | null;
  notes: string | null;
  created_at: string;
}

export interface AttendanceRecordRow {
  id: string;
  student_user_id: string;
  recorded_by: string;
  activity_name: string;
  date: string;
  status: string;
  notes: string | null;
  created_at: string;
}

export interface CounselingNoteRow {
  id: string;
  student_user_id: string;
  author_user_id: string;
  category: string;
  note: string;
  created_at: string;
}

export interface FacilityReportRow {
  id: string;
  reported_by: string;
  room_id: string | null;
  item_name: string;
  description: string;
  priority: string;
  status: string;
  handled_by: string | null;
  resolution_note: string | null;
  created_at: string;
  updated_at: string;
}

export interface InventoryItemRow {
  id: string;
  room_id: string | null;
  code: string;
  name: string;
  category: string;
  quantity: number;
  condition: string;
  updated_by: string | null;
  updated_at: string;
}

export interface AnnouncementRow {
  id: string;
  title: string;
  content: string;
  audience: string;
  created_by: string;
  created_at: string;
}

export interface ScheduleRow {
  id: string;
  day_of_week: string;
  start_time: string;
  end_time: string;
  activity: string;
  location: string;
  created_at: string;
}

export interface SystemSettingRow {
  key: string;
  value: string;
  updated_by: string | null;
  updated_at: string;
}

export interface DatabaseState {
  users: UserRow[];
  roles: RoleRow[];
  permissions: PermissionRow[];
  user_roles: UserRoleRow[];
  role_permissions: RolePermissionRow[];
  user_assignments: UserAssignmentRow[];
  user_sessions: UserSessionRow[];
  password_reset_logs: PasswordResetLogRow[];
  audit_logs: AuditLogRow[];
  dormitories: DormitoryRow[];
  buildings: BuildingRow[];
  rooms: RoomRow[];
  student_parents: StudentParentRow[];
  leave_permits: LeavePermitRow[];
  attendance_records: AttendanceRecordRow[];
  counseling_notes: CounselingNoteRow[];
  facility_reports: FacilityReportRow[];
  inventory_items: InventoryItemRow[];
  announcements: AnnouncementRow[];
  schedules: ScheduleRow[];
  system_settings: SystemSettingRow[];
}

export interface AuthenticatedUser {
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
  assignments: UserAssignmentRow[];
}
