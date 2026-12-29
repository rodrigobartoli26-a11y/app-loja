# App da Loja – meu Crepe

PWA (app instalável, funciona sem internet) hospedado no GitHub Pages.
Manual completo: Google Doc "Manual de criação do App da Loja – meu Crepe".

## Pastas
- `index.html`, `css/`, `js/`, `sw.js`, `manifest.webmanifest`: o app (sem nenhuma credencial).
- `apps-script/`: código que vai no Apps Script da Planilha de Compras (recebe os envios do app).
- `integrations/`: robôs do GitHub Actions (Getnet, iFood; credenciais só em GitHub Secrets) e o do Santander, que roda no computador do dono.

## Telas prontas
- Descarte (item, peso, motivo, foto → fila offline → aba "Descartes" + foto no Drive 02 - Entrada/Descartes).

## Publicar
1. Settings > Pages > Deploy from branch > `main` / root.
2. Instalar `apps-script/ApiApp.gs` (instruções no topo do arquivo) e pôr a URL em `js/config.js`.
3. A cada mudança: subir `VERSAO` em `sw.js`. Os celulares atualizam sozinhos ao abrir com internet
   (não precisa reinstalar).

## Robô do Apps Script (atualiza o script sozinho)

Arquivo: `.github/workflows/apps-script.yml`. Todo PR mesclado que mexe em `apps-script/` é publicado sozinho:
o robô baixa o que está no ar, troca só os arquivos desta pasta (ex.: `ApiApp.gs`) e atualiza a implantação
(mesma URL /exec). O `Código.gs` fica só no Apps Script (tem o PIN do app antigo; este repositório é público).

Configuração (uma vez, só o Rodrigo):
1. Ligar a API: https://script.google.com/home/usersettings → "API Google Apps Script" → **Ativado**.
2. Gerar a credencial num Codespace (navegador, grátis): no repositório, **Code → Codespaces → Create codespace on main**.
   No terminal: `npx @google/clasp@3.4.1 login --no-localhost` → abrir o link, entrar com a conta da loja, Permitir,
   copiar o endereço da página final (começa com http://localhost) e colar no terminal.
3. `cat ~/.clasprc.json` → copiar TODO o texto → **Settings → Secrets and variables → Actions → New repository secret**,
   nome `CLASPRC_JSON`, colar e salvar. Depois apagar o Codespace.
4. Teste: **Actions → Apps Script (publicar) → Run workflow**.
