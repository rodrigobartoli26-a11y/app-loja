// Service worker: guarda os arquivos do app para abrir sem internet.
// Ao publicar mudança, suba o número da versão: o celular atualiza sozinho na próxima abertura com internet.
const VERSAO = 'loja-v0.113.1';
const ARQUIVOS = ['./', 'index.html', 'css/app.css', 'js/config.js', 'js/icones.js', 'js/status.js', 'js/fotos.js', 'js/fila.js', 'js/app.js', 'js/camera.js', 'js/equipe.js', 'js/ajustes.js', 'js/recados.js', 'js/inicio.js', 'js/dia.js', 'js/descarte.js', 'js/hortifruti.js', 'js/prioridade.js', 'js/pendencias.js', 'js/rotina.js', 'js/contagem.js', 'js/deposito.js', 'js/escolher.js', 'js/envio.js', 'js/relatorio.js', 'js/dobra.js', 'js/comprovante.js', 'js/hortipix.js', 'js/guardado.js', 'js/banco.js', 'js/pedido.js', 'js/casar.js', 'js/recebimento.js', 'js/fechamento.js', 'js/embalagens.js', 'js/entregas.js', 'js/historico.js', 'js/financeiro.js', 'js/vencimentos.js', 'js/vendas.js', 'js/caixa.js', 'js/conferencia.js', 'js/relatorio-mes.js', 'js/resultado.js', 'js/checklists.js',
  'manifest.webmanifest', 'fontes/icones.woff2', 'icons/icon.svg', 'icons/logo.png', 'icons/icone-cone-192.png', 'icons/icone-cone-512.png'];

// Instalação: cache 'reload' para não pegar cópia velha guardada pelo navegador.
self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSAO).then(c => c.addAll(ARQUIVOS.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSAO).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;                       // envios (POST) vão direto, a fila cuida
  const url = new URL(req.url);
  if (url.hostname.endsWith('script.google.com') || url.hostname.endsWith('googleusercontent.com')) return;
  // Manifesto e ícones: internet primeiro (para o celular ver logo/ícone novos ao instalar).
  if (url.pathname.endsWith('.webmanifest') || url.pathname.includes('/icons/icon')) {
    e.respondWith(fetch(req, { cache: 'no-cache' }).then(r => { const cp = r.clone(); caches.open(VERSAO).then(c => c.put(req, cp)); return r; })
      .catch(() => caches.match(req)));
    return;
  }
  // Arquivos do app e fontes: o que está guardado vale até a próxima versão (VERSAO). Não baixa tudo de novo a cada abertura.
  e.respondWith(caches.open(VERSAO).then(async c => {
    const salvo = await c.match(req);
    if (salvo) return salvo;
    const r = await fetch(req); if (r && (r.ok || r.type === 'opaque')) c.put(req, r.clone()); return r;
  }));
});
