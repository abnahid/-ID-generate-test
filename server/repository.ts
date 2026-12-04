import crypto from 'crypto';
import type { PoolClient } from 'pg';
import { checkSchemaReady, getDbConnection } from '../db/index.ts';
import type { DashboardStats, PhotoCrop, StudentRecord, TemplateConfig } from '../src/types/student.ts';
import { DEFAULT_TEMPLATE_CONFIG } from '../src/types/student.ts';
import { formatStudentQrContent } from '../src/utils/qrFormat.ts';
import {
  hashPassword,
  signSessionToken,
  verifyConfiguredPasscode,
  verifyPassword,
  verifySessionToken,
  type AdminSessionPayload,
} from './auth.ts';

export class ApiError extends Error {
  status: number;
  code?: string;

  constructor(status: number, message: string, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export interface AdminUserSummary {
  id: number;
  email: string;
  name: string;
  role: string;
}

export interface AuthStatusResponse {
  databaseConfigured: boolean;
  schemaReady: boolean;
  requiresSetup: boolean;
  envPasscodeConfigured: boolean;
  authenticated: boolean;
  admin: AdminUserSummary | null;
  error?: string;
}

export interface AuditLogEntry {
  id: number;
  adminUserId: number | null;
  adminName: string | null;
  adminEmail: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  detailsJson: Record<string, unknown> | null;
  createdAt: string;
}

const DEPARTMENT_FULL_NAMES: Record<string, string> = {
  CSE: 'Computer Science & Engineering',
  BBA: 'Business Administration',
  EEE: 'Electrical & Electronic Engineering',
  CE: 'Civil Engineering',
  ENG: 'English',
  LAW: 'Law',
  PHARM: 'Pharmacy',
  TEX: 'Textile Engineering',
};

function sanitizeImageUrl(rawUrl: unknown): string {
  if (typeof rawUrl !== 'string') return '';
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
    return trimmed;
  }
  if (trimmed.startsWith('/src/assets/') || trimmed.startsWith('/assets/')) {
    if (trimmed.includes('..')) {
      throw new ApiError(400, 'Invalid asset image path.');
    }
    return trimmed;
  }
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }
  throw new ApiError(400, 'Unsupported image URL or data format. Upload PNG, JPG, or WEBP.');
}

function normalizePhotoCrop(crop: unknown): PhotoCrop {
  if (!crop || typeof crop !== 'object') {
    return { scale: 1, offsetX: 0, offsetY: 0 };
  }
  const c = crop as Partial<PhotoCrop>;
  const scale = typeof c.scale === 'number' && Number.isFinite(c.scale) ? Math.min(3, Math.max(0.5, c.scale)) : 1;
  const offsetX = typeof c.offsetX === 'number' && Number.isFinite(c.offsetX) ? Math.min(200, Math.max(-200, c.offsetX)) : 0;
  const offsetY = typeof c.offsetY === 'number' && Number.isFinite(c.offsetY) ? Math.min(200, Math.max(-200, c.offsetY)) : 0;
  return { scale, offsetX, offsetY };
}

function toIsoString(value: unknown): string {
  if (!value) return new Date().toISOString();
  if (value instanceof Date) return value.toISOString();
  return new Date(String(value)).toISOString();
}

interface JoinedStudentRow {
  id: string;
  student_id: string;
  student_name: string;
  role_label: string;
  department_code: string;
  session_label: string;
  blood_group: string;
  phone_number: string;
  valid_upto: string;
  generated_count: number;
  last_generated_at: string | Date | null;
  created_at: string | Date;
  updated_at: string | Date;
  photo_url: string | null;
  crop_scale: number | null;
  crop_offset_x: number | null;
  crop_offset_y: number | null;
  qr_content: string | null;
}

function mapStudentRow(row: JoinedStudentRow): StudentRecord {
  const qrContent =
    row.qr_content && row.qr_content.trim()
      ? row.qr_content
      : formatStudentQrContent(row.student_name, row.student_id);

  return {
    id: row.id,
    studentName: row.student_name,
    roleLabel: row.role_label,
    studentId: row.student_id,
    department: row.department_code,
    session: row.session_label,
    bloodGroup: row.blood_group,
    phoneNumber: row.phone_number,
    validUpto: row.valid_upto,
    photoUrl: row.photo_url || '',
    photoCrop: {
      scale: typeof row.crop_scale === 'number' ? row.crop_scale : 1,
      offsetX: typeof row.crop_offset_x === 'number' ? row.crop_offset_x : 0,
      offsetY: typeof row.crop_offset_y === 'number' ? row.crop_offset_y : 0,
    },
    qrContent,
    generatedCount: Number(row.generated_count || 0),
    lastGeneratedAt: row.last_generated_at ? toIsoString(row.last_generated_at) : undefined,
    createdAt: toIsoString(row.created_at),
    updatedAt: toIsoString(row.updated_at),
  };
}

async function requireReadyPool() {
  const status = await checkSchemaReady();
  if (!status.databaseConfigured) {
    throw new ApiError(
      503,
      'PostgreSQL database is not configured. Set NETLIFY_DB_URL in environment secrets.',
      'DB_NOT_CONFIGURED'
    );
  }
  if (!status.schemaReady) {
    throw new ApiError(
      503,
      status.error || 'PostgreSQL schema migrations have not been applied yet.',
      'SCHEMA_NOT_MIGRATED'
    );
  }
  const conn = getDbConnection();
  if (!conn) {
    throw new ApiError(503, 'Database connection unavailable.', 'DB_NOT_CONFIGURED');
  }
  return conn.raw;
}

