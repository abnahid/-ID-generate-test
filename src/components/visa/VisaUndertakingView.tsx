import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Download,
  FileCode2,
  PanelLeftClose,
  PanelLeftOpen,
  Printer,
  RotateCcw,
  Save,
  Trash2,
} from 'lucide-react';
import type { StudentRecord } from '../../types/student';
import { buildFilledVisaPdfBytes } from './visaPdfGenerator';

interface VisaUndertakingViewProps {
  students: StudentRecord[];
  onNotify: (type: 'success' | 'error', message: string) => void;
}

type PurposeOption =
  | 'TOURISM'
  | 'BUSINESS'
  | 'MEDICAL TREATMENT'
  | 'CONFERENCE'
  | 'STUDY'
  | 'OTHER';

interface VisaFormState {
  applicantName: string;
  passportNo: string;
  nationality: string;
  dateOfBirth: string;
  address: string;
  purposeSelect: PurposeOption;
  customPurpose: string;
  returnCountry: string;
  place: string;
  applicationDate: string;
}

const STORAGE_KEY = 'visa_undertaking_form_data_v1';
const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

const SAMPLE_STATE: VisaFormState = {
  applicantName: 'DEMO APPLICANT NAME',
  passportNo: 'A01234567',
  nationality: 'BANGLADESHI',
  dateOfBirth: '2000-01-15',
  address: 'DEMO HOUSE 10, ROAD 5, DHANMONDI, DHAKA 1205',
  purposeSelect: 'TOURISM',
  customPurpose: '',
  returnCountry: 'BANGLADESH',
  place: 'DHAKA',
  applicationDate: '2026-12-15',
};

const EMPTY_STATE: VisaFormState = {
  applicantName: '',
  passportNo: '',
  nationality: 'BANGLADESHI',
  dateOfBirth: '',
  address: '',
  purposeSelect: 'TOURISM',
  customPurpose: '',
  returnCountry: 'BANGLADESH',
  place: 'DHAKA',
  applicationDate: '',
};

function formatDateUpper(isoDate: string): string {
  if (!isoDate) return '';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return '';
  const year = parts[0];
  const monthIdx = parseInt(parts[1], 10) - 1;
  const day = parts[2].padStart(2, '0');
  if (Number.isNaN(monthIdx) || monthIdx < 0 || monthIdx > 11) return '';
  return `${day}-${MONTHS[monthIdx]}-${year}`;
}

let measureCtx: CanvasRenderingContext2D | null = null;
function measureHelveticaWidthPt(text: string, fontSizePt: number): number {
  if (typeof document === 'undefined') return text.length * fontSizePt * 0.62;
  if (!measureCtx) {
    const canvas = document.createElement('canvas');
    measureCtx = canvas.getContext('2d');
  }
  if (!measureCtx) return text.length * fontSizePt * 0.62;
  measureCtx.font = `${fontSizePt}pt Helvetica, Arial, sans-serif`;
  return measureCtx.measureText(text).width * 0.75;
}

function getFittedSingleLinePt(text: string, maxWidthPt: number, maxPt = 9.75, minPt = 6.25): number {
  const clean = text.trim();
  if (!clean) return maxPt;
  let size = maxPt;
  while (size > minPt && measureHelveticaWidthPt(clean, size) > maxWidthPt) {
    size -= 0.25;
  }
  return size;
}

function getFittedTableCellStyle(text: string, maxWidthPt = 321): { fontSizePt: number; twoLine: boolean } {
  const clean = text.trim();
  if (!clean) return { fontSizePt: 9.75, twoLine: false };
  for (let size = 9.75; size >= 7.25; size -= 0.25) {
    if (measureHelveticaWidthPt(clean, size) <= maxWidthPt) {
      return { fontSizePt: size, twoLine: false };
    }
  }
  for (let size = 7.75; size >= 5.25; size -= 0.25) {
    if (measureHelveticaWidthPt(clean, size) <= maxWidthPt * 1.92) {
      return { fontSizePt: size, twoLine: true };
    }
  }
  return { fontSizePt: 5.25, twoLine: true };
}

