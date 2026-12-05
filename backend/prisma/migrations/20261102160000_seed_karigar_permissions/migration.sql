-- Seed Karigar Module Permissions
INSERT INTO "Permission" ("code", "description") VALUES
  ('karigar:view', 'View Karigar directory, material ledger, settlements, and wastage limits.'),
  ('karigar:create', 'Create new Karigar artisan profiles and master records.'),
  ('karigar:update', 'Edit Karigar profiles, update labour rates, and toggle active status.'),
  ('karigar:delete', 'Delete or archive Karigar artisan records.'),
  ('karigar:material_issue', 'Issue metal, gemstones, and raw materials to Karigar custody.'),
  ('karigar:material_return', 'Record finished items and scrap material returned by Karigar.'),
  ('karigar:settlement', 'Generate labour billing settlements for completed Karigar work.'),
  ('karigar:payment', 'Record financial payments and disbursements to Karigars.'),
  ('karigar:wastage_approve', 'Review and approve or reject excess material wastage reports.')
ON CONFLICT ("code") DO NOTHING;

-- Assign all permissions to Owner, Admin, and Manager roles
INSERT INTO "RolePermission" ("roleId", "permissionCode")
SELECT r."id", p."code"
FROM "Role" r
JOIN "Permission" p ON p."code" IN (
  'karigar:view',
  'karigar:create',
  'karigar:update',
  'karigar:delete',
  'karigar:material_issue',
  'karigar:material_return',
  'karigar:settlement',
  'karigar:payment',
  'karigar:wastage_approve'
)
WHERE r."code" IN ('OWNER', 'ADMIN', 'MANAGER')
ON CONFLICT ("roleId", "permissionCode") DO NOTHING;

-- Assign view permission to Employee role
INSERT INTO "RolePermission" ("roleId", "permissionCode")
SELECT r."id", 'karigar:view'
FROM "Role" r
WHERE r."code" = 'EMPLOYEE'
ON CONFLICT ("roleId", "permissionCode") DO NOTHING;