async function withTransaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  const raw = await requireReadyPool();
  const client = await (raw.pool as { connect: () => Promise<PoolClient> }).connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    try {
      await client.query('ROLLBACK');
    } catch {
      // Ignore rollback errors after failed connection/query
    }
    throw err;
  } finally {
    client.release();
  }
}

async function resolveDepartmentId(client: PoolClient, departmentCodeRaw: string): Promise<number> {
  const code = (departmentCodeRaw || 'CSE').trim() || 'CSE';
  const fullName = DEPARTMENT_FULL_NAMES[code.toUpperCase()] || code;
  const res = await client.query<{ id: number }>(
    `INSERT INTO departments (code, name)
     VALUES ($1, $2)
     ON CONFLICT (code) DO UPDATE SET code = EXCLUDED.code
     RETURNING id`,
    [code, fullName]
  );
  return res.rows[0].id;
}

async function resolveSessionId(client: PoolClient, sessionLabelRaw: string): Promise<number> {
  const label = (sessionLabelRaw || 'Spring 2025').trim() || 'Spring 2025';
  const res = await client.query<{ id: number }>(
    `INSERT INTO academic_sessions (label, is_active)
     VALUES ($1, true)
     ON CONFLICT (label) DO UPDATE SET label = EXCLUDED.label
     RETURNING id`,
    [label]
  );
  return res.rows[0].id;
}

async function insertAuditLog(
  client: PoolClient,
  params: {
    adminUserId?: number | null;
    action: string;
    entityType: string;
    entityId?: string | null;
    details?: Record<string, unknown> | null;
  }
): Promise<void> {
  await client.query(
    `INSERT INTO audit_logs (admin_user_id, action, entity_type, entity_id, details_json)
     VALUES ($1, $2, $3, $4, $5::jsonb)`,
    [
      params.adminUserId ?? null,
      params.action,
      params.entityType,
      params.entityId ?? null,
      params.details ? JSON.stringify(params.details) : null,
    ]
  );
}

const STUDENT_SELECT_SQL = `
  SELECT
    s.id,
    s.student_id,
    s.student_name,
    s.role_label,
    d.code AS department_code,
    sess.label AS session_label,
    s.blood_group,
    s.phone_number,
    s.valid_upto,
    s.generated_count,
    s.last_generated_at,
    s.created_at,
    s.updated_at,
    sp.photo_url,
    sp.crop_scale,
    sp.crop_offset_x,
    sp.crop_offset_y,
    qr.qr_content
  FROM students s
  JOIN departments d ON d.id = s.department_id
  JOIN academic_sessions sess ON sess.id = s.session_id
  LEFT JOIN student_photos sp ON sp.student_record_id = s.id
  LEFT JOIN qr_codes qr ON qr.student_record_id = s.id
`;

async function fetchStudentById(client: PoolClient, id: string): Promise<StudentRecord | null> {
  const res = await client.query<JoinedStudentRow>(`${STUDENT_SELECT_SQL} WHERE s.id = $1 LIMIT 1`, [id]);
  return res.rows[0] ? mapStudentRow(res.rows[0]) : null;
}

export async function getAuthStatus(token: string | null): Promise<AuthStatusResponse> {
  const readiness = await checkSchemaReady();
  const envPasscodeConfigured = Boolean(process.env.ADMIN_PASSCODE?.trim());

  if (!readiness.databaseConfigured || !readiness.schemaReady) {
    return {
      databaseConfigured: readiness.databaseConfigured,
      schemaReady: readiness.schemaReady,
      requiresSetup: false,
      envPasscodeConfigured,
      authenticated: false,
      admin: null,
      error: readiness.error,
    };
  }

  const conn = getDbConnection()!;
  const countRows = await conn.raw.sql<{ cnt: string }>`SELECT COUNT(*)::text AS cnt FROM admin_users`;
  const adminCount = Number(countRows[0]?.cnt || 0);
  const requiresSetup = !envPasscodeConfigured && adminCount === 0;

  let authenticated = false;
  let admin: AdminUserSummary | null = null;

  if (token) {
    const payload = verifySessionToken(token);
    if (payload) {
      const userRows = await conn.raw.sql<{
        id: number;
        email: string;
        name: string;
        role: string;
        is_active: boolean;
      }>`SELECT id, email, name, role, is_active FROM admin_users WHERE id = ${payload.sub} LIMIT 1`;
      const row = userRows[0];
      if (row && row.is_active) {
        authenticated = true;
        admin = {
          id: row.id,
          email: row.email,
          name: row.name,
          role: row.role,
        };
      }
    }
  }

  return {
    databaseConfigured: true,
    schemaReady: true,
    requiresSetup,
    envPasscodeConfigured,
    authenticated,
    admin,
  };
}

export async function authenticateBearerToken(token: string | null): Promise<AdminSessionPayload> {
  if (!token) {
    throw new ApiError(401, 'Admin authentication required.');
  }
  const payload = verifySessionToken(token);
  if (!payload) {
    throw new ApiError(401, 'Invalid or expired admin session.');
  }

  const raw = await requireReadyPool();
  const rows = await raw.sql<{
    id: number;
    email: string;
    name: string;
    role: string;
    is_active: boolean;
  }>`SELECT id, email, name, role, is_active FROM admin_users WHERE id = ${payload.sub} LIMIT 1`;
  const row = rows[0];
  if (!row || !row.is_active) {
    throw new ApiError(401, 'Admin account is no longer active.');
  }
  return {
    sub: row.id,
    email: row.email,
    name: row.name,
    role: row.role,
    exp: payload.exp,
  };
}

