"""Dados inventados. python -m unittest discover -s integrations/testes"""
import contextlib
import gzip
import io
import json
import os
import sys
import unittest
from datetime import date
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import envio  # noqa: E402
from getnet import extrato, robo  # noqa: E402
from ifood import conciliacao, financeiro  # noqa: E402


def linha(tipo, *campos):
    l = [" "] * 400
    l[0] = tipo
    for ini, texto in campos:
        l[ini - 1:ini - 1 + len(texto)] = texto
    assert len(l) == 400
    return "".join(l)


def rv(numero, produto, loja="LOJA1", dia="10012030", bruto=0, taxa=0, situacao="PF"):
    return linha("1", (2, loja.ljust(15)), (17, produto.ljust(2)), (22, "%09d" % numero), (31, dia), (85, "%012d" % bruto), (97, "%012d" % (bruto - taxa)), (121, "%012d" % taxa),
                 (169, situacao + "01"))


def cv(numero, nsu, dia, valor, situacao="C", parcelas=1, parcela=1, loja="LOJA1"):
    return linha("2", (2, loja.ljust(15)), (17, "%09d" % numero), (26, "%012d" % nsu), (38, dia), (46, "193000"), (71, "%012d" % valor),
                 (107, "%02d%02d" % (parcelas, parcela)), (131, "AUT%07d" % nsu), (144, situacao), (160, "TERM0001"), (168, "986"), (172, "+"))


def arquivo(ref, *meio, seq=1, total=None):
    l = [linha("0", (2, ref), (10, "060000"), (16, ref), (24, "CEADM100"), (81, "%09d" % seq)), *meio]
    return "\r\n".join(l + [linha("9", (2, "%09d" % (total or len(l) + 1)))]).encode("latin-1") + b"\r\n"


def dias(*arqs):
    return extrato.por_dia([extrato.ler(a) for a in arqs])


