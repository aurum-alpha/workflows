#!/bin/sh
# Shared by the catalog scripts. ./dx sources it. Running it does nothing.
if [ "${DX_LIB_SOURCE:-}" != 1 ]; then
  echo "run ./dx <command>" >&2
  exit 1
fi

dx_need_docker() {
  if ! docker compose version >/dev/null 2>&1; then
    echo "docker compose is not available. Install Docker Desktop or the compose plugin." >&2
    exit 1
  fi
}

# The toggles ./dx debug and ./dx profile record, read by every compose call
# so the product's compose file can interpolate them. Only the two names are
# read, each as 0 or 1: the file is parsed, never sourced. 016 LD10.
dx_toggle_env() {
  DX_DEBUG=0
  DX_PROFILE=0
  if [ -f "$DX_ROOT/.dx.env" ]; then
    while IFS='=' read -r key value; do
      case "$key=$value" in
        DX_DEBUG=0 | DX_DEBUG=1) DX_DEBUG=$value ;;
        DX_PROFILE=0 | DX_PROFILE=1) DX_PROFILE=$value ;;
      esac
    done <"$DX_ROOT/.dx.env"
  fi
  export DX_DEBUG DX_PROFILE
}

dx_compose() {
  dx_toggle_env
  profiles=
  if [ -n "${DX_COMPOSE_PROFILES:-}" ]; then
    for profile in $DX_COMPOSE_PROFILES; do
      profiles="$profiles --profile $profile"
    done
  fi
  # shellcheck disable=SC2086
  docker compose $profiles "$@"
}

# The devkit renders dev/ when this product declares it as a package (#819):
# @aurum-alpha/devkit, a devDependency in the package.json at the root or in
# one directory below it. The installed binary renders when it is there.
# Without an install, npx fetches the version the package.json pins, so a
# fresh clone comes up without one. A product that still commits dev/
# declares none, and nothing here touches its tree.
dx_render_devkit() {
  for bin in "$DX_ROOT/node_modules/.bin/aurum-devkit" "$DX_ROOT"/*/node_modules/.bin/aurum-devkit; do
    [ -x "$bin" ] || continue
    "$bin" render --target "$DX_ROOT"
    return
  done
  for manifest in "$DX_ROOT/package.json" "$DX_ROOT"/*/package.json; do
    [ -f "$manifest" ] || continue
    grep -q '"@aurum-alpha/devkit"' "$manifest" || continue
    if ! command -v npx >/dev/null 2>&1; then
      echo "rendering dev/ needs Node: install it, or pnpm install beside $manifest" >&2
      exit 1
    fi
    version="$(node -p "require(process.argv[1]).devDependencies['@aurum-alpha/devkit']" "$manifest")"
    npx --yes --package="@aurum-alpha/devkit@$version" aurum-devkit render --target "$DX_ROOT"
    return
  done
}

# Everything the stack needs before compose starts it. ./dx up and ./dx reset
# both run this first. For reset that order protects data: a prerequisite that
# is missing after the volumes are gone leaves neither the data nor a stack.
dx_prepare() {
  "$DX_ROOT/tools/.dx/host"
  dx_need_docker
  dx_render_devkit
}

# Start the stack and print the banner. Run dx_prepare first.
dx_start() {
  if [ "${DX_COMPOSE_BAKE:-}" = 0 ]; then
    export COMPOSE_BAKE=false
  fi
  build=
  if [ "${DX_COMPOSE_BUILD:-}" = 1 ]; then
    build=--build
  fi
  # shellcheck disable=SC2086
  dx_compose up $build --wait -d "$@"
  printf '\n%s\n' "$DX_BANNER"
}

# ./dx debug and ./dx profile. A product offers one by naming it under
# "toggles" in devtools.json, with the line a developer sees when it is on.
# The choice goes to .dx.env, and the stack is rebuilt so the image matches
# it. A build that fails puts the previous choice back, so the file never
# claims what the image is not. 016 LD10.
dx_toggle() {
  name=$1
  var=$2
  shift 2
  if [ $# -gt 1 ]; then
    echo "usage: ./dx $name [on|off]" >&2
    exit 2
  fi
  said=$(python3 - "$DX_ROOT/devtools.json" "$name" <<'PY'
import json, sys
with open(sys.argv[1], encoding="utf-8") as fh:
    cfg = json.load(fh)
toggles = cfg.get("toggles", {})
if not isinstance(toggles, dict):
    sys.stderr.write("devtools.json: toggles must be an object\n")
    sys.exit(1)
value = toggles.get(sys.argv[2])
if value is None:
    sys.exit(3)
if not isinstance(value, str) or value == "":
    sys.stderr.write("devtools.json: toggles.%s must be a string\n" % sys.argv[2])
    sys.exit(1)
sys.stdout.write(value)
PY
  ) || {
    rc=$?
    if [ "$rc" = 3 ]; then
      echo "this repository offers no ./dx $name: devtools.json names no toggles.$name" >&2
    fi
    exit 1
  }
  dx_toggle_env
  eval "was=\$$var"
  case "${1:-}" in
    "")
      if [ "$was" = 1 ]; then echo "$name is on"; else echo "$name is off"; fi
      return 0
      ;;
    on) want=1 ;;
    off) want=0 ;;
    *)
      echo "usage: ./dx $name [on|off]" >&2
      exit 2
      ;;
  esac
  dx_toggle_write "$var" "$want"
  if ! git -C "$DX_ROOT" check-ignore -q .dx.env 2>/dev/null; then
    echo "warning: .dx.env is not gitignored here; add it to .gitignore" >&2
  fi
  dx_need_docker
  if [ "${DX_COMPOSE_BAKE:-}" = 0 ]; then
    export COMPOSE_BAKE=false
  fi
  if ! dx_compose up --build --wait -d; then
    dx_toggle_write "$var" "$was"
    echo "$name was not changed: the stack did not build. .dx.env is as it was." >&2
    exit 1
  fi
  if [ "$want" = 1 ]; then
    echo "$name is on"
    printf '%s\n' "$said"
  else
    echo "$name is off"
  fi
}

# Set one variable in .dx.env, keeping the other.
dx_toggle_write() {
  dx_toggle_env
  case "$1" in
    DX_DEBUG) DX_DEBUG=$2 ;;
    DX_PROFILE) DX_PROFILE=$2 ;;
  esac
  printf '# ./dx debug and ./dx profile write this file. Do not commit it.\nDX_DEBUG=%s\nDX_PROFILE=%s\n' \
    "$DX_DEBUG" "$DX_PROFILE" >"$DX_ROOT/.dx.env.tmp"
  mv "$DX_ROOT/.dx.env.tmp" "$DX_ROOT/.dx.env"
}
