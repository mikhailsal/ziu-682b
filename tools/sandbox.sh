#!/usr/bin/env bash
# Runs a command that executes dependency code inside the checks sandbox (bubblewrap).
# Usage: tools/sandbox.sh [--net] [--required] [--] <command> [args...]
#   --net       network on (npm ci, dev server, browser install); off by default
#   --required  refuse to run without bwrap (the pre-push hook passes it)
# Inside: an empty home except Node, the npm cache and the Playwright browsers; .git is
# read-only; the private paths and the host sockets under /run are hidden.
set -euo pipefail
: "${HOME:?ENV011 tools/sandbox.sh: HOME не задан}"

net=0
required=0
while [[ $# -gt 0 ]]; do
  case "$1" in
    --net) net=1 ;;
    --required) required=1 ;;
    --)
      shift
      break
      ;;
    *) break ;;
  esac
  shift
done
if [[ $# -eq 0 ]]; then
  echo "ENV010 tools/sandbox.sh: не задана команда." >&2
  echo "  Пример: tools/sandbox.sh --net npm ci" >&2
  exit 2
fi

root="$(cd "$(dirname "$0")/.." && pwd)"
if ! command -v bwrap > /dev/null 2>&1; then
  if [[ "${required}" = 1 ]]; then
    echo "HOOK010 песочница проверок недоступна: bwrap не найден." >&2
    echo "  Исправление: установите bubblewrap (sudo apt install bubblewrap)." >&2
    echo "  Повтор: git push origin work:main" >&2
    exit 1
  fi
  echo "sandbox: bwrap не найден, команда идёт без песочницы" >&2
  exec "$@"
fi

node_path="$(command -v node)"
node_bin="$(readlink -f "${node_path}")"
node_prefix="$(dirname "$(dirname "${node_bin}")")"
git_common="$(git -C "${root}" rev-parse --path-format=absolute --git-common-dir)"
mode=checks
cache=--ro-bind
if [[ "${net}" = 1 ]]; then
  mode=net
  cache=--bind
fi
mkdir -p "${HOME}/.npm" "${HOME}/.cache/ms-playwright"

args=(--ro-bind / / --dev /dev --proc /proc --tmpfs /tmp --tmpfs /dev/shm --tmpfs /run
  --ro-bind-try /run/systemd/resolve /run/systemd/resolve
  --tmpfs "${HOME}" --ro-bind "${node_prefix}" "${node_prefix}"
  "${cache}" "${HOME}/.npm" "${HOME}/.npm"
  "${cache}" "${HOME}/.cache/ms-playwright" "${HOME}/.cache/ms-playwright"
  --bind "${root}" "${root}" --ro-bind "${git_common}" "${git_common}")
# the private paths of .gitignore (tools/repo/rules.mjs): a directory becomes empty, a file /dev/null
for hidden in "${root}"/{research/raw,research/vendor-tools,ref-photo,.gstack,PLAN.md} "${root}"/.env*; do
  if [[ -d "${hidden}" ]]; then args+=(--tmpfs "${hidden}"); elif [[ -e "${hidden}" ]]; then args+=(--ro-bind /dev/null "${hidden}"); fi
done

env_args=(--clearenv --setenv HOME "${HOME}" --setenv PATH "${PATH}"
  --setenv GIT_OPTIONAL_LOCKS 0 --setenv ZIU_SANDBOX "${mode}")
for name in USER LANG LC_ALL TERM TZ CI CHECK_BASE NO_COLOR FORCE_COLOR; do
  if [[ -n "${!name:-}" ]]; then env_args+=(--setenv "${name}" "${!name}"); fi
done
if [[ "${mode}" = checks ]]; then
  args+=(--unshare-net)
  env_args+=(--setenv npm_config_offline true)
fi

exec bwrap "${args[@]}" "${env_args[@]}" --chdir "${PWD}" --unshare-pid --unshare-ipc \
  --new-session --die-with-parent -- "$@"
