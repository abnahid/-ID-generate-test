import type { Config } from '@netlify/functions';
import { checkSchemaReady } from '../../db/index.ts';
import { extractBearerToken } from '../../server/auth.ts';
import {
  ApiError,
  authenticateBearerToken,
  bulkUpsertStudents,
  claimFirstAdminAccount,
  createStudent,
  deleteStudent,
  getAuthStatus,
  getDashboardStats,
  getTemplateConfig,
  listAuditLogs,
  listStudents,
  loginAdminAccount,
  logoutAdminAccount,
  recordBulkGenerated,
  recordStudentGenerated,
  updateStudent,
  updateTemplateConfig,
} from '../../server/repository.ts';

async function parseJsonBody(req: Request): Promise<Record<string, unknown>> {
  try {
    const text = await req.text();
    if (!text) return {};
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    throw new ApiError(400, 'Invalid JSON request body.');
  }
}

export default async (req: Request): Promise<Response> => {
  const url = new URL(req.url);
  const path = url.pathname.replace(/\/+$/, '') || '/';
  const method = req.method.toUpperCase();
  const token = extractBearerToken(req.headers.get('authorization'));

  try {
    if (method === 'GET' && path === '/api/health') {
      const readiness = await checkSchemaReady();
      return Response.json({
        status: 'ok',
        database: 'netlify-postgresql',
        databaseConfigured: readiness.databaseConfigured,
        schemaReady: readiness.schemaReady,
      });
    }

    if (method === 'GET' && path === '/api/auth/status') {
      return Response.json(await getAuthStatus(token));
    }

    if (method === 'POST' && path === '/api/auth/setup') {
      const body = await parseJsonBody(req);
      return Response.json(await claimFirstAdminAccount(body), { status: 201 });
    }

    if (method === 'POST' && path === '/api/auth/login') {
      const body = await parseJsonBody(req);
      return Response.json(await loginAdminAccount(body));
    }

    if (method === 'POST' && path === '/api/auth/logout') {
      const admin = await authenticateBearerToken(token);
      await logoutAdminAccount(admin.sub);
      return Response.json({ ok: true });
    }

    // All remaining routes require verified admin session
    const admin = await authenticateBearerToken(token);

    if (method === 'GET' && path === '/api/stats') {
      return Response.json(await getDashboardStats());
    }

    if (method === 'GET' && path === '/api/audit-logs') {
      const limit = Number(url.searchParams.get('limit') || 30);
      return Response.json(await listAuditLogs(Number.isFinite(limit) ? limit : 30));
    }

    if (method === 'GET' && path === '/api/students') {
      const q = url.searchParams.get('q') || '';
      const department = url.searchParams.get('department') || '';
      return Response.json(await listStudents({ q, department }));
    }

    if (method === 'POST' && path === '/api/students') {
      const body = await parseJsonBody(req);
      return Response.json(await createStudent(body, admin.sub), { status: 201 });
    }

    if (method === 'POST' && path === '/api/students/bulk') {
      const body = await parseJsonBody(req);
      return Response.json(
        await bulkUpsertStudents(body.students as Array<Record<string, unknown>>, admin.sub),
        { status: 201 }
      );
    }

    if (method === 'POST' && path === '/api/stats/bulk-generated') {
      const body = await parseJsonBody(req);
      return Response.json(await recordBulkGenerated(body, admin.sub));
    }

    if (method === 'GET' && path === '/api/template') {
      return Response.json(await getTemplateConfig());
    }

    if (method === 'PUT' && path === '/api/template') {
      const body = await parseJsonBody(req);
      return Response.json(await updateTemplateConfig(body, admin.sub));
    }

    const generatedMatch = path.match(/^\/api\/students\/([^/]+)\/generated$/);
    if (method === 'POST' && generatedMatch) {
      const body = await parseJsonBody(req);
      return Response.json(
        await recordStudentGenerated(decodeURIComponent(generatedMatch[1]), body, admin.sub)
      );
    }

    const studentMatch = path.match(/^\/api\/students\/([^/]+)$/);
    if (studentMatch) {
      const studentRecordId = decodeURIComponent(studentMatch[1]);
      if (method === 'PUT') {
        const body = await parseJsonBody(req);
        return Response.json(await updateStudent(studentRecordId, body, admin.sub));
      }
      if (method === 'DELETE') {
        return Response.json(await deleteStudent(studentRecordId, admin.sub));
      }
    }

    return Response.json({ error: 'API route not found.' }, { status: 404 });
  } catch (err) {
    if (err instanceof ApiError) {
      return Response.json(
        { error: err.message, code: err.code },
        { status: err.status }
      );
    }
    console.error('Netlify Function API error:', err instanceof Error ? err.message : 'Unknown error');
    return Response.json({ error: 'Internal server error.' }, { status: 500 });
  }
};

export const config: Config = {
  path: '/api/*',
};
