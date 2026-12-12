#!/usr/bin/env bash
# Runbook: move roameo from https://zakharc.github.io/seoul-busan/ to the user-site root https://zakharc.github.io/
#
#   tools/move_to_user_site.sh --redirect-dir <dir> [--dry-run]
#
# What it does (in this order — the old URL is down only between steps 2 and 6, usually 1–3 minutes):
#   1. preflight: gh logged in as the owner, zakharc/seoul-busan exists, zakharc/zakharc.github.io does not,
#      the redirect site has index.html, 404.html, korea.html and japan/index.html
#   2. rename the repo zakharc/seoul-busan → zakharc/zakharc.github.io (a GitHub *user site*, served at the root)
#   3. make sure Pages publishes the renamed repo from main, folder /
#   4. point the local `origin` remote at the renamed repo (deploy.sh then targets it; REPO_NAME defaults to it)
#   5. create a NEW zakharc/seoul-busan from the redirect site (JS redirect keeping path/query/#hash, no-JS
#      meta-refresh + canonical, 404.html for every other old path) and push it
#   6. enable Pages on it (main, /)
#   7. wait for both Pages builds and verify with curl
# --dry-run prints every command instead of running it. Nothing here touches Firestore or the trip docs.
set -euo pipefail

OWNER="${OWNER:-zakharc}"
OLD="${OLD:-seoul-busan}"
NEW="${NEW:-$OWNER.github.io}"
SITE="https://$OWNER.github.io"
DRY=0
REDIRECT_DIR="${REDIRECT_SITE_DIR:-}"
while [[ $# -gt 0 ]]; do
  case "$1" in
    --dry-run) DRY=1 ;;
    --redirect-dir) REDIRECT_DIR="$2"; shift ;;
    -h|--help) sed -n '2,20p' "$0"; exit 0 ;;
    *) echo "unknown argument: $1" >&2; exit 2 ;;
  esac
  shift
done

B='\033[1m'; G='\033[32m'; Y='\033[33m'; R='\033[31m'; N='\033[0m'
say(){ printf "${B}%s${N}\n" "$*"; }
ok(){ printf "${G}✓ %s${N}\n" "$*"; }
warn(){ printf "${Y}! %s${N}\n" "$*"; }
die(){ printf "${R}✗ %s${N}\n" "$*"; exit 1; }
run(){ if (( DRY )); then printf '  + %s\n' "$*"; else "$@"; fi; }
REPO_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
WORK="${WORK:-$(dirname "$REPO_ROOT")/roameo-redirect-site}"   # outside the repo, so deploy.sh never picks it up

pages_on(){ # repo — enable (or re-point) GitHub Pages to main, /
  local repo="$1"
  if (( DRY )); then
    printf '  + gh api repos/%s/pages   # exists? then PUT, else POST\n' "$repo"
    printf '  + gh api -X POST repos/%s/pages -f build_type=legacy -f source[branch]=main -f source[path]=/\n' "$repo"
    printf '  + gh api -X PUT  repos/%s/pages -f build_type=legacy -f source[branch]=main -f source[path]=/\n' "$repo"
    return
  fi
  if gh api "repos/$repo/pages" >/dev/null 2>&1; then
    gh api -X PUT "repos/$repo/pages" -f build_type=legacy -f "source[branch]=main" -f "source[path]=/" >/dev/null
  else
    gh api -X POST "repos/$repo/pages" -f build_type=legacy -f "source[branch]=main" -f "source[path]=/" >/dev/null
  fi
}
wait_built(){ # repo
  local repo="$1"
  if (( DRY )); then printf '  + poll: gh api repos/%s/pages/builds/latest -q .status   # until "built"\n' "$repo"; return; fi
  for _ in $(seq 1 90); do
    [[ "$(gh api "repos/$repo/pages/builds/latest" -q .status 2>/dev/null || true)" == "built" ]] && { ok "Pages built: $repo"; return; }
    printf "."; sleep 5
  done
  echo; warn "Pages for $repo not built yet — check https://github.com/$repo/settings/pages"
}
check(){ # url, expected status, optional grep pattern
  local url="$1" want="$2" pat="${3:-}"
  if (( DRY )); then printf '  + curl -s -o /dev/null -w %%{http_code} %s   # want %s%s\n' "$url" "$want" "${pat:+, body ~ $pat}"; return; fi
  local code body
  code="$(curl -s -o /dev/null -w '%{http_code}' -H 'Cache-Control: no-cache' "$url")"
  [[ "$code" == "$want" ]] || { warn "$url → $code (want $want)"; return 1; }
  if [[ -n "$pat" ]]; then body="$(curl -s -H 'Cache-Control: no-cache' "$url")"; grep -q "$pat" <<< "$body" || { warn "$url: body lacks $pat"; return 1; }; fi
  ok "$url → $code${pat:+ ($pat)}"
}

