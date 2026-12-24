"""Leitor do arquivo de conciliação do iFood: o CSV (.gz) da API e o Excel baixado no Portal do Parceiro têm as mesmas colunas.

Venda do dia (igual ao "Total faturado" do fechamento) = Entrada Financeira menos taxa de entrega, pelo dia do pedido em São Luís (UTC-3).
Repasse esperado = soma do que tem impacto no repasse, por data de repasse, só de semana já fechada e completa (segunda a domingo).
"""
import csv
import gzip
import io
import unicodedata
from collections import defaultdict
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal, InvalidOperation

FUSO = timezone(timedelta(hours=-3))
COLUNAS = ("tipo_lancamento", "descricao_lancamento", "valor", "data_criacao_pedido_associado", "data_repasse_esperada",
           "data_apuracao_inicio", "data_apuracao_fim", "impacto_no_repasse")


class ArquivoInvalido(Exception):
    """A mensagem não traz conteúdo do arquivo: pode ir para o registro público."""


def _simples(t):
    return unicodedata.normalize("NFD", str(t or "")).encode("ascii", "ignore").decode().strip().lower()


def _centavos(v):
    if isinstance(v, (int, float)):
        d = Decimal(str(v))
    else:
        t = str(v or "").strip()
        if "," in t:
            t = t.replace(".", "").replace(",", ".")
        try:
            d = Decimal(t)
        except InvalidOperation:
            raise ArquivoInvalido("valor que não é número") from None
    if not d.is_finite():
        raise ArquivoInvalido("valor que não é número")
    return int((d * 100).quantize(Decimal(1)))


def _dia(v):
    try:
        return date.fromisoformat(str(v or "")[:10])
    except ValueError:
        return None


def _dia_pedido(v):
    t = str(v or "").strip()
    if not t:
        return None
    try:
        q = datetime.fromisoformat(t.replace("Z", "+00:00"))
    except ValueError:
        raise ArquivoInvalido("data de pedido inválida") from None
    return (q if q.tzinfo else q.replace(tzinfo=timezone.utc)).astimezone(FUSO).date()


def ler(conteudo):
    """bytes (.csv, .csv.gz ou .xlsx) -> lista de linhas {coluna: valor}."""
    if conteudo[:2] == b"PK":
        import openpyxl
        aba = openpyxl.load_workbook(io.BytesIO(conteudo), data_only=True).worksheets[0]
        tabela = [list(r) for r in aba.iter_rows(values_only=True)]
    else:
        if conteudo[:2] == b"\x1f\x8b":
            conteudo = gzip.decompress(conteudo)
        try:
            texto = conteudo.decode("utf-8-sig")
        except UnicodeDecodeError:
            texto = conteudo.decode("latin-1")
        cab = texto.split("\n", 1)[0]
        tabela = list(csv.reader(io.StringIO(texto), delimiter=max(";,|\t", key=cab.count)))
    if not tabela:
        raise ArquivoInvalido("arquivo vazio")
    nomes = [_simples(c) for c in tabela[0]]
    if [c for c in COLUNAS if c not in nomes]:
        raise ArquivoInvalido("faltam colunas: o iFood pode ter mudado o formato")
    return [dict(zip(nomes, r)) for r in tabela[1:] if any(c not in (None, "") for c in r)]


def resumir(linhas, hoje):
    """linhas (de um ou mais meses seguidos) -> (dias, repasses), em centavos. Hoje fica de fora: ainda está vendendo."""
    dias, rep = defaultdict(int), {}
    for l in linhas:
        valor, tipo, desc = _centavos(l["valor"]), _simples(l["tipo_lancamento"]), _simples(l["descricao_lancamento"])
        pedido = _dia_pedido(l["data_criacao_pedido_associado"])
        if pedido and pedido < hoje and (tipo == "entrada financeira" or desc.startswith("taxa entrega")):
            dias[pedido] += valor  # a taxa de entrega já vem negativa
        cai, ini, fim = _dia(l["data_repasse_esperada"]), _dia(l["data_apuracao_inicio"]), _dia(l["data_apuracao_fim"])
        if cai and ini and fim and fim < hoje and _simples(l["impacto_no_repasse"]) == "sim":
            r = rep.setdefault(cai, [ini, fim, 0])
            r[0], r[1], r[2] = min(r[0], ini), max(r[1], fim), r[2] + valor
    # Semana que começa em um mês e termina no outro só está inteira com os dois arquivos.
    inteiros = {c: r for c, r in rep.items() if r[0].weekday() == 0 and (r[1] - r[0]).days == 6 and r[2] > 0}
    return ([{"d": d.isoformat(), "ifood": v} for d, v in sorted(dias.items())],
            [{"d": c.isoformat(), "ini": r[0].isoformat(), "fim": r[1].isoformat(), "esperado": r[2]} for c, r in sorted(inteiros.items())])
