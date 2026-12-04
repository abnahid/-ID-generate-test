-- Seed initial departments
INSERT INTO "departments" ("code", "name")
VALUES
  ('CSE', 'Computer Science & Engineering'),
  ('BBA', 'Business Administration'),
  ('EEE', 'Electrical & Electronic Engineering')
ON CONFLICT ("code") DO NOTHING;
--> statement-breakpoint

-- Seed initial academic sessions
INSERT INTO "academic_sessions" ("label", "is_active")
VALUES
  ('Spring 2024', true),
  ('Fall 2024', true),
  ('Spring 2025', true)
ON CONFLICT ("label") DO NOTHING;
--> statement-breakpoint

-- Seed initial institution settings (only if table is empty)
INSERT INTO "institution_settings" (
  "institution_name_line1",
  "institution_name_line2",
  "tagline",
  "signatory_title",
  "signature_image_url",
  "back_statement1",
  "back_statement2",
  "back_address",
  "back_website",
  "back_email",
  "back_mobile"
)
SELECT
  'Uttara',
  'University',
  'Excellence in Higher Education and Research',
  'Registrar',
  '',
  'This card is the property of Uttara University',
  'If misplaced please return to the Registrar Office',
  E'Plot 5, Sector 16, Turag, Uttara\n(Mirpur Beribadh Road), Dhaka 1230',
  'www.uttarauniversity.edu.bd',
  'info@uttarauniversity.edu.bd',
  '+880 1872 607 350 to 69'
WHERE NOT EXISTS (SELECT 1 FROM "institution_settings");
--> statement-breakpoint

-- Seed default ID card template
INSERT INTO "id_card_templates" (
  "name",
  "is_default",
  "show_session_on_front",
  "card_width_mm",
  "card_height_mm",
  "a4_orientation",
  "a4_arrangement",
  "a4_card_gap_mm",
  "show_cut_border_on_a4",
  "font_scale_adjust",
  "photo_diameter_px",
  "photo_top_px",
  "photo_border_px",
  "header_height_pct",
  "header_inset_px",
  "header_corner_radius_px",
  "details_offset_y_px",
  "divider_width_px"
)
VALUES (
  'Uttara University Default',
  true,
  false,
  53.98,
  85.6,
  'portrait',
  'side-by-side',
  12,
  true,
  1,
  170,
  132,
  3,
  47,
  28,
  22,
  0,
  148
)
ON CONFLICT ("name") DO NOTHING;
--> statement-breakpoint

-- Seed initial 3 students migrated from legacy registry.json
INSERT INTO "students" (
  "id",
  "student_id",
  "student_name",
  "role_label",
  "department_id",
  "session_id",
  "blood_group",
  "phone_number",
  "valid_upto",
  "generated_count",
  "last_generated_at",
  "created_at",
  "updated_at"
)
SELECT
  'stu-2241171235',
  '2241171235',
  'ABDUL JABBAR AL NAHID',
  'Student',
  (SELECT "id" FROM "departments" WHERE "code" = 'CSE' LIMIT 1),
  (SELECT "id" FROM "academic_sessions" WHERE "label" = 'Spring 2024' LIMIT 1),
  'O+',
  '+880 1711 245890',
  'Spring 2028',
  4,
  '2026-12-02T19:02:57.484Z'::timestamptz,
  '2026-11-26T19:02:57.484Z'::timestamptz,
  '2026-12-04T19:02:57.484Z'::timestamptz
WHERE NOT EXISTS (SELECT 1 FROM "students" WHERE "id" = 'stu-2241171235')
ON CONFLICT ("student_id") DO NOTHING;
--> statement-breakpoint

INSERT INTO "students" (
  "id",
  "student_id",
  "student_name",
  "role_label",
  "department_id",
  "session_id",
  "blood_group",
  "phone_number",
  "valid_upto",
  "generated_count",
  "last_generated_at",
  "created_at",
  "updated_at"
)
SELECT
  'stu-2241180412',
  '2241180412',
  'NUSRAT JAHAN TASNIM',
  'Student',
  (SELECT "id" FROM "departments" WHERE "code" = 'BBA' LIMIT 1),
  (SELECT "id" FROM "academic_sessions" WHERE "label" = 'Fall 2024' LIMIT 1),
  'A+',
  '+880 1819 652104',
  'Fall 2028',
  2,
  '2026-11-29T19:02:57.484Z'::timestamptz,
  '2026-11-29T19:02:57.484Z'::timestamptz,
  '2026-11-29T19:02:57.484Z'::timestamptz
