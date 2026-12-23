/**
 * Neon PostgreSQL Seed Script (Prisma / pg compatible)
 * Jalankan dengan: npx tsx prisma/seed.ts
 * Pastikan DATABASE_URL, INITIAL_ADMIN_USERNAME, dan INITIAL_ADMIN_PASSWORD diset di environment.
 */
import 'dotenv/config';
import bcrypt from 'bcryptjs';
import pg from 'pg';
import crypto from 'node:crypto';
import {
  DEFAULT_ROLE_PERMISSIONS,
  DEFAULT_SYSTEM_SETTINGS,
  INITIAL_BUILDINGS,
  INITIAL_DORMITORIES,
  INITIAL_ROOMS,
  INITIAL_SCHEDULES,
  PERMISSION_DEFINITIONS,
  ROLE_DEFINITIONS,
} from '../server/constants.ts';

const { Client } = pg;

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error('DATABASE_URL belum diatur. Isi connection string Neon PostgreSQL terlebih dahulu.');
  }
  const client = new Client({ connectionString: url, ssl: { rejectUnauthorized: true } });
  await client.connect();

  try {
    await client.query('BEGIN');

    const roleIdMap = new Map<string, string>();
    for (const r of ROLE_DEFINITIONS) {
      const res = await client.query(
        `INSERT INTO roles (id, role_name, description) VALUES ($1,$2,$3)
         ON CONFLICT (role_name) DO UPDATE SET description = EXCLUDED.description
         RETURNING id`,
        [crypto.randomUUID(), r.role_name, r.description]
      );
      roleIdMap.set(r.role_name, res.rows[0].id);
    }

    const permIdMap = new Map<string, string>();
    for (const p of PERMISSION_DEFINITIONS) {
      const res = await client.query(
        `INSERT INTO permissions (id, permission_name, description) VALUES ($1,$2,$3)
         ON CONFLICT (permission_name) DO UPDATE SET description = EXCLUDED.description
         RETURNING id`,
        [crypto.randomUUID(), p.permission_name, p.description]
      );
      permIdMap.set(p.permission_name, res.rows[0].id);
    }

    for (const [roleName, permNames] of Object.entries(DEFAULT_ROLE_PERMISSIONS)) {
      const roleId = roleIdMap.get(roleName);
      if (!roleId) continue;
      for (const permName of permNames) {
        const permId = permIdMap.get(permName);
        if (!permId) continue;
        await client.query(
          `INSERT INTO role_permissions (id, role_id, permission_id) VALUES ($1,$2,$3)
           ON CONFLICT (role_id, permission_id) DO NOTHING`,
          [crypto.randomUUID(), roleId, permId]
        );
      }
    }

    for (const d of INITIAL_DORMITORIES) {
      await client.query(
        'INSERT INTO dormitories (id, code, name, gender) VALUES ($1,$2,$3,$4) ON CONFLICT (code) DO NOTHING',
        [d.id, d.code, d.name, d.gender]
      );
    }
    for (const b of INITIAL_BUILDINGS) {
      await client.query(
        'INSERT INTO buildings (id, dormitory_id, code, name) VALUES ($1,$2,$3,$4) ON CONFLICT (code) DO NOTHING',
        [b.id, b.dormitory_id, b.code, b.name]
      );
    }
    for (const rm of INITIAL_ROOMS) {
      await client.query(
        'INSERT INTO rooms (id, building_id, room_number, capacity, floor) VALUES ($1,$2,$3,$4,$5) ON CONFLICT (building_id, room_number) DO NOTHING',
        [rm.id, rm.building_id, rm.room_number, rm.capacity, rm.floor]
      );
    }
    for (const s of INITIAL_SCHEDULES) {
      await client.query(
        'INSERT INTO schedules (id, day_of_week, start_time, end_time, activity, location) VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (id) DO NOTHING',
        [s.id, s.day_of_week, s.start_time, s.end_time, s.activity, s.location]
      );
    }
    for (const [key, value] of Object.entries(DEFAULT_SYSTEM_SETTINGS)) {
      await client.query(
        'INSERT INTO system_settings (key, value) VALUES ($1,$2) ON CONFLICT (key) DO NOTHING',
        [key, value]
      );
    }

    const adminUser = (process.env.INITIAL_ADMIN_USERNAME || '').trim().toLowerCase();
    const adminPass = process.env.INITIAL_ADMIN_PASSWORD || '';
    if (adminUser && adminPass.length >= 8) {
      const hash = await bcrypt.hash(adminPass, 12);
      const userId = crypto.randomUUID();
      const inserted = await client.query(
        `INSERT INTO users (id, full_name, username, password_hash, education_unit, is_active, must_change_password)
         VALUES ($1,$2,$3,$4,$5,TRUE,TRUE) ON CONFLICT (username) DO NOTHING RETURNING id`,
        [userId, 'Super Administrator LQBS', adminUser, hash, 'Manajemen Asrama']
      );
      if (inserted.rows[0]) {
        await client.query(
          'INSERT INTO user_roles (id, user_id, role_id) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING',
          [crypto.randomUUID(), inserted.rows[0].id, roleIdMap.get('SUPER_ADMIN')]
        );
        console.log(`Super Admin '${adminUser}' berhasil dibuat.`);
      }
    }

    await client.query('COMMIT');
    console.log('Seed Neon PostgreSQL selesai.');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
