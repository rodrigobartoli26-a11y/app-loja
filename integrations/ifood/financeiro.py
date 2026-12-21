"""Robô iFood (Financial API v3): vendas brutas, taxas, incentivos, líquido, conciliação e repasses.
ESQUELETO: lê credenciais só de variáveis de ambiente (GitHub Secrets). Implementação na próxima etapa."""
import os
import sys

NECESSARIOS = ["IFOOD_CLIENT_ID", "IFOOD_CLIENT_SECRET", "IFOOD_MERCHANT_ID", "GOOGLE_SA_JSON"]


def main():
    faltando = [n for n in NECESSARIOS if not os.environ.get(n)]
    if faltando:
        print("Secrets não configurados:", ", ".join(faltando))
        return 0
    # TODO: autenticar (client_credentials), buscar settlements/sales do período, gravar nas planilhas.
    print("iFood: esqueleto, nada gravado ainda.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
