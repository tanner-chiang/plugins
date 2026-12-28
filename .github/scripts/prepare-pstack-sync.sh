#!/usr/bin/env bash
set -euo pipefail

: "${GITHUB_OUTPUT:?Run this in the sync workflow}"
stamp=.github/pstack-upstream
upstream=$(git rev-parse --verify 'refs/remotes/upstream/main^{commit}')
base=$(git merge-base HEAD "$upstream")

if [[ -n $(git status --porcelain) ]]; then
  echo 'A clean checkout is required for the pstack sync.' >&2
  exit 1
fi

if [[ -f $stamp ]]; then
  previous=$(<"$stamp")
  if ! [[ $previous =~ ^[0-9a-f]{40}$ ]] || ! git merge-base --is-ancestor "$previous" "$upstream"; then
    echo "Invalid $stamp or upstream history changed; review the sync base manually." >&2
    exit 1
  fi
  if git merge-base --is-ancestor "$base" "$previous"; then
    base=$previous
  elif ! git merge-base --is-ancestor "$previous" "$base"; then
    echo 'The upstream checkpoint and Git merge base diverged.' >&2
    exit 1
  fi
fi

echo "Checking cursor/plugins $base..$upstream (pstack/ only)"
if git diff --quiet "$base" "$upstream" -- pstack/; then
  echo 'No upstream pstack changes.'
  exit 0
fi

upstream=$(git rev-list -1 --first-parent "$upstream" -- pstack/)
[[ $upstream =~ ^[0-9a-f]{40}$ ]]
git diff --binary --full-index --no-renames "$base" "$upstream" -- pstack/ |
  git apply --3way --index --whitespace=nowarn
if git diff --cached --quiet -- pstack/; then
  echo 'The source changes are already present.'
  exit 0
fi
if git ls-files --stage -- pstack/ | grep -Ev '^100(644|755) '; then
  echo 'Only regular files are supported in pstack/.' >&2
  exit 1
fi

node scripts/generate-pstack-harness-trees.mjs
node scripts/generate-pstack-harness-trees.mjs --check
printf '%s\n' "$upstream" > "$stamp"
git add -- "$stamp" harness/pstack/.generated.json harness/pstack/README.md
git add --all --force -- harness/pstack/claude-code/ harness/pstack/codex/
git diff --cached --stat
tree=$(git write-tree)
echo "upstream=$upstream" >> "$GITHUB_OUTPUT"
echo "tree=$tree" >> "$GITHUB_OUTPUT"
