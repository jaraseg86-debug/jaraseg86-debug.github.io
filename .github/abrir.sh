#!/usr/bin/env bash
# Descifra la web (web.enc → web/). Lo ejecuta el workflow del repositorio público; la clave se la da Cloudflare
# (functions/api/espejo.js) después de comprobar que quien la pide es este repositorio.
set -euo pipefail
ORIGEN=https://mates-jaras.pages.dev
CLAVE=""
for i in $(seq 1 20); do      # recién publicado, Cloudflare puede tardar un par de minutos
  T=$(curl -fsS -H "Authorization: bearer $ACTIONS_ID_TOKEN_REQUEST_TOKEN" "$ACTIONS_ID_TOKEN_REQUEST_URL&audience=$ORIGEN" | python3 -c 'import sys,json; print(json.load(sys.stdin)["value"])') || T=""
  [ -n "$T" ] && echo "::add-mask::$T"
  CLAVE=$(curl -fsS -X POST -A espejo-mates-jaras -H "Authorization: Bearer $T" "$ORIGEN/api/espejo" 2>/dev/null | python3 -c 'import sys,json; print(json.load(sys.stdin)["clave"])' 2>/dev/null) || CLAVE=""
  [ -n "$CLAVE" ] && break
  echo "Cloudflare aún no da la clave (intento $i)"; sleep 15
done
[ -n "$CLAVE" ] || { echo "::error::No se ha podido abrir la web. ¿Está ARCHIVO_CLAVE en Cloudflare?"; exit 1; }
echo "::add-mask::$CLAVE"
export CLAVE
rm -rf web && mkdir web
openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -pass env:CLAVE -in web.enc | tar -xzf - -C web
echo "✔ Web abierta"
