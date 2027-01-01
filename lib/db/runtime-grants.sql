-- Run as migration owner via psql -v app_role=masikov_api against the app database.
-- The role must already exist, must not own the schema and must not be a superuser.
BEGIN;
GRANT USAGE ON SCHEMA public TO :"app_role";
GRANT SELECT, INSERT, UPDATE ON users, user_settings, learning_progress, daily_statistics TO :"app_role";
GRANT SELECT, INSERT, UPDATE, DELETE ON auth_accounts, auth_sessions, auth_verifications TO :"app_role";
GRANT SELECT, INSERT, DELETE ON training_sessions, training_answers TO :"app_role";
GRANT UPDATE (reviewed) ON training_answers TO :"app_role";
GRANT DELETE ON users TO :"app_role";
COMMIT;
