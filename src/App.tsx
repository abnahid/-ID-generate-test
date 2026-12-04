import React, { useCallback, useEffect, useState } from 'react';
import {
  LayoutDashboard,
  CreditCard,
  Users,
  FileSpreadsheet,
  Menu,
  X,
  Plus,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import type { DashboardStats, StudentRecord, TemplateConfig } from './types/student';
import { DEFAULT_TEMPLATE_CONFIG } from './types/student';
import { formatStudentQrContent } from './utils/qrFormat';
import { DashboardOverview } from './components/dashboard/DashboardOverview';
import { IdCardStudio } from './components/studio/IdCardStudio';
import { StudentDirectory } from './components/students/StudentDirectory';
import { BulkImportView } from './components/bulk/BulkImportView';

type AppView = 'dashboard' | 'studio' | 'students' | 'bulk';

interface ToastMessage {
  id: number;
  type: 'success' | 'error';
  message: string;
}

function createBlankDraft(): StudentRecord {
  const now = new Date().toISOString();
  return {
    id: 'draft-new',
    studentName: 'NEW STUDENT NAME',
    roleLabel: 'Student',
    studentId: '2251000001',
    department: 'CSE',
    session: 'Spring 2025',
    bloodGroup: 'O+',
    phoneNumber: '+880 1700 000000',
    validUpto: 'Spring 2029',
    photoUrl: '',
    photoCrop: { scale: 1, offsetX: 0, offsetY: 0 },
    qrContent: formatStudentQrContent('NEW STUDENT NAME', '2251000001'),
    generatedCount: 0,
    createdAt: now,
    updatedAt: now,
  };
}

export default function App() {
  const [view, setView] = useState<AppView>('studio');
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [template, setTemplate] = useState<TemplateConfig>(DEFAULT_TEMPLATE_CONFIG);
  const [stats, setStats] = useState<DashboardStats>({
    totalStudents: 0,
    totalGeneratedCards: 0,
    recentStudents: [],
    departmentBreakdown: [],
  });
  const [isLoading, setIsLoading] = useState(true);

  const [activeStudent, setActiveStudent] = useState<StudentRecord>(createBlankDraft());
  const [isNewDraft, setIsNewDraft] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const notify = useCallback((type: 'success' | 'error', message: string) => {
    const id = Date.now();
    setToast({ id, type, message });
    setTimeout(() => {
      setToast((current) => (current?.id === id ? null : current));
    }, 3600);
  }, []);

  const fetchAllData = useCallback(async () => {
    try {
      const [studentsRes, statsRes, tplRes] = await Promise.all([
        fetch('/api/students'),
        fetch('/api/stats'),
        fetch('/api/template'),
      ]);

      if (studentsRes.ok && statsRes.ok && tplRes.ok) {
        const studentsJson = (await studentsRes.json()) as StudentRecord[];
        const statsJson = (await statsRes.json()) as DashboardStats;
        const tplJson = (await tplRes.json()) as TemplateConfig;

        setStudents(studentsJson);
        setStats(statsJson);
        setTemplate(tplJson);

        setActiveStudent((prev) => {
          if (prev.id === 'draft-new' && studentsJson.length > 0) {
            setIsNewDraft(false);
            return studentsJson[0];
          }
          return prev;
        });
      }
    } catch (err) {
      console.error(err);
      notify('error', 'Failed to connect to registry API.');
    } finally {
      setIsLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    fetchAllData();
  }, [fetchAllData]);

  const handleSaveStudent = async (
    student: StudentRecord,
    isNew: boolean
  ): Promise<StudentRecord | null> => {
    try {
      const url = isNew ? '/api/students' : `/api/students/${student.id}`;
      const method = isNew ? 'POST' : 'PUT';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(student),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        notify('error', err.error || 'Could not save student.');
        return null;
      }

      const saved = (await res.json()) as StudentRecord;
      await fetchAllData();
      setActiveStudent(saved);
      setIsNewDraft(false);
      notify('success', isNew ? 'Student added to registry.' : 'Student record updated.');
      return saved;
    } catch {
      notify('error', 'Network error while saving student.');
      return null;
    }
  };

  const handleDeleteStudent = async (id: string) => {
    try {
      const res = await fetch(`/api/students/${id}`, { method: 'DELETE' });
      if (!res.ok) {
        notify('error', 'Could not delete student.');
        return;
      }
      await fetchAllData();
      if (activeStudent.id === id) {
        setIsNewDraft(true);
        setActiveStudent(createBlankDraft());
      }
      notify('success', 'Student removed from registry.');
    } catch {
      notify('error', 'Failed to delete student.');
    }
  };

  const handleBulkSaveStudents = async (
    batch: Array<Partial<StudentRecord>>
  ): Promise<StudentRecord[]> => {
    try {
      const res = await fetch('/api/students/bulk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ students: batch }),
      });
      if (!res.ok) {
        notify('error', 'Bulk import failed.');
        return [];
      }
      const data = await res.json();
      await fetchAllData();
      notify('success', `Saved ${data.importedCount} students to registry.`);
      return data.students || [];
    } catch {
      notify('error', 'Network error during bulk import.');
      return [];
    }
  };

  const handleSaveTemplate = async (nextTemplate: TemplateConfig) => {
    setTemplate(nextTemplate);
    try {
      const res = await fetch('/api/template', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(nextTemplate),
      });
      if (res.ok) {
        const saved = (await res.json()) as TemplateConfig;
        setTemplate(saved);
        notify('success', 'Template configuration saved.');
      }
    } catch {
      notify('error', 'Could not persist template configuration.');
    }
  };

  const handleRecordGenerated = async (studentId: string) => {
    try {
      await fetch(`/api/students/${studentId}/generated`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ count: 1 }),
      });
      await fetchAllData();
    } catch {
      // Non-blocking counter update
    }
  };

  const handleRecordBulkGenerated = async (count: number) => {
    try {
      await fetch('/api/stats/bulk-generated', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ count }),
      });
      await fetchAllData();
    } catch {
      // Non-blocking counter update
    }
  };

  const openStudioWithStudent = (student: StudentRecord) => {
    setActiveStudent(student);
    setIsNewDraft(false);
    setView('studio');
    setSidebarOpen(false);
  };

  const startNewCard = () => {
    setActiveStudent(createBlankDraft());
    setIsNewDraft(true);
    setView('studio');
    setSidebarOpen(false);
  };

  const navItems: Array<{ id: AppView; label: string; icon: React.ReactNode }> = [
    {
      id: 'dashboard',
      label: 'Dashboard',
      icon: <LayoutDashboard className="w-4 h-4" />,
    },
    {
      id: 'studio',
      label: 'ID Card Generator',
      icon: <CreditCard className="w-4 h-4" />,
    },
    {
      id: 'students',
      label: 'Student Directory',
      icon: <Users className="w-4 h-4" />,
    },
    {
      id: 'bulk',
      label: 'Bulk Generation',
      icon: <FileSpreadsheet className="w-4 h-4" />,
    },
  ];

  const breadcrumbTitle: Record<AppView, string> = {
    dashboard: 'Overview / Operations',
    studio: 'ID Card Studio / Live Editor',
    students: 'Registry / Student Directory',
    bulk: 'Batch / Bulk Import & Export',
  };

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          onClick={() => setSidebarOpen(false)}
          className="no-print fixed inset-0 z-40 bg-slate-900/35 lg:hidden"
        />
      )}

      {/* Left Sidebar Navigation */}
      <aside
        className={`no-print fixed lg:static inset-y-0 left-0 z-50 w-[240px] shrink-0 bg-white border-r border-slate-200 flex flex-col transition-transform duration-200 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="h-16 px-5 border-b border-slate-200 flex items-center justify-between">
          <button
            type="button"
            onClick={() => setView('dashboard')}
            className="text-base font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Uttara ID Studio
          </button>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden p-1 text-slate-500 hover:text-slate-900"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1">
          {navItems.map((item) => {
            const active = view === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setView(item.id);
                  setSidebarOpen(false);
                }}
                className={`w-full flex items-center gap-2.5 px-3 py-2.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[#0044B8]/8 text-[#0044B8] font-semibold'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/70'
                }`}
              >
                {item.icon}
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 text-xs text-slate-500">
          <p className="font-medium text-slate-700 truncate">
            {template.institutionNameLine1} {template.institutionNameLine2}
          </p>
          <p className="mt-0.5 font-mono-tabular text-[11px]">
            {template.cardWidthMm} × {template.cardHeightMm} mm · {stats.totalStudents} students
          </p>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar */}
        <header className="no-print h-16 bg-white border-b border-slate-200 px-5 lg:px-6 flex items-center justify-between gap-6 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open navigation"
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 rounded-lg"
            >
              <Menu className="w-4 h-4" />
            </button>
            <span className="text-xs font-medium text-slate-500 truncate">
              {breadcrumbTitle[view]}
            </span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={startNewCard}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0044B8] hover:bg-[#003594] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              New ID Card
            </button>
          </div>
        </header>

        {/* Active View Viewport */}
        <main className="flex-1 min-h-0">
          {view === 'dashboard' && (
            <DashboardOverview
              stats={stats}
              template={template}
              isLoading={isLoading}
              onOpenStudioWithStudent={openStudioWithStudent}
              onStartNewCard={startNewCard}
              onNavigate={setView}
            />
          )}

          {view === 'studio' && (
            <IdCardStudio
              students={students}
              activeStudent={activeStudent}
              isNewDraft={isNewDraft}
              template={template}
              onChangeDraft={setActiveStudent}
              onSelectStudent={(s) => {
                setActiveStudent(s);
                setIsNewDraft(false);
              }}
              onStartNewDraft={startNewCard}
              onSaveStudent={handleSaveStudent}
              onSaveTemplate={handleSaveTemplate}
              onRecordGenerated={handleRecordGenerated}
              onNotify={notify}
            />
          )}

          {view === 'students' && (
            <StudentDirectory
              students={students}
              template={template}
              isLoading={isLoading}
              onOpenStudio={openStudioWithStudent}
              onSaveStudent={handleSaveStudent}
              onDeleteStudent={handleDeleteStudent}
              onNotify={notify}
            />
          )}

          {view === 'bulk' && (
            <BulkImportView
              template={template}
              onBulkSaveStudents={handleBulkSaveStudents}
              onRecordBulkGenerated={handleRecordBulkGenerated}
              onNotify={notify}
            />
          )}
        </main>
      </div>

      {/* Accessible Toast Notification */}
      {toast && (
        <div
          role="status"
          className={`no-print fixed bottom-5 right-5 z-50 flex items-center gap-2.5 px-4 py-3 rounded-lg border shadow-lg text-xs font-medium ${
            toast.type === 'success'
              ? 'bg-white border-emerald-200 text-slate-900'
              : 'bg-white border-red-200 text-red-700'
          }`}
        >
          {toast.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
          )}
          <span>{toast.message}</span>
        </div>
      )}
    </div>
  );
}
