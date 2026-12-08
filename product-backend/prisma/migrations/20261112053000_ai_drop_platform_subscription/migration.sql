-- The platform no longer offers its own script engine: every user brings a provider.
DELETE FROM "user_ai_connections" WHERE "providerId" = 'uxideoar';
