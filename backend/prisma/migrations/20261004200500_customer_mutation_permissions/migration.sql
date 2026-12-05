INSERT INTO "Permission" ("code", "description")
VALUES
    ('WRITE', 'Create and update customer records within assigned tenant scope.'),
    ('DELETE', 'Deactivate customer records within assigned tenant scope.')
ON CONFLICT ("code") DO NOTHING;

INSERT INTO "RolePermission" ("roleId", "permissionCode")
SELECT r."id", p."code"
FROM "Role" r
CROSS JOIN "Permission" p
WHERE r."code" IN ('OWNER', 'ADMIN')
  AND p."code" IN ('WRITE', 'DELETE')
ON CONFLICT ("roleId", "permissionCode") DO NOTHING;
