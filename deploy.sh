#!/usr/bin/env bash
# One-command deploy to GitHub Pages.
#   ./deploy.sh                 -> build, check, commit ("Update <date>"), push, wait until live
#   ./deploy.sh "my message"    -> same, with your commit message
#   ./deploy.sh --check         -> only build + syntax check, no commit/push
# First run: creates the GitHub repo (public, needed for free Pages) and switches Pages on.
set -euo pipefail
cd "$(dirname "$0")"

REPO_NAME="${REPO_NAME:-zakharc.github.io}"   # user site → served at https://<owner>.github.io/ (old seoul-busan links redirect via the small zakharc/seoul-busan repo)
BRANCH="main"
B='\033[1m'; G='\033[32m'; Y='\033[33m'; R='\033[31m'; N='\033[0m'
say(){ printf "${B}%s${N}\n" "$*"; }
ok(){ printf "${G}✓ %s${N}\n" "$*"; }
warn(){ printf "${Y}! %s${N}\n" "$*"; }
die(){ printf "${R}✗ %s${N}\n" "$*"; exit 1; }

# ---- 0. tools -------------------------------------------------------------
for t in git python3 node; do command -v "$t" >/dev/null || die "$t is required"; done
if ! command -v gh >/dev/null; then
  if command -v brew >/dev/null; then say "Installing GitHub CLI…"; brew install gh; else die "GitHub CLI (gh) is required: https://cli.github.com"; fi
fi

# ---- 1. build + check ------------------------------------------------------
say "Building…"
python3 tools/build.py
python3 - <<'PY'
import re, subprocess, sys, tempfile, os
# korea.html = Korea app, index.html = trip hub, japan/index.html = Japan app (checked once it exists)
pages = ["korea.html", "index.html"] + [p for p in ["japan/index.html"] if os.path.exists(p)]
bad = 0
for page in pages:
    s = open(page, encoding="utf-8").read()
    for i, sc in enumerate(re.findall(r'<script(?: type="module")?>(.*?)</script>', s, re.S)):
        f = os.path.join(tempfile.gettempdir(), f"sb-check-{os.getpid()}-{i}.mjs"); open(f, "w").write(sc)
        r = subprocess.run(["node", "--check", f], capture_output=True, text=True); os.remove(f)
        if r.returncode: bad += 1; print(f"{page} · inline script {i}:", r.stderr[:800])
    print(f"checked {page}")
# Japan ES modules (japan/package.json has "type": "module", so node parses them as ESM)
import glob
mods = sorted(p for p in glob.glob("japan/**/*.js", recursive=True) if "/vendor/" not in p)
for m in mods:
    r = subprocess.run(["node", "--check", m], capture_output=True, text=True)
    if r.returncode: bad += 1; print(f"{m}:", r.stderr[:800])
if mods: print(f"checked {len(mods)} japan modules")
sys.exit(1 if bad else 0)
PY
ok "Build OK ($(cat .build-stamp))"
[[ "${1:-}" == "--check" ]] && exit 0

# ---- 2. GitHub auth --------------------------------------------------------
if ! gh auth status >/dev/null 2>&1; then
  say "Log in to GitHub once (a browser window will open)…"
  gh auth login --web --git-protocol https --hostname github.com
fi
gh auth setup-git >/dev/null 2>&1 || true
OWNER="$(gh api user -q .login)"

# ---- 3. repo (first run only) ---------------------------------------------
if ! git rev-parse --is-inside-work-tree >/dev/null 2>&1; then git init -q -b "$BRANCH"; fi
git branch -M "$BRANCH" 2>/dev/null || true
if ! git remote get-url origin >/dev/null 2>&1; then
  say "Creating github.com/$OWNER/$REPO_NAME …"
  if gh repo view "$OWNER/$REPO_NAME" >/dev/null 2>&1; then
    git remote add origin "https://github.com/$OWNER/$REPO_NAME.git"
  else
    gh repo create "$REPO_NAME" --public --source=. --remote=origin --description "roameo · our trips" >/dev/null
  fi
  ok "Repo ready"