export async function claimFirstAdminAccount(input: {
  name?: string;
  email?: string;
  password?: string;
}): Promise<{ token: string; admin: AdminUserSummary }> {
  if (process.env.ADMIN_PASSCODE?.trim()) {
    throw new ApiError(403, 'Admin passcode is managed via server environment configuration.');
  }

  const name = (input.name || 'Registry Administrator').trim();
  const email = (input.email || '').trim().toLowerCase();
  const password = input.password || '';

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new ApiError(400, 'Please enter a valid institutional email address.');
  }
  if (password.length < 8) {
    throw new ApiError(400, 'Password must be at least 8 characters long.');
  }

  const passwordHash = hashPassword(password);

  return withTransaction(async (client) => {
    await client.query('LOCK TABLE admin_users IN EXCLUSIVE MODE');
    const existing = await client.query<{ cnt: string }>('SELECT COUNT(*)::text AS cnt FROM admin_users');
    if (Number(existing.rows[0]?.cnt || 0) > 0) {
      throw new ApiError(403, 'Initial admin account has already been claimed. Please sign in.');
    }

    const inserted = await client.query<{
      id: number;
      email: string;
      name: string;
      role: string;
    }>(
      `INSERT INTO admin_users (email, name, password_hash, role, is_active, last_login_at)
       VALUES ($1, $2, $3, 'admin', true, now())
       RETURNING id, email, name, role`,
      [email, name, passwordHash]
    );
    const admin = inserted.rows[0];

    await insertAuditLog(client, {
      adminUserId: admin.id,
      action: 'ADMIN_ACCOUNT_CLAIMED',
      entityType: 'admin_user',
      entityId: String(admin.id),
      details: { email: admin.email, name: admin.name },
    });

    const token = signSessionToken(admin);
    return { token, admin };
  });
}

export async function loginAdminAccount(input: {
  email?: string;
  password?: string;
}): Promise<{ token: string; admin: AdminUserSummary }> {
  const configuredPasscode = process.env.ADMIN_PASSCODE?.trim();
  const emailInput = (input.email || '').trim().toLowerCase();
  const password = input.password || '';

  if (!password) {
    throw new ApiError(400, 'Password or admin passcode is required.');
  }

  if (configuredPasscode) {
    if (!verifyConfiguredPasscode(password, configuredPasscode)) {
      throw new ApiError(401, 'Invalid admin passcode.');
    }

    const email = emailInput || 'admin@uttarauniversity.edu.bd';
    return withTransaction(async (client) => {
      const existing = await client.query<{
        id: number;
        email: string;
        name: string;
        role: string;
        is_active: boolean;
      }>('SELECT id, email, name, role, is_active FROM admin_users WHERE email = $1 LIMIT 1', [email]);

      let admin: AdminUserSummary;
      if (existing.rows[0]) {
        if (!existing.rows[0].is_active) {
          throw new ApiError(403, 'Admin account is disabled.');
        }
        await client.query('UPDATE admin_users SET last_login_at = now(), updated_at = now() WHERE id = $1', [
          existing.rows[0].id,
        ]);
        admin = {
          id: existing.rows[0].id,
          email: existing.rows[0].email,
          name: existing.rows[0].name,
          role: existing.rows[0].role,
        };
      } else {
        const placeholderHash = hashPassword(crypto.randomBytes(24).toString('hex'));
        const inserted = await client.query<{
          id: number;
          email: string;
          name: string;
          role: string;
        }>(
          `INSERT INTO admin_users (email, name, password_hash, role, is_active, last_login_at)
           VALUES ($1, $2, $3, 'admin', true, now())
           RETURNING id, email, name, role`,
          [email, 'Registry Administrator', placeholderHash]
        );
        admin = inserted.rows[0];
      }

      await insertAuditLog(client, {
        adminUserId: admin.id,
        action: 'ADMIN_LOGIN',
        entityType: 'admin_user',
        entityId: String(admin.id),
        details: { method: 'env_passcode' },
      });

      const token = signSessionToken(admin);
      return { token, admin };
    });
  }

  if (!emailInput) {
    throw new ApiError(400, 'Email and password are required.');
  }

  return withTransaction(async (client) => {
    const res = await client.query<{
      id: number;
      email: string;
      name: string;
      role: string;
      password_hash: string;
      is_active: boolean;
    }>(
      'SELECT id, email, name, role, password_hash, is_active FROM admin_users WHERE email = $1 LIMIT 1',
      [emailInput]
    );

    const user = res.rows[0];
    if (!user || !verifyPassword(password, user.password_hash)) {
      throw new ApiError(401, 'Invalid email or password.');
    }
    if (!user.is_active) {
      throw new ApiError(403, 'Admin account is disabled.');
    }

    await client.query('UPDATE admin_users SET last_login_at = now(), updated_at = now() WHERE id = $1', [
      user.id,
    ]);

    const admin: AdminUserSummary = {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
    };

    await insertAuditLog(client, {
      adminUserId: admin.id,
      action: 'ADMIN_LOGIN',
      entityType: 'admin_user',
      entityId: String(admin.id),
      details: { method: 'password' },
    });

    const token = signSessionToken(admin);
    return { token, admin };
  });
}

export async function logoutAdminAccount(adminId: number): Promise<void> {
  await withTransaction(async (client) => {
    await insertAuditLog(client, {
      adminUserId: adminId,
      action: 'ADMIN_LOGOUT',
      entityType: 'admin_user',
      entityId: String(adminId),
    });
  });
}

