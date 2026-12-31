"""Robô do Santander (PowerShell) contra um banco de mentira. Só roda onde houver pwsh (PWSH=caminho)."""
import hashlib
import json
import os
import shutil
import subprocess
import tempfile
import threading
import unittest
from datetime import date, timedelta
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

PWSH = os.environ.get("PWSH") or shutil.which("pwsh")
ROBO = Path(__file__).resolve().parent.parent / "santander" / "robo.ps1"


def mov(i, tipo="CREDITO", valor=10.25, dia="2026-01-02"):
    return {"transactionId": str(i), "creditDebitType": tipo, "transactionName": "TESTE", "amount": valor, "transactionDate": dia}


class Banco(BaseHTTPRequestHandler):
    pedidos, movs, dobrado, falhas, fixo = [], [], False, 0, False
    v1 = troca = False
    por_banco, envios = None, []

    def log_message(self, *a):
        pass

    def responder(self, cod, corpo):
        b = json.dumps(corpo).encode()
        self.send_response(cod)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(b)))
        self.end_headers()
        self.wfile.write(b)

    def do_POST(self):
        if self.path == "/exec":
            type(self).recebido = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
            self.envios.append(self.recebido)
            return self.responder(200, {"ok": True, "gravados": 2, "iguais": 0, "manuais": 0, "semLinha": 0, "naoFecha": 1,
                                        "avisos": [{"d": "x", "forma": "Débito", "de": "a", "ate": "b", "caiu": 1, "esperado": 2}]})
        f = parse_qs(self.rfile.read(int(self.headers["Content-Length"])).decode())
        ok = f == {"client_id": ["id&1"], "client_secret": ["s+=2"], "grant_type": ["client_credentials"]}
        self.responder(200 if ok else 401, {"access_token": "tok"} if ok else {"segredo": "NAO-MOSTRAR"})

    def do_GET(self):
        u, C = urlparse(self.path), type(self)
        q = {k: v[0] for k, v in parse_qs(u.query).items()}
        C.pedidos.append((u.path, q))
        if self.headers["Authorization"] != "Bearer tok" or self.headers["X-Application-Key"] != "id&1":
            return self.responder(401, {})
        if C.falhas:
            C.falhas -= 1
            return self.responder(503, {})
        if C.v1:
            if "/v1/banks/9" not in u.path or u.path.endswith("/statements"):
                return self.responder(404, {})
            if "/statements/0001.000010331607" in u.path:
                assert {"initialDate", "finalDate"} <= set(q)
                p = int(q["_offset"])
                return self.responder(200, {"_pageable": {"totalPages": "2"}, "_content": C.movs[p - 1:p]})
        elif "/v1/" in u.path:
            return self.responder(404, {})
        if not C.v1 and not u.path.endswith("/accounts") and ("/banks/banks/" in u.path) != C.dobrado:
            return self.responder(404, {})
        if u.path.endswith("/statements"):
            l = [m for m in (C.por_banco[u.path.split("/")[-2]] if C.por_banco else C.movs) if q["dateInitial"] <= m["transactionDate"] <= q["dateFinal"]]
            p = int(q["_offset"])
            if C.troca and p == 2:
                l = l[:50] + l[49:-1]
            return self.responder(200, {"_pageable": {"_moreElements": C.fixo or len(l) > p * 50}, "_content": l if C.fixo else l[(p - 1) * 50:p * 50]})
        self.responder(200, {"_pageable": {"_moreElements": False}, "_content": [{"branchCode": "1", "number": "10331607", "accountId": "x"}], "availableAmount": 500.1})


