# App da Loja – meu Crepe

PWA (app instalável, funciona sem internet) hospedado no GitHub Pages.
Manual completo: Google Doc "Manual de criação do App da Loja – meu Crepe".

## Pastas
- `index.html`, `css/`, `js/`, `sw.js`, `manifest.webmanifest`: o app (sem nenhuma credencial).
- `apps-script/`: código que vai no Apps Script da Planilha de Compras (recebe os envios do app).
- `integrations/`: robôs do GitHub Actions (iFood, Santander). Credenciais só em GitHub Secrets.

## Telas prontas
- Descarte (item, peso, motivo, foto → fila offline → aba "Descartes" + foto no Drive 02 - Entrada/Descartes).

## Publicar
1. Settings > Pages > Deploy from branch > `main` / root.
2. Instalar `apps-script/ApiApp.gs` (instruções no topo do arquivo) e pôr a URL em `js/config.js`.
3. A cada mudança: subir `VERSAO` em `sw.js`. Os celulares atualizam sozinhos ao abrir com internet
   (não precisa reinstalar).
