import { allowMessage } from "./guard";
import { betterAuth } from "better-auth/minimal";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { verifyPassword } from "better-auth/crypto";
import { db } from "@workspace/db";
import {
  users,
  authSessions,
  authVerifications,
  authAccounts,
} from "@workspace/db/schema";
import { argon2, randomBytes, timingSafeEqual } from "node:crypto";
import { send } from "./mail";

export const origin = process.env.APP_ORIGIN || "http://localhost:3000";
const secret = process.env.BETTER_AUTH_SECRET;
if (!secret || secret.length < 32)
  throw Error("Set BETTER_AUTH_SECRET before starting Masikov");
function derive(password: string, salt: string) {
  return new Promise<Buffer>((resolve, reject) =>
    argon2(
      "argon2id",
      {
        message: password,
        nonce: Buffer.from(salt, "hex"),
        parallelism: 1,
        memory: 19456,
        passes: 2,
        tagLength: 32,
      },
      (err, key) => (err ? reject(err) : resolve(key)),
    ),
  );
}
async function hash(password: string) {
  const salt = randomBytes(32).toString("hex");
  return salt + ":" + (await derive(password, salt)).toString("hex");
}
// Portable 0.4.0 used Better Auth scrypt. Keep verifying those records.
async function verify(input: { hash: string; password: string }) {
  if (!/^[a-f0-9]{64}:[a-f0-9]{64}$/.test(input.hash))
    return verifyPassword(input);
  const [salt, value] = input.hash.split(":");
  return timingSafeEqual(
    await derive(input.password, salt),
    Buffer.from(value, "hex"),
  );
}
export const auth = betterAuth({
  secret,
  baseURL: origin,
  basePath: "/api/account",
  logger: { disabled: true },
  verification: { storeIdentifier: "hashed" },
  telemetry: { enabled: false },
  database: drizzleAdapter(db, {
    provider: "pg",
    schema: {
      user: users,
      account: authAccounts,
      session: authSessions,
      verification: authVerifications,
    },
    transaction: true,
  }),
  advanced: {
    database: { generateId: "uuid" },
    defaultCookieAttributes: {
      path: "/api/account",
      sameSite: "lax",
      httpOnly: true,
      secure: origin.startsWith("https://"),
    },
  },
  user: {
    deleteUser: { enabled: true },
    additionalFields: {
      nickname: { type: "string", required: false, input: false },
      termsVersion: { type: "string", required: false, returned: false },
    },
  },
  session: { expiresIn: 1800, updateAge: 60 },
  emailAndPassword: {
    enabled: true,
    autoSignIn: false,
    requireEmailVerification: true,
    password: { hash, verify },
    revokeSessionsOnPasswordReset: true,
    resetPasswordTokenExpiresIn: 1800,
    sendResetPassword: ({ user, token }) =>
      allowMessage(user.email, "reset")
        ? send(user.email, "reset", token)
        : Promise.resolve(),
  },
  emailVerification: {
    sendOnSignUp: true,
    sendOnSignIn: true,
    expiresIn: 1800,
    sendVerificationEmail: ({ user, token }) =>
      allowMessage(user.email, "verify")
        ? send(user.email, "verify", token)
        : Promise.resolve(),
  },
});
