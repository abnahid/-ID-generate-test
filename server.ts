import express from 'express';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { createServer as createViteServer } from 'vite';
import type { StudentRecord, TemplateConfig } from './src/types/student.ts';
import { DEFAULT_TEMPLATE_CONFIG } from './src/types/student.ts';
import { formatStudentQrContent } from './src/utils/qrFormat.ts';

interface RegistryDatabase {
  students: StudentRecord[];
  template: TemplateConfig;
  totalGeneratedCards: number;
}

const PORT = 3000;
const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'registry.json');

function createInitialData(): RegistryDatabase {
  const now = new Date().toISOString();
  const earlier1 = new Date(Date.now() - 86400000 * 2).toISOString();
  const earlier2 = new Date(Date.now() - 86400000 * 5).toISOString();
  const earlier3 = new Date(Date.now() - 86400000 * 8).toISOString();

  const initialStudents: StudentRecord[] = [
    {
      id: 'stu-2241171235',
      studentName: 'ABDUL JABBAR AL NAHID',
      roleLabel: 'Student',
      studentId: '2241171235',
      department: 'CSE',
      session: 'Spring 2024',
      bloodGroup: 'O+',
      phoneNumber: '+880 1711 245890',
      validUpto: 'Spring 2028',
      photoUrl: '/src/assets/images/student_portrait_male_1_1796405325259.jpg',
      photoCrop: { scale: 1, offsetX: 0, offsetY: 0 },
      qrContent: formatStudentQrContent('ABDUL JABBAR AL NAHID', '2241171235'),
      generatedCount: 4,
      lastGeneratedAt: earlier1,
      createdAt: earlier3,
      updatedAt: now,
    },
    {
      id: 'stu-2241180412',
      studentName: 'NUSRAT JAHAN TASNIM',
      roleLabel: 'Student',
      studentId: '2241180412',
      department: 'BBA',
      session: 'Fall 2024',
      bloodGroup: 'A+',
      phoneNumber: '+880 1819 652104',
      validUpto: 'Fall 2028',
      photoUrl: '/src/assets/images/student_portrait_female_1_1796405325121.jpg',
      photoCrop: { scale: 1, offsetX: 0, offsetY: 0 },
      qrContent: formatStudentQrContent('NUSRAT JAHAN TASNIM', '2241180412'),
      generatedCount: 2,
      lastGeneratedAt: earlier2,
      createdAt: earlier2,
      updatedAt: earlier2,
    },
    {
      id: 'stu-2241150983',
      studentName: 'TANVIR AHMED CHOWDHURY',
      roleLabel: 'Student',
      studentId: '2241150983',
      department: 'EEE',
      session: 'Spring 2024',
      bloodGroup: 'B+',
      phoneNumber: '+880 1912 774319',
      validUpto: 'Spring 2028',
      photoUrl: '/src/assets/images/student_portrait_male_2_1796405326187.jpg',
      photoCrop: { scale: 1, offsetX: 0, offsetY: 0 },
      qrContent: formatStudentQrContent('TANVIR AHMED CHOWDHURY', '2241150983'),
      generatedCount: 1,
      lastGeneratedAt: earlier1,
      createdAt: earlier1,
      updatedAt: earlier1,
    },
  ];

  return {
    students: initialStudents,
    template: { ...DEFAULT_TEMPLATE_CONFIG },
    totalGeneratedCards: 7,
  };
}

function readDb(): RegistryDatabase {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(DB_FILE)) {
    const initial = createInitialData();
    fs.writeFileSync(DB_FILE, JSON.stringify(initial, null, 2), 'utf-8');
    return initial;
  }
  try {
    const raw = fs.readFileSync(DB_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as RegistryDatabase;
    const students = Array.isArray(parsed.students)
      ? parsed.students.map((s) => ({
          ...s,
          qrContent:
            !s.qrContent || s.qrContent.includes('verify.uttarauniversity.edu.bd')
              ? formatStudentQrContent(s.studentName, s.studentId)
              : s.qrContent,
        }))
      : [];
    return {
      students,
      template: { ...DEFAULT_TEMPLATE_CONFIG, ...(parsed.template || {}) },
      totalGeneratedCards: typeof parsed.totalGeneratedCards === 'number' ? parsed.totalGeneratedCards : 0,
    };
  } catch {
    const fallback = createInitialData();
    fs.writeFileSync(DB_FILE, JSON.stringify(fallback, null, 2), 'utf-8');
    return fallback;
  }
}

