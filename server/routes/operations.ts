import crypto from 'node:crypto';
import QRCode from 'qrcode';
import { Router } from 'express';
import { z } from 'zod';
import { CLASS_GROUPS, EDUCATION_UNITS, ROLE_DEFINITIONS } from '../constants.ts';
import {
  canAccessStudent,
  ensureDb,
  getAccessibleStudentIds,
  getRoomLabel,
  getStorageMode,
  persistChange,
  writeAuditLog,
} from '../db.ts';
import { enforcePasswordChanged, requireAuth, requirePermission, type AuthedRequest } from '../middleware.ts';
import { generateSecureToken, generateUuid, getClientIp, hashToken } from '../security.ts';

const router = Router();
router.use(requireAuth, enforcePasswordChanged);

// Structural reference metadata for forms and room displays
router.get('/meta/structure', async (_req, res) => {
  try {
    const db = await ensureDb();
    res.json({
      dormitories: db.dormitories,
      buildings: db.buildings,
      rooms: db.rooms.map((r) => ({ ...r, label: getRoomLabel(db, r.id) })),
      educationUnits: EDUCATION_UNITS,
      classGroups: CLASS_GROUPS,
      roles: ROLE_DEFINITIONS,
    });
  } catch (err) {
    console.error('Structure meta error:', err);
    res.status(500).json({ error: 'Gagal memuat data struktur asrama.' });
  }
});

// Role-aware dashboard summary metrics
router.get('/dashboard/summary', async (req: AuthedRequest, res) => {
  try {
    const db = await ensureDb();
    const user = req.authUser!;
    const now = Date.now();
    const accessibleStudents = getAccessibleStudentIds(db, user);

    const isAdminOrLeader = user.roles.includes('SUPER_ADMIN') || user.roles.includes('PIMPINAN');
    const isGate = user.roles.includes('PETUGAS_GERBANG');
    const isSarpras = user.roles.includes('PETUGAS_SARPRAS');

    const totalUsers = isAdminOrLeader ? db.users.length : 0;
    const activeUsers = isAdminOrLeader ? db.users.filter((u) => u.is_active).length : 0;
    const activeSessions = isAdminOrLeader
      ? db.user_sessions.filter((s) => !s.revoked_at && new Date(s.expires_at).getTime() > now).length
      : 0;

    const visiblePermits = db.leave_permits.filter((p) => {
      if (isAdminOrLeader || isGate) return true;
      return accessibleStudents.has(p.student_user_id);
    });

    const pendingPermits = visiblePermits.filter((p) => p.status === 'PENDING').length;
    const activeOutside = visiblePermits.filter((p) => p.status === 'CHECKED_OUT').length;
    const approvedReady = visiblePermits.filter((p) => p.status === 'APPROVED').length;

    const openReports =
      isAdminOrLeader || isSarpras
        ? db.facility_reports.filter((r) => r.status !== 'RESOLVED').length
        : db.facility_reports.filter((r) => r.reported_by === user.id && r.status !== 'RESOLVED').length;

    const totalInventory = isAdminOrLeader || isSarpras ? db.inventory_items.length : 0;

    const recentAudit =
      isAdminOrLeader || user.permissions.includes('audit.read')
        ? db.audit_logs.slice(0, 6)
        : [];

    const roleBreakdown = isAdminOrLeader
      ? ROLE_DEFINITIONS.map((def) => {
          const role = db.roles.find((r) => r.role_name === def.role_name);
          const count = role ? db.user_roles.filter((ur) => ur.role_id === role.id).length : 0;
          return { roleName: def.role_name, label: def.label, count };
        })
      : [];

    const today = new Date().toISOString().slice(0, 10);
    const todayAttendance = db.attendance_records.filter(
      (a) => a.date === today && accessibleStudents.has(a.student_user_id)
    ).length;

    res.json({
      storageMode: getStorageMode(),
      stats: {
        totalUsers,
        activeUsers,
        activeSessions,
        dormitoryCount: db.dormitories.length,
        roomCount: db.rooms.length,
        accessibleStudentCount: accessibleStudents.size,
        pendingPermits,
        approvedReady,
        activeOutside,
        openReports,
        totalInventory,
        todayAttendance,
      },
      roleBreakdown,
      recentAudit,
      nextSchedules: db.schedules.slice(0, 4),
    });
  } catch (err) {
    console.error('Dashboard summary error:', err);
    res.status(500).json({ error: 'Gagal memuat ringkasan dashboard.' });
  }
});

