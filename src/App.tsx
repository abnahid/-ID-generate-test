import React, { useCallback, useEffect, useRef, useState } from 'react';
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
  LogOut,
  FileText,
} from 'lucide-react';
import type { DashboardStats, StudentRecord, TemplateConfig } from './types/student';
import { DEFAULT_TEMPLATE_CONFIG } from './types/student';
import { formatStudentQrContent } from './utils/qrFormat';
import { DashboardOverview } from './components/dashboard/DashboardOverview';
import { IdCardStudio } from './components/studio/IdCardStudio';
import { StudentDirectory } from './components/students/StudentDirectory';
import { BulkImportView } from './components/bulk/BulkImportView';
import { AdminAuthPanel, type ClientAuthStatus } from './components/auth/AdminAuthPanel';
import { VisaUndertakingView } from './components/visa/VisaUndertakingView';

type AppView = 'dashboard' | 'studio' | 'students' | 'bulk' | 'visa';

interface ToastMessage {
  id: number;
  type: 'success' | 'error';
  message: string;
}

function createBlankDraft(): StudentRecord {
  const now = new Date().toISOString();
  return {
    id: 'draft-new',
    studentName: '',
    roleLabel: 'Student',
    studentId: '',
    department: 'CSE',
    session: 'Spring 2025',
    bloodGroup: 'O+',
    phoneNumber: '',
    validUpto: 'Spring 2029',
    photoUrl: '',
    photoCrop: { scale: 1, offsetX: 0, offsetY: 0 },
    qrContent: formatStudentQrContent('', ''),
    generatedCount: 0,
    createdAt: now,
    updatedAt: now,
  };
}

