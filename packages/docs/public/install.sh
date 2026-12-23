#!/usr/bin/env bash
# User-only bootstrap. Keep the Node runtime and npm dependency tree out of projects.
set -euo pipefail
umask 077
agent= lang=en
for arg in "$@"; do
  case "$arg" in
    codex|claude|grok) agent=$arg ;;
    zh|en) lang=$arg ;;
    *) echo "Usage: bash install.sh [codex|claude|grok] [zh|en]" >&2; exit 2 ;;
  esac
done
if [[ -z $agent ]]; then
  if [[ -n ${CODEX_THREAD_ID:-} && -z ${CLAUDECODE:-} ]]; then agent=codex
  elif [[ -n ${CLAUDECODE:-} && -z ${CODEX_THREAD_ID:-} ]]; then agent=claude
  elif [[ -d "$HOME/.codex" && ! -d "$HOME/.claude" ]]; then agent=codex
  elif [[ -d "$HOME/.claude" && ! -d "$HOME/.codex" ]]; then agent=claude
  elif [[ -d "$HOME/.grok" && ! -d "$HOME/.codex" && ! -d "$HOME/.claude" ]]; then agent=grok
  else echo "Choose the Agent you use: bash install.sh codex  or  bash install.sh claude  or  bash install.sh grok" >&2; exit 2
  fi
