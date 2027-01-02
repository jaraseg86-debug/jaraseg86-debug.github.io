"""Copia en el espejo (GitHub Pages) lo que está «en vivo» en Cloudflare: pizarras y registro de clase.

Lo ejecuta el workflow «Copia en vivo» del repositorio público jaraseg86-debug.github.io
(se monta desde WEB/espejo/ con .github/workflows/espejo-github.yml del repositorio privado).

  _vivo/pizarra-<g>.json     lo mismo que /pizarra/api?g=<g>
  _vivo/registro-<g>.json    lo mismo que /registro/api?g=<g> (ya sin notas del profe ni lo privado)
  _vivo/escritura-<g>.json   ✍️ lo escrito en la pizarra: la lista (/escritura/api?g=<g>), sin las «solo para mí»
  _vivo/escritura-<g>-<f>.json  y cada pizarra, solo las ÚLTIMAS (ESCRITAS) de cada grupo
  pizarra/archivo/<id>/<nombre>   los archivos pegados en las pizarras (mismas direcciones que en Cloudflare)
  _vivo/huella.txt           para no volver a publicar si nada ha cambiado

Solo lee lo que ya es público en Cloudflare. Si Cloudflare falla, no escribe nada de ese grupo.
"""
import hashlib, json, os, re, sys, time, urllib.request
from pathlib import Path
from urllib.parse import quote, unquote

ORIGEN = "https://mates-jaras.pages.dev"
ESPEJO = "https://jaraseg86-debug.github.io"
RAIZ = Path(".")
VIVO = RAIZ / "_vivo"
ESCRITAS = 15   # pizarras escritas que se copian por grupo (las más recientes)
ARCHIVO = re.compile(r"/pizarra/archivo/([a-z0-9]{6,40})/([^\s)\"'<>\]]+)")


def bajar(url, binario=False, intentos=3):
    for i in range(intentos):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "espejo-mates-jaras", "Cache-Control": "no-cache"})
            with urllib.request.urlopen(req, timeout=30) as r:
                d = r.read()
                return d if binario else d.decode("utf-8")
        except Exception as e:
            if i == intentos - 1:
                print(f"  ✗ no se ha podido leer ({re.sub(r'https?://[^ ]+', '…', str(e))})")   # sin la dirección: el registro de este workflow es público
                return None
            time.sleep(3)


def main():
    lista = VIVO / "grupos.json"
    grupos = json.loads(lista.read_text(encoding="utf-8")) if lista.exists() else ["general"]
    lista.unlink(missing_ok=True)      # la lista de grupos no se publica
    huella = hashlib.sha256()
    for g in grupos:
        for tipo in ("pizarra", "registro"):
            if tipo == "registro" and g == "general":
                continue
            txt = bajar(f"{ORIGEN}/{tipo}/api?g={quote(g)}&t={int(time.time())}")
            if txt is None:
                continue
            try:
                d = json.loads(txt)
            except ValueError:
                print(f"  ✗ {tipo}: no es JSON")
                continue
            (VIVO / f"{tipo}-{g}.json").write_text(txt, encoding="utf-8")
            huella.update(f"{tipo}-{g}:".encode() + txt.encode())
            if tipo == "pizarra":
                for fid, nombre in sorted(set(ARCHIVO.findall(d.get("md") or ""))):
                    destino = RAIZ / "pizarra" / "archivo" / fid / unquote(nombre)
                    datos = bajar(f"{ORIGEN}/pizarra/archivo/{fid}/{nombre}", binario=True)
                    if datos is None:
                        continue
                    destino.parent.mkdir(parents=True, exist_ok=True)
                    destino.write_bytes(datos)
                    huella.update(fid.encode() + hashlib.sha256(datos).digest())
        # ✍️ pizarras escritas: la lista y las más recientes
        if g == "general":
            continue
        txt = bajar(f"{ORIGEN}/escritura/api?g={quote(g)}&t={int(time.time())}")
        try:
            lista = (json.loads(txt) if txt else {}).get("pizarras") or []
        except ValueError:
            lista = []
        if txt is None:
            continue
        (VIVO / f"escritura-{g}.json").write_text(txt, encoding="utf-8")
        huella.update(f"escritura-{g}:".encode() + txt.encode())
        for e in sorted(lista, key=lambda x: x.get("f", ""), reverse=True)[:ESCRITAS]:
            f = e.get("f", "")
            if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", f):
                continue
            doc = bajar(f"{ORIGEN}/escritura/api?g={quote(g)}&f={f}")   # sin «t»: aprovecha la caché de 20 s
            if doc is None:
                continue
            (VIVO / f"escritura-{g}-{f}.json").write_text(doc, encoding="utf-8")
            huella.update(f"escritura-{g}-{f}:".encode() + hashlib.sha256(doc.encode()).digest())
    h = huella.hexdigest()
    (VIVO / "huella.txt").write_text(h, encoding="utf-8")
    anterior = (bajar(f"{ESPEJO}/_vivo/huella.txt?t={int(time.time())}", intentos=1) or "").strip()
    cambia = "si" if h != anterior else "no"
    print(f"Huella {h[:12]} · publicada {anterior[:12] or '—'} · {'hay cambios' if cambia == 'si' else 'sin cambios'}")
    if os.environ.get("GITHUB_OUTPUT"):
        with open(os.environ["GITHUB_OUTPUT"], "a") as f:
            f.write(f"cambia={cambia}\n")


if __name__ == "__main__":
    main()
