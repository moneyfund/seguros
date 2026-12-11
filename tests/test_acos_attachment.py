import io
import importlib.util
import pathlib
import unittest
import urllib.error

spec = importlib.util.spec_from_file_location("acos_attachment", pathlib.Path(__file__).resolve().parents[1] / "api" / "acos-attachment.py")
relay = importlib.util.module_from_spec(spec)
spec.loader.exec_module(relay)
TOKEN = "aaa.bbb.ccc"
AUTH = "Bearer " + TOKEN
INPUT = {"requestId":"old-request", "name":"front-123.jpg", "offset":0}

class Response(io.BytesIO):
    def __init__(self, body, status=200, **headers):
        super().__init__(body)
        self.status, self.headers = status, headers

class Opener:
    def __init__(self, response):
        self.response = response
        self.request = None
    def open(self, req, timeout):
        self.request = req
        if isinstance(self.response, Exception):
            raise self.response
        return self.response

class AttachmentRelayTests(unittest.TestCase):
    def test_private_read_uses_caller_token_and_fixed_bucket(self):
        opener = Opener(Response(b"photo", **{"Content-Type":"image/jpeg", "Content-Length":"5"}))
        data, total, kind = relay.read_chunk(INPUT, AUTH, opener)
        self.assertEqual((data,total,kind),(b"photo",5,"image/jpeg"))
        self.assertEqual(opener.request.get_header("Authorization"), "Firebase " + TOKEN)
        self.assertIn("companies%2Fmain%2FenterpriseTrial%2Fold-request%2Ffront-123.jpg?alt=media",opener.request.full_url)
        self.assertNotIn(TOKEN,opener.request.full_url)
    def test_denies_missing_credentials_and_traversal_before_upstream(self):
        for data,auth,status in [(INPUT,"",401),({**INPUT,"name":"../secret.jpg"},AUTH,400),({**INPUT,"requestId":"a/b"},AUTH,400),({**INPUT,"offset":1},AUTH,400),({**INPUT,"bucket":"evil"},AUTH,400)]:
            opener=Opener(None)
            with self.assertRaises(relay.RelayError) as err:
                relay.read_chunk(data,auth,opener)
            self.assertEqual(err.exception.status,status)
            self.assertIsNone(opener.request)
    def test_preserves_storage_denials_and_missing_files(self):
        for code in [401,403,404]:
            with self.assertRaises(relay.RelayError) as err:
                relay.read_chunk(INPUT,AUTH,Opener(urllib.error.HTTPError("https://example.invalid",code,"test",{},None)))
            self.assertEqual(err.exception.status,code)
    def test_range_chunks_and_non_range_fallback(self):
        body=b"x"*relay.CHUNK
        total=len(body)+4
        partial=Response(body,206,**{"Content-Type":"application/pdf","Content-Range":f"bytes 0-{len(body)-1}/{total}"})
        self.assertEqual(relay.read_chunk(INPUT,AUTH,Opener(partial)),(body,total,"application/pdf"))
        data=relay.read_chunk({**INPUT,"offset":relay.CHUNK},AUTH,Opener(Response(body+b"last",**{"Content-Type":"application/pdf"})))
        self.assertEqual(data,(b"last",total,"application/pdf"))
    def test_rejects_oversized_incomplete_and_unexpected_types(self):
        for response,code in [(Response(b"x",206,**{"Content-Type":"image/jpeg","Content-Range":f"bytes 0-0/{relay.MAX_FILE+1}"}),413),(Response(b"x",**{"Content-Type":"image/jpeg","Content-Length":"3"}),502),(Response(b"x",**{"Content-Type":"text/html"}),422)]:
            with self.assertRaises(relay.RelayError) as err:
                relay.read_chunk(INPUT,AUTH,Opener(response))
            self.assertEqual(err.exception.status,code)
    def test_redirect_is_never_followed(self):
        self.assertIsNone(relay.NoRedirect().redirect_request(None,None,302,"",{},"https://evil.invalid"))
