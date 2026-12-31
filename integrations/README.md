# Integrações (robôs do GitHub Actions)

Rodam no GitHub Actions, **nunca no app**. Leem a Getnet e o iFood e mandam o resultado para o Apps Script (`apps-script/Robo.gs`),
que preenche a planilha "Gestão do mês". A tela Financeiro › Conferência mostra.

## Regras
- Credenciais **só** em GitHub > Settings > Secrets and variables > Actions. Nunca em arquivo, código, print, chat ou e-mail.
- Este repositório e os registros do Actions são **públicos**: os robôs só imprimem contagens. Nunca valor, loja, nome de arquivo ou erro bruto.
- Os testes usam dados inventados. Nunca colocar arquivo real aqui.
- O que foi escrito à mão na planilha não muda: o robô só preenche célula vazia ou atualiza o que ele mesmo escreveu (nota "Robô ..." na célula).
- Dúvida não vira valor (arquivo faltando, produto desconhecido, vale que não veio): a célula fica vazia, "falta dado".

## Secrets
| Secret | Usado por |
|---|---|
| `ROBO_CHAVE` | todos: texto inventado, 30 caracteres ou mais. Depois de cadastrar ou trocar, rodar "Apps Script (publicar)" |
| `GETNET_HOST`, `GETNET_PORTA`, `GETNET_USUARIO`, `GETNET_SENHA` | getnet/ (caixa postal por SFTP) |
| `IFOOD_CLIENT_ID`, `IFOOD_CLIENT_SECRET`, `IFOOD_MERCHANT_ID` | ifood/ (aplicativo de produção, depois da homologação) |

## Getnet
1. Workflow "Getnet", modo *testar conexão*: mostra a digital do servidor. Copiar para `DIGITAL` em `getnet/robo.py`.
2. Modo *simular*, conferir as contagens, depois *gravar*. O horário diário (9h07) está em *gravar* desde 28/12/2026, em `getnet.yml`.

A caixa postal da Getnet esvazia depois do download. O robô guarda cada arquivo no Drive da loja (02 - Entrada › Getnet arquivos)
assim que baixa, mesmo no modo *simular*, e faz a conta com as cópias. Nunca baixar por outro caminho sem guardar.

Layout V10 (400 posições). Só o crédito, o débito e o vale: o Pix da loja é do C6. Um dia só entra com o arquivo dele e o do dia seguinte.

## iFood
O módulo Financial exige homologação do iFood e aprovação da loja no Portal do Parceiro. Até lá, o mesmo leitor aceita o Excel de
conciliação do Portal: `python integrations/ifood/financeiro.py --arquivo novembro.xlsx dezembro.xlsx` (precisa de `openpyxl`).

## Santander
Só consulta (API "Saldo e Extrato v2"). Não roda no GitHub: roda no Windows do dono, com o certificado A1 instalado lá.
A chave do certificado não é exportada. Client ID e Client Secret ficam cifrados pelo Windows em `%LOCALAPPDATA%\RoboSantander`.
`robo.ps1 configurar -Ambiente sandbox`, depois `robo.ps1 testar -Ambiente sandbox`. `conferir` faz o mesmo e mostra os valores na tela, para comparar com o extrato.
`teste-sandbox.cmd` faz `configurar` (só na primeira vez) e `conferir` no Sandbox, que só tem a v1 da API (o robô tenta a v2 e, se não existir, usa a v1); `primeiro-uso.cmd`, em Produção. 
Para gravar: `chave` (uma vez; o resumo mostrado vai em `RB_SANTANDER_SHA256`, em `apps-script/Robo.gs`), `simular`, `gravar` e `agendar` (todo dia às 9h30, com `-De tudo`, no Agendador de Tarefas), sempre com `-Ambiente producao`.
Preenche a coluna "Caiu no banco" da Conciliação (crédito e débito). Valor escrito à mão não muda.
Com `-De c6`, `simular` e `gravar` mandam os pagamentos do C6 para a aba "Pagamentos C6" (Lançamentos pendentes), com a conta que parece ser. Não dá baixa.
Com `-De saldos`, mandam o saldo dos dois bancos no fim de ontem para Regras ("Saldo em conta"), sem trocar um dia igual ou mais novo; só antes das 10h, com a loja fechada.
Com `-De tudo`, fazem os três lendo cada banco uma vez (5 consultas por dia ao C6, que tem limite de 240 por mês).

### Teste do DDA
`dda-testar.cmd` lista na tela os boletos em aberto no CNPJ. Usa outra aplicação do portal, só do DDA, com o acesso em `dda.json`. Não tem chamada de pagamento e não grava na planilha.
Tenta primeiro só a consulta; se o banco exigir o pagamento de boletos ligado, só liga com um SIM digitado. `dda-desfazer.cmd` apaga a área de trabalho no banco e o acesso no computador.

## Testes
Os do Santander só rodam com PowerShell 7 (`pwsh` no PATH ou `PWSH=caminho`); sem ele, são pulados.
`python -m unittest discover -s integrations/testes` e `node testes/robo.js`