export async function getDashboardStats(): Promise<DashboardStats> {
  const raw = await requireReadyPool();

  const countRows = await raw.sql<{ total_students: string }>`
    SELECT COUNT(*)::text AS total_students FROM students
  `;
  const genRows = await raw.sql<{ total_generated: string }>`
    SELECT COALESCE(SUM(cards_count), 0)::text AS total_generated FROM id_card_generation_records
  `;

  const recentRows = await raw.sql<JoinedStudentRow>`
    SELECT
      s.id,
      s.student_id,
      s.student_name,
      s.role_label,
      d.code AS department_code,
      sess.label AS session_label,
      s.blood_group,
      s.phone_number,
      s.valid_upto,
      s.generated_count,
      s.last_generated_at,
      s.created_at,
      s.updated_at,
      sp.photo_url,
      sp.crop_scale,
      sp.crop_offset_x,
      sp.crop_offset_y,
      qr.qr_content
    FROM students s
    JOIN departments d ON d.id = s.department_id
    JOIN academic_sessions sess ON sess.id = s.session_id
    LEFT JOIN student_photos sp ON sp.student_record_id = s.id
    LEFT JOIN qr_codes qr ON qr.student_record_id = s.id
    ORDER BY s.created_at DESC
    LIMIT 6
  `;

  const deptRows = await raw.sql<{ department: string; count: string }>`
    SELECT d.code AS department, COUNT(s.id)::text AS count
    FROM students s
    JOIN departments d ON d.id = s.department_id
    GROUP BY d.code
    ORDER BY COUNT(s.id) DESC, d.code ASC
  `;

  return {
    totalStudents: Number(countRows[0]?.total_students || 0),
    totalGeneratedCards: Number(genRows[0]?.total_generated || 0),
    recentStudents: recentRows.map(mapStudentRow),
    departmentBreakdown: deptRows.map((r) => ({
      department: r.department,
      count: Number(r.count || 0),
    })),
  };
}

export async function listStudents(filters: {
  q?: string;
  department?: string;
}): Promise<StudentRecord[]> {
  const raw = await requireReadyPool();
  const q = (filters.q || '').trim().toLowerCase();
  const department = (filters.department || '').trim();

  const params: string[] = [];
  const clauses: string[] = [];

  if (department && department !== 'All') {
    params.push(department.toLowerCase());
    clauses.push(`LOWER(d.code) = $${params.length}`);
  }

  if (q) {
    params.push(`%${q}%`);
    const p = `$${params.length}`;
    clauses.push(
      `(LOWER(s.student_name) LIKE ${p} OR LOWER(s.student_id) LIKE ${p} OR LOWER(d.code) LIKE ${p} OR LOWER(sess.label) LIKE ${p} OR LOWER(s.phone_number) LIKE ${p})`
    );
  }

  const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  const sql = `${STUDENT_SELECT_SQL} ${whereSql} ORDER BY s.updated_at DESC`;

  const client = await (raw.pool as { connect: () => Promise<PoolClient> }).connect();
  try {
    const res = await client.query<JoinedStudentRow>(sql, params);
    return res.rows.map(mapStudentRow);
  } finally {
    client.release();
  }
}

export async function createStudent(
  body: Partial<StudentRecord>,
  adminId: number
): Promise<StudentRecord> {
  const studentName = body.studentName?.trim() || '';
  const studentId = body.studentId?.trim() || '';
  if (!studentName || !studentId) {
    throw new ApiError(400, 'Student Name and Student ID are required.');
  }

  const photoUrl = sanitizeImageUrl(body.photoUrl);
  const photoCrop = normalizePhotoCrop(body.photoCrop);
  const qrContent = formatStudentQrContent(studentName, studentId);
  const id = `stu-${crypto.randomUUID().slice(0, 8)}`;

  return withTransaction(async (client) => {
    const dup = await client.query<{ id: string }>(
      'SELECT id FROM students WHERE student_id = $1 LIMIT 1',
      [studentId]
    );
    if (dup.rows[0]) {
      throw new ApiError(409, `A student with ID "${studentId}" already exists.`);
    }

    const departmentId = await resolveDepartmentId(client, body.department || 'CSE');
    const sessionId = await resolveSessionId(client, body.session || 'Spring 2025');

    await client.query(
      `INSERT INTO students (
        id, student_id, student_name, role_label, department_id, session_id,
        blood_group, phone_number, valid_upto, generated_count
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 0)`,
      [
        id,
        studentId,
        studentName,
        body.roleLabel?.trim() || 'Student',
        departmentId,
        sessionId,
        body.bloodGroup?.trim() || 'O+',
        body.phoneNumber?.trim() || '',
        body.validUpto?.trim() || 'Spring 2029',
      ]
    );

    await client.query(
      `INSERT INTO student_photos (student_record_id, photo_url, crop_scale, crop_offset_x, crop_offset_y)
       VALUES ($1, $2, $3, $4, $5)`,
      [id, photoUrl, photoCrop.scale, photoCrop.offsetX, photoCrop.offsetY]
    );

    await client.query(
      `INSERT INTO qr_codes (student_record_id, qr_content, error_correction, quiet_zone_modules)
       VALUES ($1, $2, 'Q', 4)`,
      [id, qrContent]
    );

    await insertAuditLog(client, {
      adminUserId: adminId,
      action: 'STUDENT_CREATED',
      entityType: 'student',
      entityId: id,
      details: { studentId, studentName },
    });

    const created = await fetchStudentById(client, id);
    if (!created) {
      throw new ApiError(500, 'Failed to load created student record.');
    }
    return created;
  });
}

