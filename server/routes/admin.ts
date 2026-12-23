import ExcelJS from 'exceljs';
import { Router } from 'express';
import { z } from 'zod';
import { PERMISSION_DEFINITIONS, ROLE_DEFINITIONS, type RoleName } from '../constants.ts';
import {
  ensureDb,
  getActiveSessionCount,
  hydrateUser,
  persistChange,
  revokeAllUserSessions,
  sanitizeUserPublic,
  writeAuditLog,
} from '../db.ts';
import { enforcePasswordChanged, requireAuth, requirePermission, type AuthedRequest } from '../middleware.ts';
import {
  generateInitialPassword,
  generateUsernameCandidate,
  generateUuid,
  getClientIp,
  hashPassword,
  normalizeUsername,
  validatePasswordStrength,
} from '../security.ts';

const router = Router();

router.use(requireAuth, enforcePasswordChanged);

const roleNames = ROLE_DEFINITIONS.map((r) => r.role_name) as [RoleName, ...RoleName[]];

const assignmentSchema = z.object({
  dormitory_id: z.string().trim().max(80).nullable().optional(),
  building_id: z.string().trim().max(80).nullable().optional(),
  room_id: z.string().trim().max(80).nullable().optional(),
  class_id: z.string().trim().max(80).nullable().optional(),
  assignment_type: z.string().trim().max(60).optional(),
});

const createUserSchema = z.object({
  fullName: z.string().trim().min(3, 'Nama lengkap minimal 3 karakter.').max(160),
  username: z.string().trim().min(3, 'Username minimal 3 karakter.').max(80),
  password: z.string().min(8, 'Password minimal 8 karakter.').max(128),
  confirmPassword: z.string().min(8).max(128),
  role: z.enum(roleNames),
  educationUnit: z.string().trim().max(100).optional().nullable(),
  isActive: z.boolean().optional(),
  mustChangePassword: z.boolean().optional(),
  assignment: assignmentSchema.optional().nullable(),
});

const updateUserSchema = z.object({
  fullName: z.string().trim().min(3).max(160).optional(),
  username: z.string().trim().min(3).max(80).optional(),
  role: z.enum(roleNames).optional(),
  educationUnit: z.string().trim().max(100).optional().nullable(),
  isActive: z.boolean().optional(),
  assignment: assignmentSchema.optional().nullable(),
});

const resetPasswordSchema = z.object({
  newPassword: z.string().min(8, 'Password minimal 8 karakter.').max(128),
  confirmPassword: z.string().min(8).max(128),
});

const parentLinkSchema = z.object({
  studentUserId: z.string().uuid(),
  parentUserId: z.string().uuid(),
  relationship: z.string().trim().min(2).max(40).default('Wali'),
});

// List users with roles, assignments, and active session counts
router.get('/users', requirePermission('users.read'), async (req: AuthedRequest, res) => {
  try {
    const db = await ensureDb();
    const search = String(req.query.search || '').trim().toLowerCase();
    const roleFilter = String(req.query.role || '').trim();
    const statusFilter = String(req.query.status || '').trim();

    const rows = await Promise.all(
      db.users.map(async (u) => {
        const hydrated = await hydrateUser(db, u.id);
        return {
          ...sanitizeUserPublic(u),
          roles: hydrated?.roles ?? [],
          assignments: hydrated?.assignments ?? [],
          activeSessions: getActiveSessionCount(db, u.id),
          linkedChildren: db.student_parents
            .filter((sp) => sp.parent_user_id === u.id)
            .map((sp) => {
              const child = db.users.find((cu) => cu.id === sp.student_user_id);
              return { linkId: sp.id, studentId: sp.student_user_id, fullName: child?.full_name ?? '', username: child?.username ?? '', relationship: sp.relationship };
            }),
        };
      })
    );

    const filtered = rows.filter((u) => {
      if (search) {
        const hay = `${u.full_name} ${u.username} ${u.education_unit || ''}`.toLowerCase();
        if (!hay.includes(search)) return false;
      }
      if (roleFilter && roleFilter !== 'ALL' && !u.roles.includes(roleFilter as RoleName)) {
        return false;
      }
      if (statusFilter === 'ACTIVE' && !u.is_active) return false;
      if (statusFilter === 'INACTIVE' && u.is_active) return false;
      return true;
    });

    filtered.sort((a, b) => b.created_at.localeCompare(a.created_at));
    res.json({ users: filtered });
  } catch (err) {
    console.error('List users error:', err);
    res.status(500).json({ error: 'Gagal memuat daftar pengguna.' });
  }
});

