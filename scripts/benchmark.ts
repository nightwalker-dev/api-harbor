import { execSync } from "node:child_process";

console.log("Starting API Harbor Reproducible Benchmark Suite...\n");
try {
  execSync("npx vitest run tests/bench/throughput.test.ts", {
    stdio: "inherit",
    env: process.env,
  });
} catch {
  process.exit(1);
}
