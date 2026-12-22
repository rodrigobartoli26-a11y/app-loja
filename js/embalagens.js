// Tela Embalagens (Gestão): 1) conta as embalagens da franquia em PACOTES; 2) monta o pedido pela sugestão da planilha,
// ajusta e envia igual ao Pedido a fornecedores (imagem/texto, ✓ Feito → Entregas).
// "Chegou desde a última contagem" já vem das notas lançadas no Recebimento; só conferir.
// Grava na aba Embalagens (mesmo cálculo da planilha "Pedido de Embalagens" da franquia).
(function () {
  const $ = id => document.getElementById(id);
  const esc = t => String(t == null ? '' : t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const num = v => { const n = Number(String(v).replace(',', '.')); return String(v).trim() === '' || isNaN(n) ? null : n; };
  const fmt = n => n == null ? '' : String(Math.round(n * 100) / 100).replace('.', ',');
  const ddmm = iso => iso ? iso.slice(8, 10) + '/' + iso.slice(5, 7) : '';
  let dados = null, etapa = 'contar', buscando = false, aj = JSON.parse(localStorage.getItem('embPedido') || '{}'), r = JSON.parse(localStorage.getItem('embRascunho') || '{"atual":{},"chegou":{}}');
  const guardar = () => localStorage.setItem('embRascunho', JSON.stringify(r));
  const k = t => esc(t);

  function stepper(tipo, it, v) {
    return `<div class="linha-passo mini"><button type="button" class="btn-passo" data-t="${tipo}" data-item="${k(it)}" data-d="-1" aria-label="Menos">−</button>
      <input class="campo num" inputmode="decimal" data-t="${tipo}" data-item="${k(it)}" value="${fmt(v)}" placeholder="?" aria-label="${tipo === 'atual' ? 'Tem agora' : 'Chegou'}, ${esc(it)}">
      <button type="button" class="btn-passo" data-t="${tipo}" data-item="${k(it)}" data-d="1" aria-label="Mais">+</button></div>`;
  }
  function desenhar() {
    if (!dados) return;
    const desde = ddmm(dados.desde);
    $('emInfo').textContent = desde ? 'Última contagem: ' + desde + '. Conte em PACOTES (pacote aberto: 0,5).' : 'Conte em PACOTES (pacote aberto: 0,5).';
    let forn = '';
    $('emLista').innerHTML = dados.itens.map(i => {
      const cab = i.forn !== forn ? `<h2 class="secao">${esc(forn = i.forn)}</h2>` : '';
      const feito = r.atual[i.item] != null;
      return cab + `<div class="item-cont${feito ? ' feito' : ''}" data-linha="${k(i.item)}">
        <div class="nome"><b>${esc(nomeDe(i))}</b><small>${esc(comoVem(i))}</small>
          <small class="esperado">última: <b>${fmt(i.ultima)}</b> pct${i.dias != null ? ' · ' + (i.dias < 60 ? '⚠ ' : '') + i.dias + ' dias em estoque' : ''}</small></div>
        <small class="nota">Chegou desde ${desde || 'a última contagem'} (pelas notas): <b>${i.chegou ? fmt(i.chegou) + ' pct' : 'nada'}</b></small>
        <div class="cont-acoes"><span><b>Tem agora</b></span>${stepper('atual', i.item, r.atual[i.item])}</div></div>`;
    }).join('');
    progresso(); desenharPedido(); mostrarEtapa();
  }
  function progresso() {
    const n = dados.itens.filter(i => r.atual[i.item] != null).length;
    $('emProg').textContent = `Contados: ${n} de ${dados.itens.length}`;
    const faltam = dados.itens.filter(i => r.atual[i.item] == null);
    if (!faltam.length) buscando = false;
    erro(buscando ? App.textoFalta(faltam.map(nomeDe)) : '');
    $('emProxima').hidden = !buscando || etapa !== 'contar';
    $('emProxima').textContent = `Próximo que falta ▸ (${dados.itens.length - n})`;
  }
  // Leva ao próximo item sem contar (depois do que está marcado agora).
  function irFalta() {
    const caixas = [...document.querySelectorAll('#emLista .item-cont')], atual = caixas.findIndex(x => x.classList.contains('falta'));
    const faltam = caixas.filter(x => r.atual[x.dataset.linha] == null);
    caixas.forEach(x => x.classList.remove('falta'));
    if (!faltam.length) return;
    const alvo = faltam.find(x => caixas.indexOf(x) > atual) || faltam[0];
    alvo.classList.add('falta'); alvo.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }

  // ---------- Etapa 2: pedido ----------
  // Mesma conta da aba Embalagens: dias em estoque ≤ 70 → consumo por dia × 90. Aqui em pacotes, menos o que já está a caminho.
  function sugestao(i) {
    const dias = dados.antes && dados.desde ? Math.round((new Date(dados.desde + 'T12:00:00') - new Date(dados.antes + 'T12:00:00')) / 864e5) : 0;
    if (dias <= 0) return 0;
    const est = i.ultima * i.porPct, consumo = (i.ant - (est - i.ent)) / dias;
    if (!(consumo > 0) || est / consumo > 70) return 0;
    return Math.max(0, Math.ceil(consumo * 90 / i.porPct - 1e-9) - (i.caminho || 0));
  }
  const final = i => aj[i.item] != null ? aj[i.item] : sugestao(i);
  const guardarPedido = () => localStorage.setItem('embPedido', JSON.stringify(aj));
  const curto = f => (dados.curto || {})[f] || f;
  const reais = v => 'R$ ' + Number(v).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+,)/g, '.');
  // Cada item no jeito que vem: pacote, rolo (RL) ou caixa (CX). "300 pacotes", "1 rolo".
  // Nome e detalhe iguais aos das outras telas (pelo item do Cadastro); a franquia usa outros nomes na planilha de embalagens.
  const nomeDe = i => i.cad ? App.nome(i.cad) : i.item;
  const comoVem = i => i.porPct > 1 ? unDe(i) + ' com ' + String(i.porPct).replace(/\B(?=(\d{3})+$)/g, '.') : i.medida;
  const unDe = i => /^RL/i.test(i.medida) ? 'rolo' : /^CX/i.test(i.medida) ? 'caixa' : 'pacote';
  const comUn = (i, n) => fmt(n) + ' ' + unDe(i) + (n > 1 ? 's' : '');
  const itensDe = f => dados.itens.filter(i => i.fornPed === f && final(i) > 0).map(i => ({ item: i.cad, un: unDe(i) + (final(i) > 1 ? 's' : ''), qtd: final(i) }));
  function linhaPedido(i) {
    const fin = final(i), sug = sugestao(i);
    return `<div class="ped-linha emb${fin > 0 ? ' vai' : ''}"><div class="nome"><b>${esc(nomeDe(i))}</b><small>${esc(comoVem(i))}</small>
        <small>tem <b class="num-tem">${fmt(i.ultima)}</b> sug. <b class="num-sug">${fmt(sug)}</b>${fin !== sug ? ' • ✏️' : ''}</small>
        <small>${i.dias != null && i.dias > 0 ? (i.dias < 60 ? '⚠ ' : '') + i.dias + ' dias em estoque' : ''}${i.caminho ? ' • a caminho: ' + fmt(i.caminho) : ''}</small></div>
      <div class="linha-passo mini"><button type="button" class="btn-passo" data-ped="${esc(i.item)}" data-d="-1" aria-label="Menos">−</button>
        <input class="campo num" inputmode="decimal" data-pedq="${esc(i.item)}" value="${fmt(fin)}" aria-label="Pedir de ${esc(nomeDe(i))}, em ${unDe(i)}s">
        <button type="button" class="btn-passo" data-ped="${esc(i.item)}" data-d="1" aria-label="Mais">+</button></div></div>`;
  }
  function desenharPedido() {
    if (!dados || !dados.itens.length || dados.itens[0].fornPed === undefined) { $('emPedido').innerHTML = '<p class="info">Abra com internet para carregar a sugestão.</p>'; return; }
    const forns = [...new Set(dados.itens.map(i => i.fornPed))], feitos = dados.feitos || {};
    $('emPedido').innerHTML = `<p class="info">Sugestão da contagem de ${ddmm(dados.desde) || '?'}, em PACOTES: item com até 70 dias em estoque → comprar para 90 dias. Ajuste no − / +.</p>` +
      forns.map(f => {
        if (feitos[f]) return Envio.feito(esc(f), esc(curto(f)), feitos[f].n, feitos[f].travado);
        const meus = dados.itens.filter(i => i.fornPed === f), vai = itensDe(f);
        const total = meus.reduce((s, i) => s + final(i) * i.porPct * (i.custo || 0), 0);
        return `<div class="cartao"><div class="cartao-topo"><b>${esc(curto(f))}</b><small>${vai.length ? vai.length + ' no pedido' + (total ? ' • ≈ ' + reais(total) : '') : 'nada a pedir pela sugestão'}</small></div>
          ${meus.map(linhaPedido).join('')}${vai.length ? '<div class="emb-enviar">' + Envio.botoes(esc(f)) + '</div>' : ''}</div>`;
      }).join('') + botaoLimpar();
  }
  // Limpar zera só o que ainda não foi marcado como Feito; depois dá para trazer a sugestão de volta.
  const aPedir = () => dados.itens.filter(i => !(dados.feitos || {})[i.fornPed]);
  function botaoLimpar() {
    const abertos = aPedir();
    if (abertos.some(i => final(i) > 0)) return '<button class="btn-link btn-limpar" type="button" data-limpar="1">🗑 Limpar pedido</button>';
    return abertos.some(i => sugestao(i) > 0) ? '<button class="btn-link btn-limpar" type="button" data-sugerir="1">↩ Trazer a sugestão de volta</button>' : '';
  }
  function mostrarEtapa() {
    ['contar', 'pedir'].forEach(e => $(e === 'contar' ? 'emAbaContar' : 'emAbaPedir').setAttribute('aria-selected', String(e === etapa)));
    $('emContar').hidden = etapa !== 'contar'; $('emPedir').hidden = etapa !== 'pedir';
    if (dados) progresso();
  }
  const trocarEtapa = e => { etapa = e; mostrarEtapa(); window.scrollTo(0, 0); };
  $('emAbaContar').onclick = () => trocarEtapa('contar');
  $('emAbaPedir').onclick = () => trocarEtapa('pedir');
  $('emProxima').onclick = irFalta;
  function ajustar(it, v) { const i = dados.itens.find(x => x.item === it); v = v == null ? null : Math.max(0, v); if (v == null || v === sugestao(i)) delete aj[it]; else aj[it] = v; guardarPedido(); desenharPedido(); }
  $('emPedido').addEventListener('change', e => { if (e.target.dataset.pedq) ajustar(e.target.dataset.pedq, num(e.target.value)); });
  $('emPedido').addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if (d.ped) return ajustar(d.ped, final(dados.itens.find(x => x.item === d.ped)) + Number(d.d));
    if (d.limpar) {
      if (!await App.confirmar('Tem certeza que quer limpar o pedido de embalagens? Todas as quantidades voltam a zero. A contagem não muda.', '🗑 Limpar')) return;
      aPedir().forEach(i => { if (sugestao(i) > 0) aj[i.item] = 0; else delete aj[i.item]; });
      guardarPedido(); desenharPedido(); return App.toast('✓ Pedido limpo.');
    }
    if (d.sugerir) { aPedir().forEach(i => { delete aj[i.item]; }); guardarPedido(); return desenharPedido(); }
    if (d.copiar) return Envio.copiar(itensDe(d.copiar));
    if (d.imagem) return Envio.enviarImagem(curto(d.imagem), itensDe(d.imagem));
    if (d.feito) {
      const f = d.feito, previsao = await Envio.previsao(f, curto(f)); if (!previsao) return;
      const itens = itensDe(f).map(i => ({ item: i.item, qtd: i.qtd }));
      await Fila.adicionar('pedidoFeito', { quem: App.usuario(), quando: new Date().toISOString(), forn: f, feito: true, previsao, itens });
      dados.itens.forEach(i => { if (i.fornPed !== f) return; const x = itens.find(y => y.item === i.cad); if (x) i.caminho = (i.caminho || 0) + x.qtd; delete aj[i.item]; });
      dados.feitos = Object.assign({}, dados.feitos, { [f]: { n: itens.length, travado: false, itens } });
      guardarPedido(); guardarDados(); desenharPedido();
      App.toast('✓ ' + curto(f) + ' feito. Entrega prevista ' + ddmm(previsao) + '. Acompanhe em Entregas.');
    }
    if (d.desfazer && await App.confirmar('Tem certeza que quer reabrir o pedido de ' + curto(d.desfazer) + '?', '↩ Reabrir')) {
      const f = d.desfazer, era = dados.feitos[f];
      await Fila.adicionar('pedidoFeito', { quem: App.usuario(), quando: new Date().toISOString(), forn: f, feito: false });
      if (era.itens) era.itens.forEach(x => { const i = dados.itens.find(y => y.cad === x.item); if (i) { i.caminho = Math.max(0, (i.caminho || 0) - x.qtd); aj[i.item] = x.qtd; } });
      dados.feitos[f] = null; guardarPedido(); guardarDados(); desenharPedido();
      if (!era.itens) carregar(true); // pedido feito em outro dia: busca as quantidades certas na planilha
    }
  });
  const guardarDados = () => localStorage.setItem('embDados', JSON.stringify(dados));
  function mudar(tipo, it, v) {
    r[tipo][it] = v; guardar();
    const box = [...document.querySelectorAll('#emLista .item-cont')].find(x => x.dataset.linha === it);
    if (box) { box.classList.toggle('feito', r.atual[it] != null); const i = box.querySelector(`input[data-t="${tipo}"]`); if (i && document.activeElement !== i) i.value = fmt(v); }
    progresso();
  }
  $('emLista').addEventListener('click', e => {
    const b = e.target.closest('.btn-passo'); if (!b) return;
    const it = b.dataset.item, t = b.dataset.t, base = t === 'chegou' ? (r.chegou[it] != null ? r.chegou[it] : (dados.itens.find(x => x.item === it) || {}).chegou || 0) : (r.atual[it] || 0);
    mudar(t, it, Math.max(0, base + Number(b.dataset.d)));
  });
  $('emLista').addEventListener('input', e => { const i = e.target; if (i.dataset.item) mudar(i.dataset.t, i.dataset.item, num(i.value)); });

  function erro(m) { $('emErro').textContent = m; $('emErro').hidden = !m; }
  $('emEnviar').onclick = async () => {
    if (!dados) return;
    const faltam = dados.itens.filter(i => r.atual[i.item] == null);
    if (faltam.length) {
      buscando = true; progresso(); irFalta();
      return;
    }
    erro('');
    if (!await App.confirmar('Tem certeza que quer enviar a contagem de embalagens?\n\n• ' + dados.itens.length + ' itens contados\n\nDepois o app mostra a sugestão do pedido.', '✓ Enviar', 'Voltar')) return;
    const chegou = {};
    dados.itens.forEach(i => { if (i.chegou) chegou[i.item] = i.chegou; });
    // Já aplica a contagem no celular (mesma conta que a planilha faz), para o pedido sair na hora, até sem internet.
    const hoje = new Date().toLocaleDateString('sv-SE'), denovo = dados.desde === hoje;
    dados.itens.forEach(i => {
      if (!denovo) { i.ant = i.ultima * i.porPct; i.ent = Math.round((i.chegou || 0) * i.porPct); i.chegou = 0; }
      i.ultima = r.atual[i.item];
    });
    if (!denovo) { dados.antes = dados.desde; dados.desde = hoje; dados.feitos = {}; }
    const dias = Math.round((new Date(dados.desde + 'T12:00:00') - new Date(dados.antes + 'T12:00:00')) / 864e5);
    dados.itens.forEach(i => { const est = i.ultima * i.porPct, c = (i.ant - (est - i.ent)) / dias; i.dias = c > 0 ? Math.round(est / c) : null; });
    // A lista vai junto em imagem, para o e-mail da Gestão mostrar as quantidades.
    const imagem = Envio.imagemContagem(dados.itens.map(i => ({ grupo: curto(i.fornPed), item: nomeDe(i), cada: comoVem(i), tem: comUn(i, i.ultima), dias: i.dias, pedir: sugestao(i) > 0 ? comUn(i, sugestao(i)) : '' })).sort((a, b) => a.grupo.localeCompare(b.grupo)),
      { titulo: 'CONTAGEM DE EMBALAGENS', fim: 'Contagem de ' + App.usuario() + ' · ⚠ = menos de 60 dias em estoque' });
    await Fila.adicionar('embalagens', { quem: App.usuario(), atual: r.atual, chegou, imagem });
    r = { atual: {}, chegou: {} }; aj = {}; guardar(); guardarPedido(); guardarDados();
    App.toast(navigator.onLine ? '✓ Contagem enviada. Agora confira o pedido.' : '✓ Guardada no celular (vai sozinha com internet). Agora confira o pedido.');
    etapa = 'pedir'; desenhar(); window.scrollTo(0, 0);
  };
  $('emLimpar').onclick = async () => { if (await App.confirmar('Tem certeza que quer apagar a contagem de embalagens?')) { r = { atual: {}, chegou: {} }; guardar(); desenhar(); } };

  async function carregar(forcar) {
    if (!navigator.onLine || !CONFIG.APPS_SCRIPT_URL) { if (!dados) $('emInfo').textContent = '⚠ Sem internet e sem lista guardada.'; return; }
    // Com envio pendente, a planilha ainda está atrasada: mostra o que está no celular.
    if (forcar) await Fila.enviar();
    if (dados && await Fila.pendente(['embalagens', 'pedidoFeito', 'entrega', 'recebimento'])) return;
    try {
      const j = await App.ler('embalagens');
      if (!j.ok) { $('emInfo').textContent = '⚠ ' + (j.erro || 'erro'); return; }
      if (dados && dados.desde !== j.desde) { aj = {}; guardarPedido(); } // contagem nova: ajustes antigos não valem
      dados = j; guardarDados(); desenhar();
    } catch (err) { if (!dados) $('emInfo').textContent = '⚠ Não consegui carregar. Tente de novo.'; }
  }
  function abrir() {
    if (!App.ehGestao()) { location.hash = '#inicio'; return; }
    dados = JSON.parse(localStorage.getItem('embDados') || 'null'); etapa = 'contar'; buscando = false; mostrarEtapa(); desenhar();
    if (!dados) $('emInfo').textContent = 'Carregando…';
    carregar();
  }
  document.addEventListener('tela', e => { if (e.detail === 'embalagens') abrir(); });
  if (!$('tela-embalagens').hidden) abrir(); // página atualizada já nesta tela
})();
