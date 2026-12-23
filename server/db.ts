import fs from 'node:fs';
import path from 'node:path';
import pg from 'pg';
import {
  DEFAULT_ROLE_PERMISSIONS,
  DEFAULT_SYSTEM_SETTINGS,
  INITIAL_BUILDINGS,
  INITIAL_DORMITORIES,
  INITIAL_ROOMS,
  INITIAL_SCHEDULES,
  PERMISSION_DEFINITIONS,
  ROLE_DEFINITIONS,
} from './constants.ts';
import type { RoleName } from './constants.ts';
import { generateUuid, hashPassword, normalizeUsername, sanitizeAuditMetadata, validatePasswordStrength } from './security.ts';
import type {
  AnnouncementRow,
  AttendanceRecordRow,
  AuditLogRow,
  AuthenticatedUser,
  BuildingRow,
  CounselingNoteRow,
  DatabaseState,
  DormitoryRow,
  FacilityReportRow,
  InventoryItemRow,
  LeavePermitRow,
  PasswordResetLogRow,
  PermissionRow,
  RolePermissionRow,
  RoleRow,
  RoomRow,
  ScheduleRow,
  StudentParentRow,
  SystemSettingRow,
  UserAssignmentRow,
  UserRoleRow,
  UserRow,
  UserSessionRow,
} from './types.ts';

const { Pool } = pg;

const STORE_DIR = path.resolve(process.cwd(), '.lqbs-store');
const STORE_FILE = path.join(STORE_DIR, 'db.json');
const SCHEMA_SQL_PATH = path.resolve(process.cwd(), 'server', 'sql', 'schema.sql');

const ALLOWED_TABLES = [
  'users',
  'roles',
  'permissions',
  'user_roles',
  'role_permissions',
  'user_assignments',
  'user_sessions',
  'password_reset_logs',
  'audit_logs',
  'dormitories',
  'buildings',
  'rooms',
  'student_parents',
  'leave_permits',
  'attendance_records',
  'counseling_notes',
  'facility_reports',
  'inventory_items',
  'announcements',
  'schedules',
  'system_settings',
] as const;

type TableName = (typeof ALLOWED_TABLES)[number];

let pool: pg.Pool | null = null;
let memoryState: DatabaseState | null = null;
let initPromise: Promise<void> | null = null;
let usingPostgres = false;

function hasDatabaseUrl(): boolean {
  const url = process.env.DATABASE_URL;
  return typeof url === 'string' && /^postgres(ql)?:\/\//i.test(url.trim());
}

function createEmptyState(): DatabaseState {
  return {
    users: [],
    roles: [],
    permissions: [],
    user_roles: [],
    role_permissions: [],
    user_assignments: [],
    user_sessions: [],
    password_reset_logs: [],
    audit_logs: [],
    dormitories: [],
    buildings: [],
    rooms: [],
    student_parents: [],
    leave_permits: [],
    attendance_records: [],
    counseling_notes: [],
    facility_reports: [],
    inventory_items: [],
    announcements: [],
    schedules: [],
    system_settings: [],
  };
}

function loadLocalStore(): DatabaseState {
  try {
    if (fs.existsSync(STORE_FILE)) {
      const raw = fs.readFileSync(STORE_FILE, 'utf8');
      const parsed = JSON.parse(raw) as Partial<DatabaseState>;
      return { ...createEmptyState(), ...parsed };
    }
  } catch (err) {
    console.error('Failed to read local store, initializing clean state:', err);
  }
  return createEmptyState();
}

