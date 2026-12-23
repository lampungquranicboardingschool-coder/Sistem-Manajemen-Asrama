import { Router } from 'express';
import { z } from 'zod';
import {
  ensureDb,
  getSettingValue,
  hasSuperAdmin,
  hydrateUser,
  persistChange,
  revokeAllUserSessions,
  writeAuditLog,
} from '../db.ts';
import { requireAuth, type AuthedRequest } from '../middleware.ts';
import {
  checkRateLimit,
  clearRateLimit,
  clearSessionCookie,
  generateSecureToken,
  generateUuid,
  getClientIp,
  hashPassword,
  hashToken,
  normalizeUsername,
  recordFailedAttempt,
  setSessionCookie,
  validatePasswordStrength,
  verifyPassword,
} from '../security.ts';

const router = Router();

const bootstrapSchema = z.object({
  fullName: z.string().trim().min(3, 'Nama lengkap minimal 3 karakter.').max(160),
  username: z.string().trim().min(3, 'Username minimal 3 karakter.').max(60),
  password: z.string().min(8, 'Password minimal 8 karakter.').max(128),
  confirmPassword: z.string().min(8).max(128),
});

const loginSchema = z.object({
  username: z.string().trim().min(1, 'Username wajib diisi.').max(80),
  password: z.string().min(1, 'Password wajib diisi.').max(128),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Password saat ini wajib diisi.').max(128),
  newPassword: z.string().min(8, 'Password baru minimal 8 karakter.').max(128),
  confirmPassword: z.string().min(8).max(128),
});

