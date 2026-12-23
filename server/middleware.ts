import type { NextFunction, Request, Response } from 'express';
import { ensureDb, hydrateUser, persistChange } from './db.ts';
import type { RoleName } from './constants.ts';
import {
  clearSessionCookie,
  extractSessionToken,
  hashToken,
  verifyCsrfProtection,
} from './security.ts';
import type { AuthenticatedUser, UserSessionRow } from './types.ts';

export interface AuthedRequest extends Request {
  authUser?: AuthenticatedUser;
  authSession?: UserSessionRow;
}

export function csrfMiddleware(req: Request, res: Response, next: NextFunction): void {
  if (!verifyCsrfProtection(req)) {
    res.status(403).json({
      error: 'Permintaan ditolak oleh proteksi CSRF.',
      code: 'CSRF_REJECTED',
    });
    return;
  }
  next();
}

export async function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): Promise<void> {
  try {
    const rawToken = extractSessionToken(req);
    if (!rawToken) {
      res.status(401).json({ error: 'Sesi tidak ditemukan. Silakan login kembali.', code: 'UNAUTHENTICATED' });
      return;
    }

    const db = await ensureDb();
    const tokenHash = hashToken(rawToken);
    const session = db.user_sessions.find((s) => s.session_token_hash === tokenHash);

    if (!session) {
      clearSessionCookie(req, res);
      res.status(401).json({ error: 'Sesi tidak valid. Silakan login kembali.', code: 'INVALID_SESSION' });
      return;
    }

    if (session.revoked_at) {
      clearSessionCookie(req, res);
      res.status(401).json({ error: 'Sesi telah dicabut. Silakan login kembali.', code: 'SESSION_REVOKED' });
      return;
    }

    if (new Date(session.expires_at).getTime() <= Date.now()) {
      session.revoked_at = new Date().toISOString();
      await persistChange([
        { sql: 'UPDATE user_sessions SET revoked_at = $1 WHERE id = $2', params: [session.revoked_at, session.id] },
      ]);
      clearSessionCookie(req, res);
      res.status(401).json({ error: 'Sesi telah kedaluwarsa. Silakan login kembali.', code: 'SESSION_EXPIRED' });
      return;
    }

    const hydrated = await hydrateUser(db, session.user_id);
    if (!hydrated || !hydrated.is_active) {
      clearSessionCookie(req, res);
      res.status(403).json({ error: 'Akun Anda tidak aktif. Hubungi Super Admin.', code: 'ACCOUNT_INACTIVE' });
      return;
    }

    req.authUser = hydrated;
    req.authSession = session;
    next();
  } catch (err) {
    console.error('Authentication check error:', err);
    res.status(500).json({ error: 'Terjadi kesalahan saat memverifikasi sesi.' });
  }
}

export function enforcePasswordChanged(req: AuthedRequest, res: Response, next: NextFunction): void {
  if (req.authUser?.must_change_password) {
    res.status(403).json({
      error: 'Anda wajib mengganti password awal sebelum mengakses sistem.',
      code: 'MUST_CHANGE_PASSWORD',
    });
    return;
  }
  next();
}

export function requireRole(allowedRoles: RoleName[]) {
  return (req: AuthedRequest, res: Response, next: NextFunction): void => {
    const user = req.authUser;
    if (!user) {
      res.status(401).json({ error: 'Autentikasi diperlukan.' });
      return;
    }
    const ok = user.roles.some((r) => allowedRoles.includes(r));
    if (!ok) {
      res.status(403).json({
        error: 'Anda tidak memiliki hak akses role untuk tindakan ini.',
        code: 'FORBIDDEN_ROLE',
      });
      return;
    }
    next();
  };
}

export function requirePermission(permissionName: string) {
  return (req: AuthedRequest, res: Response, next: NextFunction): void => {
    const user = req.authUser;
    if (!user) {
      res.status(401).json({ error: 'Autentikasi diperlukan.' });
      return;
    }
    if (user.roles.includes('SUPER_ADMIN') || user.permissions.includes(permissionName)) {
      next();
      return;
    }
    res.status(403).json({
      error: 'Anda tidak memiliki permission untuk mengakses sumber daya ini.',
      code: 'FORBIDDEN_PERMISSION',
      required: permissionName,
    });
  };
}
