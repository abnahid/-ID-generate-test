export interface PhotoCrop {
  scale: number;
  offsetX: number;
  offsetY: number;
}

export interface StudentRecord {
  id: string;
  studentName: string;
  roleLabel: string;
  studentId: string;
  department: string;
  session: string;
  bloodGroup: string;
  phoneNumber: string;
  validUpto: string;
  photoUrl: string;
  photoCrop: PhotoCrop;
  qrContent: string;
  generatedCount: number;
  lastGeneratedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface TemplateConfig {
  institutionNameLine1: string;
  institutionNameLine2: string;
  tagline: string;
  signatoryTitle: string;
  signatureImageUrl: string;
  showSessionOnFront: boolean;
  backStatement1: string;
  backStatement2: string;
  backAddress: string;
  backWebsite: string;
  backEmail: string;
  backMobile: string;
  cardWidthMm: number;
  cardHeightMm: number;
  a4Orientation: 'portrait' | 'landscape';
  a4Arrangement: 'side-by-side' | 'stacked';
  a4CardGapMm: number;
  showCutBorderOnA4: boolean;
  fontScaleAdjust: number;
  // Adjustable area settings (logical 340px card coordinates)
  photoDiameterPx: number;
  photoTopPx: number;
  photoBorderPx: number;
  headerHeightPct: number;
  headerInsetPx: number;
  headerCornerRadiusPx: number;
  detailsOffsetYPx: number;
  dividerWidthPx: number;
}

export interface DashboardStats {
  totalStudents: number;
  totalGeneratedCards: number;
  recentStudents: StudentRecord[];
  departmentBreakdown: Array<{ department: string; count: number }>;
}

export const DEFAULT_TEMPLATE_CONFIG: TemplateConfig = {
  institutionNameLine1: 'Uttara',
  institutionNameLine2: 'University',
  tagline: 'Excellence in Higher Education and Research',
  signatoryTitle: 'Registrar',
  signatureImageUrl: '',
  showSessionOnFront: false,
  backStatement1: 'This card is the property of Uttara University',
  backStatement2: 'If misplaced please return to the Registrar Office',
  backAddress: 'Plot 5, Sector 16, Turag, Uttara\n(Mirpur Beribadh Road), Dhaka 1230',
  backWebsite: 'www.uttarauniversity.edu.bd',
  backEmail: 'info@uttarauniversity.edu.bd',
  backMobile: '+880 1872 607 350 to 69',
  cardWidthMm: 53.98,
  cardHeightMm: 85.6,
  a4Orientation: 'portrait',
  a4Arrangement: 'side-by-side',
  a4CardGapMm: 12,
  showCutBorderOnA4: true,
  fontScaleAdjust: 1,
  photoDiameterPx: 170,
  photoTopPx: 132,
  photoBorderPx: 3,
  headerHeightPct: 47,
  headerInsetPx: 28,
  headerCornerRadiusPx: 22,
  detailsOffsetYPx: 0,
  dividerWidthPx: 148,
};
