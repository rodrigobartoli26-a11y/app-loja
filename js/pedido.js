// Tela Pedido a fornecedores (Gestão). Grupos por fornecedor: o que vai no pedido primeiro, sugerido grande ao lado do campo,
// trocar fornecedor só desta vez. Duas etapas: 1. Ajustar → ✓ Concluído → 2. Pedir, com Enviar / Copiar, Feito → pergunta a previsão de entrega e recolhe o grupo.
(function () {
  const $ = id => document.getElementById(id);
  const esc = t => String(t == null ? '' : t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const num = v => { const n = Number(String(v).replace(',', '.')); return String(v).trim() === '' || isNaN(n) ? null : n; };
  const fmt = n => n == null ? '' : String(Math.round(n * 100) / 100).replace('.', ',');
  const reais = v => 'R$ ' + Number(v).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+,)/g, '.');
  let dados = null, aj = {}, fo = {}, todos = {};
  // Frango e carne são comprados crus: na planilha a conta é em pacotes prontos (i.cru.rend = quanto rende); na tela e no
  // pedido vai em kg cru, de 5 em 5 kg. Só converte na entrada (preparar) e na saída (pacotes).
  const kgCru = (pct, c) => Math.ceil(Math.round(pct / c.rend / 5 * 1000) / 1000) * 5;
  const pacotes = (kg, c) => Math.round(kg * c.rend * 100) / 100;
  function preparar(j) {
    j.itens.forEach(i => { if (!i.cru) return;
      i.pct = i.sug; i.sug = kgCru(i.sug, i.cru); if (i.aj != null) i.aj = Math.round(i.aj / i.cru.rend * 100) / 100;
      i.un = 'kg cru'; i.mult = 5; if (i.preco != null) i.preco = i.preco * i.cru.rend; });
    return j;
  }
  const fornDe = i => fo[i.item] != null ? (fo[i.item] || i.padrao) : i.forn;
  const finalDe = i => aj[i.item] !== undefined ? (aj[i.item] == null ? i.sug : aj[i.item]) : (i.aj != null ? i.aj : i.sug);
  const salvarLocal = () => localStorage.setItem('pedidoRascunho2', JSON.stringify({ aj, fo }));
  const feitoDe = f => (dados.forn.find(x => x.nome === f) || {}).feito;

  // Etapa 2 só abre depois do ✓ Concluído; vale para a contagem da semana. Contagem nova volta para a 1.
  let etapa = 'ajustar';
  const concluido = () => !!dados && localStorage.getItem('pedidoConcluido') === String(dados.dataContagem);
  function mostrarEtapa() {
    if (!concluido()) etapa = 'ajustar';
    const pedir = etapa === 'pedir';
    $('pdAba1').setAttribute('aria-selected', String(!pedir)); $('pdAba2').setAttribute('aria-selected', String(pedir)); $('pdAba2').disabled = !concluido();
    $('pdLista').hidden = pedir; $('pdEnviar').hidden = !pedir; $('pdConcluir').hidden = pedir || !dados;
  }
  const irPara = e => { etapa = e; desenhar(); window.scrollTo(0, 0); };

  function grupos() {
    const g = {};
    dados.itens.forEach(i => { const f = fornDe(i); (g[f] = g[f] || []).push(i); });
    return dados.forn.filter(f => g[f.nome] && g[f.nome].length).map(f => ({ f, itens: g[f.nome] }));
  }
  let trocando = null;
  function linha(i, f) {
    const fin = finalDe(i), mud = fin !== i.sug, troc = fo[i.item];
    return `<div class="ped-linha${fin > 0 ? ' vai' : ''}">
      <div class="nome"><b>${esc(App.nome(i.item))}</b><small>${esc([App.detalhe(i.item, i.un), App.marcas(i.item)].filter(Boolean).join(' · '))}</small><small>tem <b class="num-tem">${i.est == null ? '?' : fmt(i.est)}</b> sug. <b class="num-sug">${fmt(i.sug)}</b>${mud ? ' • ✏' : ''}${troc ? ' • ⇄ ' + esc(f.curto) : ''}</small>
        ${i.cru ? `<small class="cru">${fmt(fin)} kg CRU ≈ ${fmt(pacotes(fin, i.cru))} pacotes prontos${i.pct ? ' (falta ' + fmt(i.pct) + ')' : ''}</small>` : ''}</div>
      <button type="button" class="btn-troca" data-abrirtroca="${esc(i.item)}" aria-label="Trocar fornecedor de ${esc(App.nome(i.item))}">⇄</button>
      <div class="linha-passo mini">
        <button type="button" class="btn-passo" data-item="${esc(i.item)}" data-d="-1" aria-label="Menos">−</button>
        <input class="campo num" inputmode="decimal" data-item="${esc(i.item)}" value="${fmt(fin)}" aria-label="Pedir de ${esc(App.nome(i.item))}">
        <button type="button" class="btn-passo" data-item="${esc(i.item)}" data-d="1" aria-label="Mais">+</button></div>
      ${trocando === i.item ? `<select class="campo trocar" data-trocar="${esc(i.item)}" aria-label="Trocar fornecedor de ${esc(App.nome(i.item))}">
        <option value="">Pedir de outro fornecedor só desta vez…</option>${dados.forn.filter(x => x.nome !== fornDe(i)).map(x => `<option value="${esc(x.nome)}">${esc(x.curto)}</option>`).join('')}
        ${troc ? '<option value="-">↩ Voltar ao fornecedor padrão</option>' : ''}</select>` : ''}</div>`;
  }
  // O que está em Ajustes › Fornecedores: dias, pedido mínimo, com quem falar, como paga.
  const infoDe = f => { const x = f.info; if (!x) return ''; const l = [x.dias && 'Pedir: ' + x.dias, x.minimo && 'Mínimo ' + reais(x.minimo), x.contato && 'Falar com ' + x.contato, x.paga && 'Paga: ' + x.paga, x.obs].filter(Boolean); return l.length ? `<p class="dica ped-info">${esc(l.join(' · '))}</p>` : ''; };
  const abaixo = (f, total) => f.info && f.info.minimo && total && total < f.info.minimo ? `<p class="aviso">Pedido mínimo ${reais(f.info.minimo)}. Pela estimativa, faltam ${reais(f.info.minimo - total)}.</p>` : '';
  function desenhar() {
    mostrarEtapa(); if (!dados) return;
    const gs = grupos(), abertos = gs.filter(g => !g.f.feito), feitos = gs.filter(g => g.f.feito);
    const vaiDe = g => g.itens.filter(i => finalDe(i) > 0);
    const totalDe = g => vaiDe(g).reduce((a, i) => a + (i.preco || 0) * finalDe(i), 0);
    $('pdLista').innerHTML = abertos.map(g => {
      const vai = vaiDe(g), resto = g.itens.filter(i => !(finalDe(i) > 0));
      return `<div class="cartao ped-grupo"><div class="cartao-topo"><b>${esc(g.f.curto)}</b><small>${vai.length} no pedido</small></div>${infoDe(g.f)}
        ${vai.map(i => linha(i, g.f)).join('') || '<p class="dica">Nada a pedir pela sugestão.</p>'}
        ${resto.length ? `<button type="button" class="btn-link" data-todos="${esc(g.f.nome)}">${todos[g.f.nome] ? '▴ Esconder' : '▾ Ver'} ${resto.length === 1 ? 'mais 1 item' : 'os outros ' + resto.length + ' itens'}</button>${todos[g.f.nome] ? resto.map(i => linha(i, g.f)).join('') : ''}` : ''}</div>`;
    }).join('') || '<p class="info">✓ Todos os pedidos desta semana já foram feitos.</p>';
    // 2. Pedir
    const prontos = abertos.filter(g => vaiDe(g).length);
    $('pdEnviar').innerHTML = (prontos.length || feitos.length ? '' : '<p class="info">Nenhum item no pedido. Volte em "1. Ajustar".</p>') + prontos.map(g => `<div class="cartao ped-resumo">
        <div class="cartao-topo"><b>${esc(g.f.curto)}</b><small>${vaiDe(g).length} ite${vaiDe(g).length === 1 ? "m" : "ns"}${totalDe(g) ? ' • ≈ ' + reais(totalDe(g)) : ''}</small></div>${abaixo(g.f, totalDe(g))}
        <ul>${vaiDe(g).map(i => `<li>${esc(App.nome(nomeDe(i)))}${i.cru ? '' : ' <small>' + esc(App.detalhe(i.item, i.un)) + '</small>'}: <b>${fmt(finalDe(i))}</b>${i.cru ? ' kg' : ''}</li>`).join('')}</ul>
        ${Envio.botoes(esc(g.f.nome))}</div>`).join('') +
      (feitos.length ? '<h2 class="secao">Pedidos feitos nesta semana</h2><p class="dica">Saem daqui na próxima contagem semanal. Depois ficam só no Histórico do dia.</p>' : '') +
      feitos.map(g => Envio.feito(esc(g.f.nome), esc(g.f.curto), vaiDe(g).length, g.f.travado)).join('');
    $('pdInfo').textContent = 'Sugestão da contagem de ' + (dados.dataContagem || '?') + (etapa === 'pedir' ? '. Envie a cada fornecedor e toque em ✓ Feito.' : '. Ajuste as quantidades e toque em ✓ Concluído no fim da lista.');
  }
  // Itens que vão no pedido do fornecedor, no formato do Envio.
  const itensDe = f => { const g = grupos().find(x => x.f.nome === f); return g ? g.itens.filter(i => finalDe(i) > 0).map(i => ({ item: nomeDe(i), un: i.cru ? 'kg' : i.un, qtd: finalDe(i) })) : []; };
  const nomeDe = i => i.cru ? i.cru.nome : i.item;
  // Para a planilha: sempre o item do Cadastro e, nas carnes, em pacotes prontos (é assim que a nota dá entrada).
  const paraPlanilha = f => grupos().find(x => x.f.nome === f).itens.filter(i => finalDe(i) > 0).map(i => ({ item: i.item, qtd: i.cru ? pacotes(finalDe(i), i.cru) : finalDe(i) }));
  const curtoDe = f => (dados.forn.find(x => x.nome === f) || {}).curto || f;
  function salvarRemoto(nomes) {
    const a = {}, f = {};
    dados.itens.forEach(i => { if (!nomes || nomes.includes(fornDe(i)) || nomes.includes(i.forn)) {
      if (aj[i.item] !== undefined) a[i.item] = aj[i.item] == null ? '' : i.cru ? pacotes(aj[i.item], i.cru) : aj[i.item];
      if (fo[i.item] !== undefined) f[i.item] = fo[i.item]; } });
    return { ajustes: a, fornecedores: f };
  }
  function setar(it, v) { const i = dados.itens.find(x => x.item === it); aj[it] = v == null || v === i.sug ? null : Math.max(0, v); salvarLocal(); }
  async function clique(e) {
    const tr = e.target.closest('[data-abrirtroca]'); if (tr) { trocando = trocando === tr.dataset.abrirtroca ? null : tr.dataset.abrirtroca; desenhar(); const s = trocando && $('pdLista').querySelector('select[data-trocar]'); if (s) Escolher.abrir(s); return; }
    const b = e.target.closest('.btn-passo');
    if (b) { const i = dados.itens.find(x => x.item === b.dataset.item); setar(i.item, Math.round((finalDe(i) + Number(b.dataset.d) * (i.mult || 1)) * 100) / 100); desenhar(); return; }
    const t = e.target.closest('[data-todos]'); if (t) { todos[t.dataset.todos] = !todos[t.dataset.todos]; desenhar(); return; }
    const im = e.target.closest('[data-imagem]'); if (im) return Envio.enviarImagem(curtoDe(im.dataset.imagem), itensDe(im.dataset.imagem));
    const c = e.target.closest('[data-copiar]'); if (c) return Envio.copiar(itensDe(c.dataset.copiar));
    const fe = e.target.closest('[data-feito]');
    if (fe) { abrirPrevisao(fe.dataset.feito); return; }
    const de = e.target.closest('[data-desfazer]');
    if (de && await App.confirmar('Tem certeza que quer reabrir o pedido de ' + de.textContent.split('–')[0].replace('✓', '').trim() + '?', '↩ Reabrir')) {
      const f = dados.forn.find(x => x.nome === de.dataset.desfazer); f.feito = false;
      await Fila.adicionar('pedidoFeito', { quem: App.usuario(), quando: new Date().toISOString(), forn: f.nome, feito: false });
      guardarDados(); desenhar();
    }
  }
  $('pdAba1').onclick = () => irPara('ajustar');
  $('pdAba2').onclick = () => irPara('pedir');
  $('pdConcluir').onclick = () => { localStorage.setItem('pedidoConcluido', String(dados.dataContagem)); irPara('pedir'); };
  $('pdLista').addEventListener('click', clique);
  $('pdEnviar').addEventListener('click', clique);
  $('pdLista').addEventListener('change', e => {
    const i = e.target.closest('input[data-item]'); if (i) { setar(i.dataset.item, num(i.value)); desenhar(); return; }
    const s = e.target.closest('select[data-trocar]');
    if (s && s.value) { fo[s.dataset.trocar] = s.value === '-' ? '' : s.value; trocando = null; salvarLocal(); desenhar(); }
  });

  // ---------- Feito: previsão de entrega ----------
  async function abrirPrevisao(f) {
    const previsao = await Envio.previsao(f, curtoDe(f)); if (!previsao) return;
    const itens = paraPlanilha(f);
    await Fila.adicionar('pedidoFeito', Object.assign({ quem: App.usuario(), quando: new Date().toISOString(), forn: f, feito: true, previsao, itens }, salvarRemoto([f])));
    const x = dados.forn.find(y => y.nome === f); x.feito = true; x.travado = false;
    guardarDados(); desenhar();
    App.toast('✓ ' + curtoDe(f) + ' feito. Entrega prevista ' + previsao.split('-').reverse().slice(0, 2).join('/') + '.');
  }
  const guardarDados = () => localStorage.setItem('pedidoDados', JSON.stringify(dados));

  async function abrir() {
    if (!App.ehGestao()) { $('pdInfo').textContent = 'Só a Gestão usa esta tela.'; $('pdLista').innerHTML = ''; $('pdConcluir').hidden = true; return; }
    dados = JSON.parse(localStorage.getItem('pedidoDados') || 'null');
    const r = JSON.parse(localStorage.getItem('pedidoRascunho2') || '{}'); aj = r.aj || {}; fo = r.fo || {};
    etapa = concluido() ? 'pedir' : 'ajustar'; desenhar();
    // Com envio pendente, a planilha ainda não sabe do último Feito: fica com o que está no celular.
    if (navigator.onLine && CONFIG.APPS_SCRIPT_URL && !(await Fila.pendente(['pedidoFeito', 'entrega', 'recebimento']))) {
      try {
        const j = await App.ler('pedido');
        if (j.ok) {
          // contagem nova → o rascunho antigo não vale mais
          if (dados && dados.dataContagem !== j.dataContagem) { aj = {}; fo = {}; salvarLocal(); }
          dados = preparar(j); localStorage.setItem('pedidoDados', JSON.stringify(j));
        }
      } catch (e) { /* guardado */ }
    }
    if (!dados) $('pdInfo').textContent = '⚠ Sem internet e sem pedido guardado.';
    desenhar();
  }
  document.addEventListener('tela', e => { if (e.detail === 'pedido') abrir(); });
  if (!$('tela-pedido').hidden) abrir();
})();
