#!/usr/bin/env python3
"""
FRIDAY MCP (cliente público) — versión 1.0.0, Servicios de Oca. Licencia MIT.

Servidor MCP por stdio (JSON-RPC escrito a mano, solo biblioteca estándar de
Python 3.9+) que conecta a tu cliente de IA con TU servidor FRIDAY por HTTPS,
usando tu propia API key. Pillow es opcional: si está instalado, reduce las
imágenes grandes antes de subirlas.

Variables de entorno (o líneas CLAVE=valor en ~/.config/friday/config):
  FRIDAY_URL            obligatoria. https://... (http solo para localhost)
  FRIDAY_API_KEY_FILE   archivo con la API key (defecto ~/.config/friday/api_key, modo 600)
  FRIDAY_API_KEY        alternativa: la key por entorno
  FRIDAY_ALLOWED_DIRS   directorios desde los que se pueden enviar archivos e
                        imágenes locales, separados por «:» (defecto: el
                        directorio de trabajo actual)
  FRIDAY_CONFIG_FILE    archivo de configuración (defecto ~/.config/friday/config)

La API key nunca se acepta como argumento de una herramienta ni se escribe en
logs, errores o respuestas.
"""
from __future__ import annotations

import base64
import fnmatch
import http.client
import io
import ipaddress
import json
import math
import os
import re
import socket
import ssl
import stat
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

VERSION = "1.0.0"
SUPPORTED_PROTOCOLS = ("2025-06-18", "2025-03-26", "2024-11-05")

DEFAULT_KEY_FILE = "~/.config/friday/api_key"
DEFAULT_CONFIG_FILE = "~/.config/friday/config"

TIMEOUT_DEFAULT = 120
TIMEOUT_MAX = 900
MAX_RESPONSE_BYTES = 8 * 1024 * 1024
MAX_OUTPUT_CHARS = 200_000
MAX_LINE_BYTES = 2 * 1024 * 1024

MAX_ARCHIVO_BYTES = 200_000       # por archivo de texto
MAX_ARCHIVOS_BYTES = 400_000      # total de texto por llamada
MAX_ARCHIVOS_N = 10
MAX_IMAGEN_BYTES = 10 * 1024 * 1024
MAX_PIXELS = 2_000_000            # arriba de ~2 MP se reduce (si hay Pillow)

LOCAL_HOSTS = ("localhost", "127.0.0.1", "::1")
ID_RE = re.compile(r"[A-Za-z0-9_-]{1,64}")


class ToolError(Exception):
    """Error con mensaje seguro de mostrar al modelo y al usuario."""


_key_cache = None  # type: str | None


def _log(msg: str) -> None:
    """Diagnóstico a stderr; nunca debe llevar secretos."""
    try:
        sys.stderr.write("friday-mcp: " + _redact(str(msg))[:500] + "\n")
        sys.stderr.flush()
    except Exception:  # noqa: BLE001
        pass


def _redact(text: str) -> str:
    if _key_cache:
        text = text.replace(_key_cache, "[clave]")
    return re.sub(r"(?i)bearer\s+\S+", "Bearer [clave]", text)


def _clean(text, limit: int = 300) -> str:
    s = _redact(str(text))
    s = "".join(c if (c == "\n" or c >= " ") and c != "\x7f" else " " for c in s)
    return s[:limit]


# ── Configuración ────────────────────────────────────────────────────────────
def _config_values() -> dict:
    path = Path(os.environ.get("FRIDAY_CONFIG_FILE") or DEFAULT_CONFIG_FILE).expanduser()
    vals = {}
    try:
        text = path.read_text(encoding="utf-8")[:20000]
    except (OSError, UnicodeDecodeError):
        return vals
    for line in text.splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        k, v = k.strip(), v.strip().strip("\"'")
        if k in ("FRIDAY_URL", "FRIDAY_ALLOWED_DIRS"):
            vals[k] = v
    return vals


def _cfg(name: str):
    return os.environ.get(name) or _config_values().get(name)


def validate_url(raw) -> str:
    """https obligatorio; http solo hacia localhost. Sin usuario:contraseña."""
    if not raw or not isinstance(raw, str):
        raise ToolError("falta FRIDAY_URL: indica la URL de tu servidor FRIDAY "
                        "(variable de entorno o archivo de configuración)")
    raw = raw.strip()
    if any(ord(c) <= 32 or ord(c) == 127 for c in raw):
        raise ToolError("FRIDAY_URL no es válida (caracteres no permitidos)")
    try:
        u = urllib.parse.urlsplit(raw)
        _ = u.port
    except ValueError:
        raise ToolError("FRIDAY_URL no es válida")
    host = (u.hostname or "").lower()
    if not host:
        raise ToolError("FRIDAY_URL no es válida: falta el host")
    if u.username is not None or u.password is not None or "@" in u.netloc:
        raise ToolError("FRIDAY_URL no puede llevar usuario:contraseña")
    if u.scheme == "https":
        pass
    elif u.scheme == "http" and host in LOCAL_HOSTS:
        pass
    else:
        raise ToolError("FRIDAY_URL debe ser https:// (http:// solo se permite "
                        "para localhost, 127.0.0.1 o ::1)")
    if u.query or u.fragment:
        raise ToolError("FRIDAY_URL no debe llevar parámetros ni fragmento")
    return f"{u.scheme}://{u.netloc}{u.path.rstrip('/')}"


