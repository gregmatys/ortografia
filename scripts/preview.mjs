// Lokalny podgląd statycznej gry bez PHP, zapisu pomiarów i panelu administratora.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../dist/", import.meta.url));
const types = { ".js": "text/javascript", ".css": "text/css", ".html": "text/html", ".mp3": "audio/mpeg",
  ".svg": "image/svg+xml", ".webp": "image/webp", ".woff2": "font/woff2", ".ttf": "font/ttf",
  ".webmanifest": "application/manifest+json" };

export function preview() {
  return createServer(async (req, res) => {
    try {
      const url = new URL(req.url, "http://127.0.0.1");
      if (req.method === "POST") { res.writeHead(204).end(); return; }
      const path = url.pathname === "/" ? "/index.html" : decodeURIComponent(url.pathname);
      const file = resolve(root, "." + path);
      if ((!file.startsWith(root+"quiz/") && !["/index.html", "/prywatnosc.html", "/admin/panel.css", "/ortolama-sw.js"].includes(path)) ||
        !types[extname(file)]) throw Error();
      const data = await readFile(file);
      res.writeHead(200, { "Content-Type": types[extname(file)], "Cache-Control": "no-cache" }).end(data);
    } catch { res.writeHead(404).end(); }
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.argv[2] || 4177);
  preview().listen(port, "127.0.0.1", () => console.log(`OrtoLama http://127.0.0.1:${port}/`));
}