function saveLocalStore(state: DatabaseState): void {
  if (!fs.existsSync(STORE_DIR)) {
    fs.mkdirSync(STORE_DIR, { recursive: true });
  }
  const tmpFile = `${STORE_FILE}.${process.pid}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(state, null, 2), 'utf8');
  fs.renameSync(tmpFile, STORE_FILE);
}

async function seedReferenceData(state: DatabaseState): Promise<boolean> {
  let changed = false;
  const now = new Date().toISOString();

  // Seed roles
  const roleByName = new Map<string, RoleRow>(state.roles.map((r) => [r.role_name, r]));
  for (const def of ROLE_DEFINITIONS) {
    if (!roleByName.has(def.role_name)) {
      const row: RoleRow = {
        id: generateUuid(),
        role_name: def.role_name,
        description: def.description,
        created_at: now,
      };
      state.roles.push(row);
      roleByName.set(def.role_name, row);
      changed = true;
    }
  }

  // Seed permissions
  const permByName = new Map<string, PermissionRow>(state.permissions.map((p) => [p.permission_name, p]));
  for (const def of PERMISSION_DEFINITIONS) {
    if (!permByName.has(def.permission_name)) {
      const row: PermissionRow = {
        id: generateUuid(),
        permission_name: def.permission_name,
        description: def.description,
      };
      state.permissions.push(row);
      permByName.set(def.permission_name, row);
      changed = true;
    }
  }

  // Seed default role_permissions only if empty
  if (state.role_permissions.length === 0) {
    for (const [roleName, permNames] of Object.entries(DEFAULT_ROLE_PERMISSIONS)) {
      const role = roleByName.get(roleName);
      if (!role) continue;
      for (const permName of permNames) {
        const perm = permByName.get(permName);
        if (!perm) continue;
        state.role_permissions.push({
          id: generateUuid(),
          role_id: role.id,
          permission_id: perm.id,
        });
      }
    }
    changed = true;
  }

  // Seed dormitories, buildings, rooms
  if (state.dormitories.length === 0) {
    for (const d of INITIAL_DORMITORIES) {
      state.dormitories.push({ ...d, created_at: now });
    }
    changed = true;
  }
  if (state.buildings.length === 0) {
    for (const b of INITIAL_BUILDINGS) {
      state.buildings.push({ ...b });
    }
    changed = true;
  }
  if (state.rooms.length === 0) {
    for (const r of INITIAL_ROOMS) {
      state.rooms.push({ ...r });
    }
    changed = true;
  }
  if (state.schedules.length === 0) {
    for (const s of INITIAL_SCHEDULES) {
      state.schedules.push({ ...s, created_at: now });
    }
    changed = true;
  }

  // Seed default system settings
  const existingKeys = new Set(state.system_settings.map((s) => s.key));
  for (const [key, value] of Object.entries(DEFAULT_SYSTEM_SETTINGS)) {
    if (!existingKeys.has(key)) {
      state.system_settings.push({ key, value, updated_by: null, updated_at: now });
      changed = true;
    }
  }

  // Optional env-based first Super Admin bootstrap (never hardcoded)
  const envUser = normalizeUsername(process.env.INITIAL_ADMIN_USERNAME || '');
  const envPass = process.env.INITIAL_ADMIN_PASSWORD || '';
  if (envUser && envPass && state.users.length === 0 && validatePasswordStrength(envPass).valid) {
    const adminId = generateUuid();
    const superRole = roleByName.get('SUPER_ADMIN');
    if (superRole) {
      state.users.push({
        id: adminId,
        full_name: 'Super Administrator LQBS',
        username: envUser,
        password_hash: await hashPassword(envPass),
        education_unit: 'Manajemen Asrama',
        is_active: true,
        must_change_password: false,
        last_login_at: null,
        created_at: now,
        updated_at: now,
      });
      state.user_roles.push({
        id: generateUuid(),
        user_id: adminId,
        role_id: superRole.id,
        created_at: now,
      });
      changed = true;
    }
  }

  return changed;
}

async function initPostgresAndLoad(): Promise<DatabaseState> {
  const connectionString = process.env.DATABASE_URL!.trim();
  const isLocal = /localhost|127\.0\.0\.1/.test(connectionString);
  pool = new Pool({
    connectionString,
    ssl: isLocal ? false : { rejectUnauthorized: true },
    max: 10,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 10000,
  });

  const ddl = fs.readFileSync(SCHEMA_SQL_PATH, 'utf8');
  await pool.query(ddl);

  const state = createEmptyState();
  for (const table of ALLOWED_TABLES) {
    const res = await pool.query(`SELECT * FROM ${table}`);
    (state as unknown as Record<string, unknown[]>)[table] = res.rows.map((row) => {
      const normalized: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(row)) {
        normalized[k] = v instanceof Date ? v.toISOString() : v;
      }
      return normalized;
    });
  }

  const changed = await seedReferenceData(state);
  if (changed) {
    await syncSeededTablesToPg(state);
  }
  usingPostgres = true;
  return state;
}

async function syncSeededTablesToPg(state: DatabaseState): Promise<void> {
  if (!pool) return;
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    for (const r of state.roles) {
      await client.query(
        'INSERT INTO roles (id, role_name, description, created_at) VALUES ($1,$2,$3,$4) ON CONFLICT (role_name) DO NOTHING',
        [r.id, r.role_name, r.description, r.created_at]
      );
    }
    for (const p of state.permissions) {
      await client.query(
        'INSERT INTO permissions (id, permission_name, description) VALUES ($1,$2,$3) ON CONFLICT (permission_name) DO NOTHING',
        [p.id, p.permission_name, p.description]
      );
    }
    for (const rp of state.role_permissions) {
      await client.query(
        'INSERT INTO role_permissions (id, role_id, permission_id) VALUES ($1,$2,$3) ON CONFLICT (role_id, permission_id) DO NOTHING',
        [rp.id, rp.role_id, rp.permission_id]
      );
    }
    for (const d of state.dormitories) {
      await client.query(
        'INSERT INTO dormitories (id, code, name, gender, created_at) VALUES ($1,$2,$3,$4,$5) ON CONFLICT (code) DO NOTHING',
        [d.id, d.code, d.name, d.gender, d.created_at]
      );
    }
    for (const b of state.buildings) {
      await client.query(
        'INSERT INTO buildings (id, dormitory_id, code, name) VALUES ($1,$2,$3,$4) ON CONFLICT (code) DO NOTHING',
        [b.id, b.dormitory_id, b.code, b.name]
      );
    }
    for (const rm of state.rooms) {
      await client.query(
        'INSERT INTO rooms (id, building_id, room_number, capacity, floor) VALUES ($1,$2,$3,$4,$5) ON CONFLICT (building_id, room_number) DO NOTHING',
        [rm.id, rm.building_id, rm.room_number, rm.capacity, rm.floor]
      );
    }
    for (const s of state.schedules) {
      await client.query(
        'INSERT INTO schedules (id, day_of_week, start_time, end_time, activity, location, created_at) VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT (id) DO NOTHING',
        [s.id, s.day_of_week, s.start_time, s.end_time, s.activity, s.location, s.created_at]
      );
    }
    for (const st of state.system_settings) {
      await client.query(
        'INSERT INTO system_settings (key, value, updated_by, updated_at) VALUES ($1,$2,$3,$4) ON CONFLICT (key) DO NOTHING',
        [st.key, st.value, st.updated_by, st.updated_at]
      );
    }
    for (const u of state.users) {
      await client.query(
        `INSERT INTO users (id, full_name, username, password_hash, education_unit, is_active, must_change_password, last_login_at, created_at, updated_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) ON CONFLICT (username) DO NOTHING`,
        [u.id, u.full_name, u.username, u.password_hash, u.education_unit, u.is_active, u.must_change_password, u.last_login_at, u.created_at, u.updated_at]
      );
    }
    for (const ur of state.user_roles) {
      await client.query(
        'INSERT INTO user_roles (id, user_id, role_id, created_at) VALUES ($1,$2,$3,$4) ON CONFLICT (user_id, role_id) DO NOTHING',
        [ur.id, ur.user_id, ur.role_id, ur.created_at]
      );
    }
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function ensureDb(): Promise<DatabaseState> {
  if (memoryState) return memoryState;
  if (!initPromise) {
    initPromise = (async () => {
      if (hasDatabaseUrl()) {
        memoryState = await initPostgresAndLoad();
      } else {
        const local = loadLocalStore();
        const changed = await seedReferenceData(local);
        if (changed || !fs.existsSync(STORE_FILE)) {
          saveLocalStore(local);
        }
        usingPostgres = false;
        memoryState = local;
      }
    })();
  }
  await initPromise;
  return memoryState!;
}

export function getStorageMode(): 'postgresql' | 'local' {
  return usingPostgres ? 'postgresql' : 'local';
}

export async function pgExec(sql: string, params: unknown[] = []): Promise<void> {
  if (!usingPostgres || !pool) return;
  await pool.query(sql, params);
}

export function persistLocalIfNeeded(): void {
  if (!usingPostgres && memoryState) {
    saveLocalStore(memoryState);
  }
}

export async function persistChange(sqlOps?: Array<{ sql: string; params: unknown[] }>): Promise<void> {
  if (usingPostgres && pool && sqlOps && sqlOps.length > 0) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      for (const op of sqlOps) {
        await client.query(op.sql, op.params);
      }
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  } else {
    persistLocalIfNeeded();
  }
}

export async function hydrateUser(db: DatabaseState, userId: string): Promise<AuthenticatedUser | null> {
  const user = db.users.find((u) => u.id === userId);
  if (!user) return null;

  const userRoleIds = new Set(db.user_roles.filter((ur) => ur.user_id === user.id).map((ur) => ur.role_id));
  const roles = db.roles.filter((r) => userRoleIds.has(r.id)).map((r) => r.role_name);

  const permIdSet = new Set(
    db.role_permissions.filter((rp) => userRoleIds.has(rp.role_id)).map((rp) => rp.permission_id)
  );
  const permissions = db.permissions
    .filter((p) => permIdSet.has(p.id))
    .map((p) => p.permission_name);

  const assignments = db.user_assignments.filter((a) => a.user_id === user.id);

  return {
    id: user.id,
    full_name: user.full_name,
    username: user.username,
    education_unit: user.education_unit,
    is_active: user.is_active,
    must_change_password: user.must_change_password,
    last_login_at: user.last_login_at,
    created_at: user.created_at,
    updated_at: user.updated_at,
    roles,
    permissions,
    assignments,
  };
}

export function sanitizeUserPublic(user: UserRow) {
  return {
    id: user.id,
    full_name: user.full_name,
    username: user.username,
    education_unit: user.education_unit,
    is_active: user.is_active,
    must_change_password: user.must_change_password,
    last_login_at: user.last_login_at,
    created_at: user.created_at,
    updated_at: user.updated_at,
  };
}

export async function writeAuditLog(
  db: DatabaseState,
  entry: {
    actor_user_id: string | null;
    actor_username: string | null;
    action: string;
    target_type?: string | null;
    target_id?: string | null;
    metadata_json?: Record<string, unknown> | null;
    ip_address?: string | null;
  }
): Promise<AuditLogRow> {
  const row: AuditLogRow = {
    id: generateUuid(),
    actor_user_id: entry.actor_user_id,
    actor_username: entry.actor_username,
    action: entry.action,
    target_type: entry.target_type ?? null,
    target_id: entry.target_id ?? null,
    metadata_json: sanitizeAuditMetadata(entry.metadata_json),
    ip_address: entry.ip_address ?? null,
    created_at: new Date().toISOString(),
  };
  db.audit_logs.unshift(row);
  if (db.audit_logs.length > 2000) {
    db.audit_logs.length = 2000;
  }
  await persistChange([
    {
      sql: `INSERT INTO audit_logs (id, actor_user_id, actor_username, action, target_type, target_id, metadata_json, ip_address, created_at)
            VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      params: [
        row.id,
        row.actor_user_id,
        row.actor_username,
        row.action,
        row.target_type,
        row.target_id,
        row.metadata_json ? JSON.stringify(row.metadata_json) : null,
        row.ip_address,
        row.created_at,
      ],
    },
  ]);
  return row;
}

