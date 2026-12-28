#!/bin/bash
# Start a fresh private copy of nw_sample on 5656, serving this repo's build: for the browser tests, or to try the app.
#
#   npm run build && e2e/start-nw.sh        then, in another terminal: npx playwright test nw help user-tables apps
#
# The copy is made each time, so the tests always start from the same data. It gets the Admin App's server side and nw's
# yaml and help from gold (../ApiLogicServer-src), so gold is tested before a BLT. Ctrl+C stops it. samples/ is never changed.
#
#   EDIT=false e2e/start-nw.sh              as in production: help is shown, nothing can be changed
#   PORT=5668 e2e/start-nw.sh              when 5656 is in use; then ADMIN_SERVER=http://localhost:5668 npx playwright test ...
#   MANAGER=<path> SCRATCH=<path>           other places for the Manager, and for the copy
set -euo pipefail
here="$(cd "$(dirname "$0")/.." && pwd)"
manager="${MANAGER:-$here/../../build_and_test/genai-logic}"
gold="$here/../ApiLogicServer-src/api_logic_server_cli/prototypes"
port="${PORT:-5656}"
copy="${SCRATCH:-${TMPDIR:-/tmp}}/gla_nw_copy"

if lsof -nP -iTCP:"$port" -sTCP:LISTEN >/dev/null 2>&1; then echo "Port $port is in use: stop that server first, or set PORT"; exit 1; fi
[ -f "$here/build/index.html" ] || { echo "No build: run npm run build first"; exit 1; }
[ -d "$manager/samples/nw_sample" ] || { echo "No samples/nw_sample in $manager: set MANAGER"; exit 1; }

# only ever replace a copy that this script made
if [ -e "$copy" ] && [ ! -f "$copy/.gla_test_copy" ]; then echo "$copy exists, and is not a test copy: move it"; exit 1; fi
rm -rf "$copy"; mkdir -p "$copy/logs"; touch "$copy/.gla_test_copy"
rsync -a --exclude venv --exclude __pycache__ --exclude 'logs/*' --exclude .git "$manager/samples/nw_sample/" "$copy/"
cp "$gold/base/api/api_discovery/page_help.py" "$copy/api/api_discovery/"
cp "$gold/base/ui/admin/admin_loader.py" "$copy/ui/admin/"
cp "$gold/base/api/system/rule_notes.py" "$copy/api/system/"
cp "$gold/nw/api/api_discovery/authentication_expose_api_models.py" "$copy/api/api_discovery/"   # the user tables, and their app
cp "$gold/base/ui/admin/authentication_admin.yaml" "$copy/ui/admin/"
cp -R "$gold/nw/logic/"* "$copy/logic/"                      # nw's rules
rm -rf "$copy/ui/admin/help" "$copy/ui/admin/suggestions"; mkdir -p "$copy/ui/admin/help"
cp "$gold/base/ui/admin/help/"* "$copy/ui/admin/help/"
cp -R "$gold/nw/ui/admin/"* "$copy/ui/admin/"
cd "$copy"
if [ "$port" != 5656 ]; then   # nw's photos are at http://localhost:5656
  sqlite3 database/db.sqlite "update Employee set PhotoPath = replace(PhotoPath, ':5656', ':$port')"
fi
git init -q . && git add -A && git -c user.name=test -c user.email=test@localhost commit -qm "as created"   # the panel counts files not committed

[ -f "$manager/venv/bin/activate" ] && source "$manager/venv/bin/activate"
echo "The copy is $copy"
echo "Open http://localhost:$port (admin or s1, password p)"
export APILOGICPROJECT_ADMIN_EDIT="${EDIT:-true}" APILOGICPROJECT_SRA="$here/build"
exec python api_logic_server_run.py --port="$port" --swagger_port="$port" > logs/server.log 2>&1
