# -*- coding: utf-8 -*-
"""Regressão permanente de segurança do ndvi-proxy.py (AE-12, AE-13, AE-14)."""
import http.server
import importlib.util
import json
import math
import os
import threading
import unittest
import urllib.error
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
spec = importlib.util.spec_from_file_location("ndvi_proxy", os.path.join(ROOT, "ndvi-proxy.py"))
proxy = importlib.util.module_from_spec(spec)
spec.loader.exec_module(proxy)


class _RedirectHandler(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        if self.path == "/redirect":
            self.send_response(302)
            self.send_header("Location", "http://127.0.0.1:%d/secret" % self.server.server_port)
            self.end_headers()
            return
        if self.path == "/big":
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.end_headers()
            self.wfile.write(b"a" * (proxy._MAX_BYTES_TEXTO + 1024))
            return
        if self.path == "/secret":
            self.server.hit_secret = True
            self.send_response(200)
            self.end_headers()
            self.wfile.write(b"SECRET")
            return
        self.send_response(200)
        self.end_headers()
        self.wfile.write(b'{"ok":true}')

    def log_message(self, fmt, *args):
        pass


class _RespSemLimite:
    def read(self):
        return b"ok"


class TestProxySeguranca(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.srv = http.server.HTTPServer(("127.0.0.1", 0), _RedirectHandler)
        cls.srv.hit_secret = False
        cls.port = cls.srv.server_port
        cls.t = threading.Thread(target=cls.srv.serve_forever, daemon=True)
        cls.t.start()

    @classmethod
    def tearDownClass(cls):
        cls.srv.shutdown()
        cls.srv.server_close()

    def test_ae12_nao_segue_redirect(self):
        self.__class__.srv.hit_secret = False
        req = urllib.request.Request("http://127.0.0.1:%d/redirect" % self.port)
        with self.assertRaises(urllib.error.HTTPError) as ctx:
            proxy._abrir_upstream(req, timeout=5)
        self.assertEqual(ctx.exception.code, 302)
        self.assertFalse(self.__class__.srv.hit_secret, "redirect não deve ser seguido")

    def test_ae13_limita_bytes_upstream(self):
        req = urllib.request.Request("http://127.0.0.1:%d/big" % self.port)
        with proxy._abrir_upstream(req, timeout=5) as r:
            with self.assertRaises(RuntimeError) as ctx:
                proxy._ler_limitado(r, proxy._MAX_BYTES_TEXTO)
        self.assertTrue(str(ctx.exception).startswith("UPSTREAM:"))

    def test_ae13_compat_mock_sem_arg(self):
        self.assertEqual(proxy._ler_limitado(_RespSemLimite(), 10), b"ok")

    def test_ae14_solo_propriedades_valida_coordenadas(self):
        chamadas = []
        orig = proxy._sg_valor
        proxy._sg_valor = lambda *a, **k: (chamadas.append(a), None)[1]
        try:
            invalidos = [
                (None, -47.0),
                (-22.0, None),
                (True, -47.0),
                (-22.0, False),
                (float("nan"), -47.0),
                (-22.0, float("inf")),
                (float("-inf"), -47.0),
                (91.0, -47.0),
                (-91.0, -47.0),
                (-22.0, 181.0),
                (-22.0, -181.0),
                ("abc", -47.0),
            ]
            for lat, lng in invalidos:
                with self.assertRaises(RuntimeError) as ctx:
                    proxy.do_solo_propriedades(lat, lng)
                self.assertTrue(str(ctx.exception).startswith("SOLO:"), (lat, lng, str(ctx.exception)))
            self.assertEqual(chamadas, [], "não pode disparar chamadas WMS para coordenadas inválidas")
        finally:
            proxy._sg_valor = orig

    def test_sem_urlopen_direto_fora_helper(self):
        with open(os.path.join(ROOT, "ndvi-proxy.py"), encoding="utf-8") as f:
            src = f.read()
        linhas = [l.strip() for l in src.splitlines() if "urllib.request.urlopen(" in l]
        self.assertEqual(linhas, ["return urllib.request.urlopen(req, timeout=timeout)"])


if __name__ == "__main__":
    unittest.main()
