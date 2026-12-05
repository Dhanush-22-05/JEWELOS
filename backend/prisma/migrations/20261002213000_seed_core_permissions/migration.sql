INSERT INTO "Permission" ("code", "description")
VALUES
    ('customers:read', 'Read customer records within assigned company or branch scope.'),
    ('tags:read', 'Read inventory tags within assigned company or branch scope.')
ON CONFLICT ("code") DO NOTHING;