fi
REPO="$(gh repo view --json nameWithOwner -q .nameWithOwner)"
# The live URL follows the repo origin really points at (renamed repos resolve to their new name), not REPO_NAME:
# <owner>/<owner>.github.io is the user site at the root, anything else a project site under /<repo>/.
# tools/move_to_user_site.sh renames seoul-busan → <owner>.github.io and re-points origin.
if [[ "${REPO#*/}" == "$OWNER.github.io" ]]; then SITE="https://$OWNER.github.io/"; else SITE="https://$OWNER.github.io/${REPO#*/}/"; fi
[[ "${REPO#*/}" == "$REPO_NAME" ]] || warn "origin is $REPO, not $OWNER/$REPO_NAME — publishing to $SITE (run tools/move_to_user_site.sh to move to the root)"

# ---- 4. commit + push ------------------------------------------------------
# Dev harnesses (japan/dev/, any */dev/) are for local testing only: GitHub Pages publishes main as-is (.nojekyll),
# so they are taken out of the published commit. The files stay on disk (untracked) for local use.
DEV_DIRS="$(git ls-files | grep -E '^([^/]+/)+dev/' | sed -E 's#^(([^/]+/)*dev)/.*#\1#' | sort -u || true)"
if [[ -n "$DEV_DIRS" ]]; then
  while IFS= read -r d; do git rm -r -q --cached --ignore-unmatch -- "$d"; done <<< "$DEV_DIRS"
  warn "Not publishing dev harnesses: $(echo $DEV_DIRS)"
fi
git add -A -- . ':(exclude)*/dev/**' ':(exclude)dev/**'
if git ls-files | grep -qE '(^|/)dev/'; then die "dev harness files are still staged — refusing to publish"; fi
if git diff --cached --quiet; then
  warn "Nothing new to commit — pushing anyway."
else
  MSG="${1:-Update $(date '+%Y-%m-%d %H:%M')}"
  git -c user.name="$(git config user.name || echo "$OWNER")" -c user.email="$(git config user.email || echo "$OWNER@users.noreply.github.com")" commit -q -m "$MSG"
  ok "Committed: $MSG"
fi
say "Pushing…"
git push -u origin "$BRANCH" -q
ok "Pushed to $REPO"

# ---- 5. Pages on (idempotent) ---------------------------------------------
if ! gh api "repos/$REPO/pages" >/dev/null 2>&1; then
  say "Switching on GitHub Pages…"
  gh api -X POST "repos/$REPO/pages" -f build_type=legacy -f "source[branch]=$BRANCH" -f "source[path]=/" >/dev/null \
    || gh api -X POST "repos/$REPO/pages" -F "source[branch]=$BRANCH" -F "source[path]=/" >/dev/null
  gh repo edit "$REPO" --homepage "$SITE" >/dev/null 2>&1 || true
  ok "Pages enabled"
fi

# ---- 6. wait until the live site serves this build (stamp in the root hub index.html)
STAMP="$(cat .build-stamp)"
say "Waiting for $SITE to serve build $STAMP (usually 30–120 s; the very first build can take ~5 min)…"
HEAD_SHA="$(git rev-parse HEAD)"
for i in $(seq 1 120); do
  LIVE_SHA="$(gh api "repos/$REPO/pages/builds/latest" -q 'select(.status=="built") | .commit' 2>/dev/null || true)"
  if [[ "$LIVE_SHA" == "$HEAD_SHA" ]] || curl -fsSL -H 'Cache-Control: no-cache' "${SITE}index.html?nocache=$RANDOM" 2>/dev/null | grep -q "name=\"build\" content=\"$STAMP\""; then
    echo; ok "Live: $SITE"
    echo
    printf "   Trip hub:    %s   (her link: %s?as=her)\n" "$SITE" "$SITE"
    printf "   Korea:       %skorea.html   · Japan: %sjapan/\n" "$SITE" "$SITE"
    echo
    warn "Phones may show the previous version for up to ~10 min (GitHub Pages cache). Pull-to-refresh helps."
    exit 0
  fi
  printf "."; sleep 5
done
echo; warn "Pushed, but the live page hasn't updated yet. Check progress: https://github.com/$REPO/actions"
