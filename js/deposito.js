// Tela Buscar no depósito: 1) monta a lista (itens + quantidade); 2) no depósito marca o que pegou;
// 3) Concluir → só o que foi marcado vira Baixa. Várias listas por dia; tudo fica no celular até concluir.
(function () {
  const $ = id => document.getElementById(id);
  const esc = t => String(t == null ? '' : t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const num = v => { const n = Number(String(v).replace(',', '.')); return String(v).trim() === '' || isNaN(n) ? null : n; };
  const fmt = n => n == null ? '' : String(Math.round(n * 100) / 100).replace('.', ',');
  const nrm = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const passo = it => { const p = (CONFIG.PASSOS || []).find(x => new RegExp(x.re, 'i').test(it)); return p ? p.passo : 1; };
  let dados = null, listas = JSON.parse(localStorage.getItem('depListas') || '[]'), atual = null, busca = '';
  const guardar = () => localStorage.setItem('depListas', JSON.stringify(listas));
  const lista = () => dados ? (dados.itensDeposito || dados.itens) : [];
  const outros = () => dados ? (dados.outrosDeposito || []) : [];
  const info = it => (dados && (lista().find(x => x.item === it) || outros().find(x => x.item === it))) || { item: it, un: '', local: 'Outros itens' };
  let abertos = {}; // grupos (locais) abertos na tela de montar
  const hora = iso => new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

  let modoAtual = ''; // só volta ao topo quando troca de etapa, não a cada toque num item
  function mostrar(modo) { ['dInicio', 'dMontar', 'dPegar'].forEach(id => { $(id).hidden = id !== modo; }); if (modo !== modoAtual) window.scrollTo(0, 0); modoAtual = modo; }

  // ---------- Início: listas abertas ----------
  function desenharInicio() {
    mostrar('dInicio');
    $('dAbertas').innerHTML = listas.length ? listas.map((l, i) => {
      const n = Object.keys(l.itens).length, ok = Object.keys(l.peguei || {}).length;
      return `<button type="button" class="botao-lista" data-abrir="${i}"><b>Lista das ${hora(l.criada)} • ${esc(l.quem)}</b><small>${n} itens • pegou ${ok}</small></button>`;
    }).join('') : '<p class="dica">Nenhuma lista aberta.</p>';
  }
  $('dNova').onclick = () => { atual = { criada: new Date().toISOString(), quem: App.usuario(), itens: {}, peguei: {} }; busca = ''; abertos = {}; $('dBusca').value = ''; desenharMontar(); };
  $('dAbertas').addEventListener('click', e => { const b = e.target.closest('[data-abrir]'); if (b) { atual = listas[Number(b.dataset.abrir)]; desenharPegar(); } });

  // ---------- 1. Montar ----------
  function linhaItem(i) {
    const v = atual.itens[i.item];
    return `<div class="item-cont${v ? ' feito' : ''}"><div class="nome"><b>${esc(i.item)}</b><small>${esc(i.un)}${i.min != null && !isNaN(i.min) ? ' • mínimo no quiosque: ' + fmt(i.min) : ''}</small></div>
        <div class="cont-acoes"><div class="linha-passo mini">
          <button type="button" class="btn-passo" data-item="${esc(i.item)}" data-d="-1" aria-label="Menos">−</button>
          <input class="campo num" inputmode="decimal" data-item="${esc(i.item)}" value="${fmt(v)}" placeholder="0" aria-label="Quantidade de ${esc(i.item)}">
          <button type="button" class="btn-passo" data-item="${esc(i.item)}" data-d="1" aria-label="Mais">+</button></div></div></div>`;
  }
  // Sem busca: grupos por local (Caixa, Geladeira…) que abrem e fecham ao tocar no nome. Com busca: lista corrida (inclui itens fora da lista).
  function desenharMontar() {
    mostrar('dMontar');
    const q = nrm(busca).trim();
    const escolhidos = Object.keys(atual.itens);
    $('dResumo').textContent = escolhidos.length ? `Na lista: ${escolhidos.length} ite${escolhidos.length > 1 ? 'ns' : 'm'}` : 'Toque no nome do lugar para abrir. Depois toque em + nos itens.';
    if (q) {
      const achou = lista().concat(outros()).filter(i => nrm(i.item).includes(q));
      $('dItens').innerHTML = achou.map(linhaItem).join('') || '<p class="dica">Nenhum item com esse nome.</p>';
      return;
    }
    const grupos = [];
    lista().forEach(i => { let g = grupos.find(x => x.local === i.local); if (!g) grupos.push(g = { local: i.local, itens: [] }); g.itens.push(i); });
    $('dItens').innerHTML = grupos.map(g => {
      const n = g.itens.filter(i => atual.itens[i.item]).length, ab = !!abertos[g.local];
      return `<button type="button" class="grupo-cab${ab ? ' aberto' : ''}${n ? ' tem' : ''}" data-grupo="${esc(g.local)}" aria-expanded="${ab}">
          <span class="seta" aria-hidden="true">${ab ? '▾' : '▸'}</span><b>${esc(g.local)}</b><small>${n ? '✓ ' + n + ' na lista' : g.itens.length + (g.itens.length > 1 ? ' itens' : ' item')}</small></button>` +
        (ab ? `<div class="grupo-corpo">${g.itens.map(linhaItem).join('')}<button type="button" class="btn-link grupo-fechar" data-grupo="${esc(g.local)}">▴ Fechar ${esc(g.local)}</button></div>` : '');
    }).join('');
  }
  $('dItens').addEventListener('click', e => {
    const g = e.target.closest('[data-grupo]'); if (!g) return;
    const k = g.dataset.grupo; abertos[k] = !abertos[k]; desenharMontar();
    if (!abertos[k]) { const c = [...$('dItens').querySelectorAll('.grupo-cab')].find(b => b.dataset.grupo === k); if (c) c.scrollIntoView({ block: 'start' }); }
  });
  $('dBusca').addEventListener('input', () => { busca = $('dBusca').value; desenharMontar(); $('dBusca').focus(); });
  function por(it, v) { if (v > 0) atual.itens[it] = v; else delete atual.itens[it]; }
  $('dItens').addEventListener('click', e => {
    const b = e.target.closest('.btn-passo'); if (!b) return;
    const it = b.dataset.item; por(it, Math.max(0, Math.round(((atual.itens[it] || 0) + Number(b.dataset.d) * passo(it)) * 100) / 100));
    desenharMontar();
  });
  $('dItens').addEventListener('change', e => { const i = e.target.closest('input[data-item]'); if (i) { por(i.dataset.item, num(i.value) || 0); desenharMontar(); } });
  $('dIr').onclick = () => {
    if (!Object.keys(atual.itens).length) return App.toast('⚠ Coloque pelo menos 1 item.');
    if (!listas.includes(atual)) listas.push(atual);
    guardar(); desenharPegar();
  };
  $('dCancelarMontar').onclick = () => { atual = null; desenharInicio(); };

  // ---------- 2. No depósito: marcar o que pegou ----------
  function emOrdem(itens) {
    const ord = it => { const i = dados ? lista().findIndex(x => x.item === it) : -1; return i < 0 ? 9999 : i; };
    return itens.sort((a, b) => ord(a) - ord(b));
  }
  function desenharPegar() {
    mostrar('dPegar');
    const itens = emOrdem(Object.keys(atual.itens));
    let local = '';
    $('dLista').innerHTML = itens.map(it => {
      const inf = info(it), pegou = atual.peguei[it] != null;
      const cab = inf.local !== local ? `<h2 class="secao">${esc(local = inf.local)}</h2>` : '';
      return cab + `<div class="pegar${pegou ? ' feito' : ''}">
        <button type="button" class="check-grande" data-pegar="${esc(it)}" aria-pressed="${pegou}" aria-label="${pegou ? 'Peguei' : 'Ainda não peguei'}, ${esc(it)}">${pegou ? '✓' : ''}</button>
        <span><b>${esc(it)}</b><small>${esc(inf.un)}</small></span>
        ${pegou ? `<div class="linha-passo mini"><button type="button" class="btn-passo" data-p="${esc(it)}" data-d="-1" aria-label="Pegou menos">−</button><b class="qtd-grande">${fmt(atual.peguei[it])}</b><button type="button" class="btn-passo" data-p="${esc(it)}" data-d="1" aria-label="Pegou mais">+</button></div>`
          : `<b class="qtd-grande">${fmt(atual.itens[it])}</b>`}</div>`;
    }).join('');
    const n = Object.keys(atual.peguei).length;
    $('dProg').textContent = `Pegou ${n} de ${itens.length}`;
  }
  $('dLista').addEventListener('click', e => {
    const c = e.target.closest('[data-pegar]'), m = e.target.closest('[data-p]');
    if (c) { const it = c.dataset.pegar; if (atual.peguei[it] != null) delete atual.peguei[it]; else atual.peguei[it] = atual.itens[it]; guardar(); desenharPegar(); }
    if (m) {
      const it = m.dataset.p, v = Math.round(((atual.peguei[it] || 0) + Number(m.dataset.d) * passo(it)) * 100) / 100;
      if (v > 0) atual.peguei[it] = v; else delete atual.peguei[it]; guardar(); desenharPegar();
    }
  });
  $('dEditar').onclick = () => desenharMontar();
  // Manda a lista como imagem, separada por lugar (mesmo visual das outras imagens do app).
  $('dEnviarImg').onclick = () => {
    const itens = emOrdem(Object.keys(atual.itens)).map(it => { const i = info(it); return { item: it, un: i.un, qtd: atual.itens[it], grupo: i.local }; });
    Envio.enviarImagem('', itens, { titulo: 'BUSCAR NO DEPÓSITO', fim: ' · lista de ' + (atual.quem || App.usuario()), nome: 'Buscar no deposito' });
  };
  $('dConcluir').onclick = async () => {
    const pegou = Object.keys(atual.peguei), falta = Object.keys(atual.itens).filter(it => atual.peguei[it] == null);
    if (!pegou.length) {
      if (await App.confirmar('Nada marcado. Apagar esta lista?', 'Apagar lista')) { listas = listas.filter(l => l !== atual); guardar(); atual = null; desenharInicio(); }
      return;
    }
    // Conferência antes da baixa: mostra o que vai sair do estoque e o que não pegou. "Voltar" deixa corrigir na lista.
    const fmt = q => String(q).replace('.', ',');
    const txt = 'Vai sair do estoque:\n' + pegou.map(it => '• ' + it + ' – ' + fmt(atual.peguei[it])).join('\n') +
      (falta.length ? '\n\nNão pegou (fica no estoque):\n' + falta.map(it => '• ' + it).join('\n') : '') + '\n\nEstá certo?';
    if (!(await App.confirmar(txt, '✓ OK, dar baixa', '◀ Voltar e corrigir'))) return;
    await Fila.adicionar('deposito', { quem: App.usuario(), quando: new Date().toISOString(), itens: pegou.map(it => ({ item: it, qtd: atual.peguei[it] })) });
    listas = listas.filter(l => l !== atual); guardar(); atual = null;
    App.toast(navigator.onLine ? '✓ Baixa registrada.' : '✓ Guardado no celular. Vai sozinho quando voltar a internet.');
    desenharInicio();
  };
  $('dApagar').onclick = async () => {
    if (await App.confirmar('Apagar esta lista? Nada sai do estoque.')) { listas = listas.filter(l => l !== atual); guardar(); atual = null; desenharInicio(); }
  };

  async function abrir() {
    dados = JSON.parse(localStorage.getItem('contagemDados') || 'null');
    desenharInicio();
    if (navigator.onLine && CONFIG.APPS_SCRIPT_URL) {
      try { const j = await (await fetch(CONFIG.APPS_SCRIPT_URL + '?acao=contagem')).json(); if (j.ok) { dados = j; localStorage.setItem('contagemDados', JSON.stringify(j)); } } catch (e) { /* guardada */ }
    }
    $('dInfo').textContent = !dados ? '⚠ Sem internet e sem lista de itens guardada. Abra com internet uma vez.' : '';
    if (!$('dMontar').hidden) desenharMontar();
  }
  document.addEventListener('tela', e => { if (e.detail === 'deposito') abrir(); });
  if (!$('tela-deposito').hidden) abrir();
})();
