-- PostgreSQL schema generated from the TypeORM entities (npm run schema:sql). Do not edit by hand.
-- Load it into an EMPTY database, then record the migrations as applied:
--   psql "$DATABASE_URL" -f sql/schema.postgres.sql && npm run migration:baseline:prod -- all

CREATE TABLE "permissions" ("id" BIGSERIAL NOT NULL, "code" character varying(100) NOT NULL, "name_ar" character varying(150) NOT NULL, "name_en" character varying(150) NOT NULL, "module" character varying(50) NOT NULL, CONSTRAINT "UQ_8dad765629e83229da6feda1c1d" UNIQUE ("code"), CONSTRAINT "PK_920331560282b8bd21bb02290df" PRIMARY KEY ("id"));

CREATE TABLE "roles" ("created_at" TIMESTAMP WITH TIME ZONE NOT NULL, "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL, "id" BIGSERIAL NOT NULL, "code" character varying(50) NOT NULL, "name_ar" character varying(100) NOT NULL, "name_en" character varying(100) NOT NULL, "numeric_value" integer, "string_value" character varying(100), "type" character varying(50), CONSTRAINT "UQ_f6d54f95c31b73fb1bdd8e91d0c" UNIQUE ("code"), CONSTRAINT "UQ_816f4ed30bfe6b0d6770916d3df" UNIQUE ("name_ar"), CONSTRAINT "UQ_bcce7cdc275c93be32aec12cd4e" UNIQUE ("name_en"), CONSTRAINT "PK_c1433d71a4838793a49dcad46ab" PRIMARY KEY ("id"));

CREATE TABLE "role_permissions" ("role_id" bigint NOT NULL, "permission_id" bigint NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL, CONSTRAINT "PK_25d24010f53bb80b78e412c9656" PRIMARY KEY ("role_id", "permission_id"));

CREATE TABLE "admin_form_values" ("slug" character varying(80) NOT NULL, "record_id" character varying(80) NOT NULL, "data" jsonb NOT NULL DEFAULT '{}', "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "pk_admin_form_values" PRIMARY KEY ("slug", "record_id"));

CREATE TABLE "cities" ("id" BIGSERIAL NOT NULL, "code" character varying(50) NOT NULL, "name_ar" character varying(100) NOT NULL, "name_en" character varying(100) NOT NULL, "numeric_value" integer, "string_value" character varying(100), "type" character varying(50), CONSTRAINT "UQ_23ef12c9f387e2cbac07e7d2927" UNIQUE ("code"), CONSTRAINT "PK_4762ffb6e5d198cfec5606bc11e" PRIMARY KEY ("id"));

CREATE TYPE "public"."users_gender_enum" AS ENUM('male', 'female');

CREATE TABLE "users" ("created_at" TIMESTAMP WITH TIME ZONE NOT NULL, "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL, "id" BIGSERIAL NOT NULL, "full_name" character varying(150) NOT NULL, "email" character varying(190) NOT NULL, "password_hash" character varying(255) NOT NULL, "password_changed_at" TIMESTAMP WITH TIME ZONE, "role_id" bigint NOT NULL, "phone" character varying(30), "gender" "public"."users_gender_enum", "country" character varying(100), "city_id" bigint, "nationality" character varying(100), "is_active" boolean NOT NULL DEFAULT false, "avatar_path" character varying(255), "bio" text, "cv_path" character varying(255), "social_link" character varying(500), "is_expert" boolean NOT NULL DEFAULT false, "is_researcher" boolean NOT NULL DEFAULT false, CONSTRAINT "UQ_97672ac88f789774dd47f7c8be3" UNIQUE ("email"), CONSTRAINT "PK_a3ffb1c0c8416b9fc6f907b7433" PRIMARY KEY ("id"));

CREATE TABLE "audit_logs" ("id" BIGSERIAL NOT NULL, "category" character varying(50) NOT NULL, "action" character varying(100) NOT NULL, "description" character varying(500) NOT NULL, "details" jsonb, "actor_id" bigint, "entity_type" character varying(50), "entity_id" bigint, "changes" jsonb, "ip" character varying(64), "user_agent" character varying(255), "method" character varying(10), "route" character varying(200), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL, CONSTRAINT "PK_1bb179d048bbc581caa3b013439" PRIMARY KEY ("id"));

CREATE INDEX "idx_audit_actor_created" ON "audit_logs" ("actor_id", "created_at") ;

CREATE INDEX "idx_audit_entity" ON "audit_logs" ("entity_type", "entity_id") ;

CREATE INDEX "idx_audit_created_category" ON "audit_logs" ("created_at", "category") ;

CREATE TABLE "countries" ("id" BIGSERIAL NOT NULL, "code" character varying(50) NOT NULL, "name_ar" character varying(100) NOT NULL, "name_en" character varying(100) NOT NULL, CONSTRAINT "UQ_b47cbb5311bad9c9ae17b8c1eda" UNIQUE ("code"), CONSTRAINT "PK_b2d7006793e8697ab3ae2deff18" PRIMARY KEY ("id"));

CREATE TABLE "contact_messages" ("id" BIGSERIAL NOT NULL, "name" character varying(150) NOT NULL, "email" character varying(190) NOT NULL, "subject" character varying(255) NOT NULL, "message" text NOT NULL, "is_read" boolean NOT NULL DEFAULT false, "read_at" TIMESTAMP WITH TIME ZONE, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL, CONSTRAINT "PK_b74f96eb2edd977ccfba6533293" PRIMARY KEY ("id"));

CREATE INDEX "idx_contact_read_created" ON "contact_messages" ("is_read", "created_at") ;

CREATE TABLE "password_resets" ("created_at" TIMESTAMP WITH TIME ZONE NOT NULL, "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL, "id" BIGSERIAL NOT NULL, "user_id" bigint NOT NULL, "token_hash" character varying(64) NOT NULL, "expires_at" TIMESTAMP WITH TIME ZONE NOT NULL, "used_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_4816377aa98211c1de34469e742" PRIMARY KEY ("id"));

CREATE INDEX "idx_password_resets_user" ON "password_resets" ("user_id") ;

CREATE UNIQUE INDEX "uq_password_resets_token" ON "password_resets" ("token_hash") ;

CREATE TABLE "refresh_tokens" ("created_at" TIMESTAMP WITH TIME ZONE NOT NULL, "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL, "id" BIGSERIAL NOT NULL, "user_id" bigint NOT NULL, "token_hash" character varying(64) NOT NULL, "family_id" character varying(36) NOT NULL, "expires_at" TIMESTAMP WITH TIME ZONE NOT NULL, "revoked_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_7d8bee0204106019488c4c50ffa" PRIMARY KEY ("id"));

CREATE INDEX "idx_refresh_tokens_family" ON "refresh_tokens" ("family_id") ;

CREATE INDEX "idx_refresh_tokens_user" ON "refresh_tokens" ("user_id") ;

CREATE UNIQUE INDEX "uq_refresh_tokens_hash" ON "refresh_tokens" ("token_hash") ;

CREATE TYPE "public"."customers_gender_enum" AS ENUM('male', 'female');

CREATE TABLE "customers" ("created_at" TIMESTAMP WITH TIME ZONE NOT NULL, "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL, "id" BIGSERIAL NOT NULL, "name" character varying(150) NOT NULL, "phone" character varying(30) NOT NULL, "age" smallint, "gender" "public"."customers_gender_enum", "procedures" text, "created_by" bigint, CONSTRAINT "PK_133ec679a801fab5e070f73d3ea" PRIMARY KEY ("id"));

CREATE TABLE "appointments" ("created_at" TIMESTAMP WITH TIME ZONE NOT NULL, "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL, "id" BIGSERIAL NOT NULL, "customer_id" bigint NOT NULL, "appointment_date" date NOT NULL, "appointment_time" TIME NOT NULL, "status" character varying(50) NOT NULL, "procedures" text, "created_by" bigint, CONSTRAINT "PK_4a437a9a27e948726b8bb3e36ad" PRIMARY KEY ("id"));

CREATE INDEX "idx_appointments_status" ON "appointments" ("status") ;

CREATE INDEX "idx_appointments_when" ON "appointments" ("appointment_date", "appointment_time") ;

CREATE TYPE "public"."ads_placement_enum" AS ENUM('golden', 'bronze', 'silver');

CREATE TABLE "ads" ("created_at" TIMESTAMP WITH TIME ZONE NOT NULL, "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL, "id" BIGSERIAL NOT NULL, "owner_company" character varying(255) NOT NULL, "link_url" character varying(500) NOT NULL, "placement" "public"."ads_placement_enum" NOT NULL, "is_active" boolean NOT NULL DEFAULT true, "start_date" date NOT NULL, "end_date" date NOT NULL, "images" jsonb, "created_by" bigint, CONSTRAINT "PK_a7af7d1998037a97076f758fc23" PRIMARY KEY ("id"));

CREATE INDEX "idx_ads_show" ON "ads" ("placement", "is_active", "start_date", "end_date") ;

CREATE TABLE "subscribers" ("created_at" TIMESTAMP WITH TIME ZONE NOT NULL, "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL, "id" BIGSERIAL NOT NULL, "email" character varying(190) NOT NULL, "is_verified" boolean NOT NULL DEFAULT false, "is_active" boolean NOT NULL DEFAULT true, "verified_at" TIMESTAMP WITH TIME ZONE, "remember_token" character varying(64) NOT NULL, "topics" jsonb, "phone" character varying(20), "language" character varying(2) NOT NULL DEFAULT 'ar', CONSTRAINT "PK_cbe0a7a9256c826f403c0236b67" PRIMARY KEY ("id"));

CREATE UNIQUE INDEX "uq_subscribers_token" ON "subscribers" ("remember_token") ;

CREATE UNIQUE INDEX "uq_subscribers_email" ON "subscribers" ("email") ;

CREATE TYPE "public"."news_status_enum" AS ENUM('scheduled', 'published');

CREATE TYPE "public"."news_language_enum" AS ENUM('ar', 'en');

CREATE TYPE "public"."news_visibility_enum" AS ENUM('public', 'members');

CREATE TABLE "news" ("created_at" TIMESTAMP WITH TIME ZONE NOT NULL, "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL, "id" BIGSERIAL NOT NULL, "title" character varying(500) NOT NULL, "subject" character varying(500), "main_category" character varying(100) NOT NULL, "subcategory" character varying(100), "topics" jsonb, "body" text, "excerpt" character varying(400), "images" jsonb, "thumbnail_layout" character varying(10), "pdf" character varying(500), "pdfs" jsonb, "youtube_url" character varying(255), "rating" smallint, "is_featured" boolean NOT NULL DEFAULT false, "mentions_chamber_head" boolean NOT NULL DEFAULT false, "mentions_chairman_word" boolean NOT NULL DEFAULT false, "publish_at" TIMESTAMP WITH TIME ZONE, "finish_at" date, "status" "public"."news_status_enum" NOT NULL DEFAULT 'published', "language" "public"."news_language_enum" NOT NULL DEFAULT 'ar', "visibility" "public"."news_visibility_enum" NOT NULL DEFAULT 'public', "extra" jsonb, "view_count" integer NOT NULL DEFAULT '0', "created_by" bigint, CONSTRAINT "PK_39a43dfcb6007180f04aff2357e" PRIMARY KEY ("id"));

CREATE INDEX "idx_news_chamber_head" ON "news" ("publish_at") WHERE "mentions_chamber_head" = true;

CREATE INDEX "idx_news_public_order" ON "news" ("language", "publish_at", "id") ;

CREATE INDEX "idx_news_featured" ON "news" ("is_featured", "publish_at") ;

CREATE INDEX "idx_news_views" ON "news" ("language", "view_count") ;

CREATE INDEX "idx_news_category_date" ON "news" ("language", "main_category", "publish_at") ;

CREATE INDEX "idx_news_subcategory" ON "news" ("language", "status", "visibility", "subcategory") ;

CREATE INDEX "idx_news_listing" ON "news" ("language", "status", "visibility", "main_category") ;

CREATE INDEX "idx_news_status_publish" ON "news" ("status", "publish_at") ;

CREATE TABLE "galleries" ("created_at" TIMESTAMP WITH TIME ZONE NOT NULL, "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL, "id" BIGSERIAL NOT NULL, "title_ar" character varying(255) NOT NULL, "title_en" character varying(255) NOT NULL DEFAULT '', "kind" character varying(10) NOT NULL DEFAULT 'photos', "youtube_url" character varying(255), "category" character varying(30), "images" jsonb, "thumbnail" character varying(255), "thumbnail_layout" character varying(10), "committee_id" bigint, "news_id" bigint, "extra_images" jsonb, "published_at" TIMESTAMP WITH TIME ZONE, "created_by" bigint, CONSTRAINT "PK_86b77299615c92db3d68c9c7919" PRIMARY KEY ("id"));

CREATE UNIQUE INDEX "uq_galleries_news_id" ON "galleries" ("news_id") WHERE "news_id" IS NOT NULL;

CREATE TABLE "membership_settings" ("created_at" TIMESTAMP WITH TIME ZONE NOT NULL, "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL, "id" integer NOT NULL, "notify_email" character varying(190), "is_open" boolean NOT NULL DEFAULT true, CONSTRAINT "PK_615fef89d40a68a06e7fcab0835" PRIMARY KEY ("id"));

CREATE TABLE "membership_applications" ("created_at" TIMESTAMP WITH TIME ZONE NOT NULL, "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL, "id" BIGSERIAL NOT NULL, "company_name" character varying(255) NOT NULL, "activity" character varying(255) NOT NULL, "manager_name" character varying(150) NOT NULL, "business_type" character varying(20), "business_type_other" character varying(120), "commercial_reg_no" character varying(60), "registration_date" date, "contact_person" character varying(150), "phone" character varying(50) NOT NULL, "email" character varying(190) NOT NULL, "address" character varying(500), "message" text, "status" character varying(20) NOT NULL DEFAULT 'new', "staff_notes" text, CONSTRAINT "PK_6df1e0ca72e330af40714d59e95" PRIMARY KEY ("id"));

CREATE INDEX "idx_membership_applications_status" ON "membership_applications" ("status", "created_at") ;

CREATE TABLE "membership_files" ("created_at" TIMESTAMP WITH TIME ZONE NOT NULL, "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL, "id" BIGSERIAL NOT NULL, "application_id" bigint NOT NULL, "original_name" character varying(255) NOT NULL, "path" character varying(500) NOT NULL, "size" integer NOT NULL DEFAULT '0', CONSTRAINT "PK_fd50debbae99a4d8aa4d757cb67" PRIMARY KEY ("id"));

CREATE INDEX "idx_membership_files_application" ON "membership_files" ("application_id") ;

CREATE TABLE "g2t_settings" ("created_at" TIMESTAMP WITH TIME ZONE NOT NULL, "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL, "id" integer NOT NULL, "notify_email" character varying(190), "is_open" boolean NOT NULL DEFAULT true, CONSTRAINT "PK_72f0d886cfb3d1011496f1fdd4d" PRIMARY KEY ("id"));

CREATE TABLE "g2t_bookings" ("created_at" TIMESTAMP WITH TIME ZONE NOT NULL, "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL, "id" BIGSERIAL NOT NULL, "kind" character varying(10) NOT NULL DEFAULT 'booking', "space_id" bigint, "package_id" bigint, "name" character varying(150) NOT NULL, "company" character varying(150), "phone" character varying(50) NOT NULL, "email" character varying(190) NOT NULL, "start_date" date, "people" integer, "space_kind" character varying(20), "duration_value" integer, "duration_unit" character varying(10), "extra_services" text, "message" text, "status" character varying(20) NOT NULL DEFAULT 'new', "staff_notes" text, CONSTRAINT "PK_181dab177d46a443d879e655807" PRIMARY KEY ("id"));

CREATE INDEX "idx_g2t_bookings_status" ON "g2t_bookings" ("status", "created_at") ;

CREATE TABLE "content_links" ("created_at" TIMESTAMP WITH TIME ZONE NOT NULL, "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL, "id" BIGSERIAL NOT NULL, "news_id" bigint NOT NULL, "entity_type" character varying(30) NOT NULL, "entity_id" bigint NOT NULL, "kind" character varying(20), CONSTRAINT "PK_6b9e7f1b36425706882e91caf7c" PRIMARY KEY ("id"));

CREATE INDEX "idx_content_links_entity" ON "content_links" ("entity_type", "entity_id") ;

CREATE UNIQUE INDEX "uq_content_links" ON "content_links" ("news_id", "entity_type", "entity_id") ;

CREATE TABLE "nav_groups" ("created_at" TIMESTAMP WITH TIME ZONE NOT NULL, "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL, "id" BIGSERIAL NOT NULL, "title_ar" character varying(150) NOT NULL, "title_en" character varying(150), "sort_order" integer NOT NULL DEFAULT '0', "is_active" boolean NOT NULL DEFAULT true, "is_single" boolean NOT NULL DEFAULT false, CONSTRAINT "PK_67fdacdf861c3436a2e70c2dac8" PRIMARY KEY ("id"));

CREATE TABLE "nav_items" ("created_at" TIMESTAMP WITH TIME ZONE NOT NULL, "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL, "id" BIGSERIAL NOT NULL, "group_id" bigint NOT NULL, "title_ar" character varying(150) NOT NULL, "title_en" character varying(150), "url" character varying(500) NOT NULL, "sort_order" integer NOT NULL DEFAULT '0', "is_active" boolean NOT NULL DEFAULT true, "new_tab" boolean NOT NULL DEFAULT false, "is_custom" boolean NOT NULL DEFAULT false, CONSTRAINT "PK_53ae61095dbd44d41775cccd2c3" PRIMARY KEY ("id"));

CREATE INDEX "idx_nav_items_group" ON "nav_items" ("group_id", "sort_order") ;

CREATE TABLE "incubator_applications" ("id" BIGSERIAL NOT NULL, "status" character varying(20) NOT NULL DEFAULT 'new', "project_name" character varying(190) NOT NULL, "founder_name" character varying(150) NOT NULL, "email" character varying(190) NOT NULL, "phone" character varying(30) NOT NULL, "sector" character varying(150), "stage" character varying(20), "description" text NOT NULL, "feasibility" text, "target_audience" text, "team" text, "needs" text, "profile_path" character varying(500), "profile_name" character varying(255), "consent_at" TIMESTAMP WITH TIME ZONE, "admin_note" text, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_061702fcab0d5b8be02d49aeff1" PRIMARY KEY ("id"));

CREATE INDEX "idx_incubator_applications_status" ON "incubator_applications" ("status", "created_at") ;

CREATE TABLE "expo_applications" ("id" BIGSERIAL NOT NULL, "kind" character varying(20) NOT NULL, "status" character varying(20) NOT NULL DEFAULT 'new', "name" character varying(150) NOT NULL, "company" character varying(190), "email" character varying(190) NOT NULL, "phone" character varying(30) NOT NULL, "sector" character varying(150), "message" text, "job_title" character varying(150), "country" character varying(100), "city" character varying(100), "products" text, "area" character varying(40), "participation_type" character varying(20), "interest" character varying(20), "inquiry_type" character varying(20), "profile_file" character varying(255), "admin_note" text, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_6fb2a82a15d670c55f073ac920b" PRIMARY KEY ("id"));

CREATE INDEX "idx_expo_applications_kind" ON "expo_applications" ("kind", "status") ;

CREATE TABLE "course_registrations" ("id" BIGSERIAL NOT NULL, "course_id" bigint NOT NULL, "name" character varying(150) NOT NULL, "email" character varying(190) NOT NULL, "phone" character varying(30) NOT NULL, "organization" character varying(150), "workplace" character varying(150), "job_title" character varying(150), "qualification" character varying(255), "experience" text, "notes" text, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_a8726b4f90ee73642e768e21ef0" PRIMARY KEY ("id"));

CREATE UNIQUE INDEX "uq_course_registration_email" ON "course_registrations" ("course_id", "email") ;

CREATE TABLE "trainer_applications" ("created_at" TIMESTAMP WITH TIME ZONE NOT NULL, "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL, "id" BIGSERIAL NOT NULL, "full_name" character varying(150) NOT NULL, "phone" character varying(30) NOT NULL, "email" character varying(190) NOT NULL, "specializations" text NOT NULL, "training_fields" text NOT NULL, "qualification" character varying(255) NOT NULL, "experience" text NOT NULL, "programs" text NOT NULL, "bio" text NOT NULL, "cv_path" character varying(500) NOT NULL, "cv_name" character varying(255) NOT NULL, "certificates" jsonb NOT NULL DEFAULT '[]', "status" character varying(20) NOT NULL DEFAULT 'new', "staff_notes" text, CONSTRAINT "PK_e1e36dbee9acef31fb330bde964" PRIMARY KEY ("id"));

CREATE INDEX "idx_trainer_applications_status" ON "trainer_applications" ("status", "created_at") ;

CREATE TYPE "public"."site_settings_value_type_enum" AS ENUM('text', 'number', 'boolean', 'url', 'color', 'file', 'json');

CREATE TABLE "site_settings" ("id" BIGSERIAL NOT NULL, "category" character varying(50) NOT NULL, "key" character varying(100) NOT NULL, "value" text, "value_type" "public"."site_settings_value_type_enum" NOT NULL DEFAULT 'text', "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL, CONSTRAINT "PK_e4290e8371a166d7e066d131f6e" PRIMARY KEY ("id"));

CREATE UNIQUE INDEX "uq_settings_category_key" ON "site_settings" ("category", "key") ;

CREATE TABLE "footer_groups" ("created_at" TIMESTAMP WITH TIME ZONE NOT NULL, "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL, "id" BIGSERIAL NOT NULL, "title_ar" character varying(150) NOT NULL, "title_en" character varying(150), "kind" character varying(10) NOT NULL DEFAULT 'links', "columns" smallint NOT NULL DEFAULT '1', "sort_order" integer NOT NULL DEFAULT '0', "is_active" boolean NOT NULL DEFAULT true, CONSTRAINT "PK_07831a12d9721551531f623229d" PRIMARY KEY ("id"));

CREATE TABLE "footer_links" ("created_at" TIMESTAMP WITH TIME ZONE NOT NULL, "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL, "id" BIGSERIAL NOT NULL, "group_id" bigint NOT NULL, "title_ar" character varying(150) NOT NULL, "title_en" character varying(150), "url" character varying(500) NOT NULL, "new_tab" boolean NOT NULL DEFAULT false, "sort_order" integer NOT NULL DEFAULT '0', "is_active" boolean NOT NULL DEFAULT true, CONSTRAINT "PK_9e2be65c56157b828e975cfb0d2" PRIMARY KEY ("id"));

CREATE INDEX "idx_footer_links_group" ON "footer_links" ("group_id", "sort_order") ;

CREATE TABLE "form_definitions" ("created_at" TIMESTAMP WITH TIME ZONE NOT NULL, "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL, "id" BIGSERIAL NOT NULL, "slug" character varying(80) NOT NULL, "title_ar" character varying(200) NOT NULL, "title_en" character varying(200), "description_ar" text, "description_en" text, "success_ar" text, "success_en" text, "is_open" boolean NOT NULL DEFAULT true, "is_listed" boolean NOT NULL DEFAULT true, "fields" jsonb NOT NULL DEFAULT '[]', "statuses" jsonb NOT NULL DEFAULT '[]', "categories" jsonb NOT NULL DEFAULT '[]', "notify_emails" text, "send_receipt" boolean NOT NULL DEFAULT true, "require_consent" boolean NOT NULL DEFAULT true, "retention_days" integer, "integrations" jsonb NOT NULL DEFAULT '[]', "context_type" character varying(20), "dedupe" character varying(20), "version" integer NOT NULL DEFAULT '1', CONSTRAINT "PK_e7b46c89a49ab24f30618b410d9" PRIMARY KEY ("id"));

CREATE UNIQUE INDEX "uq_form_definitions_slug" ON "form_definitions" ("slug") ;

CREATE TABLE "form_submissions" ("created_at" TIMESTAMP WITH TIME ZONE NOT NULL, "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL, "id" BIGSERIAL NOT NULL, "form_id" bigint NOT NULL, "form_version" integer NOT NULL DEFAULT '1', "fields_snapshot" jsonb NOT NULL DEFAULT '[]', "answers" jsonb NOT NULL DEFAULT '{}', "context" jsonb, "applicant_name" character varying(200), "applicant_email" character varying(190), "applicant_phone" character varying(60), "status" character varying(40) NOT NULL DEFAULT 'new', "category" character varying(40), "staff_notes" text, "is_read" boolean NOT NULL DEFAULT false, "consent_at" TIMESTAMP WITH TIME ZONE, "anonymized_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_fb6e1e9f26cda31c358a8a1530e" PRIMARY KEY ("id"));

CREATE INDEX "idx_form_submissions_created" ON "form_submissions" ("created_at") ;

CREATE INDEX "idx_form_submissions_form_status" ON "form_submissions" ("form_id", "status") ;

CREATE TABLE "form_submission_files" ("id" BIGSERIAL NOT NULL, "submission_id" bigint NOT NULL, "field_key" character varying(60) NOT NULL, "original_name" character varying(255) NOT NULL, "path" character varying(500) NOT NULL, "size" integer NOT NULL DEFAULT '0', "created_at" TIMESTAMP WITH TIME ZONE NOT NULL, CONSTRAINT "PK_0bf93cf30db92ed1a823f73cfb8" PRIMARY KEY ("id"));

CREATE INDEX "idx_form_submission_files_sub" ON "form_submission_files" ("submission_id") ;

CREATE TABLE "form_submission_messages" ("id" BIGSERIAL NOT NULL, "submission_id" bigint NOT NULL, "sent_by" bigint, "sent_by_name" character varying(150), "subject" character varying(255) NOT NULL, "body" text NOT NULL, "delivered" boolean NOT NULL DEFAULT false, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL, CONSTRAINT "PK_fe282a7afd684836e7cb5e5eac0" PRIMARY KEY ("id"));

CREATE INDEX "idx_form_submission_messages_sub" ON "form_submission_messages" ("submission_id") ;

ALTER TABLE "role_permissions" ADD CONSTRAINT "FK_178199805b901ccd220ab7740ec" FOREIGN KEY ("role_id") REFERENCES "roles"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

ALTER TABLE "role_permissions" ADD CONSTRAINT "FK_17022daf3f885f7d35423e9971e" FOREIGN KEY ("permission_id") REFERENCES "permissions"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

ALTER TABLE "users" ADD CONSTRAINT "FK_a2cecd1a3531c0b041e29ba46e1" FOREIGN KEY ("role_id") REFERENCES "roles"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

ALTER TABLE "users" ADD CONSTRAINT "FK_03934bca2709003c5f08fd436d2" FOREIGN KEY ("city_id") REFERENCES "cities"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

ALTER TABLE "audit_logs" ADD CONSTRAINT "FK_177183f29f438c488b5e8510cdb" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

ALTER TABLE "customers" ADD CONSTRAINT "FK_8f138f284609b045dc64c91757a" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

ALTER TABLE "appointments" ADD CONSTRAINT "FK_2be3c78815aba227af1c3e8e413" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

ALTER TABLE "appointments" ADD CONSTRAINT "FK_d7ca5e722b384f282042d92f4c1" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

ALTER TABLE "ads" ADD CONSTRAINT "FK_62968fb066a05a1e81a2cf27661" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

ALTER TABLE "news" ADD CONSTRAINT "FK_b3eebe4b2354f9779deac18bf50" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

ALTER TABLE "galleries" ADD CONSTRAINT "fk_galleries_news" FOREIGN KEY ("news_id") REFERENCES "news"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

ALTER TABLE "galleries" ADD CONSTRAINT "FK_a7e29491fb55d8c532c1bb6a97c" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

ALTER TABLE "g2t_bookings" ADD CONSTRAINT "FK_19b1c4d682b114b2bbef6cd6ce9" FOREIGN KEY ("space_id") REFERENCES "news"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

ALTER TABLE "g2t_bookings" ADD CONSTRAINT "FK_fa5afdba6b09525e32f2abda5b7" FOREIGN KEY ("package_id") REFERENCES "news"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

ALTER TABLE "nav_items" ADD CONSTRAINT "FK_cd199ea260734c8797f1b6f5f49" FOREIGN KEY ("group_id") REFERENCES "nav_groups"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

ALTER TABLE "course_registrations" ADD CONSTRAINT "FK_09b5316fa2a0ed180ba861cd79f" FOREIGN KEY ("course_id") REFERENCES "news"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

ALTER TABLE "form_submissions" ADD CONSTRAINT "FK_56176b21d723c3b3344305c48e1" FOREIGN KEY ("form_id") REFERENCES "form_definitions"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

ALTER TABLE "form_submission_files" ADD CONSTRAINT "FK_6672f790f0f550d8cb01dc6ef9c" FOREIGN KEY ("submission_id") REFERENCES "form_submissions"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

ALTER TABLE "form_submission_messages" ADD CONSTRAINT "FK_a15280d8d87370c901a5275c228" FOREIGN KEY ("submission_id") REFERENCES "form_submissions"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

CREATE UNIQUE INDEX IF NOT EXISTS "uq_news_trainer_name" ON "news" ((lower(regexp_replace(btrim("title"), '\s+', ' ', 'g')))) WHERE "main_category" = 'TRAINER';