// Scoped student list (enforces server-side ownership & assignment isolation)
router.get('/students', async (req: AuthedRequest, res) => {
  try {
    const db = await ensureDb();
    const user = req.authUser!;
    const accessibleIds = getAccessibleStudentIds(db, user);

    const students = Array.from(accessibleIds)
      .map((sid) => db.users.find((u) => u.id === sid))
      .filter((u): u is NonNullable<typeof u> => Boolean(u))
      .map((u) => {
        const assignment = db.user_assignments.find((a) => a.user_id === u.id) ?? null;
        const dorm = assignment?.dormitory_id ? db.dormitories.find((d) => d.id === assignment.dormitory_id) : null;
        const building = assignment?.building_id ? db.buildings.find((b) => b.id === assignment.building_id) : null;
        const roomLabel = getRoomLabel(db, assignment?.room_id ?? null);
        const permits = db.leave_permits.filter((p) => p.student_user_id === u.id);
        const attendance = db.attendance_records.filter((a) => a.student_user_id === u.id).slice(0, 10);
        const notes = db.counseling_notes
          .filter((n) => n.student_user_id === u.id)
          .slice(0, 10)
          .map((n) => ({
            ...n,
            authorName: db.users.find((au) => au.id === n.author_user_id)?.full_name ?? 'Pembina',
          }));
        return {
          id: u.id,
          full_name: u.full_name,
          username: u.username,
          education_unit: u.education_unit,
          is_active: u.is_active,
          dormitoryName: dorm?.name ?? '—',
          buildingName: building?.name ?? '—',
          roomId: assignment?.room_id ?? null,
          roomLabel,
          classId: assignment?.class_id ?? '—',
          permitCount: permits.length,
          activePermitStatus: permits.sort((a, b) => b.created_at.localeCompare(a.created_at))[0]?.status ?? null,
          attendance,
          counselingNotes: user.roles.includes('SANTRI') || user.roles.includes('ORANG_TUA') ? [] : notes,
        };
      });

    res.json({ students });
  } catch (err) {
    console.error('Students error:', err);
    res.status(500).json({ error: 'Gagal memuat data santri.' });
  }
});

// Leave permits (request, list, approve/reject, QR generation, gate verification)
const permitCreateSchema = z.object({
  permitType: z.enum(['KELUAR_SEMENTARA', 'IZIN_PULANG', 'KESEHATAN', 'KEGIATAN_LUAR']),
  destination: z.string().trim().min(3, 'Tujuan wajib diisi.').max(160),
  reason: z.string().trim().min(5, 'Alasan izin minimal 5 karakter.').max(500),
  departureAt: z.string().min(10),
  expectedReturnAt: z.string().min(10),
});

