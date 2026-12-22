// Tela Pendências: equipe registra (o quê, tipo, urgente, foto opcional); lista abertas (urgentes primeiro, dias aberta);
// só a Gestão marca como resolvida (com observação). Tudo passa pela fila offline.
(function () {
  const $ = id => document.getElementById(id);
  const esc = t => String(t == null ? '' : t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  let tipo = '', urgente = null, foto = '', lista = { abertas: [], resolvidas: [] };

  // ---------- Formulário ----------
  $('pTipos').innerHTML = CONFIG.TIPOS_PENDENCIA.map(t => `<button type="button" class="opcao" aria-pressed="false">${esc(t)}</button>`).join('');
  function marcar(grupo, botao) { $(grupo).querySelectorAll('.opcao').forEach(x => x.setAttribute('aria-pressed', String(x === botao))); }
  $('pTipos').addEventListener('click', e => { const b = e.target.closest('.opcao'); if (b) { marcar('pTipos', b); tipo = b.textContent; } });
  $('pUrg').addEventListener('click', e => { const b = e.target.closest('.opcao'); if (b) { marcar('pUrg', b); urgente = b.dataset.v === '1'; } });
  ['pFoto', 'pFotoGal'].forEach(id => $(id).addEventListener('change', async e => {
    const f = e.target.files[0]; if (!f) return;
    foto = await App.reduzirFoto(f); $('pPrevia').src = foto; $('pPrevia').hidden = false;
  }));
  $('pNovaBtn').onclick = () => { $('formPend').hidden = false; $('pNovaBtn').hidden = true; $('pOque').focus(); };
  $('pCancelar').onclick = limpar;
  function erro(m) { $('pErro').textContent = m; $('pErro').hidden = !m; if (m) $('pErro').scrollIntoView({ block: 'center' }); }
  function limpar() {
    $('formPend').reset(); tipo = ''; urgente = null; foto = ''; erro('');
    $('pPrevia').hidden = true; $('formPend').hidden = true; $('pNovaBtn').hidden = false;
    document.querySelectorAll('#formPend .opcao').forEach(x => x.setAttribute('aria-pressed', 'false'));
  }
  $('formPend').addEventListener('submit', async e => {
    e.preventDefault();
    const oque = $('pOque').value.trim();
    if (oque.length < 3) return erro('Escreva o que aconteceu.');
    if (!tipo) return erro('Escolha o tipo.');
    if (urgente === null) return erro('Diga se é urgente.');
    erro('');
    if (!await App.confirmar('Tem certeza que quer registrar esta pendência?\n\n' + (urgente ? 'URGENTE: ' : '') + oque, '✓ Registrar', 'Voltar')) return;
    const dados = { quem: App.usuario(), quando: new Date().toISOString(), oque, tipo, urgente, foto };
    const id = await Fila.adicionar('pendencia', dados);
    // Aparece na lista na hora (mesmo sem internet), até a planilha devolver.
    const locais = JSON.parse(localStorage.getItem('pendLocal') || '[]');
    locais.push({ id, aberta: dados.quando, quem: dados.quem, oque, tipo, urgente, status: 'Aberta', local: true });
    localStorage.setItem('pendLocal', JSON.stringify(locais.slice(-50)));
    App.toast(urgente ? '✓ Registrada. Urgente: o Rodrigo recebe e-mail agora.' : '✓ Pendência registrada.');
    limpar(); desenhar();
  });

  // ---------- Lista ----------
  const dias = iso => { const d = Math.floor((Date.now() - new Date(iso)) / 864e5); return d <= 0 ? 'hoje' : d === 1 ? 'há 1 dia' : `há ${d} dias`; };
  function abertas() {
    const resolvidasAqui = JSON.parse(localStorage.getItem('pendResolvidasAqui') || '[]');
    const ids = new Set(lista.abertas.map(p => p.id).concat(lista.resolvidas.map(p => p.id)));
    const locais = JSON.parse(localStorage.getItem('pendLocal') || '[]').filter(p => !ids.has(p.id));
    localStorage.setItem('pendLocal', JSON.stringify(locais));
    return [...locais, ...lista.abertas].filter(p => !resolvidasAqui.includes(p.id))
      .sort((a, b) => (b.urgente - a.urgente) || String(a.aberta).localeCompare(String(b.aberta)));
  }
  function cartao(p, aberta) {
    const gestao = App.ehGestao();
    return `<div class="cartao ${p.urgente && aberta ? 'destaque' : ''}" data-id="${esc(p.id)}">
      ${p.urgente && aberta ? '<b class="selo">⚠ URGENTE</b>' : ''}
      <div class="cartao-topo"><b>${esc(p.oque)}</b>
        <small>${esc(p.tipo)} • ${esc(p.quem)} • ${aberta ? dias(p.aberta) : 'resolvida ' + dias(p.resolvida) + (p.por ? ' por ' + esc(p.por) : '')}${p.local ? ' • ⏳ enviando' : ''}</small>
        ${p.obs ? `<small>Obs.: ${esc(p.obs)}</small>` : ''}
        ${p.foto && /^https:\/\/(drive|docs)\.google\.com\//.test(p.foto) ? `<a class="btn-link" href="${esc(p.foto)}" target="_blank" rel="noopener">📷 ver foto</a>` : ''}</div>
      ${aberta && gestao && !p.local ? `<div class="resolver">
        <input class="campo" placeholder="Obs. (opcional): o que foi feito" data-obs="${esc(p.id)}">
        <button type="button" class="btn-acao forte" data-resolver="${esc(p.id)}">✓ Marcar resolvida</button></div>` : ''}
    </div>`;
  }
  function desenhar() {
    const ab = abertas();
    $('pTitAbertas').textContent = `Abertas (${ab.length})`;
    $('pAbertas').innerHTML = ab.length ? ab.map(p => cartao(p, true)).join('') : '<p class="info">✓ Nada pendente agora.</p>';
    $('pResolvidas').innerHTML = lista.resolvidas.length ? lista.resolvidas.map(p => cartao(p, false)).join('') : '<p class="info">Nenhuma ainda.</p>';
  }
  $('pAbertas').addEventListener('click', async e => {
    const b = e.target.closest('[data-resolver]'); if (!b) return;
    const id = b.dataset.resolver;
    const obs = (document.querySelector(`[data-obs="${CSS.escape(id)}"]`) || {}).value || '';
    if (!await App.confirmar('Marcar esta pendência como resolvida?', '✓ Resolvida', 'Voltar')) return;
    await Fila.adicionar('pendenciaResolvida', { idPend: id, quem: App.usuario(), obs: obs.trim() });
    const r = JSON.parse(localStorage.getItem('pendResolvidasAqui') || '[]'); r.push(id);
    localStorage.setItem('pendResolvidasAqui', JSON.stringify(r.slice(-100)));
    App.toast('✓ Marcada como resolvida.'); desenhar();
  });

  async function carregar() {
    lista = JSON.parse(localStorage.getItem('pendencias') || '{"abertas":[],"resolvidas":[]}');
    desenhar();
    if (navigator.onLine && CONFIG.APPS_SCRIPT_URL) {
      try {
        const j = await (await fetch(CONFIG.APPS_SCRIPT_URL + '?acao=pendencias')).json();
        if (j.ok) { lista = { abertas: j.abertas || [], resolvidas: j.resolvidas || [] }; localStorage.setItem('pendencias', JSON.stringify(lista)); }
      } catch (e) { /* usa a lista guardada */ }
    }
    $('pInfo').textContent = navigator.onLine ? '' : '📴 Sem internet: lista guardada no celular. O que registrar vai depois.';
    desenhar();
  }
  document.addEventListener('tela', e => { if (e.detail === 'pendencias') carregar(); });
  if (!$('tela-pendencias').hidden) carregar();
})();
