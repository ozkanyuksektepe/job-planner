#!/bin/sh
# Installs bin/jobPlanner.app into ~/Applications. The first time, the repo's database and
# backups are copied (never moved); later runs only replace the app and leave the data alone.
set -eu
cd "$(dirname "$0")/.."

app="$HOME/Applications/jobPlanner.app"
data="$HOME/Library/Application Support/jobPlanner"

if pgrep -f "$app/Contents/MacOS/" >/dev/null; then
	echo "jobPlanner açık. Önce pencereyi kapatın, sonra yeniden deneyin." >&2
	exit 1
fi

mkdir -p "$data" "$HOME/Applications"
if [ ! -e "$data/jobplanner.db" ] && [ -e jobplanner.db ]; then
	# .backup gives a consistent copy even while "make dev" has the database open.
	sqlite3 -readonly jobplanner.db ".backup '$data/jobplanner.db.tmp'"
	mv "$data/jobplanner.db.tmp" "$data/jobplanner.db"
	if [ -d backups ] && [ ! -e "$data/backups" ]; then cp -Rp backups "$data/backups"; fi
	echo "Görevler kopyalandı: $data"
fi

rm -rf "$app"
ditto bin/jobPlanner.app "$app"
echo "Kuruldu: $app"
