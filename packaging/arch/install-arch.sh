#!/usr/bin/env bash
set -euo pipefail

# Builds an Arch Linux (.pkg.tar.zst) package from the current repository checkout
# and optionally installs it via pacman -U.
#
# Usage:
#   bash packaging/arch/install-arch.sh
#   bash packaging/arch/install-arch.sh --build-only --no-deps --out ./arch-dist

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"

BUILD_ONLY=false
INSTALL_DEPS=true
OUT_DIR=""

while [[ $# -gt 0 ]]; do
  case "$1" in
    --build-only)
      BUILD_ONLY=true
      shift
      ;;
    --no-deps)
      INSTALL_DEPS=false
      shift
      ;;
    --out)
      OUT_DIR="${2:-}"
      shift 2
      ;;
    -h|--help)
      cat <<'EOF'
Usage: bash packaging/arch/install-arch.sh [options]

Options:
  --build-only   Build the .pkg.tar.zst archive without running pacman -U
  --no-deps      Skip installing build/runtime dependencies via pacman
  --out <dir>    Copy built .pkg.tar.zst package(s) into <dir>
  -h, --help     Show this help message
EOF
      exit 0
      ;;
    *)
      echo "Unknown argument: $1" >&2
      exit 1
      ;;
  esac
done

if [[ "$INSTALL_DEPS" == true ]]; then
  sudo pacman -S --needed --noconfirm \
    base-devel \
    rust \
    cargo \
    nodejs \
    pnpm \
    pkgconf \
    patchelf \
    webkit2gtk-4.1 \
    gtk3 \
    libappindicator-gtk3 \
    librsvg \
    openssl \
    hicolor-icon-theme
fi

PKGVER="$(node -e "console.log(JSON.parse(require('fs').readFileSync('$REPO_ROOT/package.json', 'utf8')).version)")"
WORKDIR="$(mktemp -d)"
trap 'rm -rf "$WORKDIR"' EXIT

# PKGBUILD cd's into "Audiogram-$pkgver", the directory GitHub's tag tarball
# unpacks to (the repository name keeps its capital A). Stage the same name.
SRC_STAGE="$WORKDIR/Audiogram-$PKGVER"
mkdir -p "$SRC_STAGE"

tar \
  --exclude='.git' \
  --exclude='node_modules' \
  --exclude='dist' \
  --exclude='src-tauri/target' \
  --exclude='src-tauri/gen/android/app/build' \
  -C "$REPO_ROOT" -cf - . | tar -C "$SRC_STAGE" -xf -

tar -C "$WORKDIR" -czf "$WORKDIR/audiogram-$PKGVER.tar.gz" "Audiogram-$PKGVER"

cp "$SCRIPT_DIR/PKGBUILD" "$WORKDIR/PKGBUILD"
sed -i "s/^pkgver=.*/pkgver=$PKGVER/" "$WORKDIR/PKGBUILD"
sed -i "s|^source=.*|source=(\"audiogram-\$pkgver.tar.gz\")|" "$WORKDIR/PKGBUILD"

(
  cd "$WORKDIR"
  makepkg -sf --noconfirm
)

if [[ -n "$OUT_DIR" ]]; then
  mkdir -p "$OUT_DIR"
  cp -v "$WORKDIR"/*.pkg.tar.zst "$OUT_DIR/"
fi

if [[ "$BUILD_ONLY" == false ]]; then
  sudo pacman -U --noconfirm "$WORKDIR"/*.pkg.tar.zst
  echo "Audiogram $PKGVER installed cleanly via pacman."
else
  echo "Built Arch package(s) successfully."
fi