def base_url() -> str:
    return validate_url(_cfg("FRIDAY_URL"))


def api_key() -> str:
    global _key_cache
    if _key_cache:
        return _key_cache
    path = Path(os.environ.get("FRIDAY_API_KEY_FILE") or DEFAULT_KEY_FILE).expanduser()
    raw = None
    try:
        fd = os.open(str(path), os.O_RDONLY | getattr(os, "O_NONBLOCK", 0))
    except FileNotFoundError:
        fd = None
    except OSError:
        raise ToolError("no se puede abrir el archivo de la API key")
    if fd is not None:
        try:
            st = os.fstat(fd)
            if not stat.S_ISREG(st.st_mode):
                raise ToolError("el archivo de la API key no es un archivo regular")
            if os.name == "posix":
                if st.st_mode & 0o077:
                    raise ToolError(
                        "el archivo de la API key es legible por grupo u otros "
                        f"(modo {stat.S_IMODE(st.st_mode):o}); corrígelo con: chmod 600 <archivo>")
                if hasattr(os, "geteuid") and st.st_uid != os.geteuid():
                    raise ToolError("el archivo de la API key no pertenece a tu usuario")
            raw = os.read(fd, 4097).decode("utf-8", errors="strict").strip()
        except UnicodeDecodeError:
            raise ToolError("la API key no es texto válido")
        finally:
            os.close(fd)
    else:
        raw = (os.environ.get("FRIDAY_API_KEY") or "").strip()
        if not raw:
            raise ToolError("falta la API key: crea el archivo ~/.config/friday/api_key "
                            "(chmod 600) o define FRIDAY_API_KEY_FILE / FRIDAY_API_KEY")
    if not re.fullmatch(r"[\x21-\x7e]{8,512}", raw or ""):
        raise ToolError("la API key tiene un formato no válido (8 a 512 caracteres "
                        "imprimibles, sin espacios)")
    _key_cache = raw
    return raw


# ── HTTP hacia FRIDAY ────────────────────────────────────────────────────────
def _origin(url: str):
    u = urllib.parse.urlsplit(url)
    port = u.port or (443 if u.scheme == "https" else 80)
    return (u.scheme, (u.hostname or "").lower(), port)


class _MismoOrigen(urllib.request.HTTPRedirectHandler):
    """Solo sigue redirecciones al mismo esquema, host y puerto: así el Bearer
    nunca viaja a otro host."""

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        destino = urllib.parse.urljoin(req.full_url, newurl)
        if _origin(destino) != _origin(req.full_url):
            raise urllib.error.URLError("redirección a otro host bloqueada")
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def _http_detail(e: urllib.error.HTTPError) -> str:
    try:
        body = e.read(4000).decode("utf-8", errors="replace")
        data = json.loads(body)
        d = data.get("error") or data.get("detail") if isinstance(data, dict) else None
        if isinstance(d, str):
            return _clean(d, 300)
    except Exception:  # noqa: BLE001
        pass
    return ""


