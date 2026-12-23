#!/usr/bin/env bash
# Instala age en GitHub Actions, con versión fija y verificada. La de Ubuntu (1.1) no lee las claves actuales (age1pq...).
set -euo pipefail
VERSION=v1.4.0
SHA256=63d2f666efd5456eff86c956449ecb322f2b6eb6c5a5af4714ebb318650867cd
archivo="$(mktemp)"
curl -sSfL --retry 3 -o "$archivo" "https://github.com/FiloSottile/age/releases/download/$VERSION/age-$VERSION-linux-amd64.tar.gz"
echo "$SHA256  $archivo" | sha256sum --check --quiet
sudo tar -xzf "$archivo" -C /usr/local/bin --strip-components=1 age/age age/age-keygen
rm "$archivo"
age --version
