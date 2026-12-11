"""Same-origin, read-only relay for private ACOS policy documents.
No service account, signed URL, download token or bypass of Storage rules.
Each request forwards the caller's Firebase ID token to the fixed Firebase
endpoint, so Storage independently authorizes EVERY chunk.
"""
from http.server import BaseHTTPRequestHandler
import json
import re
import urllib.error
import urllib.parse
import urllib.request

BUCKET = "seguros-d1a86.firebasestorage.app"
MAX_FILE = 8 * 1024 * 1024
CHUNK = 2 * 1024 * 1024
FILE_TYPES = {"application/pdf", "image/jpeg", "image/png", "image/webp", "application/octet-stream"}
ID_RE = re.compile(r"[A-Za-z0-9_-]{1,80}")
NAME_RE = re.compile(r"[A-Za-z0-9][A-Za-z0-9_.-]{0,149}\.(?:pdf|jpg|jpeg|png|webp)", re.I)
TOKEN_RE = re.compile(r"[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+")
RANGE_RE = re.compile(r"bytes (\d+)-(\d+)/(\d+)")

class RelayError(Exception):
    def __init__(self, status, code):
        super().__init__(code)
        self.status, self.code = status, code

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None

def parse_request(data, authorization):
    token = authorization.removeprefix("Bearer ") if authorization.startswith("Bearer ") else ""
    if len(token) > 8192 or not TOKEN_RE.fullmatch(token):
        raise RelayError(401, "storage/unauthenticated")
    if not isinstance(data, dict) or set(data) != {"requestId", "name", "offset"}:
        raise RelayError(400, "storage/invalid-argument")
    request_id, name, offset = data["requestId"], data["name"], data["offset"]
    if (not isinstance(request_id, str) or not ID_RE.fullmatch(request_id)
        or not isinstance(name, str) or not NAME_RE.fullmatch(name) or ".." in name
        or type(offset) is not int or offset < 0 or offset >= MAX_FILE or offset % CHUNK):
        raise RelayError(400, "storage/invalid-argument")
    return token, request_id, name, offset

def read_chunk(data, authorization, opener=None):
    token, request_id, name, offset = parse_request(data, authorization)
    object_path = "companies/main/enterpriseTrial/" + request_id + "/" + name
    url = "https://firebasestorage.googleapis.com/v0/b/" + BUCKET + "/o/" + urllib.parse.quote(object_path, safe="") + "?alt=media"
    req = urllib.request.Request(url, headers={
        "Authorization": "Firebase " + token, "Range": "bytes=%d-%d" % (offset, min(offset + CHUNK, MAX_FILE) - 1),
        "Accept-Encoding": "identity", "Cache-Control": "no-cache", "X-Firebase-Storage-Version": "web_acos-relay"
    }, method="GET")
    try:
        # Never forward credentials to a redirect destination.
        with (opener or urllib.request.build_opener(NoRedirect())).open(req, timeout=12) as response:
            content_type = response.headers.get("Content-Type", "").split(";", 1)[0].strip().lower()
            if content_type not in FILE_TYPES:
                raise RelayError(422, "storage/invalid-format")
            if response.status == 206:
                match = RANGE_RE.fullmatch(response.headers.get("Content-Range", ""))
                if not match:
                    raise RelayError(502, "storage/invalid-response")
                start, end, total = map(int, match.groups())
                if total > MAX_FILE:
                    raise RelayError(413, "storage/file-too-large")
                if start != offset or end < start or end >= total or end-start+1 != min(CHUNK, total-offset):
                    raise RelayError(502, "storage/invalid-response")
                body = response.read(CHUNK + 1)
                if len(body) != end-start+1:
                    raise RelayError(502, "storage/incomplete-response")
            elif response.status == 200:
                # A provider may ignore Range. Bound memory and slice the complete object.
                if response.headers.get("Content-Length", "").isdigit() and int(response.headers["Content-Length"]) > MAX_FILE:
                    raise RelayError(413, "storage/file-too-large")
                full = response.read(MAX_FILE + 1)
                total = len(full)
                if total > MAX_FILE:
                    raise RelayError(413, "storage/file-too-large")
                if total == 0 or offset >= total:
                    raise RelayError(422, "storage/invalid-format")
                length = response.headers.get("Content-Length", "")
                if length.isdigit() and int(length) != total:
                    raise RelayError(502, "storage/incomplete-response")
                body = full[offset:offset + CHUNK]
            else:
                raise RelayError(502, "storage/invalid-response")
            return body, total, content_type
    except urllib.error.HTTPError as exc:
        # Do not log or return upstream details, token, metadata or URLs.
        status = exc.code
        if status in (401, 403):
            raise RelayError(status, "storage/unauthorized") from None
        if status == 404:
            raise RelayError(404, "storage/object-not-found") from None
        if status == 416:
            raise RelayError(422, "storage/invalid-format") from None
        raise RelayError(502, "storage/gateway-unavailable") from None
    except (OSError, urllib.error.URLError):
        raise RelayError(502, "storage/gateway-unavailable") from None

class handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def reply(self, status, body, content_type="application/json", total=None):
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "private, no-store, max-age=0")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        if total is not None:
            self.send_header("X-ACOS-File-Size", str(total))
        self.end_headers()
        self.wfile.write(body)

    def fail(self, status, code):
        self.reply(status, json.dumps({"code": code}).encode("utf-8"))

    def do_GET(self):
        self.fail(405, "storage/method-not-allowed")

    def do_POST(self):
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if length < 1 or length > 2048:
                raise RelayError(400, "storage/invalid-argument")
            try:
                data = json.loads(self.rfile.read(length))
            except (ValueError, UnicodeError):
                raise RelayError(400, "storage/invalid-argument") from None
            body, total, content_type = read_chunk(data, self.headers.get("Authorization", ""))
            self.reply(200, body, content_type, total)
        except RelayError as exc:
            self.fail(exc.status, exc.code)
        except Exception:
            self.fail(502, "storage/gateway-unavailable")
