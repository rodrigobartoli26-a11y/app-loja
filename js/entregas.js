// Tela Entregas (Gestão): pedidos aguardando entrega e conferência pedido × nota.
// Chegou (falta nota) / Atrasou (nova data) / Cancelado; o que faltou na nota: Vai chegar depois / Encerrar.
(function () {
  const $ = id => document.getElementById(id);
  const esc = t => String(t == null ? '' : t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const fmt = n => String(Math.round(n * 100) / 100).replace('.', ',');
  const ddmm = iso => iso ? iso.slice(8, 10) + '/' + iso.slice(5, 7) : '?';
  const dias = (a, b) => Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / 864e5);
  let dados = null, verRecebidos = false, alvo = null;

  function situacao(g) {
    const st = g.itens.map(i => i.status);
    if (st.includes('Faltou')) return '⚠ chegou faltando item';
    if (st.includes('Chegou, falta nota')) return '📄 chegou, falta lançar a nota';
    if (st.includes('Aguardando entrega')) {
      const d = g.prev ? dias(g.prev, dados.hoje) : 0;
      return d > 0 ? '⚠ atrasado ' + d + ' dia' + (d > 1 ? 's' : '') : d === 0 ? '⏳ chega hoje' : '⏳ aguardando';
    }
    return '✓ recebido';
  }
  function cartao(g) {
    const aguard = g.itens.some(i => i.status === 'Aguardando entrega');
    const itens = g.itens.map(i => i.status === 'Faltou'
      ? `<div class="ent-falta"><span>⚠ <b>${esc(i.item)}</b>: pediu ${fmt(i.qtd)}, chegou ${fmt(i.chegou || 0)}</span>
         <div class="dois"><button type="button" class="btn-acao" data-a="depois" data-p="${esc(g.id)}" data-i="${esc(i.item)}">📅 Vai chegar depois</button><button type="button" class="btn-acao" data-a="encerrar" data-p="${esc(g.id)}" data-i="${esc(i.item)}">✕ Encerrar</button></div></div>`
      : `<li>${esc(i.item)}: <b>${fmt(i.qtd)}</b>${i.status === 'Recebido' ? ' ✓' : ''}</li>`);
    return `<div class="cartao${aguard && situacao(g).startsWith('⚠') ? ' destaque' : ''}">
      <div class="cartao-topo"><b>${esc(g.forn)} – pedido de ${ddmm(g.feito)}</b><small>previsto ${ddmm(g.prev)} · <b>${situacao(g)}</b></small></div>
      <ul class="ent-itens">${itens.filter(x => x.startsWith('<li')).join('')}</ul>${itens.filter(x => !x.startsWith('<li')).join('')}
      ${aguard ? `<div class="acoes"><button type="button" class="btn-acao forte" data-a="chegou" data-p="${esc(g.id)}">✓ Chegou</button><button type="button" class="btn-acao" data-a="atrasou" data-p="${esc(g.id)}">📅 Atrasou</button><button type="button" class="btn-acao" data-a="cancelado" data-p="${esc(g.id)}">✕ Cancelado</button></div>
        <small class="nota">✓ Chegou = a mercadoria veio mas a nota ainda não foi lançada (vira aviso para a loja mandar a nota).</small>` : ''}</div>`;
  }
  function desenhar() {
    if (!dados) return;
    const ativos = dados.pedidos.filter(g => g.itens.some(i => i.status !== 'Recebido')), rec = dados.pedidos.filter(g => !ativos.includes(g));
    $('enLista').innerHTML = (ativos.length ? ativos.map(cartao).join('') : '<p class="info">✓ Nenhuma entrega pendente.</p>') +
      (rec.length ? `<button type="button" class="btn-link" id="enVerRec">${verRecebidos ? '▴ Esconder' : '▾ Ver'} recebidos (últimos 10 dias): ${rec.length}</button>` + (verRecebidos ? rec.map(cartao).join('') : '') : '');
  }
  function aplicar(d) {
    const g = dados.pedidos.find(x => x.id === d.pedido); if (!g) return;
    g.itens.forEach(i => {
      if (d.item && i.item !== d.item) return;
      if (d.acao === 'chegou' && i.status === 'Aguardando entrega') i.status = 'Chegou, falta nota';
      if (d.acao === 'atrasou' && i.status === 'Aguardando entrega') g.prev = d.data;
      if (d.acao === 'cancelado' && i.status === 'Aguardando entrega') i.status = 'Cancelado';
      if (d.acao === 'encerrar' && i.status === 'Faltou') i.status = 'Faltou – encerrado';
      if (d.acao === 'depois' && i.status === 'Faltou') { i.qtd = i.qtd - (i.chegou || 0); i.status = 'Aguardando entrega'; g.prev = d.data; }
    });
    g.itens = g.itens.filter(i => ['Cancelado', 'Faltou – encerrado'].indexOf(i.status) < 0);
    if (!g.itens.length) dados.pedidos = dados.pedidos.filter(x => x !== g);
  }
  async function enviar(d) {
    d.quem = App.usuario();
    await Fila.adicionar('entrega', d); aplicar(d); desenhar();
    App.toast(navigator.onLine ? '✓ Registrado.' : '✓ Guardado. Vai sozinho quando voltar a internet.');
  }
  $('enLista').addEventListener('click', async e => {
    if (e.target.id === 'enVerRec') { verRecebidos = !verRecebidos; desenhar(); return; }
    const b = e.target.closest('[data-a]'); if (!b) return;
    const d = { pedido: b.dataset.p, acao: b.dataset.a, item: b.dataset.i || '' }, g = dados.pedidos.find(x => x.id === d.pedido);
    if (d.acao === 'atrasou' || d.acao === 'depois') {
      alvo = d; $('enDataTit').textContent = (d.acao === 'depois' ? d.item + ' – quando chega o que faltou?' : g.forn + ' – nova previsão de entrega');
      const t = new Date(Date.now() + 864e5); $('enData').value = new Date(t - t.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
      $('enDlg').hidden = false; return;
    }
    const txt = { chegou: 'A mercadoria de ' + g.forn + ' chegou, mas a nota ainda não foi lançada? A loja recebe aviso para mandar a nota.', cancelado: 'Cancelar o pedido de ' + g.forn + ' de ' + ddmm(g.feito) + '?', encerrar: 'Encerrar ' + d.item + '? O que faltou não vai mais chegar.' }[d.acao];
    if (await App.confirmar(txt, { chegou: '✓ Chegou', cancelado: '✕ Cancelar pedido', encerrar: '✕ Encerrar' }[d.acao], 'Voltar')) enviar(d);
  });
  $('enCancelar').onclick = () => { $('enDlg').hidden = true; alvo = null; };
  $('enOk').onclick = () => { if (!$('enData').value) return; $('enDlg').hidden = true; alvo.data = $('enData').value; enviar(alvo); alvo = null; };

  document.addEventListener('tela', async e => {
    if (e.detail !== 'entregas') return;
    if (!App.ehGestao()) { location.hash = '#inicio'; return; }
    dados = JSON.parse(localStorage.getItem('entDados') || 'null'); desenhar();
    if (!dados) $('enLista').innerHTML = '<p class="info">Carregando…</p>';
    if (navigator.onLine && CONFIG.APPS_SCRIPT_URL) {
      try { const j = await (await fetch(CONFIG.APPS_SCRIPT_URL + '?acao=entregas')).json(); if (j.ok) { dados = j; localStorage.setItem('entDados', JSON.stringify(j)); desenhar(); } } catch (err) { /* usa a guardada */ }
    }
  });
})();