router.get('/permits', requirePermission('permits.read'), async (req: AuthedRequest, res) => {
  try {
    const db = await ensureDb();
    const user = req.authUser!;
    const isAllScope =
      user.roles.includes('SUPER_ADMIN') ||
      user.roles.includes('PIMPINAN') ||
      user.roles.includes('PETUGAS_GERBANG');
    const accessibleIds = getAccessibleStudentIds(db, user);

    const permits = db.leave_permits
      .filter((p) => (isAllScope ? true : accessibleIds.has(p.student_user_id)))
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .map((p) => {
        const student = db.users.find((u) => u.id === p.student_user_id);
        const approver = p.approved_by ? db.users.find((u) => u.id === p.approved_by) : null;
        return {
          id: p.id,
          student_user_id: p.student_user_id,
          studentName: student?.full_name ?? '—',
          studentUsername: student?.username ?? '—',
          roomLabel: getRoomLabel(db, p.room_id),
          permit_type: p.permit_type,
          destination: p.destination,
          reason: p.reason,
          departure_at: p.departure_at,
          expected_return_at: p.expected_return_at,
          status: p.status,
          qr_code_ref: p.qr_code_ref,
          approvedByName: approver?.full_name ?? null,
          approved_at: p.approved_at,
          checked_out_at: p.checked_out_at,
          returned_at: p.returned_at,
          notes: p.notes,
          created_at: p.created_at,
        };
      });

    res.json({ permits });
  } catch (err) {
    console.error('Get permits error:', err);
    res.status(500).json({ error: 'Gagal memuat data perizinan.' });
  }
});

router.post('/permits', requirePermission('permits.request'), async (req: AuthedRequest, res) => {
  try {
    const db = await ensureDb();
    const user = req.authUser!;
    const ip = getClientIp(req);

    const parsed = permitCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Data izin tidak valid.' });
      return;
    }

    const departure = new Date(parsed.data.departureAt);
    const expectedReturn = new Date(parsed.data.expectedReturnAt);
    if (Number.isNaN(departure.getTime()) || Number.isNaN(expectedReturn.getTime()) || expectedReturn <= departure) {
      res.status(400).json({ error: 'Waktu kembali harus lebih akhir dari waktu berangkat.' });
      return;
    }

    const assignment = db.user_assignments.find((a) => a.user_id === user.id);
    const qrRef = `LQBS-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    const rawQrToken = generateSecureToken(24);
    const qrTokenHash = hashToken(rawQrToken);
    const now = new Date().toISOString();

    const permit = {
      id: generateUuid(),
      student_user_id: user.id,
      room_id: assignment?.room_id ?? null,
      permit_type: parsed.data.permitType,
      destination: parsed.data.destination,
      reason: parsed.data.reason,
      departure_at: departure.toISOString(),
      expected_return_at: expectedReturn.toISOString(),
      status: 'PENDING',
      qr_code_ref: qrRef,
      qr_token_hash: qrTokenHash,
      approved_by: null,
      approved_at: null,
      checked_out_at: null,
      checked_out_by: null,
      returned_at: null,
      returned_by: null,
      notes: null,
      created_at: now,
    };

    db.leave_permits.unshift(permit);
    await persistChange([
      {
        sql: `INSERT INTO leave_permits (id, student_user_id, room_id, permit_type, destination, reason, departure_at, expected_return_at, status, qr_code_ref, qr_token_hash, created_at)
              VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
        params: [
          permit.id,
          permit.student_user_id,
          permit.room_id,
          permit.permit_type,
          permit.destination,
          permit.reason,
          permit.departure_at,
          permit.expected_return_at,
          permit.status,
          permit.qr_code_ref,
          permit.qr_token_hash,
          permit.created_at,
        ],
      },
    ]);

    await writeAuditLog(db, {
      actor_user_id: user.id,
      actor_username: user.username,
      action: 'PERMIT_REQUESTED',
      target_type: 'leave_permit',
      target_id: permit.id,
      metadata_json: { permitType: permit.permit_type, qrRef },
      ip_address: ip,
    });

    res.status(201).json({ permit: { ...permit, qr_token_hash: undefined } });
  } catch (err) {
    console.error('Create permit error:', err);
    res.status(500).json({ error: 'Gagal mengajukan izin.' });
  }
});

