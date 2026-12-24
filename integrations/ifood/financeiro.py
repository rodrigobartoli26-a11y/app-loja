"""Robô do iFood: pede o arquivo de conciliação do mês anterior e do atual (Financial API v3) e manda para a Conferência.

Só lê no iFood. O registro é público: só contagens. Sem --gravar, só simula.
Uso: python integrations/ifood/financeiro.py [--gravar] [--arquivo ARQ ...]   (--arquivo lê o Excel do Portal do Parceiro, sem API)
IFOOD_TESTE=1 manda o cabeçalho de homologação (dados de teste): nesse modo nunca grava.
"""
import argparse
import os
import sys
import time
from datetime import datetime, timedelta
from pathlib import Path
from urllib.parse import urlsplit

import requests

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import envio  # noqa: E402
from ifood import conciliacao  # noqa: E402

API = "https://merchant-api.ifood.com.br"
ESPERAS = (5, 10, 20, 40, 60, 60, 60, 60)  # segundos entre uma consulta e outra
MAX_BYTES = 50_000_000


class Ifood:
    def __init__(self, cliente, segredo, loja, teste=False, dormir=time.sleep):
        self.dados, self.dormir, self.s = {"grantType": "client_credentials", "clientId": cliente, "clientSecret": segredo}, dormir, requests.Session()
        self.base = "%s/financial/v3.0/merchants/%s/reconciliation/on-demand" % (API, loja)
        self.extra = {"x-request-homologation": "true"} if teste else {}
        self.token = None

    def _entrar(self):
        r = self.s.post(API + "/authentication/v1.0/oauth/token", data=self.dados, timeout=30)
        if r.status_code in (400, 401, 403):
            envio.parar("o iFood recusou a credencial (código %d)." % r.status_code)
        r.raise_for_status()
        self.token = r.json()["accessToken"]

    def _pedir(self, metodo, url, **k):
        renovou = False
        for espera in (*ESPERAS[:4], None):
            if not self.token:
                self._entrar()
            r = self.s.request(metodo, url, headers={"Authorization": "Bearer " + self.token, **self.extra}, timeout=60, **k)
            if r.status_code == 401 and not renovou:
                self.token, renovou = None, True
                continue
            if (r.status_code == 429 or r.status_code >= 500) and espera:
                self.dormir(espera)
                continue
            return r
        return r

    def arquivo(self, mes):
        """Conteúdo do arquivo do mês (AAAA-MM), ou None se o iFood não tiver lançamentos."""
        r = self._pedir("POST", self.base, json={"competence": mes})
        if r.status_code == 403:
            envio.parar("sem permissão para a loja. Falta a homologação ou a aprovação no Portal do Parceiro.")
        corpo = r.json() if r.content else {}
        pedido = corpo.get("requestId") if r.status_code in (200, 201, 202, 409) else None  # 409: já existe um pedido recente
        if not pedido:
            envio.parar("o iFood não aceitou o pedido do arquivo (código %d). Tente de novo mais tarde." % r.status_code)
        for espera in ESPERAS:
            r = self._pedir("GET", self.base + "/" + requests.utils.quote(str(pedido), safe=""))
            if r.status_code == 200:
                corpo = r.json()
                situacao = str(corpo.get("status", "")).lower()
                if corpo.get("downloadPath"):
                    return self._baixar(corpo["downloadPath"])
                if situacao not in ("created", "enqueue", "enqueued", "processing"):
                    return None  # processado sem lançamentos
            elif r.status_code != 404:
                envio.parar("o iFood não devolveu o arquivo (código %d)." % r.status_code)
            self.dormir(espera)
        envio.parar("o iFood ainda está gerando o arquivo. Tente de novo mais tarde.")

    def _baixar(self, link):
        u = urlsplit(link)
        if u.scheme != "https" or not (u.hostname or "").endswith((".amazonaws.com", ".ifood.com.br")):
            envio.parar("link de arquivo fora do iFood.")
        r = requests.get(link, timeout=120)  # sem o token: o link já vem assinado
        if r.status_code != 200 or len(r.content) > MAX_BYTES:
            envio.parar("não consegui baixar o arquivo do iFood (código %d)." % r.status_code)
        return r.content


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--gravar", action="store_true")
    p.add_argument("--arquivo", nargs="+")
    a = p.parse_args()
    hoje, teste = datetime.now(conciliacao.FUSO).date(), os.environ.get("IFOOD_TESTE") == "1"
    try:
        if a.arquivo:
            conteudos = [Path(x).read_bytes() for x in a.arquivo]
        else:
            d = envio.exigir(["IFOOD_CLIENT_ID", "IFOOD_CLIENT_SECRET", "IFOOD_MERCHANT_ID"])
            api = Ifood(d["IFOOD_CLIENT_ID"], d["IFOOD_CLIENT_SECRET"], d["IFOOD_MERCHANT_ID"], teste)
            anterior = (hoje.replace(day=1) - timedelta(days=1)).strftime("%Y-%m")
            conteudos = [c for c in (api.arquivo(m) for m in (anterior, hoje.strftime("%Y-%m"))) if c]
        linhas = [l for c in conteudos for l in conciliacao.ler(c)]
        dias, repasses = conciliacao.resumir(linhas, hoje)
    except conciliacao.ArquivoInvalido as erro:
        envio.parar("arquivo do iFood: %s." % erro)
    except (requests.RequestException, ValueError, KeyError) as erro:
        envio.parar("falha ao falar com o iFood (%s)." % type(erro).__name__)
    print("Arquivos: %d | lançamentos: %d | dias: %d | repasses: %d" % (len(conteudos), len(linhas), len(dias), len(repasses)))
    if dias:
        envio.enviar("ifood", dias, repasses, gravar=a.gravar and not teste)
    return 0


if __name__ == "__main__":
    sys.exit(main())