fi
root="${JUE_HOME-$HOME/.ai-jue}"
[[ "$root" = /* && "$root" != / && "$root" != "$HOME" && "$root" != *$'\n'* && "$root" != *:* ]] || exit 1
case "$root/" in
  *'/../'*|*'/./'*|*'//'*|*'/.git/'*|*'/.agents/'*|*'/.claude/'*|*'/.codex/'*|*'/.grok/'*|*'/node_modules/'*) exit 1 ;;
esac
parent="$root"
while [[ $parent != / ]]; do
  [[ ! -L "$parent" ]] || { echo "Choose a runtime without symlinks." >&2; exit 1; }
  parent=$(dirname "$parent")
done
export JUE_HOME="$root"
if [[ -e "$root/device.key" ]]; then
  [[ ! -L "$root/device.key" && -f "$root/device.key" ]] && grep -Eq '^[0-9a-f]{64}$' "$root/device.key" || exit 1
else
  if [[ -d "$root" && -n "$(ls -A "$root")" ]]; then
    echo "Choose an empty directory with JUE_HOME. Existing files were preserved." >&2
    exit 1
  fi
  mkdir -p "$root"
  ( set -C; od -An -N32 -tx1 /dev/urandom | tr -d ' \n' > "$root/device.key" )
fi
bin="$root/bin"
app="$root/runtime/3.1.26"
[[ "$HOME" == /* && "$HOME" != / && ! -L $root && ! -L $bin && ! -L "$root/runtime" && ! -L $app ]] || exit 1
mkdir -p "$bin" "$app"
cd "$app"
if [[ -e "$bin/jue" ]] && ! grep -qx '# Managed by ai-jue' "$bin/jue"; then
  echo "Existing $bin/jue is unmanaged. Move it before installing." >&2; exit 1
fi
tmp=$(mktemp -d "$app/.setup.XXXXXXXX")
trap 'rm -rf -- "$tmp"' EXIT
runtime="$root/runtime/node-v22.24.0"
node=
for candidate in "$(command -v node || true)" "$runtime/bin/node" /opt/homebrew/bin/node /usr/local/bin/node "$HOME"/.nvm/versions/node/*/bin/node; do
  if [[ "$candidate" = /* && -x "$candidate" && -x "$(dirname "$candidate")/npm" ]] &&
    "$candidate" -e 'const [major,minor]=process.versions.node.split(".").map(Number);process.exit(major>22||major===22&&minor>=12?0:1)' 2>/dev/null; then
    node=$candidate; break
  fi
done
if [[ -z $node ]]; then
  case "$(uname -s)-$(uname -m)" in
    Darwin-arm64) platform=darwin-arm64; sha=3c50870c74752340f1413be9b5005f1b1d71dbbe8e1a890a9425568614a75b5b ;;
    Darwin-x86_64) platform=darwin-x64; sha=c31d8e8e0312aa534472f9bbc08745cc00df11ec32038a29a52c34a486478741 ;;
    Linux-aarch64|Linux-arm64) platform=linux-arm64; sha=c43161714546e5d65752727747aa2cec49248b03429bc26d406a8c1b097cee85 ;;
    Linux-x86_64) platform=linux-x64; sha=041b90ba23e6cdf953295aa9eb437e4eba1e161eb492d52b63c1860ae428a463 ;;
    *) echo "Install Node.js 22.12+ with npm and retry." >&2; exit 1 ;;
  esac
  echo "Installing Node.js for Jue only ($platform)..."
  curl --proto '=https' --proto-redir '=https' -fsSL --retry 2 --max-time 180 "https://nodejs.org/dist/v22.24.0/node-v22.24.0-$platform.tar.gz" -o "$tmp/node.tgz"
  if command -v sha256sum >/dev/null; then actual=$(sha256sum "$tmp/node.tgz")
  else actual=$(shasum -a 256 "$tmp/node.tgz"); fi
  [[ "$actual" == "$sha "* ]] || { echo "Node.js checksum mismatch" >&2; exit 1; }
  mkdir "$tmp/node"
  tar -xzf "$tmp/node.tgz" -C "$tmp/node" --strip-components=1
  [[ ! -e "$runtime" ]] || { echo "Check the existing runtime at $runtime" >&2; exit 1; }
  mv "$tmp/node" "$runtime"
  node="$runtime/bin/node"
fi
export PATH="$(dirname "$node"):$PATH"
if [[ ! -x "$app/node_modules/.bin/jue" ]] || ! "$node" -e 'process.exit(require("./node_modules/jue-preset-base/package.json").version==="3.1.26"?0:1)' 2>/dev/null; then
  npm install --prefix "$app" --ignore-scripts --no-fund --no-audit --loglevel=error jue-preset-base@3.1.26
fi
test -x "$app/node_modules/.bin/jue"
{
  printf '%s\n' '#!/usr/bin/env bash' '# Managed by ai-jue'
  printf 'export JUE_HOME=%q\n' "$root"
  printf 'export PATH=%q:"$PATH"\n' "$(dirname "$node")"
  printf 'exec %q %q "$@"\n' "$node" "$app/node_modules/.bin/jue"
} >"$tmp/jue"
chmod 700 "$tmp/jue"
flags=(apply --base-skills --scope user --adapter "$agent" --lang "$lang")
"$tmp/jue" "${flags[@]}"
"$tmp/jue" "${flags[@]}" --check
mv -f "$tmp/jue" "$bin/jue"
case "${SHELL:-}" in
  */zsh) profiles=("$HOME/.zshrc") ;;
  */bash) profiles=("$HOME/.bashrc")
    if [[ -f "$HOME/.bash_profile" ]]; then profiles+=("$HOME/.bash_profile")
    elif [[ -f "$HOME/.bash_login" ]]; then profiles+=("$HOME/.bash_login")
    else profiles+=("$HOME/.profile"); fi ;;
  *) profiles=("$HOME/.profile") ;;
esac
printf -v line 'case ":$PATH:" in *:%q:*) ;; *) export PATH=%q:"$PATH" ;; esac' "$bin" "$bin"
for profile in "${profiles[@]}"; do
  if [[ -L $profile || -e $profile && ! -w $profile ]]; then
    echo "Profile unchanged. Add this to your shell: $line"
  elif ! grep -Fqx "$line" "$profile" 2>/dev/null; then
    printf '\n%s\n' "$line" >> "$profile"
  fi
done
echo "Jue $("$bin/jue" --version) verified for $agent. Open a fresh terminal and Agent session."
echo "Open a fresh Agent session and select jue."