async function createSessionForUser(req: AuthedRequest, userId: string) {
  const db = await ensureDb();
  const ttlHours = Math.max(1, Number(getSettingValue(db, 'session_ttl_hours', process.env.SESSION_TTL_HOURS || '12')) || 12);
  const rawToken = generateSecureToken(32);
  const tokenHash = hashToken(rawToken);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + ttlHours * 60 * 60 * 1000);
  const ip = getClientIp(req);
  const ua = String(req.headers['user-agent'] || '').slice(0, 255) || null;

  const sessionRow = {
    id: generateUuid(),
    user_id: userId,
    session_token_hash: tokenHash,
    expires_at: expiresAt.toISOString(),
    revoked_at: null,
    user_agent: ua,
    ip_address: ip,
    created_at: now.toISOString(),
  };

  db.user_sessions.push(sessionRow);
  await persistChange([
    {
      sql: `INSERT INTO user_sessions (id, user_id, session_token_hash, expires_at, revoked_at, user_agent, ip_address, created_at)
            VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      params: [
        sessionRow.id,
        sessionRow.user_id,
        sessionRow.session_token_hash,
        sessionRow.expires_at,
        null,
        sessionRow.user_agent,
        sessionRow.ip_address,
        sessionRow.created_at,
      ],
    },
  ]);

  return { rawToken, expiresAt, sessionRow };
}

router.get('/bootstrap-status', async (_req, res) => {
  try {
    const db = await ensureDb();
    res.json({
      needsSetup: !hasSuperAdmin(db),
      appTitle: getSettingValue(db, 'app_title', 'LQBS Dormitory Management System'),
      institutionName: getSettingValue(db, 'institution_name', 'Lampung Quranic Boarding School'),
    });
  } catch (err) {
    console.error('Bootstrap status error:', err);
    res.status(500).json({ error: 'Tidak dapat memuat status sistem.' });
  }
});

let bootstrapInProgress = false;

// One-time first-run Super Admin setup (locks immediately after first Super Admin exists)
router.post('/bootstrap', async (req, res) => {
  if (bootstrapInProgress) {
    res.status(409).json({ error: 'Inisialisasi Super Admin sedang berlangsung.' });
    return;
  }
  bootstrapInProgress = true;
  try {
    const ip = getClientIp(req);
    const rate = checkRateLimit(`bootstrap:${ip}`, 10, 15 * 60 * 1000);
    if (!rate.allowed) {
      res.setHeader('Retry-After', String(rate.retryAfterSec));
      res.status(429).json({ error: 'Terlalu banyak percobaan. Coba beberapa saat lagi.' });
      return;
    }

    const db = await ensureDb();
    if (hasSuperAdmin(db)) {
      res.status(409).json({ error: 'Akun Super Admin sudah diinisialisasi. Gunakan halaman login.' });
      return;
    }

    const parsed = bootstrapSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Data tidak valid.' });
      return;
    }

    const { fullName, password, confirmPassword } = parsed.data;
    const username = normalizeUsername(parsed.data.username);
    if (username.length < 3) {
      res.status(400).json({ error: 'Username hanya boleh berisi huruf, angka, titik, garis bawah, atau strip (min 3 karakter).' });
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
      res.status(409).json({ error: 'Username sudah digunakan.' });
      return;
    }

    const superRole = db.roles.find((r) => r.role_name === 'SUPER_ADMIN');
    if (!superRole) {
      res.status(500).json({ error: 'Konfigurasi role SUPER_ADMIN belum tersedia.' });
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
      education_unit: 'Manajemen Asrama',
      is_active: true,
      must_change_password: false,
      last_login_at: now,
      created_at: now,
      updated_at: now,
    };

    const newUserRole = {
      id: generateUuid(),
      user_id: userId,
      role_id: superRole.id,
      created_at: now,
    };

    db.users.push(newUser);
    db.user_roles.push(newUserRole);

    await persistChange([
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
          newUser.last_login_at,
          newUser.created_at,
          newUser.updated_at,
        ],
      },
      {
        sql: 'INSERT INTO user_roles (id, user_id, role_id, created_at) VALUES ($1,$2,$3,$4)',
        params: [newUserRole.id, newUserRole.user_id, newUserRole.role_id, newUserRole.created_at],
      },
    ]);

    const { rawToken, expiresAt } = await createSessionForUser(req as AuthedRequest, userId);
    setSessionCookie(req, res, rawToken, expiresAt);

    await writeAuditLog(db, {
      actor_user_id: userId,
      actor_username: username,
      action: 'BOOTSTRAP_SUPER_ADMIN',
      target_type: 'user',
      target_id: userId,
      metadata_json: { username, role: 'SUPER_ADMIN' },
      ip_address: ip,
    });

    const user = await hydrateUser(db, userId);
    res.status(201).json({ user });
  } catch (err) {
    console.error('Bootstrap error:', err);
    res.status(500).json({ error: 'Gagal membuat akun Super Admin pertama.' });
  } finally {
    bootstrapInProgress = false;
  }
});

router.post('/login', async (req, res) => {
  try {
    const db = await ensureDb();
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Username dan password wajib diisi.' });
      return;
    }

    const ip = getClientIp(req);
    const username = normalizeUsername(parsed.data.username);
    const password = parsed.data.password;

    const maxAttempts = Math.max(3, Number(getSettingValue(db, 'max_login_attempts', '5')) || 5);
    const lockoutMinutes = Math.max(1, Number(getSettingValue(db, 'lockout_minutes', '15')) || 15);
    const windowMs = lockoutMinutes * 60 * 1000;

    const userRateKey = `login:${ip}:${username}`;
    const ipRateKey = `login-ip:${ip}`;

    const userLimit = checkRateLimit(userRateKey, maxAttempts, windowMs);
    const ipLimit = checkRateLimit(ipRateKey, maxAttempts * 4, windowMs);
    if (!userLimit.allowed || !ipLimit.allowed) {
      const retryAfterSec = Math.max(userLimit.retryAfterSec, ipLimit.retryAfterSec);
      res.setHeader('Retry-After', String(retryAfterSec));
      await writeAuditLog(db, {
        actor_user_id: null,
        actor_username: username || null,
        action: 'LOGIN_RATE_LIMITED',
        target_type: 'auth',
        target_id: username || ip,
        metadata_json: { reason: 'Too many failed attempts' },
        ip_address: ip,
      });
      res.status(429).json({
        error: `Terlalu banyak percobaan login gagal. Silakan tunggu ${Math.ceil(retryAfterSec / 60)} menit sebelum mencoba kembali.`,
      });
      return;
    }

    const userRow = db.users.find((u) => u.username === username);
    if (!userRow) {
      recordFailedAttempt(userRateKey, windowMs);
      recordFailedAttempt(ipRateKey, windowMs);
      await writeAuditLog(db, {
        actor_user_id: null,
        actor_username: username || null,
        action: 'LOGIN_FAILED',
        target_type: 'auth',
        target_id: username || null,
        metadata_json: { reason: 'unknown_user' },
        ip_address: ip,
      });
      res.status(401).json({ error: 'Username atau password salah.' });
      return;
    }

    const validPassword = await verifyPassword(password, userRow.password_hash);
    if (!validPassword) {
      recordFailedAttempt(userRateKey, windowMs);
      recordFailedAttempt(ipRateKey, windowMs);
      await writeAuditLog(db, {
        actor_user_id: userRow.id,
        actor_username: userRow.username,
        action: 'LOGIN_FAILED',
        target_type: 'user',
        target_id: userRow.id,
        metadata_json: { reason: 'invalid_password' },
        ip_address: ip,
      });
      res.status(401).json({ error: 'Username atau password salah.' });
      return;
    }

    if (!userRow.is_active) {
      await writeAuditLog(db, {
        actor_user_id: userRow.id,
        actor_username: userRow.username,
        action: 'LOGIN_BLOCKED_INACTIVE',
        target_type: 'user',
        target_id: userRow.id,
        ip_address: ip,
      });
      res.status(403).json({ error: 'Akun Anda sedang dinonaktifkan. Silakan hubungi Super Admin.' });
      return;
    }

    clearRateLimit(userRateKey);

    const now = new Date().toISOString();
    userRow.last_login_at = now;
    userRow.updated_at = now;
    await persistChange([
      {
        sql: 'UPDATE users SET last_login_at = $1, updated_at = $2 WHERE id = $3',
        params: [now, now, userRow.id],
      },
    ]);

    const { rawToken, expiresAt } = await createSessionForUser(req as AuthedRequest, userRow.id);
    setSessionCookie(req, res, rawToken, expiresAt);

    await writeAuditLog(db, {
      actor_user_id: userRow.id,
      actor_username: userRow.username,
      action: 'LOGIN_SUCCESS',
      target_type: 'user',
      target_id: userRow.id,
      metadata_json: { mustChangePassword: userRow.must_change_password },
      ip_address: ip,
    });

    const user = await hydrateUser(db, userRow.id);
    res.json({ user });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'Terjadi kesalahan pada server saat login.' });
  }
});

router.post('/logout', async (req: AuthedRequest, res) => {
  try {
    const db = await ensureDb();
    const ip = getClientIp(req);
    const cookieRaw = (req as typeof req & { cookies?: Record<string, string> }).cookies?.lqbs_session;
    if (cookieRaw) {
      const tokenHash = hashToken(cookieRaw);
      const session = db.user_sessions.find((s) => s.session_token_hash === tokenHash);
      if (session && !session.revoked_at) {
        const now = new Date().toISOString();
        session.revoked_at = now;
        await persistChange([
          { sql: 'UPDATE user_sessions SET revoked_at = $1 WHERE id = $2', params: [now, session.id] },
        ]);
        const userRow = db.users.find((u) => u.id === session.user_id);
        await writeAuditLog(db, {
          actor_user_id: session.user_id,
          actor_username: userRow?.username ?? null,
          action: 'LOGOUT',
          target_type: 'session',
          target_id: session.id,
          ip_address: ip,
        });
      }
    }
    clearSessionCookie(req, res);
    res.json({ success: true });
  } catch (err) {
    console.error('Logout error:', err);
    clearSessionCookie(req, res);
    res.json({ success: true });
  }
});

router.get('/me', requireAuth, async (req: AuthedRequest, res) => {
  res.json({
    user: req.authUser,
    sessionExpiresAt: req.authSession?.expires_at ?? null,
  });
});

router.post('/change-password', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const db = await ensureDb();
    const user = req.authUser!;
    const ip = getClientIp(req);

    const parsed = changePasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Data tidak valid.' });
      return;
    }

    const { currentPassword, newPassword, confirmPassword } = parsed.data;
    if (newPassword !== confirmPassword) {
      res.status(400).json({ error: 'Konfirmasi password baru tidak cocok.' });
      return;
    }

    const userRow = db.users.find((u) => u.id === user.id);
    if (!userRow) {
      res.status(404).json({ error: 'Pengguna tidak ditemukan.' });
      return;
    }

    const matchesCurrent = await verifyPassword(currentPassword, userRow.password_hash);
    if (!matchesCurrent) {
      res.status(400).json({ error: 'Password saat ini salah.' });
      return;
    }

    const sameAsOld = await verifyPassword(newPassword, userRow.password_hash);
    if (sameAsOld) {
      res.status(400).json({ error: 'Password baru tidak boleh sama dengan password sebelumnya.' });
      return;
    }

    const strength = validatePasswordStrength(newPassword);
    if (!strength.valid) {
      res.status(400).json({ error: strength.error });
      return;
    }

    const now = new Date().toISOString();
    userRow.password_hash = await hashPassword(newPassword);
    userRow.must_change_password = false;
    userRow.updated_at = now;

    await persistChange([
      {
        sql: 'UPDATE users SET password_hash = $1, must_change_password = FALSE, updated_at = $2 WHERE id = $3',
        params: [userRow.password_hash, now, userRow.id],
      },
    ]);

    // Revoke all previous sessions and issue a fresh current session
    await revokeAllUserSessions(db, userRow.id);
    const { rawToken, expiresAt } = await createSessionForUser(req, userRow.id);
    setSessionCookie(req, res, rawToken, expiresAt);

    await writeAuditLog(db, {
      actor_user_id: user.id,
      actor_username: user.username,
      action: 'PASSWORD_CHANGED',
      target_type: 'user',
      target_id: user.id,
      metadata_json: { previousSessionsRevoked: true },
      ip_address: ip,
    });

    const refreshed = await hydrateUser(db, userRow.id);
    res.json({ user: refreshed, message: 'Password berhasil diperbarui dan seluruh sesi lama telah dicabut.' });
  } catch (err) {
    console.error('Change password error:', err);
    res.status(500).json({ error: 'Gagal memperbarui password.' });
  }
});

export default router;
