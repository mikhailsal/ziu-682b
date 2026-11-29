#!/usr/bin/env bash
# Runs a command that executes dependency code inside the checks sandbox (bubblewrap).
# Usage: tools/sandbox.sh [--net] [--required] [--] <command> [args...]
#   --net       network on (npm ci, dev server, browser install); off by default
#   --required  refuse to run without bwrap (the pre-push hook passes it)
# Inside: an empty home except Node, the npm cache and the Playwright browsers;
# .git is read-only; research/raw, ref-photo and .gstack are hidden.
set -euo pipefail

net=0
required=0
while [ $# -gt 0 ]; do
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
if [ $# -eq 0 ]; then
  echo "ENV010 tools/sandbox.sh: не задана команда." >&2
  echo "  Пример: tools/sandbox.sh --net npm ci" >&2
  exit 2
fi

root="$(cd "$(dirname "$0")/.." && pwd)"
if ! command -v bwrap > /dev/null 2>&1; then
  if [ "$required" = 1 ]; then
    echo "HOOK010 песочница проверок недоступна: bwrap не найден." >&2
    echo "  Исправление: установите bubblewrap (sudo apt install bubblewrap)." >&2
    echo "  Повтор: git push origin work:main" >&2
    exit 1
  fi
  echo "sandbox: bwrap не найден, команда идёт без песочницы" >&2
  exec "$@"
fi

node_bin="$(readlink -f "$(command -v node)")"
node_prefix="$(dirname "$(dirname "$node_bin")")"
git_common="$(git -C "$root" rev-parse --path-format=absolute --git-common-dir)"
cache_mode=--ro-bind
[ "$net" = 1 ] && cache_mode=--bind
mkdir -p "$HOME/.npm" "$HOME/.cache/ms-playwright"

args=(--ro-bind / / --dev /dev --proc /proc --tmpfs /tmp --tmpfs /dev/shm
  --tmpfs "$HOME" --ro-bind "$node_prefix" "$node_prefix"
  "$cache_mode" "$HOME/.npm" "$HOME/.npm"
  "$cache_mode" "$HOME/.cache/ms-playwright" "$HOME/.cache/ms-playwright"
  --bind "$root" "$root" --ro-bind "$git_common" "$git_common")
for hidden in research/raw ref-photo .gstack; do
  [ -e "$root/$hidden" ] && args+=(--tmpfs "$root/$hidden")
done
[ "$net" = 1 ] || args+=(--unshare-net)

env_args=(--clearenv --setenv HOME "$HOME" --setenv PATH "$PATH" --setenv GIT_OPTIONAL_LOCKS 0
  --setenv ZIU_SANDBOX "$([ "$net" = 1 ] && echo net || echo checks)")
for name in USER LANG LC_ALL TERM TZ CI CHECK_BASE NO_COLOR FORCE_COLOR; do
  [ -n "${!name:-}" ] && env_args+=(--setenv "$name" "${!name}")
done
[ "$net" = 1 ] || env_args+=(--setenv npm_config_offline true)

exec bwrap "${args[@]}" "${env_args[@]}" --chdir "$PWD" --unshare-pid --unshare-ipc \
  --new-session --die-with-parent -- "$@"
