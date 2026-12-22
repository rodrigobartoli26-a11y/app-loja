// Fila offline: todo registro vai primeiro para o IndexedDB do celular e é enviado ao Apps Script
// quando houver internet. Nada se perde se o depósito estiver sem sinal.
(function () {
  const DB = 'meucrepe', STORE = 'fila';
  let db;

  function abrir() {
    if (db) return Promise.resolve(db);
    return new Promise((ok, erro) => {
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: 'id' });
      r.onsuccess = () => { db = r.result; ok(db); };
      r.onerror = () => erro(r.error);
    });
  }
  function tx(modo, fn) {
    return abrir().then(d => new Promise((ok, erro) => {
      const t = d.transaction(STORE, modo); const res = fn(t.objectStore(STORE));
      t.oncomplete = () => ok(res && res.result !== undefined ? res.result : res);
      t.onerror = () => erro(t.error);
    }));
  }

  const Fila = {
    adicionar(acao, dados) {
      const reg = { id: Date.now() + '-' + Math.random().toString(36).slice(2, 8), acao, dados, criadoEm: new Date().toISOString(), tentativas: 0, token: window.App ? App.token() : '' };
      return tx('readwrite', s => s.add(reg)).then(() => { Fila.atualizarBarra(); Fila.enviar(); return reg.id; });
    },
    listar() { return tx('readonly', s => s.getAll()); },
    async pendente(acoes) { return (await Fila.listar()).some(r => acoes.includes(r.acao)); },
    remover(id) { return tx('readwrite', s => s.delete(id)); },

    _enviando: false,
    ultimoErro: '',
    async enviar() {
      if (Fila._enviando || !navigator.onLine || !CONFIG.APPS_SCRIPT_URL) { Fila.atualizarBarra(); return; }
      Fila._enviando = true; let foi = 0; const respostas = [];
      try {
        const itens = (await Fila.listar()).sort((a, b) => a.id.localeCompare(b.id));
        for (const reg of itens) {
          try {
            // text/plain evita a checagem CORS (preflight) que o Apps Script não responde.
            const mandar = async token => {
              const r = await fetch(CONFIG.APPS_SCRIPT_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ acao: reg.acao, id: reg.id, dados: reg.dados, token }) });
              const txt = await r.text(); let j = null; try { j = JSON.parse(txt); } catch (e) { /* planilha devolveu página de erro */ }
              return { r, j };
            };
            // Vai com a entrada de quem registrou. Se ela venceu, tenta com a de quem está usando agora.
            const agora = window.App ? App.token() : ''; let { r, j } = await mandar(reg.token || agora);
            if (j && j.sessao && agora && reg.token && agora !== reg.token) ({ r, j } = await mandar(agora));
            if (j && j.sessao) { Fila.ultimoErro = 'falta entrar com o PIN' + (window.App && App.usuario() && !App.ehGestao() ? ' da Gestão' : ''); continue; } // não segura os outros registros
            if (j && j.ok) { await Fila.remover(reg.id); Fila.ultimoErro = ''; foi++; respostas.push({ id: reg.id, acao: reg.acao, dados: reg.dados, j }); }
            else { Fila.ultimoErro = (j && j.erro) ? String(j.erro).slice(0, 160) : 'a planilha não respondeu certo (HTTP ' + r.status + ')'; break; }
          } catch (e) { Fila.ultimoErro = 'sem conexão com a planilha'; break; } // tenta de novo depois
        }
      } finally { Fila._enviando = false; Fila.atualizarBarra(); respostas.forEach(detail => document.dispatchEvent(new CustomEvent('respondido', { detail }))); if (foi) document.dispatchEvent(new CustomEvent('filaEnviada')); }
    },

    async atualizarBarra() {
      const barra = document.getElementById('barraFila'); if (!barra) return;
      const n = (await Fila.listar()).length;
      if (!n) { barra.hidden = true; return; }
      barra.hidden = false;
      if (navigator.onLine && Fila.ultimoErro) {
        barra.textContent = '⚠ ' + n + (n === 1 ? ' registro não enviado' : ' registros não enviados') +
          ' (guardado no celular). Motivo: ' + Fila.ultimoErro + '. Tenta de novo a cada 1 minuto.';
        return;
      }
      barra.textContent = (navigator.onLine ? '⏳ Enviando ' : '📴 Sem internet: ') + n +
        (n === 1 ? ' registro guardado' : ' registros guardados') + (navigator.onLine ? '…' : ' no celular. Envio automático quando voltar.');
    }
  };

  window.addEventListener('online', () => Fila.enviar());
  window.addEventListener('offline', () => Fila.atualizarBarra());
  setInterval(() => Fila.enviar(), 60000);
  window.Fila = Fila;
})();
