"""Robô da Getnet: busca os arquivos na caixa postal (SFTP), soma as vendas por dia e manda para a Conferência.

A caixa postal da Getnet esvazia depois que o arquivo é baixado (visto em 26/12/2026). Por isso cada arquivo é guardado no Drive da
loja assim que chega, um por um, e a conta é feita sempre com as cópias. Sem --gravar, a planilha não muda (as cópias são guardadas).
O registro é público: só contagens.
Uso: python integrations/getnet/robo.py [--gravar] [--pasta PASTA]   (--pasta lê arquivos do computador, sem SFTP)
"""
import argparse
import base64
import contextlib
import hashlib
import io
import logging
import socket
import stat
import sys
import time
from collections import Counter
from datetime import date, timedelta
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import envio  # noqa: E402
from getnet import extrato  # noqa: E402

# Digital do servidor, mostrada pelo teste de conexão ("Digital: ... SHA256:xxxx"). É pública. Vazia = o robô não entra.
DIGITAL = "ZHWp/pxHh+u9o3kB5eBwM8idF47UIk3aB3a6PxvNFCk"
DIAS_ATRAS = 45
MAX_ARQUIVOS, MAX_BYTES, MAX_PASTAS = 200, 20_000_000, 50


def baixar():
    import paramiko
    logging.getLogger("paramiko").addHandler(logging.NullHandler())
    logging.getLogger("paramiko").propagate = False
    d = envio.exigir(["GETNET_HOST", "GETNET_PORTA", "GETNET_USUARIO", "GETNET_SENHA"])
    if not DIGITAL:
        envio.parar("falta registrar a digital do servidor (rode antes o teste de conexão).")
    transporte = None
    try:
        conexao = socket.create_connection((d["GETNET_HOST"].split("://")[-1].strip("/"), int(d["GETNET_PORTA"])), timeout=20)
        transporte = paramiko.Transport(conexao)
        transporte.start_client(timeout=20)
        digital = base64.b64encode(hashlib.sha256(transporte.get_remote_server_key().asbytes()).digest()).decode().rstrip("=")
        if digital != DIGITAL:
            envio.parar("o servidor não é o mesmo do teste. Não mandei a senha.")
        transporte.auth_password(d["GETNET_USUARIO"], d["GETNET_SENHA"])
        sftp = paramiko.SFTPClient.from_transport(transporte)
        sftp.get_channel().settimeout(60)
        desde, fila, vistas, achados = time.time() - DIAS_ATRAS * 86400, [(".", 0)], 0, []
        while fila and vistas < MAX_PASTAS:
            pasta, nivel = fila.pop(0)
            vistas += 1
            for i in sftp.listdir_attr(pasta):
                caminho = pasta + "/" + i.filename
                if stat.S_ISDIR(i.st_mode or 0):
                    if nivel < 2:
                        fila.append((caminho, nivel + 1))
                elif (i.st_mtime or 0) >= desde and 0 < (i.st_size or 0) <= MAX_BYTES:
                    achados.append((i.st_mtime, caminho))
        for _, caminho in sorted(achados, reverse=True)[:MAX_ARQUIVOS]:
            with sftp.open(caminho, "rb") as f:
                yield f.read()
    except (paramiko.SSHException, OSError, EOFError, ValueError) as erro:
        envio.parar("não consegui buscar na Getnet (%s)." % type(erro).__name__)
    finally:
        if transporte:
            transporte.close()


def dia_do_arquivo(conteudo):
    t = conteudo[15:23].decode("latin-1")  # DDMMAAAA no cabeçalho
    return t[4:] + t[2:4] + t[:2] if extrato.eh_extrato(conteudo) and t.isascii() and t.isdigit() else date.today().strftime("%Y%m%d")


def buscar():
    """Guarda o que chegou e devolve todas as cópias dos últimos dias."""
    guardados = set(envio.listar_guardados())  # antes de baixar: sem lugar para a cópia, não baixa
    antes = len(guardados)
    for conteudo in baixar():
        guardados.add(envio.guardar(dia_do_arquivo(conteudo), conteudo))
    print("Arquivos novos guardados: %d" % (len(guardados) - antes))
    desde = (date.today() - timedelta(days=DIAS_ATRAS)).strftime("%Y%m%d")
    return envio.ler_guardados([n for n in guardados if n[:8] >= desde])


def testar_tipos(arquivos):
    """Produto sem classificação: simula cada tipo e conta quantos valores batem com a planilha. Não grava nada."""
    for codigo in extrato.desconhecidos(arquivos)[:3]:
        for tipo in ("credito", "debito", "vale", "fora"):
            dias, _ = extrato.por_dia(arquivos, {codigo: tipo})
            if dias:
                with contextlib.redirect_stdout(io.StringIO()):
                    r = envio.enviar("getnet", dias, gravar=False)
                print("Teste: produto %s como %s: %d batem, %d diferentes" % (codigo, tipo, r.get("iguais", 0), r.get("manuais", 0)))


def conferir_taxas(arquivos):
    """Só contagens: mostra se o arquivo traz a taxa de cada lote e se a conta dele fecha."""
    for situacao, nome in (("PF", "vendidos"), ("AC", "antecipados"), ("PG", "pagos")):
        l = extrato.lotes(arquivos, situacao)
        if l:
            print("Lotes %s: %d | com taxa: %d | bruto menos taxa = líquido: %d | com custo de antecipação: %d" % (
                nome, len(l), sum(r.taxa > 0 for r in l), sum(abs(r.bruto - r.taxa - r.liquido) <= 1 for r in l), sum(r.custo > 0 for r in l)))


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--gravar", action="store_true")
    p.add_argument("--pasta")
    a = p.parse_args()
    conteudos = (f.read_bytes() for f in sorted(Path(a.pasta).iterdir()) if f.is_file()) if a.pasta else buscar()
    arquivos, outros, ruins = [], 0, Counter()
    for c in conteudos:
        if not extrato.eh_extrato(c):
            outros += 1
            continue
        try:
            arquivos.append(extrato.ler(c))
        except extrato.ArquivoInvalido as erro:
            ruins[str(erro)] += 1
    dias, pendentes = extrato.por_dia(arquivos)
    print("Arquivos lidos: %d | de outro tipo: %d | com erro: %d" % (len(arquivos), outros, sum(ruins.values())))
    for motivo, n in ruins.items():
        print("Arquivo com erro: %s (%d)" % (motivo, n))
    refs = {a.referencia for a in arquivos}
    if refs:
        print("Arquivos de %s a %s (%d dias)" % (min(refs).strftime("%d/%m"), max(refs).strftime("%d/%m"), len(refs)))
    print("Dias completos: %d | pendentes: %d" % (len(dias), len(pendentes)))
    for motivo, n in Counter(pendentes.values()).items():
        print("Pendente por %s: %d" % (motivo, n))
    if dias:
        envio.enviar("getnet", dias, gravar=a.gravar)
    if not a.gravar:
        conferir_taxas(arquivos)
        testar_tipos(arquivos)
    return 1 if ruins else 0


if __name__ == "__main__":
    sys.exit(main())
