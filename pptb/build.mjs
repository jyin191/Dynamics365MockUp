// Builds the web app into pptb/dist and adds the files npm and Power Platform ToolBox expect at the package root.
import { execSync } from "node:child_process";
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const web = join(here, "..", "src", "web");
const dist = join(here, "dist");

rmSync(dist, { recursive: true, force: true });
execSync(`npm run build -- --outDir "${dist}" --emptyOutDir`, { cwd: web, stdio: "inherit" });

mkdirSync(join(dist, "icons"), { recursive: true });
cpSync(join(here, "icons"), join(dist, "icons"), { recursive: true });
cpSync(join(here, "README.md"), join(dist, "README.md"));
cpSync(join(here, "..", "LICENSE"), join(dist, "LICENSE"));

// The published manifest is the source one without dev-only fields.
const pkg = JSON.parse(readFileSync(join(here, "package.json"), "utf8"));
delete pkg.scripts;
delete pkg.devDependencies;
writeFileSync(join(dist, "package.json"), JSON.stringify(pkg, null, 2) + "\n");
console.log("Built", dist);
