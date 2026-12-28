# Install pstack for Codex

Use a Codex CLI with `plugin marketplace add` and `plugin add`. From this fork's repository root, verify the generated trees and register the local marketplace once:

```sh
node scripts/generate-pstack-harness-trees.mjs --check
codex plugin marketplace add .
codex plugin add pstack@cursor-plugins
codex plugin list --marketplace cursor-plugins
```

Start a fresh session in your working project. Type `$` to select a skill or enter a namespaced mention, for example:

```text
$pstack:poteto-mode Reproduce the failing test, fix the cause, and verify. Do not commit or open a PR.
$pstack:setup-pstack Discuss roles for this session only. Do not write settings.
```

Use the [Codex adapter](./codex.md) rather than the upstream Cursor setup, model or autonomy defaults. Installed skills resolve the adapter, playbooks and other resources relative to the selected `SKILL.md`. Keep the local marketplace checkout for future refreshes, not as a runtime dependency. If a different marketplace already uses the same name, check `codex plugin marketplace list` and resolve that conflict before adding this one.

## Compatibility

| Layer | Behavior |
| --- | --- |
| Native | Root `plugin.json`, `skills/<name>/SKILL.md`, local marketplace and `$pstack:<name>`. The [portable plugin format](https://developers.openai.com/plugins/build/plugins) requires no second Codex manifest. |
| Build time | Both packages copy the upstream files, license and attribution. Pointers after the first heading identify the adapter. Links to omitted Cursor resources go to GitHub. Codex maps `disable-model-invocation: true` to [skill policy](https://developers.openai.com/codex/skills/) in `agents/openai.yaml`; the original frontmatter stays intact. |
| Adapted | `poteto-mode` selects a playbook; read the relevant principles and peer skills on demand. Roles are briefs. Keep the user's model and reasoning effort. Verify and integrate evidence in the lead session. |
| Conditional | Use authorized parallel delegation when available; otherwise run the briefs sequentially and disclose the missing independent review. Scripts still need their own interpreters and tools. |
| Not portable | Cursor automation, cloud workers, transcripts and model rules do not transfer. Use available, authorized equivalents or report skipped steps. Setup stays in-session unless a supported mechanism and the exact scope are confirmed. |

**Verification boundary.** Codex CLI 0.180.0 installed the local package in a temporary `CODEX_HOME`. With the source hidden, `skills/list` discovered the complete namespaced inventory and the installed logging helper ran. The initial model-visible list excluded explicit-only skills. With a local test response in place of a model, `codex exec` injected each example's skill and adapter pointer for the explicit mention, not the mode for a plain-text mention. These checks establish packaging and selection, not live model behavior, persistence safety or independent review.

## Maintain the fork

Cursor consumes `pstack/` directly. It is the **only source** for both generated packages. The source is Lauren Tan's pstack (see [LICENSE](../../LICENSE)). Never copy one release into the other. Edit skills, scripts, playbooks, roles, references, guides and adapter documents in `pstack/`. The fork owns the platform registrations and build tooling. Version both release trees together with their shared generated README and index.

### Scheduled GitHub sync

Once `.github/workflows/sync-pstack.yml` is on the default branch of `tanner-chiang/plugins`, enable Actions in the fork. Under **Settings → Actions → General → Workflow permissions**, allow GitHub Actions to create and approve pull requests. The workflow only creates PRs; it never approves or merges them. No personal access token is needed.

- **Actions → Sync pstack from upstream → Run workflow** on the default branch starts a dry run by default. Inspect the proposed diff summary and validation logs. Uncheck `dry_run` to propose a PR immediately. The daily run at **03:17 UTC** proposes changes automatically.
- The job fetches `cursor/plugins:main` and applies only the `pstack/` source delta by three-way merge. It keeps fork-only adapters, ignores unrelated plugins and upstream build tooling, regenerates both packages and runs the Node 22 checks. It does not merge the entire upstream Git history or update a local installation.
- The first run uses the shared Git ancestor. Subsequent PRs carry `.github/pstack-upstream`, the last imported upstream commit that changed `pstack/`. Merge it together with its source and generated changes, even if squashing. Do not advance it by hand. A newer full upstream merge takes precedence.
- No source changes means no PR. Review an existing `automation/pstack-` PR before expecting a new one. On conflicts, invalid history, validation failure or branch drift, inspect the failed job and reconcile manually; no automatic conflict resolution or force-push. After merging, update your local checkout and rerun `codex plugin add pstack@cursor-plugins`.

### Manual full upstream merge

Use Node.js 22 as in CI. Check that `upstream` points to `cursor/plugins` before fetching. If it is missing, add it once yourself with `git remote add upstream https://github.com/cursor/plugins.git`. Start with a clean worktree; stop and review unexpected changes.

```sh
git status --short --branch
git fetch upstream
git merge upstream/main
node scripts/update-pstack.mjs
```

If the merge stops, review `git status` and resolve conflicts manually before running the updater. Reconcile source and tooling first; keep a matching, trusted generated baseline and index. Do not combine two hand-edited outputs. The updater checks for unresolved conflicts and incoming harness changes against the **local** tracking ref, not the network. No checkout or no local ref means upstream is unknown: local generation, drift checking and regression tests still run. The updater never integrates Git changes or refreshes installations.

Inspect `git status --short` (including new files) and the diff. An ordinary new `skills/<name>/SKILL.md` with matching name and description, relative links, helpers and references needs no generator edit. Check the executable bit in Git. After reviewing the result, refresh the installed copy yourself and start a new session:

```sh
codex plugin add pstack@cursor-plugins
```

### Where to make changes

| Repository path | Edit when |
| --- | --- |
| `scripts/generate-pstack-harness-trees.mjs` | Register a target, adjust CLI reporting or change shared generated maintenance text. No arguments builds both targets; `--check` only compares. |
| `scripts/pstack/shared.mjs` | Change common discovery, frontmatter checks, metadata, links or Cursor terminology detection. It renders independent in-memory trees. |
| `pstack/docs/harness/<target>.md` | A new Cursor tool, field, path, model convention or workflow assumption needs a mapping or fallback. Add new shared detection terms when necessary and check both adapters. Do not duplicate prompts. |
| `scripts/pstack/codex.mjs` | A verified Codex policy, metadata, packaging or README difference requires code. Keep `.agents/plugins/marketplace.json` pointing to `./harness/pstack/codex`. |
| `scripts/pstack/sync.mjs` | Change ownership, conflict preflight, atomic file replacement or drift handling. |
| `scripts/update-pstack.mjs` | Change Git guardrails or local validation steps. Run `node --test scripts/test/*.test.mjs` and `node scripts/check-pstack-docs.mjs` for broader coverage. |

### Conflicts and recovery

- `harness/pstack/.generated.json` records sorted paths, SHA-256 digests and file modes plus an integrity checksum. It detects accidental corruption, not malicious changes: review it like code. Do not edit it or recalculate checksums to silence drift.
- Generation preflights both packages before writing. Only an unchanged, previously owned stale file may be removed. Unexpected files survive with a warning; `--check` lists them as drift. Unmanaged sibling target directories are out of scope. Move local work outside the generated targets, port intended edits to the source and review the diff. Resolve symlinks, hard links or file/directory collisions manually.
- Back up local work first. Restore a damaged index **and matching outputs** from the same trusted revision or backup. With no index, matching files can be adopted, but unknown stale files cannot be deleted automatically. If no trusted baseline exists, move the affected outputs and index to a safe backup, regenerate from reviewed sources, then compare with the backup. Never clear the shared output directory.
- Ambiguous or conflicting activation policy blocks generation. Keep existing metadata in ordinary YAML block mappings and use a single boolean `policy.allow_implicit_invocation: false` for explicit-only skills. Fix the source, not the copy. Re-run the updater and inspect the results.
