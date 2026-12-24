"""Manda para o app (Apps Script, Robo.gs) o que os robôs leram. Quem grava na planilha é o Robo.gs.

O registro do GitHub Actions é PÚBLICO: aqui e nos robôs só se imprimem contagens, nunca valor, loja, chave ou erro bruto.
Valores vão em centavos (números inteiros).
"""
import json
import os
import re
import sys
from pathlib import Path

import requests

CONFIG = Path(__file__).resolve().parent.parent / "js" / "config.js"
CONTAGENS = {"gravados": "Gravados", "iguais": "Já estavam certos", "manuais": "Preenchidos à mão, diferentes (não mexi)",
             "semLinha": "Dia sem venda na Conciliação ainda", "faltaVale": "Débito esperando o vale", "repasses": "Repasses gravados",
             "repassesManuais": "Repasses preenchidos à mão, diferentes (não mexi)"}


def parar(texto):
    print("ERRO: " + texto)
    sys.exit(1)


def exigir(nomes):
    """Lê as variáveis (GitHub Secrets). Faltou alguma: para e diz só o nome."""
    dados = {n: os.environ.get(n, "").strip() for n in nomes}
    faltam = [n for n, v in dados.items() if not v]
    if faltam:
        parar("falta cadastrar nos Secrets: " + ", ".join(faltam))
    return dados


def endereco():
    achado = re.search(r"APPS_SCRIPT_URL:\s*'(https://script\.google\.com/[^']+)'", CONFIG.read_text(encoding="utf-8"))
    if not achado:
        parar("não achei o endereço do app em js/config.js.")
    return achado.group(1)


def enviar(fonte, dias, repasses=(), gravar=False):
    """gravar=False só simula: o app confere tudo e diz o que faria."""
    chave = exigir(["ROBO_CHAVE"])["ROBO_CHAVE"]
    corpo = {"acao": "robo", "chave": chave, "dados": {"fonte": fonte, "dias": list(dias), "repasses": list(repasses), "gravar": bool(gravar)}}
    try:
        r = requests.post(endereco(), data=json.dumps(corpo).encode(), headers={"Content-Type": "text/plain;charset=utf-8"}, timeout=180)
        resposta = r.json()
    except (requests.RequestException, ValueError) as erro:
        parar("o app não respondeu (%s)." % type(erro).__name__)
    if not resposta.get("ok"):
        parar("o app recusou: " + {"chave": "ROBO_CHAVE diferente da publicada. Rode de novo \"Apps Script (publicar)\".",
                                   "dados": "dados fora do formato."}.get(resposta.get("motivo"), "não consegui gravar na planilha."))
    print("Gravado na planilha." if gravar else "SIMULAÇÃO: nada foi gravado.")
    for nome, texto in CONTAGENS.items():
        if resposta.get(nome):
            print("%s: %d" % (texto, int(resposta[nome])))
    return resposta
