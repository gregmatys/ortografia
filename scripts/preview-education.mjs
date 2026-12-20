import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, sep } from "node:path";
import { preview } from "./preview.mjs";

const output = mkdtempSync(join(tmpdir(), "ortolama-pilot-"));
process.on("exit", () => rmSync(output, { recursive: true, force: true }));
execFileSync(process.execPath, ["build.mjs"], {
  stdio: "inherit", env: { ...process.env, OUTPUT: output, ORTOLAMA_TARGET: "test", ORTOLAMA_EDUCATION: "1",
    ORTOLAMA_LOCAL_PREVIEW: "1" },
});
const server = preview(output + sep);
const port = Number(process.argv[2] || 4192);
server.listen(port, "127.0.0.1", () => console.log("OrtoLama TEST · http://127.0.0.1:" + port + "/"));
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => server.close());
