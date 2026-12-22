#!/usr/bin/env sh
# Tải tài nguyên bên thứ ba (CC0 / Apache-2.0) vào public/ và kiểm tra SHA-256.
# Chạy một lần trên máy build:  sh scripts/fetch-assets.sh
set -eu
cd "$(dirname "$0")/.."

fetch() { # url  đích  sha256
  if [ -f "$2" ] && echo "$3  $2" | sha256sum -c - >/dev/null 2>&1; then
    echo "ok   $2"; return
  fi
  mkdir -p "$(dirname "$2")"
  curl -fsSL --proto '=https' --tlsv1.2 "$1" -o "$2.part"
  echo "$3  $2.part" | sha256sum -c - >/dev/null || { echo "SAI CHECKSUM: $2"; rm -f "$2.part"; exit 1; }
  mv "$2.part" "$2"; echo "tải $2"
}

# Poly Haven "Rogland Clear Night" - Greg Zaal - CC0
fetch https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/1k/rogland_clear_night_1k.hdr \
  public/hdri/night_1k.hdr 3cc2486bdf545b1b3358ba8f2fa1ebb13211d2c6b45a376f39b8d3217ec7c028

# MediaPipe Gesture Recognizer (float16 v1) - Google - Apache-2.0
fetch https://storage.googleapis.com/mediapipe-models/gesture_recognizer/gesture_recognizer/float16/1/gesture_recognizer.task \
  public/mediapipe/gesture_recognizer.task 97952348cf6a6a4915c2ea1496b4b37ebabc50cbbf80571435643c455f2b0482

echo "Xong. Model Kenney (tuỳ chọn): xem public/models/README.txt"