# ---- 1. preflight ----------------------------------------------------------
if (( DRY )); then say "1. Preflight (dry run: printing commands only)"; else say "1. Preflight"; fi
for t in gh git curl; do command -v "$t" >/dev/null || die "$t is required"; done
[[ -n "$REDIRECT_DIR" ]] || die "--redirect-dir <dir> is required (the redirect site: index.html, 404.html, korea.html, japan/index.html)"
for f in index.html 404.html korea.html japan/index.html; do [[ -f "$REDIRECT_DIR/$f" ]] || die "redirect site lacks $f"; done
grep -q 'location.replace' "$REDIRECT_DIR/index.html" || die "redirect index.html has no JS redirect"
grep -q 'http-equiv="refresh"' "$REDIRECT_DIR/index.html" || warn "redirect index.html has no <meta http-equiv=refresh> fallback"
if (( ! DRY )); then
  gh auth status >/dev/null 2>&1 || die "run: gh auth login"
  [[ "$(gh api user -q .login)" == "$OWNER" ]] || die "gh is not logged in as $OWNER"
  gh repo view "$OWNER/$OLD" >/dev/null 2>&1 || die "$OWNER/$OLD not found (already moved?)"
  if gh api "repos/$OWNER/$NEW" -q .full_name 2>/dev/null | grep -qx "$OWNER/$NEW"; then die "$OWNER/$NEW already exists"; fi
  [[ -z "$(git -C "$REPO_ROOT" status --porcelain)" ]] || warn "working tree has uncommitted changes (they are not part of the move)"
fi
ok "preflight"

# ---- 2. rename -------------------------------------------------------------
say "2. Rename $OWNER/$OLD → $OWNER/$NEW"
run gh api -X PATCH "repos/$OWNER/$OLD" -f name="$NEW" --silent
ok "renamed"

# ---- 3. Pages on the renamed repo (user site, main /) ----------------------
say "3. Pages on $OWNER/$NEW (main, /)"
pages_on "$OWNER/$NEW"
run gh repo edit "$OWNER/$NEW" --homepage "$SITE/"
ok "Pages configured"

# ---- 4. local origin ---------------------------------------------------------
say "4. Local origin → $OWNER/$NEW"
run git -C "$REPO_ROOT" remote set-url origin "https://github.com/$OWNER/$NEW.git"
ok "origin updated (deploy.sh REPO_NAME default is $NEW)"

# ---- 5. new redirect repo under the old name ----------------------------------
say "5. Create $OWNER/$OLD from the redirect site"
run rm -rf "$WORK"
run mkdir -p "$WORK"
run cp -R "$REDIRECT_DIR/." "$WORK/"
run touch "$WORK/.nojekyll"
run git -C "$WORK" init -q -b main
run git -C "$WORK" add -A
run git -C "$WORK" -c user.name="$OWNER" -c user.email="$OWNER@users.noreply.github.com" commit -q -m "Redirect old seoul-busan links to $SITE/"
run gh repo create "$OWNER/$OLD" --public --source "$WORK" --remote origin --push --description "Moved to $SITE/ — redirects old links"
ok "redirect repo pushed"

# ---- 6. Pages on the redirect repo --------------------------------------------
say "6. Pages on $OWNER/$OLD (main, /)"
pages_on "$OWNER/$OLD"
run gh repo edit "$OWNER/$OLD" --homepage "$SITE/"
ok "Pages configured"

# ---- 7. verify ----------------------------------------------------------------
say "7. Wait for Pages and verify"
wait_built "$OWNER/$NEW"
wait_built "$OWNER/$OLD"
fails=0
check "$SITE/" 200 'roameo' || fails=$((fails+1))
check "$SITE/korea.html" 200 'seoul-busan-2026' || fails=$((fails+1))
check "$SITE/japan/" 200 'tabiji' || fails=$((fails+1))
check "$SITE/japan/sw.js" 200 'tabiji-' || fails=$((fails+1))
check "$SITE/japan/dev/c-scenes.html" 404 || fails=$((fails+1))   # dev harnesses are never published
check "$SITE/$OLD/" 200 'location.replace' || fails=$((fails+1))
check "$SITE/$OLD/korea.html" 200 'location.replace' || fails=$((fails+1))
check "$SITE/$OLD/japan/" 200 'location.replace' || fails=$((fails+1))
check "$SITE/$OLD/visual-review/" 404 'location.replace' || fails=$((fails+1))   # custom 404.html still redirects
echo
say "Manual checks (JS redirects keep path, query and #hash):"
echo "  $SITE/$OLD/?as=her                 → $SITE/?as=her"
echo "  $SITE/$OLD/korea.html?trip=sandbox → $SITE/korea.html?trip=sandbox"
echo "  $SITE/$OLD/japan/?as=me#j3         → $SITE/japan/?as=me#j3"
echo "  $SITE/$OLD/#day3                   → $SITE/#day3 → hub forwards to korea.html#day3"
echo "  Home-screen icons saved from the old URLs open the redirect, then the new site."
(( DRY )) && { ok "dry run only — nothing was changed"; exit 0; }
(( fails )) && die "$fails check(s) failed — Pages may still be propagating (CDN ~10 min); re-run the curl checks"
ok "Moved: $SITE/ (old links redirect from $SITE/$OLD/)"