// Create user
router.post('/users', requirePermission('users.create'), async (req: AuthedRequest, res) => {
  try {
    const db = await ensureDb();
    const actor = req.authUser!;
    const ip = getClientIp(req);

    const parsed = createUserSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Data akun tidak valid.' });
      return;
    }

    const { fullName, password, confirmPassword, role, educationUnit, isActive, mustChangePassword, assignment } = parsed.data;
    const username = normalizeUsername(parsed.data.username);
    if (username.length < 3) {
      res.status(400).json({ error: 'Username minimal 3 karakter (huruf, angka, titik, underscore, strip).' });
      return;
    }
    if (password !== confirmPassword) {
      res.status(400).json({ error: 'Konfirmasi password tidak cocok.' });
      return;
    }
    const strength = validatePasswordStrength(password);
    if (!strength.valid) {
      res.status(400).json({ error: strength.error });
      return;
    }
    if (db.users.some((u) => u.username === username)) {
      res.status(409).json({ error: 'Username sudah digunakan oleh akun lain.' });
      return;
    }

    const roleRow = db.roles.find((r) => r.role_name === role);
    if (!roleRow) {
      res.status(400).json({ error: 'Role tidak ditemukan.' });
      return;
    }

    const now = new Date().toISOString();
    const userId = generateUuid();
    const passwordHash = await hashPassword(password);

    const newUser = {
      id: userId,
      full_name: fullName,
      username,
      password_hash: passwordHash,
      education_unit: educationUnit || null,
      is_active: isActive ?? true,
      must_change_password: mustChangePassword ?? true,
      last_login_at: null,
      created_at: now,
      updated_at: now,
    };

    const newUserRole = {
      id: generateUuid(),
      user_id: userId,
      role_id: roleRow.id,
      created_at: now,
    };

    db.users.push(newUser);
    db.user_roles.push(newUserRole);

    const sqlOps: Array<{ sql: string; params: unknown[] }> = [
      {
        sql: `INSERT INTO users (id, full_name, username, password_hash, education_unit, is_active, must_change_password, last_login_at, created_at, updated_at)
              VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
        params: [
          newUser.id,
          newUser.full_name,
          newUser.username,
          newUser.password_hash,
          newUser.education_unit,
          newUser.is_active,
          newUser.must_change_password,
          null,
          newUser.created_at,
          newUser.updated_at,
        ],
      },
      {
        sql: 'INSERT INTO user_roles (id, user_id, role_id, created_at) VALUES ($1,$2,$3,$4)',
        params: [newUserRole.id, newUserRole.user_id, newUserRole.role_id, newUserRole.created_at],
      },
    ];

    if (assignment && (assignment.dormitory_id || assignment.building_id || assignment.room_id || assignment.class_id)) {
      const assignRow = {
        id: generateUuid(),
        user_id: userId,
        dormitory_id: assignment.dormitory_id || null,
        building_id: assignment.building_id || null,
        room_id: assignment.room_id || null,
        class_id: assignment.class_id || null,
        assignment_type: assignment.assignment_type || role,
        created_at: now,
      };
      db.user_assignments.push(assignRow);
      sqlOps.push({
        sql: `INSERT INTO user_assignments (id, user_id, dormitory_id, building_id, room_id, class_id, assignment_type, created_at)
              VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
        params: [
          assignRow.id,
          assignRow.user_id,
          assignRow.dormitory_id,
          assignRow.building_id,
          assignRow.room_id,
          assignRow.class_id,
          assignRow.assignment_type,
          assignRow.created_at,
        ],
      });
    }

    await persistChange(sqlOps);

    await writeAuditLog(db, {
      actor_user_id: actor.id,
      actor_username: actor.username,
      action: 'USER_CREATED',
      target_type: 'user',
      target_id: userId,
      metadata_json: { username, role, educationUnit: educationUnit || null },
      ip_address: ip,
    });

    const created = await hydrateUser(db, userId);
    res.status(201).json({ user: created });
  } catch (err) {
    console.error('Create user error:', err);
    res.status(500).json({ error: 'Gagal membuat akun pengguna.' });
  }
});