def call_friday(method: str, path: str, payload=None, timeout: float = TIMEOUT_DEFAULT) -> dict:
    url = base_url() + path
    headers = {"Authorization": "Bearer " + api_key(), "Accept": "application/json",
               "User-Agent": f"friday-mcp/{VERSION}"}
    data = None
    if payload is not None:
        data = json.dumps(payload).encode("utf-8")
        headers["Content-Type"] = "application/json"
    req = urllib.request.Request(url, data=data, method=method, headers=headers)
    opener = urllib.request.build_opener(_MismoOrigen())
    try:
        with opener.open(req, timeout=min(float(timeout), TIMEOUT_MAX)) as r:
            raw = r.read(MAX_RESPONSE_BYTES + 1)
    except urllib.error.HTTPError as e:
        if e.code in (401, 403):
            raise ToolError(f"FRIDAY rechazó la API key (HTTP {e.code}); revisa tu clave")
        if e.code == 429:
            raise ToolError("FRIDAY respondió HTTP 429: demasiadas peticiones, espera un poco")
        det = _http_detail(e)
        raise ToolError(f"FRIDAY respondió HTTP {e.code}" + (f": {det}" if det else ""))
    except urllib.error.URLError as e:
        reason = getattr(e, "reason", "")
        raise ToolError("no se pudo conectar con tu servidor FRIDAY: " + _clean(reason, 120))
    except (socket.timeout, TimeoutError):
        raise ToolError("tiempo de espera agotado esperando a FRIDAY")
    except (OSError, http.client.HTTPException) as e:
        raise ToolError("error de red hablando con FRIDAY: " + type(e).__name__)
    if len(raw) > MAX_RESPONSE_BYTES:
        raise ToolError("la respuesta de FRIDAY es demasiado grande")
    try:
        out = json.loads(raw.decode("utf-8"))
    except (UnicodeDecodeError, ValueError):
        raise ToolError("FRIDAY devolvió una respuesta que no es JSON")
    if not isinstance(out, dict):
        raise ToolError("FRIDAY devolvió una respuesta inesperada")
    return out


# ── Imágenes ─────────────────────────────────────────────────────────────────
IMG_EXT = {".png": "png", ".jpg": "jpeg", ".jpeg": "jpeg", ".webp": "webp", ".gif": "gif"}


def _magic(raw: bytes):
    if raw.startswith(b"\x89PNG\r\n\x1a\n"):
        return "png"
    if raw.startswith(b"\xff\xd8\xff"):
        return "jpeg"
    if raw[:4] == b"RIFF" and raw[8:12] == b"WEBP":
        return "webp"
    if raw[:6] in (b"GIF87a", b"GIF89a"):
        return "gif"
    return None


def _ip_publica(ip_txt: str) -> bool:
    ip = ipaddress.ip_address(ip_txt.split("%", 1)[0])
    if isinstance(ip, ipaddress.IPv6Address):
        if ip.ipv4_mapped is not None:
            ip = ip.ipv4_mapped
        elif ip.sixtofour is not None and not ip.sixtofour.is_global:
            return False
    return bool(ip.is_global and not (ip.is_private or ip.is_loopback or ip.is_link_local
                                      or ip.is_multicast or ip.is_reserved or ip.is_unspecified))


def _resolver_publico(host: str, port: int) -> list:
    try:
        infos = socket.getaddrinfo(host, port, type=socket.SOCK_STREAM)
    except socket.gaierror:
        raise ToolError("no se pudo resolver el host de la imagen")
    ips = []
    for info in infos:
        ip = info[4][0]
        if not _ip_publica(ip):
            raise ToolError("el host de la imagen apunta a una dirección no pública; rechazado")
        ips.append((info[0], ip))
    if not ips:
        raise ToolError("no se pudo resolver el host de la imagen")
    return ips


class _ConexionFijada(http.client.HTTPSConnection):
    """Conecta a la IP ya validada (evita que el DNS cambie entre la
    comprobación y la conexión) y verifica TLS contra el nombre original."""

    def connect(self):
        ips = _resolver_publico(self.host, self.port)
        ultimo = None
        for fam, ip in ips:
            sock = None
            try:
                sock = socket.socket(fam, socket.SOCK_STREAM)
                sock.settimeout(self.timeout)
                sock.connect((ip, self.port))
                self.sock = self._context.wrap_socket(sock, server_hostname=self.host)
                return
            except OSError as e:
                ultimo = e
                if sock is not None:
                    sock.close()
        raise ultimo or OSError("sin conexión")


def fetch_remote_image(ref: str) -> bytes:
    try:
        u = urllib.parse.urlsplit(ref)
        port = u.port or 443
    except ValueError:
        raise ToolError("URL de imagen no válida")
    if u.scheme != "https":
        raise ToolError("solo se aceptan imágenes por https://")
    if u.username is not None or u.password is not None or not u.hostname:
        raise ToolError("URL de imagen no válida")
    if port != 443:
        raise ToolError("solo se aceptan imágenes en el puerto 443")
    target = (u.path or "/") + ("?" + u.query if u.query else "")
    conn = _ConexionFijada(u.hostname, 443, timeout=20, context=ssl.create_default_context())
    deadline = time.monotonic() + 60
    try:
        conn.request("GET", target, headers={"Accept": "image/*",
                                             "User-Agent": f"friday-mcp/{VERSION}"})
        r = conn.getresponse()
        if 300 <= r.status < 400:
            raise ToolError("la URL de la imagen redirige; no se siguen redirecciones")
        if r.status != 200:
            raise ToolError(f"la URL de la imagen respondió HTTP {r.status}")
        try:
            declared = int(r.getheader("Content-Length") or 0)
        except ValueError:
            declared = 0
        if declared > MAX_IMAGEN_BYTES:
            raise ToolError("la imagen remota pasa de 10 MB")
        chunks, total = [], 0
        while True:
            if time.monotonic() > deadline:
                raise ToolError("la descarga de la imagen tardó demasiado")
            chunk = r.read(65536)
            if not chunk:
                break
            total += len(chunk)
            if total > MAX_IMAGEN_BYTES:
                raise ToolError("la imagen remota pasa de 10 MB")
            chunks.append(chunk)
    except ToolError:
        raise
    except (OSError, ssl.SSLError, http.client.HTTPException) as e:
        raise ToolError("no se pudo descargar la imagen: " + type(e).__name__)
    finally:
        conn.close()
    return b"".join(chunks)