@unittest.skipUnless(PWSH, "sem pwsh")
class Santander(unittest.TestCase):
    def setUp(self):
        Banco.pedidos, Banco.movs, Banco.dobrado, Banco.falhas, Banco.fixo = [], [], False, 0, False
        Banco.v1 = False
        self.srv = HTTPServer(("127.0.0.1", 0), Banco)
        threading.Thread(target=self.srv.serve_forever, daemon=True).start()
        self.addCleanup(self.srv.server_close)
        self.addCleanup(self.srv.shutdown)

    def ps(self, codigo, segredo="s+=2", amb="producao"):
        pre = ("$env:ROBO_SANTANDER_SO_FUNCOES='1'; . '%s' testar\n"
               "function Abrir($x) { $x }; function Start-Sleep {}\n"
               "$k = [Security.Cryptography.RSA]::Create(2048)\n"
               "$cert = [Security.Cryptography.X509Certificates.CertificateRequest]::new('CN=LOJA:59000000000164', $k, 'SHA256', [Security.Cryptography.RSASignaturePadding]::Pkcs1).CreateSelfSigned([DateTimeOffset]::Now, [DateTimeOffset]::Now.AddDays(1))\n"
               "$Ambiente = '%s'\n"
               "try { $c = Conectar 'http://127.0.0.1:%d' @{ id = 'id&1'; segredo = '%s' } $cert\n%s\n} catch { \"FALHOU: $($_.Exception.Message)\" }"
               % (ROBO, amb, self.srv.server_port, segredo, codigo))
        r = subprocess.run([PWSH, "-NoProfile", "-NonInteractive", "-Command", pre], capture_output=True, text=True, timeout=60,
                           env={**os.environ, "DOTNET_SYSTEM_GLOBALIZATION_INVARIANT": "1"})
        return (r.stdout + r.stderr).strip()

    EXTRATO = "$m = Extrato $c '0001' '000010331607' ([datetime]'2026-01-01') ([datetime]'%s'); \"$($m.Count) $(($m | ForEach-Object { $_.centavos } | Measure-Object -Sum).Sum)\""

    def test_extrato_com_paginas_e_periodos(self):
        Banco.movs = [mov(i) for i in range(120)] + [mov("d", "DEBITO", 0.1, "2026-03-31"), mov("e", "DEBITO", 1234.56, "2026-12-31")]
        self.assertEqual(self.ps(self.EXTRATO % "2026-12-31"), "122 %d" % (120 * 1025 - 10 - 123456))
        p = [q for c, q in Banco.pedidos if c.endswith("/statements") and q["_offset"] == "1"]
        self.assertEqual(p[0]["dateInitial"], "2026-01-01")
        self.assertEqual(p[-1]["dateFinal"], "2026-12-31")
        self.assertEqual(len(p), 5)

    def test_outro_caminho_e_vazio(self):
        Banco.dobrado = True
        Banco.movs = [mov(1)]
        self.assertEqual(self.ps(self.EXTRATO % "2026-01-05"), "1 1025")
        Banco.movs = []
        self.assertTrue(self.ps(self.EXTRATO % "2026-01-05").startswith("0"))

    def test_repete_falha_passageira(self):
        Banco.falhas, Banco.movs = 2, [mov(1)]
        self.assertEqual(self.ps(self.EXTRATO % "2026-01-05"), "1 1025")

    def test_duvida_para_tudo(self):
        for m in (mov(1, "OUTRO"), mov(1, valor="1,5"), mov(1, valor=1.234)):
            Banco.movs = [m]
            self.assertIn("FALHOU", self.ps(self.EXTRATO % "2026-01-05"))

    def test_recusa_nao_mostra_resposta(self):
        s = self.ps("'x'", segredo="errado")
        self.assertIn("código 401", s)
        self.assertNotIn("NAO-MOSTRAR", s)
        self.assertNotIn("errado", s)

    def test_pagina_repetida(self):
        Banco.fixo, Banco.movs = True, [mov(1)]
        self.assertEqual(self.ps(self.EXTRATO % "2026-01-05", amb="sandbox"), "1 1025")
        self.assertIn("repetida", self.ps(self.EXTRATO % "2026-01-05"))

    def test_sandbox_v1(self):
        Banco.v1 = True
        Banco.movs = [{"creditDebitType": "DEBITO", "transactionName": "A", "amount": "-0.1", "transactionDate": "05/01/2026"},
                      {"creditDebitType": "CREDITO", "transactionName": "B", "amount": "2.5", "transactionDate": "06-01-2026"}]
        s = self.ps("$k = Contas $c; \"contas $($k.Count)\"; " + self.EXTRATO % "2026-01-10" + "; ($m | ForEach-Object { $_.dia }) -join ' '", amb="sandbox")
        self.assertIn("Versão da API: v1", s)
        self.assertIn("contas 1", s)
        self.assertIn("2 240", s)
        self.assertIn("2026-01-05 2026-01-06", s)

    def test_conferir_mostra_e_testar_so_conta(self):
        hoje = date.today().isoformat()
        Banco.movs = [mov(1, "DEBITO", 1234.5, hoje)]
        pre = ("function ArquivoConfig { '%s' }; function Certificados { @($cert) }; $HOSTS[$Ambiente] = $c.Base; $Dias = 5\n"
               "@{ certificado = $cert.Thumbprint; id = 'id&1'; segredo = 's+=2' } | ConvertTo-Json | Set-Content (ArquivoConfig)\n")
        with tempfile.TemporaryDirectory() as d:
            pre = pre % (Path(d) / "c.json")
            s = self.ps(pre + "Testar $true")
            self.assertIn("-1.234,50", s)
            self.assertIn("Lançamentos lidos (5 dias): 1", s)
            self.assertNotIn("1.234,50", self.ps(pre + "Testar $false"))
            s = self.ps(pre + "Procurar", amb="sandbox")
            self.assertIn("v2 banks contas: OK", s)
            self.assertIn("v2 banks extrato: OK", s)
            self.assertIn("v2 banks/banks extrato: erro (código 404)", s)
            self.assertIn("Fim da busca", s)
            self.assertIn("só para o Sandbox", self.ps(pre + "Procurar"))

    def test_enviar(self):
        def dia(n):
            return (date.today() - timedelta(days=n)).isoformat()

        def m(nome, valor, n, tipo="CREDITO"):
            return {**mov(f"{nome} {valor}", tipo, valor, dia(n)), "transactionName": nome}
        Banco.movs = [m("ANTECIPACAO GETNET", 100.1, 2), m("ANTECIPACAO CREDENCIADORA", 5, 2), m("PAGAMENTO CARTAO DE DEBITO", 20, 2), m("PAGAMENTO CARTAO DE DEBITO", 30, 2),
                      m("PIX RECEBIDO", 7, 2), m("COMPRA CARTAO DEB", 9, 2, "DEBITO"), m("ANTECIPACAO GETNET", 50, 0), m("PAGAMENTO CARTAO DE DEBITO", 1, 1)]
        pre = ("function Pasta { '%s' }; function Certificados { @($cert) }; $HOSTS[$Ambiente] = $c.Base; $PLANILHA = $c.Base + '/exec'; $Dias = 5\n"
               "@{ certificado = $cert.Thumbprint; id = 'id&1'; segredo = 's+=2' } | ConvertTo-Json | Set-Content (ArquivoConfig $Ambiente)\n"
               "function Abrir($x) { if ($x.Length -lt 20) { $x } else { (New-Object Net.NetworkCredential('', (ConvertTo-SecureString $x))).Password } }\n")
        with tempfile.TemporaryDirectory() as d:
            pre = pre % d
            self.assertIn("falta criar a chave", self.ps(pre + "Enviar $false"))
            a, b = self.ps(pre + "Chave"), self.ps(pre + "Chave")
            self.assertRegex(a, r"^Resumo da chave: [0-9a-f]{64}$")
            self.assertEqual(a, b)
            s = self.ps(pre + "Enviar $true")
            self.assertIn("Gravados: 2", s)
            self.assertIn("Conferir Débito", s)
            r = Banco.recebido
            self.assertEqual(hashlib.sha256(r["chave"].encode()).hexdigest(), a[-64:])
            self.assertNotIn(r["chave"], s)
            self.assertEqual(r["dados"], {"fonte": "santander", "gravar": True, "dias": [
                {"d": dia(2), "credito": 10010, "debito": 5500}, {"d": dia(1), "credito": 0, "debito": 100}]})
            Banco.movs = Banco.movs[-1:]  # um dia só continua sendo lista
            self.assertIn("Nada foi gravado", self.ps(pre + "Enviar $false"))
            self.assertEqual(len(Banco.recebido["dados"]["dias"]), 1)
            self.assertIs(Banco.recebido["dados"]["gravar"], False)
            Banco.movs = [m("CREDITO CARTAO NOVO", 1, 1)]
            self.assertIn("nome novo", self.ps(pre + "Enviar $true"))
            self.assertIn("só a Produção", self.ps(pre + "Enviar $true", amb="sandbox"))

    def test_c6_pelo_codigo_da_conta(self):
        hoje = date.today().isoformat()
        x = {**mov(1, valor=30.5, dia=hoje), "type": "PIX", "transactionName": "FULANO", "partieCnpjCpf": "123"}
        Banco.movs = [x, {**x, "transactionId": "2", "amount": 1000, "partieCnpjCpf": "59.000.000/0001-64"}, {**x, "transactionId": "3", "amount": 12, "creditDebitType": "DEBITO"}, {**x, "transactionId": "4", "amount": 4, "type": "TED"}]
        s = self.ps("function Acesso { $c }; function Contas { , @([pscustomobject]@{ branchCode = '1'; number = '2'; accountId = 'ab-c'; companyCnpj = '31872495000172' }) }; $De = 'c6'; Testar $true")
        self.assertIn("Pix de clientes 30,50 (1) | da própria empresa 1.000,00 | outras entradas 4,00 | saídas -12,00", s)
        self.assertIn("PIX entrada 2", s)
        self.assertNotIn("FULANO", s)
        self.assertTrue(any(c.endswith("/balances/ab-c") for c, _ in Banco.pedidos))
        q = [q for c, q in Banco.pedidos if c.endswith("/statements")][0]
        self.assertEqual(q["account_id"], "ab-c")
        self.assertNotIn("branch_code", q)

    def test_pagamentos_c6(self):
        hoje = date.today().isoformat()
        x = {**mov(1, "DEBITO", 20.5, hoje), "type": "BOLETO", "transactionName": "FORNECEDOR  X", "partieCnpjCpf": "11222333000144", "partiePersonType": "PESSOA_JURIDICA"}
        Banco.movs = [x, {**x, "transactionId": "2", "type": "PIX", "transactionName": "FULANO", "partieCnpjCpf": "", "partiePersonType": "PESSOA_NATURAL"},
                      {**x, "transactionId": "3", "partieCnpjCpf": "59000000000164"}, {**x, "transactionId": "4", "creditDebitType": "CREDITO"}]
        s = self.ps("function Acesso { $c }; function LerChave { 'k' }; function Contas { , @([pscustomobject]@{ accountId = 'ab-c' }) }; $De = 'c6'; $PLANILHA = $c.Base + '/exec'; Enviar $false")
        self.assertIn("Nada foi gravado", s)
        d = Banco.recebido["dados"]
        self.assertEqual([(q["v"], q["tipo"], q["pf"], q["nome"]) for q in d["saidas"]], [(2050, "BOLETO", False, "FORNECEDOR X"), (2050, "PIX", True, "")])
        self.assertRegex(d["saidas"][0]["id"], "^[0-9a-f]{16}$")
        self.assertNotIn("FULANO", s)
        self.assertIn("pode ser agendada", self.ps("Agendar", amb="sandbox"))

    def test_repetidos_entre_paginas(self):
        dois = [mov(i) for i in range(30)] + [mov(100 + i, dia="2026-01-03") for i in range(30)]
        Banco.movs, Banco.troca = dois, True
        self.addCleanup(setattr, Banco, "troca", False)
        self.assertEqual(self.ps(self.EXTRATO % "2026-01-05"), "60 %d" % (60 * 1025))
        Banco.pedidos = []
        self.assertEqual(self.ps(self.EXTRATO.replace("'%s')", "'%s') 'conta'") % "2026-01-05"), "60 %d" % (60 * 1025))
        self.assertEqual(len([q for c, q in Banco.pedidos if c.endswith("/statements")]), 5)
        Banco.movs = [mov(i) for i in range(60)]
        self.assertIn("repetiu", self.ps(self.EXTRATO % "2026-01-05"))

    def test_acentos(self):
        s = self.ps("$l1 = [Text.Encoding]::GetEncoding(28591); foreach ($t in 'ITAÚ', 'JOÃO', 'SA') { (Acentos $t) -ceq $t; (Acentos ($l1.GetString([Text.Encoding]::UTF8.GetBytes($t)))) -ceq $t }")
        self.assertEqual(s.split(), ["True"] * 6)

    def test_tudo(self):
        hoje, ontem = date.today().isoformat(), (date.today() - timedelta(days=1)).isoformat()
        cnpj = "59000000000164"
        santander = [{**mov("a", valor=100, dia=ontem), "transactionName": "ANTECIPACAO GETNET"}, {**mov("b", valor=30, dia=hoje), "transactionName": "PAGAMENTO CARTAO DE DEBITO"},
                     {**mov("c", "DEBITO", 50, hoje), "transactionName": "APLICACAO CONTAMAX"}]
        c6 = [{**mov("d", "DEBITO", 20, ontem), "type": "BOLETO"}, {**mov("e", "DEBITO", 5.5, hoje), "type": "BOLETO"}, {**mov("f", valor=8, dia=hoje), "type": "PIX", "partieCnpjCpf": "123"},
              {**mov("g", valor=40, dia=hoje), "type": "PIX", "partieCnpjCpf": cnpj}]
        Banco.por_banco = {"90400888000142": santander, "31872495000172": c6}
        self.addCleanup(setattr, Banco, "por_banco", None)
        with tempfile.TemporaryDirectory() as d:
            pre = ("function Pasta { '%s' }; function Acesso { $c }; function LerChave { 'k' }; function Agora { (Get-Date).Date.AddHours(%s) }; $De = '%s'; $PLANILHA = $c.Base + '/exec'; Enviar $%s")

            def rodar(hora, de="tudo", gravar="true"):
                Banco.pedidos, Banco.envios = [], []
                return self.ps(pre % (d, hora, de, gravar)), {e["dados"]["fonte"]: e["dados"] for e in Banco.envios}
            s, e = rodar(9, gravar="false")
            self.assertEqual(set(e), {"santander", "c6", "saldos"}, s)
            self.assertFalse(os.path.exists(d + "/ultimo-c6.txt"))
            s, e = rodar(9)
            self.assertEqual(e["saldos"], {"fonte": "saldos", "gravar": True, "dia": ontem, "santander": 47010, "c6": 46560}, s)  # 500,10 - 30; 500,10 + 5,50 - 40
            self.assertEqual([x["v"] for x in e["c6"]["saidas"]], [550, 2000][::-1] if e["c6"]["saidas"][0]["v"] == 2000 else [550, 2000])
            s, e = rodar(9)
            self.assertEqual(len([c for c, _ in Banco.pedidos if "31872495000172" in c]), 5, "consultas ao C6 no dia a dia")
            s, e = rodar(12)
            self.assertEqual((set(e), "pulei" in s), ({"santander", "c6"}, True), s)
            self.assertIn("loja fechada", rodar(12, "saldos")[0])
            Banco.por_banco["90400888000142"] = [{**mov("z", dia=ontem), "transactionName": "CREDITO CARTAO NOVO"}]
            s, e = rodar(9)
            self.assertEqual(set(e), {"c6", "saldos"}, "uma parte que falha não impede as outras")
            self.assertIn("ERRO: cartões", s)


if __name__ == "__main__":
    unittest.main()