router.patch('/permits/:id/decision', requirePermission('permits.approve'), async (req: AuthedRequest, res) => {
  try {
    const db = await ensureDb();
    const actor = req.authUser!;
    const ip = getClientIp(req);
    const permitId = String(req.params.id);

    const permit = db.leave_permits.find((p) => p.id === permitId);
    if (!permit) {
      res.status(404).json({ error: 'Data izin tidak ditemukan.' });
      return;
    }

    if (!canAccessStudent(db, actor, permit.student_user_id)) {
      res.status(403).json({ error: 'Anda tidak memiliki kewenangan atas asrama santri ini.' });
      return;
    }

    const decision = String(req.body?.decision || '');
    const notes = String(req.body?.notes || '').trim().slice(0, 300) || null;
    if (decision !== 'APPROVED' && decision !== 'REJECTED') {
      res.status(400).json({ error: 'Keputusan harus APPROVED atau REJECTED.' });
      return;
    }

    const now = new Date().toISOString();
    permit.status = decision;
    permit.approved_by = actor.id;
    permit.approved_at = now;
    permit.notes = notes;

    await persistChange([
      {
        sql: 'UPDATE leave_permits SET status = $1, approved_by = $2, approved_at = $3, notes = $4 WHERE id = $5',
        params: [decision, actor.id, now, notes, permit.id],
      },
    ]);

    await writeAuditLog(db, {
      actor_user_id: actor.id,
      actor_username: actor.username,
      action: decision === 'APPROVED' ? 'PERMIT_APPROVED' : 'PERMIT_REJECTED',
      target_type: 'leave_permit',
      target_id: permit.id,
      metadata_json: { qrRef: permit.qr_code_ref, decision },
      ip_address: ip,
    });

    res.json({ success: true, permit: { ...permit, qr_token_hash: undefined } });
  } catch (err) {
    console.error('Permit decision error:', err);
    res.status(500).json({ error: 'Gagal memproses keputusan izin.' });
  }
});

router.get('/permits/:id/qr', requirePermission('permits.read'), async (req: AuthedRequest, res) => {
  try {
    const db = await ensureDb();
    const user = req.authUser!;
    const permit = db.leave_permits.find((p) => p.id === String(req.params.id));
    if (!permit) {
      res.status(404).json({ error: 'Data izin tidak ditemukan.' });
      return;
    }

    const canView =
      user.roles.includes('SUPER_ADMIN') ||
      user.roles.includes('PETUGAS_GERBANG') ||
      user.roles.includes('PIMPINAN') ||
      canAccessStudent(db, user, permit.student_user_id);

    if (!canView) {
      res.status(403).json({ error: 'Akses ditolak.' });
      return;
    }

    const qrDataUrl = await QRCode.toDataURL(permit.qr_code_ref, {
      width: 280,
      margin: 2,
      color: { dark: '#11221B', light: '#FFFFFF' },
    });

    res.json({ qrCodeRef: permit.qr_code_ref, qrDataUrl });
  } catch (err) {
    console.error('QR generation error:', err);
    res.status(500).json({ error: 'Gagal membuat QR Code.' });
  }
});

