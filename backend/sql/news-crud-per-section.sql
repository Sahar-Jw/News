-- Per-section CRUD permissions (same as migration 1792800000000-NewsCrudPerSection).
-- Run ONCE on the existing database (MySQL / MariaDB). Skip it if you run `npm run migration:run` instead.
--
--   news.read | news.update | news.delete            = regular news only
--   news.<read|create|update|delete>.<section>        = that one section only
--
-- Existing roles keep today's access (step 3 copies news.read/update/delete to every section);
-- afterwards untick what each role must not do in Roles & permissions.
-- For a strict start (regular news only) skip step 3.

SET NAMES utf8mb4;

-- 1) the 32 section permissions (news.create.* already exist: they only get a clearer name/module)
INSERT INTO `permissions` (`code`, `name_ar`, `name_en`, `module`) VALUES
  ('news.read.breaking', 'عرض الأخبار العاجلة', 'View Breaking news', 'news.breaking'),
  ('news.create.breaking', 'إضافة إلى الأخبار العاجلة', 'Create in Breaking news', 'news.breaking'),
  ('news.update.breaking', 'تعديل الأخبار العاجلة', 'Update Breaking news', 'news.breaking'),
  ('news.delete.breaking', 'حذف من الأخبار العاجلة', 'Delete from Breaking news', 'news.breaking'),
  ('news.read.services', 'عرض الخدمات', 'View Services', 'news.services'),
  ('news.create.services', 'إضافة إلى الخدمات', 'Create in Services', 'news.services'),
  ('news.update.services', 'تعديل الخدمات', 'Update Services', 'news.services'),
  ('news.delete.services', 'حذف من الخدمات', 'Delete from Services', 'news.services'),
  ('news.read.team', 'عرض الفريق', 'View Team', 'news.team'),
  ('news.create.team', 'إضافة إلى الفريق', 'Create in Team', 'news.team'),
  ('news.update.team', 'تعديل الفريق', 'Update Team', 'news.team'),
  ('news.delete.team', 'حذف من الفريق', 'Delete from Team', 'news.team'),
  ('news.read.testimonials', 'عرض آراء العملاء', 'View Testimonials', 'news.testimonials'),
  ('news.create.testimonials', 'إضافة إلى آراء العملاء', 'Create in Testimonials', 'news.testimonials'),
  ('news.update.testimonials', 'تعديل آراء العملاء', 'Update Testimonials', 'news.testimonials'),
  ('news.delete.testimonials', 'حذف من آراء العملاء', 'Delete from Testimonials', 'news.testimonials'),
  ('news.read.partners', 'عرض الشركاء', 'View Partners', 'news.partners'),
  ('news.create.partners', 'إضافة إلى الشركاء', 'Create in Partners', 'news.partners'),
  ('news.update.partners', 'تعديل الشركاء', 'Update Partners', 'news.partners'),
  ('news.delete.partners', 'حذف من الشركاء', 'Delete from Partners', 'news.partners'),
  ('news.read.experts', 'عرض الخبراء', 'View Experts', 'news.experts'),
  ('news.create.experts', 'إضافة إلى الخبراء', 'Create in Experts', 'news.experts'),
  ('news.update.experts', 'تعديل الخبراء', 'Update Experts', 'news.experts'),
  ('news.delete.experts', 'حذف من الخبراء', 'Delete from Experts', 'news.experts'),
  ('news.read.statistics', 'عرض الإحصائيات', 'View Statistics', 'news.statistics'),
  ('news.create.statistics', 'إضافة إلى الإحصائيات', 'Create in Statistics', 'news.statistics'),
  ('news.update.statistics', 'تعديل الإحصائيات', 'Update Statistics', 'news.statistics'),
  ('news.delete.statistics', 'حذف من الإحصائيات', 'Delete from Statistics', 'news.statistics'),
  ('news.read.company_overview', 'عرض الشركات الشريكة', 'View Partner companies', 'news.company_overview'),
  ('news.create.company_overview', 'إضافة إلى الشركات الشريكة', 'Create in Partner companies', 'news.company_overview'),
  ('news.update.company_overview', 'تعديل الشركات الشريكة', 'Update Partner companies', 'news.company_overview'),
  ('news.delete.company_overview', 'حذف من الشركات الشريكة', 'Delete from Partner companies', 'news.company_overview')
ON DUPLICATE KEY UPDATE `name_ar` = VALUES(`name_ar`), `name_en` = VALUES(`name_en`), `module` = VALUES(`module`);

-- 2) clearer names for the three regular-news permissions
UPDATE `permissions` SET `name_ar` = 'عرض الأخبار العادية',  `name_en` = 'View regular news'   WHERE `code` = 'news.read';
UPDATE `permissions` SET `name_ar` = 'تعديل الأخبار العادية', `name_en` = 'Update regular news' WHERE `code` = 'news.update';
UPDATE `permissions` SET `name_ar` = 'حذف الأخبار العادية',   `name_en` = 'Delete regular news' WHERE `code` = 'news.delete';

-- 3) keep current access: a role that has news.read / news.update / news.delete gets it for every section

INSERT IGNORE INTO `role_permissions` (`role_id`, `permission_id`, `created_at`)
SELECT rp.role_id, pn.id, UTC_TIMESTAMP()
  FROM `role_permissions` rp
  JOIN `permissions` po ON po.id = rp.permission_id AND po.code = 'news.read'
  JOIN `permissions` pn ON pn.code LIKE 'news.read.%';

INSERT IGNORE INTO `role_permissions` (`role_id`, `permission_id`, `created_at`)
SELECT rp.role_id, pn.id, UTC_TIMESTAMP()
  FROM `role_permissions` rp
  JOIN `permissions` po ON po.id = rp.permission_id AND po.code = 'news.update'
  JOIN `permissions` pn ON pn.code LIKE 'news.update.%';

INSERT IGNORE INTO `role_permissions` (`role_id`, `permission_id`, `created_at`)
SELECT rp.role_id, pn.id, UTC_TIMESTAMP()
  FROM `role_permissions` rp
  JOIN `permissions` po ON po.id = rp.permission_id AND po.code = 'news.delete'
  JOIN `permissions` pn ON pn.code LIKE 'news.delete.%';

-- 4) technical_admin always gets every permission
INSERT IGNORE INTO `role_permissions` (`role_id`, `permission_id`, `created_at`)
SELECT r.id, p.id, UTC_TIMESTAMP() FROM `roles` r JOIN `permissions` p WHERE r.code = 'technical_admin';
