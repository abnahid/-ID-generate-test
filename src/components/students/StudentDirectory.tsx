import React, { useMemo, useRef, useState } from 'react';
import {
  Search,
  Plus,
  Pencil,
  Trash2,
  Eye,
  CreditCard,
  Upload,
  X,
} from 'lucide-react';
import type { StudentRecord, TemplateConfig } from '../../types/student';
import { formatStudentQrContent } from '../../utils/qrFormat';
import { StudentIdCard } from '../card/StudentIdCard';

interface StudentDirectoryProps {
  students: StudentRecord[];
  template: TemplateConfig;
  isLoading: boolean;
  onOpenStudio: (student: StudentRecord) => void;
  onSaveStudent: (student: StudentRecord, isNew: boolean) => Promise<StudentRecord | null>;
  onDeleteStudent: (id: string) => Promise<void>;
  onNotify: (type: 'success' | 'error', message: string) => void;
}

function emptyStudentForm(): StudentRecord {
  const now = new Date().toISOString();
  return {
    id: '',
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

export const StudentDirectory: React.FC<StudentDirectoryProps> = ({
  students,
  template,
  isLoading,
  onOpenStudio,
  onSaveStudent,
  onDeleteStudent,
  onNotify,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('All');
  const [modalStudent, setModalStudent] = useState<StudentRecord | null>(null);
  const [isNewModal, setIsNewModal] = useState(false);
  const [viewingStudent, setViewingStudent] = useState<StudentRecord | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const departments = useMemo(() => {
    const set = new Set<string>();
    students.forEach((s) => {
      if (s.department.trim()) set.add(s.department.trim());
    });
    return ['All', ...Array.from(set).sort()];
  }, [students]);

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return students.filter((s) => {
      const matchesDept =
        departmentFilter === 'All' ||
        s.department.toLowerCase() === departmentFilter.toLowerCase();
      if (!matchesDept) return false;
      if (!q) return true;
      return (
        s.studentName.toLowerCase().includes(q) ||
        s.studentId.toLowerCase().includes(q) ||
        s.department.toLowerCase().includes(q) ||
        s.session.toLowerCase().includes(q) ||
        s.phoneNumber.toLowerCase().includes(q)
      );
    });
  }, [students, searchQuery, departmentFilter]);

  const handlePhotoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !modalStudent) return;
    const validTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    if (!validTypes.includes(file.type)) {
      onNotify('error', 'Please upload a JPG, JPEG, PNG, or WEBP image.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setModalStudent({
          ...modalStudent,
          photoUrl: reader.result,
          photoCrop: { scale: 1, offsetX: 0, offsetY: 0 },
        });
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleModalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modalStudent) return;
    if (!modalStudent.studentName.trim() || !modalStudent.studentId.trim()) {
      onNotify('error', 'Student Name and Student ID are required.');
      return;
    }
    setIsSaving(true);
    try {
      const saved = await onSaveStudent(modalStudent, isNewModal);
      if (saved) {
        setModalStudent(null);
      }
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="p-6 lg:p-8 max-w-[1360px] mx-auto space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-200">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Student Registry
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Manage student profiles, portrait photos, and generate ID cards
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setIsNewModal(true);
            setModalStudent(emptyStudentForm());
          }}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0044B8] hover:bg-[#003594] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          Add Student
        </button>
      </div>

      {/* Search & Department Filter Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="relative w-full md:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by name, ID, department..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0044B8]/20 focus:border-[#0044B8]"
          />
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
          {departments.map((dept) => (
            <button
              key={dept}
              type="button"
              onClick={() => setDepartmentFilter(dept)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                departmentFilter === dept
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {dept}
            </button>
          ))}
        </div>
      </div>

      {/* Students Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {isLoading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-12 bg-slate-100 rounded-lg animate-pulse" />
            ))}
          </div>
        ) : filteredStudents.length === 0 ? (
          <div className="p-12 text-center">
            <p className="text-sm font-semibold text-slate-900">
              No matching student records
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Adjust your search filter or register a new student.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setDepartmentFilter('All');
              }}
              className="mt-4 px-3.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
            >
              Clear Filters
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-medium text-slate-500 bg-slate-50/70">
                  <th className="py-3 px-5">Student Name</th>
                  <th className="py-3 px-3">Student ID</th>
                  <th className="py-3 px-3">Department</th>
                  <th className="py-3 px-3">Session</th>
                  <th className="py-3 px-3">Blood Group</th>
                  <th className="py-3 px-3">Valid Upto</th>
                  <th className="py-3 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredStudents.map((student) => (
                  <tr key={student.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 px-5">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-full border border-slate-200 bg-slate-100 overflow-hidden shrink-0 flex items-center justify-center text-xs font-semibold text-slate-600">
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
                          <p className="text-xs font-semibold text-slate-900">
                            {student.studentName}
                          </p>
                          <p className="text-[11px] text-slate-500 font-mono-tabular">
                            {student.phoneNumber || 'No phone on file'}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-3 font-mono-tabular text-xs font-medium text-slate-800">
                      {student.studentId}
                    </td>
                    <td className="py-3 px-3 text-xs text-slate-700">
                      {student.department}
                    </td>
                    <td className="py-3 px-3 text-xs text-slate-600">
                      {student.session}
                    </td>
                    <td className="py-3 px-3 text-xs font-medium text-slate-700">
                      {student.bloodGroup}
                    </td>
                    <td className="py-3 px-3 text-xs text-slate-600">
                      {student.validUpto}
                    </td>
                    <td className="py-3 px-5">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => onOpenStudio(student)}
                          title="Open in ID Card Studio"
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#0044B8] hover:bg-[#0044B8]/8 rounded-md transition-colors whitespace-nowrap cursor-pointer"
                        >
                          <CreditCard className="w-3.5 h-3.5" />
                          ID Card
                        </button>
                        <button
                          type="button"
                          onClick={() => setViewingStudent(student)}
                          aria-label={`View details for ${student.studentName}`}
                          className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setIsNewModal(false);
                            setModalStudent({ ...student });
                          }}
                          aria-label={`Edit ${student.studentName}`}
                          className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        {deletingId === student.id ? (
                          <button
                            type="button"
                            onClick={async () => {
                              await onDeleteStudent(student.id);
                              setDeletingId(null);
                            }}
                            className="px-2 py-1 text-[11px] font-semibold text-white bg-red-600 hover:bg-red-700 rounded-md cursor-pointer whitespace-nowrap"
                          >
                            Confirm
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setDeletingId(student.id)}
                            aria-label={`Delete ${student.studentName}`}
                            className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add / Edit Student Modal */}
      {modalStudent && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg shadow-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">
                {isNewModal ? 'Add New Student' : 'Edit Student Record'}
              </h2>
              <button
                type="button"
                onClick={() => setModalStudent(null)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleModalSubmit} className="p-5 space-y-4">
              {/* Photo Upload */}
              <div className="flex items-center gap-4">
                <div className="w-16 h-16 rounded-full border-2 border-[#004EC4] bg-slate-100 overflow-hidden shrink-0 flex items-center justify-center text-xs font-semibold text-slate-500">
                  {modalStudent.photoUrl ? (
                    <img
                      src={modalStudent.photoUrl}
                      alt="Student"
                      className="w-full h-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    'Photo'
                  )}
                </div>
                <div>
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    Upload Student Photo
                  </button>
                  <p className="text-[11px] text-slate-500 mt-1">
                    JPG, JPEG, PNG or WEBP · Automatically cropped to card frame
                  </p>
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/jpeg,image/jpg,image/png,image/webp"
                    onChange={handlePhotoSelect}
                    className="hidden"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Student Name *
                </label>
                <input
                  type="text"
                  required
                  value={modalStudent.studentName}
                  onChange={(e) => {
                    const nextName = e.target.value;
                    setModalStudent({
                      ...modalStudent,
                      studentName: nextName,
                      qrContent: formatStudentQrContent(nextName, modalStudent.studentId),
                    });
                  }}
                  placeholder="Your Name"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Student ID *
                  </label>
                  <input
                    type="text"
                    required
                    value={modalStudent.studentId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setModalStudent({
                        ...modalStudent,
                        studentId: nextId,
                        qrContent: formatStudentQrContent(modalStudent.studentName, nextId),
                      });
                    }}
                    placeholder="Your ID (e.g. 2251010001)"
                    className="w-full px-3 py-2 text-sm font-mono-tabular border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Department
                  </label>
                  <input
                    type="text"
                    value={modalStudent.department}
                    onChange={(e) =>
                      setModalStudent({ ...modalStudent, department: e.target.value })
                    }
                    placeholder="CSE"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Session
                  </label>
                  <input
                    type="text"
                    value={modalStudent.session}
                    onChange={(e) =>
                      setModalStudent({ ...modalStudent, session: e.target.value })
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Blood Group
                  </label>
                  <select
                    value={modalStudent.bloodGroup}
                    onChange={(e) =>
                      setModalStudent({ ...modalStudent, bloodGroup: e.target.value })
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    {['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'].map((bg) => (
                      <option key={bg} value={bg}>
                        {bg}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Valid Upto
                  </label>
                  <input
                    type="text"
                    value={modalStudent.validUpto}
                    onChange={(e) =>
                      setModalStudent({ ...modalStudent, validUpto: e.target.value })
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Phone Number
                </label>
                <input
                  type="text"
                  value={modalStudent.phoneNumber}
                  onChange={(e) =>
                    setModalStudent({ ...modalStudent, phoneNumber: e.target.value })
                  }
                  placeholder="+880 1711 245890"
                  className="w-full px-3 py-2 text-sm font-mono-tabular border border-slate-200 rounded-lg"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setModalStudent(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#0044B8] hover:bg-[#003594] disabled:opacity-60 rounded-lg cursor-pointer"
                >
                  {isSaving ? 'Saving...' : isNewModal ? 'Create Student' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* View Student Details & Quick Card Preview Modal */}
      {viewingStudent && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl shadow-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  {viewingStudent.studentName}
                </h2>
                <p className="text-xs text-slate-500 font-mono-tabular">
                  ID: {viewingStudent.studentId} · {viewingStudent.department}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setViewingStudent(null)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 preview-stage-grid flex flex-wrap items-center justify-center gap-6">
              <div style={{ zoom: 0.62 }} className="rounded-[18px] shadow-lg">
                <StudentIdCard student={viewingStudent} template={template} side="front" />
              </div>
              <div style={{ zoom: 0.62 }} className="rounded-[18px] shadow-lg">
                <StudentIdCard student={viewingStudent} template={template} side="back" />
              </div>
            </div>

            <div className="px-5 py-3.5 border-t border-slate-200 bg-white flex items-center justify-between">
              <span className="text-xs text-slate-500">
                Session: {viewingStudent.session} · Blood: {viewingStudent.bloodGroup} ·
                Phone: {viewingStudent.phoneNumber || 'N/A'}
              </span>
              <button
                type="button"
                onClick={() => {
                  const target = viewingStudent;
                  setViewingStudent(null);
                  onOpenStudio(target);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0044B8] hover:bg-[#003594] rounded-lg cursor-pointer"
              >
                <CreditCard className="w-3.5 h-3.5" />
                Edit & Export in Studio
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
