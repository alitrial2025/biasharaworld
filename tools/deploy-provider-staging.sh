#!/usr/bin/env bash
set -euo pipefail

repo_root="$(cd "$(dirname "$0")/.." && pwd)"
cd "$repo_root"

if ! git diff --quiet HEAD -- .vercelignore web shared ||
  [[ -n $(git ls-files --others --exclude-standard -- .vercelignore web shared) ]]; then
  echo 'Commit the website and shared changes you intend to release before deploying staging.' >&2
  exit 1
fi

release_dir="$(mktemp -d)"
trap 'rm -rf -- "$release_dir"' EXIT
source_dir="$release_dir/source"
mkdir "$source_dir"
git archive HEAD -- .vercelignore web shared | tar -xf - -C "$source_dir"
test -f "$source_dir/web/package.json"
test -f "$source_dir/shared/operation-contracts.json"

bash tools/backend-cli.sh vercel deploy --cwd "$source_dir" \
  --project prj_yPKKqhYLJF7MQm8QU3oTJxkZZVUx --scope biasharaworld \
  --environment preview --yes --verify --json > "$release_dir/deployment.json"
deployment_url="$(node --input-type=module - "$release_dir/deployment.json" <<'JS'
import { readFileSync } from "node:fs";
const { deployment } = JSON.parse(readFileSync(process.argv[2], "utf8"));
if (deployment?.readyState !== "READY" || !deployment.verification?.ok || deployment.target === "production") {
  throw new Error("The Preview deployment did not pass verification.");
}
console.log(deployment.url);
JS
)"

check_workspace_route() {
  local status="$1"
  local response_path="$2"
  if [[ "$status" != 401 ]]; then
    echo "Expected the workspace API to require sign-in. Received HTTP $status." >&2
    return 1
  fi
  node --input-type=module - "$response_path" <<'JS'
import { readFileSync } from "node:fs";
const response = JSON.parse(readFileSync(process.argv[2], "utf8"));
if (response.error !== "Sign in to continue.") throw new Error("Unexpected workspace API response.");
JS
}

candidate_status="$(cd "$source_dir" &&
  bash "$repo_root/tools/backend-cli.sh" vercel curl /api/workspace --deployment "$deployment_url" \
    --scope biasharaworld -- --silent --show-error --max-time 20 \
    --output "$release_dir/candidate-check.json" --write-out '%{http_code}')"
check_workspace_route "$candidate_status" "$release_dir/candidate-check.json"

bash tools/backend-cli.sh vercel alias set "$deployment_url" biasharaworld-staging.vercel.app \
  --cwd "$source_dir" --scope biasharaworld
alias_status="$(curl --silent --show-error --max-time 15 --output "$release_dir/public-check.json" \
  --write-out '%{http_code}' https://biasharaworld-staging.vercel.app/api/workspace)"
check_workspace_route "$alias_status" "$release_dir/public-check.json"
