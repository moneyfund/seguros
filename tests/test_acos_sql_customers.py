import importlib.util
import io
import json
import pathlib
import unittest
from email.message import Message

spec = importlib.util.spec_from_file_location("gateway", pathlib.Path(__file__).parents[1] / "api/acos-sql-customers.py")
gateway = importlib.util.module_from_spec(spec)
spec.loader.exec_module(gateway)
ENV = {"ACOS_SQL_GATEWAY_ENABLED": "true", "VERCEL_ENV": "production", "ACOS_SQL_WIF_PROVIDER": "//iam.googleapis.com/projects/373683427082/locations/global/workloadIdentityPools/acos-test/providers/vercel-test"}
HEADERS = {"Authorization": "Bearer firebase.test.token", "x-vercel-oidc-token": "vercel.test.token"}
PATH = "/api/acos-sql-customers?limit=25"

class MockResponse(io.BytesIO):
    status = 200

class MockOpener:
    def __init__(self):
        self.requests = []
    def open(self, request, timeout):
        self.requests.append(request)
        values = [{"access_token":"short-lived"}, {"token":"google.test.token"}, {"rows":[],"next":None}]
        return MockResponse(json.dumps(values[len(self.requests)-1]).encode())

class GatewayTests(unittest.TestCase):
    def test_disabled_and_preview_never_contact_cloud(self):
        for env in ({}, {**ENV, "VERCEL_ENV":"preview"}):
            opener = MockOpener()
            with self.assertRaises(gateway.GatewayError) as error:
                gateway.list_customers(PATH, HEADERS, env, opener)
            self.assertEqual(error.exception.status, 503)
            self.assertEqual(opener.requests, [])
    def test_rejects_bad_query_auth_and_origin(self):
        cases = [(PATH+"&limit=30", HEADERS, 400), (PATH+"&company=other", HEADERS, 400),
                 (PATH, {}, 401), (PATH, {**HEADERS, "Origin":"https://other.invalid"}, 403)]
        for path, headers, status in cases:
            opener = MockOpener()
            with self.assertRaises(gateway.GatewayError) as error:
                gateway.list_customers(path, headers, ENV, opener)
            self.assertEqual(error.exception.status, status)
            self.assertEqual(opener.requests, [])
    def test_invoke_fixed_target_with_separate_tokens(self):
        opener = MockOpener()
        self.assertEqual(gateway.list_customers(PATH, HEADERS, ENV, opener), {"rows":[],"next":None})
        sts, iam, run = opener.requests
        self.assertEqual(json.loads(sts.data)["subjectToken"], "vercel.test.token")
        self.assertEqual(json.loads(iam.data)["audience"], gateway.RUN_URL)
        self.assertEqual(run.full_url, gateway.RUN_URL+"/v1/customers?limit=25")
        self.assertEqual(run.get_method(), "GET")
        self.assertEqual(run.get_header("Authorization"), "Bearer firebase.test.token")
        self.assertEqual(run.get_header("X-serverless-authorization"), "Bearer google.test.token")
    def test_rejects_wrong_project_provider(self):
        with self.assertRaises(gateway.GatewayError) as error:
            gateway.list_customers(PATH, HEADERS, {**ENV, "ACOS_SQL_WIF_PROVIDER":"https://evil.invalid"}, MockOpener())
        self.assertEqual(error.exception.status, 503)
