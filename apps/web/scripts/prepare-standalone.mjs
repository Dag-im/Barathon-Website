// Copies the static assets and public folder next to the standalone server (Next.js does not do this itself).
// Run after `next build`. Used by `pnpm --filter web build` and by the Dockerfile.
import { cpSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const standalone = join(root, ".next", "standalone", "apps", "web");
if (!existsSync(standalone)) {
  console.error("No standalone build found. Run `next build` first (output: standalone).");
  process.exit(1);
}
const staticSrc = join(root, ".next", "static");
const staticDst = join(standalone, ".next", "static");
rmSync(staticDst, { recursive: true, force: true });
mkdirSync(dirname(staticDst), { recursive: true });
cpSync(staticSrc, staticDst, { recursive: true });
const publicDst = join(standalone, "public");
rmSync(publicDst, { recursive: true, force: true });
cpSync(join(root, "public"), publicDst, { recursive: true });
console.log(`Standalone server ready: node ${join(".next", "standalone", "apps", "web", "server.js")}`);
