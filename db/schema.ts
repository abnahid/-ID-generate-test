import {
  boolean,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export const adminUsers = pgTable(
  'admin_users',
  {
    id: serial('id').primaryKey(),
    email: text('email').notNull().unique(),
    name: text('name').notNull(),
    passwordHash: text('password_hash').notNull(),
    role: text('role').notNull().default('admin'),
    isActive: boolean('is_active').notNull().default(true),
    lastLoginAt: timestamp('last_login_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('admin_users_email_idx').on(table.email)]
);

export const departments = pgTable(
  'departments',
  {
    id: serial('id').primaryKey(),
    code: text('code').notNull().unique(),
    name: text('name').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('departments_code_idx').on(table.code)]
);

export const academicSessions = pgTable(
  'academic_sessions',
  {
    id: serial('id').primaryKey(),
    label: text('label').notNull().unique(),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('academic_sessions_label_idx').on(table.label)]
);

export const students = pgTable(
  'students',
  {
    id: text('id').primaryKey(),
    studentId: text('student_id').notNull().unique(),
    studentName: text('student_name').notNull(),
    roleLabel: text('role_label').notNull().default('Student'),
    departmentId: integer('department_id')
      .notNull()
      .references(() => departments.id, { onDelete: 'restrict' }),
    sessionId: integer('session_id')
      .notNull()
      .references(() => academicSessions.id, { onDelete: 'restrict' }),
    bloodGroup: text('blood_group').notNull().default('O+'),
    phoneNumber: text('phone_number').notNull().default(''),
    validUpto: text('valid_upto').notNull().default('Spring 2029'),
    generatedCount: integer('generated_count').notNull().default(0),
    lastGeneratedAt: timestamp('last_generated_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('students_student_id_idx').on(table.studentId),
    index('students_department_id_idx').on(table.departmentId),
    index('students_session_id_idx').on(table.sessionId),
    index('students_updated_at_idx').on(table.updatedAt),
  ]
);

export const studentPhotos = pgTable('student_photos', {
  id: serial('id').primaryKey(),
  studentRecordId: text('student_record_id')
    .notNull()
    .unique()
    .references(() => students.id, { onDelete: 'cascade' }),
  photoUrl: text('photo_url').notNull().default(''),
  cropScale: doublePrecision('crop_scale').notNull().default(1),
  cropOffsetX: doublePrecision('crop_offset_x').notNull().default(0),
  cropOffsetY: doublePrecision('crop_offset_y').notNull().default(0),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const qrCodes = pgTable('qr_codes', {
  id: serial('id').primaryKey(),
  studentRecordId: text('student_record_id')
    .notNull()
    .unique()
    .references(() => students.id, { onDelete: 'cascade' }),
  qrContent: text('qr_content').notNull(),
  errorCorrection: text('error_correction').notNull().default('Q'),
  quietZoneModules: integer('quiet_zone_modules').notNull().default(4),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const institutionSettings = pgTable('institution_settings', {
  id: serial('id').primaryKey(),
  institutionNameLine1: text('institution_name_line1').notNull().default('Uttara'),
  institutionNameLine2: text('institution_name_line2').notNull().default('University'),
  tagline: text('tagline').notNull().default('Excellence in Higher Education and Research'),
  signatoryTitle: text('signatory_title').notNull().default('Registrar'),
  signatureImageUrl: text('signature_image_url').notNull().default(''),
  backStatement1: text('back_statement1')
    .notNull()
    .default('This card is the property of Uttara University'),
  backStatement2: text('back_statement2')
    .notNull()
    .default('If misplaced please return to the Registrar Office'),
  backAddress: text('back_address')
    .notNull()
    .default('Plot 5, Sector 16, Turag, Uttara\n(Mirpur Beribadh Road), Dhaka 1230'),
  backWebsite: text('back_website').notNull().default('www.uttarauniversity.edu.bd'),
  backEmail: text('back_email').notNull().default('info@uttarauniversity.edu.bd'),
  backMobile: text('back_mobile').notNull().default('+880 1872 607 350 to 69'),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const idCardTemplates = pgTable('id_card_templates', {
  id: serial('id').primaryKey(),
  name: text('name').notNull().unique(),
  isDefault: boolean('is_default').notNull().default(true),
  showSessionOnFront: boolean('show_session_on_front').notNull().default(false),
  cardWidthMm: doublePrecision('card_width_mm').notNull().default(53.98),
  cardHeightMm: doublePrecision('card_height_mm').notNull().default(85.6),
  a4Orientation: text('a4_orientation').notNull().default('portrait'),
  a4Arrangement: text('a4_arrangement').notNull().default('side-by-side'),
  a4CardGapMm: doublePrecision('a4_card_gap_mm').notNull().default(12),
  showCutBorderOnA4: boolean('show_cut_border_on_a4').notNull().default(true),
  fontScaleAdjust: doublePrecision('font_scale_adjust').notNull().default(1),
  photoDiameterPx: integer('photo_diameter_px').notNull().default(170),
  photoTopPx: integer('photo_top_px').notNull().default(132),
  photoBorderPx: integer('photo_border_px').notNull().default(3),
  headerHeightPct: integer('header_height_pct').notNull().default(47),
  headerInsetPx: integer('header_inset_px').notNull().default(28),
  headerCornerRadiusPx: integer('header_corner_radius_px').notNull().default(22),
  detailsOffsetYPx: integer('details_offset_y_px').notNull().default(0),
  dividerWidthPx: integer('divider_width_px').notNull().default(148),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const idCardGenerationRecords = pgTable(
  'id_card_generation_records',
  {
    id: serial('id').primaryKey(),
    studentRecordId: text('student_record_id').references(() => students.id, {
      onDelete: 'set null',
    }),
    templateId: integer('template_id').references(() => idCardTemplates.id, {
      onDelete: 'set null',
    }),
    generatedByAdminId: integer('generated_by_admin_id').references(() => adminUsers.id, {
      onDelete: 'set null',
    }),
    exportFormat: text('export_format').notNull().default('pdf'),
    cardsCount: integer('cards_count').notNull().default(1),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('generation_records_student_idx').on(table.studentRecordId),
    index('generation_records_created_at_idx').on(table.createdAt),
  ]
);

export const auditLogs = pgTable(
  'audit_logs',
  {
    id: serial('id').primaryKey(),
    adminUserId: integer('admin_user_id').references(() => adminUsers.id, {
      onDelete: 'set null',
    }),
    action: text('action').notNull(),
    entityType: text('entity_type').notNull(),
    entityId: text('entity_id'),
    detailsJson: jsonb('details_json').$type<Record<string, unknown>>(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('audit_logs_admin_user_idx').on(table.adminUserId),
    index('audit_logs_entity_idx').on(table.entityType, table.entityId),
    index('audit_logs_created_at_idx').on(table.createdAt),
  ]
);
