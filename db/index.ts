import { getDatabase, type DatabaseConnection } from '@netlify/database';
import { drizzle } from 'drizzle-orm/netlify-db';
import * as schema from './schema.ts';

export function getConfiguredDbUrl(): string {
  return (process.env.NETLIFY_DB_URL || process.env.DATABASE_URL || '').trim();
}

export function isDatabaseConfigured(): boolean {
  return getConfiguredDbUrl().length > 0;
}

function createDrizzleClient(raw: DatabaseConnection) {
  return drizzle({ client: raw, schema });
}

type DrizzleClientInstance = ReturnType<typeof createDrizzleClient>;

let cachedUrl = '';
let cachedRawDb: DatabaseConnection | null = null;
let cachedDrizzleDb: DrizzleClientInstance | null = null;

export function getDbConnection(): {
  raw: DatabaseConnection;
  db: DrizzleClientInstance;
} | null {
  const connectionString = getConfiguredDbUrl();
  if (!connectionString) {
    return null;
  }

  if (cachedRawDb && cachedDrizzleDb && cachedUrl === connectionString) {
    return { raw: cachedRawDb, db: cachedDrizzleDb };
  }

  const raw = getDatabase({ connectionString });
  const db = createDrizzleClient(raw);

  cachedUrl = connectionString;
  cachedRawDb = raw;
  cachedDrizzleDb = db;

  return { raw, db };
}

export async function checkSchemaReady(): Promise<{
  databaseConfigured: boolean;
  schemaReady: boolean;
  error?: string;
}> {
  const conn = getDbConnection();
  if (!conn) {
    return {
      databaseConfigured: false,
      schemaReady: false,
      error: 'NETLIFY_DB_URL is not configured in environment.',
    };
  }

  try {
    const rows = await conn.raw.sql<{
      students_tbl: string | null;
      admins_tbl: string | null;
      templates_tbl: string | null;
    }>`
      SELECT
        to_regclass('public.students')::text AS students_tbl,
        to_regclass('public.admin_users')::text AS admins_tbl,
        to_regclass('public.id_card_templates')::text AS templates_tbl
    `;
    const row = rows[0];
    const ready = Boolean(row?.students_tbl && row?.admins_tbl && row?.templates_tbl);
    return {
      databaseConfigured: true,
      schemaReady: ready,
      error: ready
        ? undefined
        : 'Database tables have not been created yet. Apply migrations via Netlify deploy or "netlify database migrations apply".',
    };
  } catch (err) {
    return {
      databaseConfigured: true,
      schemaReady: false,
      error: err instanceof Error ? err.message : 'Unable to reach PostgreSQL database.',
    };
  }
}

export { schema };
