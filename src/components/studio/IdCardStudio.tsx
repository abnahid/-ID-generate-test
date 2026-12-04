import React, { useRef, useState } from 'react';
import {
  Download,
  FileText,
  Printer,
  Upload,
  RotateCcw,
  RefreshCw,
  ZoomIn,
  ZoomOut,
  Save,
  UserPlus,
  Sliders,
  QrCode,
  LayoutTemplate,
  Check,
  Image as ImageIcon,
} from 'lucide-react';
import type { StudentRecord, TemplateConfig } from '../../types/student';
import { DEFAULT_TEMPLATE_CONFIG } from '../../types/student';
import { StudentIdCard } from '../card/StudentIdCard';
import { A4PrintPreview } from './A4PrintPreview';
import {
  downloadA4CardPdf,
  downloadSidePng,
  getA4DimensionsMm,
} from '../../utils/exportCard';
import { formatStudentQrContent } from '../../utils/qrFormat';

interface IdCardStudioProps {
  students: StudentRecord[];
  activeStudent: StudentRecord;
  isNewDraft: boolean;
  template: TemplateConfig;
  onChangeDraft: (updated: StudentRecord) => void;
  onSelectStudent: (student: StudentRecord) => void;
  onStartNewDraft: () => void;
  onSaveStudent: (student: StudentRecord, isNew: boolean) => Promise<StudentRecord | null>;
  onSaveTemplate: (template: TemplateConfig) => Promise<void>;
  onRecordGenerated: (studentId: string) => Promise<void>;
  onNotify: (type: 'success' | 'error', message: string) => void;
}

type EditorTab = 'info' | 'photo_qr' | 'template';
type PreviewMode = 'a4' | 'both' | 'front' | 'back';

