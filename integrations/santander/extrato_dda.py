"""Robô Santander Empresas: extrato consolidado (Santander + C6 via Open Finance) e boletos DDA.
ESQUELETO: lê credenciais só de variáveis de ambiente (GitHub Secrets). Implementação na próxima etapa.
Contingência do DDA do C6: botão "Importar DDA" (print) no app."""
import os
import sys

NECESSARIOS = ["SANTANDER_CLIENT_ID", "SANTANDER_CLIENT_SECRET", "GOOGLE_SA_JSON"]


def main():
    faltando = [n for n in NECESSARIOS if not os.environ.get(n)]
    if faltando:
        print("Secrets não configurados:", ", ".join(faltando))
        return 0
    # TODO: certificado mTLS a partir de SANTANDER_CERT_PEM/SANTANDER_KEY_PEM (arquivo temporário apagado no fim),
    # token, extrato e DDA, gravar em "Lançamentos pendentes" sem duplicar.
    print("Santander: esqueleto, nada gravado ainda.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