router.post('/gate/verify', requirePermission('gate.verify'), async (req: AuthedRequest, res) => {
  try {
    const db = await ensureDb();
    const actor = req.authUser!;
    const ip = getClientIp(req);

    const qrRef = String(req.body?.qrCodeRef || '').trim().toUpperCase();
    const action = String(req.body?.action || '').trim().toUpperCase();
    if (!qrRef) {
      res.status(400).json({ error: 'Kode QR wajib diisi atau dipindai.' });
      return;
    }

    const permit = db.leave_permits.find((p) => p.qr_code_ref === qrRef);
    if (!permit) {
      res.status(404).json({ error: 'Kode izin tidak ditemukan di sistem.' });
      return;
    }

    const student = db.users.find((u) => u.id === permit.student_user_id);
    if (!action) {
      res.json({
        permit: {
          ...permit,
          qr_token_hash: undefined,
          studentName: student?.full_name ?? '—',
          studentUsername: student?.username ?? '—',
          roomLabel: getRoomLabel(db, permit.room_id),
        },
      });
      return;
    }

    const now = new Date().toISOString();
    if (action === 'CHECK_OUT') {
      if (permit.status !== 'APPROVED') {
        res.status(400).json({ error: `Izin belum dapat dicatat keluar (status saat ini: ${permit.status}).` });
        return;
      }
      permit.status = 'CHECKED_OUT';
      permit.checked_out_at = now;
      permit.checked_out_by = actor.id;
      await persistChange([
        {
          sql: 'UPDATE leave_permits SET status = $1, checked_out_at = $2, checked_out_by = $3 WHERE id = $4',
          params: ['CHECKED_OUT', now, actor.id, permit.id],
        },
      ]);
    } else if (action === 'RETURN') {
      if (permit.status !== 'CHECKED_OUT') {
        res.status(400).json({ error: `Santri belum tercatat keluar (status saat ini: ${permit.status}).` });
        return;
      }
      permit.status = 'RETURNED';
      permit.returned_at = now;
      permit.returned_by = actor.id;
      await persistChange([
        {
          sql: 'UPDATE leave_permits SET status = $1, returned_at = $2, returned_by = $3 WHERE id = $4',
          params: ['RETURNED', now, actor.id, permit.id],
        },
      ]);
    } else {
      res.status(400).json({ error: 'Aksi gerbang tidak valid.' });
      return;
    }

    await writeAuditLog(db, {
      actor_user_id: actor.id,
      actor_username: actor.username,
      action: action === 'CHECK_OUT' ? 'GATE_CHECK_OUT' : 'GATE_RETURN',
      target_type: 'leave_permit',
      target_id: permit.id,
      metadata_json: { qrRef: permit.qr_code_ref, student: student?.username },
      ip_address: ip,
    });

    res.json({
      success: true,
      permit: {
        ...permit,
        qr_token_hash: undefined,
        studentName: student?.full_name ?? '—',
        roomLabel: getRoomLabel(db, permit.room_id),
      },
    });
  } catch (err) {
    console.error('Gate verify error:', err);
    res.status(500).json({ error: 'Gagal memverifikasi kode QR di gerbang.' });
  }
});

