#!/usr/bin/env sh
# Tải tài nguyên bên thứ ba (Apache-2.0 / CC0) vào public/ và kiểm tra SHA-256.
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

# MediaPipe Gesture Recognizer (float16 v1) - Google - Apache-2.0
fetch https://storage.googleapis.com/mediapipe-models/gesture_recognizer/gesture_recognizer/float16/1/gesture_recognizer.task \
  public/mediapipe/gesture_recognizer.task 97952348cf6a6a4915c2ea1496b4b37ebabc50cbbf80571435643c455f2b0482

# Nhà 3D low-poly (Public Domain CC0, không nén Draco)
# fantasy-house: poly.pizza/m/BH2XHWUNmF - Quaternius - CC0
fetch https://static.poly.pizza/341c9305-c6dd-4427-ad00-620ad57eb14e.glb \
  public/models/houses/fantasy-house.glb 74d4c91022414875ec61ab80835705a9c0e9415aa0dd413fc8e83cbfd861a5c9

# cottage: poly.pizza/m/YDGLLT0emC - CreativeTrio - CC0
fetch https://static.poly.pizza/8ab3d7cd-dcce-4535-8c64-a22aa0487050.glb \
  public/models/houses/cottage.glb d7f893526ede117c52cbc9651142ca9d40a46f9eb06aa367165263fa548e71a6

# town-house: poly.pizza/m/sDQJBImZuw - Quaternius - CC0
fetch https://static.poly.pizza/58662a37-93d7-47c0-8c68-490bb7100a1a.glb \
  public/models/houses/town-house.glb f2f463c5d09aa7a851e8094064df80fbd3a80211aa6d336535cc0ee982fac740

# house-red: poly.pizza/m/RSwoYSLblu - Quaternius - CC0
fetch https://static.poly.pizza/d1ec68ce-6b50-45b8-9806-47dc8bfddd84.glb \
  public/models/houses/house-red.glb 2fa386ba7809ff1a40d9a66aebce9bb4902382726e630d76128d107b92773c60

# cabin: poly.pizza/m/HTx7PZt6Zm - CreativeTrio - CC0
fetch https://static.poly.pizza/9f69cf1b-e9f0-495a-9f68-0dab4bffd6d2.glb \
  public/models/houses/cabin.glb c1ff1683101d3b532fa031b239e02d03d3fb24916e9a4515b7ebe2d9137ba280

# houses-stack: poly.pizza/m/vCoDG5hFyI - Quaternius - CC0
fetch https://static.poly.pizza/d150762b-2366-4acb-a841-5572a300648e.glb \
  public/models/houses/houses-stack.glb c848a095e1d1e65d8d3ae45cdad653fc37f22e91f9143efb11c47c964115aa30

echo "Xong."
