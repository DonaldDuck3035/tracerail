#!/usr/bin/env node
/**
 * Publish the TraceRail project directory directly to GitHub via the Git Data API
 * using `gh.cmd api` (no local git.exe required).
 *
 * Usage:
 *   node scripts/push-to-github.mjs --repo DonaldDuck3035/tracerail --branch main --message "feat: initial TraceRail release"
 *   node scripts/push-to-github.mjs --repo DonaldDuck3035/tracerail --dry-run
 */

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DEFAULT_GH_CMD =
  "C:\\Users\\User\\.gemini\\config\\plugins\\github\\skills\\github\\scripts\\gh.cmd";

const EXCLUDED_DIRS = new Set([
  "node_modules",
  ".next",
  ".local-db",
  ".vercel",
  ".git",
]);

const EXCLUDED_FILES = new Set([
  ".env",
  ".env.local",
  ".env.development.local",
  ".env.test.local",
  ".env.production.local",
  "next-env.d.ts",
  ".DS_Store",
  "Thumbs.db",
]);

function parseArgs(argv) {
  const args = {
    repo: "",
    branch: "main",
    message: "chore: publish TraceRail snapshot",
    dir: path.resolve(__dirname, ".."),
    gh: process.env.GH_CMD || DEFAULT_GH_CMD,
    dryRun: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === "--repo") {
      args.repo = argv[++i] ?? "";
    } else if (token === "--branch") {
      args.branch = argv[++i] ?? "main";
    } else if (token === "--message" || token === "-m") {
      args.message = argv[++i] ?? args.message;
    } else if (token === "--dir") {
      args.dir = path.resolve(argv[++i] ?? args.dir);
    } else if (token === "--gh") {
      args.gh = argv[++i] ?? args.gh;
    } else if (token === "--dry-run") {
      args.dryRun = true;
    } else if (token === "--help" || token === "-h") {
      printUsage();
      process.exit(0);
    } else {
      throw new Error(`Unknown argument: ${token}`);
    }
  }

  if (!args.repo || !/^[^/\s]+\/[^/\s]+$/.test(args.repo)) {
    printUsage();
    throw new Error("A valid --repo <owner/repo> argument is required.");
  }

  if (!args.branch || /\s/.test(args.branch)) {
    throw new Error("A valid --branch <name> without whitespace is required.");
  }

  if (!fs.existsSync(args.dir) || !fs.statSync(args.dir).isDirectory()) {
    throw new Error(`Source directory does not exist: ${args.dir}`);
  }

  if (!args.dryRun && !fs.existsSync(args.gh)) {
    throw new Error(`gh executable not found at: ${args.gh}`);
  }

  return args;
}

function printUsage() {
  console.log(
    [
      "Usage:",
      "  node scripts/push-to-github.mjs --repo <owner/repo> [options]",
      "",
      "Options:",
      "  --repo <owner/repo>   Target GitHub repository (required)",
      "  --branch <name>       Target branch (default: main)",
      "  --message, -m <text>  Commit message",
      "  --dir <path>          Directory to publish (default: repo root)",
      "  --gh <path>           Path to gh.cmd / gh executable",
      "  --dry-run             List files to publish without calling GitHub API",
      "  --help, -h            Show this help message",
    ].join("\n")
  );
}

function shouldExcludeFile(fileName) {
  if (EXCLUDED_FILES.has(fileName)) return true;
  if (fileName.endsWith(".tsbuildinfo")) return true;
  return false;
}

function collectFiles(rootDir, currentDir = rootDir, results = []) {
  const entries = fs.readdirSync(currentDir, { withFileTypes: true });
  for (const entry of entries) {
    const absPath = path.join(currentDir, entry.name);
    if (entry.isDirectory()) {
      if (EXCLUDED_DIRS.has(entry.name)) continue;
      collectFiles(rootDir, absPath, results);
    } else if (entry.isFile()) {
      if (shouldExcludeFile(entry.name)) continue;
      const relPosix = path.relative(rootDir, absPath).split(path.sep).join("/");
      results.push({ absPath, relPosix });
    }
  }
  return results;
}

