"""Teste do DDA (PowerShell) contra um banco de mentira. Só roda onde houver pwsh (PWSH=caminho)."""
import json
import os
import shutil
import subprocess
import threading
import unittest
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

PWSH = os.environ.get("PWSH") or shutil.which("pwsh")
DDA = Path(__file__).resolve().parent.parent / "santander" / "dda.ps1"
HUB = "/management_payments_partners/v1/workspaces"
BOLETO = {"dueDate": "2027-01-05", "nominalValue": 2420.21, "beneficiary": {"name": "MATEUS"}}


class Banco(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def responder(self, cod, corpo=None):
        b = json.dumps(corpo).encode() if corpo is not None else b""
        self.send_response(cod)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(b)))
        self.end_headers()
        self.wfile.write(b)

    def do_POST(self):
        C, corpo = type(self), self.rfile.read(int(self.headers["Content-Length"]))
        if self.path.endswith("/token"):
            return self.responder(200, {"access_token": "tok"})
        assert self.path == HUB, self.path
        C.criadas.append(json.loads(corpo))
        if C.exige and not C.criadas[-1]["bankSlipPaymentsActive"]:
            return self.responder(400, {"_errorCode": "10", "_message": "flag", "conta": "NAO-MOSTRAR"})
        C.areas = [dict(C.criadas[-1], id="w1")]
        self.responder(201, C.areas[0])

    def do_DELETE(self):
        C = type(self)
        C.areas = [a for a in C.areas if not self.path.endswith("/" + a["id"])]
        self.responder(204)

    def do_GET(self):
        C, u = type(self), urlparse(self.path)
        if u.path == HUB:
            return self.responder(200, {"content": [{k: a[k] for k in ("id", "description")} for a in C.areas]})
        for a in C.areas:
            if u.path == HUB + "/" + a["id"]:
                return self.responder(200, a)
        assert u.path in (HUB + "/w1/authorized_direct_debits", HUB + "/w2/authorized_direct_debits"), u.path
        q = parse_qs(u.query)
        if q.get("titleOrigin") == [C.origem]:
            return self.responder(200, {"_content": [BOLETO]})
        if q.get("_PageNumber") == [C.pagina]:
            return self.responder(200, {"_content": [BOLETO]})
        self.responder(404, {"_errorCode": "30000", "_message": "404 NOT_FOUND", "_details": "Resource failed",
                             "_errors": [{"_code": "70805", "_message": "Boletos não encontrados"}]})