export async function bulkUpsertStudents(
  items: Array<Partial<StudentRecord>>,
  adminId: number
): Promise<{ importedCount: number; students: StudentRecord[] }> {
  if (!Array.isArray(items) || items.length === 0) {
    throw new ApiError(400, 'Provide at least one student record to import.');
  }

  return withTransaction(async (client) => {
    const savedRecords: StudentRecord[] = [];

    for (const item of items) {
      const studentName = item.studentName?.trim();
      const studentId = item.studentId?.trim();
      if (!studentName || !studentId) continue;

      const departmentId = await resolveDepartmentId(client, item.department || 'CSE');
      const sessionId = await resolveSessionId(client, item.session || 'Spring 2025');
      const photoUrl = item.photoUrl !== undefined ? sanitizeImageUrl(item.photoUrl) : null;
      const photoCrop = normalizePhotoCrop(item.photoCrop);
      const qrContent = formatStudentQrContent(studentName, studentId);

      const existing = await client.query<{ id: string }>(
        'SELECT id FROM students WHERE student_id = $1 LIMIT 1',
        [studentId]
      );

      let recordId: string;
      if (existing.rows[0]) {
        recordId = existing.rows[0].id;
        await client.query(
          `UPDATE students SET
            student_name = $2,
            role_label = $3,
            department_id = $4,
            session_id = $5,
            blood_group = $6,
            phone_number = $7,
            valid_upto = $8,
            updated_at = now()
          WHERE id = $1`,
          [
            recordId,
            studentName,
            item.roleLabel?.trim() || 'Student',
            departmentId,
            sessionId,
            item.bloodGroup?.trim() || 'O+',
            item.phoneNumber?.trim() || '',
            item.validUpto?.trim() || 'Spring 2029',
          ]
        );

        if (photoUrl !== null) {
          await client.query(
            `INSERT INTO student_photos (student_record_id, photo_url, crop_scale, crop_offset_x, crop_offset_y)
             VALUES ($1, $2, $3, $4, $5)
             ON CONFLICT (student_record_id) DO UPDATE SET
               photo_url = EXCLUDED.photo_url,
               crop_scale = EXCLUDED.crop_scale,
               crop_offset_x = EXCLUDED.crop_offset_x,
               crop_offset_y = EXCLUDED.crop_offset_y,
               updated_at = now()`,
            [recordId, photoUrl, photoCrop.scale, photoCrop.offsetX, photoCrop.offsetY]
          );
        }
      } else {
        recordId = `stu-${crypto.randomUUID().slice(0, 8)}`;
        await client.query(
          `INSERT INTO students (
            id, student_id, student_name, role_label, department_id, session_id,
            blood_group, phone_number, valid_upto, generated_count
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 0)`,
          [
            recordId,
            studentId,
            studentName,
            item.roleLabel?.trim() || 'Student',
            departmentId,
            sessionId,
            item.bloodGroup?.trim() || 'O+',
            item.phoneNumber?.trim() || '',
            item.validUpto?.trim() || 'Spring 2029',
          ]
        );

        await client.query(
          `INSERT INTO student_photos (student_record_id, photo_url, crop_scale, crop_offset_x, crop_offset_y)
           VALUES ($1, $2, $3, $4, $5)`,
          [recordId, photoUrl ?? '', photoCrop.scale, photoCrop.offsetX, photoCrop.offsetY]
        );
      }

      await client.query(
        `INSERT INTO qr_codes (student_record_id, qr_content, error_correction, quiet_zone_modules)
         VALUES ($1, $2, 'Q', 4)
         ON CONFLICT (student_record_id) DO UPDATE SET
           qr_content = EXCLUDED.qr_content,
           updated_at = now()`,
        [recordId, qrContent]
      );

      const loaded = await fetchStudentById(client, recordId);
      if (loaded) {
        savedRecords.push(loaded);
      }
    }

    await insertAuditLog(client, {
      adminUserId: adminId,
      action: 'STUDENTS_BULK_IMPORTED',
      entityType: 'student_batch',
      entityId: String(savedRecords.length),
      details: { importedCount: savedRecords.length },
    });

    return { importedCount: savedRecords.length, students: savedRecords };
  });
}

