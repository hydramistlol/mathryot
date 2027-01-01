import {
  pgTable,
  uuid,
  text,
  timestamp,
  date,
  integer,
  bigint,
  boolean,
  jsonb,
  primaryKey,
  foreignKey,
  index,
  unique,
} from "drizzle-orm/pg-core";

const instant = () => timestamp({ withTimezone: true }).notNull();
const dates = () => ({
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});
export const users = pgTable("users", {
  id: uuid().defaultRandom().primaryKey(),
  email: text().notNull().unique(),
  nickname: text(),
  termsVersion: text("terms_version"),
  daily_goal: integer().notNull().default(20),
  nickname_key: text().unique("users_nickname_key"),
  password_hash: text(),
  name: text().notNull().default("Юзер"),
  image: text(),
  emailVerified: boolean("verified").notNull().default(false),
  ...dates(),
});
const owner = () =>
  uuid()
    .notNull()
    .references(() => users.id, { onDelete: "cascade" });
const userRef = () =>
  uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" });
export const authSessions = pgTable(
  "auth_sessions",
  {
    id: uuid().defaultRandom().primaryKey(),
    userId: userRef(),
    token: text().notNull().unique(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    ...dates(),
  },
  (t) => [index("auth_sessions_owner").on(t.userId)],
);
export const authAccounts = pgTable(
  "auth_accounts",
  {
    id: uuid().defaultRandom().primaryKey(),
    userId: userRef(),
    providerId: text("provider_id").notNull(),
    accountId: text("account_id").notNull(),
    password: text(),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    scope: text(),
    accessTokenExpiresAt: timestamp("access_token_expires_at", {
      withTimezone: true,
    }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", {
      withTimezone: true,
    }),
    ...dates(),
  },
  (t) => [
    unique().on(t.providerId, t.accountId),
    index("auth_accounts_owner").on(t.userId),
  ],
);
export const authVerifications = pgTable(
  "auth_verifications",
  {
    id: uuid().defaultRandom().primaryKey(),
    identifier: text().notNull(),
    value: text().notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    ...dates(),
  },
  (t) => [index("auth_verifications_key").on(t.identifier)],
);
export const userSettings = pgTable("user_settings", {
  user_id: owner().primaryKey(),
  settings: jsonb().notNull(),
});
export const learningProgress = pgTable(
  "learning_progress",
  { user_id: owner(), kind: text().notNull(), data: jsonb().notNull() },
  (t) => [primaryKey({ columns: [t.user_id, t.kind] })],
);
export const trainingSessions = pgTable(
  "training_sessions",
  {
    user_id: owner(),
    id: uuid().notNull(),
    categories: text().array().notNull(),
    started_at: instant().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.user_id, t.id] })],
);
export const trainingAnswers = pgTable(
  "training_answers",
  {
    user_id: uuid().notNull(),
    id: uuid().notNull(),
    training_id: uuid().notNull(),
    category: text().notNull(),
    expression: text().notNull(),
    answer: text(),
    outcome: text().notNull(),
    duration_ms: integer().notNull(),
    answered_at: instant(),
    assisted: boolean(),
    reviewed: boolean().notNull().default(false),
    mode: text().notNull().default("legacy"),
    local_day: date(),
  },
  (t) => [
    primaryKey({ columns: [t.user_id, t.id] }),
    foreignKey({
      columns: [t.user_id, t.training_id],
      foreignColumns: [trainingSessions.user_id, trainingSessions.id],
    }).onDelete("cascade"),
    index("answers_expiry").on(t.answered_at),
    index("answers_training").on(t.user_id, t.training_id),
  ],
);
export const dailyStatistics = pgTable(
  "daily_statistics",
  {
    user_id: owner(),
    day: date().notNull(),
    category: text().notNull(),
    correct: integer().notNull(),
    wrong: integer().notNull(),
    skipped: integer().notNull(),
    independent: integer().notNull().default(0),
    assisted: integer().notNull().default(0),
    manual: integer().notNull().default(0),
    timeouts: integer().notNull().default(0),
    mode: text().notNull().default("legacy"),
    solo_wrong: integer().notNull().default(0),
    timed: integer().notNull().default(0),
    answered_ms: bigint({ mode: "number" }).notNull().default(0),
    duration_ms: bigint({ mode: "number" }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.user_id, t.day, t.category, t.mode] })],
);
