"""Private read-only bridge. Disabled until WIF and membership validation are complete."""
from http.server import BaseHTTPRequestHandler
import json
import os
import re
import urllib.error
import urllib.parse
import urllib.request

RUN_URL = "https://acos-sql-api-i5gzx2ulxa-uc.a.run.app"
INVOKER = "acos-vercel-invoker@seguros-d1a86.iam.gserviceaccount.com"
PROVIDER = re.compile(r"//iam\.googleapis\.com/projects/373683427082/locations/global/workloadIdentityPools/[a-z0-9-]+/providers/[a-z0-9-]+")
JWT = re.compile(r"[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+")
UUID = re.compile(r"[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}", re.I)

class GatewayError(Exception):
    def __init__(self, status, code):
        self.status, self.code = status, code

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None

def query_string(path):
    try:
        parsed = urllib.parse.urlsplit(path)
        if parsed.path != "/api/acos-sql-customers" or parsed.netloc or parsed.scheme:
            raise ValueError()
        values = urllib.parse.parse_qs(parsed.query, keep_blank_values=True, strict_parsing=True, max_num_fields=2)
        if set(values) - {"limit", "after"} or any(len(v) != 1 for v in values.values()):
            raise ValueError()
        limit = values.get("limit", ["50"])[0]
        if not re.fullmatch(r"[1-9][0-9]{0,2}", limit) or int(limit) > 100:
            raise ValueError()
        params = {"limit": limit}
        if "after" in values:
            after = values["after"][0]
            if not UUID.fullmatch(after):
                raise ValueError()
            params["after"] = after
        return urllib.parse.urlencode(params)
    except ValueError:
        raise GatewayError(400, "INVALID_PAGE") from None

def valid_jwt(value):
    return isinstance(value, str) and len(value) <= 8192 and JWT.fullmatch(value)

def request_json(opener, url, *, data=None, headers=None):
    body = None if data is None else json.dumps(data).encode()
    request = urllib.request.Request(url, data=body, headers={
        "Accept": "application/json", "Content-Type": "application/json",
        **(headers or {})}, method="GET" if body is None else "POST")
    with opener.open(request, timeout=8) as response:
        if response.status != 200:
            raise ValueError()
        raw = response.read(524289)
        if len(raw) > 524288:
            raise ValueError()
        value = json.loads(raw)
        if not isinstance(value, dict):
            raise ValueError()
        return value

def list_customers(path, headers, env=None, opener=None):
    env = os.environ if env is None else env
    if env.get("ACOS_SQL_GATEWAY_ENABLED") != "true" or env.get("VERCEL_ENV") != "production":
        raise GatewayError(503, "SQL_DISABLED")
    provider = env.get("ACOS_SQL_WIF_PROVIDER", "")
    if not PROVIDER.fullmatch(provider):
        raise GatewayError(503, "SQL_NOT_CONFIGURED")
    if headers.get("Origin") not in (None, "", "https://acosseguros.com", "https://www.acosseguros.com") or headers.get("Sec-Fetch-Site") == "cross-site":
        raise GatewayError(403, "ORIGIN_DENIED")
    auth = headers.get("Authorization", "")
    firebase = auth.removeprefix("Bearer ") if auth.startswith("Bearer ") else ""
    if not valid_jwt(firebase):
        raise GatewayError(401, "AUTH_REQUIRED")
    query = query_string(path)
    oidc = headers.get("x-vercel-oidc-token", "")
    if not valid_jwt(oidc):
        raise GatewayError(503, "SQL_NOT_CONFIGURED")
    opener = opener or urllib.request.build_opener(NoRedirect())
    try:
        exchanged = request_json(opener, "https://sts.googleapis.com/v1/token", data={
            "grantType": "urn:ietf:params:oauth:grant-type:token-exchange",
            "audience": provider, "scope": "https://www.googleapis.com/auth/cloud-platform",
            "requestedTokenType": "urn:ietf:params:oauth:token-type:access_token",
            "subjectTokenType": "urn:ietf:params:oauth:token-type:jwt", "subjectToken": oidc})
        access = exchanged["access_token"]
        if not isinstance(access, str) or not re.fullmatch(r"[A-Za-z0-9._~+/-]{1,8192}={0,2}", access):
            raise ValueError()
        identity = request_json(opener, "https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/" + INVOKER + ":generateIdToken",
            data={"audience": RUN_URL, "includeEmail": True}, headers={"Authorization": "Bearer " + access})["token"]
        if not valid_jwt(identity):
            raise ValueError()
    except Exception:
        raise GatewayError(502, "SQL_IDENTITY_UNAVAILABLE") from None
    try:
        result = request_json(opener, RUN_URL + "/v1/customers?" + query, headers={
            "X-Serverless-Authorization": "Bearer " + identity,
            "Authorization": "Bearer " + firebase})
        if set(result) != {"rows", "next"} or not isinstance(result["rows"], list) or len(result["rows"]) > 100:
            raise ValueError()
        return result
    except urllib.error.HTTPError as error:
        error.close()
        status = error.code
        code = {400:"INVALID_PAGE",401:"AUTH_REQUIRED",403:"ACCESS_DENIED"}.get(status, "SQL_UNAVAILABLE")
        raise GatewayError(status if status in (400,401,403) else 502, code) from None
    except Exception:
        raise GatewayError(502, "SQL_UNAVAILABLE") from None

class handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass
    def send_json(self, status, value):
        body = json.dumps(value).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "private, no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)
    def do_GET(self):
        try:
            self.send_json(200, list_customers(self.path, self.headers))
        except GatewayError as error:
            self.send_json(error.status, {"error": error.code})
        except Exception:
            self.send_json(502, {"error": "SQL_UNAVAILABLE"})
    def reject(self):
        self.send_json(405, {"error": "METHOD_NOT_ALLOWED"})
    do_POST = do_PUT = do_PATCH = do_DELETE = do_OPTIONS = do_HEAD = reject