# ── Archivos locales (solo dentro de los directorios permitidos) ─────────────
NO_PERMITIDO = ("no se puede enviar ese archivo: está fuera de los directorios permitidos "
                "(FRIDAY_ALLOWED_DIRS), es oculto o sensible, o no existe")
SENSITIVE_DIRS = {".ssh", ".gnupg", ".aws", ".config", ".kube", ".docker", ".azure",
                  ".gcloud", ".password-store", "keychains"}
SENSITIVE_PATTERNS = (".env*", "*.env", "env", "*.pem", "*key*", "id_*", "*.p12", "*.pfx",
                      "*.keychain*", "*.kdbx", "*secret*", "*credential*", "*token*",
                      "*password*", "*passwd*", "*.jks", "*.ppk", "*.gpg", ".netrc", "netrc")


def _allowed_dirs() -> list:
    raw = _cfg("FRIDAY_ALLOWED_DIRS")
    out = []
    candidates = [p for p in raw.split(":")] if raw else [os.getcwd()]
    for part in candidates:
        part = part.strip()
        if not part:
            continue
        real = os.path.realpath(os.path.expanduser(part))
        if os.path.dirname(real) == real:      # la raíz nunca
            continue
        if os.path.isdir(real):
            out.append(real)
    if not out:
        raise ToolError("no hay directorios permitidos válidos (FRIDAY_ALLOWED_DIRS)")
    return out


def _es_sensible(rel_parts: list, real: str) -> bool:
    low = [p.lower() for p in rel_parts]
    if any(p.startswith(".") for p in low):
        return True
    if any(fnmatch.fnmatch(p, pat) for p in low for pat in SENSITIVE_PATTERNS):
        return True
    return any(c.lower() in SENSITIVE_DIRS for c in real.split(os.sep))


def _ruta_segura(ref) -> tuple:
    """Devuelve (ruta_real, ruta_relativa_al_directorio_permitido) o falla con un
    mensaje único (sin revelar si el archivo existe)."""
    if not isinstance(ref, str) or not ref or "\x00" in ref:
        raise ToolError(NO_PERMITIDO)
    real = os.path.realpath(os.path.expanduser(ref))
    for base in _allowed_dirs():
        try:
            if os.path.commonpath([base, real]) != base:
                continue
        except ValueError:
            continue
        rel = os.path.relpath(real, base)
        if rel == ".":
            continue
        parts = rel.split(os.sep)
        if ".." in parts:
            continue
        if _es_sensible(parts, real):
            raise ToolError(NO_PERMITIDO)
        return real, rel
    raise ToolError(NO_PERMITIDO)


def _leer_regular(real: str, maximo: int) -> bytes:
    flags = os.O_RDONLY | getattr(os, "O_NONBLOCK", 0) | getattr(os, "O_NOFOLLOW", 0)
    try:
        fd = os.open(real, flags)
    except OSError:
        raise ToolError(NO_PERMITIDO)
    try:
        st = os.fstat(fd)
        if not stat.S_ISREG(st.st_mode):
            raise ToolError("solo se envían archivos regulares")
        if st.st_size > maximo:
            raise ToolError(f"el archivo pasa del tope de {maximo // 1000} KB")
        buf = b""
        while len(buf) <= maximo:
            chunk = os.read(fd, 65536)
            if not chunk:
                break
            buf += chunk
        if len(buf) > maximo:
            raise ToolError(f"el archivo pasa del tope de {maximo // 1000} KB")
        return buf
    except OSError:
        raise ToolError(NO_PERMITIDO)
    finally:
        os.close(fd)