export const IdCardStudio: React.FC<IdCardStudioProps> = ({
  students,
  activeStudent,
  isNewDraft,
  template,
  onChangeDraft,
  onSelectStudent,
  onStartNewDraft,
  onSaveStudent,
  onSaveTemplate,
  onRecordGenerated,
  onNotify,
}) => {
  const [editorTab, setEditorTab] = useState<EditorTab>('info');
  const [previewMode, setPreviewMode] = useState<PreviewMode>('a4');
  const [zoom, setZoom] = useState<number>(0.85);
  const [isSaving, setIsSaving] = useState(false);
  const [isExporting, setIsExporting] = useState<'pdf' | 'front_png' | 'back_png' | null>(null);
  const [templateDraft, setTemplateDraft] = useState<TemplateConfig>(template);
  const [qrNonce, setQrNonce] = useState(0);

  React.useEffect(() => {
    setTemplateDraft(template);
  }, [template]);

  const frontExportRef = useRef<HTMLDivElement>(null);
  const backExportRef = useRef<HTMLDivElement>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);
  const signatureInputRef = useRef<HTMLInputElement>(null);

  const handleModeSwitch = (mode: PreviewMode) => {
    setPreviewMode(mode);
    setZoom(mode === 'a4' ? 0.85 : 0.92);
  };

  const updateField = <K extends keyof StudentRecord>(key: K, value: StudentRecord[K]) => {
    onChangeDraft({
      ...activeStudent,
      [key]: value,
    });
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const validTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    if (!validTypes.includes(file.type)) {
      onNotify('error', 'Please upload a JPG, JPEG, PNG, or WEBP image.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onChangeDraft({
          ...activeStudent,
          photoUrl: reader.result,
          photoCrop: { scale: 1, offsetX: 0, offsetY: 0 },
        });
        onNotify('success', 'Student photo loaded into preview.');
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleSignatureUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        const next = { ...templateDraft, signatureImageUrl: reader.result };
        setTemplateDraft(next);
        onSaveTemplate(next);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleSaveRecord = async () => {
    if (!activeStudent.studentName.trim() || !activeStudent.studentId.trim()) {
      onNotify('error', 'Student Name and Student ID are required.');
      return;
    }
    setIsSaving(true);
    try {
      await onSaveStudent(activeStudent, isNewDraft);
    } finally {
      setIsSaving(false);
    }
  };

  const handleDownloadPdf = async () => {
    setIsExporting('pdf');
    try {
      const result = await downloadA4CardPdf(
        frontExportRef.current,
        backExportRef.current,
        activeStudent.studentId || activeStudent.studentName,
        templateDraft
      );
      if (!isNewDraft) {
        await onRecordGenerated(activeStudent.id);
      }
      onNotify(
        'success',
        `A4 ${result.orientation === 'portrait' ? 'Portrait' : 'Landscape'} PDF exported (${result.pageCount} page · ${result.widthMm} × ${result.heightMm} mm).`
      );
    } catch (err) {
      console.error(err);
      onNotify('error', 'Could not generate A4 PDF. Please try again.');
    } finally {
      setIsExporting(null);
    }
  };

  const handleDownloadSidePng = async (side: 'front' | 'back') => {
    setIsExporting(side === 'front' ? 'front_png' : 'back_png');
    try {
      const target = side === 'front' ? frontExportRef.current : backExportRef.current;
      await downloadSidePng(
        target,
        activeStudent.studentId || activeStudent.studentName,
        side
      );
      if (!isNewDraft) {
        await onRecordGenerated(activeStudent.id);
      }
      onNotify(
        'success',
        `${side === 'front' ? 'Front' : 'Back'} Side PNG exported at high resolution.`
      );
    } catch (err) {
      console.error(err);
      onNotify('error', `Could not export ${side} PNG.`);
    } finally {
      setIsExporting(null);
    }
  };

  const handlePrint = async () => {
    if (!isNewDraft) {
      await onRecordGenerated(activeStudent.id);
    }
    window.print();
  };

  const resetDefaultQr = () => {
    const formatted = formatStudentQrContent(
      activeStudent.studentName,
      activeStudent.studentId
    );
    updateField('qrContent', formatted);
  };

  const crop = activeStudent.photoCrop || { scale: 1, offsetX: 0, offsetY: 0 };
  const cardW = templateDraft.cardWidthMm > 0 ? templateDraft.cardWidthMm : 53.98;
  const cardH = templateDraft.cardHeightMm > 0 ? templateDraft.cardHeightMm : 85.6;
  const gapMm = templateDraft.a4CardGapMm >= 0 ? templateDraft.a4CardGapMm : 12;
  const a4Orientation = templateDraft.a4Orientation || 'portrait';
  const a4Arrangement = templateDraft.a4Arrangement || 'side-by-side';
  const { widthMm: a4PageW, heightMm: a4PageH } = getA4DimensionsMm(a4Orientation);
  const printScale = (cardW * 3.7795275591) / 340;

  return (
    <div className="flex flex-col lg:flex-row h-[calc(100vh-64px)] min-h-[680px] overflow-hidden">
      {/* LEFT PANEL: Editing Controls */}
      <aside className="no-print w-full lg:w-[400px] xl:w-[430px] shrink-0 bg-white border-b lg:border-b-0 lg:border-r border-slate-200 flex flex-col h-full overflow-hidden">
        {/* Student Record Selector Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between gap-3">
          <div className="min-w-0 flex-1">
            <label
              htmlFor="studio-student-select"
              className="block text-xs font-medium text-slate-500 mb-1"
            >
              Active Student Record
            </label>
            <select
              id="studio-student-select"
              value={isNewDraft ? '__new__' : activeStudent.id}
              onChange={(e) => {
                if (e.target.value === '__new__') {
                  onStartNewDraft();
                } else {
                  const found = students.find((s) => s.id === e.target.value);
                  if (found) onSelectStudent(found);
                }
              }}
              className="w-full px-3 py-1.5 text-sm font-medium text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0044B8]/20 focus:border-[#0044B8]"
            >
              {isNewDraft && (
                <option value="__new__">New Unsaved Student Draft</option>
              )}
              {students.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.studentName} · {s.studentId}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={onStartNewDraft}
            className="mt-5 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <UserPlus className="w-3.5 h-3.5" />
            New Card
          </button>
        </div>

        {/* Segmented Control Tabs */}
        <div className="px-5 pt-3 pb-2 border-b border-slate-200">
          <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setEditorTab('info')}
              className={`flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                editorTab === 'info'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Sliders className="w-3.5 h-3.5" />
              Student Info
            </button>
            <button
              type="button"
              onClick={() => setEditorTab('photo_qr')}
              className={`flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                editorTab === 'photo_qr'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <QrCode className="w-3.5 h-3.5" />
              Photo & QR
            </button>
            <button
              type="button"
              onClick={() => setEditorTab('template')}
              className={`flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                editorTab === 'template'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <LayoutTemplate className="w-3.5 h-3.5" />
              Layout & Size
            </button>
          </div>
        </div>

        {/* Scrollable Form Fields */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {editorTab === 'info' && (
            <>
              {/* Quick Photo Upload Row */}
              <div className="flex items-center gap-3.5 p-3 rounded-lg border border-slate-200 bg-slate-50/50">
                <div className="w-14 h-14 rounded-full border-2 border-[#004EC4] bg-white overflow-hidden shrink-0 flex items-center justify-center">
                  {activeStudent.photoUrl ? (
                    <img
                      src={activeStudent.photoUrl}
                      alt={activeStudent.studentName}
                      className="w-full h-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <ImageIcon className="w-5 h-5 text-slate-400" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-slate-900">Student Portrait</p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    JPG, PNG, or WEBP · Auto-cropped to circle
                  </p>
                  <div className="mt-2 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => photoInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-white bg-[#0044B8] hover:bg-[#003594] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Upload className="w-3 h-3" />
                      Upload Photo
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditorTab('photo_qr')}
                      className="px-2.5 py-1 text-xs font-medium text-slate-600 hover:text-slate-900 bg-white border border-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Adjust Crop
                    </button>
                  </div>
                </div>
                <input
                  ref={photoInputRef}
                  type="file"
                  accept="image/jpeg,image/jpg,image/png,image/webp"
                  onChange={handlePhotoUpload}
                  className="hidden"
                />
              </div>

              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Full Student Name
                  </label>
                  <input
                    type="text"
                    value={activeStudent.studentName}
                    onChange={(e) => {
                      const nextName = e.target.value;
                      onChangeDraft({
                        ...activeStudent,
                        studentName: nextName,
                        qrContent: formatStudentQrContent(
                          nextName,
                          activeStudent.studentId
                        ),
                      });
                    }}
                    placeholder="e.g. ABDUL JABBAR AL NAHID"
                    className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0044B8]/20 focus:border-[#0044B8]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Student ID
                    </label>
                    <input
                      type="text"
                      value={activeStudent.studentId}
                      onChange={(e) => {
                        const nextId = e.target.value;
                        onChangeDraft({
                          ...activeStudent,
                          studentId: nextId,
                          qrContent: formatStudentQrContent(
                            activeStudent.studentName,
                            nextId
                          ),
                        });
                      }}
                      placeholder="2241171235"
                      className="w-full px-3 py-2 text-sm font-mono-tabular text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0044B8]/20 focus:border-[#0044B8]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Role Label
                    </label>
                    <input
                      type="text"
                      value={activeStudent.roleLabel}
                      onChange={(e) => updateField('roleLabel', e.target.value)}
                      placeholder="Student"
                      className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0044B8]/20 focus:border-[#0044B8]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Department
                    </label>
                    <input
                      type="text"
                      value={activeStudent.department}
                      onChange={(e) => updateField('department', e.target.value)}
                      placeholder="CSE"
                      list="dept-suggestions"
                      className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0044B8]/20 focus:border-[#0044B8]"
                    />
                    <datalist id="dept-suggestions">
                      <option value="CSE" />
                      <option value="EEE" />
                      <option value="BBA" />
                      <option value="English" />
                      <option value="Law" />
                      <option value="Civil Engineering" />
                      <option value="Pharmacy" />
                      <option value="Fashion Design & Technology" />
                    </datalist>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Blood Group
                    </label>
                    <select
                      value={activeStudent.bloodGroup}
                      onChange={(e) => updateField('bloodGroup', e.target.value)}
                      className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0044B8]/20 focus:border-[#0044B8]"
                    >
                      {['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'].map((bg) => (
                        <option key={bg} value={bg}>
                          {bg}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Valid Upto
                    </label>
                    <input
                      type="text"
                      value={activeStudent.validUpto}
                      onChange={(e) => updateField('validUpto', e.target.value)}
                      placeholder="Spring 2028"
                      className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0044B8]/20 focus:border-[#0044B8]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Academic Session
                    </label>
                    <input
                      type="text"
                      value={activeStudent.session}
                      onChange={(e) => updateField('session', e.target.value)}
                      placeholder="Spring 2024"
                      className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0044B8]/20 focus:border-[#0044B8]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Phone Number
                  </label>
                  <input
                    type="text"
                    value={activeStudent.phoneNumber}
                    onChange={(e) => updateField('phoneNumber', e.target.value)}
                    placeholder="+880 1711 245890"
                    className="w-full px-3 py-2 text-sm font-mono-tabular text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0044B8]/20 focus:border-[#0044B8]"
                  />
                </div>

                <label className="flex items-center justify-between pt-1 cursor-pointer">
                  <span className="text-xs font-medium text-slate-600">
                    Display Session line on Front Card
                  </span>
                  <input
                    type="checkbox"
                    checked={templateDraft.showSessionOnFront}
                    onChange={(e) => {
                      const next = { ...templateDraft, showSessionOnFront: e.target.checked };
                      setTemplateDraft(next);
                      onSaveTemplate(next);
                    }}
                    className="w-4 h-4 accent-[#0044B8] rounded"
                  />
                </label>
              </div>
            </>
          )}

          {editorTab === 'photo_qr' && (
            <div className="space-y-5">
              {/* Photo Crop Section */}
              <div className="space-y-3 pb-4 border-b border-slate-200">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-slate-900">
                    Circular Photo Framing
                  </h3>
                  <button
                    type="button"
                    onClick={() =>
                      updateField('photoCrop', { scale: 1, offsetX: 0, offsetY: 0 })
                    }
                    className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-900 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Reset Crop
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => photoInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-[#0044B8] hover:bg-[#003594] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    Choose New Photo
                  </button>
                  {activeStudent.photoUrl && (
                    <button
                      type="button"
                      onClick={() => updateField('photoUrl', '')}
                      className="px-3 py-2 text-xs font-medium text-slate-600 hover:text-red-600 bg-white border border-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Clear Photo
                    </button>
                  )}
                  <input
                    ref={photoInputRef}
                    type="file"
                    accept="image/jpeg,image/jpg,image/png,image/webp"
                    onChange={handlePhotoUpload}
                    className="hidden"
                  />
                </div>

                <div className="space-y-2.5 pt-1">
                  <div>
                    <div className="flex justify-between text-xs text-slate-600 mb-1">
                      <span>Zoom Scale</span>
                      <span className="font-mono-tabular">{crop.scale.toFixed(2)}×</span>
                    </div>
                    <input
                      type="range"
                      min="1"
                      max="2.5"
                      step="0.02"
                      value={crop.scale}
                      onChange={(e) =>
                        updateField('photoCrop', {
                          ...crop,
                          scale: parseFloat(e.target.value),
                        })
                      }
                      className="w-full accent-[#0044B8]"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between text-xs text-slate-600 mb-1">
                      <span>Horizontal Offset</span>
                      <span className="font-mono-tabular">{crop.offsetX}%</span>
                    </div>
                    <input
                      type="range"
                      min="-40"
                      max="40"
                      step="1"
                      value={crop.offsetX}
                      onChange={(e) =>
                        updateField('photoCrop', {
                          ...crop,
                          offsetX: parseInt(e.target.value, 10),
                        })
                      }
                      className="w-full accent-[#0044B8]"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between text-xs text-slate-600 mb-1">
                      <span>Vertical Offset</span>
                      <span className="font-mono-tabular">{crop.offsetY}%</span>
                    </div>
                    <input
                      type="range"
                      min="-40"
                      max="40"
                      step="1"
                      value={crop.offsetY}
                      onChange={(e) =>
                        updateField('photoCrop', {
                          ...crop,
                          offsetY: parseInt(e.target.value, 10),
                        })
                      }
                      className="w-full accent-[#0044B8]"
                    />
                  </div>
                </div>
              </div>

              {/* Portrait Circle & Blue Bar Adjustable Area Settings */}
              <div className="space-y-3 pb-4 border-b border-slate-200">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-slate-900">
                    Circle & Blue Header Area
                  </h3>
                  <button
                    type="button"
                    onClick={() => {
                      const next = {
                        ...templateDraft,
                        photoDiameterPx: DEFAULT_TEMPLATE_CONFIG.photoDiameterPx,
                        photoTopPx: DEFAULT_TEMPLATE_CONFIG.photoTopPx,
                        photoBorderPx: DEFAULT_TEMPLATE_CONFIG.photoBorderPx,
                        headerHeightPct: DEFAULT_TEMPLATE_CONFIG.headerHeightPct,
                        headerInsetPx: DEFAULT_TEMPLATE_CONFIG.headerInsetPx,
                      };
                      setTemplateDraft(next);
                      onSaveTemplate(next);
                    }}
                    className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-900 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Reset Area
                  </button>
                </div>

                <div className="space-y-2.5">
                  <div>
                    <div className="flex justify-between text-xs text-slate-600 mb-1">
                      <span>Portrait Circle Size</span>
                      <span className="font-mono-tabular">
                        {templateDraft.photoDiameterPx ?? 170} px
                      </span>
                    </div>
                    <input
                      type="range"
                      min="120"
                      max="210"
                      step="2"
                      value={templateDraft.photoDiameterPx ?? 170}
                      onChange={(e) =>
                        setTemplateDraft({
                          ...templateDraft,
                          photoDiameterPx: parseInt(e.target.value, 10),
                        })
                      }
                      className="w-full accent-[#0044B8]"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between text-xs text-slate-600 mb-1">
                      <span>Portrait Vertical Position</span>
                      <span className="font-mono-tabular">
                        {templateDraft.photoTopPx ?? 132} px
                      </span>
                    </div>
                    <input
                      type="range"
                      min="105"
                      max="185"
                      step="1"
                      value={templateDraft.photoTopPx ?? 132}
                      onChange={(e) =>
                        setTemplateDraft({
                          ...templateDraft,
                          photoTopPx: parseInt(e.target.value, 10),
                        })
                      }
                      className="w-full accent-[#0044B8]"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between text-xs text-slate-600 mb-1">
                      <span>Blue Bar Height</span>
                      <span className="font-mono-tabular">
                        {templateDraft.headerHeightPct ?? 47}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min="36"
                      max="56"
                      step="1"
                      value={templateDraft.headerHeightPct ?? 47}
                      onChange={(e) =>
                        setTemplateDraft({
                          ...templateDraft,
                          headerHeightPct: parseInt(e.target.value, 10),
                        })
                      }
                      className="w-full accent-[#0044B8]"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between text-xs text-slate-600 mb-1">
                      <span>Blue Bar Side Margin</span>
                      <span className="font-mono-tabular">
                        {templateDraft.headerInsetPx ?? 28} px
                      </span>
                    </div>
                    <input
                      type="range"
                      min="10"
                      max="48"
                      step="1"
                      value={templateDraft.headerInsetPx ?? 28}
                      onChange={(e) =>
                        setTemplateDraft({
                          ...templateDraft,
                          headerInsetPx: parseInt(e.target.value, 10),
                        })
                      }
                      className="w-full accent-[#0044B8]"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={() => onSaveTemplate(templateDraft)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    Save Area Settings
                  </button>
                </div>
              </div>

              {/* Dynamic QR Code Controls */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-slate-900">
                    Automatic Student QR Code
                  </h3>
                  <button
                    type="button"
                    onClick={() => {
                      setQrNonce((n) => n + 1);
                      resetDefaultQr();
                      onNotify('success', 'QR code synced to Name & Student ID.');
                    }}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#0044B8] hover:text-[#003594] cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" />
                    Regenerate Default
                  </button>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    QR Encoded Plain Text
                  </label>
                  <textarea
                    key={qrNonce}
                    rows={2}
                    value={activeStudent.qrContent}
                    onChange={(e) => updateField('qrContent', e.target.value)}
                    placeholder="Name: ABDUL JABBAR AL NAHID ID: 2241171235"
                    className="w-full px-3 py-2 text-xs font-mono-tabular text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0044B8]/20 focus:border-[#0044B8]"
                  />
                  <p className="text-[11px] text-slate-500 mt-1.5">
                    Auto-updates on Name or Student ID changes using format:{' '}
                    <span className="font-mono-tabular text-slate-700">
                      Name: &#123;STUDENT_NAME&#125; ID: &#123;STUDENT_ID&#125;
                    </span>
                  </p>
                </div>
              </div>
            </div>
          )}

          {editorTab === 'template' && (
            <div className="space-y-4">
              {/* A4 Page Orientation & Placement */}
              <div className="space-y-3 pb-4 border-b border-slate-200">
                <h3 className="text-xs font-semibold text-slate-900">
                  A4 PDF Page Format & Card Placement
                </h3>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setTemplateDraft({
                        ...templateDraft,
                        a4Orientation: 'portrait',
                      })
                    }
                    className={`px-3 py-2 text-xs font-medium rounded-lg border text-left cursor-pointer ${
                      (templateDraft.a4Orientation || 'portrait') === 'portrait'
                        ? 'border-[#0044B8] bg-[#0044B8]/5 text-[#0044B8]'
                        : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    A4 Portrait
                    <span className="block text-[11px] font-mono-tabular text-slate-500 mt-0.5">
                      210 × 297 mm
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setTemplateDraft({
                        ...templateDraft,
                        a4Orientation: 'landscape',
                      })
                    }
                    className={`px-3 py-2 text-xs font-medium rounded-lg border text-left cursor-pointer ${
                      templateDraft.a4Orientation === 'landscape'
                        ? 'border-[#0044B8] bg-[#0044B8]/5 text-[#0044B8]'
                        : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    A4 Landscape
                    <span className="block text-[11px] font-mono-tabular text-slate-500 mt-0.5">
                      297 × 210 mm
                    </span>
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setTemplateDraft({
                        ...templateDraft,
                        a4Arrangement: 'side-by-side',
                      })
                    }
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg border cursor-pointer ${
                      (templateDraft.a4Arrangement || 'side-by-side') === 'side-by-side'
                        ? 'border-[#0044B8] bg-[#0044B8]/5 text-[#0044B8]'
                        : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    Side by Side
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setTemplateDraft({
                        ...templateDraft,
                        a4Arrangement: 'stacked',
                      })
                    }
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg border cursor-pointer ${
                      templateDraft.a4Arrangement === 'stacked'
                        ? 'border-[#0044B8] bg-[#0044B8]/5 text-[#0044B8]'
                        : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    Stacked Vertically
                  </button>
                </div>
              </div>

              {/* Physical Dimensions & A4 Sheet Layout */}
              <div className="space-y-3 pb-4 border-b border-slate-200">
                <h3 className="text-xs font-semibold text-slate-900">
                  Physical CR80 Dimensions & Spacing
                </h3>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setTemplateDraft({
                        ...templateDraft,
                        cardWidthMm: 53.98,
                        cardHeightMm: 85.6,
                      })
                    }
                    className={`px-3 py-2 text-xs font-medium rounded-lg border text-left cursor-pointer ${
                      Math.abs(templateDraft.cardWidthMm - 53.98) < 0.05 &&
                      Math.abs(templateDraft.cardHeightMm - 85.6) < 0.05
                        ? 'border-[#0044B8] bg-[#0044B8]/5 text-[#0044B8]'
                        : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    CR80 Standard
                    <span className="block text-[11px] font-mono-tabular text-slate-500 mt-0.5">
                      53.98 × 85.60 mm
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setTemplateDraft({
                        ...templateDraft,
                        cardWidthMm: 54,
                        cardHeightMm: 83.2,
                      })
                    }
                    className={`px-3 py-2 text-xs font-medium rounded-lg border text-left cursor-pointer ${
                      templateDraft.cardWidthMm === 54 &&
                      templateDraft.cardHeightMm === 83.2
                        ? 'border-[#0044B8] bg-[#0044B8]/5 text-[#0044B8]'
                        : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    Reference Aspect
                    <span className="block text-[11px] font-mono-tabular text-slate-500 mt-0.5">
                      54.00 × 83.20 mm
                    </span>
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-xs text-slate-600 mb-1">Width (mm)</label>
                    <input
                      type="number"
                      step="0.01"
                      min="40"
                      max="120"
                      value={templateDraft.cardWidthMm}
                      onChange={(e) =>
                        setTemplateDraft({
                          ...templateDraft,
                          cardWidthMm: parseFloat(e.target.value) || 53.98,
                        })
                      }
                      className="w-full px-2.5 py-1.5 text-xs font-mono-tabular border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-600 mb-1">Height (mm)</label>
                    <input
                      type="number"
                      step="0.01"
                      min="60"
                      max="160"
                      value={templateDraft.cardHeightMm}
                      onChange={(e) =>
                        setTemplateDraft({
                          ...templateDraft,
                          cardHeightMm: parseFloat(e.target.value) || 85.6,
                        })
                      }
                      className="w-full px-2.5 py-1.5 text-xs font-mono-tabular border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-600 mb-1">A4 Gap (mm)</label>
                    <input
                      type="number"
                      step="1"
                      min="0"
                      max="60"
                      value={templateDraft.a4CardGapMm}
                      onChange={(e) =>
                        setTemplateDraft({
                          ...templateDraft,
                          a4CardGapMm: Math.max(0, parseFloat(e.target.value) || 0),
                        })
                      }
                      className="w-full px-2.5 py-1.5 text-xs font-mono-tabular border border-slate-200 rounded-lg"
                    />
                  </div>
                </div>

                <label className="flex items-center justify-between pt-1 cursor-pointer">
                  <span className="text-xs font-medium text-slate-600">
                    Show subtle cut outline on A4 PDF
                  </span>
                  <input
                    type="checkbox"
                    checked={templateDraft.showCutBorderOnA4}
                    onChange={(e) =>
                      setTemplateDraft({
                        ...templateDraft,
                        showCutBorderOnA4: e.target.checked,
                      })
                    }
                    className="w-4 h-4 accent-[#0044B8] rounded"
                  />
                </label>

                <div>
                  <div className="flex justify-between text-xs text-slate-600 mb-1">
                    <span>Manual Font Scale Adjustment</span>
                    <span className="font-mono-tabular">
                      {Math.round(templateDraft.fontScaleAdjust * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min="0.85"
                    max="1.15"
                    step="0.01"
                    value={templateDraft.fontScaleAdjust}
                    onChange={(e) =>
                      setTemplateDraft({
                        ...templateDraft,
                        fontScaleAdjust: parseFloat(e.target.value),
                      })
                    }
                    className="w-full accent-[#0044B8]"
                  />
                </div>
              </div>

              {/* Adjustable Card Area Settings */}
              <div className="space-y-3 pb-4 border-b border-slate-200">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-slate-900">
                    Adjustable Card Area Settings
                  </h3>
                  <button
                    type="button"
                    onClick={() =>
                      setTemplateDraft({
                        ...templateDraft,
                        photoDiameterPx: DEFAULT_TEMPLATE_CONFIG.photoDiameterPx,
                        photoTopPx: DEFAULT_TEMPLATE_CONFIG.photoTopPx,
                        photoBorderPx: DEFAULT_TEMPLATE_CONFIG.photoBorderPx,
                        headerHeightPct: DEFAULT_TEMPLATE_CONFIG.headerHeightPct,
                        headerInsetPx: DEFAULT_TEMPLATE_CONFIG.headerInsetPx,
                        headerCornerRadiusPx: DEFAULT_TEMPLATE_CONFIG.headerCornerRadiusPx,
                        detailsOffsetYPx: DEFAULT_TEMPLATE_CONFIG.detailsOffsetYPx,
                        dividerWidthPx: DEFAULT_TEMPLATE_CONFIG.dividerWidthPx,
                      })
                    }
                    className="text-xs font-medium text-slate-500 hover:text-slate-900 cursor-pointer"
                  >
                    Reset Areas
                  </button>
                </div>

                <div className="space-y-2.5">
                  <div>
                    <div className="flex justify-between text-xs text-slate-600 mb-1">
                      <span>Portrait Circle Size</span>
                      <span className="font-mono-tabular">
                        {templateDraft.photoDiameterPx ?? 170} px
                      </span>
                    </div>
                    <input
                      type="range"
                      min="120"
                      max="210"
                      step="2"
                      value={templateDraft.photoDiameterPx ?? 170}
                      onChange={(e) =>
                        setTemplateDraft({
                          ...templateDraft,
                          photoDiameterPx: parseInt(e.target.value, 10),
                        })
                      }
                      className="w-full accent-[#0044B8]"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between text-xs text-slate-600 mb-1">
                      <span>Portrait Vertical Position</span>
                      <span className="font-mono-tabular">
                        {templateDraft.photoTopPx ?? 132} px
                      </span>
                    </div>
                    <input
                      type="range"
                      min="105"
                      max="185"
                      step="1"
                      value={templateDraft.photoTopPx ?? 132}
                      onChange={(e) =>
                        setTemplateDraft({
                          ...templateDraft,
                          photoTopPx: parseInt(e.target.value, 10),
                        })
                      }
                      className="w-full accent-[#0044B8]"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between text-xs text-slate-600 mb-1">
                      <span>Portrait Ring Border</span>
                      <span className="font-mono-tabular">
                        {templateDraft.photoBorderPx ?? 3} px
                      </span>
                    </div>
                    <input
                      type="range"
                      min="1"
                      max="6"
                      step="0.5"
                      value={templateDraft.photoBorderPx ?? 3}
                      onChange={(e) =>
                        setTemplateDraft({
                          ...templateDraft,
                          photoBorderPx: parseFloat(e.target.value),
                        })
                      }
                      className="w-full accent-[#0044B8]"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between text-xs text-slate-600 mb-1">
                      <span>Blue Bar Height</span>
                      <span className="font-mono-tabular">
                        {templateDraft.headerHeightPct ?? 47}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min="36"
                      max="56"
                      step="1"
                      value={templateDraft.headerHeightPct ?? 47}
                      onChange={(e) =>
                        setTemplateDraft({
                          ...templateDraft,
                          headerHeightPct: parseInt(e.target.value, 10),
                        })
                      }
                      className="w-full accent-[#0044B8]"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between text-xs text-slate-600 mb-1">
                      <span>Blue Bar Side Margin</span>
                      <span className="font-mono-tabular">
                        {templateDraft.headerInsetPx ?? 28} px
                      </span>
                    </div>
                    <input
                      type="range"
                      min="10"
                      max="48"
                      step="1"
                      value={templateDraft.headerInsetPx ?? 28}
                      onChange={(e) =>
                        setTemplateDraft({
                          ...templateDraft,
                          headerInsetPx: parseInt(e.target.value, 10),
                        })
                      }
                      className="w-full accent-[#0044B8]"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between text-xs text-slate-600 mb-1">
                      <span>Blue Bar Corner Radius</span>
                      <span className="font-mono-tabular">
                        {templateDraft.headerCornerRadiusPx ?? 22} px
                      </span>
                    </div>
                    <input
                      type="range"
                      min="0"
                      max="36"
                      step="1"
                      value={templateDraft.headerCornerRadiusPx ?? 22}
                      onChange={(e) =>
                        setTemplateDraft({
                          ...templateDraft,
                          headerCornerRadiusPx: parseInt(e.target.value, 10),
                        })
                      }
                      className="w-full accent-[#0044B8]"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between text-xs text-slate-600 mb-1">
                      <span>Text Block Vertical Offset</span>
                      <span className="font-mono-tabular">
                        {(templateDraft.detailsOffsetYPx ?? 0) >= 0 ? '+' : ''}
                        {templateDraft.detailsOffsetYPx ?? 0} px
                      </span>
                    </div>
                    <input
                      type="range"
                      min="-20"
                      max="30"
                      step="1"
                      value={templateDraft.detailsOffsetYPx ?? 0}
                      onChange={(e) =>
                        setTemplateDraft({
                          ...templateDraft,
                          detailsOffsetYPx: parseInt(e.target.value, 10),
                        })
                      }
                      className="w-full accent-[#0044B8]"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between text-xs text-slate-600 mb-1">
                      <span>Divider Bar Width</span>
                      <span className="font-mono-tabular">
                        {templateDraft.dividerWidthPx ?? 148} px
                      </span>
                    </div>
                    <input
                      type="range"
                      min="80"
                      max="220"
                      step="2"
                      value={templateDraft.dividerWidthPx ?? 148}
                      onChange={(e) =>
                        setTemplateDraft({
                          ...templateDraft,
                          dividerWidthPx: parseInt(e.target.value, 10),
                        })
                      }
                      className="w-full accent-[#0044B8]"
                    />
                  </div>
                </div>
              </div>

              {/* Institution Header & Signature */}
              <div className="space-y-3 pb-4 border-b border-slate-200">
                <h3 className="text-xs font-semibold text-slate-900">
                  Institution & Signatory
                </h3>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-slate-600 mb-1">Title Line 1</label>
                    <input
                      type="text"
                      value={templateDraft.institutionNameLine1}
                      onChange={(e) =>
                        setTemplateDraft({
                          ...templateDraft,
                          institutionNameLine1: e.target.value,
                        })
                      }
                      className="w-full px-3 py-1.5 text-sm border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-600 mb-1">Title Line 2</label>
                    <input
                      type="text"
                      value={templateDraft.institutionNameLine2}
                      onChange={(e) =>
                        setTemplateDraft({
                          ...templateDraft,
                          institutionNameLine2: e.target.value,
                        })
                      }
                      className="w-full px-3 py-1.5 text-sm border border-slate-200 rounded-lg"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs text-slate-600 mb-1">Tagline</label>
                  <input
                    type="text"
                    value={templateDraft.tagline}
                    onChange={(e) =>
                      setTemplateDraft({ ...templateDraft, tagline: e.target.value })
                    }
                    className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3 items-end">
                  <div>
                    <label className="block text-xs text-slate-600 mb-1">
                      Signatory Title
                    </label>
                    <input
                      type="text"
                      value={templateDraft.signatoryTitle}
                      onChange={(e) =>
                        setTemplateDraft({
                          ...templateDraft,
                          signatoryTitle: e.target.value,
                        })
                      }
                      className="w-full px-3 py-1.5 text-sm border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => signatureInputRef.current?.click()}
                      className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                    >
                      Upload Sign
                    </button>
                    {templateDraft.signatureImageUrl && (
                      <button
                        type="button"
                        onClick={() =>
                          setTemplateDraft({ ...templateDraft, signatureImageUrl: '' })
                        }
                        className="px-2 py-1.5 text-xs text-slate-500 hover:text-slate-900 cursor-pointer"
                      >
                        Reset
                      </button>
                    )}
                    <input
                      ref={signatureInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/svg+xml"
                      onChange={handleSignatureUpload}
                      className="hidden"
                    />
                  </div>
                </div>
              </div>

              {/* Back Side Information */}
              <div className="space-y-3">
                <h3 className="text-xs font-semibold text-slate-900">
                  Back Side Institutional Details
                </h3>
                <div>
                  <label className="block text-xs text-slate-600 mb-1">Address</label>
                  <textarea
                    rows={2}
                    value={templateDraft.backAddress}
                    onChange={(e) =>
                      setTemplateDraft({ ...templateDraft, backAddress: e.target.value })
                    }
                    className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-slate-600 mb-1">Website</label>
                    <input
                      type="text"
                      value={templateDraft.backWebsite}
                      onChange={(e) =>
                        setTemplateDraft({ ...templateDraft, backWebsite: e.target.value })
                      }
                      className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-600 mb-1">Email</label>
                    <input
                      type="text"
                      value={templateDraft.backEmail}
                      onChange={(e) =>
                        setTemplateDraft({ ...templateDraft, backEmail: e.target.value })
                      }
                      className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs text-slate-600 mb-1">Mobile</label>
                  <input
                    type="text"
                    value={templateDraft.backMobile}
                    onChange={(e) =>
                      setTemplateDraft({ ...templateDraft, backMobile: e.target.value })
                    }
                    className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                  />
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => onSaveTemplate(templateDraft)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    Save Layout Settings
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTemplateDraft(DEFAULT_TEMPLATE_CONFIG);
                      onSaveTemplate(DEFAULT_TEMPLATE_CONFIG);
                    }}
                    className="px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                  >
                    Restore Default
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Left Panel Footer Action */}
        <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50/70 flex items-center justify-between gap-3">
          <span className="text-xs text-slate-500 truncate">
            {isNewDraft
              ? 'Unsaved draft'
              : `Generated ${activeStudent.generatedCount} times`}
          </span>
          <button
            type="button"
            disabled={isSaving}
            onClick={handleSaveRecord}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0044B8] hover:bg-[#003594] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            {isSaving
              ? 'Saving...'
              : isNewDraft
              ? 'Save to Registry'
              : 'Save Student'}
          </button>
        </div>
      </aside>

      {/* RIGHT PANEL: Live Preview Stage & A4 Export Toolbar */}
      <section className="no-print flex-1 preview-stage-grid flex flex-col overflow-hidden">
        {/* Top Toolbar */}
        <div className="bg-white border-b border-slate-200 px-5 py-3 flex flex-wrap items-center justify-between gap-3">
          {/* Preview Mode Switcher + Zoom */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {(
                [
                  { id: 'a4', label: 'A4 Print Preview' },
                  { id: 'both', label: 'Front & Back' },
                  { id: 'front', label: 'Front' },
                  { id: 'back', label: 'Back' },
                ] as Array<{ id: PreviewMode; label: string }>
              ).map((mode) => (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => handleModeSwitch(mode.id)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    previewMode === mode.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {mode.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1 border border-slate-200 rounded-lg bg-white px-1.5 py-1">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.45, Number((z - 0.08).toFixed(2))))}
                aria-label="Zoom out"
                className="p-1 text-slate-600 hover:text-slate-900 rounded cursor-pointer"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <span className="text-xs font-mono-tabular text-slate-700 w-11 text-center">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(1.35, Number((z + 0.08).toFixed(2))))}
                aria-label="Zoom in"
                className="p-1 text-slate-600 hover:text-slate-900 rounded cursor-pointer"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Required Download & Print Buttons */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isExporting !== null}
              onClick={() => handleDownloadSidePng('front')}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              {isExporting === 'front_png' ? 'Exporting...' : 'Download Front Side PNG'}
            </button>

            <button
              type="button"
              disabled={isExporting !== null}
              onClick={() => handleDownloadSidePng('back')}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              {isExporting === 'back_png' ? 'Exporting...' : 'Download Back Side PNG'}
            </button>

            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              Print PDF
            </button>

            <button
              type="button"
              disabled={isExporting !== null}
              onClick={handleDownloadPdf}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0044B8] hover:bg-[#003594] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              {isExporting === 'pdf' ? 'Rendering A4 PDF...' : 'Download PDF'}
            </button>
          </div>
        </div>

        {/* Live Interactive Stage */}
        <div className="flex-1 overflow-auto flex flex-col items-center justify-center p-6 lg:p-8">
          {previewMode === 'a4' ? (
            <A4PrintPreview
              student={activeStudent}
              template={templateDraft}
              zoom={zoom}
            />
          ) : (
            <div
              style={{
                transform: `scale(${zoom})`,
                transformOrigin: 'center center',
              }}
              className="flex flex-col xl:flex-row items-center justify-center gap-8 transition-transform duration-150 ease-out"
            >
              {(previewMode === 'both' || previewMode === 'front') && (
                <div className="flex flex-col items-center gap-2.5">
                  <div className="rounded-[18px] shadow-[0_22px_50px_-14px_rgba(15,23,42,0.24)] ring-1 ring-slate-900/5">
                    <StudentIdCard
                      student={activeStudent}
                      template={templateDraft}
                      side="front"
                    />
                  </div>
                  <span className="text-xs font-medium text-slate-500">
                    Front Side · {cardW.toFixed(2)} × {cardH.toFixed(2)} mm
                  </span>
                </div>
              )}

              {(previewMode === 'both' || previewMode === 'back') && (
                <div className="flex flex-col items-center gap-2.5">
                  <div className="rounded-[18px] shadow-[0_22px_50px_-14px_rgba(15,23,42,0.24)] ring-1 ring-slate-900/5">
                    <StudentIdCard
                      student={activeStudent}
                      template={templateDraft}
                      side="back"
                    />
                  </div>
                  <span className="text-xs font-medium text-slate-500">
                    Back Side · {cardW.toFixed(2)} × {cardH.toFixed(2)} mm
                  </span>
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      {/* HIDDEN 1:1 EXPORT CAPTURE TARGETS */}
      <div
        aria-hidden="true"
        className="no-print"
        style={{
          position: 'fixed',
          left: '-9999px',
          top: 0,
          pointerEvents: 'none',
          opacity: 1,
        }}
      >
        <StudentIdCard
          cardRef={frontExportRef}
          student={activeStudent}
          template={templateDraft}
          side="front"
        />
        <StudentIdCard
          cardRef={backExportRef}
          student={activeStudent}
          template={templateDraft}
          side="back"
        />
      </div>

      {/* Dynamic @page print rule matching portrait or landscape A4 */}
      <style>{`@media print { @page { size: A4 ${a4Orientation}; margin: 0; } }`}</style>

      {/* PRINT-ONLY EXACT A4 SHEET (Portrait 210x297mm default) */}
      <div
        className="hidden print-only-sheet"
        style={{
          width: `${a4PageW}mm`,
          height: `${a4PageH}mm`,
        }}
      >
        <div
          style={{
            display: 'flex',
            flexDirection: a4Arrangement === 'stacked' ? 'column' : 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: `${gapMm}mm`,
          }}
        >
          {/* Front Side */}
          <div
            style={{
              width: `${cardW}mm`,
              height: `${cardH}mm`,
              position: 'relative',
              overflow: 'hidden',
              borderRadius: '3.18mm',
              border: templateDraft.showCutBorderOnA4
                ? '0.2mm solid #CBD5E1'
                : 'none',
              boxSizing: 'border-box',
            }}
          >
            <div
              style={{
                width: '340px',
                transform: `scale(${printScale})`,
                transformOrigin: 'top left',
              }}
            >
              <StudentIdCard
                student={activeStudent}
                template={templateDraft}
                side="front"
                flatCorners
              />
            </div>
          </div>

          {/* Back Side */}
          <div
            style={{
              width: `${cardW}mm`,
              height: `${cardH}mm`,
              position: 'relative',
              overflow: 'hidden',
              borderRadius: '3.18mm',
              border: templateDraft.showCutBorderOnA4
                ? '0.2mm solid #CBD5E1'
                : 'none',
              boxSizing: 'border-box',
            }}
          >
            <div
              style={{
                width: '340px',
                transform: `scale(${printScale})`,
                transformOrigin: 'top left',
              }}
            >
              <StudentIdCard
                student={activeStudent}
                template={templateDraft}
                side="back"
                flatCorners
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
