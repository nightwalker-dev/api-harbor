import fs from "node:fs";
import path from "node:path";

const staticDir = path.resolve(process.cwd(), ".next/static");

if (!fs.existsSync(staticDir)) {
  console.log("No .next/static directory found. Run `next build` first.");
  process.exit(0);
}

function scanDir(dir) {
  const files = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...scanDir(full));
    } else if (entry.name.endsWith(".js")) {
      files.push(full);
    }
  }
  return files;
}

const jsFiles = scanDir(staticDir);
const FORBIDDEN_STRINGS = [
  "SECRETS_KEY",
  "DATABASE_URL",
  "encryptSecret",
  "decryptSecret",
  "executeHttp",
  "guardedLookup",
  "isBlockedAddress",
];

let leakDetected = false;

for (const file of jsFiles) {
  const content = fs.readFileSync(file, "utf8");
  for (const term of FORBIDDEN_STRINGS) {
    if (content.includes(term)) {
      console.error(`[SECURITY ALERT] Found forbidden server term "${term}" in client bundle: ${file}`);
      leakDetected = true;
    }
  }
}

if (leakDetected) {
  console.error("Client bundle security check failed!");
  process.exit(1);
} else {
  console.log(`✓ Client bundle check passed (${jsFiles.length} client chunks scanned, zero leaks).`);
}
