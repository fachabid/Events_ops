-- Migration 003 : retrait des secrets de signature écrits en clair dans le journal d'audit
UPDATE audit_logs
SET details = (details - 'secret') || '{"secret_changed": true}'::jsonb
WHERE action = 'ENDPOINT_UPDATED' AND details ? 'secret';