export default function App() {
  const [view, setView] = useState<AppView>('studio');
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [authToken, setAuthToken] = useState<string | null>(null);
  const authTokenRef = useRef<string | null>(null);
  const authEpochRef = useRef(0);
  const [authStatus, setAuthStatus] = useState<ClientAuthStatus | null>(null);
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);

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

  const checkAuthStatus = useCallback(async (tokenOverride?: string | null) => {
    const requestEpoch = authEpochRef.current;
    setIsCheckingAuth(true);
    const activeToken =
      tokenOverride !== undefined ? tokenOverride : authTokenRef.current;
    try {
      const res = await fetch('/api/auth/status', {
        headers: activeToken ? { Authorization: `Bearer ${activeToken}` } : undefined,
      });
      if (requestEpoch !== authEpochRef.current) {
        return;
      }
      if (res.ok) {
        const statusJson = (await res.json()) as ClientAuthStatus;
        setAuthStatus(statusJson);
        if (!statusJson.authenticated && activeToken) {
          authTokenRef.current = null;
          setAuthToken(null);
        }
      } else {
        setAuthStatus({
          databaseConfigured: false,
          schemaReady: false,
          requiresSetup: false,
          envPasscodeConfigured: false,
          authenticated: false,
          admin: null,
          error: 'Could not reach API server.',
        });
      }
    } catch {
      if (requestEpoch !== authEpochRef.current) {
        return;
      }
      setAuthStatus({
        databaseConfigured: false,
        schemaReady: false,
        requiresSetup: false,
        envPasscodeConfigured: false,
        authenticated: false,
        admin: null,
        error: 'Unable to reach backend API.',
      });
    } finally {
      if (requestEpoch === authEpochRef.current) {
        setIsCheckingAuth(false);
      }
    }
  }, []);

  const authFetch = useCallback(async (input: string, init: RequestInit = {}): Promise<Response> => {
    const headers = new Headers(init.headers);
    const activeToken = authTokenRef.current;
    if (activeToken) {
      headers.set('Authorization', `Bearer ${activeToken}`);
    }
    const res = await fetch(input, { ...init, headers });
    if (res.status === 401 && activeToken) {
      const errBody = await res.clone().json().catch(() => ({}));
      authEpochRef.current += 1;
      authTokenRef.current = null;
      setAuthToken(null);
      setSessionNotice(
        errBody?.error || 'Your admin session could not be verified. Please sign in again.'
      );
      setAuthStatus((prev) => (prev ? { ...prev, authenticated: false, admin: null } : prev));
    }
    return res;
  }, []);

  const fetchAllData = useCallback(async () => {
    if (!authTokenRef.current) {
      setIsLoading(false);
      return;
    }

    try {
      const [studentsRes, statsRes, tplRes] = await Promise.all([
        authFetch('/api/students'),
        authFetch('/api/stats'),
        authFetch('/api/template'),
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
  }, [authFetch, notify]);

  useEffect(() => {
    void checkAuthStatus(null);
  }, [checkAuthStatus]);

  useEffect(() => {
    if (authToken && authStatus?.authenticated) {
      setIsLoading(true);
      void fetchAllData();
    }
  }, [authToken, authStatus?.authenticated, fetchAllData]);

  const handleAuthenticated = (
    token: string,
    admin: NonNullable<ClientAuthStatus['admin']>
  ) => {
    authEpochRef.current += 1;
    authTokenRef.current = token;
    setSessionNotice(null);
    setAuthToken(token);
    setAuthStatus((prev) =>
      prev
        ? { ...prev, authenticated: true, requiresSetup: false, admin }
        : {
            databaseConfigured: true,
            schemaReady: true,
            requiresSetup: false,
            envPasscodeConfigured: false,
            authenticated: true,
            admin,
          }
    );
  };

  const handleSignOut = async () => {
    try {
      if (authTokenRef.current) {
        await authFetch('/api/auth/logout', { method: 'POST' });
      }
    } catch {
      // Ignore logout network errors
    } finally {
      authEpochRef.current += 1;
      authTokenRef.current = null;
      setSessionNotice(null);
      setAuthToken(null);
      setStudents([]);
      setActiveStudent(createBlankDraft());
      setIsNewDraft(false);
      await checkAuthStatus(null);
    }
  };

  const handleSaveStudent = async (
    student: StudentRecord,
    isNew: boolean
  ): Promise<StudentRecord | null> => {
    try {
      const url = isNew ? '/api/students' : `/api/students/${student.id}`;
      const method = isNew ? 'POST' : 'PUT';
      const res = await authFetch(url, {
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
      const res = await authFetch(`/api/students/${id}`, { method: 'DELETE' });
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
      const res = await authFetch('/api/students/bulk', {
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
      const res = await authFetch('/api/template', {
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
      await authFetch(`/api/students/${studentId}/generated`, {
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
      await authFetch('/api/stats/bulk-generated', {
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
    {
      id: 'visa',
      label: 'Visa Undertaking',
      icon: <FileText className="w-4 h-4" />,
    },
  ];

  const breadcrumbTitle: Record<AppView, string> = {
    dashboard: 'Overview / Operations',
    studio: 'ID Card Studio / Live Editor',
    students: 'Registry / Student Directory',
    bulk: 'Batch / Bulk Import & Export',
    visa: 'Documents / Visa Undertaking Form',
  };

  if (!authStatus) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center text-xs text-slate-500">
        Connecting to registry...
      </div>
    );
  }

  if (!authStatus.authenticated || !authToken) {
    return (
      <AdminAuthPanel
        authStatus={authStatus}
        isChecking={isCheckingAuth}
        sessionNotice={sessionNotice}
        onRetryCheck={() => checkAuthStatus()}
        onAuthenticated={handleAuthenticated}
      />
    );
  }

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

        <div className="p-4 border-t border-slate-200 text-xs text-slate-500 space-y-2.5">
          <div>
            <p className="font-medium text-slate-700 truncate">
              {template.institutionNameLine1} {template.institutionNameLine2}
            </p>
            <p className="mt-0.5 font-mono-tabular text-[11px]">
              {template.cardWidthMm} × {template.cardHeightMm} mm · {stats.totalStudents} students
            </p>
          </div>
          {authStatus.admin && (
            <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="font-medium text-slate-700 truncate">{authStatus.admin.name}</p>
                <p className="text-[11px] text-slate-400 truncate">{authStatus.admin.email}</p>
              </div>
              <button
                type="button"
                onClick={handleSignOut}
                title="Sign out"
                className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-md transition-colors shrink-0 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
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

          {view === 'visa' && (
            <VisaUndertakingView students={students} onNotify={notify} />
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
