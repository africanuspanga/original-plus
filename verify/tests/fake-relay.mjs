import http from "node:http";
import fs from "node:fs";
const out = process.env.OUT;
http.createServer((req, res) => {
  let raw = "";
  req.on("data", (c) => (raw += c));
  req.on("end", () => {
    if (req.headers["x-relay-key"] !== "local-relay-key") { res.writeHead(401); return res.end("Unauthorised"); }
    const b = JSON.parse(raw);
    if (b.action === "balance") return res.end("Tanzania (+255) = 884,");
    fs.appendFileSync(out, JSON.stringify(b) + "\n");
    res.end("000");
  });
}).listen(8099, "127.0.0.1");
