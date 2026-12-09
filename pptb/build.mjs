// Builds the web app into pptb/dist and adds the files npm and Power Platform ToolBox expect at the package root.
import { execSync } from "node:child_process";
import { cpSync, mkdirSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const web = join(here, "..", "src", "web");
const dist = join(here, "dist");

rmSync(dist, { recursive: true, force: true });
execSync(`npm run build -- --outDir "${dist}" --emptyOutDir`, { cwd: web, stdio: "inherit" });

// The icon path in package.json is relative to dist; package.json, README and LICENSE stay at the package root.
mkdirSync(join(dist, "icons"), { recursive: true });
cpSync(join(here, "icons"), join(dist, "icons"), { recursive: true });
cpSync(join(here, "..", "LICENSE"), join(here, "LICENSE"));
console.log("Built", dist);