export async function updateStudent(
  id: string,
  body: Partial<StudentRecord>,
  adminId: number
): Promise<StudentRecord> {
  return withTransaction(async (client) => {
    const existing = await fetchStudentById(client, id);
    if (!existing) {
      throw new ApiError(404, 'Student not found.');
    }

    const nextName =
      body.studentName !== undefined ? body.studentName.trim() : existing.studentName;
    const nextStudentId =
      body.studentId !== undefined ? body.studentId.trim() : existing.studentId;

    if (!nextName || !nextStudentId) {
      throw new ApiError(400, 'Student Name and Student ID cannot be empty.');
    }

    if (nextStudentId !== existing.studentId) {
      const dup = await client.query<{ id: string }>(
        'SELECT id FROM students WHERE student_id = $1 AND id <> $2 LIMIT 1',
        [nextStudentId, id]
      );
      if (dup.rows[0]) {
        throw new ApiError(409, `Student ID "${nextStudentId}" is already assigned to another student.`);
      }
    }

    const nextDepartment =
      body.department !== undefined ? body.department.trim() || 'CSE' : existing.department;
    const nextSession =
      body.session !== undefined ? body.session.trim() || 'Spring 2025' : existing.session;
    const departmentId = await resolveDepartmentId(client, nextDepartment);
    const sessionId = await resolveSessionId(client, nextSession);

    await client.query(
      `UPDATE students SET
        student_name = $2,
        role_label = $3,
        student_id = $4,
        department_id = $5,
        session_id = $6,
        blood_group = $7,
        phone_number = $8,
        valid_upto = $9,
        updated_at = now()
      WHERE id = $1`,
      [
        id,
        nextName,
        body.roleLabel !== undefined ? body.roleLabel.trim() || 'Student' : existing.roleLabel,
        nextStudentId,
        departmentId,
        sessionId,
        body.bloodGroup !== undefined ? body.bloodGroup.trim() || 'O+' : existing.bloodGroup,
        body.phoneNumber !== undefined ? body.phoneNumber.trim() : existing.phoneNumber,
        body.validUpto !== undefined ? body.validUpto.trim() || 'Spring 2029' : existing.validUpto,
      ]
    );

    const nextPhotoUrl =
      body.photoUrl !== undefined ? sanitizeImageUrl(body.photoUrl) : existing.photoUrl;
    const nextCrop =
      body.photoCrop !== undefined ? normalizePhotoCrop(body.photoCrop) : existing.photoCrop;

    await client.query(
      `INSERT INTO student_photos (student_record_id, photo_url, crop_scale, crop_offset_x, crop_offset_y)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (student_record_id) DO UPDATE SET
         photo_url = EXCLUDED.photo_url,
         crop_scale = EXCLUDED.crop_scale,
         crop_offset_x = EXCLUDED.crop_offset_x,
         crop_offset_y = EXCLUDED.crop_offset_y,
         updated_at = now()`,
      [id, nextPhotoUrl, nextCrop.scale, nextCrop.offsetX, nextCrop.offsetY]
    );

    const qrContent = formatStudentQrContent(nextName, nextStudentId);
    await client.query(
      `INSERT INTO qr_codes (student_record_id, qr_content, error_correction, quiet_zone_modules)
       VALUES ($1, $2, 'Q', 4)
       ON CONFLICT (student_record_id) DO UPDATE SET
         qr_content = EXCLUDED.qr_content,
         updated_at = now()`,
      [id, qrContent]
    );

    await insertAuditLog(client, {
      adminUserId: adminId,
      action: 'STUDENT_UPDATED',
      entityType: 'student',
      entityId: id,
      details: { studentId: nextStudentId, studentName: nextName },
    });

    const updated = await fetchStudentById(client, id);
    if (!updated) {
      throw new ApiError(500, 'Failed to reload updated student record.');
    }
    return updated;
  });
}

export async function deleteStudent(id: string, adminId: number): Promise<{ deleted: boolean; id: string }> {
  return withTransaction(async (client) => {
    const existing = await client.query<{ id: string; student_id: string; student_name: string }>(
      'SELECT id, student_id, student_name FROM students WHERE id = $1 LIMIT 1',
      [id]
    );
    if (!existing.rows[0]) {
      throw new ApiError(404, 'Student not found.');
    }

    await client.query('DELETE FROM students WHERE id = $1', [id]);

    await insertAuditLog(client, {
      adminUserId: adminId,
      action: 'STUDENT_DELETED',
      entityType: 'student',
      entityId: id,
      details: {
        studentId: existing.rows[0].student_id,
        studentName: existing.rows[0].student_name,
      },
    });

    return { deleted: true, id };
  });
}

export async function recordStudentGenerated(
  studentRecordId: string,
  options: { count?: number; exportFormat?: string },
  adminId: number
): Promise<{ totalGeneratedCards: number; student: StudentRecord | null }> {
  const count =
    typeof options.count === 'number' && options.count > 0 ? Math.min(1000, Math.floor(options.count)) : 1;
  const exportFormat = (options.exportFormat || 'pdf').trim() || 'pdf';

  return withTransaction(async (client) => {
    const existing = await client.query<{ id: string }>(
      'SELECT id FROM students WHERE id = $1 LIMIT 1',
      [studentRecordId]
    );
    const matchedId = existing.rows[0]?.id ?? null;

    if (matchedId) {
      await client.query(
        `UPDATE students
         SET generated_count = generated_count + $2,
             last_generated_at = now(),
             updated_at = now()
         WHERE id = $1`,
        [matchedId, count]
      );
    }

    const tplRes = await client.query<{ id: number }>(
      'SELECT id FROM id_card_templates WHERE is_default = true ORDER BY id ASC LIMIT 1'
    );
    const templateId = tplRes.rows[0]?.id ?? null;

    await client.query(
      `INSERT INTO id_card_generation_records (
        student_record_id, template_id, generated_by_admin_id, export_format, cards_count
      ) VALUES ($1, $2, $3, $4, $5)`,
      [matchedId, templateId, adminId, exportFormat, count]
    );

    await insertAuditLog(client, {
      adminUserId: adminId,
      action: 'CARD_GENERATED',
      entityType: 'id_card',
      entityId: matchedId ?? studentRecordId,
      details: { count, exportFormat },
    });

    const totalRes = await client.query<{ total: string }>(
      'SELECT COALESCE(SUM(cards_count), 0)::text AS total FROM id_card_generation_records'
    );
    const student = matchedId ? await fetchStudentById(client, matchedId) : null;

    return {
      totalGeneratedCards: Number(totalRes.rows[0]?.total || 0),
      student,
    };
  });
}