function runGhApi(ghCmd, endpoint, { method = "GET", inputFile = null } = {}) {
  const apiArgs = ["api", endpoint];
  if (method !== "GET") {
    apiArgs.push("-X", method);
  }
  if (inputFile) {
    apiArgs.push("--input", inputFile);
  }

  const isWinCmd = process.platform === "win32" && /\.(cmd|bat)$/i.test(ghCmd);
  const cmd = isWinCmd ? "cmd.exe" : ghCmd;
  const finalArgs = isWinCmd ? ["/d", "/c", ghCmd, ...apiArgs] : apiArgs;

  const res = spawnSync(cmd, finalArgs, {
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
    windowsHide: true,
  });

  if (res.error) {
    throw new Error(`Failed to spawn gh (${method} ${endpoint}): ${res.error.message}`);
  }

  if (res.status !== 0) {
    const detail = (res.stderr || res.stdout || "").trim();
    throw new Error(
      `gh api ${method} ${endpoint} failed (exit ${res.status}): ${detail || "unknown error"}`
    );
  }

  const out = (res.stdout || "").trim();
  if (!out) return null;
  try {
    return JSON.parse(out);
  } catch (err) {
    throw new Error(
      `Invalid JSON returned by gh api ${method} ${endpoint}: ${err.message}\n${out.slice(0, 400)}`
    );
  }
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  const [owner, repo] = opts.repo.split("/");
  const encodedBranch = opts.branch
    .split("/")
    .map((part) => encodeURIComponent(part))
    .join("/");

  const files = collectFiles(opts.dir).sort((a, b) =>
    a.relPosix.localeCompare(b.relPosix)
  );

  if (files.length === 0) {
    throw new Error(`No eligible files found in ${opts.dir}`);
  }

  console.log(`Source directory : ${opts.dir}`);
  console.log(`Target           : ${owner}/${repo}@${opts.branch}`);
  console.log(`Files collected  : ${files.length}`);

  if (opts.dryRun) {
    console.log("\nDry run — files that would be published:");
    for (const file of files) {
      const size = fs.statSync(file.absPath).size;
      console.log(`  - ${file.relPosix} (${size} bytes)`);
    }
    return;
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "tracerail-gh-"));
  let tempCounter = 0;

  const writeJsonTmp = (payload) => {
    tempCounter += 1;
    const tmpPath = path.join(tmpDir, `payload-${tempCounter}.json`);
    fs.writeFileSync(tmpPath, JSON.stringify(payload), "utf8");
    return tmpPath;
  };

  try {
    // 1. Read current branch ref SHA
    console.log(`\n[1/6] Reading ref heads/${opts.branch}...`);
    const refData = runGhApi(
      opts.gh,
      `repos/${owner}/${repo}/git/ref/heads/${encodedBranch}`
    );
    const parentCommitSha = refData?.object?.sha;
    if (!parentCommitSha) {
      throw new Error(
        `Could not resolve commit SHA for heads/${opts.branch}. Ensure the branch exists and the repo is initialized.`
      );
    }
    console.log(`      Parent commit: ${parentCommitSha}`);

    // 2. Read base commit's tree SHA (omitted when posting the new tree so deleted files are pruned)
    console.log("[2/6] Reading base commit metadata...");
    const baseCommit = runGhApi(
      opts.gh,
      `repos/${owner}/${repo}/git/commits/${parentCommitSha}`
    );
    const baseTreeSha = baseCommit?.tree?.sha;
    console.log(`      Base tree    : ${baseTreeSha ?? "(none)"}`);

    // 3. Upload each local file as a base64 Git blob
    console.log(`[3/6] Uploading ${files.length} blobs...`);
    const treeEntries = [];
    for (let i = 0; i < files.length; i += 1) {
      const file = files[i];
      const buf = fs.readFileSync(file.absPath);
      const blobInput = writeJsonTmp({
        content: buf.toString("base64"),
        encoding: "base64",
      });

      try {
        const blob = runGhApi(opts.gh, `repos/${owner}/${repo}/git/blobs`, {
          method: "POST",
          inputFile: blobInput,
        });
        if (!blob?.sha) {
          throw new Error(`Blob upload returned no SHA for ${file.relPosix}`);
        }
        treeEntries.push({
          path: file.relPosix,
          mode: "100644",
          type: "blob",
          sha: blob.sha,
        });
        console.log(
          `      [${String(i + 1).padStart(String(files.length).length, " ")}/${files.length}] ${file.relPosix} (${buf.length} bytes)`
        );
      } finally {
        fs.rmSync(blobInput, { force: true });
      }
    }

    // 4. Create new tree without base_tree for an exact snapshot
    console.log("[4/6] Creating snapshot tree...");
    const treeInput = writeJsonTmp({ tree: treeEntries });
    const newTree = runGhApi(opts.gh, `repos/${owner}/${repo}/git/trees`, {
      method: "POST",
      inputFile: treeInput,
    });
    const newTreeSha = newTree?.sha;
    if (!newTreeSha) {
      throw new Error("Tree creation returned no SHA.");
    }
    console.log(`      New tree     : ${newTreeSha}`);

    // 5. Create new commit referencing the parent commit and new tree
    console.log("[5/6] Creating commit...");
    const commitInput = writeJsonTmp({
      message: opts.message,
      tree: newTreeSha,
      parents: [parentCommitSha],
    });
    const newCommit = runGhApi(opts.gh, `repos/${owner}/${repo}/git/commits`, {
      method: "POST",
      inputFile: commitInput,
    });
    const newCommitSha = newCommit?.sha;
    if (!newCommitSha) {
      throw new Error("Commit creation returned no SHA.");
    }
    console.log(`      New commit   : ${newCommitSha}`);

    // 6. Fast-forward branch ref to the new commit
    console.log(`[6/6] Updating refs/heads/${opts.branch}...`);
    const patchInput = writeJsonTmp({ sha: newCommitSha });
    runGhApi(opts.gh, `repos/${owner}/${repo}/git/refs/heads/${encodedBranch}`, {
      method: "PATCH",
      inputFile: patchInput,
    });

    const commitUrl = `https://github.com/${owner}/${repo}/commit/${newCommitSha}`;
    console.log("\nPublished successfully!");
    console.log(`  Commit SHA : ${newCommitSha}`);
    console.log(`  Tree SHA   : ${newTreeSha}`);
    console.log(`  Files      : ${treeEntries.length}`);
    console.log(`  URL        : ${commitUrl}`);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

try {
  main();
} catch (err) {
  console.error(`\nError: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
}
