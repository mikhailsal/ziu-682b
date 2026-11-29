#!/usr/bin/env bash
# Dependency code in the checks sandbox (bubblewrap): tools/sandbox.sh [--net] [--required] [--] <cmd>.
# --net: network (npm ci, dev server, browsers); --required: no run without bwrap (the hook). Inside:
# empty homes (HOME and the account's) but Node, npm cache, browsers; .git read-only (empty with --net).
set -euo pipefail
: "${HOME:?ENV011 tools/sandbox.sh: HOME не задан}"

net=0 required=0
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
  echo "ENV010 tools/sandbox.sh: не задана команда. Пример: tools/sandbox.sh --net npm ci" >&2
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

node_bin="$(readlink -f "$(command -v node || true)")"
node_prefix="$(dirname "$(dirname "${node_bin}")")"
# a HOME set for the run leaves the account's own home open through / : both are hidden
account="$(getent passwd "${UID}" | cut -d: -f6)"
: "${account:?ENV013 tools/sandbox.sh: домашний каталог учётной записи не найден (getent passwd)}"
if [[ "${HOME}/" == "${node_prefix%/}/"* || "${account}/" == "${node_prefix%/}/"* ]]; then
  echo "ENV012 tools/sandbox.sh: каталог Node ${node_prefix} содержит домашний; поставьте Node отдельно (nvm)." >&2
  exit 1
fi
git_common="$(git -C "${root}" rev-parse --path-format=absolute --git-common-dir)"
mode=checks cache=--ro-bind git_mount=(--ro-bind "${git_common}" "${git_common}")
if [[ "${net}" = 1 ]]; then mode=net cache=--bind git_mount=(--tmpfs "${git_common}"); fi
mkdir -p "${HOME}/.npm" "${HOME}/.cache/ms-playwright"

args=(--ro-bind / / --dev /dev --proc /proc --tmpfs /tmp --tmpfs /dev/shm --tmpfs /run
  --tmpfs "${account}" --tmpfs "${HOME}" --ro-bind "${node_prefix}" "${node_prefix}"
  "${cache}" "${HOME}/.npm" "${HOME}/.npm"
  "${cache}" "${HOME}/.cache/ms-playwright" "${HOME}/.cache/ms-playwright"
  --bind "${root}" "${root}" "${git_mount[@]}"
  --ro-bind-try "${root}/.githooks" "${root}/.githooks" --ro-bind "${root}/tools/sandbox.sh" "${root}/tools/sandbox.sh")
found="$(mktemp)"
find "${root}" \( -name .git -o -name node_modules \) -prune -o \( -name '.env*' -o -name PLAN.md \
  -o -path '*/research/raw' -o -path '*/research/vendor-tools' -o -name ref-photo \
  -o -name .gstack \) -prune -print0 > "${found}"
while IFS= read -r -d '' hidden; do
  if [[ -d "${hidden}" ]]; then args+=(--tmpfs "${hidden}"); else args+=(--ro-bind /dev/null "${hidden}"); fi
done < "${found}" # private paths (tools/repo/rules.mjs): a directory empty, a file /dev/null
rm -f "${found}"

env_args=(--clearenv --setenv HOME "${HOME}" --setenv PATH "${PATH}"
  --setenv GIT_OPTIONAL_LOCKS 0 --setenv ZIU_SANDBOX "${mode}")
for name in USER LANG LC_ALL TERM TZ CI CHECK_BASE NO_COLOR FORCE_COLOR; do
  if [[ -n "${!name:-}" ]]; then env_args+=(--setenv "${name}" "${!name}"); fi
done
if [[ "${mode}" = checks ]]; then
  args+=(--unshare-net)
  env_args+=(--setenv npm_config_offline true)
else
  args+=(--ro-bind-try /run/systemd/resolve /run/systemd/resolve)
fi

exec bwrap "${args[@]}" "${env_args[@]}" --chdir "${PWD}" --unshare-pid --unshare-ipc \
  --new-session --die-with-parent -- "$@"
