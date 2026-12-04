import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { checkSchemaReady } from './db/index.ts';
import { extractBearerToken, type AdminSessionPayload } from './server/auth.ts';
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
} from './server/repository.ts';

const PORT = 3000;

interface AuthenticatedRequest extends Request {
  admin?: AdminSessionPayload;
}

function asyncHandler(
  fn: (req: AuthenticatedRequest, res: Response) => Promise<void>
) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res)).catch(next);
  };
}

async function requireAdmin(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const token = extractBearerToken(req.headers.authorization);
    req.admin = await authenticateBearerToken(token);
    next();
  } catch (err) {
    next(err);
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '25mb' }));

  // API: Health check (safe public status, never exposes secrets)
  app.get(
    '/api/health',
    asyncHandler(async (_req, res) => {
      const readiness = await checkSchemaReady();
      res.json({
        status: 'ok',
        database: 'netlify-postgresql',
        databaseConfigured: readiness.databaseConfigured,
        schemaReady: readiness.schemaReady,
      });
    })
  );

  // API: Auth status & first-run claim / login / logout
  app.get(
    '/api/auth/status',
    asyncHandler(async (req, res) => {
      const token = extractBearerToken(req.headers.authorization);
      const status = await getAuthStatus(token);
      res.json(status);
    })
  );

  app.post(
    '/api/auth/setup',
    asyncHandler(async (req, res) => {
      const result = await claimFirstAdminAccount(req.body || {});
      res.status(201).json(result);
    })
  );

  app.post(
    '/api/auth/login',
    asyncHandler(async (req, res) => {
      const result = await loginAdminAccount(req.body || {});
      res.json(result);
    })
  );

  app.post(
    '/api/auth/logout',
    requireAdmin,
    asyncHandler(async (req, res) => {
      if (req.admin) {
        await logoutAdminAccount(req.admin.sub);
      }
      res.json({ ok: true });
    })
  );

  // API: Dashboard stats
  app.get(
    '/api/stats',
    requireAdmin,
    asyncHandler(async (_req, res) => {
      const stats = await getDashboardStats();
      res.json(stats);
    })
  );

  // API: Audit logs
  app.get(
    '/api/audit-logs',
    requireAdmin,
    asyncHandler(async (req, res) => {
      const limit = typeof req.query.limit === 'string' ? Number(req.query.limit) : 30;
      const logs = await listAuditLogs(Number.isFinite(limit) ? limit : 30);
      res.json(logs);
    })
  );

  // API: List students
  app.get(
    '/api/students',
    requireAdmin,
    asyncHandler(async (req, res) => {
      const q = typeof req.query.q === 'string' ? req.query.q : '';
      const department = typeof req.query.department === 'string' ? req.query.department : '';
      const students = await listStudents({ q, department });
      res.json(students);
    })
  );

  // API: Create student
  app.post(
    '/api/students',
    requireAdmin,
    asyncHandler(async (req, res) => {
      const created = await createStudent(req.body || {}, req.admin!.sub);
      res.status(201).json(created);
    })
  );

  // API: Bulk import students
  app.post(
    '/api/students/bulk',
    requireAdmin,
    asyncHandler(async (req, res) => {
      const result = await bulkUpsertStudents(req.body?.students, req.admin!.sub);
      res.status(201).json(result);
    })
  );

  // API: Update student
  app.put(
    '/api/students/:id',
    requireAdmin,
    asyncHandler(async (req, res) => {
      const updated = await updateStudent(String(req.params.id), req.body || {}, req.admin!.sub);
      res.json(updated);
    })
  );

  // API: Record generated ID card event
  app.post(
    '/api/students/:id/generated',
    requireAdmin,
    asyncHandler(async (req, res) => {
      const result = await recordStudentGenerated(
        String(req.params.id),
        req.body || {},
        req.admin!.sub
      );
      res.json(result);
    })
  );

  // API: Increment bulk generation counter
  app.post(
    '/api/stats/bulk-generated',
    requireAdmin,
    asyncHandler(async (req, res) => {
      const result = await recordBulkGenerated(req.body || {}, req.admin!.sub);
      res.json(result);
    })
  );

  // API: Delete student
  app.delete(
    '/api/students/:id',
    requireAdmin,
    asyncHandler(async (req, res) => {
      const result = await deleteStudent(String(req.params.id), req.admin!.sub);
      res.json(result);
    })
  );

  // API: Get & Update Template Config
  app.get(
    '/api/template',
    requireAdmin,
    asyncHandler(async (_req, res) => {
      const tpl = await getTemplateConfig();
      res.json(tpl);
    })
  );

  app.put(
    '/api/template',
    requireAdmin,
    asyncHandler(async (req, res) => {
      const saved = await updateTemplateConfig(req.body || {}, req.admin!.sub);
      res.json(saved);
    })
  );

  // API error handler
  app.use('/api', (err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof ApiError) {
      res.status(err.status).json({ error: err.message, code: err.code });
      return;
    }
    console.error('API Error:', err instanceof Error ? err.message : 'Unknown error');
    res.status(500).json({ error: 'Internal server error.' });
  });

  // Vite middleware in development, static files in production
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Uttara ID Studio running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