export async function recordBulkGenerated(
  options: { count?: number; exportFormat?: string },
  adminId: number
): Promise<{ totalGeneratedCards: number }> {
  const count =
    typeof options.count === 'number' && options.count > 0 ? Math.min(5000, Math.floor(options.count)) : 1;
  const exportFormat = (options.exportFormat || 'bulk_pdf').trim() || 'bulk_pdf';

  return withTransaction(async (client) => {
    const tplRes = await client.query<{ id: number }>(
      'SELECT id FROM id_card_templates WHERE is_default = true ORDER BY id ASC LIMIT 1'
    );
    const templateId = tplRes.rows[0]?.id ?? null;

    await client.query(
      `INSERT INTO id_card_generation_records (
        student_record_id, template_id, generated_by_admin_id, export_format, cards_count
      ) VALUES (NULL, $1, $2, $3, $4)`,
      [templateId, adminId, exportFormat, count]
    );

    await insertAuditLog(client, {
      adminUserId: adminId,
      action: 'BULK_CARDS_GENERATED',
      entityType: 'id_card_batch',
      entityId: String(count),
      details: { count, exportFormat },
    });

    const totalRes = await client.query<{ total: string }>(
      'SELECT COALESCE(SUM(cards_count), 0)::text AS total FROM id_card_generation_records'
    );
    return {
      totalGeneratedCards: Number(totalRes.rows[0]?.total || 0),
    };
  });
}

interface InstitutionRow {
  id: number;
  institution_name_line1: string;
  institution_name_line2: string;
  tagline: string;
  signatory_title: string;
  signature_image_url: string;
  back_statement1: string;
  back_statement2: string;
  back_address: string;
  back_website: string;
  back_email: string;
  back_mobile: string;
}

interface TemplateRow {
  id: number;
  show_session_on_front: boolean;
  card_width_mm: number;
  card_height_mm: number;
  a4_orientation: string;
  a4_arrangement: string;
  a4_card_gap_mm: number;
  show_cut_border_on_a4: boolean;
  font_scale_adjust: number;
  photo_diameter_px: number;
  photo_top_px: number;
  photo_border_px: number;
  header_height_pct: number;
  header_inset_px: number;
  header_corner_radius_px: number;
  details_offset_y_px: number;
  divider_width_px: number;
}

function mergeTemplateRows(inst?: InstitutionRow, tpl?: TemplateRow): TemplateConfig {
  return {
    ...DEFAULT_TEMPLATE_CONFIG,
    ...(inst
      ? {
          institutionNameLine1: inst.institution_name_line1,
          institutionNameLine2: inst.institution_name_line2,
          tagline: inst.tagline,
          signatoryTitle: inst.signatory_title,
          signatureImageUrl: inst.signature_image_url,
          backStatement1: inst.back_statement1,
          backStatement2: inst.back_statement2,
          backAddress: inst.back_address,
          backWebsite: inst.back_website,
          backEmail: inst.back_email,
          backMobile: inst.back_mobile,
        }
      : {}),
    ...(tpl
      ? {
          showSessionOnFront: tpl.show_session_on_front,
          cardWidthMm: Number(tpl.card_width_mm),
          cardHeightMm: Number(tpl.card_height_mm),
          a4Orientation: tpl.a4_orientation === 'landscape' ? 'landscape' : 'portrait',
          a4Arrangement: tpl.a4_arrangement === 'stacked' ? 'stacked' : 'side-by-side',
          a4CardGapMm: Number(tpl.a4_card_gap_mm),
          showCutBorderOnA4: Boolean(tpl.show_cut_border_on_a4),
          fontScaleAdjust: Number(tpl.font_scale_adjust),
          photoDiameterPx: Number(tpl.photo_diameter_px),
          photoTopPx: Number(tpl.photo_top_px),
          photoBorderPx: Number(tpl.photo_border_px),
          headerHeightPct: Number(tpl.header_height_pct),
          headerInsetPx: Number(tpl.header_inset_px),
          headerCornerRadiusPx: Number(tpl.header_corner_radius_px),
          detailsOffsetYPx: Number(tpl.details_offset_y_px),
          dividerWidthPx: Number(tpl.divider_width_px),
        }
      : {}),
  };
}

export async function getTemplateConfig(): Promise<TemplateConfig> {
  const raw = await requireReadyPool();
  const instRows = await raw.sql<InstitutionRow>`
    SELECT * FROM institution_settings ORDER BY id ASC LIMIT 1
  `;
  const tplRows = await raw.sql<TemplateRow>`
    SELECT * FROM id_card_templates WHERE is_default = true ORDER BY id ASC LIMIT 1
  `;
  return mergeTemplateRows(instRows[0], tplRows[0]);
}