// Attendance & counseling notes
router.post('/attendance', requirePermission('attendance.manage'), async (req: AuthedRequest, res) => {
  try {
    const db = await ensureDb();
    const actor = req.authUser!;
    const studentId = String(req.body?.studentUserId || '');
    const activityName = String(req.body?.activityName || '').trim().slice(0, 120);
    const date = String(req.body?.date || new Date().toISOString().slice(0, 10)).slice(0, 10);
    const status = String(req.body?.status || '').toUpperCase();
    const notes = String(req.body?.notes || '').trim().slice(0, 300) || null;

    if (!studentId || !activityName || !['HADIR', 'IZIN', 'SAKIT', 'ALPHA'].includes(status)) {
      res.status(400).json({ error: 'Data kehadiran tidak valid.' });
      return;
    }
    if (!canAccessStudent(db, actor, studentId)) {
      res.status(403).json({ error: 'Anda tidak memiliki akses ke santri ini.' });
      return;
    }

    const row = {
      id: generateUuid(),
      student_user_id: studentId,
      recorded_by: actor.id,
      activity_name: activityName,
      date,
      status,
      notes,
      created_at: new Date().toISOString(),
    };
    db.attendance_records.unshift(row);
    await persistChange([
      {
        sql: `INSERT INTO attendance_records (id, student_user_id, recorded_by, activity_name, date, status, notes, created_at)
              VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
        params: [row.id, row.student_user_id, row.recorded_by, row.activity_name, row.date, row.status, row.notes, row.created_at],
      },
    ]);
    res.status(201).json({ record: row });
  } catch (err) {
    console.error('Attendance error:', err);
    res.status(500).json({ error: 'Gagal mencatat kehadiran.' });
  }
});

router.post('/counseling', requirePermission('counseling.manage'), async (req: AuthedRequest, res) => {
  try {
    const db = await ensureDb();
    const actor = req.authUser!;
    const studentId = String(req.body?.studentUserId || '');
    const category = String(req.body?.category || 'Pembinaan Umum').trim().slice(0, 60);
    const note = String(req.body?.note || '').trim().slice(0, 1000);

    if (!studentId || note.length < 3) {
      res.status(400).json({ error: 'Catatan pembinaan minimal 3 karakter.' });
      return;
    }
    if (!canAccessStudent(db, actor, studentId)) {
      res.status(403).json({ error: 'Anda tidak memiliki akses ke santri ini.' });
      return;
    }

    const row = {
      id: generateUuid(),
      student_user_id: studentId,
      author_user_id: actor.id,
      category,
      note,
      created_at: new Date().toISOString(),
    };
    db.counseling_notes.unshift(row);
    await persistChange([
      {
        sql: 'INSERT INTO counseling_notes (id, student_user_id, author_user_id, category, note, created_at) VALUES ($1,$2,$3,$4,$5,$6)',
        params: [row.id, row.student_user_id, row.author_user_id, row.category, row.note, row.created_at],
      },
    ]);
    res.status(201).json({ note: row });
  } catch (err) {
    console.error('Counseling note error:', err);
    res.status(500).json({ error: 'Gagal menyimpan catatan pembinaan.' });
  }
});

// Facility reports & inventory
router.get('/facility-reports', async (req: AuthedRequest, res) => {
  try {
    const db = await ensureDb();
    const user = req.authUser!;
    const canManage =
      user.roles.includes('SUPER_ADMIN') ||
      user.roles.includes('PETUGAS_SARPRAS') ||
      user.roles.includes('KEPALA_ASRAMA') ||
      user.roles.includes('PIMPINAN');

    const reports = db.facility_reports
      .filter((r) => (canManage ? true : r.reported_by === user.id))
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .map((r) => ({
        ...r,
        reporterName: db.users.find((u) => u.id === r.reported_by)?.full_name ?? '—',
        roomLabel: getRoomLabel(db, r.room_id),
      }));

    res.json({ reports });
  } catch (err) {
    console.error('Facility reports error:', err);
    res.status(500).json({ error: 'Gagal memuat laporan fasilitas.' });
  }
});

router.post('/facility-reports', requirePermission('facility_reports.create'), async (req: AuthedRequest, res) => {
  try {
    const db = await ensureDb();
    const user = req.authUser!;
    const itemName = String(req.body?.itemName || '').trim().slice(0, 140);
    const description = String(req.body?.description || '').trim().slice(0, 600);
    const priority = ['RENDAH', 'NORMAL', 'TINGGI'].includes(String(req.body?.priority || '').toUpperCase())
      ? String(req.body.priority).toUpperCase()
      : 'NORMAL';
    const roomId = req.body?.roomId ? String(req.body.roomId) : db.user_assignments.find((a) => a.user_id === user.id)?.room_id ?? null;

    if (itemName.length < 2 || description.length < 5) {
      res.status(400).json({ error: 'Nama fasilitas dan deskripsi kerusakan wajib diisi.' });
      return;
    }

    const now = new Date().toISOString();
    const row = {
      id: generateUuid(),
      reported_by: user.id,
      room_id: roomId,
      item_name: itemName,
      description,
      priority,
      status: 'OPEN',
      handled_by: null,
      resolution_note: null,
      created_at: now,
      updated_at: now,
    };

    db.facility_reports.unshift(row);
    await persistChange([
      {
        sql: `INSERT INTO facility_reports (id, reported_by, room_id, item_name, description, priority, status, created_at, updated_at)
              VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
        params: [row.id, row.reported_by, row.room_id, row.item_name, row.description, row.priority, row.status, now, now],
      },
    ]);

    res.status(201).json({ report: row });
  } catch (err) {
    console.error('Create facility report error:', err);
    res.status(500).json({ error: 'Gagal mengirim laporan fasilitas.' });
  }
});

