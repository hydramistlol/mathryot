BEGIN;
CREATE TABLE IF NOT EXISTS users (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), email text UNIQUE NOT NULL,
 password_hash text NOT NULL, verified boolean NOT NULL DEFAULT false,
 created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE users ADD COLUMN IF NOT EXISTS nickname text;
ALTER TABLE users ADD COLUMN IF NOT EXISTS terms_version text;
ALTER TABLE users ADD COLUMN IF NOT EXISTS daily_goal integer NOT NULL DEFAULT 20 CHECK (daily_goal IN (0,10,20,30,50,100));
ALTER TABLE users ADD COLUMN IF NOT EXISTS nickname_key text;
CREATE UNIQUE INDEX IF NOT EXISTS users_nickname_key ON users(nickname_key);
ALTER TABLE users ADD COLUMN IF NOT EXISTS name text NOT NULL DEFAULT 'Юзер';
ALTER TABLE users ADD COLUMN IF NOT EXISTS image text;
ALTER TABLE users ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE users ALTER COLUMN password_hash DROP NOT NULL;

CREATE TABLE IF NOT EXISTS auth_accounts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
 provider_id text NOT NULL, account_id text NOT NULL, password text,
 access_token text, refresh_token text, id_token text, scope text,
 access_token_expires_at timestamptz, refresh_token_expires_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(provider_id,account_id)
);
CREATE INDEX IF NOT EXISTS auth_accounts_owner ON auth_accounts(user_id);
-- Keep user ids and move existing Argon2 hashes once, inside this transaction.
INSERT INTO auth_accounts(user_id,provider_id,account_id,password)
 SELECT id,'credential',id::text,password_hash FROM users WHERE password_hash IS NOT NULL
 ON CONFLICT(provider_id,account_id) DO NOTHING;
UPDATE users u SET password_hash=NULL WHERE password_hash IS NOT NULL AND EXISTS (
 SELECT 1 FROM auth_accounts a WHERE a.user_id=u.id AND a.provider_id='credential' AND a.password=u.password_hash
);
CREATE TABLE IF NOT EXISTS auth_sessions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
 token text NOT NULL UNIQUE, expires_at timestamptz NOT NULL, ip_address text, user_agent text,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
-- Cap sessions issued before the switch to a 30-minute idle timeout.
UPDATE auth_sessions SET expires_at=updated_at+interval '30 minutes'
 WHERE expires_at>updated_at+interval '30 minutes 5 seconds';
CREATE INDEX IF NOT EXISTS auth_sessions_owner ON auth_sessions(user_id);
CREATE TABLE IF NOT EXISTS auth_verifications (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), identifier text NOT NULL, value text NOT NULL,
 expires_at timestamptz NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS auth_verifications_key ON auth_verifications(identifier);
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
ALTER TABLE training_answers ADD COLUMN IF NOT EXISTS assisted boolean;
ALTER TABLE training_answers ADD COLUMN IF NOT EXISTS reviewed boolean NOT NULL DEFAULT false;
ALTER TABLE daily_statistics
 ADD COLUMN IF NOT EXISTS independent integer NOT NULL DEFAULT 0,
 ADD COLUMN IF NOT EXISTS assisted integer NOT NULL DEFAULT 0,
 ADD COLUMN IF NOT EXISTS manual integer NOT NULL DEFAULT 0,
 ADD COLUMN IF NOT EXISTS timeouts integer NOT NULL DEFAULT 0,
 ADD COLUMN IF NOT EXISTS timed integer NOT NULL DEFAULT 0,
 ADD COLUMN IF NOT EXISTS answered_ms bigint NOT NULL DEFAULT 0;
ALTER TABLE training_answers
 ADD COLUMN IF NOT EXISTS mode text NOT NULL DEFAULT 'legacy',
 ADD COLUMN IF NOT EXISTS local_day date;
ALTER TABLE daily_statistics
 ADD COLUMN IF NOT EXISTS solo_wrong integer NOT NULL DEFAULT 0,
 ADD COLUMN IF NOT EXISTS mode text NOT NULL DEFAULT 'legacy';
DO $$
BEGIN
 IF EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='daily_statistics'::regclass
            AND contype='p' AND cardinality(conkey)=3) THEN
   ALTER TABLE daily_statistics DROP CONSTRAINT daily_statistics_pkey,
     ADD PRIMARY KEY(user_id,day,category,mode);
 END IF;
END $$;
COMMIT;
