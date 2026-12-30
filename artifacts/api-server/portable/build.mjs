import { build } from "esbuild";
import { copyFileSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";
const out = resolve(process.argv[2]);
mkdirSync(out, { recursive: true });
copyFileSync("portable/local.mjs", out + "/local.mjs");
copyFileSync("../../lib/db/migrations/001_accounts.sql", out + "/init.sql");
await build({
  stdin: {
    contents: `
 import {localRoutes,ready} from "./local.mjs";
 import {installSecurity,finishSecurity} from "./src/security";
 import {installInbox} from "./portable/inbox.mjs";
 import express from "express";
 import accounts from "./src/routes/accounts";
 const app=express();
 installSecurity(app);
 localRoutes(app,installInbox);

 app.use("/api/account",accounts);
 const root=process.env.WEB_ROOT;
 app.use(express.static(root));
 app.get(/^(?!\\/api\\/).*/,(_,res)=>res.sendFile("index.html",{root}));
 finishSecurity(app);
 app.listen(Number(process.env.PORT),"127.0.0.1",err=>{if(err)throw err;ready()});
 `,
    resolveDir: process.cwd(),
  },
  bundle: true,
  format: "esm",
  platform: "node",
  target: "node24",
  outfile: out + "/server.mjs",
  external: ["./local.mjs"],
  banner: {
    js: 'import {createRequire} from "node:module";const require=createRequire(import.meta.url);',
  },
  plugins: [
    {
      name: "portable",
      setup(b) {
        b.onResolve({ filter: /^@electric-sql\/pglite$/ }, () => ({
          path: "../../pglite/dist/index.js",
          external: true,
        }));
        b.onResolve({ filter: /^@workspace\/db$/ }, () => ({
          path: "db",
          namespace: "local",
        }));
        b.onResolve({ filter: /^\.\/mail$/ }, (args) =>
          args.importer.endsWith("/routes/auth.ts")
            ? { path: "mail", namespace: "local" }
            : undefined,
        );
        b.onLoad({ filter: /.*/, namespace: "local" }, (args) => ({
          resolveDir: process.cwd(),
          contents:
            args.path === "db"
              ? 'import {client,pool} from "./local.mjs";import {drizzle} from "drizzle-orm/pglite";export {pool};export const db=drizzle(client);'
              : 'import {sendLocal} from "./local.mjs";export async function send(email,purpose,token){sendLocal(email,purpose==="verify"?"Подтверждение почты":"Смена пароля",purpose,token)}',
        }));
      },
    },
  ],
});