WHERE NOT EXISTS (SELECT 1 FROM "students" WHERE "id" = 'stu-2241180412')
ON CONFLICT ("student_id") DO NOTHING;
--> statement-breakpoint

INSERT INTO "students" (
  "id",
  "student_id",
  "student_name",
  "role_label",
  "department_id",
  "session_id",
  "blood_group",
  "phone_number",
  "valid_upto",
  "generated_count",
  "last_generated_at",
  "created_at",
  "updated_at"
)
SELECT
  'stu-2241150983',
  '2241150983',
  'TANVIR AHMED CHOWDHURY',
  'Student',
  (SELECT "id" FROM "departments" WHERE "code" = 'EEE' LIMIT 1),
  (SELECT "id" FROM "academic_sessions" WHERE "label" = 'Spring 2024' LIMIT 1),
  'B+',
  '+880 1912 774319',
  'Spring 2028',
  1,
  '2026-12-02T19:02:57.484Z'::timestamptz,
  '2026-12-02T19:02:57.484Z'::timestamptz,
  '2026-12-02T19:02:57.484Z'::timestamptz
WHERE NOT EXISTS (SELECT 1 FROM "students" WHERE "id" = 'stu-2241150983')
ON CONFLICT ("student_id") DO NOTHING;
--> statement-breakpoint

-- Seed student photos
INSERT INTO "student_photos" ("student_record_id", "photo_url", "crop_scale", "crop_offset_x", "crop_offset_y")
SELECT 'stu-2241171235', '/src/assets/images/student_portrait_male_1_1796405325259.jpg', 1, 0, 0
WHERE EXISTS (SELECT 1 FROM "students" WHERE "id" = 'stu-2241171235')
ON CONFLICT ("student_record_id") DO NOTHING;
--> statement-breakpoint

INSERT INTO "student_photos" ("student_record_id", "photo_url", "crop_scale", "crop_offset_x", "crop_offset_y")
SELECT 'stu-2241180412', '/src/assets/images/student_portrait_female_1_1796405325121.jpg', 1, 0, 0
WHERE EXISTS (SELECT 1 FROM "students" WHERE "id" = 'stu-2241180412')
ON CONFLICT ("student_record_id") DO NOTHING;
--> statement-breakpoint

INSERT INTO "student_photos" ("student_record_id", "photo_url", "crop_scale", "crop_offset_x", "crop_offset_y")
SELECT 'stu-2241150983', '/src/assets/images/student_portrait_male_2_1796405326187.jpg', 1, 0, 0
WHERE EXISTS (SELECT 1 FROM "students" WHERE "id" = 'stu-2241150983')
ON CONFLICT ("student_record_id") DO NOTHING;
--> statement-breakpoint

-- Seed student QR codes
INSERT INTO "qr_codes" ("student_record_id", "qr_content", "error_correction", "quiet_zone_modules")
SELECT 'stu-2241171235', 'Name: ABDUL JABBAR AL NAHID ID: 2241171235', 'Q', 4
WHERE EXISTS (SELECT 1 FROM "students" WHERE "id" = 'stu-2241171235')
ON CONFLICT ("student_record_id") DO NOTHING;
--> statement-breakpoint

INSERT INTO "qr_codes" ("student_record_id", "qr_content", "error_correction", "quiet_zone_modules")
SELECT 'stu-2241180412', 'Name: NUSRAT JAHAN TASNIM ID: 2241180412', 'Q', 4
WHERE EXISTS (SELECT 1 FROM "students" WHERE "id" = 'stu-2241180412')
ON CONFLICT ("student_record_id") DO NOTHING;
--> statement-breakpoint

INSERT INTO "qr_codes" ("student_record_id", "qr_content", "error_correction", "quiet_zone_modules")
SELECT 'stu-2241150983', 'Name: TANVIR AHMED CHOWDHURY ID: 2241150983', 'Q', 4
WHERE EXISTS (SELECT 1 FROM "students" WHERE "id" = 'stu-2241150983')
ON CONFLICT ("student_record_id") DO NOTHING;
--> statement-breakpoint

-- Seed initial generation history records (only when empty)
INSERT INTO "id_card_generation_records" ("student_record_id", "template_id", "export_format", "cards_count", "created_at")
SELECT
  s."id",
  (SELECT "id" FROM "id_card_templates" WHERE "is_default" = true LIMIT 1),
  'pdf',
  s."generated_count",
  COALESCE(s."last_generated_at", now())
FROM "students" s
WHERE s."generated_count" > 0
  AND NOT EXISTS (SELECT 1 FROM "id_card_generation_records");