def load_archivos(rutas):
    if not rutas:
        return None
    out, total = [], 0
    for r in rutas:
        real, rel = _ruta_segura(r)
        raw = _leer_regular(real, MAX_ARCHIVO_BYTES)
        total += len(raw)
        if total > MAX_ARCHIVOS_BYTES:
            raise ToolError("los archivos pasan de 400 KB en total; manda menos o "
                            "divídelos en dos llamadas")
        try:
            txt = raw.decode("utf-8")
        except UnicodeDecodeError:
            raise ToolError(f"{_clean(rel, 80)} no es texto UTF-8; solo se envían archivos de texto")
        if "\x00" in txt:
            raise ToolError(f"{_clean(rel, 80)} parece binario; solo se envían archivos de texto")
        out.append({"ruta": rel.replace(os.sep, "/"), "contenido": txt})
    return out


def shrink(raw: bytes) -> bytes:
    try:
        from PIL import Image
    except ImportError:
        return raw
    try:
        im = Image.open(io.BytesIO(raw))
        if im.width * im.height <= MAX_PIXELS:
            return raw
        scale = (MAX_PIXELS / (im.width * im.height)) ** 0.5
        im = im.convert("RGB").resize(
            (max(1, int(im.width * scale)), max(1, int(im.height * scale))), Image.LANCZOS)
        buf = io.BytesIO()
        im.save(buf, format="JPEG", quality=88)
        return buf.getvalue()
    except Exception:  # noqa: BLE001 — si no se puede reducir, va entera (ya validada)
        return raw


def load_image_b64(ref: str) -> str:
    if "://" in ref:
        raw = fetch_remote_image(ref)
    else:
        real, rel = _ruta_segura(ref)
        ext = os.path.splitext(real)[1].lower()
        if ext not in IMG_EXT:
            raise ToolError("solo se envían imágenes png, jpg, webp o gif")
        raw = _leer_regular(real, MAX_IMAGEN_BYTES)
        if _magic(raw) != IMG_EXT[ext]:
            raise ToolError("el contenido no coincide con una imagen png, jpeg, webp o gif")
        return base64.b64encode(shrink(raw)).decode("ascii")
    if _magic(raw) is None:
        raise ToolError("la URL no devolvió una imagen png, jpeg, webp o gif")
    return base64.b64encode(shrink(raw)).decode("ascii")


# ── Presentación ─────────────────────────────────────────────────────────────
def _s(v, n: int = 200) -> str:
    return _clean(v, n)


def render_modelos(v: dict) -> str:
    gpu = v.get("gpu") if isinstance(v.get("gpu"), dict) else {}
    if not gpu.get("alcanzable", True):
        estado = "NO RESPONDE"
    elif gpu.get("gaming"):
        estado = "modo juego (usa la nube)"
    else:
        estado = (f"cargado {_s(gpu.get('cargado') or '—', 80)}"
                  f"{' (ocupado)' if gpu.get('ocupado') else ' (libre)'}")
    filas = [f"FRIDAY en {_s(gpu.get('nodo', '?'), 80)} · GPU: {estado}",
             _s(v.get("nota", ""), 1000), ""]
    for m in v.get("modelos", []) if isinstance(v.get("modelos"), list) else []:
        if not isinstance(m, dict):
            continue
        partes = [_s(m.get("id", "?"), 100), _s(m.get("donde", ""), 40)]
        if m.get("contexto"):
            partes.append(f"ctx {_s(m['contexto'], 20)}")
        if m.get("vision"):
            partes.append("visión")
        if m.get("pago"):
            partes.append("PAGO")
        if m.get("modo"):
            partes.append(f"modo {_s(m['modo'], 20)}")
        if m.get("cargado"):
            partes.append("CARGADO")
        filas.append(" · ".join(partes))
    return "\n".join(filas)


def pasos_en_texto(view: dict) -> str:
    out = ""
    giro = view.get("giro")
    if isinstance(giro, list) and giro:
        out += "\n\n[giro: " + " · ".join(_s(g, 120) for g in giro) + f" · {_s(view.get('modelo', ''), 100)}]"
    pasos = view.get("pasos")
    if isinstance(pasos, list) and pasos:
        out += "\n[lo que hizo: " + " | ".join(_s(p, 200) for p in pasos[:30]) + "]"
    return out


def render(view: dict) -> str:
    estado = view.get("estado", "?")
    jid = _s(view.get("id", "?"), 80)
    if view.get("_failover"):
        view.pop("_failover", None)
    if estado == "listo":
        txt = str(view.get("resultado", ""))
        if view.get("recortado"):
            txt += (f"\n\n[recortado: {_s(view.get('caracteres_totales', '?'), 20)} caracteres "
                    f"en total; el texto completo queda en el servidor, id {jid}]")
        return txt + pasos_en_texto(view)
    if estado == "error":
        return f"El encargo {jid} falló: {_s(view.get('error', 'sin detalle'), 500)}" + pasos_en_texto(view)
    extra = f", lugar {_s(view['lugar_en_cola'], 10)} en la cola" if view.get("lugar_en_cola") else ""
    if view.get("esperas_por_gpu"):
        extra += f", esperó {_s(view['esperas_por_gpu'], 10)} vez/veces a la GPU"
    return (f"Todavía no está: {jid} ({_s(estado, 40)}{extra}, {_s(view.get('segundos', 0), 10)} s). "
            "Pide `resultado` más tarde.")