class Getnet(unittest.TestCase):
    def test_soma_por_forma_e_dia_da_venda(self):
        a = arquivo("10012030", rv(1, "SV"), cv(1, 1, "10012030", 1050), cv(1, 2, "10012030", 200, "X"), rv(2, "SE"), cv(2, 3, "10012030", 3000),
                    rv(3, "CE"), cv(3, 4, "10012030", 700))
        b = arquivo("11012030", rv(4, "SM"), cv(4, 5, "10012030", 25))  # venda da noite, processada no dia seguinte
        self.assertEqual(dias(a, b), ([{"d": "2030-01-10", "credito": 1075, "debito": 3000, "vale": 700}], {}))

    def test_dia_sem_o_arquivo_seguinte_espera(self):
        self.assertEqual(dias(arquivo("10012030", rv(1, "SV"), cv(1, 1, "10012030", 100))), ([], {"2030-01-10": "falta arquivo"}))

    def test_venda_repetida_conta_uma_vez_e_cancelada_sai(self):
        v = [rv(1, "SV"), cv(1, 1, "10012030", 100), cv(1, 2, "10012030", 900)]
        d, _ = dias(arquivo("10012030", *v), arquivo("11012030", *v), arquivo("12012030", cv(1, 2, "10012030", 900, "X")))
        self.assertEqual(d[0]["credito"], 100)

    def test_mesmo_nsu_em_outra_loja_nao_mistura(self):
        a = arquivo("10012030", rv(1, "SV"), cv(1, 1, "10012030", 100), rv(1, "SE", "LOJA2"), cv(1, 1, "10012030", 50, loja="LOJA2"))
        self.assertEqual(dias(a, arquivo("11012030"))[0], [{"d": "2030-01-10", "credito": 100, "debito": 50, "vale": 0}])

    def test_produto_desconhecido_ou_sem_resumo_nao_vira_valor(self):
        for codigo, meio in (("ZZ", [rv(1, "ZZ"), cv(1, 1, "10012030", 100)]), ("sem código", [cv(1, 1, "10012030", 100)])):
            self.assertEqual(dias(arquivo("10012030", *meio), arquivo("11012030")), ([], {"2030-01-10": "produto desconhecido: " + codigo}))

    def test_simula_cada_tipo_do_produto_novo_sem_gravar(self):
        arqs = [extrato.ler(arquivo("10012030", rv(1, "ZZ"), cv(1, 1, "10012030", 100))), extrato.ler(arquivo("11012030"))]
        saida = io.StringIO()
        with mock.patch.object(envio, "enviar", return_value={"iguais": 2}) as e, contextlib.redirect_stdout(saida):
            robo.testar_tipos(arqs)
        self.assertEqual([[c.args[1][0][t] for t in ("credito", "debito", "vale")] for c in e.call_args_list], [[100, 0, 0], [0, 100, 0], [0, 0, 100], [0, 0, 0]])
        self.assertTrue(all(c.kwargs == {"gravar": False} for c in e.call_args_list))
        self.assertIn("produto ZZ como debito: 2 batem, 0 diferentes", saida.getvalue())

    def test_taxa_do_lote_sem_contar_de_novo_no_pagamento(self):
        a = extrato.ler(arquivo("10012030", rv(1, "SE", bruto=10000, taxa=119)))
        b = extrato.ler(arquivo("11012030", rv(1, "SE", bruto=10000, taxa=119, situacao="PG"), rv(2, "SV", dia="11012030", bruto=5000, taxa=100)))
        self.assertEqual([(r.produto, r.bruto, r.liquido, r.taxa) for r in extrato.lotes([b, a])], [("SE", 10000, 9881, 119), ("SV", 5000, 4900, 100)])
        saida = io.StringIO()
        with contextlib.redirect_stdout(saida):
            robo.conferir_taxas([a, b])
        self.assertIn("Lotes vendidos: 2 | com taxa: 2 | bruto menos taxa = líquido: 2", saida.getvalue())

    def test_guarda_cada_arquivo_antes_de_baixar_o_proximo(self):
        a, b = arquivo("10012030"), arquivo("11012030")
        ordem, drive = [], {}

        def baixar():
            for c in (a, b, a):
                ordem.append("baixou")
                yield c

        def post(url, data, **k):
            q = json.loads(data)["arquivos"]
            ordem.append(q["fazer"])
            if q["fazer"] == "guardar":
                drive[q["nome"]] = q["conteudo"]
            return resp(200, {"ok": True, "nomes": [], "conteudos": [drive[n] for n in q.get("nomes", [])]})
        with mock.patch.dict(os.environ, {"ROBO_CHAVE": "x" * 40}), mock.patch.object(envio.requests, "post", side_effect=post), \
                mock.patch.object(robo, "baixar", baixar), contextlib.redirect_stdout(io.StringIO()):
            self.assertEqual(robo.buscar(), [a, b])
        self.assertEqual(ordem, ["listar"] + ["baixou", "guardar"] * 3 + ["ler"])
        self.assertEqual(sorted(n[:9] for n in drive), ["20300110-", "20300111-"])

    def test_sem_lugar_para_a_copia_nao_baixa(self):
        with mock.patch.dict(os.environ, {"ROBO_CHAVE": "x" * 40}), mock.patch.object(envio.time, "sleep"), \
                mock.patch.object(envio.requests, "post", return_value=resp(200, {"ok": False, "motivo": "erro"})), \
                mock.patch.object(robo, "baixar") as b, contextlib.redirect_stdout(io.StringIO()), self.assertRaises(SystemExit):
            robo.buscar()
        b.assert_not_called()

    def test_venda_antiga_repetida_no_pagamento(self):
        a = arquivo("10012030", rv(1, "ZZ"), cv(1, 1, "09012030", 100))
        self.assertEqual(dias(a, arquivo("11012030")), ([], {"2030-01-09": "venda anterior ao primeiro arquivo"}))

    def test_parcelado(self):
        todas = [cv(1, 1, "10012030", 100, parcelas=3, parcela=p) for p in (1, 2, 3)]
        self.assertEqual(dias(arquivo("10012030", rv(1, "SV"), *todas), arquivo("11012030"))[0][0]["credito"], 300)
        self.assertEqual(dias(arquivo("10012030", rv(1, "SV"), *todas[:2]), arquivo("11012030"))[1], {"2030-01-10": "faltam parcelas"})

    def test_arquivo_cortado_ou_de_outro_tipo(self):
        for ruim in (arquivo("10012030", total=9), b"0qualquer coisa", arquivo("10012030").replace(b"CEADM100", b"CEADM090"), arquivo("99992030")):
            with self.assertRaises(extrato.ArquivoInvalido):
                extrato.ler(ruim)

    def test_sem_digital_nao_conecta(self):
        with mock.patch.dict(os.environ, dict.fromkeys(("GETNET_HOST", "GETNET_PORTA", "GETNET_USUARIO", "GETNET_SENHA"), "1")), \
                mock.patch.object(robo, "DIGITAL", ""), mock.patch.object(robo.socket, "create_connection") as c, contextlib.redirect_stdout(io.StringIO()), self.assertRaises(SystemExit), \
                mock.patch.dict(sys.modules, {"paramiko": mock.Mock()}):
            list(robo.baixar())
        c.assert_not_called()


CAB = list(conciliacao.COLUNAS)


def lanc(tipo, desc, valor, pedido="2030-01-08T15:00:00Z", cai="2030-02-06", ini="2030-01-07", fim="2030-01-13", impacto="SIM"):
    return [tipo, desc, valor, pedido, cai, ini, fim, impacto]


