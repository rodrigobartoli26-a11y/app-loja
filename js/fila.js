// Fila offline: todo registro vai primeiro para o IndexedDB do celular e é enviado ao Apps Script
// quando houver internet. Nada se perde se o depósito estiver sem sinal.
(function () {
  const DEMAIS = 5; // tentativas respondidas com erro antes de deixar os outros passarem
  const NOMES = { checklist: 'Checklist', contagem: 'Contagem de estoque', contagemImagem: 'Imagem da contagem', deposito: 'Retirada do depósito', descarte: 'Descarte', pedidoFeito: 'Pedido feito', embalagens: 'Contagem de embalagens',
    recebimento: 'Recebimento', recebimentoExcluir: 'Recebimento desfeito', recebimentoConferir: 'Conferência de recebimento', entrega: 'Entrega', fechamento: 'Fechamento de caixa', horti: 'Hortifruti', hortiEnviado: 'Pedido de hortifruti enviado',
    hortiCancelar: 'Pedido de hortifruti cancelado', massas: 'Massas', pendencia: 'Pendência', lembreteFeito: 'Lembrete feito', pendenciaResolvida: 'Pendência resolvida' };
  const preso = r => r.recusado || r.tentativas >= DEMAIS;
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
      // Fica guardado no celular na hora: ninguém espera, o envio vai por trás.
      return tx('readwrite', s => s.add(reg)).then(() => { if (window.App) App.mudou(); Fila.atualizarBarra(); Fila.enviar(); return reg.id; });
    },
    listar() { return tx('readonly', s => s.getAll()); },
    async pendente(acoes) { return (await Fila.listar()).some(r => !preso(r) && acoes.includes(r.acao)); },
    remover(id) { return tx('readwrite', s => s.delete(id)); },
    guardar(reg) { return tx('readwrite', s => s.put(reg)); },

    _enviando: false,
    ultimoErro: '',
    async enviar() {
      if (Fila._enviando || !navigator.onLine || !CONFIG.APPS_SCRIPT_URL) { Fila.atualizarBarra(); return; }
      Fila._enviando = true; let foi = 0; const respostas = [], parados = [];
      try {
        const itens = (await Fila.listar()).sort((a, b) => a.id.localeCompare(b.id));
        for (const reg of itens) {
          // Recusado: fica no celular, sem segurar os outros. O que depende dele (ex.: excluir o recebimento que não entrou) espera junto.
          if (reg.recusado) { parados.push(reg.id); continue; }
          if (parados.length) { const txt = JSON.stringify(reg.dados || {}); if (parados.some(id => txt.includes(id))) { parados.push(reg.id); continue; } }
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
            else if (j) { // a planilha respondeu que não: guarda o motivo
              reg.tentativas = (reg.tentativas || 0) + 1; reg.erro = String(j.erro || 'sem motivo').slice(0, 160); reg.recusado = !!j.recusado; await Fila.guardar(reg);
              Fila.ultimoErro = reg.erro; if (!preso(reg)) break; // pode ser passageiro: mantém a ordem e tenta de novo
              parados.push(reg.id);
            } else { Fila.ultimoErro = 'a planilha não respondeu certo (HTTP ' + r.status + ')'; break; }
          } catch (e) { Fila.ultimoErro = 'sem conexão com a planilha'; break; } // tenta de novo depois
        }
      } finally { Fila._enviando = false; if (foi && window.App) App.mudou(); Fila.atualizarBarra(); Carrega.porTras(() => { respostas.forEach(detail => document.dispatchEvent(new CustomEvent('respondido', { detail }))); if (foi) document.dispatchEvent(new CustomEvent('filaEnviada')); }); }
    },

    async atualizarBarra() {
      const barra = document.getElementById('barraFila'); if (!barra) return;
      const itens = await Fila.listar(), n = itens.length, presos = itens.filter(preso);
      barra.classList.toggle('toque', !!presos.length);
      clearTimeout(Fila._barra); if (!n) { barra.hidden = true; return; }
      // Envio normal leva poucos segundos e não mostra nada. A barra só aparece se demorar, falhar ou faltar internet.
      const falta = 6000 - (Date.now() - Math.min(...itens.map(r => +new Date(r.criadoEm))));
      if (navigator.onLine && !presos.length && !Fila.ultimoErro && falta > 0) { barra.hidden = true; Fila._barra = setTimeout(Fila.atualizarBarra, falta + 50); return; }
      barra.hidden = false;
      if (presos.length) {
        barra.textContent = '⚠ ' + presos.length + (presos.length === 1 ? ' registro não foi aceito' : ' registros não foram aceitos') + ' pela planilha' +
          (n > presos.length ? ' e ' + (n - presos.length) + ' aguardando envio' : '') + '. Toque aqui para ver.';
        return;
      }
      if (navigator.onLine && Fila.ultimoErro) {
        barra.textContent = '⚠ ' + n + (n === 1 ? ' registro não enviado' : ' registros não enviados') +
          ' (guardado no celular). Motivo: ' + Fila.ultimoErro + '. Tenta de novo a cada 1 minuto.';
        return;
      }
      barra.textContent = (navigator.onLine ? '⏳ Enviando ' : '📴 Sem internet: ') + n +
        (n === 1 ? ' registro guardado' : ' registros guardados') + (navigator.onLine ? '…' : ' no celular. Envio automático quando voltar.');
    }
  };

  // Toque na barra: mostra o que não foi aceito. Só a Gestão descarta; "Tentar de novo" vale para todos.
  let vendo = false;
  async function verPresos() {
    if (vendo) return; vendo = true;
    try {
      for (const r of (await Fila.listar()).filter(preso)) {
        const q = new Date(r.criadoEm), quando = q.toLocaleDateString('pt-BR') + ' às ' + q.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
        const txt = (NOMES[r.acao] || r.acao) + (r.dados && r.dados.quem ? ' de ' + r.dados.quem : '') + ', ' + quando + '. Motivo: ' + r.erro + '. ';
        const pode = App.ehGestao(), tentar = await App.confirmar(txt + (pode ? 'Descartar apaga este registro do celular e não dá para desfazer.' : 'Se continuar assim, avise a Gestão.'), '🔄 Tentar de novo', pode ? '🗑 Descartar' : 'Voltar', 'Registro não aceito');
        if (!(await Fila.listar()).some(x => x.id === r.id)) continue; // foi enviado enquanto a pergunta estava aberta
        if (tentar) { r.recusado = false; r.tentativas = 0; await Fila.guardar(r); }
        else if (pode && await App.confirmar('Descartar mesmo? ' + txt, '🗑 Descartar', 'Manter guardado')) await Fila.remover(r.id);
      }
    } finally { vendo = false; }
    Fila.ultimoErro = ''; Fila.enviar();
  }
  document.addEventListener('click', e => { if (e.target.id === 'barraFila' && e.target.classList.contains('toque')) verPresos(); });

  window.addEventListener('online', () => Fila.enviar());
  window.addEventListener('offline', () => Fila.atualizarBarra());
  setInterval(() => Fila.enviar(), 60000);
  window.Fila = Fila;
})();
