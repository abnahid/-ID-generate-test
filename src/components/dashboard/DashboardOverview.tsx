import React from 'react';
import {
  ArrowRight,
  CreditCard,
  FileSpreadsheet,
  Plus,
  Users,
  Building2,
} from 'lucide-react';
import type { DashboardStats, StudentRecord, TemplateConfig } from '../../types/student';
import { StudentIdCard } from '../card/StudentIdCard';

interface DashboardOverviewProps {
  stats: DashboardStats;
  template: TemplateConfig;
  isLoading: boolean;
  onOpenStudioWithStudent: (student: StudentRecord) => void;
  onStartNewCard: () => void;
  onNavigate: (view: 'dashboard' | 'studio' | 'students' | 'bulk') => void;
}

export const DashboardOverview: React.FC<DashboardOverviewProps> = ({
  stats,
  template,
  isLoading,
  onOpenStudioWithStudent,
  onStartNewCard,
  onNavigate,
}) => {
  const featuredStudent = stats.recentStudents[0];

  return (
    <div className="p-6 lg:p-8 max-w-[1360px] mx-auto space-y-6">
      {/* Top Action Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-200">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Student ID Operations
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            {template.institutionNameLine1} {template.institutionNameLine2} ·{' '}
            {template.cardWidthMm} × {template.cardHeightMm} mm CR80 Reference Template
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('bulk')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Bulk Import
          </button>
          <button
            type="button"
            onClick={onStartNewCard}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0044B8] hover:bg-[#003594] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Quick Generate ID Card
          </button>
        </div>
      </div>

      {/* KPI Metrics Strip */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex items-start justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">Total Students</p>
            <p className="text-3xl font-bold text-slate-900 tabular-nums mt-2">
              {isLoading ? '—' : stats.totalStudents}
            </p>
            <p className="text-xs text-slate-500 mt-1.5">
              Active directory records
            </p>
          </div>
          <div className="p-2.5 rounded-lg bg-slate-100 text-slate-700">
            <Users className="w-4 h-4" />
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 flex items-start justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">
              Total Generated ID Cards
            </p>
            <p className="text-3xl font-bold text-slate-900 tabular-nums mt-2">
              {isLoading ? '—' : stats.totalGeneratedCards}
            </p>
            <p className="text-xs text-slate-500 mt-1.5">
              PNG, PDF & print exports
            </p>
          </div>
          <div className="p-2.5 rounded-lg bg-[#0044B8]/10 text-[#0044B8]">
            <CreditCard className="w-4 h-4" />
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 flex items-start justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">
              Departments Covered
            </p>
            <p className="text-3xl font-bold text-slate-900 tabular-nums mt-2">
              {isLoading ? '—' : stats.departmentBreakdown.length}
            </p>
            <p className="text-xs text-slate-500 mt-1.5 truncate max-w-[220px]">
              {stats.departmentBreakdown
                .slice(0, 3)
                .map((d) => `${d.department} (${d.count})`)
                .join(' · ') || 'No departments yet'}
            </p>
          </div>
          <div className="p-2.5 rounded-lg bg-slate-100 text-slate-700">
            <Building2 className="w-4 h-4" />
          </div>
        </div>
      </div>

      {/* Main Content Split: Recently Added Students + Active Reference Card Preview */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Recently Added Students Table */}
        <div className="xl:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Recently Added Students
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Select any student to edit details or export their ID card
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('students')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#0044B8] hover:text-[#003594] cursor-pointer whitespace-nowrap"
            >
              View Directory
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {isLoading ? (
            <div className="p-6 space-y-3">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-11 bg-slate-100 rounded-lg animate-pulse" />
              ))}
            </div>
          ) : stats.recentStudents.length === 0 ? (
            <div className="p-10 text-center">
              <p className="text-sm font-medium text-slate-900">No students added yet</p>
              <p className="text-xs text-slate-500 mt-1">
                Add your first student or start a quick card draft in the studio.
              </p>
              <button
                type="button"
                onClick={onStartNewCard}
                className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0044B8] rounded-lg cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Create First ID Card
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-medium text-slate-500 bg-slate-50/70">
                    <th className="py-2.5 px-5">Student</th>
                    <th className="py-2.5 px-3">Student ID</th>
                    <th className="py-2.5 px-3">Program & Blood</th>
                    <th className="py-2.5 px-3 text-right">Exports</th>
                    <th className="py-2.5 px-5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {stats.recentStudents.map((student) => (
                    <tr
                      key={student.id}
                      className="hover:bg-slate-50/80 transition-colors"
                    >
                      <td className="py-3 px-5">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-8 h-8 rounded-full border border-slate-200 bg-slate-100 overflow-hidden shrink-0 flex items-center justify-center text-xs font-semibold text-slate-600">
                            {student.photoUrl ? (
                              <img
                                src={student.photoUrl}
                                alt={student.studentName}
                                className="w-full h-full object-cover"
                                referrerPolicy="no-referrer"
                              />
                            ) : (
                              student.studentName.slice(0, 2).toUpperCase()
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-slate-900 truncate max-w-[180px]">
                              {student.studentName}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              Valid Upto {student.validUpto}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-3 font-mono-tabular text-xs text-slate-700">
                        {student.studentId}
                      </td>
                      <td className="py-3 px-3 text-xs text-slate-600">
                        {student.department} · {student.session} · {student.bloodGroup}
                      </td>
                      <td className="py-3 px-3 text-right font-mono-tabular text-xs text-slate-600">
                        {student.generatedCount}
                      </td>
                      <td className="py-3 px-5 text-right">
                        <button
                          type="button"
                          onClick={() => onOpenStudioWithStudent(student)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#0044B8] hover:bg-[#0044B8]/8 rounded-md transition-colors whitespace-nowrap cursor-pointer"
                        >
                          Open Studio
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Active Reference Template Showcase */}
        <div className="xl:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Active Institutional Template
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Live preview · Double-sided CR80 layout
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                featuredStudent
                  ? onOpenStudioWithStudent(featuredStudent)
                  : onStartNewCard()
              }
              className="text-xs font-medium text-[#0044B8] hover:text-[#003594] cursor-pointer whitespace-nowrap"
            >
              Customize
            </button>
          </div>

          <div className="p-5 preview-stage-grid flex items-center justify-center gap-4 overflow-hidden min-h-[320px]">
            {featuredStudent ? (
              <div className="flex items-center justify-center gap-4">
                <div
                  style={{ zoom: 0.5 }}
                  className="rounded-[18px] shadow-md ring-1 ring-slate-900/5"
                >
                  <StudentIdCard
                    student={featuredStudent}
                    template={template}
                    side="front"
                  />
                </div>
                <div
                  style={{ zoom: 0.5 }}
                  className="rounded-[18px] shadow-md ring-1 ring-slate-900/5"
                >
                  <StudentIdCard
                    student={featuredStudent}
                    template={template}
                    side="back"
                  />
                </div>
              </div>
            ) : (
              <p className="text-xs text-slate-500">
                Add a student to preview the live template.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
