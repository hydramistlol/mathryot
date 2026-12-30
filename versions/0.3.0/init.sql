BEGIN;
CREATE TABLE IF NOT EXISTS users (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), email text UNIQUE NOT NULL,
 password_hash text NOT NULL, verified boolean NOT NULL DEFAULT false,
 created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE users ADD COLUMN IF NOT EXISTS nickname text;
ALTER TABLE users ADD COLUMN IF NOT EXISTS nickname_key text;
CREATE UNIQUE INDEX IF NOT EXISTS users_nickname_key ON users(nickname_key);
CREATE TABLE IF NOT EXISTS sessions (
 digest text PRIMARY KEY, user_id uuid REFERENCES users ON DELETE CASCADE NOT NULL,
 expires timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS auth_tokens (
 digest text PRIMARY KEY, user_id uuid REFERENCES users ON DELETE CASCADE NOT NULL,
 purpose text NOT NULL CHECK (purpose IN ('verify','reset')), expires timestamptz NOT NULL,
 UNIQUE(user_id,purpose)
);
CREATE TABLE IF NOT EXISTS user_settings (
 user_id uuid PRIMARY KEY REFERENCES users ON DELETE CASCADE, settings jsonb NOT NULL
);
CREATE TABLE IF NOT EXISTS learning_progress (
 user_id uuid REFERENCES users ON DELETE CASCADE, kind text, data jsonb NOT NULL,
 PRIMARY KEY(user_id,kind)
);
CREATE TABLE IF NOT EXISTS training_sessions (
 user_id uuid REFERENCES users ON DELETE CASCADE, id uuid, categories text[] NOT NULL,
 started_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(user_id,id)
);
CREATE TABLE IF NOT EXISTS training_answers (
 user_id uuid, id uuid, training_id uuid NOT NULL, category text NOT NULL,
 expression text NOT NULL, answer text, outcome text NOT NULL, duration_ms integer NOT NULL,
 answered_at timestamptz NOT NULL, PRIMARY KEY(user_id,id),
 FOREIGN KEY(user_id,training_id) REFERENCES training_sessions ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS answers_expiry ON training_answers(answered_at);
CREATE INDEX IF NOT EXISTS answers_training ON training_answers(user_id,training_id);
CREATE TABLE IF NOT EXISTS daily_statistics (
 user_id uuid REFERENCES users ON DELETE CASCADE, day date, category text,
 correct integer NOT NULL, wrong integer NOT NULL, skipped integer NOT NULL,
 duration_ms bigint NOT NULL, PRIMARY KEY(user_id,day,category)
);
COMMIT;