router.patch('/facility-reports/:id', requirePermission('facility_reports.manage'), async (req: AuthedRequest, res) => {
  try {
    const db = await ensureDb();
    const actor = req.authUser!;
    const report = db.facility_reports.find((r) => r.id === String(req.params.id));
    if (!report) {
      res.status(404).json({ error: 'Laporan tidak ditemukan.' });
      return;
    }

    const status = String(req.body?.status || '').toUpperCase();
    if (!['OPEN', 'IN_PROGRESS', 'RESOLVED'].includes(status)) {
      res.status(400).json({ error: 'Status laporan tidak valid.' });
      return;
    }

    const resolutionNote = String(req.body?.resolutionNote || '').trim().slice(0, 400) || null;
    const now = new Date().toISOString();
    report.status = status;
    report.handled_by = actor.id;
    report.resolution_note = resolutionNote;
    report.updated_at = now;

    await persistChange([
      {
        sql: 'UPDATE facility_reports SET status = $1, handled_by = $2, resolution_note = $3, updated_at = $4 WHERE id = $5',
        params: [status, actor.id, resolutionNote, now, report.id],
      },
    ]);

    res.json({ report });
  } catch (err) {
    console.error('Update facility report error:', err);
    res.status(500).json({ error: 'Gagal memperbarui laporan fasilitas.' });
  }
});

router.get('/inventory', requirePermission('inventory.manage'), async (_req, res) => {
  try {
    const db = await ensureDb();
    const items = db.inventory_items.map((item) => ({
      ...item,
      roomLabel: getRoomLabel(db, item.room_id),
    }));
    res.json({ items });
  } catch (err) {
    console.error('Inventory error:', err);
    res.status(500).json({ error: 'Gagal memuat inventaris.' });
  }
});

