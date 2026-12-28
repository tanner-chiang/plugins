import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";

const ROOT = join(import.meta.dirname, "../..");
const PREPARE = ".github/scripts/prepare-pstack-sync.sh";
const STAMP = ".github/pstack-upstream";
const SKILL = "pstack/skills/sync-example";
const GENERATOR = "scripts/generate-pstack-harness-trees.mjs";

function fixture(context) {
  const temp = mkdtempSync(join(tmpdir(), "pstack-actions-"));
  context.after(() => rmSync(temp, { recursive: true, force: true }));
  const cwd = join(temp, "repo");
  const output = join(temp, "outputs");
  mkdirSync(cwd);
  const git = (...args) => execFileSync("git", args, { cwd, encoding: "utf8" }).trim();
  const read = (path) => readFileSync(join(cwd, path), "utf8");
  const write = (path, value) => {
    mkdirSync(dirname(join(cwd, path)), { recursive: true });
    writeFileSync(join(cwd, path), value);
  };
  const commit = (message) => {
    git("add", "-A");
    git("commit", "-qm", message);
    return git("rev-parse", "HEAD");
  };
  const upstream = (change) => {
    git("switch", "-q", "source");
    change();
    const sha = commit("upstream change");
    git("update-ref", "refs/remotes/upstream/main", sha);
    git("switch", "-q", "main");
    return sha;
  };
  const prepare = (success = true) => {
    writeFileSync(output, "");
    const result = spawnSync("bash", [PREPARE], {
      cwd, encoding: "utf8", env: { ...process.env, GITHUB_OUTPUT: output },
    });
    assert.equal(result.status === 0, success, result.stdout + result.stderr);
    const outputs = readFileSync(output, "utf8");
    if (!success) assert.equal(outputs, "");
    return outputs;
  };

  git("init", "-q", "-b", "main");
  git("config", "user.name", "Fixture");
  git("config", "user.email", "test@example.com");
  git("config", "core.hooksPath", "/dev/null");
  git("config", "commit.gpgsign", "false");
  const copy = (path) => cpSync(join(ROOT, path), join(cwd, path), {
    recursive: true, filter: (file) => !file.endsWith("/node_modules"),
  });
  copy("pstack");
  commit("common source");
  git("branch", "source");
  for (const path of [PREPARE, GENERATOR, "scripts/pstack", ".claude-plugin/marketplace.json", ".agents/plugins/marketplace.json"]) copy(path);
  write("pstack/docs/harness/local.md", "fork only\n");
  execFileSync(process.execPath, [GENERATOR], { cwd });
  commit("fork harness");
  return { cwd, temp, git, read, write, commit, prepare, upstream };
}

test("sync stages only pstack and its regenerated packages, then advances from the merged checkpoint", (context) => {
  const { cwd, temp, git, read, write, commit, prepare, upstream } = fixture(context);
  const source = upstream(() => {
    write("unrelated/plugin.json", "unrelated");
    write(GENERATOR, "throw new Error('do not import tools');");
    write("harness/pstack/codex/LICENSE", "upstream output");
    write(`${SKILL}/SKILL.md`, "---\nname: sync-example\ndescription: Example\ndisable-model-invocation: true\n---\n# Example\n");
    write(`${SKILL}/scripts/helper`, "#!/bin/sh\necho first\n");
    chmodSync(join(cwd, SKILL, "scripts/helper"), 0o755);
  });
  upstream(() => write("unrelated/plugin.json", "updated unrelated plugin"));
  const outputs = prepare();
  const tree = git("write-tree");
  assert.equal(outputs, `upstream=${source}\ntree=${tree}\n`);
  assert.equal(read(STAMP).trim(), source);
  assert.equal(read("pstack/docs/harness/local.md"), "fork only\n");
  assert.ok(!existsSync(join(cwd, "unrelated")));
  assert.equal(read("harness/pstack/codex/LICENSE"), read("pstack/LICENSE"));
  for (const target of ["claude-code", "codex"]) {
    const helper = `harness/pstack/${target}/skills/sync-example/scripts/helper`;
    assert.equal(execFileSync(join(cwd, helper), { encoding: "utf8" }), "first\n");
  }
  const patch = execFileSync("git", ["diff", "--cached", "--binary", "--full-index", "--no-renames"], { cwd });
  const env = { ...process.env, GIT_INDEX_FILE: join(temp, "publish-index") };
  execFileSync("git", ["read-tree", "HEAD"], { cwd, env });
  execFileSync("git", ["apply", "--cached", "--include=pstack/*", "--include=harness/pstack/*", `--include=${STAMP}`], { cwd, env, input: patch });
  assert.equal(execFileSync("git", ["write-tree"], { cwd, env, encoding: "utf8" }).trim(), tree);
  commit("accept first PR");
  assert.equal(prepare(), "");
  upstream(() => write("other-plugin/file", "ignored"));
  assert.equal(prepare(), "");
  assert.equal(git("status", "--porcelain"), "");
  const next = upstream(() => write(`${SKILL}/scripts/helper`, "#!/bin/sh\necho second\n"));
  assert.ok(prepare().includes(next));
  assert.match(read("harness/pstack/codex/skills/sync-example/scripts/helper"), /second/);
  commit("accept second PR");
  upstream(() => rmSync(join(cwd, SKILL), { recursive: true }));
  prepare();
  for (const target of ["claude-code", "codex"]) {
    assert.ok(!existsSync(join(cwd, "harness/pstack", target, "skills/sync-example/SKILL.md")));
  }
});

test("dirty trees and invalid checkpoints stop before importing files", (context) => {
  const { git, read, write, commit, prepare, upstream } = fixture(context);
  const license = read("pstack/LICENSE");
  upstream(() => write("pstack/LICENSE", "incoming\n"));
  write("local", "do not touch");
  prepare(false);
  assert.equal(read("local"), "do not touch");
  write(STAMP, "not a commit\n");
  commit("invalid checkpoint");
  prepare(false);
  assert.equal(read("pstack/LICENSE"), license);
  assert.equal(git("status", "--porcelain"), "");
});

test("a three-way source conflict yields no publishable tree", (context) => {
  const { git, read, write, commit, prepare, upstream } = fixture(context);
  const before = read("harness/pstack/codex/LICENSE");
  write("pstack/LICENSE", "local\n");
  commit("local change");
  upstream(() => write("pstack/LICENSE", "incoming\n"));
  prepare(false);
  assert.match(git("ls-files", "-u"), /pstack\/LICENSE/);
  assert.equal(read("harness/pstack/codex/LICENSE"), before);
});
