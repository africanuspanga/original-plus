/**
 * Original Plus SMS service.
 *
 * Mobishastra accepts requests from one address only, and the website has no
 * fixed address, so the website posts here and this machine sends the message
 * under the name UJUMBE.
 *
 * It takes a phone number and a text, never a web address, so it cannot be used
 * to reach anything else. The gateway password never leaves this machine.
 */
import http from "node:http";
import crypto from "node:crypto";

const { RELAY_KEY, MOBISHASTRA_USER: USER, MOBISHASTRA_PASSWORD: PASSWORD } = process.env;
const SENDER = process.env.SENDER_ID ?? "UJUMBE";
const PORT = Number(process.env.PORT ?? 8089);
const BASE = process.env.MOBISHASTRA_BASE_URL ?? "https://mshastra.com";
if (!RELAY_KEY || !USER || !PASSWORD) throw new Error("RELAY_KEY, MOBISHASTRA_USER and MOBISHASTRA_PASSWORD are required");

const digest = (v) => crypto.createHash("sha256").update(String(v ?? "")).digest();
const allowed = (key) => crypto.timingSafeEqual(digest(key), digest(RELAY_KEY));

async function gateway(path, params) {
  const url = new URL(path, BASE);
  for (const [k, v] of Object.entries({ user: USER, pwd: PASSWORD, ...params })) url.searchParams.set(k, v);
  const res = await fetch(url, { signal: AbortSignal.timeout(12_000) });
  return { ok: res.ok, text: (await res.text()).trim() };
}

http.createServer((req, res) => {
  const reply = (status, body) => { res.writeHead(status, { "Content-Type": "text/plain" }); res.end(body); };
  if (req.method === "GET" && req.url === "/health") return reply(200, "ok");
  if (req.method !== "POST" || req.url !== "/send") return reply(404, "Not found");
  if (!allowed(req.headers["x-relay-key"])) return reply(401, "Unauthorised");

  let raw = "";
  req.on("data", (chunk) => { raw += chunk; if (raw.length > 4000) req.destroy(); });
  req.on("end", async () => {
    let body;
    try { body = JSON.parse(raw); } catch { return reply(400, "Invalid JSON"); }
    try {
      if (body.action === "balance") {
        const r = await gateway("/balance.aspx", {});
        return reply(r.ok ? 200 : 502, r.text);
      }
      const to = String(body.to ?? "").replace(/\D/g, "");
      const text = String(body.text ?? "");
      if (!/^255[67]\d{8}$/.test(to)) return reply(400, "Invalid destination");
      if (!text || text.length > 320) return reply(400, "Invalid message");
      const r = await gateway("/sendurl.aspx", {
        senderid: SENDER, mobileno: to, msgtext: text, priority: "High", CountryCode: "ALL", ShowError: "C",
      });
      console.log(`${new Date().toISOString()} to ...${to.slice(-4)} ${r.text.slice(0, 80)}`);
      reply(r.ok ? 200 : 502, r.text);
    } catch (err) {
      reply(502, `Gateway error: ${err.message}`);
    }
  });
}).listen(PORT, "127.0.0.1", () => console.log(`SMS service for ${SENDER} on 127.0.0.1:${PORT}`));
