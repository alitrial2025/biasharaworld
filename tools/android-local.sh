#!/usr/bin/env bash
# Build an isolated client for a local Supabase stack and a web server on port 3000.
set -euo pipefail
cd "$(dirname "$0")/.."

curl -fsS --max-time 10 http://127.0.0.1:3000/ >/dev/null
curl -fsS --max-time 10 http://127.0.0.1:54321/auth/v1/health >/dev/null
if command -v supabase >/dev/null; then
  cli=(supabase)
else
  cli=(bash tools/backend-cli.sh supabase)
fi
# Read only the public client key into the build environment.
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY="$("${cli[@]}" status -o json | node -e '
  const config = JSON.parse(require("node:fs").readFileSync(0, "utf8"));
  if (config.API_URL !== "http://127.0.0.1:54321" || !config.PUBLISHABLE_KEY?.startsWith("sb_publishable_")) {
    throw Error("Start local Supabase with a publishable client key first.");
  }
  process.stdout.write(config.PUBLISHABLE_KEY);
')"
export NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321 NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
if [[ -x /workspace/.toolchains/biashara/android-gradle && "$PWD" == /workspace/biasharaworld ]]; then
  builder=(/workspace/.toolchains/biashara/android-gradle)
else
  builder=(./gradlew)
fi
"${builder[@]}" -PbiasharaLocal=true :app:assembleDebug
echo "Local APK built. Use adb reverse for ports 3000 and 54321 before opening the app."
