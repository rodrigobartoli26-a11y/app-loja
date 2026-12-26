"""Manda para o app (Apps Script, Robo.gs) o que os robôs leram. Quem grava na planilha é o Robo.gs.

O registro do GitHub Actions é PÚBLICO: aqui e nos robôs só se imprimem contagens, nunca valor, loja, chave ou erro bruto.
Valores vão em centavos (números inteiros).
"""
import base64
import gzip
import hashlib
import json
import os
import re
import sys
import time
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


def _postar(corpo, tentativas=1):
    corpo = {"acao": "robo", "chave": exigir(["ROBO_CHAVE"])["ROBO_CHAVE"], **corpo}
    for i in range(tentativas):
        try:
            r = requests.post(endereco(), data=json.dumps(corpo).encode(), headers={"Content-Type": "text/plain;charset=utf-8"}, timeout=180)
            resposta = r.json()
            if resposta.get("ok") or resposta.get("motivo") in ("chave", "dados"):
                return resposta
        except (requests.RequestException, ValueError) as erro:
            resposta = {"ok": False, "motivo": type(erro).__name__}
        if i + 1 < tentativas:
            time.sleep(5 * (i + 1))
    return resposta


def listar_guardados():
    r = _postar({"arquivos": {"fazer": "listar"}}, 3)
    if not r.get("ok") or not isinstance(r.get("nomes"), list):
        parar("o lugar das cópias no Drive não respondeu. Não baixei nada da Getnet.")
    return r["nomes"]


def guardar(dia, conteudo):
    """Guarda o arquivo no Drive da loja. dia = AAAAMMDD. O nome traz o resumo do conteúdo: repetido não duplica."""
    nome = "%s-%s.txt.gz" % (dia, hashlib.sha256(conteudo).hexdigest()[:16])
    r = _postar({"arquivos": {"fazer": "guardar", "nome": nome, "conteudo": base64.b64encode(gzip.compress(conteudo, mtime=0)).decode()}}, 4)
    if not r.get("ok"):
        parar("não consegui guardar a cópia de um arquivo da Getnet. Parei para não baixar os outros.")
    return nome


def ler_guardados(nomes):
    nomes, tudo = sorted(nomes), []
    for i in range(0, len(nomes), 10):
        r = _postar({"arquivos": {"fazer": "ler", "nomes": nomes[i:i + 10]}}, 3)
        if not r.get("ok"):
            parar("não consegui ler as cópias guardadas no Drive.")
        tudo += [gzip.decompress(base64.b64decode(c)) for c in r["conteudos"]]
    return tudo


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
