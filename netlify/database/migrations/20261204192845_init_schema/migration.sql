CREATE TABLE "academic_sessions" (
	"id" serial PRIMARY KEY,
	"label" text NOT NULL UNIQUE,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "admin_users" (
	"id" serial PRIMARY KEY,
	"email" text NOT NULL UNIQUE,
	"name" text NOT NULL,
	"password_hash" text NOT NULL,
	"role" text DEFAULT 'admin' NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"last_login_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "audit_logs" (
	"id" serial PRIMARY KEY,
	"admin_user_id" integer,
	"action" text NOT NULL,
	"entity_type" text NOT NULL,
	"entity_id" text,
	"details_json" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "departments" (
	"id" serial PRIMARY KEY,
	"code" text NOT NULL UNIQUE,
	"name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "id_card_generation_records" (
	"id" serial PRIMARY KEY,
	"student_record_id" text,
	"template_id" integer,
	"generated_by_admin_id" integer,
	"export_format" text DEFAULT 'pdf' NOT NULL,
	"cards_count" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "id_card_templates" (
	"id" serial PRIMARY KEY,
	"name" text NOT NULL UNIQUE,
	"is_default" boolean DEFAULT true NOT NULL,
	"show_session_on_front" boolean DEFAULT false NOT NULL,
	"card_width_mm" double precision DEFAULT 53.98 NOT NULL,
	"card_height_mm" double precision DEFAULT 85.6 NOT NULL,
	"a4_orientation" text DEFAULT 'portrait' NOT NULL,
	"a4_arrangement" text DEFAULT 'side-by-side' NOT NULL,
	"a4_card_gap_mm" double precision DEFAULT 12 NOT NULL,
	"show_cut_border_on_a4" boolean DEFAULT true NOT NULL,
	"font_scale_adjust" double precision DEFAULT 1 NOT NULL,
	"photo_diameter_px" integer DEFAULT 170 NOT NULL,
	"photo_top_px" integer DEFAULT 132 NOT NULL,
	"photo_border_px" integer DEFAULT 3 NOT NULL,
	"header_height_pct" integer DEFAULT 47 NOT NULL,
	"header_inset_px" integer DEFAULT 28 NOT NULL,
	"header_corner_radius_px" integer DEFAULT 22 NOT NULL,
	"details_offset_y_px" integer DEFAULT 0 NOT NULL,
	"divider_width_px" integer DEFAULT 148 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "institution_settings" (
	"id" serial PRIMARY KEY,
	"institution_name_line1" text DEFAULT 'Uttara' NOT NULL,
	"institution_name_line2" text DEFAULT 'University' NOT NULL,
	"tagline" text DEFAULT 'Excellence in Higher Education and Research' NOT NULL,
	"signatory_title" text DEFAULT 'Registrar' NOT NULL,
	"signature_image_url" text DEFAULT '' NOT NULL,
	"back_statement1" text DEFAULT 'This card is the property of Uttara University' NOT NULL,
	"back_statement2" text DEFAULT 'If misplaced please return to the Registrar Office' NOT NULL,
	"back_address" text DEFAULT 'Plot 5, Sector 16, Turag, Uttara
(Mirpur Beribadh Road), Dhaka 1230' NOT NULL,
	"back_website" text DEFAULT 'www.uttarauniversity.edu.bd' NOT NULL,
	"back_email" text DEFAULT 'info@uttarauniversity.edu.bd' NOT NULL,
	"back_mobile" text DEFAULT '+880 1872 607 350 to 69' NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "qr_codes" (
	"id" serial PRIMARY KEY,
	"student_record_id" text NOT NULL UNIQUE,
	"qr_content" text NOT NULL,
	"error_correction" text DEFAULT 'Q' NOT NULL,
	"quiet_zone_modules" integer DEFAULT 4 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "student_photos" (
	"id" serial PRIMARY KEY,
	"student_record_id" text NOT NULL UNIQUE,
	"photo_url" text DEFAULT '' NOT NULL,
	"crop_scale" double precision DEFAULT 1 NOT NULL,
	"crop_offset_x" double precision DEFAULT 0 NOT NULL,
	"crop_offset_y" double precision DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "students" (
	"id" text PRIMARY KEY,
	"student_id" text NOT NULL UNIQUE,
	"student_name" text NOT NULL,
	"role_label" text DEFAULT 'Student' NOT NULL,
	"department_id" integer NOT NULL,
	"session_id" integer NOT NULL,
	"blood_group" text DEFAULT 'O+' NOT NULL,
	"phone_number" text DEFAULT '' NOT NULL,
	"valid_upto" text DEFAULT 'Spring 2029' NOT NULL,
	"generated_count" integer DEFAULT 0 NOT NULL,
	"last_generated_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "academic_sessions_label_idx" ON "academic_sessions" ("label");--> statement-breakpoint
CREATE INDEX "admin_users_email_idx" ON "admin_users" ("email");--> statement-breakpoint
CREATE INDEX "audit_logs_admin_user_idx" ON "audit_logs" ("admin_user_id");--> statement-breakpoint
CREATE INDEX "audit_logs_entity_idx" ON "audit_logs" ("entity_type","entity_id");--> statement-breakpoint
CREATE INDEX "audit_logs_created_at_idx" ON "audit_logs" ("created_at");--> statement-breakpoint
CREATE INDEX "departments_code_idx" ON "departments" ("code");--> statement-breakpoint
CREATE INDEX "generation_records_student_idx" ON "id_card_generation_records" ("student_record_id");--> statement-breakpoint
CREATE INDEX "generation_records_created_at_idx" ON "id_card_generation_records" ("created_at");--> statement-breakpoint
CREATE INDEX "students_student_id_idx" ON "students" ("student_id");--> statement-breakpoint
CREATE INDEX "students_department_id_idx" ON "students" ("department_id");--> statement-breakpoint
CREATE INDEX "students_session_id_idx" ON "students" ("session_id");--> statement-breakpoint
CREATE INDEX "students_updated_at_idx" ON "students" ("updated_at");--> statement-breakpoint
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_admin_user_id_admin_users_id_fkey" FOREIGN KEY ("admin_user_id") REFERENCES "admin_users"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "id_card_generation_records" ADD CONSTRAINT "id_card_generation_records_student_record_id_students_id_fkey" FOREIGN KEY ("student_record_id") REFERENCES "students"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "id_card_generation_records" ADD CONSTRAINT "id_card_generation_records_f4K0PoyxtADM_fkey" FOREIGN KEY ("template_id") REFERENCES "id_card_templates"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "id_card_generation_records" ADD CONSTRAINT "id_card_generation_records_FlqnzzqaRJkF_fkey" FOREIGN KEY ("generated_by_admin_id") REFERENCES "admin_users"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "qr_codes" ADD CONSTRAINT "qr_codes_student_record_id_students_id_fkey" FOREIGN KEY ("student_record_id") REFERENCES "students"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "student_photos" ADD CONSTRAINT "student_photos_student_record_id_students_id_fkey" FOREIGN KEY ("student_record_id") REFERENCES "students"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "students" ADD CONSTRAINT "students_department_id_departments_id_fkey" FOREIGN KEY ("department_id") REFERENCES "departments"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "students" ADD CONSTRAINT "students_session_id_academic_sessions_id_fkey" FOREIGN KEY ("session_id") REFERENCES "academic_sessions"("id") ON DELETE RESTRICT;