def csv_(*linhas, sep=";"):
    return "\n".join(sep.join(l) for l in [CAB, *linhas]).encode()


HOJE = date(2030, 1, 20)


class IfoodLeitor(unittest.TestCase):
    def test_venda_menos_entrega_e_repasse(self):
        c = csv_(lanc("Entrada Financeira", "Entrada Financeira", "50.00"), lanc("Retenção", "Taxa entrega iFood", "-10.00"), lanc("Cobrança", "Comissão", "-8.05"),
                 lanc("Subsídio", "Promoção custeada pela loja", "-5.00", impacto="NÃO"))
        for x in (c, gzip.compress(c), c.replace(b";", b","), c.decode().encode("latin-1")):
            self.assertEqual(conciliacao.resumir(conciliacao.ler(x), HOJE), ([{"d": "2030-01-08", "ifood": 4000}],
                             [{"d": "2030-02-06", "ini": "2030-01-07", "fim": "2030-01-13", "esperado": 3195}]))

    def test_dia_em_sao_luis_virgula_e_hoje_fora(self):
        c = csv_(lanc("Entrada Financeira", "x", "1.010,50", "2030-01-09T02:59:00.123456Z"), lanc("Entrada Financeira", "x", "7", "2030-01-20T15:00:00Z"))
        self.assertEqual(conciliacao.resumir(conciliacao.ler(c), HOJE)[0], [{"d": "2030-01-08", "ifood": 101050}])

    def test_semana_aberta_ou_pela_metade_nao_vira_repasse(self):
        for ini, fim in (("2030-01-14", "2030-01-20"), ("2030-01-01", "2030-01-06")):
            self.assertEqual(conciliacao.resumir(conciliacao.ler(csv_(lanc("Entrada Financeira", "x", "9", ini=ini, fim=fim))), HOJE)[1], [])

    def test_formato_mudou(self):
        with self.assertRaises(conciliacao.ArquivoInvalido):
            conciliacao.ler(b"a;b\n1;2")


def resp(codigo, corpo=None, conteudo=None):
    r = mock.Mock(status_code=codigo, content=conteudo if conteudo is not None else b"{}")
    r.json.return_value = corpo or {}
    return r


class IfoodApi(unittest.TestCase):
    LINK = "https://arquivos.s3.amazonaws.com/a.csv.gz?assinatura=1"

    def api(self, *respostas):
        a = financeiro.Ifood("c", "s", "loja", dormir=lambda s: None)
        a.s = mock.Mock()
        a.s.post.return_value = resp(200, {"accessToken": "tok"})
        a.s.request.side_effect = list(respostas)
        return a

    def test_renova_token_espera_e_baixa_sem_mandar_o_token(self):
        a = self.api(resp(401), resp(429), resp(200, {"requestId": "r1"}), resp(200, {"status": "enqueue"}), resp(200, {"status": "processed", "downloadPath": self.LINK}))
        with mock.patch.object(financeiro.requests, "get", return_value=resp(200, conteudo=b"ok")) as g:
            self.assertEqual(a.arquivo("2030-01"), b"ok")
        self.assertEqual(a.s.post.call_count, 2)
        self.assertNotIn("headers", g.call_args.kwargs)

    def test_409_usa_o_pedido_que_ja_existe(self):
        a = self.api(resp(409, {"requestId": "r9"}), resp(200, {"status": "processed"}))
        self.assertIsNone(a.arquivo("2030-01"))
        self.assertTrue(a.s.request.call_args.args[1].endswith("/on-demand/r9"))

    def test_link_estranho_e_sem_permissao_param(self):
        for r in ([resp(200, {"requestId": "r"}), resp(200, {"downloadPath": "https://amazonaws.com.exemplo.net/x"})], [resp(403)]):
            with contextlib.redirect_stdout(io.StringIO()), self.assertRaises(SystemExit):
                self.api(*r).arquivo("2030-01")


class Envio(unittest.TestCase):
    def test_registro_publico_so_tem_contagem(self):
        saida = io.StringIO()
        with mock.patch.dict(os.environ, {"ROBO_CHAVE": "segredo-inventado"}), contextlib.redirect_stdout(saida), \
                mock.patch.object(envio.requests, "post", return_value=resp(200, {"ok": True, "gravados": 2, "outra": "LOJA 123,45"})) as p:
            envio.enviar("getnet", [{"d": "2030-01-10", "credito": 98765, "debito": 0, "vale": 0}])
        self.assertIn(b'"gravar": false', p.call_args.kwargs["data"])
        for proibido in ("segredo", "98765", "LOJA", "2030"):
            self.assertNotIn(proibido, saida.getvalue())


if __name__ == "__main__":
    unittest.main()
