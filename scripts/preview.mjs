// Lokalny podgląd statycznej gry bez PHP, zapisu pomiarów i panelu administratora.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const productionRoot = fileURLToPath(new URL("../dist/", import.meta.url));
const types = { ".js": "text/javascript", ".css": "text/css", ".html": "text/html", ".mp3": "audio/mpeg",
  ".jpg": "image/jpeg", ".ico": "image/x-icon", ".png": "image/png",
  ".svg": "image/svg+xml", ".webp": "image/webp", ".woff2": "font/woff2", ".ttf": "font/ttf",
  ".webmanifest": "application/manifest+json" };
const publicPaths = new Set(["/index.html", "/lekcje.html", "/polacz.html", "/prywatnosc.html", "/admin/panel.css", "/ortolama-sw.js",
  "/family/progress-sync.js", "/family/device-client.js", "/family/child-pairing.js", "/family/child-pairing.css", "/family/pairing-actions.js",
  "/og-image.jpg", "/favicon.ico", "/apple-touch-icon.png"]);

// WebKit sprawdza pierwsze dwa bajty MP3, zanim odtworzy nagranie do końca.
export function audioResponse(data, range) {
  const headers = { "Content-Type": "audio/mpeg", "Accept-Ranges": "bytes", "Cache-Control": "no-cache" };
  const match = range?.match(/^bytes=(\d+)-(\d*)$/);
  if (!match) return { status: 200, headers: { ...headers, "Content-Length": String(data.length) }, body: data };
  const start = Number(match[1]);
  const end = match[2] ? Math.min(Number(match[2]), data.length - 1) : data.length - 1;
  if (start > end) {
    return { status: 416, headers: { ...headers, "Content-Range": `bytes */${data.length}` }, body: "" };
  }
  const body = data.subarray(start, end + 1);
  headers["Content-Range"] = `bytes ${start}-${end}/${data.length}`;
  headers["Content-Length"] = String(body.length);
  return { status: 206, headers, body };
}

export function preview(root = productionRoot) {
  return createServer(async (req, res) => {
    try {
      const url = new URL(req.url, "http://127.0.0.1");
      if (req.method === "POST") { res.writeHead(204).end(); return; }
      const path = url.pathname === "/" ? "/index.html" :
        /^\/lekcje\/?$/.test(url.pathname) ? "/lekcje.html" : decodeURIComponent(url.pathname);
      const file = resolve(root, "." + path);
      if ((!file.startsWith(root+"quiz/") && !publicPaths.has(path)) ||
        !types[extname(file)]) throw Error();
      const data = await readFile(file);
      if (file.endsWith(".mp3")) {
        const { status, headers, body } = audioResponse(data, req.headers.range);
        res.writeHead(status, headers).end(body);
        return;
      }
      res.writeHead(200, { "Content-Type": types[extname(file)], "Cache-Control": "no-cache" }).end(data);
    } catch { res.writeHead(404).end(); }
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.argv[2] || 4177);
  preview().listen(port, "127.0.0.1", () => console.log(`OrtoLama http://127.0.0.1:${port}/`));
}
