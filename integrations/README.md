# Integrações (robôs do GitHub Actions)

Rodam no GitHub Actions, **nunca no app**. O app (GitHub Pages) não tem nenhuma credencial.
Os robôs leem as APIs e gravam os dados prontos nas planilhas do Google
("Planilha de Compras" e "Lançamentos pendentes – meu Crepe").

## Regra de segurança
- Credenciais **só** em GitHub > Settings > Secrets and variables > Actions > Repository secrets.
- Nunca em arquivo, código, commit, print, chat ou e-mail.
- Repositório **privado**. (GitHub Pages em repositório privado exige plano pago; se o repositório
  for público, ele continua sem nenhum segredo, porque os segredos ficam só nos Secrets.)

## Secrets esperados (nomes; os valores o Rodrigo cadastra direto no GitHub)
| Secret | Usado por |
|---|---|
| `IFOOD_CLIENT_ID`, `IFOOD_CLIENT_SECRET` | ifood/ (Financial API v3, app centralizado) |
| `IFOOD_MERCHANT_ID` | ifood/ |
| `SANTANDER_CLIENT_ID`, `SANTANDER_CLIENT_SECRET` | santander/ |
| `SANTANDER_CERT_PEM`, `SANTANDER_KEY_PEM` | santander/ (certificado do mTLS, se exigido) |
| `GOOGLE_SA_JSON` | ambos: conta de serviço com acesso de editor só às 2 planilhas |

## Estado
- `ifood/` e `santander/`: esqueleto. Implementação depois de testar com o app de teste do iFood
  e de o Santander liberar o acesso à API na conta PJ.
- Workflow `.github/workflows/integracoes.yml`: só roda manualmente até os robôs estarem prontos.
