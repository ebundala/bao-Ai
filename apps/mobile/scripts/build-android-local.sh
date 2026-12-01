#!/usr/bin/env bash
# Local Android build with EAS (`eas build --local`), kept within this machine's memory.
#   scripts/build-android-local.sh            preview APK, arm64 only (real phones)
#   scripts/build-android-local.sh production  store AAB, all architectures
#
# Limits (override with env vars):
#   BUILD_MEM=6G    hard memory cap (plus up to BUILD_SWAP of swap): if exceeded only the build is killed
#   BUILD_CPUS=0-2  cores the build may use; ninja starts cores+2 C++ compiles, each ~300 MB+
# Gradle/Kotlin heap limits live in ~/.gradle/gradle.properties.
set -euo pipefail
cd "$(dirname "$0")/.."

profile="${1:-preview}"
mem="${BUILD_MEM:-6G}"
swap="${BUILD_SWAP:-3G}"
cpus="${BUILD_CPUS:-0-2}"

if [[ "$profile" == "production" ]]; then
  out="builds/bao-production.aab"
else
  out="builds/bao-$profile.apk"
  # Phones are arm64; skipping the other 3 ABIs cuts native compile time and memory ~4x.
  export ORG_GRADLE_PROJECT_reactNativeArchitectures="${ARCHS:-arm64-v8a}"
fi

# EAS copies the project into a working dir and builds there. Its default is under /tmp, which
# here is a tmpfs (RAM): the whole build tree would sit in memory. Build on disk instead, and
# clear what earlier (crashed) builds left behind.
work="${EAS_LOCAL_BUILD_WORKINGDIR:-$HOME/.cache/eas-build-local}"
tmp="$work-tmp" # EAS needs the working dir itself to start empty
rm -rf "$work" "$tmp"
mkdir -p "$tmp"
export EAS_LOCAL_BUILD_WORKINGDIR="$work"
export TMPDIR="$tmp"
export JAVA_TOOL_OPTIONS="${JAVA_TOOL_OPTIONS:-} -Djava.io.tmpdir=$tmp"

exec systemd-run --user --scope --quiet -p MemoryMax="$mem" -p MemorySwapMax="$swap" \
  taskset -c "$cpus" \
  npx eas-cli@latest build --platform android --profile "$profile" --local --non-interactive --output "$out"
