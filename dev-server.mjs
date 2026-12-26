// Local development only. Vercel serves the static files and api/plan.js by itself.
import http from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";
import handler from "./api/plan.js";
try { process.loadEnvFile(".env"); } catch { /* no .env: demo mode */ }
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".svg": "image/svg+xml" };
const PORT = process.env.PORT || 3000;
http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://x");
  res.status = (c) => { res.statusCode = c; return res; };
  res.json = (o) => { res.setHeader("Content-Type", "application/json"); res.end(JSON.stringify(o)); };
  if (url.pathname === "/api/plan") {
    let raw = ""; for await (const c of req) raw += c;
    try { req.body = raw ? JSON.parse(raw) : {}; } catch { return res.status(400).json({ error: "bad_request" }); }
    return handler(req, res);
  }
  const file = path.normalize(url.pathname === "/" ? "/index.html" : url.pathname);
  if (!TYPES[path.extname(file)]) { res.statusCode = 404; return res.end("Not found"); }
  try { const data = await readFile(path.join(import.meta.dirname, file)); res.setHeader("Content-Type", TYPES[path.extname(file)]); res.end(data); }
  catch { res.statusCode = 404; res.end("Not found"); }
}).listen(PORT, () => console.log(`http://localhost:${PORT}`));