export function getSettingValue(db: DatabaseState, key: string, fallback: string): string {
  return db.system_settings.find((s) => s.key === key)?.value ?? fallback;
}

export function hasSuperAdmin(db: DatabaseState): boolean {
  const superRole = db.roles.find((r) => r.role_name === 'SUPER_ADMIN');
  if (!superRole) return false;
  return db.user_roles.some((ur) => ur.role_id === superRole.id);
}

export function getActiveSessionCount(db: DatabaseState, userId: string): number {
  const now = Date.now();
  return db.user_sessions.filter(
    (s) => s.user_id === userId && !s.revoked_at && new Date(s.expires_at).getTime() > now
  ).length;
}

export async function revokeAllUserSessions(db: DatabaseState, userId: string): Promise<number> {
  const now = new Date().toISOString();
  let count = 0;
  for (const s of db.user_sessions) {
    if (s.user_id === userId && !s.revoked_at) {
      s.revoked_at = now;
      count += 1;
    }
  }
  await persistChange([
    {
      sql: 'UPDATE user_sessions SET revoked_at = $1 WHERE user_id = $2 AND revoked_at IS NULL',
      params: [now, userId],
    },
  ]);
  return count;
}

export function canAccessStudent(
  db: DatabaseState,
  actor: AuthenticatedUser,
  studentId: string
): boolean {
  if (actor.roles.includes('SUPER_ADMIN') || actor.roles.includes('PIMPINAN')) {
    return true;
  }
  if (actor.roles.includes('SANTRI')) {
    return actor.id === studentId;
  }
  if (actor.roles.includes('ORANG_TUA')) {
    return db.student_parents.some(
      (link) => link.parent_user_id === actor.id && link.student_user_id === studentId
    );
  }
  if (actor.roles.includes('KEPALA_ASRAMA') || actor.roles.includes('PEMBINA_ASRAMA')) {
    const actorDormIds = new Set(actor.assignments.map((a) => a.dormitory_id).filter(Boolean));
    const actorBuildingIds = new Set(actor.assignments.map((a) => a.building_id).filter(Boolean));
    const actorRoomIds = new Set(actor.assignments.map((a) => a.room_id).filter(Boolean));
    const actorClassIds = new Set(actor.assignments.map((a) => a.class_id).filter(Boolean));

    // If staff has no specific scoped assignment yet, Kepala Asrama cannot access unassigned students
    if (actorDormIds.size === 0 && actorBuildingIds.size === 0 && actorRoomIds.size === 0 && actorClassIds.size === 0) {
      return false;
    }
    const studentAssignments = db.user_assignments.filter((a) => a.user_id === studentId);
    return studentAssignments.some((sa) => {
      if (sa.room_id && actorRoomIds.has(sa.room_id)) return true;
      if (sa.class_id && actorClassIds.has(sa.class_id)) return true;
      if (sa.building_id && actorBuildingIds.has(sa.building_id)) return true;
      if (sa.dormitory_id && actorDormIds.has(sa.dormitory_id)) return true;
      return false;
    });
  }
  return false;
}