# ── Tools ────────────────────────────────────────────────────────────────────
_MODELO = {"type": "string", "minLength": 1, "maxLength": 100,
           "pattern": r"[A-Za-z0-9_.:/@+-]+",
           "description": "id de un modelo de tu servidor FRIDAY (ver `modelos`); manda sobre `modo`."}
_ARCHIVOS = {"type": "array", "maxItems": MAX_ARCHIVOS_N,
             "items": {"type": "string", "minLength": 1, "maxLength": 1024},
             "description": "rutas de archivos de texto dentro de los directorios permitidos; van como contexto."}
_TEXTO = {"type": "string", "minLength": 1, "maxLength": 50000}
_IDS = {"type": "string", "pattern": ID_RE.pattern, "description": "id de un encargo"}


def _timeout(default: int) -> dict:
    return {"type": "number", "minimum": 1, "maximum": TIMEOUT_MAX,
            "description": f"segundos de espera (máximo {TIMEOUT_MAX}, por defecto {default})"}


TOOLS = [
    {"name": "modelos",
     "description": "Los modelos de tu servidor FRIDAY (locales y en la nube, cuáles son de pago) y cuál está cargado.",
     "inputSchema": {"type": "object", "properties": {}, "additionalProperties": False}},
    {"name": "see",
     "description": "FRIDAY mira una imagen (ruta local permitida o URL https). Si tarda, devuelve un id para `resultado`.",
     "inputSchema": {"type": "object", "additionalProperties": False, "required": ["imagen"],
                     "properties": {
                         "imagen": {"type": "string", "minLength": 1, "maxLength": 2048,
                                    "description": "ruta en esta máquina (dentro de los directorios permitidos) o URL https"},
                         "pregunta": {"type": "string", "maxLength": 20000, "description": "qué quieres saber"},
                         "modelo": _MODELO, "timeout": _timeout(120)}}},
    {"name": "opinion",
     "description": "Segunda opinión de FRIDAY; para revisar código usa `archivos`.",
     "inputSchema": {"type": "object", "additionalProperties": False, "required": ["pregunta"],
                     "properties": {
                         "pregunta": {"type": "string", "minLength": 1, "maxLength": 20000},
                         "contexto": {"type": "string", "maxLength": 50000, "description": "apoyo, opcional"},
                         "archivos": _ARCHIVOS, "modelo": _MODELO, "timeout": _timeout(120)}}},
    {"name": "preguntar",
     "description": "Pregunta de actualidad: FRIDAY busca en la web y contesta con la fuente (si tarda, devuelve un id).",
     "inputSchema": {"type": "object", "additionalProperties": False, "required": ["pregunta"],
                     "properties": {
                         "pregunta": {"type": "string", "minLength": 1, "maxLength": 20000},
                         "contexto": {"type": "string", "maxLength": 50000, "description": "apoyo, opcional"},
                         "archivos": _ARCHIVOS,
                         "modo": {"type": "string", "enum": ["rapido", "piensa"],
                                  "description": "rapido por defecto"},
                         "modelo": _MODELO, "timeout": _timeout(90)}}},
    {"name": "encargar",
     "description": "Encargo largo a FRIDAY: devuelve un id al instante; recógelo con `resultado`.",
     "inputSchema": {"type": "object", "additionalProperties": False, "required": ["tarea"],
                     "properties": {
                         "tarea": _TEXTO,
                         "modo": {"type": "string", "enum": ["rapido", "piensa", "concentra"],
                                  "description": "rapido por defecto"},
                         "modelo": _MODELO,
                         "contexto": {"type": "string", "maxLength": 50000},
                         "archivos": _ARCHIVOS,
                         "imagen": {"type": "string", "minLength": 1, "maxLength": 2048,
                                    "description": "ruta permitida o URL https (modelo con visión)"}}}},
    {"name": "estado",
     "description": "La cola de tu servidor FRIDAY, o un encargo por id.",
     "inputSchema": {"type": "object", "additionalProperties": False, "properties": {"id": _IDS}}},
    {"name": "resultado",
     "description": "El resultado de un encargo por id.",
     "inputSchema": {"type": "object", "additionalProperties": False, "required": ["id"],
                     "properties": {"id": _IDS}}},
]
TOOLS_BY_NAME = {t["name"]: t for t in TOOLS}