function writeDb(db: RegistryDatabase): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2), 'utf-8');
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '25mb' }));

  // Ensure DB exists at boot
  readDb();

  // API: Health check
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  // API: Dashboard stats
  app.get('/api/stats', (_req, res) => {
    const db = readDb();
    const sortedRecent = [...db.students]
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, 6);

    const deptCounts = new Map<string, number>();
    for (const s of db.students) {
      const dept = (s.department || 'Unassigned').trim();
      deptCounts.set(dept, (deptCounts.get(dept) || 0) + 1);
    }

    const departmentBreakdown = Array.from(deptCounts.entries())
      .map(([department, count]) => ({ department, count }))
      .sort((a, b) => b.count - a.count);

    res.json({
      totalStudents: db.students.length,
      totalGeneratedCards: db.totalGeneratedCards,
      recentStudents: sortedRecent,
      departmentBreakdown,
    });
  });

  // API: List students
  app.get('/api/students', (req, res) => {
    const db = readDb();
    const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
    const department =
      typeof req.query.department === 'string' ? req.query.department.trim() : '';

    let filtered = [...db.students];
    if (department && department !== 'All') {
      filtered = filtered.filter((s) => s.department.toLowerCase() === department.toLowerCase());
    }
    if (q) {
      filtered = filtered.filter(
        (s) =>
          s.studentName.toLowerCase().includes(q) ||
          s.studentId.toLowerCase().includes(q) ||
          s.department.toLowerCase().includes(q) ||
          s.session.toLowerCase().includes(q) ||
          s.phoneNumber.toLowerCase().includes(q)
      );
    }

    filtered.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
    res.json(filtered);
  });

  // API: Create student
  app.post('/api/students', (req, res) => {
    const body = req.body as Partial<StudentRecord>;
    if (!body.studentName?.trim() || !body.studentId?.trim()) {
      res.status(400).json({ error: 'Student Name and Student ID are required.' });
      return;
    }

    const db = readDb();
    const now = new Date().toISOString();
    const studentIdTrimmed = body.studentId.trim();

    const newStudent: StudentRecord = {
      id: `stu-${crypto.randomUUID().slice(0, 8)}`,
      studentName: body.studentName.trim(),
      roleLabel: body.roleLabel?.trim() || 'Student',
      studentId: studentIdTrimmed,
      department: body.department?.trim() || 'CSE',
      session: body.session?.trim() || 'Spring 2025',
      bloodGroup: body.bloodGroup?.trim() || 'O+',
      phoneNumber: body.phoneNumber?.trim() || '',
      validUpto: body.validUpto?.trim() || 'Spring 2029',
      photoUrl: body.photoUrl || '',
      photoCrop: body.photoCrop || { scale: 1, offsetX: 0, offsetY: 0 },
      qrContent:
        body.qrContent?.trim() ||
        formatStudentQrContent(body.studentName, studentIdTrimmed),
      generatedCount: 0,
      createdAt: now,
      updatedAt: now,
    };

    db.students.unshift(newStudent);
    writeDb(db);
    res.status(201).json(newStudent);
  });

  // API: Bulk import students
  app.post('/api/students/bulk', (req, res) => {
    const body = req.body as { students?: Array<Partial<StudentRecord>> };
    if (!Array.isArray(body.students) || body.students.length === 0) {
      res.status(400).json({ error: 'Provide at least one student record to import.' });
      return;
    }

    const db = readDb();
    const now = new Date().toISOString();
    const created: StudentRecord[] = [];

    for (const item of body.students) {
      const studentName = item.studentName?.trim();
      const studentId = item.studentId?.trim();
      if (!studentName || !studentId) continue;

      const existingIdx = db.students.findIndex((s) => s.studentId === studentId);
      const record: StudentRecord = {
        id: existingIdx >= 0 ? db.students[existingIdx].id : `stu-${crypto.randomUUID().slice(0, 8)}`,
        studentName,
        roleLabel: item.roleLabel?.trim() || 'Student',
        studentId,
        department: item.department?.trim() || 'CSE',
        session: item.session?.trim() || 'Spring 2025',
        bloodGroup: item.bloodGroup?.trim() || 'O+',
        phoneNumber: item.phoneNumber?.trim() || '',
        validUpto: item.validUpto?.trim() || 'Spring 2029',
        photoUrl: item.photoUrl || (existingIdx >= 0 ? db.students[existingIdx].photoUrl : ''),
        photoCrop: item.photoCrop || { scale: 1, offsetX: 0, offsetY: 0 },
        qrContent:
          item.qrContent?.trim() || formatStudentQrContent(studentName, studentId),
        generatedCount: existingIdx >= 0 ? db.students[existingIdx].generatedCount : 0,
        lastGeneratedAt: existingIdx >= 0 ? db.students[existingIdx].lastGeneratedAt : undefined,
        createdAt: existingIdx >= 0 ? db.students[existingIdx].createdAt : now,
        updatedAt: now,
      };

      if (existingIdx >= 0) {
        db.students[existingIdx] = record;
      } else {
        db.students.unshift(record);
      }
      created.push(record);
    }

    writeDb(db);
    res.status(201).json({ importedCount: created.length, students: created });
  });

  // API: Update student
  app.put('/api/students/:id', (req, res) => {
    const { id } = req.params;
    const body = req.body as Partial<StudentRecord>;
    const db = readDb();
    const idx = db.students.findIndex((s) => s.id === id);

    if (idx < 0) {
      res.status(404).json({ error: 'Student not found.' });
      return;
    }

    const existing = db.students[idx];
    const nextName =
      body.studentName !== undefined ? body.studentName : existing.studentName;
    const nextId =
      body.studentId !== undefined ? body.studentId : existing.studentId;
    const nameOrIdChanged =
      nextName !== existing.studentName || nextId !== existing.studentId;

    const updated: StudentRecord = {
      ...existing,
      studentName: nextName,
      roleLabel: body.roleLabel !== undefined ? body.roleLabel : existing.roleLabel,
      studentId: nextId,
      department: body.department !== undefined ? body.department : existing.department,
      session: body.session !== undefined ? body.session : existing.session,
      bloodGroup: body.bloodGroup !== undefined ? body.bloodGroup : existing.bloodGroup,
      phoneNumber: body.phoneNumber !== undefined ? body.phoneNumber : existing.phoneNumber,
      validUpto: body.validUpto !== undefined ? body.validUpto : existing.validUpto,
      photoUrl: body.photoUrl !== undefined ? body.photoUrl : existing.photoUrl,
      photoCrop: body.photoCrop !== undefined ? body.photoCrop : existing.photoCrop,
      qrContent: nameOrIdChanged
        ? formatStudentQrContent(nextName, nextId)
        : body.qrContent !== undefined
        ? body.qrContent
        : existing.qrContent,
      updatedAt: new Date().toISOString(),
    };

    db.students[idx] = updated;
    writeDb(db);
    res.json(updated);
  });

  // API: Record generated ID card event
  app.post('/api/students/:id/generated', (req, res) => {
    const { id } = req.params;
    const countIncrement = typeof req.body?.count === 'number' && req.body.count > 0 ? req.body.count : 1;
    const db = readDb();
    const now = new Date().toISOString();

    db.totalGeneratedCards += countIncrement;
    const idx = db.students.findIndex((s) => s.id === id);
    if (idx >= 0) {
      db.students[idx].generatedCount += countIncrement;
      db.students[idx].lastGeneratedAt = now;
      db.students[idx].updatedAt = now;
    }

    writeDb(db);
    res.json({
      totalGeneratedCards: db.totalGeneratedCards,
      student: idx >= 0 ? db.students[idx] : null,
    });
  });

  // API: Increment bulk generation counter
  app.post('/api/stats/bulk-generated', (req, res) => {
    const count = typeof req.body?.count === 'number' && req.body.count > 0 ? req.body.count : 1;
    const db = readDb();
    db.totalGeneratedCards += count;
    writeDb(db);
    res.json({ totalGeneratedCards: db.totalGeneratedCards });
  });

  // API: Delete student
  app.delete('/api/students/:id', (req, res) => {
    const { id } = req.params;
    const db = readDb();
    const initialLen = db.students.length;
    db.students = db.students.filter((s) => s.id !== id);
    if (db.students.length === initialLen) {
      res.status(404).json({ error: 'Student not found.' });
      return;
    }
    writeDb(db);
    res.json({ deleted: true, id });
  });

  // API: Get & Update Template Config
  app.get('/api/template', (_req, res) => {
    const db = readDb();
    res.json(db.template);
  });

  app.put('/api/template', (req, res) => {
    const body = req.body as Partial<TemplateConfig>;
    const db = readDb();
    db.template = { ...db.template, ...body };
    writeDb(db);
    res.json(db.template);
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