export const VisaUndertakingView: React.FC<VisaUndertakingViewProps> = ({
  students,
  onNotify,
}) => {
  const [form, setForm] = useState<VisaFormState>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        return { ...EMPTY_STATE, ...JSON.parse(saved) };
      }
    } catch {
      // Ignore invalid localStorage payload
    }
    return EMPTY_STATE;
  });

  const [errors, setErrors] = useState<Partial<Record<keyof VisaFormState, string>>>({});
  const [panelCollapsed, setPanelCollapsed] = useState(false);
  const [isExportingPdf, setIsExportingPdf] = useState(false);

  const fieldRefs = useRef<
    Partial<Record<keyof VisaFormState, HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement | null>>
  >({});

  useEffect(() => {
    setErrors({});
  }, [form.purposeSelect]);

  const setField = <K extends keyof VisaFormState>(key: K, value: VisaFormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const upperName = form.applicantName.trim().toUpperCase();
  const upperPassport = form.passportNo.trim().toUpperCase();
  const upperNationality = form.nationality.trim().toUpperCase();
  const formattedDob = formatDateUpper(form.dateOfBirth);
  const upperAddress = form.address.trim().toUpperCase();
  const upperPurpose =
    form.purposeSelect === 'OTHER'
      ? form.customPurpose.trim().toUpperCase()
      : form.purposeSelect.trim().toUpperCase();
  const upperReturnCountry = form.returnCountry.trim().toUpperCase();
  const upperPlace = form.place.trim().toUpperCase();
  const formattedAppDate = formatDateUpper(form.applicationDate);
  const placeAndDate = [upperPlace, formattedAppDate].filter(Boolean).join(', ');

  const passportFormatWarning =
    upperPassport.length > 0 && !/^[A-Z][A-Z0-9]{7,8}$/.test(upperPassport);

  const validateFields = (): boolean => {
    const required: Array<{ key: keyof VisaFormState; label: string }> = [
      { key: 'applicantName', label: 'Name (As per passport)' },
      { key: 'passportNo', label: 'Passport No' },
      { key: 'nationality', label: 'Nationality' },
      { key: 'dateOfBirth', label: 'Date of Birth' },
      { key: 'address', label: 'Address in Bangladesh' },
      { key: 'purposeSelect', label: 'Purpose of Visit' },
      ...(form.purposeSelect === 'OTHER'
        ? [{ key: 'customPurpose' as keyof VisaFormState, label: 'Specify Purpose' }]
        : []),
      { key: 'returnCountry', label: 'Return Country' },
      { key: 'place', label: 'Place' },
      { key: 'applicationDate', label: 'Date of Application' },
    ];

    const nextErrors: Partial<Record<keyof VisaFormState, string>> = {};
    let firstInvalidKey: keyof VisaFormState | null = null;

    for (const item of required) {
      if (!String(form[item.key] || '').trim()) {
        nextErrors[item.key] = `${item.label} is required.`;
        if (!firstInvalidKey) firstInvalidKey = item.key;
      }
    }

    setErrors(nextErrors);

    if (firstInvalidKey) {
      setPanelCollapsed(false);
      setTimeout(() => {
        const target = fieldRefs.current[firstInvalidKey!];
        target?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        target?.focus();
      }, 40);
      onNotify('error', 'Please fill in all required fields highlighted in red.');
      return false;
    }

    return true;
  };

  const handleDownloadPdf = async () => {
    if (!validateFields() || isExportingPdf) return;
    setIsExportingPdf(true);
    try {
      const pdfBytes = await buildFilledVisaPdfBytes({
        applicantName: upperName,
        passportNo: upperPassport,
        nationality: upperNationality,
        dateOfBirthFormatted: formattedDob,
        address: upperAddress,
        purpose: upperPurpose,
        returnCountry: upperReturnCountry,
        placeAndDate,
      });

      const blob = new Blob([new Uint8Array(pdfBytes)], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      const safePassport = (upperPassport || 'DOCUMENT').replace(/[^A-Z0-9_-]/g, '_');
      const filename = `Visa-Undertaking-Form-${safePassport}.pdf`;

      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      setTimeout(() => URL.revokeObjectURL(url), 1000);

      onNotify('success', `Exported ${filename} on your original PDF template.`);
    } catch {
      onNotify('error', 'Failed to generate PDF on the original template.');
    } finally {
      setIsExportingPdf(false);
    }
  };

  const handleSaveData = () => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(form));
      onNotify('success', 'Visa form draft saved in browser storage.');
    } catch {
      onNotify('error', 'Could not save form draft.');
    }
  };

  const handleClear = () => {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore storage removal errors
    }
    setForm(EMPTY_STATE);
    setErrors({});
    onNotify('success', 'Form fields cleared.');
  };

  const handleLoadDemo = () => {
    setForm(SAMPLE_STATE);
    setErrors({});
    onNotify('success', 'Loaded demo student data.');
  };

  const handlePrint = () => {
    if (!validateFields()) return;
    window.print();
  };

  const renderPaperSheet = () => {
    const introNameSize = getFittedSingleLinePt(upperName, 218, 9.75, 6.25);
    const purposeSize = getFittedSingleLinePt(upperPurpose, 260, 9.75, 6.25);
    const returnSize = getFittedSingleLinePt(upperReturnCountry, 214, 9.75, 6.25);
    const placeSize = getFittedSingleLinePt(placeAndDate, 128, 9.75, 6.25);

    const tableRows: Array<{ label: string; value: string }> = [
      { label: 'Name (As per passport)', value: upperName },
      { label: 'Passport No', value: upperPassport },
      { label: 'Nationality', value: upperNationality },
      { label: 'Date of Birth', value: formattedDob },
      { label: 'Address in Bangladesh', value: upperAddress },
    ];

    return (
      <article
        style={{
          width: '612pt',
          minHeight: '792pt',
          backgroundColor: '#FFFFFF',
          padding: '48pt 56pt 48pt 76.6pt',
          fontFamily: 'Helvetica, "Helvetica Neue", Arial, sans-serif',
          fontSize: '11pt',
          lineHeight: 1.24,
          color: '#000000',
          boxSizing: 'border-box',
        }}
      >
        <h2
          style={{
            textAlign: 'center',
            fontSize: '11pt',
            fontWeight: 700,
            textDecoration: 'underline',
            textUnderlineOffset: '2pt',
            margin: '0 0 27pt',
            fontFamily: 'Helvetica, "Helvetica Neue", Arial, sans-serif',
          }}
        >
          VISA UNDERTAKING FORM
        </h2>

        <p style={{ margin: '0 0 15pt', textAlign: 'justify' }}>
          I, (Applicant&rsquo;s Name){' '}
          <span
            style={{
              display: 'inline-block',
              borderBottom: '0.8pt solid #000000',
              width: '222pt',
              textAlign: 'center',
              fontSize: `${introNameSize}pt`,
              lineHeight: 1.05,
              verticalAlign: 'baseline',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
            }}
          >
            {upperName || '\u00A0'}
          </span>
          , hereby undertake that, I shall utilise my visit only for the purpose of which, Visa has
          been applied. I also declare that I am residing in under the jurisdiction of High
          Commission of India, Dhaka on the date of making this application and that all the
          information given by me here is accurate, complete and true to my knowledge.
        </p>

        <h3
          style={{
            fontSize: '11pt',
            fontWeight: 700,
            margin: '0 0 7pt',
            fontFamily: 'Helvetica, "Helvetica Neue", Arial, sans-serif',
          }}
        >
          1. Personal Details
        </h3>
        <table
          style={{
            width: '479.3pt',
            borderCollapse: 'collapse',
            margin: '0 0 13pt',
            tableLayout: 'fixed',
          }}
        >
          <tbody>
            {tableRows.map(({ label, value }) => {
              const cellFit = getFittedTableCellStyle(value, 321);
              return (
                <tr key={label} style={{ height: '19.2pt' }}>
                  <td
                    style={{
                      width: '145.5pt',
                      height: '19.2pt',
                      border: '0.5pt solid #000000',
                      padding: '0 4pt 0 2.85pt',
                      verticalAlign: 'middle',
                      fontSize: '11pt',
                      lineHeight: 1.1,
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {label}
                  </td>
                  <td
                    style={{
                      width: '333.8pt',
                      height: '19.2pt',
                      border: '0.5pt solid #000000',
                      padding: '1pt 5pt 1pt 6pt',
                      verticalAlign: 'middle',
                      fontSize: `${cellFit.fontSizePt}pt`,
                      lineHeight: cellFit.twoLine ? 1.12 : 1.1,
                      wordBreak: 'break-word',
                      overflowWrap: 'anywhere',
                    }}
                  >
                    {value}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>

        <h3
          style={{
            fontSize: '11pt',
            fontWeight: 700,
            margin: '0 0 8pt',
            fontFamily: 'Helvetica, "Helvetica Neue", Arial, sans-serif',
          }}
        >
          2. Purpose of Visit
        </h3>
        <p style={{ margin: '0 0 2.5pt', whiteSpace: 'nowrap' }}>
          I wish to visit India for the purpose of{' '}
          <span
            style={{
              display: 'inline-block',
              borderBottom: '0.8pt solid #000000',
              width: '266pt',
              textAlign: 'center',
              fontSize: `${purposeSize}pt`,
              lineHeight: 1.05,
              verticalAlign: 'baseline',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
            }}
          >
            {upperPurpose || '\u00A0'}
          </span>
        </p>
        <p style={{ fontStyle: 'italic', fontSize: '10.5pt', margin: '0 0 15pt' }}>
          (state the purpose of your visit, e.g., tourism, business, medical treatment, conference
          etc.)
        </p>

        <h3
          style={{
            fontSize: '11pt',
            fontWeight: 700,
            margin: '0 0 8pt',
            fontFamily: 'Helvetica, "Helvetica Neue", Arial, sans-serif',
          }}
        >
          3. Return to Home Country
        </h3>
        <p style={{ margin: '0 0 14pt', textAlign: 'justify' }}>
          I undertake to return to my home country immediately upon the completion of my visit, and
          I confirm that I have no intention of overstaying my visa in India. I will return to{' '}
          <span
            style={{
              display: 'inline-block',
              borderBottom: '0.8pt solid #000000',
              width: '218pt',
              textAlign: 'center',
              fontSize: `${returnSize}pt`,
              lineHeight: 1.05,
              verticalAlign: 'baseline',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
            }}
          >
            {upperReturnCountry || '\u00A0'}
          </span>
          .
        </p>

        <h3
          style={{
            fontSize: '11pt',
            fontWeight: 700,
            margin: '0 0 8pt',
            fontFamily: 'Helvetica, "Helvetica Neue", Arial, sans-serif',
          }}
        >
          4. Compliance with Indian Laws
        </h3>
        <p style={{ margin: '0 0 14pt', textAlign: 'justify' }}>
          I hereby pledge to fully comply with the laws, regulations, and customs of India during
          my stay. I acknowledge that I will not engage in any activity that is prohibited under
          Indian law and will respect the local customs and culture.
        </p>

        <h3
          style={{
            fontSize: '11pt',
            fontWeight: 700,
            margin: '0 0 8pt',
            fontFamily: 'Helvetica, "Helvetica Neue", Arial, sans-serif',
          }}
        >
          5. Acknowledgment and Declaration
        </h3>
        <p style={{ margin: '0 0 13pt', textAlign: 'justify' }}>
          I understand that any violation of Indian laws or regulations may lead to the cancellation
          of my visa and may affect my future eligibility for a visa to India.
        </p>
        <p style={{ margin: '0 0 13pt', textAlign: 'justify' }}>
          I declare that all information provided in my visa application is accurate and truthful
          to the best of my knowledge. I understand that providing false or misleading information
          may result in the denial of my visa application.
        </p>
        <p style={{ margin: '0 0 28pt', textAlign: 'justify' }}>
          I undertake to adhere to all the terms and conditions of my visa and will ensure that I
          leave India before the expiration of my authorized stay.
        </p>

        <div style={{ marginBottom: '26pt' }}>
          <div>
            Signature of Applicant:{' '}
            <span
              style={{
                display: 'inline-block',
                borderBottom: '0.8pt solid #000000',
                width: '216pt',
                lineHeight: 1.05,
              }}
            >
              &nbsp;
            </span>
          </div>
          <div style={{ marginLeft: '106.5pt', marginTop: '2.5pt', fontSize: '9pt' }}>
            (In case of minor applicants, both parents to sign)
          </div>
        </div>

        <div>
          Place and Date:{' '}
          <span
            style={{
              display: 'inline-block',
              borderBottom: '0.8pt solid #000000',
              width: '134pt',
              paddingLeft: '4pt',
              textAlign: 'left',
              fontSize: `${placeSize}pt`,
              lineHeight: 1.05,
              whiteSpace: 'nowrap',
              overflow: 'hidden',
            }}
          >
            {placeAndDate || '\u00A0'}
          </span>
        </div>
      </article>
    );
  };

  return (
    <div className="flex flex-col lg:flex-row h-[calc(100vh-64px)] min-h-[680px] overflow-hidden">
      {/* Collapsible Sidebar Form Panel */}
      {!panelCollapsed && (
        <aside className="no-print w-full lg:w-[350px] shrink-0 bg-white border-b lg:border-b-0 lg:border-r border-slate-200 flex flex-col h-full overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-xs font-bold text-slate-900">
                Visa Undertaking Form
              </h2>
              <p className="text-[11px] text-slate-500">
                High Commission of India, Dhaka
              </p>
            </div>
            <button
              type="button"
              onClick={() => setPanelCollapsed(true)}
              title="Collapse Form Sidebar"
              className="hidden lg:inline-flex p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-200/60 rounded-md cursor-pointer"
            >
              <PanelLeftClose className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-3.5">
            {students.length > 0 && (
              <div className="pb-3 border-b border-slate-200">
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  Prefill Name from Student Registry (Optional)
                </label>
                <select
                  defaultValue=""
                  onChange={(e) => {
                    const matched = students.find((s) => s.id === e.target.value);
                    if (matched) {
                      setField('applicantName', matched.studentName.toUpperCase());
                    }
                  }}
                  className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0044B8]/20 focus:border-[#0044B8]"
                >
                  <option value="">Select a student to fill name...</option>
                  {students.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.studentName} · {s.studentId}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label htmlFor="visa-name" className="block text-xs font-medium text-slate-700 mb-1">
                Name (As per passport) <span className="text-red-600">*</span>
              </label>
              <input
                id="visa-name"
                ref={(el) => {
                  fieldRefs.current.applicantName = el;
                }}
                type="text"
                value={form.applicantName}
                onChange={(e) => setField('applicantName', e.target.value)}
                placeholder="e.g. DEFAULT APPLICANT NAME"
                className={`w-full px-3 py-1.5 text-xs border rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0044B8]/20 ${
                  errors.applicantName
                    ? 'border-red-500 bg-red-50'
                    : 'border-slate-200 focus:border-[#0044B8]'
                }`}
              />
              {errors.applicantName && (
                <p className="mt-1 text-[11px] text-red-600 font-medium">{errors.applicantName}</p>
              )}
            </div>

            <div>
              <label htmlFor="visa-passport" className="block text-xs font-medium text-slate-700 mb-1">
                Passport No <span className="text-red-600">*</span>
              </label>
              <input
                id="visa-passport"
                ref={(el) => {
                  fieldRefs.current.passportNo = el;
                }}
                type="text"
                value={form.passportNo}
                onChange={(e) => setField('passportNo', e.target.value)}
                placeholder="e.g. A01234567"
                className={`w-full px-3 py-1.5 text-xs border rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0044B8]/20 ${
                  errors.passportNo
                    ? 'border-red-500 bg-red-50'
                    : 'border-slate-200 focus:border-[#0044B8]'
                }`}
              />
              {errors.passportNo && (
                <p className="mt-1 text-[11px] text-red-600 font-medium">{errors.passportNo}</p>
              )}
              {passportFormatWarning && (
                <p className="mt-1.5 flex items-start gap-1.5 rounded-md bg-amber-50 border border-amber-200 px-2.5 py-1.5 text-[11px] text-amber-800">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>
                    Expected 1 letter + 7–8 alphanumeric chars (e.g., A01234567). Override allowed.
                  </span>
                </p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label
                  htmlFor="visa-nationality"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Nationality <span className="text-red-600">*</span>
                </label>
                <input
                  id="visa-nationality"
                  ref={(el) => {
                    fieldRefs.current.nationality = el;
                  }}
                  type="text"
                  value={form.nationality}
                  onChange={(e) => setField('nationality', e.target.value)}
                  placeholder="BANGLADESHI"
                  className={`w-full px-2.5 py-1.5 text-xs border rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0044B8]/20 ${
                    errors.nationality
                      ? 'border-red-500 bg-red-50'
                      : 'border-slate-200 focus:border-[#0044B8]'
                  }`}
                />
                {errors.nationality && (
                  <p className="mt-1 text-[11px] text-red-600">{errors.nationality}</p>
                )}
              </div>

              <div>
                <label htmlFor="visa-dob" className="block text-xs font-medium text-slate-700 mb-1">
                  Date of Birth <span className="text-red-600">*</span>
                </label>
                <input
                  id="visa-dob"
                  ref={(el) => {
                    fieldRefs.current.dateOfBirth = el;
                  }}
                  type="date"
                  value={form.dateOfBirth}
                  onChange={(e) => setField('dateOfBirth', e.target.value)}
                  className={`w-full px-2.5 py-1.5 text-xs border rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0044B8]/20 ${
                    errors.dateOfBirth
                      ? 'border-red-500 bg-red-50'
                      : 'border-slate-200 focus:border-[#0044B8]'
                  }`}
                />
                {errors.dateOfBirth && (
                  <p className="mt-1 text-[11px] text-red-600">{errors.dateOfBirth}</p>
                )}
              </div>
            </div>

            <div>
              <label htmlFor="visa-address" className="block text-xs font-medium text-slate-700 mb-1">
                Address in Bangladesh <span className="text-red-600">*</span>
              </label>
              <textarea
                id="visa-address"
                ref={(el) => {
                  fieldRefs.current.address = el;
                }}
                rows={2}
                value={form.address}
                onChange={(e) => setField('address', e.target.value)}
                placeholder="e.g. HOUSE 10, ROAD 5, DHANMONDI, DHAKA 1205"
                className={`w-full px-3 py-1.5 text-xs border rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0044B8]/20 ${
                  errors.address
                    ? 'border-red-500 bg-red-50'
                    : 'border-slate-200 focus:border-[#0044B8]'
                }`}
              />
              {errors.address && (
                <p className="mt-1 text-[11px] text-red-600 font-medium">{errors.address}</p>
              )}
            </div>

            <div>
              <label htmlFor="visa-purpose" className="block text-xs font-medium text-slate-700 mb-1">
                Purpose of Visit <span className="text-red-600">*</span>
              </label>
              <select
                id="visa-purpose"
                ref={(el) => {
                  fieldRefs.current.purposeSelect = el;
                }}
                value={form.purposeSelect}
                onChange={(e) => setField('purposeSelect', e.target.value as PurposeOption)}
                className="w-full px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0044B8]/20 focus:border-[#0044B8]"
              >
                <option value="TOURISM">Tourism</option>
                <option value="BUSINESS">Business</option>
                <option value="MEDICAL TREATMENT">Medical Treatment</option>
                <option value="CONFERENCE">Conference</option>
                <option value="STUDY">Study</option>
                <option value="OTHER">Other</option>
              </select>
            </div>

            {form.purposeSelect === 'OTHER' && (
              <div>
                <label
                  htmlFor="visa-custom-purpose"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Specify Purpose <span className="text-red-600">*</span>
                </label>
                <input
                  id="visa-custom-purpose"
                  ref={(el) => {
                    fieldRefs.current.customPurpose = el;
                  }}
                  type="text"
                  value={form.customPurpose}
                  onChange={(e) => setField('customPurpose', e.target.value)}
                  placeholder="e.g. FAMILY VISIT"
                  className={`w-full px-3 py-1.5 text-xs border rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0044B8]/20 ${
                    errors.customPurpose
                      ? 'border-red-500 bg-red-50'
                      : 'border-slate-200 focus:border-[#0044B8]'
                  }`}
                />
                {errors.customPurpose && (
                  <p className="mt-1 text-[11px] text-red-600 font-medium">
                    {errors.customPurpose}
                  </p>
                )}
              </div>
            )}

            <div>
              <label htmlFor="visa-return" className="block text-xs font-medium text-slate-700 mb-1">
                Return Country <span className="text-red-600">*</span>
              </label>
              <input
                id="visa-return"
                ref={(el) => {
                  fieldRefs.current.returnCountry = el;
                }}
                type="text"
                value={form.returnCountry}
                onChange={(e) => setField('returnCountry', e.target.value)}
                className={`w-full px-3 py-1.5 text-xs border rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0044B8]/20 ${
                  errors.returnCountry
                    ? 'border-red-500 bg-red-50'
                    : 'border-slate-200 focus:border-[#0044B8]'
                }`}
              />
              {errors.returnCountry && (
                <p className="mt-1 text-[11px] text-red-600">{errors.returnCountry}</p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label htmlFor="visa-place" className="block text-xs font-medium text-slate-700 mb-1">
                  Place <span className="text-red-600">*</span>
                </label>
                <input
                  id="visa-place"
                  ref={(el) => {
                    fieldRefs.current.place = el;
                  }}
                  type="text"
                  value={form.place}
                  onChange={(e) => setField('place', e.target.value)}
                  className={`w-full px-2.5 py-1.5 text-xs border rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0044B8]/20 ${
                    errors.place
                      ? 'border-red-500 bg-red-50'
                      : 'border-slate-200 focus:border-[#0044B8]'
                  }`}
                />
                {errors.place && <p className="mt-1 text-[11px] text-red-600">{errors.place}</p>}
              </div>

              <div>
                <label
                  htmlFor="visa-app-date"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Date of Application <span className="text-red-600">*</span>
                </label>
                <input
                  id="visa-app-date"
                  ref={(el) => {
                    fieldRefs.current.applicationDate = el;
                  }}
                  type="date"
                  value={form.applicationDate}
                  onChange={(e) => setField('applicationDate', e.target.value)}
                  className={`w-full px-2.5 py-1.5 text-xs border rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0044B8]/20 ${
                    errors.applicationDate
                      ? 'border-red-500 bg-red-50'
                      : 'border-slate-200 focus:border-[#0044B8]'
                  }`}
                />
                {errors.applicationDate && (
                  <p className="mt-1 text-[11px] text-red-600">{errors.applicationDate}</p>
                )}
              </div>
            </div>
          </div>

          <div className="p-4 border-t border-slate-200 bg-slate-50/70 space-y-2">
            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={isExportingPdf}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#0044B8] hover:bg-[#003594] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              {isExportingPdf ? 'Generating PDF...' : 'Generate & Download PDF'}
            </button>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleSaveData}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                Save Data
              </button>
              <button
                type="button"
                onClick={handleClear}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-600 bg-white border border-slate-200 hover:text-red-600 hover:border-red-200 rounded-lg cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Clear
              </button>
            </div>
          </div>
        </aside>
      )}

      {/* Right Stage: Live A4 Preview & Toolbar */}
      <section className="no-print flex-1 min-w-0 flex flex-col preview-stage-grid overflow-hidden">
        <div className="h-12 px-5 bg-white/95 border-b border-slate-200 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            {panelCollapsed && (
              <button
                type="button"
                onClick={() => setPanelCollapsed(false)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md cursor-pointer"
              >
                <PanelLeftOpen className="w-3.5 h-3.5" />
                Open Form
              </button>
            )}
            <span className="text-xs font-medium text-slate-600 truncate">
              Original PDF Template Preview · Blank Applicant Signature Line
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleLoadDemo}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 bg-white border border-slate-200 rounded-md cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Demo Data
            </button>
            <a
              href="/visa-undertaking-generator.html"
              download="visa-undertaking-generator.html"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:text-slate-900 bg-white border border-slate-200 rounded-md"
            >
              <FileCode2 className="w-3.5 h-3.5" />
              Embeddable HTML
            </a>
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-md cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              Print
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-auto p-6 lg:p-8 flex justify-center items-start">
          <div className="shadow-[0_20px_50px_-14px_rgba(15,23,42,0.22)] ring-1 ring-slate-900/10 origin-top">
            {renderPaperSheet()}
          </div>
        </div>
      </section>

      {/* Print-Only Exact Template Sheet */}
      <style>{`@media print { @page { size: letter portrait; margin: 0; } }`}</style>
      <div className="hidden print-only-sheet">{renderPaperSheet()}</div>
    </div>
  );
};
