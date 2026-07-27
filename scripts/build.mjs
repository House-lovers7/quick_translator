import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const manifest = JSON.parse(fs.readFileSync(path.join(root, "manifest.json"), "utf8"));
const outputDir = path.join(root, "dist");
const outputPath = path.join(outputDir, `quick-translator-${manifest.version}.zip`);
const stagingRoot = fs.mkdtempSync(path.join(os.tmpdir(), "quick-translator-build-"));

for (const relativePath of ["manifest.json", "src", "icons"]) {
  fs.cpSync(path.join(root, relativePath), path.join(stagingRoot, relativePath), { recursive: true });
}

fs.mkdirSync(outputDir, { recursive: true });
if (fs.existsSync(outputPath)) fs.rmSync(outputPath);
execFileSync("zip", ["-qr", outputPath, "."], { cwd: stagingRoot, stdio: "inherit" });

const size = fs.statSync(outputPath).size;
console.log(`${path.relative(root, outputPath)} (${size} bytes)`);
