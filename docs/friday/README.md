# FRIDAY MCP — cliente público

Cliente MCP (stdio) que conecta a tu asistente de IA (Claude Code, Claude Desktop, opencode…) con **tu servidor FRIDAY** usando tu propia API key. Un solo archivo, solo biblioteca estándar de Python 3.9+. Pillow es opcional: si está instalado, reduce las imágenes grandes antes de subirlas.

Versión 1.0.0 · Licencia MIT · © Servicios de Oca

## Instalación en una línea

```sh
curl -fsSL https://serviciosdeoca.com/friday/install.sh | sh
```

El instalador descarga `friday_mcp.py`, comprueba su SHA256 contra el valor embebido en el propio script, lo copia a `~/.local/share/friday-mcp/` y crea `~/.config/friday/` (700). No usa `sudo`, no modifica el sistema y no escribe la configuración de tus otras aplicaciones: al final te imprime los bloques para Claude Code, Claude Desktop y opencode.

Si quieres que guarde tu API key al instalar (sin dejarla en el historial del shell):

```sh
curl -fsSLO https://serviciosdeoca.com/friday/install.sh
sh install.sh --key-stdin < mi_api_key.txt
```

## La API key

Servicios de Oca entrega una API key por cliente, junto con la URL de tu servidor FRIDAY. Guárdala en un archivo solo legible por ti:

```sh
mkdir -p ~/.config/friday && chmod 700 ~/.config/friday
( umask 077; printf '%s\n' 'TU_API_KEY' > ~/.config/friday/api_key )
chmod 600 ~/.config/friday/api_key
```

El cliente se niega a usar la key si el archivo es legible por grupo u otros, o si no es tuyo.

## Configurar tu cliente

Claude Code:

```sh
claude mcp add friday -e FRIDAY_URL=https://tu-servidor-friday -- python3 ~/.local/share/friday-mcp/friday_mcp.py
```

Claude Desktop (`mcpServers`) y opencode (`mcp`): usa los bloques que imprime el instalador (con la ruta absoluta de tu usuario).

## Variables de entorno

| variable | defecto | para qué |
|---|---|---|
| `FRIDAY_URL` | (obligatoria) | URL de tu servidor. Solo `https://`; `http://` únicamente para `localhost`, `127.0.0.1` o `::1`. Sin usuario:contraseña. |
| `FRIDAY_API_KEY_FILE` | `~/.config/friday/api_key` | Archivo con la key (modo 600). |
| `FRIDAY_API_KEY` | — | Alternativa: la key por entorno (si no existe el archivo). |
| `FRIDAY_ALLOWED_DIRS` | directorio de trabajo actual | Directorios desde los que se pueden enviar archivos e imágenes locales, separados por `:`. |
| `FRIDAY_CONFIG_FILE` | `~/.config/friday/config` | Archivo con líneas `CLAVE=valor` (solo `FRIDAY_URL` y `FRIDAY_ALLOWED_DIRS`). |

## Herramientas

`modelos`, `see` (mirar una imagen), `opinion`, `preguntar`, `encargar` (devuelve un id), `estado` y `resultado`. Los timeouts van de 1 a 900 s (por defecto 120).

## Modelo de seguridad

Se asume que el modelo que usa las herramientas, o el texto que lee, puede ser hostil (inyección de instrucciones).

- **La key nunca viaja por herramientas**: solo se lee del archivo o del entorno, y no aparece en logs, errores ni respuestas. Los errores HTTP se resumen sin reflejar cabeceras.
- **Endpoint**: solo HTTPS (HTTP únicamente a localhost). No se siguen redirecciones a otro host, así que el Bearer no puede filtrarse.
- **Archivos locales**: solo dentro de `FRIDAY_ALLOWED_DIRS`, resueltos con `realpath` (sin escapes por `..` ni enlaces simbólicos). Se rechazan archivos ocultos y sensibles (`.ssh`, `.gnupg`, `.aws`, `.config`, `.env*`, `*.pem`, `*key*`, `id_*`, llaveros, tokens, contraseñas…), todo lo que no sea un archivo regular, y los binarios. Topes: 200 KB por archivo de texto, 400 KB de texto por llamada, 10 MB por imagen. Las imágenes se validan por extensión y por bytes iniciales (png, jpeg, webp, gif). Al servidor se envía solo la ruta relativa al directorio permitido, nunca la ruta absoluta.
- **Imágenes por URL**: solo `https://` en el puerto 443, sin redirecciones, máximo 10 MB leídos en streaming con timeout, y se rechazan hosts que resuelvan a direcciones privadas, loopback o link-local (la conexión se fija a la IP ya validada).
- **Protocolo**: toda petición con id recibe respuesta; los argumentos se validan contra el esquema; los ids de encargo deben cumplir `[A-Za-z0-9_-]{1,64}`. No hay `eval`, `exec`, subprocesos ni shell. La salida estándar solo lleva JSON-RPC; los diagnósticos van a stderr.

Lo que el cliente **nunca** envía: tu API key en el cuerpo de una petición, archivos fuera de los directorios permitidos, rutas absolutas de tu disco, variables de entorno ni el contenido de ningún directorio.

Aviso: el patrón `*key*` también descarta nombres inocentes como `keyboard.py`; renómbralos o cópialos a otro nombre si necesitas enviarlos.

## Verificar el hash

```sh
curl -fsSL https://serviciosdeoca.com/friday/SHA256SUMS
sha256sum ~/.local/share/friday-mcp/friday_mcp.py     # macOS: shasum -a 256 ...
```

El resultado debe coincidir con la línea de `friday_mcp.py`. El mismo valor está embebido en `install.sh`.

## Desinstalar

```sh
rm -rf ~/.local/share/friday-mcp
rm -rf ~/.config/friday          # borra también tu API key
claude mcp remove friday         # y quita el bloque «friday» de otros clientes
```