@unittest.skipUnless(PWSH, "sem pwsh")
class Dda(unittest.TestCase):
    def setUp(self):
        Banco.criadas, Banco.areas, Banco.exige, Banco.pagina, Banco.origem = [], [], False, "1", ""
        self.srv = HTTPServer(("127.0.0.1", 0), Banco)
        threading.Thread(target=self.srv.serve_forever, daemon=True).start()
        self.addCleanup(self.srv.server_close)
        self.addCleanup(self.srv.shutdown)

    def ps(self, resposta="", codigo="TestarDda"):
        pre = ("$env:DDA_SO_FUNCOES='1'; . '%s'; function Start-Sleep {}; function Test-Path { $true }; function Abrir($x) { $x }\n"
               "function Read-Host { '%s' }; function Remove-Item {}; function Pasta { '/tmp' }\n"
               "function ContaDaLoja { @{ branch = '0001'; number = '000010331607' } }\n"
               "$k = [Security.Cryptography.RSA]::Create(2048)\n"
               "$cert = [Security.Cryptography.X509Certificates.CertificateRequest]::new('CN=L', $k, 'SHA256', [Security.Cryptography.RSASignaturePadding]::Pkcs1).CreateSelfSigned([DateTimeOffset]::Now, [DateTimeOffset]::Now.AddDays(1))\n"
               "function Acesso { Conectar 'http://127.0.0.1:%d' @{ id = 'i'; segredo = 's' } $cert }\n"
               "try { %s } catch { \"FALHOU: $($_.Exception.Message)\" }" % (DDA, resposta, self.srv.server_port, codigo))
        r = subprocess.run([PWSH, "-NoProfile", "-NonInteractive", "-Command", pre], capture_output=True, text=True, timeout=60,
                           env={**os.environ, "DOTNET_SYSTEM_GLOBALIZATION_INVARIANT": "1"})
        return r.stdout + r.stderr

    def test_so_consulta(self):
        for Banco.pagina in ("1", "0"):
            s = self.ps()
            self.assertIn("05/01    2.420,21  MATEUS", s)
            self.assertIn("chave: desligado", s)
        self.assertEqual(len(Banco.criadas), 1)  # a segunda vez usa a mesma área
        self.assertEqual([k for k, v in Banco.criadas[0].items() if v is True], ["bankSlipAvailableActive"])

    def test_sem_boletos(self):
        Banco.pagina = "nenhuma"
        s = self.ps()
        self.assertIn("nenhum boleto encontrado", s)
        self.assertIn("Parei aqui", s)
        self.assertEqual([a["bankSlipPaymentsActive"] for a in Banco.areas], [False])
        s = self.ps("sim")
        self.assertIn("Boletos em aberto: 0", s)
        self.assertIn("não achou boletos", s)
        self.assertIn("chave: LIGADO", s)
        self.assertNotIn("Digite", self.ps())  # já ligado: não pergunta de novo
        self.assertEqual(len(Banco.criadas), 2)

    def test_diagnostico_acha_por_outro_filtro(self):
        Banco.pagina, Banco.origem = "nenhuma", "OWN"
        s = self.ps("sim")
        self.assertIn("30 dias, sem filtro: erro (código 404)", s)
        self.assertIn("30 dias, origem própria: 1 boletos", s)
        self.assertNotIn("sem datas", s)
        self.assertIn("05/01    2.420,21  MATEUS", s)

    def test_pagamento_so_com_sim(self):
        Banco.exige = True
        s = self.ps()
        self.assertIn("Parei aqui", s)
        self.assertNotIn("NAO-MOSTRAR", s)
        self.assertEqual(len(Banco.criadas), 1)
        s = self.ps("sim")
        self.assertIn("MATEUS", s)
        self.assertIn("chave: LIGADO", s)
        self.assertEqual({k for k, v in Banco.criadas[-1].items() if v is True}, {"bankSlipAvailableActive", "bankSlipPaymentsActive"})

    def test_olhar_nao_muda_nada(self):
        Banco.pagina = "nenhuma"
        Banco.areas = [{"id": i, "description": "Meu Crepe DDA", "bankSlipPaymentsActive": f} for i, f in (("w1", True), ("w2", False))]
        s = self.ps("SIM", "Olhar")
        self.assertIn("Áreas 'Meu Crepe DDA': 2", s)
        self.assertEqual(s.count("sem datas: erro"), 2)
        self.assertEqual((Banco.criadas, len(Banco.areas)), ([], 2))

    def test_limpar_deixa_uma_so_de_consulta(self):
        Banco.areas = [{"id": i, "description": d, "bankSlipPaymentsActive": f} for i, d, f in (
            ("w1", "Meu Crepe DDA", True), ("w2", "Meu Crepe DDA", False), ("w3", "Meu Crepe DDA", False), ("w4", "outra", True))]
        self.assertIn("Ficaram 1 áreas. Com pagamento de boletos ligado: 0", self.ps(codigo="Limpar"))
        self.assertEqual([a["id"] for a in Banco.areas], ["w2", "w4"])
        Banco.areas = [{"id": "w1", "description": "Meu Crepe DDA", "bankSlipPaymentsActive": True}]
        self.assertIn("FALHOU: não achei uma área só de consulta", self.ps(codigo="Limpar"))
        self.assertEqual(len(Banco.areas), 1)

    def test_desfazer(self):
        Banco.areas = [{"id": "w1", "description": "Meu Crepe DDA"}, {"id": "outra", "description": "x"}]
        self.assertIn("Áreas apagadas no banco: 1", self.ps(codigo="Desfazer"))
        self.assertIn("FALHOU: não achei nenhuma área", self.ps(codigo="Desfazer"))


if __name__ == "__main__":
    unittest.main()