export async function updateTemplateConfig(
  partial: Partial<TemplateConfig>,
  adminId: number
): Promise<TemplateConfig> {
  const signatureImageUrl =
    partial.signatureImageUrl !== undefined
      ? sanitizeImageUrl(partial.signatureImageUrl)
      : undefined;

  return withTransaction(async (client) => {
    const instRes = await client.query<InstitutionRow>(
      'SELECT * FROM institution_settings ORDER BY id ASC LIMIT 1'
    );
    const tplRes = await client.query<TemplateRow>(
      'SELECT * FROM id_card_templates WHERE is_default = true ORDER BY id ASC LIMIT 1'
    );

    const current = mergeTemplateRows(instRes.rows[0], tplRes.rows[0]);
    const next: TemplateConfig = {
      ...current,
      ...partial,
      ...(signatureImageUrl !== undefined ? { signatureImageUrl } : {}),
    };

    if (instRes.rows[0]) {
      await client.query(
        `UPDATE institution_settings SET
          institution_name_line1 = $2,
          institution_name_line2 = $3,
          tagline = $4,
          signatory_title = $5,
          signature_image_url = $6,
          back_statement1 = $7,
          back_statement2 = $8,
          back_address = $9,
          back_website = $10,
          back_email = $11,
          back_mobile = $12,
          updated_at = now()
        WHERE id = $1`,
        [
          instRes.rows[0].id,
          next.institutionNameLine1,
          next.institutionNameLine2,
          next.tagline,
          next.signatoryTitle,
          next.signatureImageUrl,
          next.backStatement1,
          next.backStatement2,
          next.backAddress,
          next.backWebsite,
          next.backEmail,
          next.backMobile,
        ]
      );
    } else {
      await client.query(
        `INSERT INTO institution_settings (
          institution_name_line1, institution_name_line2, tagline, signatory_title,
          signature_image_url, back_statement1, back_statement2, back_address,
          back_website, back_email, back_mobile
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
        [
          next.institutionNameLine1,
          next.institutionNameLine2,
          next.tagline,
          next.signatoryTitle,
          next.signatureImageUrl,
          next.backStatement1,
          next.backStatement2,
          next.backAddress,
          next.backWebsite,
          next.backEmail,
          next.backMobile,
        ]
      );
    }

    if (tplRes.rows[0]) {
      await client.query(
        `UPDATE id_card_templates SET
          show_session_on_front = $2,
          card_width_mm = $3,
          card_height_mm = $4,
          a4_orientation = $5,
          a4_arrangement = $6,
          a4_card_gap_mm = $7,
          show_cut_border_on_a4 = $8,
          font_scale_adjust = $9,
          photo_diameter_px = $10,
          photo_top_px = $11,
          photo_border_px = $12,
          header_height_pct = $13,
          header_inset_px = $14,
          header_corner_radius_px = $15,
          details_offset_y_px = $16,
          divider_width_px = $17,
          updated_at = now()
        WHERE id = $1`,
        [
          tplRes.rows[0].id,
          next.showSessionOnFront,
          next.cardWidthMm,
          next.cardHeightMm,
          next.a4Orientation,
          next.a4Arrangement,
          next.a4CardGapMm,
          next.showCutBorderOnA4,
          next.fontScaleAdjust,
          next.photoDiameterPx,
          next.photoTopPx,
          next.photoBorderPx,
          next.headerHeightPct,
          next.headerInsetPx,
          next.headerCornerRadiusPx,
          next.detailsOffsetYPx,
          next.dividerWidthPx,
        ]
      );
    } else {
      await client.query(
        `INSERT INTO id_card_templates (
          name, is_default, show_session_on_front, card_width_mm, card_height_mm,
          a4_orientation, a4_arrangement, a4_card_gap_mm, show_cut_border_on_a4,
          font_scale_adjust, photo_diameter_px, photo_top_px, photo_border_px,
          header_height_pct, header_inset_px, header_corner_radius_px,
          details_offset_y_px, divider_width_px
        ) VALUES (
          'Uttara University Default', true, $1, $2, $3, $4, $5, $6, $7,
          $8, $9, $10, $11, $12, $13, $14, $15, $16
        )`,
        [
          next.showSessionOnFront,
          next.cardWidthMm,
          next.cardHeightMm,
          next.a4Orientation,
          next.a4Arrangement,
          next.a4CardGapMm,
          next.showCutBorderOnA4,
          next.fontScaleAdjust,
          next.photoDiameterPx,
          next.photoTopPx,
          next.photoBorderPx,
          next.headerHeightPct,
          next.headerInsetPx,
          next.headerCornerRadiusPx,
          next.detailsOffsetYPx,
          next.dividerWidthPx,
        ]
      );
    }

    await insertAuditLog(client, {
      adminUserId: adminId,
      action: 'TEMPLATE_UPDATED',
      entityType: 'id_card_template',
      entityId: String(tplRes.rows[0]?.id ?? 'default'),
      details: {
        cardWidthMm: next.cardWidthMm,
        cardHeightMm: next.cardHeightMm,
        a4Orientation: next.a4Orientation,
      },
    });

    return next;
  });
}

export async function listAuditLogs(limit = 30): Promise<AuditLogEntry[]> {
  const raw = await requireReadyPool();
  const safeLimit = Math.min(100, Math.max(1, Math.floor(limit)));
  const rows = await raw.sql<{
    id: number;
    admin_user_id: number | null;
    admin_name: string | null;
    admin_email: string | null;
    action: string;
    entity_type: string;
    entity_id: string | null;
    details_json: Record<string, unknown> | null;
    created_at: string | Date;
  }>`
    SELECT
      al.id,
      al.admin_user_id,
      au.name AS admin_name,
      au.email AS admin_email,
      al.action,
      al.entity_type,
      al.entity_id,
      al.details_json,
      al.created_at
    FROM audit_logs al
    LEFT JOIN admin_users au ON au.id = al.admin_user_id
    ORDER BY al.created_at DESC
    LIMIT ${safeLimit}
  `;

  return rows.map((r) => ({
    id: r.id,
    adminUserId: r.admin_user_id,
    adminName: r.admin_name,
    adminEmail: r.admin_email,
    action: r.action,
    entityType: r.entity_type,
    entityId: r.entity_id,
    detailsJson: r.details_json,
    createdAt: toIsoString(r.created_at),
  }));
}
