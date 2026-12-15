#!/bin/sh
# Instalador del cliente MCP de FRIDAY (Servicios de Oca). MIT.
#   curl -fsSL https://serviciosdeoca.com/friday/install.sh | sh
# Para guardar tu API key al instalar (sin que quede en el historial):
#   curl -fsSLO https://serviciosdeoca.com/friday/install.sh
#   sh install.sh --key-stdin < mi_api_key.txt
# No usa sudo, no toca el sistema ni escribe configuraciones de otras apps.
set -eu

BASE_URL="https://serviciosdeoca.com/friday"
EXPECTED_SHA256="a1e72452c109fd4851ee2fb1b0dd160e7c4f4e1a90723e3c6807fc9ccbda9986"

main() {
  KEY_STDIN=0
  for arg in "$@"; do
    case "$arg" in
      --key-stdin) KEY_STDIN=1 ;;
      -h|--help)
        echo "uso: install.sh [--key-stdin]"
        echo "  --key-stdin  lee la API key de la entrada estándar y la guarda (modo 600)"
        return 0 ;;
      *) echo "argumento desconocido: $arg" >&2; return 2 ;;
    esac
  done

  HOME_DIR="${HOME:?HOME no está definido}"
  DEST="$HOME_DIR/.local/share/friday-mcp"
  CONF="$HOME_DIR/.config/friday"

  command -v python3 >/dev/null 2>&1 || { echo "error: falta python3 (3.9 o superior)" >&2; return 1; }
  python3 -c 'import sys; sys.exit(0 if sys.version_info >= (3, 9) else 1)' \
    || { echo "error: se necesita Python 3.9 o superior" >&2; return 1; }
  command -v curl >/dev/null 2>&1 || { echo "error: falta curl" >&2; return 1; }
  if command -v sha256sum >/dev/null 2>&1; then
    SHA="sha256sum"
  elif command -v shasum >/dev/null 2>&1; then
    SHA="shasum -a 256"
  else
    echo "error: falta sha256sum o shasum" >&2; return 1
  fi

  TMP="$(mktemp -d)"
  trap 'rm -rf "$TMP"' EXIT INT TERM

  echo "Descargando friday_mcp.py ..."
  curl -fsSL --proto '=https' --tlsv1.2 --max-filesize 1000000 \
    -o "$TMP/friday_mcp.py" "$BASE_URL/friday_mcp.py"

  GOT="$($SHA "$TMP/friday_mcp.py" | awk '{print $1}')"
  if [ "$GOT" != "$EXPECTED_SHA256" ]; then
    echo "error: el SHA256 no coincide; no se instala nada." >&2
    echo "  esperado: $EXPECTED_SHA256" >&2
    echo "  obtenido: $GOT" >&2
    return 1
  fi
  echo "SHA256 verificado."

  mkdir -p "$DEST"
  chmod 755 "$DEST"
  cp "$TMP/friday_mcp.py" "$DEST/friday_mcp.py.new"
  chmod 644 "$DEST/friday_mcp.py.new"
  mv -f "$DEST/friday_mcp.py.new" "$DEST/friday_mcp.py"

  mkdir -p "$CONF"
  chmod 700 "$CONF"

  if [ "$KEY_STDIN" = "1" ]; then
    if [ -e "$CONF/api_key" ]; then
      echo "ya existe $CONF/api_key; no se sobrescribe (bórralo si quieres cambiarlo)." >&2
      return 1
    fi
    if [ -t 0 ]; then
      printf 'API key (no se muestra): ' >&2
      stty -echo 2>/dev/null || true
      IFS= read -r KEY || KEY=""
      stty echo 2>/dev/null || true
      echo >&2
    else
      IFS= read -r KEY || KEY=""
    fi
    case "$KEY" in
      ""|*[!A-Za-z0-9._~+/=:-]*) echo "error: no se recibió una API key con formato válido." >&2; return 1 ;;
    esac
    (umask 077; printf '%s\n' "$KEY" > "$CONF/api_key")
    chmod 600 "$CONF/api_key"
    KEY=""
    echo "API key guardada en $CONF/api_key (modo 600)."
  fi

  URL="${FRIDAY_URL:-https://TU-SERVIDOR-FRIDAY}"
  echo
  echo "Instalado en: $DEST/friday_mcp.py"
  if [ ! -e "$CONF/api_key" ]; then
    echo
    echo "Falta tu API key (te la entrega Servicios de Oca). Créala así:"
    echo "  ( umask 077; printf '%s\\n' 'TU_API_KEY' > \"$CONF/api_key\" )"
    echo "  chmod 600 \"$CONF/api_key\""
  fi
  cat <<EOF

=== Claude Code ===
claude mcp add friday -e FRIDAY_URL=$URL -- python3 $DEST/friday_mcp.py

=== Claude Desktop (claude_desktop_config.json, dentro de "mcpServers") ===
"friday": {
  "command": "python3",
  "args": ["$DEST/friday_mcp.py"],
  "env": { "FRIDAY_URL": "$URL" }
}

=== opencode (opencode.json, dentro de "mcp") ===
"friday": {
  "type": "local",
  "command": ["python3", "$DEST/friday_mcp.py"],
  "enabled": true,
  "environment": { "FRIDAY_URL": "$URL" }
}

Cambia $URL por la URL https de tu servidor FRIDAY si aún no lo has hecho.
Por defecto el cliente solo puede enviar archivos del directorio desde el que
se lanza; amplíalo con FRIDAY_ALLOWED_DIRS (ver README).
EOF
}

main "$@"