def validate_args(value, schema: dict, where: str = "argumentos"):
    """Valida lo que usan nuestros inputSchema. Devuelve un mensaje o None."""
    t = schema.get("type")
    if t == "object":
        if not isinstance(value, dict):
            return f"{where} debe ser un objeto"
        props = schema.get("properties", {})
        for k in schema.get("required", []):
            if k not in value:
                return f"falta el argumento «{k}»"
        for k, v in value.items():
            if k not in props:
                if schema.get("additionalProperties") is False:
                    return f"argumento no reconocido: «{_clean(k, 40)}»"
                continue
            err = validate_args(v, props[k], k)
            if err:
                return err
    elif t == "string":
        if not isinstance(value, str):
            return f"«{where}» debe ser texto"
        if len(value) < schema.get("minLength", 0):
            return f"«{where}» está vacío"
        if len(value) > schema.get("maxLength", 10 ** 9):
            return f"«{where}» es demasiado largo"
        if "enum" in schema and value not in schema["enum"]:
            return f"«{where}» debe ser uno de: {', '.join(schema['enum'])}"
        if "pattern" in schema and not re.fullmatch(schema["pattern"], value):
            return f"«{where}» tiene un formato no válido"
    elif t == "number":
        if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value):
            return f"«{where}» debe ser un número"
        if value < schema.get("minimum", -math.inf) or value > schema.get("maximum", math.inf):
            return f"«{where}» fuera de rango ({schema.get('minimum')} a {schema.get('maximum')})"
    elif t == "array":
        if not isinstance(value, list):
            return f"«{where}» debe ser una lista"
        if len(value) > schema.get("maxItems", 10 ** 9):
            return f"«{where}» tiene demasiados elementos"
        for item in value:
            err = validate_args(item, schema.get("items", {}), where)
            if err:
                return err
    return None


def _com(payload: dict, args: dict) -> dict:
    for k in ("modelo", "contexto"):
        if args.get(k):
            payload[k] = args[k]
    archivos = load_archivos(args.get("archivos"))
    if archivos:
        payload["archivos"] = archivos
    return payload


def _con_timeout(payload: dict, args: dict, default: int) -> float:
    t = float(args.get("timeout") or default)
    payload["timeout"] = t
    return min(t + 30, TIMEOUT_MAX)


def tool_modelos(args: dict) -> str:
    return render_modelos(call_friday("GET", "/v1/modelos", timeout=60))


def tool_ver(args: dict) -> str:
    payload = {"imagen_b64": load_image_b64(args["imagen"]),
               "pregunta": args.get("pregunta") or "Describe esta imagen con detalle."}
    if args.get("modelo"):
        payload["modelo"] = args["modelo"]
    http_t = _con_timeout(payload, args, 120)
    return render(call_friday("POST", "/v1/ver", payload, http_t))


def tool_opinion(args: dict) -> str:
    payload = _com({"pregunta": args["pregunta"]}, args)
    http_t = _con_timeout(payload, args, 120)
    return render(call_friday("POST", "/v1/opinion", payload, http_t))


def tool_preguntar(args: dict) -> str:
    payload = _com({"pregunta": args["pregunta"]}, args)
    if args.get("modo"):
        payload["modo"] = args["modo"]
    http_t = _con_timeout(payload, args, 90)
    return render(call_friday("POST", "/v1/preguntar", payload, http_t))


def tool_encargar(args: dict) -> str:
    payload = _com({"tarea": args["tarea"]}, args)
    if args.get("modo"):
        payload["modo"] = args["modo"]
    if args.get("imagen"):
        payload["imagen_b64"] = load_image_b64(args["imagen"])
    view = call_friday("POST", "/v1/encargar", payload, 120)
    jid = view.get("id")
    if not isinstance(jid, str) or not ID_RE.fullmatch(jid):
        raise ToolError("FRIDAY devolvió un id de encargo no válido")
    giro = view.get("giro")
    extra = f" · {_s(giro[-1], 100)}" if isinstance(giro, list) and giro else ""
    return (f"Encargo aceptado: id {jid} ({_s(view.get('modo', '?'), 20)} · "
            f"{_s(view.get('modelo', '?'), 100)}{extra}), lugar "
            f"{_s(view.get('lugar_en_cola', 1), 10)} en la cola. Recógelo con resultado(\"{jid}\").")


def _id(args: dict) -> str:
    jid = args.get("id")
    if not isinstance(jid, str) or not ID_RE.fullmatch(jid):
        raise ToolError("id de encargo no válido (letras, números, _ y -, hasta 64)")
    return jid


def tool_estado(args: dict) -> str:
    path = f"/v1/estado/{_id(args)}" if args.get("id") else "/v1/estado"
    return json.dumps(call_friday("GET", path, timeout=60), ensure_ascii=False, indent=2)


