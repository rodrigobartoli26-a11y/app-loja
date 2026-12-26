"""Leitor do Extrato Eletrônico da Getnet (layout V10, "CEADM100"): TXT de 400 posições por linha.

Posições conferidas em EXTRATO-ELETRONICO-LAYOUT-V10_v4_08_06.pdf (site.getnet.com.br) e códigos em 20200928_Manul_V10_EE_v1.pdf.
Registros usados: 0 (cabeçalho), 1 (resumo de vendas: diz o produto), 2 (cada venda), 9 (total de linhas). Os outros não mudam a venda do dia.

Regra: a venda entra no dia em que foi feita, pelo valor bruto. Dúvida nunca vira valor: o dia fica de fora e aparece em "pendentes".
"""
from collections import defaultdict
from dataclasses import dataclass, field
from datetime import date, timedelta

TAM = 400
# Tabela I do manual. Crédito, débito e vale; o que não estiver aqui deixa o dia pendente.
# PN não está no manual de 2020: entrou no débito porque assim 24 de 26 valores bateram com a planilha (26/12/2026; como crédito, 3 de 26).
# VE e VM também não estão: vale Elo e vale Mastercard (extrato em PDF do site: as duas vendas em vale de 03/12/2026).
PRODUTOS = {**dict.fromkeys(("SM", "SV", "EC", "AC", "HC"), "credito"), **dict.fromkeys(("SR", "SE", "ED", "PN"), "debito"),
            **dict.fromkeys(("CE", "CP", "VE", "VM"), "vale")}


class ArquivoInvalido(Exception):
    """A mensagem não traz conteúdo do arquivo: pode ir para o registro público."""


def _campo(linha, ini, fim):
    return linha[ini - 1:fim]


def _num(linha, ini, fim):
    t = _campo(linha, ini, fim).strip()
    if t and not (t.isascii() and t.isdigit()):
        raise ArquivoInvalido("campo %d a %d não é número" % (ini, fim))
    return int(t or 0)


def _data(linha, ini, fim):
    t = _campo(linha, ini, fim)
    try:
        return date(int(t[4:8]), int(t[2:4]), int(t[:2]))
    except ValueError:
        raise ArquivoInvalido("data inválida nas posições %d a %d" % (ini, fim)) from None


@dataclass
class Venda:
    chave: tuple      # a mesma venda pode voltar em outro arquivo
    dia: date
    produto: str      # código da Tabela I ("" = resumo não encontrado)
    valor: int        # centavos; no parcelado, só esta parcela
    parcelas: int
    aprovada: bool


@dataclass
class Resumo:
    """Registro 1: um lote de vendas do mesmo produto. É nele que a Getnet informa a taxa cobrada."""
    chave: tuple
    dia: date
    produto: str
    situacao: str     # PF = venda lançada; AC = antecipada; PG = paga (repetem a mesma venda)
    bruto: int
    liquido: int
    taxa: int
    custo: int        # da antecipação


@dataclass
class Arquivo:
    referencia: date
    sequencia: int
    vendas: list = field(default_factory=list)
    resumos: list = field(default_factory=list)


def eh_extrato(conteudo):
    return conteudo[:1] == b"0" and conteudo[23:28] == b"CEADM"


def ler(conteudo):
    """bytes de um arquivo -> Arquivo. Levanta ArquivoInvalido se estiver cortado ou em outro formato."""
    linhas = [l for l in conteudo.decode("latin-1").replace("\r", "").split("\n") if l.strip(" \x1a\0")]
    if not eh_extrato(conteudo):
        raise ArquivoInvalido("não é o Extrato Eletrônico da Getnet")
    if _campo(linhas[0], 24, 31) != "CEADM100":
        raise ArquivoInvalido("versão do layout diferente da V10")
    linhas = [l.ljust(TAM) for l in linhas]
    if any(len(l) != TAM for l in linhas):
        raise ArquivoInvalido("linha com mais de %d posições" % TAM)
    if linhas[-1][0] != "9" or _num(linhas[-1], 2, 10) != len(linhas):
        raise ArquivoInvalido("arquivo incompleto (o total de linhas não bate)")

    arq = Arquivo(_data(linhas[0], 16, 23), _num(linhas[0], 81, 89))
    for l in linhas:
        if l[0] != "1":
            continue
        try:
            arq.resumos.append(Resumo((_campo(l, 2, 16), _campo(l, 22, 30), _campo(l, 31, 38), _campo(l, 171, 172)), _data(l, 31, 38), _campo(l, 17, 18).strip(),
                                      _campo(l, 169, 170), _num(l, 85, 96), _num(l, 97, 108), _num(l, 121, 132), _num(l, 213, 224)))
        except ArquivoInvalido:  # a taxa é à parte: um resumo diferente não pode parar a conferência das vendas
            continue
    produtos = {(_campo(l, 2, 16), _campo(l, 22, 30)): _campo(l, 17, 18).strip() for l in linhas if l[0] == "1"}
    for l in linhas:
        if l[0] != "2":
            continue
        loja, rv, dia = _campo(l, 2, 16), _campo(l, 17, 25), _data(l, 38, 45)
        chave = (loja, dia, _campo(l, 26, 37), _campo(l, 131, 140), _campo(l, 160, 167), _num(l, 109, 110))
        if _campo(l, 168, 170) not in ("986", "000", "   "):
            raise ArquivoInvalido("venda em outra moeda")
        arq.vendas.append(Venda(chave, dia, produtos.get((loja, rv), ""), _num(l, 71, 82), max(1, _num(l, 107, 108)),
                                _campo(l, 144, 144) == "C" and _campo(l, 172, 172) != "-"))
    return arq