export function getAccessibleStudentIds(db: DatabaseState, actor: AuthenticatedUser): Set<string> {
  const studentRole = db.roles.find((r) => r.role_name === 'SANTRI');
  const allStudentIds = new Set(
    studentRole
      ? db.user_roles.filter((ur) => ur.role_id === studentRole.id).map((ur) => ur.user_id)
      : []
  );
  const accessible = new Set<string>();
  for (const sid of allStudentIds) {
    if (canAccessStudent(db, actor, sid)) {
      accessible.add(sid);
    }
  }
  return accessible;
}

export function getRoomLabel(db: DatabaseState, roomId: string | null): string {
  if (!roomId) return '—';
  const room = db.rooms.find((r) => r.id === roomId);
  if (!room) return roomId;
  const building = db.buildings.find((b) => b.id === room.building_id);
  return building ? `${building.name} · ${room.room_number}` : room.room_number;
}

export type {
  RoleRow,
  PermissionRow,
  UserRoleRow,
  RolePermissionRow,
  UserAssignmentRow,
  UserSessionRow,
  PasswordResetLogRow,
  AuditLogRow,
  DormitoryRow,
  BuildingRow,
  RoomRow,
  StudentParentRow,
  LeavePermitRow,
  AttendanceRecordRow,
  CounselingNoteRow,
  FacilityReportRow,
  InventoryItemRow,
  AnnouncementRow,
  ScheduleRow,
  SystemSettingRow,
  RoleName,
};