router.post('/inventory', requirePermission('inventory.manage'), async (req: AuthedRequest, res) => {
  try {
    const db = await ensureDb();
    const actor = req.authUser!;
    const code = String(req.body?.code || '').trim().toUpperCase().slice(0, 60);
    const name = String(req.body?.name || '').trim().slice(0, 140);
    const category = String(req.body?.category || 'Perlengkapan Kamar').trim().slice(0, 80);
    const quantity = Math.max(0, Number(req.body?.quantity) || 1);
    const condition = ['BAIK', 'PERLU_PERBAIKAN', 'RUSAK'].includes(String(req.body?.condition || '').toUpperCase())
      ? String(req.body.condition).toUpperCase()
      : 'BAIK';
    const roomId = req.body?.roomId ? String(req.body.roomId) : null;

    if (!code || !name) {
      res.status(400).json({ error: 'Kode dan nama barang wajib diisi.' });
      return;
    }
    if (db.inventory_items.some((i) => i.code === code)) {
      res.status(409).json({ error: 'Kode inventaris sudah terdaftar.' });
      return;
    }

    const now = new Date().toISOString();
    const item = {
      id: generateUuid(),
      room_id: roomId,
      code,
      name,
      category,
      quantity,
      condition,
      updated_by: actor.id,
      updated_at: now,
    };

    db.inventory_items.unshift(item);
    await persistChange([
      {
        sql: `INSERT INTO inventory_items (id, room_id, code, name, category, quantity, condition, updated_by, updated_at)
              VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
        params: [item.id, item.room_id, item.code, item.name, item.category, item.quantity, item.condition, item.updated_by, now],
      },
    ]);

    res.status(201).json({ item: { ...item, roomLabel: getRoomLabel(db, item.room_id) } });
  } catch (err) {
    console.error('Create inventory error:', err);
    res.status(500).json({ error: 'Gagal menambahkan inventaris.' });
  }
});

router.patch('/inventory/:id', requirePermission('inventory.manage'), async (req: AuthedRequest, res) => {
  try {
    const db = await ensureDb();
    const actor = req.authUser!;
    const item = db.inventory_items.find((i) => i.id === String(req.params.id));
    if (!item) {
      res.status(404).json({ error: 'Inventaris tidak ditemukan.' });
      return;
    }

    if (req.body?.quantity !== undefined) item.quantity = Math.max(0, Number(req.body.quantity) || 0);
    if (['BAIK', 'PERLU_PERBAIKAN', 'RUSAK'].includes(String(req.body?.condition || '').toUpperCase())) {
      item.condition = String(req.body.condition).toUpperCase();
    }
    item.updated_by = actor.id;
    item.updated_at = new Date().toISOString();

    await persistChange([
      {
        sql: 'UPDATE inventory_items SET quantity = $1, condition = $2, updated_by = $3, updated_at = $4 WHERE id = $5',
        params: [item.quantity, item.condition, actor.id, item.updated_at, item.id],
      },
    ]);

    res.json({ item: { ...item, roomLabel: getRoomLabel(db, item.room_id) } });
  } catch (err) {
    console.error('Update inventory error:', err);
    res.status(500).json({ error: 'Gagal memperbarui inventaris.' });
  }
});

// Announcements & schedules
router.get('/announcements', requirePermission('announcements.read'), async (req: AuthedRequest, res) => {
  try {
    const db = await ensureDb();
    const user = req.authUser!;
    const isAdminOrLeader =
      user.roles.includes('SUPER_ADMIN') ||
      user.roles.includes('KEPALA_ASRAMA') ||
      user.roles.includes('PIMPINAN');

    const announcements = db.announcements
      .filter((a) => {
        if (isAdminOrLeader || a.audience === 'ALL') return true;
        if (a.audience === 'SANTRI' && user.roles.includes('SANTRI')) return true;
        if (a.audience === 'ORANG_TUA' && user.roles.includes('ORANG_TUA')) return true;
        if (a.audience === 'STAFF' && !user.roles.includes('SANTRI') && !user.roles.includes('ORANG_TUA')) return true;
        return false;
      })
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .map((a) => ({
        ...a,
        authorName: db.users.find((u) => u.id === a.created_by)?.full_name ?? 'Admin Asrama',
      }));

    res.json({ announcements });
  } catch (err) {
    console.error('Announcements error:', err);
    res.status(500).json({ error: 'Gagal memuat pengumuman.' });
  }
});

router.post('/announcements', requirePermission('announcements.manage'), async (req: AuthedRequest, res) => {
  try {
    const db = await ensureDb();
    const actor = req.authUser!;
    const title = String(req.body?.title || '').trim().slice(0, 160);
    const content = String(req.body?.content || '').trim().slice(0, 2000);
    const audience = ['ALL', 'SANTRI', 'ORANG_TUA', 'STAFF'].includes(String(req.body?.audience || '').toUpperCase())
      ? String(req.body.audience).toUpperCase()
      : 'ALL';

    if (title.length < 3 || content.length < 5) {
      res.status(400).json({ error: 'Judul dan isi pengumuman wajib diisi.' });
      return;
    }

    const row = {
      id: generateUuid(),
      title,
      content,
      audience,
      created_by: actor.id,
      created_at: new Date().toISOString(),
    };
    db.announcements.unshift(row);
    await persistChange([
      {
        sql: 'INSERT INTO announcements (id, title, content, audience, created_by, created_at) VALUES ($1,$2,$3,$4,$5,$6)',
        params: [row.id, row.title, row.content, row.audience, row.created_by, row.created_at],
      },
    ]);

    res.status(201).json({ announcement: { ...row, authorName: actor.full_name } });
  } catch (err) {
    console.error('Create announcement error:', err);
    res.status(500).json({ error: 'Gagal menerbitkan pengumuman.' });
  }
});

router.get('/schedules', requirePermission('schedules.read'), async (_req, res) => {
  try {
    const db = await ensureDb();
    res.json({ schedules: db.schedules });
  } catch (err) {
    console.error('Schedules error:', err);
    res.status(500).json({ error: 'Gagal memuat jadwal.' });
  }
});

export default router;
