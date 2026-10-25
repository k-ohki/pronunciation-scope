#!/usr/bin/env bash
# PronunciationScope.app を組み立てる (Xcode プロジェクト不要)
#   ./scripts/build-app.sh            # このMacのアーキテクチャ向け
#   UNIVERSAL=1 ./scripts/build-app.sh  # Apple Silicon + Intel
set -euo pipefail
cd "$(dirname "$0")/.."

ARCH_FLAGS=()
if [[ "${UNIVERSAL:-0}" == "1" ]]; then ARCH_FLAGS=(--arch arm64 --arch x86_64); fi

swift build -c release ${ARCH_FLAGS[@]+"${ARCH_FLAGS[@]}"}
BIN_DIR=$(swift build -c release ${ARCH_FLAGS[@]+"${ARCH_FLAGS[@]}"} --show-bin-path)

APP=build/PronunciationScope.app
rm -rf "$APP"
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources"
cp "$BIN_DIR/PronunciationScope" "$APP/Contents/MacOS/"
cp App/Info.plist "$APP/Contents/Info.plist"

# アドホック署名 (配布用の公証はしていない)
codesign --force --sign - --entitlements App/PronunciationScope.entitlements "$APP"
echo "built: $APP"