def tool_resultado(args: dict) -> str:
    return render(call_friday("GET", f"/v1/resultado/{_id(args)}", timeout=60))


HANDLERS = {"modelos": tool_modelos, "see": tool_ver, "opinion": tool_opinion,
            "preguntar": tool_preguntar, "encargar": tool_encargar,
            "estado": tool_estado, "resultado": tool_resultado}


# ── Bucle JSON-RPC por stdio ─────────────────────────────────────────────────
def reply(msg_id, result=None, error=None) -> None:
    out = {"jsonrpc": "2.0", "id": msg_id}
    if error is not None:
        out["error"] = error
    else:
        out["result"] = result
    sys.stdout.write(json.dumps(out, ensure_ascii=False) + "\n")
    sys.stdout.flush()


def _err(code: int, message: str) -> dict:
    return {"code": code, "message": message}


def handle(msg) -> None:
    if not isinstance(msg, dict):
        reply(None, error=_err(-32600, "petición no válida"))
        return
    msg_id = msg.get("id")
    es_request = "id" in msg and msg_id is not None
    if es_request and (isinstance(msg_id, bool) or not isinstance(msg_id, (str, int))):
        reply(None, error=_err(-32600, "id no válido"))
        return
    method = msg.get("method")
    if not es_request:
        return  # notificación (o respuesta suelta): no se contesta
    if not isinstance(method, str):
        reply(msg_id, error=_err(-32600, "falta el método"))
        return
    params = msg.get("params")
    if params is not None and not isinstance(params, dict):
        reply(msg_id, error=_err(-32602, "params debe ser un objeto"))
        return
    params = params or {}

    if method == "initialize":
        asked = params.get("protocolVersion")
        version = asked if asked in SUPPORTED_PROTOCOLS else SUPPORTED_PROTOCOLS[0]
        reply(msg_id, {"protocolVersion": version, "capabilities": {"tools": {}},
                       "serverInfo": {"name": "friday", "version": VERSION}})
    elif method == "ping":
        reply(msg_id, {})
    elif method == "tools/list":
        reply(msg_id, {"tools": TOOLS})
    elif method == "tools/call":
        name = params.get("name")
        tool = TOOLS_BY_NAME.get(name) if isinstance(name, str) else None
        if tool is None:
            reply(msg_id, error=_err(-32602, "herramienta desconocida"))
            return
        args = params.get("arguments")
        if args is None:
            args = {}
        problema = validate_args(args, tool["inputSchema"])
        if problema:
            reply(msg_id, error=_err(-32602, problema))
            return
        try:
            text = HANDLERS[name](args)
            isError = False
        except ToolError as e:
            text, isError = "Error: " + _clean(e, 1000), True
        except Exception as e:  # noqa: BLE001 — nunca reflejar detalles internos
            _log(f"fallo interno en {name}: {type(e).__name__}")
            text, isError = "Error interno del cliente FRIDAY", True
        text = text if len(text) <= MAX_OUTPUT_CHARS else text[:MAX_OUTPUT_CHARS] + "\n[recortado]"
        result = {"content": [{"type": "text", "text": text}]}
        if isError:
            result["isError"] = True
        reply(msg_id, result)
    else:
        reply(msg_id, error=_err(-32601, "método no soportado"))


def main() -> None:
    if len(sys.argv) > 1 and sys.argv[1] in ("--version", "-V"):
        print(f"friday-mcp {VERSION}")
        return
    try:
        sys.stdout.reconfigure(encoding="utf-8")  # type: ignore[attr-defined]
    except Exception:  # noqa: BLE001
        pass
    stdin = sys.stdin.buffer
    while True:
        line = stdin.readline(MAX_LINE_BYTES + 1)
        if not line:
            break
        if len(line) > MAX_LINE_BYTES and not line.endswith(b"\n"):
            while True:  # descarta el resto de la línea gigante
                rest = stdin.readline(MAX_LINE_BYTES)
                if not rest or rest.endswith(b"\n"):
                    break
            reply(None, error=_err(-32600, "mensaje demasiado grande"))
            continue
        line = line.strip()
        if not line:
            continue
        try:
            msg = json.loads(line.decode("utf-8"))
        except (ValueError, UnicodeDecodeError):
            reply(None, error=_err(-32700, "JSON no válido"))
            continue
        try:
            handle(msg)
        except Exception as e:  # noqa: BLE001
            _log(f"fallo al manejar un mensaje: {type(e).__name__}")
            mid = msg.get("id") if isinstance(msg, dict) else None
            if isinstance(mid, (str, int)) and not isinstance(mid, bool):
                reply(mid, error=_err(-32603, "error interno"))


if __name__ == "__main__":
    main()