def lotes(arquivos, situacao="PF"):
    """Os resumos dessa situação, sem repetir. Vale o arquivo mais novo."""
    return list({r.chave: r for a in sorted(arquivos, key=lambda a: (a.referencia, a.sequencia)) for r in a.resumos if r.situacao == situacao and r.bruto}.values())


def desconhecidos(arquivos):
    """Códigos de produto de vendas aprovadas que não estão em PRODUTOS."""
    return sorted({v.produto for a in arquivos for v in a.vendas if v.aprovada and v.produto.isascii() and v.produto.isalnum() and v.produto not in PRODUTOS})


def por_dia(arquivos, extras=None):
    """Junta os arquivos. Devolve (dias, pendentes): dias = [{d, credito, debito, vale}] em centavos; pendentes = {dia: motivo}.

    extras: {código: "credito", "debito", "vale" ou "fora"} para testar um produto ainda sem classificação.
    Um dia só sai quando chegaram o arquivo dele e o do dia seguinte (a venda da noite pode ser processada depois).
    """
    arquivos = sorted(arquivos, key=lambda a: (a.referencia, a.sequencia))
    vendas = {}
    for a in arquivos:
        for v in a.vendas:
            antes = vendas.get(v.chave)
            if antes and not v.produto:  # voltou sem o resumo: vale a situação nova com o produto já conhecido
                v = Venda(v.chave, v.dia, antes.produto, v.valor, v.parcelas, v.aprovada)
            vendas[v.chave] = v

    refs = {a.referencia for a in arquivos}
    total, pendentes, parcelas = defaultdict(lambda: {"credito": 0, "debito": 0, "vale": 0}), {}, defaultdict(set)
    estranhos = defaultdict(set)
    for v in vendas.values():
        if not v.aprovada:
            total[v.dia]  # noqa: B018 (dia com venda, mesmo que só cancelada)
            continue
        tipo = PRODUTOS.get(v.produto) or (extras or {}).get(v.produto)
        if tipo == "fora":
            total[v.dia]  # noqa: B018
            continue
        if not tipo:
            total[v.dia]  # noqa: B018
            # O código (Tabela I) é público; qualquer outra coisa não vai para o registro.
            estranhos[v.dia].add(v.produto if v.produto.isascii() and v.produto.isalnum() else "sem código")
            continue
        total[v.dia][tipo] += v.valor
        if v.parcelas > 1:
            parcelas[(v.dia, v.chave[:-1], v.parcelas)].add(v.chave[-1])
    for (dia, _, quantas), vistas in parcelas.items():
        if len(vistas) != quantas:
            pendentes[dia] = "faltam parcelas"
    for dia, codigos in estranhos.items():
        pendentes[dia] = "produto desconhecido: " + ", ".join(sorted(codigos))
    # A Getnet repete a venda antiga no dia do pagamento: sem o arquivo do próprio dia, o resto não importa.
    for dia in total:
        if refs and dia < min(refs):
            pendentes[dia] = "venda anterior ao primeiro arquivo"
        elif dia not in refs or dia + timedelta(days=1) not in refs:
            pendentes[dia] = "falta arquivo"
    dias = [{"d": d.isoformat(), **total[d]} for d in sorted(total) if d not in pendentes]
    return dias, {d.isoformat(): m for d, m in sorted(pendentes.items())}
