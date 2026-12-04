import React, { useRef, useState } from 'react';
import {
  Upload,
  FileSpreadsheet,
  Images,
  Download,
  FileText,
  CheckCircle2,
  Save,
} from 'lucide-react';
import type { StudentRecord, TemplateConfig } from '../../types/student';
import { formatStudentQrContent } from '../../utils/qrFormat';
import { StudentIdCard } from '../card/StudentIdCard';
import {
  captureCardPng,
  downloadBulkCombinedPdf,
  downloadBulkZip,
  triggerDownload,
  type BulkCapturedCard,
} from '../../utils/exportCard';

interface BulkImportViewProps {
  template: TemplateConfig;
  onBulkSaveStudents: (students: Array<Partial<StudentRecord>>) => Promise<StudentRecord[]>;
  onRecordBulkGenerated: (count: number) => Promise<void>;
  onNotify: (type: 'success' | 'error', message: string) => void;
}

interface DraftBulkStudent {
  tempId: string;
  studentName: string;
  studentId: string;
  department: string;
  session: string;
  bloodGroup: string;
  phoneNumber: string;
  validUpto: string;
  photoUrl: string;
  photoFilename?: string;
}

const SAMPLE_CSV = `studentName,studentId,department,session,bloodGroup,phoneNumber,validUpto
FARHAN SADIK AHMED,2241171401,CSE,Spring 2025,B+,+880 1712 110022,Spring 2029
TASNIA TABASSUM MIM,2241180520,BBA,Spring 2025,A+,+880 1814 334455,Spring 2029
MAHMUDUL HASAN RAFI,2241150819,EEE,Spring 2025,O+,+880 1911 887766,Spring 2029`;

function parseCsvText(csvText: string): DraftBulkStudent[] {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];

  const splitRow = (row: string) => {
    const result: string[] = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < row.length; i++) {
      const ch = row[i];
      if (ch === '"') {
        inQuotes = !inQuotes;
      } else if (ch === ',' && !inQuotes) {
        result.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    result.push(cur.trim());
    return result;
  };

  const headers = splitRow(lines[0]).map((h) => h.toLowerCase().replace(/\s+/g, ''));
  const col = (names: string[]) => headers.findIndex((h) => names.includes(h));

  const idxName = col(['studentname', 'name', 'fullname']);
  const idxId = col(['studentid', 'id', 'roll']);
  const idxDept = col(['department', 'dept', 'program']);
  const idxSession = col(['session', 'semester', 'batch']);
  const idxBlood = col(['bloodgroup', 'blood']);
  const idxPhone = col(['phonenumber', 'phone', 'mobile']);
  const idxValid = col(['validupto', 'validity', 'expires']);

  const parsed: DraftBulkStudent[] = [];
  for (let i = 1; i < lines.length; i++) {
    const cells = splitRow(lines[i]);
    const studentName = idxName >= 0 ? cells[idxName] || '' : cells[0] || '';
    const studentId = idxId >= 0 ? cells[idxId] || '' : cells[1] || '';
    if (!studentName || !studentId) continue;

    parsed.push({
      tempId: `bulk-${i}-${studentId}`,
      studentName,
      studentId,
      department: (idxDept >= 0 ? cells[idxDept] : cells[2]) || 'CSE',
      session: (idxSession >= 0 ? cells[idxSession] : cells[3]) || 'Spring 2025',
      bloodGroup: (idxBlood >= 0 ? cells[idxBlood] : cells[4]) || 'O+',
      phoneNumber: (idxPhone >= 0 ? cells[idxPhone] : cells[5]) || '',
      validUpto: (idxValid >= 0 ? cells[idxValid] : cells[6]) || 'Spring 2029',
      photoUrl: '',
    });
  }
  return parsed;
}

