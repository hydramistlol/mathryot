import { randomBytes } from "node:crypto";

const randomToken = () => randomBytes(32).toString("hex");

// The launcher hands the first browser a short-lived, single-use capability.
// Only the session cookie survives a refresh, and only until the server stops.
export function installInbox(app, origin, render) {
  let launchToken = randomToken();
  const expires = Date.now() + 120000;
  const session = randomToken();
  app.use("/inbox", (_req, res, next) => {
    res.set({
      "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer",
      "Content-Security-Policy":
        "default-src 'none'; script-src 'self'; connect-src 'self'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
    });
    next();
  });
  app.get("/inbox/open", (_req, res) =>
    res
      .type("html")
      .send(
        '<!doctype html><meta charset=utf-8><title>Masikov</title><script src="/inbox/open.js"></script>',
      ),
  );
  app.get("/inbox/open.js", (_req, res) =>
    res.type("js").send(`
 const proof=location.hash.slice(1);
 history.replaceState(null,"","/inbox/open");
 fetch("/inbox/session",{method:"POST",headers:{"X-Inbox-Proof":proof}})
 .finally(()=>location.replace("/inbox"));
 `),
  );
  app.post("/inbox/session", (req, res) => {
    if (
      !launchToken ||
      Date.now() > expires ||
      req.get("origin") !== origin ||
      req.get("X-Inbox-Proof") !== launchToken
    )
      return res.sendStatus(403);
    launchToken = null;
    return res
      .cookie("masikov-inbox", session, {
        path: "/inbox",
        httpOnly: true,
        sameSite: "strict",
      })
      .sendStatus(204);
  });
  app.get("/inbox", (req, res) => {
    if (
      !req
        .get("cookie")
        ?.split(/;\s*/)
        .includes("masikov-inbox=" + session)
    ) {
      return res
        .status(403)
        .type("html")
        .send(
          "<!doctype html><meta charset=utf-8><title>Masikov</title><p>Откройте почту в браузере, который запустил Start.cmd. Если доступ потерян, перезапустите программу и запросите письмо повторно.</p>",
        );
    }
    return render(req, res);
  });
  return origin + "/inbox/open#" + launchToken;
}
