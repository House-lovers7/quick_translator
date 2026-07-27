import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const manifestPath = path.join(root, "manifest.json");
const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));

assert.equal(manifest.manifest_version, 3, "Manifest V3 is required");
assert.match(manifest.version, /^\d+(?:\.\d+){0,3}$/, "manifest version must be numeric");
assert.ok([...manifest.name].length <= 75, "manifest name exceeds 75 characters");
assert.ok([...manifest.description].length <= 132, "manifest description exceeds 132 characters");
assert.ok(Number(manifest.minimum_chrome_version) >= 138, "built-in AI requires Chrome 138+");
assert.deepEqual(manifest.permissions, ["storage"], "unexpected extension permission detected");

const packageFiles = new Set();
for (const iconPath of Object.values(manifest.icons || {})) packageFiles.add(iconPath);
if (manifest.background?.service_worker) packageFiles.add(manifest.background.service_worker);
if (manifest.options_page) packageFiles.add(manifest.options_page);
for (const script of manifest.content_scripts || []) {
  for (const jsPath of script.js || []) packageFiles.add(jsPath);
  for (const cssPath of script.css || []) packageFiles.add(cssPath);
}

for (const relativePath of packageFiles) {
  assert.ok(fs.existsSync(path.join(root, relativePath)), `manifest references missing file: ${relativePath}`);
}

const jsFiles = [...packageFiles].filter((relativePath) => relativePath.endsWith(".js"));
for (const relativePath of jsFiles) {
  const absolutePath = path.join(root, relativePath);
  execFileSync(process.execPath, ["--check", absolutePath], { stdio: "pipe" });
  const source = fs.readFileSync(absolutePath, "utf8");
  assert.doesNotMatch(source, /<script[^>]+src=["']https?:\/\//i, `remote script detected: ${relativePath}`);
}

const optionsHtml = fs.readFileSync(path.join(root, manifest.options_page), "utf8");
assert.doesNotMatch(optionsHtml, /<script[^>]+src=["']https?:\/\//i, "remote script detected in options page");

console.log(`manifest ${manifest.version}: ${packageFiles.size} referenced files verified`);
