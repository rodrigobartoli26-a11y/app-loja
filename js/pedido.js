// Tela Pedido a fornecedores (Gestão). Grupos por fornecedor: o que vai no pedido primeiro, sugerido grande ao lado do campo,
// trocar fornecedor só desta vez, Enviar (WhatsApp direto) / Copiar, Feito → pergunta a previsão de entrega e recolhe o grupo.
(function () {
  const $ = id => document.getElementById(id);
  const esc = t => String(t == null ? '' : t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const num = v => { const n = Number(String(v).replace(',', '.')); return String(v).trim() === '' || isNaN(n) ? null : n; };
  const fmt = n => n == null ? '' : String(Math.round(n * 100) / 100).replace('.', ',');
  const reais = v => 'R$ ' + Number(v).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+,)/g, '.');
  let dados = null, aj = {}, fo = {}, todos = {}, abertoPrev = null;
  const fornDe = i => fo[i.item] != null ? (fo[i.item] || i.padrao) : i.forn;
  const finalDe = i => aj[i.item] !== undefined ? (aj[i.item] == null ? i.sug : aj[i.item]) : (i.aj != null ? i.aj : i.sug);
  const salvarLocal = () => localStorage.setItem('pedidoRascunho', JSON.stringify({ aj, fo }));
  const feitoDe = f => (dados.forn.find(x => x.nome === f) || {}).feito;

  function grupos() {
    const g = {};
    dados.itens.forEach(i => { const f = fornDe(i); (g[f] = g[f] || []).push(i); });
    return dados.forn.filter(f => g[f.nome] && g[f.nome].length).map(f => ({ f, itens: g[f.nome] }));
  }
  let trocando = null;
  function linha(i, f) {
    const fin = finalDe(i), mud = fin !== i.sug, troc = fo[i.item];
    return `<div class="ped-linha${fin > 0 ? ' vai' : ''}">
      <div class="nome"><b>${esc(i.item)}</b><small>tem ${i.est == null ? '?' : fmt(i.est)} • sug. <b>${fmt(i.sug)}</b>${mud ? ' • ✏️' : ''}${troc ? ' • ⇄ ' + esc(f.curto) : ''}</small></div>
      <button type="button" class="btn-troca" data-abrirtroca="${esc(i.item)}" aria-label="Trocar fornecedor de ${esc(i.item)}">⇄</button>
      <div class="linha-passo mini">
        <button type="button" class="btn-passo" data-item="${esc(i.item)}" data-d="-1" aria-label="Menos">−</button>
        <input class="campo num" inputmode="decimal" data-item="${esc(i.item)}" value="${fmt(fin)}" aria-label="Pedir de ${esc(i.item)}">
        <button type="button" class="btn-passo" data-item="${esc(i.item)}" data-d="1" aria-label="Mais">+</button></div>
      ${trocando === i.item ? `<select class="campo trocar" data-trocar="${esc(i.item)}" aria-label="Trocar fornecedor de ${esc(i.item)}">
        <option value="">Pedir de outro fornecedor só desta vez…</option>${dados.forn.filter(x => x.nome !== fornDe(i)).map(x => `<option value="${esc(x.nome)}">${esc(x.curto)}</option>`).join('')}
        ${troc ? '<option value="-">↩ Voltar ao fornecedor padrão</option>' : ''}</select>` : ''}</div>`;
  }
  function desenhar() {
    if (!dados) return;
    const gs = grupos(), abertos = gs.filter(g => !g.f.feito), feitos = gs.filter(g => g.f.feito);
    const vaiDe = g => g.itens.filter(i => finalDe(i) > 0);
    const totalDe = g => vaiDe(g).reduce((a, i) => a + (i.preco || 0) * finalDe(i), 0);
    $('pdLista').innerHTML = abertos.map(g => {
      const vai = vaiDe(g), resto = g.itens.filter(i => !(finalDe(i) > 0));
      return `<div class="cartao ped-grupo"><div class="cartao-topo"><b>${esc(g.f.curto)}</b><small>${vai.length} no pedido</small></div>
        ${vai.map(i => linha(i, g.f)).join('') || '<p class="dica">Nada a pedir pela sugestão.</p>'}
        ${resto.length ? `<button type="button" class="btn-link" data-todos="${esc(g.f.nome)}">${todos[g.f.nome] ? '▴ Esconder' : '▾ Ver'} os outros ${resto.length} itens</button>${todos[g.f.nome] ? resto.map(i => linha(i, g.f)).join('') : ''}` : ''}</div>`;
    }).join('');
    // Conferir e enviar (só no fim)
    const prontos = abertos.filter(g => vaiDe(g).length);
    $('pdEnviar').innerHTML = (prontos.length ? '<h2 class="secao">Conferir e enviar</h2>' : '') + prontos.map(g => `<div class="cartao ped-resumo">
        <div class="cartao-topo"><b>${esc(g.f.curto)}</b><small>${vaiDe(g).length} ite${vaiDe(g).length === 1 ? "m" : "ns"}${totalDe(g) ? ' • ≈ ' + reais(totalDe(g)) : ''}</small></div>
        <ul>${vaiDe(g).map(i => `<li>${esc(i.item)}: <b>${fmt(finalDe(i))}</b> ${esc(i.un)}</li>`).join('')}</ul>
        <button type="button" class="btn-acao forte ped-img" data-imagem="${esc(g.f.nome)}">🖼️ Enviar como imagem…</button>
        <div class="dois"><button type="button" class="btn-acao" data-enviar="${esc(g.f.nome)}">📲 Enviar texto…</button><button type="button" class="btn-acao" data-copiar="${esc(g.f.nome)}">Copiar texto</button></div>
        <button type="button" class="btn-principal" data-feito="${esc(g.f.nome)}">✓ Feito</button></div>`).join('') +
      feitos.map(g => `<button type="button" class="ped-feito" data-desfazer="${esc(g.f.nome)}">✓ ${esc(g.f.curto)} – feito (${vaiDe(g).length} itens) <small>tocar para reabrir</small></button>`).join('');
    $('pdInfo').textContent = 'Sugestão da contagem de ' + (dados.dataContagem || '?') + '. Monte as listas; no fim, confira e envie.';
  }
  const msg = f => {
    const g = grupos().find(x => x.f.nome === f), hoje = new Date().toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
    return `Pedido meu Crepe – Shopping da Ilha (${hoje})\n` + g.itens.filter(i => finalDe(i) > 0).map(i => `• ${i.item}: ${fmt(finalDe(i))} ${i.un}`).join('\n');
  };
  // Imagem do pedido (mesmo estilo da imagem do fechamento de caixa): preto no branco, faixa amarela.
  function imagem(fNome) {
    const g = grupos().find(x => x.f.nome === fNome), itens = g.itens.filter(i => finalDe(i) > 0);
    const W = 1080, L = 64, H = 260 + itens.length * L + 90, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const c = cv.getContext('2d'), F = (w, n) => w + ' ' + n + 'px "Baloo 2", system-ui, sans-serif';
    const t = (s, x, y, f, cor, al) => { c.font = f; c.fillStyle = cor || '#000'; c.textAlign = al || 'left'; c.fillText(s, x, y); };
    c.fillStyle = '#fff'; c.fillRect(0, 0, W, H);
    c.fillStyle = '#FFB62C'; c.fillRect(0, 0, W, 150);
    t('PEDIDO – ' + g.f.curto.toUpperCase(), W / 2, 66, F(700, 46), '#000', 'center');
    t('meu Crepe – Shopping da Ilha · ' + new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' }), W / 2, 118, F(500, 30), '#000', 'center');
    c.fillStyle = '#272B12'; c.fillRect(40, 180, W - 80, 56);
    t('Item', 60, 219, F(700, 28), '#fff'); t('Qtd', 800, 219, F(700, 28), '#fff', 'right'); t('Unidade', 830, 219, F(700, 28), '#fff');
    let y = 236;
    itens.forEach((i, k) => {
      if (k % 2) { c.fillStyle = '#EFEFEF'; c.fillRect(40, y, W - 80, L); }
      let nome = i.item; c.font = F(500, 30); while (c.measureText(nome).width > 640 && nome.length > 4) nome = nome.slice(0, -2);
      t(nome === i.item ? nome : nome + '…', 60, y + 43, F(500, 30));
      t(fmt(finalDe(i)), 800, y + 44, F(800, 36), '#000', 'right'); t(String(i.un || '').slice(0, 14), 830, y + 43, F(500, 26));
      y += L;
    });
    c.strokeStyle = '#000'; c.lineWidth = 3; c.strokeRect(40, 180, W - 80, y - 180);
    t(itens.length + ' ite' + (itens.length === 1 ? 'm' : 'ns') + ' · Obrigado!', 60, y + 56, F(700, 28));
    return cv.toDataURL('image/jpeg', 0.9);
  }
  function salvarRemoto(nomes) {
    const a = {}, f = {};
    dados.itens.forEach(i => { if (!nomes || nomes.includes(fornDe(i)) || nomes.includes(i.forn)) {
      if (aj[i.item] !== undefined) a[i.item] = aj[i.item] == null ? '' : aj[i.item];
      if (fo[i.item] !== undefined) f[i.item] = fo[i.item]; } });
    return { ajustes: a, fornecedores: f };
  }
  function setar(it, v) { const i = dados.itens.find(x => x.item === it); aj[it] = v == null || v === i.sug ? null : Math.max(0, v); salvarLocal(); }
  async function clique(e) {
    const tr = e.target.closest('[data-abrirtroca]'); if (tr) { trocando = trocando === tr.dataset.abrirtroca ? null : tr.dataset.abrirtroca; desenhar(); return; }
    const b = e.target.closest('.btn-passo');
    if (b) { const i = dados.itens.find(x => x.item === b.dataset.item); setar(i.item, Math.round((finalDe(i) + Number(b.dataset.d) * (i.mult || 1)) * 100) / 100); desenhar(); return; }
    const t = e.target.closest('[data-todos]'); if (t) { todos[t.dataset.todos] = !todos[t.dataset.todos]; desenhar(); return; }
    const en = e.target.closest('[data-enviar]');
    if (en) {
      const f = dados.forn.find(x => x.nome === en.dataset.enviar), txt = msg(f.nome);
      // Lista de apps do Android: dá para escolher o WhatsApp do 2º número (o link direto sempre abre o principal).
      if (navigator.share) { try { await navigator.share({ text: txt }); } catch (x) { /* cancelou */ } }
      else { await navigator.clipboard.writeText(txt); App.toast('Copiado ✓ (cole no WhatsApp)'); }
      return;
    }
    const im = e.target.closest('[data-imagem]');
    if (im) {
      const f = dados.forn.find(x => x.nome === im.dataset.imagem), url = imagem(f.nome);
      const nome = 'Pedido ' + f.curto + ' ' + new Date().toLocaleDateString('sv-SE') + '.jpg';
      try {
        const arq = new File([await (await fetch(url)).blob()], nome, { type: 'image/jpeg' });
        if (navigator.canShare && navigator.canShare({ files: [arq] })) await navigator.share({ files: [arq] });
        else { const a = document.createElement('a'); a.href = url; a.download = nome; a.click(); App.toast('Imagem salva. Envie pela galeria.'); }
      } catch (x) { if (x.name !== 'AbortError') App.toast('⚠ Não deu para compartilhar a imagem. Use Enviar texto.'); }
      return;
    }
    const c = e.target.closest('[data-copiar]');
    if (c) { try { await navigator.clipboard.writeText(msg(c.dataset.copiar)); App.toast('Copiado ✓'); } catch (x) { App.toast('⚠ Não consegui copiar.'); } return; }
    const fe = e.target.closest('[data-feito]');
    if (fe) { abrirPrevisao(fe.dataset.feito); return; }
    const de = e.target.closest('[data-desfazer]');
    if (de && await App.confirmar('Reabrir o pedido de ' + de.textContent.split('–')[0].replace('✓', '').trim() + '?', 'Reabrir')) {
      const f = dados.forn.find(x => x.nome === de.dataset.desfazer); f.feito = false;
      await Fila.adicionar('pedidoFeito', { quem: App.usuario(), quando: new Date().toISOString(), forn: f.nome, feito: false });
      desenhar();
    }
  }
  $('pdLista').addEventListener('click', clique);
  $('pdEnviar').addEventListener('click', clique);
  $('pdLista').addEventListener('change', e => {
    const i = e.target.closest('input[data-item]'); if (i) { setar(i.dataset.item, num(i.value)); desenhar(); return; }
    const s = e.target.closest('select[data-trocar]');
    if (s && s.value) { fo[s.dataset.trocar] = s.value === '-' ? '' : s.value; trocando = null; salvarLocal(); desenhar(); }
  });

  // ---------- Feito: previsão de entrega ----------
  function abrirPrevisao(f) {
    abertoPrev = f;
    const dias = (CONFIG.PRAZO_ENTREGA || {})[f] != null ? CONFIG.PRAZO_ENTREGA[f] : 1;
    const d = new Date(Date.now() + dias * 864e5), iso = d.toISOString().slice(0, 10);
    $('pdPrevForn').textContent = (dados.forn.find(x => x.nome === f) || {}).curto || f;
    $('pdPrevData').value = iso; $('pdPrevisao').hidden = false;
  }
  $('pdPrevCancelar').onclick = () => { $('pdPrevisao').hidden = true; abertoPrev = null; };
  $('pdPrevOk').onclick = async () => {
    const f = abertoPrev; if (!f) return;
    const g = grupos().find(x => x.f.nome === f);
    const itens = g.itens.filter(i => finalDe(i) > 0).map(i => ({ item: i.item, qtd: finalDe(i) }));
    await Fila.adicionar('pedidoFeito', Object.assign({ quem: App.usuario(), quando: new Date().toISOString(), forn: f, feito: true, previsao: $('pdPrevData').value, itens }, salvarRemoto([f])));
    dados.forn.find(x => x.nome === f).feito = true;
    $('pdPrevisao').hidden = true; abertoPrev = null; desenhar();
    App.toast('✓ ' + g.f.curto + ' feito. Entrega prevista ' + $('pdPrevData').value.split('-').reverse().slice(0, 2).join('/') + '.');
  };

  async function abrir() {
    if (!App.ehGestao()) { $('pdInfo').textContent = 'Só a Gestão usa esta tela.'; $('pdLista').innerHTML = ''; return; }
    dados = JSON.parse(localStorage.getItem('pedidoDados') || 'null');
    const r = JSON.parse(localStorage.getItem('pedidoRascunho') || '{}'); aj = r.aj || {}; fo = r.fo || {};
    desenhar();
    if (navigator.onLine && CONFIG.APPS_SCRIPT_URL) {
      try {
        const j = await (await fetch(CONFIG.APPS_SCRIPT_URL + '?acao=pedido')).json();
        if (j.ok) {
          // contagem nova → o rascunho antigo não vale mais
          if (dados && dados.dataContagem !== j.dataContagem) { aj = {}; fo = {}; salvarLocal(); }
          dados = j; localStorage.setItem('pedidoDados', JSON.stringify(j));
        }
      } catch (e) { /* guardado */ }
    }
    if (!dados) $('pdInfo').textContent = '⚠ Sem internet e sem pedido guardado.';
    desenhar();
  }
  document.addEventListener('tela', e => { if (e.detail === 'pedido') abrir(); });
  if (!$('tela-pedido').hidden) abrir();
})();