export const BulkImportView: React.FC<BulkImportViewProps> = ({
  template,
  onBulkSaveStudents,
  onRecordBulkGenerated,
  onNotify,
}) => {
  const [rows, setRows] = useState<DraftBulkStudent[]>([]);
  const [activeRenderIndex, setActiveRenderIndex] = useState<number | null>(null);
  const [progressText, setProgressText] = useState<string>('');
  const [isExporting, setIsExporting] = useState(false);

  const csvInputRef = useRef<HTMLInputElement>(null);
  const photosInputRef = useRef<HTMLInputElement>(null);
  const hiddenFrontRef = useRef<HTMLDivElement>(null);
  const hiddenBackRef = useRef<HTMLDivElement>(null);

  const handleCsvUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        const parsed = parseCsvText(reader.result);
        if (parsed.length === 0) {
          onNotify('error', 'No valid student rows found in CSV.');
        } else {
          setRows(parsed);
          onNotify('success', `Loaded ${parsed.length} students from CSV.`);
        }
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleBatchPhotos = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    const readPhoto = (file: File) =>
      new Promise<{ name: string; dataUrl: string }>((resolve) => {
        const r = new FileReader();
        r.onload = () =>
          resolve({ name: file.name, dataUrl: typeof r.result === 'string' ? r.result : '' });
        r.readAsDataURL(file);
      });

    const loaded = await Promise.all(files.map(readPhoto));
    let matchedCount = 0;

    setRows((prev) =>
      prev.map((row) => {
        const baseId = row.studentId.toLowerCase();
        const hit = loaded.find((img) => {
          const stem = img.name.replace(/\.[^/.]+$/, '').toLowerCase();
          return stem === baseId || stem.includes(baseId);
        });
        if (hit && hit.dataUrl) {
          matchedCount++;
          return { ...row, photoUrl: hit.dataUrl, photoFilename: hit.name };
        }
        return row;
      })
    );

    onNotify(
      'success',
      `Matched ${matchedCount} of ${loaded.length} uploaded photos by Student ID.`
    );
    e.target.value = '';
  };

  const toStudentRecord = (r: DraftBulkStudent): StudentRecord => {
    const now = new Date().toISOString();
    return {
      id: r.tempId,
      studentName: r.studentName,
      roleLabel: 'Student',
      studentId: r.studentId,
      department: r.department,
      session: r.session,
      bloodGroup: r.bloodGroup,
      phoneNumber: r.phoneNumber,
      validUpto: r.validUpto,
      photoUrl: r.photoUrl,
      photoCrop: { scale: 1, offsetX: 0, offsetY: 0 },
      qrContent: formatStudentQrContent(r.studentName, r.studentId),
      generatedCount: 0,
      createdAt: now,
      updatedAt: now,
    };
  };

  const captureAllBatchCards = async (): Promise<BulkCapturedCard[]> => {
    const results: BulkCapturedCard[] = [];
    for (let i = 0; i < rows.length; i++) {
      setActiveRenderIndex(i);
      setProgressText(`Rendering card ${i + 1} of ${rows.length} (${rows[i].studentId})...`);
      await new Promise((r) => setTimeout(r, 90));
      if (!hiddenFrontRef.current || !hiddenBackRef.current) continue;
      const [frontPng, backPng] = await Promise.all([
        captureCardPng(hiddenFrontRef.current, 3),
        captureCardPng(hiddenBackRef.current, 3),
      ]);
      results.push({
        studentId: rows[i].studentId,
        studentName: rows[i].studentName,
        frontPng,
        backPng,
      });
    }
    setActiveRenderIndex(null);
    setProgressText('');
    return results;
  };

  const handleBatchPdf = async () => {
    if (rows.length === 0) return;
    setIsExporting(true);
    try {
      const cards = await captureAllBatchCards();
      await downloadBulkCombinedPdf(cards, template);
      await onRecordBulkGenerated(cards.length);
      onNotify('success', `Exported ${cards.length}-student combined PDF.`);
    } catch (err) {
      console.error(err);
      onNotify('error', 'Failed to export batch PDF.');
    } finally {
      setIsExporting(false);
    }
  };

  const handleBatchZip = async () => {
    if (rows.length === 0) return;
    setIsExporting(true);
    try {
      const cards = await captureAllBatchCards();
      await downloadBulkZip(cards);
      await onRecordBulkGenerated(cards.length);
      onNotify('success', `Exported ZIP archive with ${cards.length * 2} PNG files.`);
    } catch (err) {
      console.error(err);
      onNotify('error', 'Failed to export batch ZIP.');
    } finally {
      setIsExporting(false);
    }
  };

  const activeRenderStudent =
    activeRenderIndex !== null && rows[activeRenderIndex]
      ? toStudentRecord(rows[activeRenderIndex])
      : rows[0]
      ? toStudentRecord(rows[0])
      : null;

  return (
    <div className="p-6 lg:p-8 max-w-[1360px] mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-200">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Bulk ID Card Generation
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Import student rosters via CSV, match portrait photos by Student ID, and export batch PDF or ZIP files
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() =>
              triggerDownload(new Blob([SAMPLE_CSV], { type: 'text/csv' }), 'students_sample.csv')
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Sample CSV
          </button>
          <button
            type="button"
            onClick={() => setRows(parseCsvText(SAMPLE_CSV))}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer whitespace-nowrap"
          >
            Load Sample Batch
          </button>
        </div>
      </div>

      {/* 2-Step Upload Controls */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex items-start justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              01. Import Student CSV
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Columns: studentName, studentId, department, session, bloodGroup, phoneNumber, validUpto
            </p>
            <button
              type="button"
              onClick={() => csvInputRef.current?.click()}
              className="mt-4 inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0044B8] hover:bg-[#003594] rounded-lg cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              Upload CSV File
            </button>
            <input
              ref={csvInputRef}
              type="file"
              accept=".csv,text/csv"
              onChange={handleCsvUpload}
              className="hidden"
            />
          </div>
          <FileSpreadsheet className="w-5 h-5 text-slate-400 shrink-0" />
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 flex items-start justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              02. Match Batch Student Photos
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Select multiple JPG/PNG/WEBP portraits named with the Student ID (e.g. 2241171401.jpg).
            </p>
            <button
              type="button"
              disabled={rows.length === 0}
              onClick={() => photosInputRef.current?.click()}
              className="mt-4 inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-200 hover:bg-slate-50 disabled:opacity-50 rounded-lg cursor-pointer"
            >
              <Images className="w-3.5 h-3.5" />
              Select Multiple Photos
            </button>
            <input
              ref={photosInputRef}
              type="file"
              multiple
              accept="image/jpeg,image/jpg,image/png,image/webp"
              onChange={handleBatchPhotos}
              className="hidden"
            />
          </div>
          <Images className="w-5 h-5 text-slate-400 shrink-0" />
        </div>
      </div>

      {/* Batch Queue Table & Actions */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Batch Queue ({rows.length} Students)
            </h2>
            {progressText && (
              <p className="text-xs font-medium text-[#0044B8] mt-0.5">{progressText}</p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={rows.length === 0 || isExporting}
              onClick={() =>
                onBulkSaveStudents(
                  rows.map((r) => ({
                    studentName: r.studentName,
                    studentId: r.studentId,
                    department: r.department,
                    session: r.session,
                    bloodGroup: r.bloodGroup,
                    phoneNumber: r.phoneNumber,
                    validUpto: r.validUpto,
                    photoUrl: r.photoUrl,
                  }))
                )
              }
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 disabled:opacity-50 rounded-lg cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              Save Batch to Registry
            </button>

            <button
              type="button"
              disabled={rows.length === 0 || isExporting}
              onClick={handleBatchZip}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-200 hover:bg-slate-50 disabled:opacity-50 rounded-lg cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Download ZIP (PNGs)
            </button>

            <button
              type="button"
              disabled={rows.length === 0 || isExporting}
              onClick={handleBatchPdf}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0044B8] hover:bg-[#003594] disabled:opacity-50 rounded-lg cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              Download Combined PDF
            </button>
          </div>
        </div>

        {rows.length === 0 ? (
          <div className="p-12 text-center">
            <p className="text-sm font-medium text-slate-900">No batch records loaded</p>
            <p className="text-xs text-slate-500 mt-1">
              Upload a CSV file or click &ldquo;Load Sample Batch&rdquo; above to test multi-card generation.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-medium text-slate-500 bg-slate-50/70">
                  <th className="py-2.5 px-5">Student Name</th>
                  <th className="py-2.5 px-3">Student ID</th>
                  <th className="py-2.5 px-3">Department · Session</th>
                  <th className="py-2.5 px-3">Blood · Valid</th>
                  <th className="py-2.5 px-5">Photo Match</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {rows.map((row) => (
                  <tr key={row.tempId}>
                    <td className="py-3 px-5 font-semibold text-slate-900">
                      {row.studentName}
                    </td>
                    <td className="py-3 px-3 font-mono-tabular text-slate-700">
                      {row.studentId}
                    </td>
                    <td className="py-3 px-3 text-slate-600">
                      {row.department} · {row.session}
                    </td>
                    <td className="py-3 px-3 text-slate-600">
                      {row.bloodGroup} · {row.validUpto}
                    </td>
                    <td className="py-3 px-5">
                      {row.photoUrl ? (
                        <span className="inline-flex items-center gap-1.5 text-emerald-700 font-medium">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Matched ({row.photoFilename || 'Image'})
                        </span>
                      ) : (
                        <span className="text-slate-400">Placeholder silhouette</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Off-screen batch rendering target */}
      {activeRenderStudent && (
        <div
          aria-hidden="true"
          style={{ position: 'fixed', left: '-9999px', top: 0, pointerEvents: 'none' }}
        >
          <StudentIdCard
            cardRef={hiddenFrontRef}
            student={activeRenderStudent}
            template={template}
            side="front"
          />
          <StudentIdCard
            cardRef={hiddenBackRef}
            student={activeRenderStudent}
            template={template}
            side="back"
          />
        </div>
      )}
    </div>
  );
};