// Update user details, username, role, and assignments
router.patch('/users/:id', requirePermission('users.update'), async (req: AuthedRequest, res) => {
  try {
    const db = await ensureDb();
    const actor = req.authUser!;
    const ip = getClientIp(req);
    const targetId = String(req.params.id);

    const target = db.users.find((u) => u.id === targetId);
    if (!target) {
      res.status(404).json({ error: 'Akun tidak ditemukan.' });
      return;
    }

    const parsed = updateUserSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Data perubahan tidak valid.' });
      return;
    }

    const sqlOps: Array<{ sql: string; params: unknown[] }> = [];
    const changes: Record<string, unknown> = {};
    const now = new Date().toISOString();

    if (parsed.data.fullName !== undefined) {
      target.full_name = parsed.data.fullName;
      changes.fullName = parsed.data.fullName;
    }

    if (parsed.data.username !== undefined) {
      const nextUsername = normalizeUsername(parsed.data.username);
      if (nextUsername.length < 3) {
        res.status(400).json({ error: 'Username minimal 3 karakter.' });
        return;
      }
      if (nextUsername !== target.username && db.users.some((u) => u.username === nextUsername && u.id !== targetId)) {
        res.status(409).json({ error: 'Username sudah digunakan.' });
        return;
      }
      if (nextUsername !== target.username) {
        changes.previousUsername = target.username;
        changes.newUsername = nextUsername;
        target.username = nextUsername;
      }
    }

    if (parsed.data.educationUnit !== undefined) {
      target.education_unit = parsed.data.educationUnit || null;
      changes.educationUnit = target.education_unit;
    }

    if (parsed.data.isActive !== undefined) {
      target.is_active = parsed.data.isActive;
      changes.isActive = target.is_active;
    }

    target.updated_at = now;
    sqlOps.push({
      sql: 'UPDATE users SET full_name = $1, username = $2, education_unit = $3, is_active = $4, updated_at = $5 WHERE id = $6',
      params: [target.full_name, target.username, target.education_unit, target.is_active, now, target.id],
    });

    if (parsed.data.role !== undefined) {
      const newRoleRow = db.roles.find((r) => r.role_name === parsed.data.role);
      if (!newRoleRow) {
        res.status(400).json({ error: 'Role tidak valid.' });
        return;
      }
      const prevRoles = db.user_roles
        .filter((ur) => ur.user_id === target.id)
        .map((ur) => db.roles.find((r) => r.id === ur.role_id)?.role_name);

      // Protect against removing the last Super Admin
      if (prevRoles.includes('SUPER_ADMIN') && parsed.data.role !== 'SUPER_ADMIN') {
        const superRole = db.roles.find((r) => r.role_name === 'SUPER_ADMIN');
        const superCount = superRole ? db.user_roles.filter((ur) => ur.role_id === superRole.id).length : 0;
        if (superCount <= 1) {
          res.status(400).json({ error: 'Tidak dapat mengubah role Super Admin terakhir.' });
          return;
        }
      }

      db.user_roles = db.user_roles.filter((ur) => ur.user_id !== target.id);
      const newUr = { id: generateUuid(), user_id: target.id, role_id: newRoleRow.id, created_at: now };
      db.user_roles.push(newUr);

      sqlOps.push({ sql: 'DELETE FROM user_roles WHERE user_id = $1', params: [target.id] });
      sqlOps.push({
        sql: 'INSERT INTO user_roles (id, user_id, role_id, created_at) VALUES ($1,$2,$3,$4)',
        params: [newUr.id, newUr.user_id, newUr.role_id, newUr.created_at],
      });

      await writeAuditLog(db, {
        actor_user_id: actor.id,
        actor_username: actor.username,
        action: 'ROLE_CHANGED',
        target_type: 'user',
        target_id: target.id,
        metadata_json: { previousRoles: prevRoles, newRole: parsed.data.role },
        ip_address: ip,
      });
    }

    if (parsed.data.assignment !== undefined) {
      db.user_assignments = db.user_assignments.filter((a) => a.user_id !== target.id);
      sqlOps.push({ sql: 'DELETE FROM user_assignments WHERE user_id = $1', params: [target.id] });
      const a = parsed.data.assignment;
      if (a && (a.dormitory_id || a.building_id || a.room_id || a.class_id)) {
        const newA = {
          id: generateUuid(),
          user_id: target.id,
          dormitory_id: a.dormitory_id || null,
          building_id: a.building_id || null,
          room_id: a.room_id || null,
          class_id: a.class_id || null,
          assignment_type: a.assignment_type || parsed.data.role || 'ASSIGNMENT',
          created_at: now,
        };
        db.user_assignments.push(newA);
        sqlOps.push({
          sql: `INSERT INTO user_assignments (id, user_id, dormitory_id, building_id, room_id, class_id, assignment_type, created_at)
                VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
          params: [newA.id, newA.user_id, newA.dormitory_id, newA.building_id, newA.room_id, newA.class_id, newA.assignment_type, newA.created_at],
        });
      }
      changes.assignmentUpdated = true;
    }

    await persistChange(sqlOps);

    if (parsed.data.isActive === false) {
      await revokeAllUserSessions(db, target.id);
    }

    await writeAuditLog(db, {
      actor_user_id: actor.id,
      actor_username: actor.username,
      action: 'USER_UPDATED',
      target_type: 'user',
      target_id: target.id,
      metadata_json: changes,
      ip_address: ip,
    });

    const updated = await hydrateUser(db, target.id);
    res.json({ user: updated });
  } catch (err) {
    console.error('Update user error:', err);
    res.status(500).json({ error: 'Gagal memperbarui akun pengguna.' });
  }
});

// Toggle active / inactive
router.patch('/users/:id/status', requirePermission('users.toggle_active'), async (req: AuthedRequest, res) => {
  try {
    const db = await ensureDb();
    const actor = req.authUser!;
    const ip = getClientIp(req);
    const targetId = String(req.params.id);

    const target = db.users.find((u) => u.id === targetId);
    if (!target) {
      res.status(404).json({ error: 'Akun tidak ditemukan.' });
      return;
    }
    const isActive = Boolean(req.body?.isActive);
    if (!isActive && target.id === actor.id) {
      res.status(400).json({ error: 'Anda tidak dapat menonaktifkan akun sendiri.' });
      return;
    }

    const now = new Date().toISOString();
    target.is_active = isActive;
    target.updated_at = now;
    await persistChange([
      { sql: 'UPDATE users SET is_active = $1, updated_at = $2 WHERE id = $3', params: [isActive, now, target.id] },
    ]);

    if (!isActive) {
      await revokeAllUserSessions(db, target.id);
    }

    await writeAuditLog(db, {
      actor_user_id: actor.id,
      actor_username: actor.username,
      action: isActive ? 'USER_ACTIVATED' : 'USER_DEACTIVATED',
      target_type: 'user',
      target_id: target.id,
      metadata_json: { username: target.username },
      ip_address: ip,
    });

    const updated = await hydrateUser(db, target.id);
    res.json({ user: updated });
  } catch (err) {
    console.error('Toggle status error:', err);
    res.status(500).json({ error: 'Gagal mengubah status akun.' });
  }
});

// Reset password & revoke all active sessions
router.post('/users/:id/reset-password', requirePermission('users.reset_password'), async (req: AuthedRequest, res) => {
  try {
    const db = await ensureDb();
    const actor = req.authUser!;
    const ip = getClientIp(req);
    const targetId = String(req.params.id);

    const target = db.users.find((u) => u.id === targetId);
    if (!target) {
      res.status(404).json({ error: 'Akun tidak ditemukan.' });
      return;
    }

    const parsed = resetPasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Password baru tidak valid.' });
      return;
    }

    const { newPassword, confirmPassword } = parsed.data;
    if (newPassword !== confirmPassword) {
      res.status(400).json({ error: 'Konfirmasi password tidak cocok.' });
      return;
    }
    const strength = validatePasswordStrength(newPassword);
    if (!strength.valid) {
      res.status(400).json({ error: strength.error });
      return;
    }

    const now = new Date().toISOString();
    target.password_hash = await hashPassword(newPassword);
    target.must_change_password = true;
    target.updated_at = now;

    const resetLog = {
      id: generateUuid(),
      user_id: target.id,
      reset_by: actor.id,
      created_at: now,
    };
    db.password_reset_logs.unshift(resetLog);

    await persistChange([
      {
        sql: 'UPDATE users SET password_hash = $1, must_change_password = TRUE, updated_at = $2 WHERE id = $3',
        params: [target.password_hash, now, target.id],
      },
      {
        sql: 'INSERT INTO password_reset_logs (id, user_id, reset_by, created_at) VALUES ($1,$2,$3,$4)',
        params: [resetLog.id, resetLog.user_id, resetLog.reset_by, resetLog.created_at],
      },
    ]);

    const revokedCount = await revokeAllUserSessions(db, target.id);

    await writeAuditLog(db, {
      actor_user_id: actor.id,
      actor_username: actor.username,
      action: 'PASSWORD_RESET',
      target_type: 'user',
      target_id: target.id,
      metadata_json: { username: target.username, sessionsRevoked: revokedCount },
      ip_address: ip,
    });

    res.json({
      success: true,
      sessionsRevoked: revokedCount,
      message: `Password berhasil direset. ${revokedCount} sesi aktif telah dicabut dan pengguna wajib mengganti password saat login berikutnya.`,
    });
  } catch (err) {
    console.error('Reset password error:', err);
    res.status(500).json({ error: 'Gagal mereset password.' });
  }
});

// Revoke all sessions of a user
router.post('/users/:id/revoke-sessions', requirePermission('sessions.revoke'), async (req: AuthedRequest, res) => {
  try {
    const db = await ensureDb();
    const actor = req.authUser!;
    const ip = getClientIp(req);
    const targetId = String(req.params.id);

    const target = db.users.find((u) => u.id === targetId);
    if (!target) {
      res.status(404).json({ error: 'Akun tidak ditemukan.' });
      return;
    }

    const revokedCount = await revokeAllUserSessions(db, target.id);
    await writeAuditLog(db, {
      actor_user_id: actor.id,
      actor_username: actor.username,
      action: 'SESSIONS_REVOKED',
      target_type: 'user',
      target_id: target.id,
      metadata_json: { username: target.username, sessionsRevoked: revokedCount },
      ip_address: ip,
    });

    res.json({ success: true, sessionsRevoked: revokedCount });
  } catch (err) {
    console.error('Revoke sessions error:', err);
    res.status(500).json({ error: 'Gagal mengakhiri sesi pengguna.' });
  }
});

// Delete account with relational integrity checks
router.delete('/users/:id', requirePermission('users.delete'), async (req: AuthedRequest, res) => {
  try {
    const db = await ensureDb();
    const actor = req.authUser!;
    const ip = getClientIp(req);
    const targetId = String(req.params.id);

    if (targetId === actor.id) {
      res.status(400).json({ error: 'Anda tidak dapat menghapus akun sendiri.' });
      return;
    }

    const target = db.users.find((u) => u.id === targetId);
    if (!target) {
      res.status(404).json({ error: 'Akun tidak ditemukan.' });
      return;
    }

    const superRole = db.roles.find((r) => r.role_name === 'SUPER_ADMIN');
    const isTargetSuper = superRole
      ? db.user_roles.some((ur) => ur.user_id === target.id && ur.role_id === superRole.id)
      : false;
    if (isTargetSuper) {
      const superCount = db.user_roles.filter((ur) => ur.role_id === superRole!.id).length;
      if (superCount <= 1) {
        res.status(400).json({ error: 'Tidak dapat menghapus akun Super Admin terakhir.' });
        return;
      }
    }

    // Check historical operational records
    const hasHistory =
      db.leave_permits.some((p) => p.student_user_id === target.id) ||
      db.attendance_records.some((a) => a.student_user_id === target.id || a.recorded_by === target.id) ||
      db.facility_reports.some((f) => f.reported_by === target.id) ||
      db.password_reset_logs.some((l) => l.reset_by === target.id);

    if (hasHistory && req.query.force !== 'true') {
      res.status(409).json({
        error: 'Akun memiliki riwayat relasi data (izin, absensi, laporan, atau audit reset). Disarankan menonaktifkan akun untuk menjaga integritas data.',
        code: 'HAS_RELATIONS',
      });
      return;
    }

    const deletedUsername = target.username;
    db.user_sessions = db.user_sessions.filter((s) => s.user_id !== target.id);
    db.user_roles = db.user_roles.filter((ur) => ur.user_id !== target.id);
    db.user_assignments = db.user_assignments.filter((a) => a.user_id !== target.id);
    db.student_parents = db.student_parents.filter((sp) => sp.student_user_id !== target.id && sp.parent_user_id !== target.id);
    db.password_reset_logs = db.password_reset_logs.filter((l) => l.user_id !== target.id);
    db.users = db.users.filter((u) => u.id !== target.id);

    await persistChange([
      { sql: 'DELETE FROM users WHERE id = $1', params: [target.id] },
    ]);

    await writeAuditLog(db, {
      actor_user_id: actor.id,
      actor_username: actor.username,
      action: 'USER_DELETED',
      target_type: 'user',
      target_id: target.id,
      metadata_json: { username: deletedUsername },
      ip_address: ip,
    });

    res.json({ success: true });
  } catch (err) {
    console.error('Delete user error:', err);
    res.status(500).json({ error: 'Gagal menghapus akun pengguna.' });
  }
});

// Download real Excel template for bulk student import
router.get('/users/import-template', requirePermission('users.import'), async (_req, res) => {
  try {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Data Santri');
    sheet.columns = [
      { header: 'nama_lengkap', key: 'nama_lengkap', width: 32 },
      { header: 'unit_pendidikan', key: 'unit_pendidikan', width: 20 },
      { header: 'kode_asrama', key: 'kode_asrama', width: 16 },
      { header: 'kode_gedung', key: 'kode_gedung', width: 16 },
      { header: 'nomor_kamar', key: 'nomor_kamar', width: 14 },
      { header: 'kelas_halaqah', key: 'kelas_halaqah', width: 16 },
      { header: 'username_opsional', key: 'username_opsional', width: 22 },
    ];
    sheet.getRow(1).font = { bold: true };
    sheet.addRow({
      nama_lengkap: 'Muhammad Rayyan Pratama',
      unit_pendidikan: 'SMP LQBS',
      kode_asrama: 'ASR-PA',
      kode_gedung: 'GDG-PA-A',
      nomor_kamar: 'A-101',
      kelas_halaqah: 'VII-A',
      username_opsional: '',
    });
    sheet.addRow({
      nama_lengkap: 'Aisyah Nur Hidayah',
      unit_pendidikan: 'SMA LQBS',
      kode_asrama: 'ASR-PI',
      kode_gedung: 'GDG-PI-A',
      nomor_kamar: 'C-101',
      kelas_halaqah: 'X-IPA',
      username_opsional: '',
    });

    const buffer = await workbook.xlsx.writeBuffer();
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="template-impor-santri-lqbs.xlsx"');
    res.send(Buffer.from(buffer));
  } catch (err) {
    console.error('Excel template error:', err);
    res.status(500).json({ error: 'Gagal membuat template Excel.' });
  }
});

// Bulk import student accounts via Excel (.xlsx) base64 payload
router.post('/users/import-excel', requirePermission('users.import'), async (req: AuthedRequest, res) => {
  try {
    const db = await ensureDb();
    const actor = req.authUser!;
    const ip = getClientIp(req);

    const fileBase64 = typeof req.body?.fileBase64 === 'string' ? req.body.fileBase64 : '';
    if (!fileBase64) {
      res.status(400).json({ error: 'File Excel (.xlsx) wajib dipilih.' });
      return;
    }

    const base64Body = fileBase64.includes(',') ? fileBase64.split(',')[1] : fileBase64;
    const buffer = Buffer.from(base64Body, 'base64');
    if (buffer.byteLength > 5 * 1024 * 1024) {
      res.status(400).json({ error: 'Ukuran file maksimal 5 MB.' });
      return;
    }

    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buffer as unknown as ArrayBuffer);
    const sheet = workbook.worksheets[0];
    if (!sheet) {
      res.status(400).json({ error: 'File Excel tidak memiliki lembar kerja.' });
      return;
    }

    const studentRole = db.roles.find((r) => r.role_name === 'SANTRI');
    if (!studentRole) {
      res.status(500).json({ error: 'Role SANTRI belum tersedia.' });
      return;
    }

    const headerRow = sheet.getRow(1);
    const colMap = new Map<string, number>();
    headerRow.eachCell((cell, colNumber) => {
      const key = String(cell.value ?? '').trim().toLowerCase().replace(/\s+/g, '_');
      if (key) colMap.set(key, colNumber);
    });

    const nameCol = colMap.get('nama_lengkap') || colMap.get('nama') || 1;
    const unitCol = colMap.get('unit_pendidikan') || colMap.get('unit');
    const dormCol = colMap.get('kode_asrama') || colMap.get('asrama');
    const bldgCol = colMap.get('kode_gedung') || colMap.get('gedung');
    const roomCol = colMap.get('nomor_kamar') || colMap.get('kamar');
    const classCol = colMap.get('kelas_halaqah') || colMap.get('kelas');
    const userCol = colMap.get('username_opsional') || colMap.get('username');

    const existingUsernames = new Set(db.users.map((u) => u.username));
    const createdCredentials: Array<{
      fullName: string;
      username: string;
      initialPassword: string;
      educationUnit: string | null;
      roomLabel: string;
      classId: string | null;
    }> = [];
    const errors: Array<{ row: number; reason: string }> = [];
    const sqlOps: Array<{ sql: string; params: unknown[] }> = [];
    const now = new Date().toISOString();

    const maxRows = Math.min(sheet.rowCount, 501);
    for (let r = 2; r <= maxRows; r++) {
      const row = sheet.getRow(r);
      const rawName = String(row.getCell(nameCol).value ?? '').trim();
      if (!rawName) continue;
      if (rawName.length < 3) {
        errors.push({ row: r, reason: 'Nama lengkap minimal 3 karakter.' });
        continue;
      }

      const educationUnit = unitCol ? String(row.getCell(unitCol).value ?? '').trim() || null : null;
      const dormCode = dormCol ? String(row.getCell(dormCol).value ?? '').trim() : '';
      const bldgCode = bldgCol ? String(row.getCell(bldgCol).value ?? '').trim() : '';
      const roomNum = roomCol ? String(row.getCell(roomCol).value ?? '').trim() : '';
      const classId = classCol ? String(row.getCell(classCol).value ?? '').trim() || null : null;
      const rawUsername = userCol ? normalizeUsername(String(row.getCell(userCol).value ?? '')) : '';

      let username = '';
      if (rawUsername.length >= 3 && !existingUsernames.has(rawUsername)) {
        username = rawUsername;
        existingUsernames.add(username);
      } else {
        username = generateUsernameCandidate(rawName, existingUsernames, 'santri');
      }

      const dorm = db.dormitories.find((d) => d.code.toLowerCase() === dormCode.toLowerCase() || d.name.toLowerCase() === dormCode.toLowerCase());
      const building = db.buildings.find((b) => b.code.toLowerCase() === bldgCode.toLowerCase() || b.name.toLowerCase() === bldgCode.toLowerCase());
      const room = db.rooms.find(
        (rm) =>
          rm.room_number.toLowerCase() === roomNum.toLowerCase() &&
          (!building || rm.building_id === building.id)
      );

      const initialPassword = generateInitialPassword();
      const passwordHash = await hashPassword(initialPassword);
      const userId = generateUuid();

      const userRow = {
        id: userId,
        full_name: rawName,
        username,
        password_hash: passwordHash,
        education_unit: educationUnit,
        is_active: true,
        must_change_password: true,
        last_login_at: null,
        created_at: now,
        updated_at: now,
      };
      const urRow = { id: generateUuid(), user_id: userId, role_id: studentRole.id, created_at: now };

      db.users.push(userRow);
      db.user_roles.push(urRow);

      sqlOps.push(
        {
          sql: `INSERT INTO users (id, full_name, username, password_hash, education_unit, is_active, must_change_password, last_login_at, created_at, updated_at)
                VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
          params: [userRow.id, userRow.full_name, userRow.username, userRow.password_hash, userRow.education_unit, true, true, null, now, now],
        },
        {
          sql: 'INSERT INTO user_roles (id, user_id, role_id, created_at) VALUES ($1,$2,$3,$4)',
          params: [urRow.id, urRow.user_id, urRow.role_id, now],
        }
      );

      if (dorm || building || room || classId) {
        const assignRow = {
          id: generateUuid(),
          user_id: userId,
          dormitory_id: dorm?.id ?? building?.dormitory_id ?? null,
          building_id: building?.id ?? room?.building_id ?? null,
          room_id: room?.id ?? null,
          class_id: classId,
          assignment_type: 'SANTRI',
          created_at: now,
        };
        db.user_assignments.push(assignRow);
        sqlOps.push({
          sql: `INSERT INTO user_assignments (id, user_id, dormitory_id, building_id, room_id, class_id, assignment_type, created_at)
                VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
          params: [assignRow.id, assignRow.user_id, assignRow.dormitory_id, assignRow.building_id, assignRow.room_id, assignRow.class_id, assignRow.assignment_type, now],
        });
      }

      createdCredentials.push({
        fullName: rawName,
        username,
        initialPassword,
        educationUnit,
        roomLabel: room ? room.room_number : roomNum || '—',
        classId,
      });
    }

    if (sqlOps.length > 0) {
      await persistChange(sqlOps);
    }

    // Never log generated passwords in audit log
    await writeAuditLog(db, {
      actor_user_id: actor.id,
      actor_username: actor.username,
      action: 'BULK_IMPORT_STUDENTS',
      target_type: 'import',
      target_id: `batch-${createdCredentials.length}`,
      metadata_json: { importedCount: createdCredentials.length, errorCount: errors.length },
      ip_address: ip,
    });

    res.status(201).json({
      importedCount: createdCredentials.length,
      errorCount: errors.length,
      errors,
      // Returned once for immediate secure internal distribution (not persisted plaintext on server)
      credentials: createdCredentials,
    });
  } catch (err) {
    console.error('Excel import error:', err);
    res.status(500).json({ error: 'Gagal memproses file Excel. Pastikan format sesuai template.' });
  }
});

// Roles & permissions matrix
router.get('/roles', requirePermission('roles.manage'), async (_req, res) => {
  try {
    const db = await ensureDb();
    const roles = db.roles.map((r) => {
      const def = ROLE_DEFINITIONS.find((d) => d.role_name === r.role_name);
      const assignedPermIds = db.role_permissions
        .filter((rp) => rp.role_id === r.id)
        .map((rp) => rp.permission_id);
      const permissionNames = db.permissions
        .filter((p) => assignedPermIds.includes(p.id))
        .map((p) => p.permission_name);
      const userCount = db.user_roles.filter((ur) => ur.role_id === r.id).length;
      return {
        ...r,
        label: def?.label ?? r.role_name,
        userCount,
        permissions: permissionNames,
      };
    });

    const permissions = db.permissions.map((p) => {
      const meta = PERMISSION_DEFINITIONS.find((d) => d.permission_name === p.permission_name);
      return {
        ...p,
        group: meta?.group ?? 'Lainnya',
      };
    });

    res.json({ roles, permissions });
  } catch (err) {
    console.error('Get roles error:', err);
    res.status(500).json({ error: 'Gagal memuat konfigurasi role dan permission.' });
  }
});

router.put('/roles/:roleId/permissions', requirePermission('roles.manage'), async (req: AuthedRequest, res) => {
  try {
    const db = await ensureDb();
    const actor = req.authUser!;
    const ip = getClientIp(req);
    const roleId = String(req.params.roleId);

    const role = db.roles.find((r) => r.id === roleId);
    if (!role) {
      res.status(404).json({ error: 'Role tidak ditemukan.' });
      return;
    }

    const permissionNames = Array.isArray(req.body?.permissions)
      ? req.body.permissions.filter((p: unknown): p is string => typeof p === 'string')
      : [];

    if (role.role_name === 'SUPER_ADMIN' && !permissionNames.includes('roles.manage')) {
      res.status(400).json({ error: 'SUPER_ADMIN wajib mempertahankan permission roles.manage.' });
      return;
    }

    const validPerms = db.permissions.filter((p) => permissionNames.includes(p.permission_name));
    db.role_permissions = db.role_permissions.filter((rp) => rp.role_id !== role.id);

    const sqlOps: Array<{ sql: string; params: unknown[] }> = [
      { sql: 'DELETE FROM role_permissions WHERE role_id = $1', params: [role.id] },
    ];

    for (const p of validPerms) {
      const row = { id: generateUuid(), role_id: role.id, permission_id: p.id };
      db.role_permissions.push(row);
      sqlOps.push({
        sql: 'INSERT INTO role_permissions (id, role_id, permission_id) VALUES ($1,$2,$3)',
        params: [row.id, row.role_id, row.permission_id],
      });
    }

    await persistChange(sqlOps);

    await writeAuditLog(db, {
      actor_user_id: actor.id,
      actor_username: actor.username,
      action: 'PERMISSIONS_UPDATED',
      target_type: 'role',
      target_id: role.id,
      metadata_json: { roleName: role.role_name, permissionCount: validPerms.length },
      ip_address: ip,
    });

    res.json({ success: true, permissions: validPerms.map((p) => p.permission_name) });
  } catch (err) {
    console.error('Update role permissions error:', err);
    res.status(500).json({ error: 'Gagal menyimpan permission role.' });
  }
});

// Parent-student linking
router.post('/parent-links', requirePermission('parents.link'), async (req: AuthedRequest, res) => {
  try {
    const db = await ensureDb();
    const actor = req.authUser!;
    const ip = getClientIp(req);

    const parsed = parentLinkSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Data relasi orang tua dan santri tidak valid.' });
      return;
    }

    const { studentUserId, parentUserId, relationship } = parsed.data;
    const student = db.users.find((u) => u.id === studentUserId);
    const parent = db.users.find((u) => u.id === parentUserId);
    if (!student || !parent) {
      res.status(404).json({ error: 'Akun santri atau orang tua tidak ditemukan.' });
      return;
    }

    if (db.student_parents.some((sp) => sp.student_user_id === studentUserId && sp.parent_user_id === parentUserId)) {
      res.status(409).json({ error: 'Relasi orang tua dan santri sudah terdaftar.' });
      return;
    }

    const row = {
      id: generateUuid(),
      student_user_id: studentUserId,
      parent_user_id: parentUserId,
      relationship,
      created_at: new Date().toISOString(),
    };
    db.student_parents.push(row);
    await persistChange([
      {
        sql: 'INSERT INTO student_parents (id, student_user_id, parent_user_id, relationship, created_at) VALUES ($1,$2,$3,$4,$5)',
        params: [row.id, row.student_user_id, row.parent_user_id, row.relationship, row.created_at],
      },
    ]);

    await writeAuditLog(db, {
      actor_user_id: actor.id,
      actor_username: actor.username,
      action: 'PARENT_STUDENT_LINKED',
      target_type: 'student_parent',
      target_id: row.id,
      metadata_json: { student: student.username, parent: parent.username, relationship },
      ip_address: ip,
    });

    res.status(201).json({ link: row });
  } catch (err) {
    console.error('Link parent error:', err);
    res.status(500).json({ error: 'Gagal menghubungkan orang tua dengan santri.' });
  }
});

router.delete('/parent-links/:id', requirePermission('parents.link'), async (req: AuthedRequest, res) => {
  try {
    const db = await ensureDb();
    const actor = req.authUser!;
    const ip = getClientIp(req);
    const linkId = String(req.params.id);

    const existing = db.student_parents.find((sp) => sp.id === linkId);
    if (!existing) {
      res.status(404).json({ error: 'Relasi tidak ditemukan.' });
      return;
    }

    db.student_parents = db.student_parents.filter((sp) => sp.id !== linkId);
    await persistChange([{ sql: 'DELETE FROM student_parents WHERE id = $1', params: [linkId] }]);

    await writeAuditLog(db, {
      actor_user_id: actor.id,
      actor_username: actor.username,
      action: 'PARENT_STUDENT_UNLINKED',
      target_type: 'student_parent',
      target_id: linkId,
      ip_address: ip,
    });

    res.json({ success: true });
  } catch (err) {
    console.error('Unlink parent error:', err);
    res.status(500).json({ error: 'Gagal menghapus relasi.' });
  }
});

// Audit logs
router.get('/audit-logs', requirePermission('audit.read'), async (req, res) => {
  try {
    const db = await ensureDb();
    const action = String(req.query.action || '').trim();
    const search = String(req.query.search || '').trim().toLowerCase();
    const limit = Math.min(200, Math.max(10, Number(req.query.limit) || 100));

    const logs = db.audit_logs.filter((log) => {
      if (action && action !== 'ALL' && log.action !== action) return false;
      if (search) {
        const hay = `${log.actor_username || ''} ${log.action} ${log.target_type || ''} ${log.target_id || ''} ${JSON.stringify(log.metadata_json || {})}`.toLowerCase();
        if (!hay.includes(search)) return false;
      }
      return true;
    });

    res.json({ logs: logs.slice(0, limit) });
  } catch (err) {
    console.error('Audit logs error:', err);
    res.status(500).json({ error: 'Gagal memuat audit log.' });
  }
});

router.get('/password-reset-logs', requirePermission('audit.read'), async (_req, res) => {
  try {
    const db = await ensureDb();
    const logs = db.password_reset_logs.slice(0, 100).map((log) => {
      const target = db.users.find((u) => u.id === log.user_id);
      const actor = db.users.find((u) => u.id === log.reset_by);
      return {
        ...log,
        targetName: target?.full_name ?? '—',
        targetUsername: target?.username ?? '—',
        resetByName: actor?.full_name ?? '—',
        resetByUsername: actor?.username ?? '—',
      };
    });
    res.json({ logs });
  } catch (err) {
    console.error('Reset logs error:', err);
    res.status(500).json({ error: 'Gagal memuat riwayat reset password.' });
  }
});

// System settings
router.get('/settings', requirePermission('settings.manage'), async (_req, res) => {
  try {
    const db = await ensureDb();
    const map: Record<string, string> = {};
    for (const s of db.system_settings) {
      map[s.key] = s.value;
    }
    res.json({ settings: map });
  } catch (err) {
    console.error('Get settings error:', err);
    res.status(500).json({ error: 'Gagal memuat pengaturan sistem.' });
  }
});

router.put('/settings', requirePermission('settings.manage'), async (req: AuthedRequest, res) => {
  try {
    const db = await ensureDb();
    const actor = req.authUser!;
    const ip = getClientIp(req);

    const allowedKeys = new Set([
      'institution_name',
      'app_title',
      'session_ttl_hours',
      'max_login_attempts',
      'lockout_minutes',
      'force_password_change_on_first_login',
      'gate_curfew_time',
    ]);

    const updates = req.body?.settings;
    if (!updates || typeof updates !== 'object') {
      res.status(400).json({ error: 'Format pengaturan tidak valid.' });
      return;
    }

    const now = new Date().toISOString();
    const sqlOps: Array<{ sql: string; params: unknown[] }> = [];
    const updatedKeys: string[] = [];

    for (const [key, rawVal] of Object.entries(updates)) {
      if (!allowedKeys.has(key)) continue;
      const value = String(rawVal ?? '').trim().slice(0, 160);
      const existing = db.system_settings.find((s) => s.key === key);
      if (existing) {
        existing.value = value;
        existing.updated_by = actor.id;
        existing.updated_at = now;
      } else {
        db.system_settings.push({ key, value, updated_by: actor.id, updated_at: now });
      }
      sqlOps.push({
        sql: `INSERT INTO system_settings (key, value, updated_by, updated_at) VALUES ($1,$2,$3,$4)
              ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = EXCLUDED.updated_at`,
        params: [key, value, actor.id, now],
      });
      updatedKeys.push(key);
    }

    await persistChange(sqlOps);
    await writeAuditLog(db, {
      actor_user_id: actor.id,
      actor_username: actor.username,
      action: 'SETTINGS_UPDATED',
      target_type: 'system_settings',
      target_id: updatedKeys.join(','),
      metadata_json: { updatedKeys },
      ip_address: ip,
    });

    res.json({ success: true, updatedKeys });
  } catch (err) {
    console.error('Update settings error:', err);
    res.status(500).json({ error: 'Gagal menyimpan pengaturan sistem.' });
  }
});

export default router;
