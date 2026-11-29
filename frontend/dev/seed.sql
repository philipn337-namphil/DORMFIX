-- DormFix local frontend seed. LOCAL DEVELOPMENT ONLY.
-- Never run against a shared or production database. Not a Flyway migration.
-- Accounts must already exist (created through POST /api/v1/auth/signup by seed.sh);
-- this script only adds roles, structure, residence and admin scope. Re-runnable.
BEGIN;

INSERT INTO dormitory (name, address, timezone)
SELECT '세종관', '서울시 동대문구 경희대로 1', 'Asia/Seoul'
WHERE NOT EXISTS (SELECT 1 FROM dormitory WHERE name = '세종관');

INSERT INTO building (dormitory_id, code, name)
SELECT d.id, 'A', 'A동' FROM dormitory d WHERE d.name = '세종관'
ON CONFLICT (dormitory_id, code) DO NOTHING;

INSERT INTO space (building_id, code, name, type, floor)
SELECT b.id, v.code, v.name, v.type, v.floor
FROM building b JOIN dormitory d ON d.id = b.dormitory_id
CROSS JOIN (VALUES ('A-301', '301호', 'ROOM', 3), ('A-302', '302호', 'ROOM', 3),
                   ('A-3F-LOUNGE', '3층 라운지', 'LOUNGE', 3)) AS v(code, name, type, floor)
WHERE d.name = '세종관' AND b.code = 'A'
  AND NOT EXISTS (SELECT 1 FROM space s WHERE s.building_id = b.id AND s.code = v.code);

INSERT INTO facility (space_id, name, facility_type)
SELECT s.id, v.name, v.ftype FROM space s
CROSS JOIN (VALUES ('에어컨', 'AIR_CONDITIONER'), ('책상 조명', 'LIGHTING'), ('세면대', 'PLUMBING')) AS v(name, ftype)
WHERE s.code IN ('A-301', 'A-302')
  AND NOT EXISTS (SELECT 1 FROM facility f WHERE f.space_id = s.id AND f.name = v.name);

INSERT INTO maintenance_category (code, name, default_priority, sort_order)
SELECT v.code, v.name, v.priority, v.sort_order
FROM (VALUES ('ELECTRIC', '전기·조명', 'NORMAL', 10), ('PLUMBING', '배관·누수', 'HIGH', 20),
             ('HVAC', '냉난방', 'NORMAL', 30), ('FURNITURE', '가구·문', 'LOW', 40),
             ('SAFETY', '안전·화재', 'EMERGENCY', 50)) AS v(code, name, priority, sort_order)
WHERE NOT EXISTS (SELECT 1 FROM maintenance_category c WHERE c.code = v.code);

-- Roles by e-mail. signup already granted RESIDENT to everyone.
DELETE FROM user_roles r USING app_user u
WHERE r.user_id = u.id AND r.role = 'RESIDENT'
  AND u.email IN ('worker@dormfix.local', 'worker2@dormfix.local', 'admin@dormfix.local', 'super@dormfix.local');
INSERT INTO user_roles (user_id, role)
SELECT u.id, v.role FROM app_user u
JOIN (VALUES ('worker@dormfix.local', 'WORKER'), ('worker2@dormfix.local', 'WORKER'),
             ('admin@dormfix.local', 'ADMIN'), ('super@dormfix.local', 'SUPER_ADMIN')) AS v(email, role)
  ON u.email = v.email
ON CONFLICT DO NOTHING;

INSERT INTO admin_dormitory_scopes (user_id, dormitory_id)
SELECT u.id, d.id FROM app_user u, dormitory d
WHERE u.email = 'admin@dormfix.local' AND d.name = '세종관'
ON CONFLICT DO NOTHING;

INSERT INTO residence (resident_id, room_space_id, start_date)
SELECT u.id, s.id, DATE '2026-09-01' FROM app_user u
JOIN (VALUES ('resident@dormfix.local', 'A-301'), ('resident2@dormfix.local', 'A-302')) AS v(email, code)
  ON u.email = v.email
JOIN space s ON s.code = v.code
WHERE NOT EXISTS (SELECT 1 FROM residence r WHERE r.resident_id = u.id AND r.end_date IS NULL);

COMMIT;
