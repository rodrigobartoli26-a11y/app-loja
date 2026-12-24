"""Teste da ligação com o Extrato Eletrônico da Getnet (pasta de arquivos por SFTP).

Só entra, conta os arquivos e sai. Não baixa, não apaga e não grava nada.
O registro desta execução é público (o repositório é público): nunca imprimir nome de arquivo,
conteúdo, endereço, usuário ou a mensagem original do erro.

Variáveis (GitHub Secrets, cadastradas pelo Rodrigo):
  GETNET_HOST, GETNET_PORTA, GETNET_USUARIO, GETNET_SENHA
"""
import base64
import hashlib
import logging
import os
import socket
import stat
import sys
from datetime import datetime, timezone

import paramiko

NOMES = ("GETNET_HOST", "GETNET_PORTA", "GETNET_USUARIO", "GETNET_SENHA")
MAX_PASTAS = 50
# O paramiko escreve o erro completo (com texto do servidor) no registro: desligado.
logging.getLogger("paramiko").addHandler(logging.NullHandler())
logging.getLogger("paramiko").propagate = False


def parar(texto):
    print("ERRO: " + texto)
    sys.exit(1)


def contar(sftp):
    """Conta pastas e arquivos a partir da pasta inicial, até 3 níveis."""
    fila, pastas, arquivos, recente = [(".", 0)], 0, 0, 0
    while fila and pastas < MAX_PASTAS:
        caminho, nivel = fila.pop(0)
        for item in sftp.listdir_attr(caminho):
            if stat.S_ISDIR(item.st_mode or 0):
                pastas += 1
                if nivel < 2:
                    fila.append((caminho + "/" + item.filename, nivel + 1))
            else:
                arquivos += 1
                recente = max(recente, item.st_mtime or 0)
    return pastas, arquivos, recente


def main():
    dados = {n: os.environ.get(n, "").strip() for n in NOMES}
    faltam = [n for n, v in dados.items() if not v]
    if faltam:
        parar("falta cadastrar nos Secrets: " + ", ".join(faltam))
    host = dados["GETNET_HOST"].split("://")[-1].strip("/")
    if not dados["GETNET_PORTA"].isdigit():
        parar("GETNET_PORTA precisa ser só o número da porta.")

    try:
        conexao = socket.create_connection((host, int(dados["GETNET_PORTA"])), timeout=20)
    except socket.gaierror:
        parar("endereço (GETNET_HOST) não encontrado. Confira se foi copiado inteiro.")
    except OSError:
        parar("o servidor não respondeu. Endereço ou porta errados, ou a Getnet só aceita endereços liberados.")

    transporte = paramiko.Transport(conexao)
    try:
        try:
            transporte.start_client(timeout=20)
        except (paramiko.SSHException, EOFError):
            parar("o servidor respondeu, mas não é SFTP. É preciso confirmar com a Getnet o tipo de conexão.")
        chave = transporte.get_remote_server_key()
        digital = base64.b64encode(hashlib.sha256(chave.asbytes()).digest()).decode().rstrip("=")
        # A digital é pública. Fica registrada para o robô definitivo só aceitar este mesmo servidor.
        print("Servidor SFTP encontrado. Digital: %s SHA256:%s" % (chave.get_name(), digital))
        try:
            transporte.auth_password(dados["GETNET_USUARIO"], dados["GETNET_SENHA"])
        except paramiko.AuthenticationException:
            parar("usuário ou senha recusados. Confira se foram copiados sem espaço no fim.")
        if not transporte.is_authenticated():
            parar("o servidor pediu mais uma etapa de confirmação além da senha.")
        print("Entrada com usuário e senha: OK")
        sftp = paramiko.SFTPClient.from_transport(transporte)
        sftp.get_channel().settimeout(30)
        pastas, arquivos, recente = contar(sftp)
        print("Pastas: %d | Arquivos: %d" % (pastas, arquivos))
        if arquivos:
            print("Arquivo mais novo: " + datetime.fromtimestamp(recente, timezone.utc).strftime("%d/%m/%Y"))
        else:
            print("Nenhum arquivo ainda. A Getnet pode demorar para gerar o primeiro.")
    except (paramiko.SSHException, OSError, EOFError) as erro:
        parar("a conexão caiu no meio (%s)." % type(erro).__name__)
    finally:
        transporte.close()


if __name__ == "__main__":
    main()
