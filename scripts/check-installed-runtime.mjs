import { execFile } from "node:child_process";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { lstat, mkdir, mkdtemp, rm, symlink } from "node:fs/promises";
import { pathToFileURL, fileURLToPath } from "node:url";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);
const repositoryRoot = fileURLToPath(new URL("../", import.meta.url));
const installRoot = await mkdtemp(join(tmpdir(), "potassium-openclaw-install-"));
const maxBuffer = 10 * 1024 * 1024;
const audit = process.argv.includes("--audit");

try {
  const packageDir = join(installRoot, "package");
  const consumerDir = join(installRoot, "consumer");
  await mkdir(packageDir);
  await mkdir(consumerDir);

  const packageInfo = await npmPack(packageDir);
  const archive = join(packageDir, packageInfo.filename);
  await execFileAsync("npm", ["install", archive, "--omit=dev", "--ignore-scripts", "--no-audit", "--no-fund"], {
    cwd: consumerDir,
    maxBuffer,
  });

  const installedExtension = join(consumerDir, "node_modules", "@opencow42", "potassium-openclaw");
  const installedHost = join(consumerDir, "node_modules", "openclaw");
  for (const hostPath of [installedHost, join(installedExtension, "node_modules", "openclaw")]) {
    try {
      await lstat(hostPath);
      throw new Error("Production installation unexpectedly installed OpenClaw");
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
  }
  if (audit) {
    const { stdout } = await execFileAsync("npm", ["audit", "--omit=dev", "--audit-level=high"], {
      cwd: consumerDir,
      maxBuffer,
    });
    console.log(stdout.trim());
  }

  // Simulate the host supplying its own OpenClaw installation to the plugin.
  await symlink(join(repositoryRoot, "node_modules", "openclaw"), installedHost, "junction");

  const extensionRequire = createRequire(join(installedExtension, "index.js"));
  extensionRequire.resolve("liquid-potassium");
  await import(pathToFileURL(join(installedExtension, "index.js")).href);

  console.log(`Installed runtime smoke check passed: ${packageInfo.filename}`);
} finally {
  await rm(installRoot, { recursive: true, force: true });
}

async function npmPack(packageDir) {
  const { stdout } = await execFileAsync("npm", ["pack", "--json", "--pack-destination", packageDir], {
    cwd: repositoryRoot,
    maxBuffer,
  });

  let packageResults;
  try {
    packageResults = JSON.parse(stdout);
  } catch (error) {
    throw new Error(`Unable to parse npm pack --json output: ${error.message}\n${stdout}`);
  }

  const [packageInfo] = Array.isArray(packageResults) ? packageResults : Object.values(packageResults ?? {});
  if (!packageInfo?.filename) {
    throw new Error("npm pack --json did not return a package filename");
  }

  return packageInfo;
}
