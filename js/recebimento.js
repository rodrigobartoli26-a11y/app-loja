// Tela Recebimento: primeiro Com nota / Sem nota.
// Com nota: foto da nota → (com internet) o Google lê e pré-preenche fornecedor, valor e vencimento → confere → itens (opcional).
// Sem nota: fornecedor → itens (obrigatório) → foto da mercadoria (opcional). Itens viram Entrada no estoque (aba Baixas).
(function () {
  const $ = id => document.getElementById(id);
  const esc = t => String(t == null ? '' : t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const num = v => { const n = Number(String(v).replace(',', '.')); return String(v).trim() === '' || isNaN(n) ? 0 : n; };
  let dados = null, tipo = '', arquivos = [], qtd = {}, leitura = null;

  // ---------- Fotos e PDF ----------
  function lerArquivo(f) {
    return new Promise((ok, erroL) => {
      if (f.type === 'application/pdf') {
        if (f.size > 8e6) return erroL(new Error('PDF muito grande (máx. 8 MB).'));
        const fr = new FileReader(); fr.onload = () => ok({ nome: f.name, dataUrl: fr.result, pdf: true }); fr.readAsDataURL(f); return;
      }
      const img = new Image();
      img.onload = () => {
        const k = Math.min(1, 1600 / Math.max(img.width, img.height)); // nota precisa ficar legível
        const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(img.src);
        ok({ nome: f.name, dataUrl: c.toDataURL('image/jpeg', 0.8) });
      };
      img.onerror = () => erroL(new Error('Não consegui abrir esse arquivo.'));
      img.src = URL.createObjectURL(f);
    });
  }
  async function adicionar(lista) {
    for (const f of lista) {
      try { const a = await lerArquivo(f); arquivos.push(a); if (tipo === 'Com nota') lerNota(a); } catch (e) { App.toast('⚠ ' + e.message); }
    }
    miniaturas();
  }

  // ---------- Leitura da nota (OCR do Google): cada folha é lida ao entrar; o app junta tudo, em qualquer ordem ----------
  const paginas = new Map();   // arquivo → { estado: 'lendo'|'ok'|'erro', res, erro }
  let manual = new Set(), auto = {}, escolhas = {}, naoRec = [];
  function info(html) { $('rLeitura').innerHTML = html; $('rLeitura').hidden = !html; }
  const reais = v => 'R$ ' + Number(v).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+,)/g, '.');
  const nrm = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const PARADAS = new Set(['pacote', 'pct', 'und', 'unid', 'com', 'para', 'caixa', 'tipo', 'sabor', 'pote', 'cartela', 'saco', 'balde', 'rolo', 'pack']);
  const fichas = t => nrm(t).split(' ').filter(w => (w.length >= 3 || /^\d+(g|kg|ml|l)$/.test(w)) && !PARADAS.has(w));
  async function lerNota(arq) {
    if (!navigator.onLine || !CONFIG.APPS_SCRIPT_URL) { paginas.set(arq, { estado: 'erro', erro: 'sem internet' }); recalcular(); return; }
    paginas.set(arq, { estado: 'lendo' }); recalcular();
    let p;
    try {
      const r = await fetch(CONFIG.APPS_SCRIPT_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ acao: 'lerNota', dados: { dataUrl: arq.dataUrl } }) });
      const j = await r.json();
      p = j.ok && j.lido ? { estado: 'ok', res: j } : { estado: 'erro', erro: j.erro || '' };
    } catch (e) { p = { estado: 'erro', erro: 'sem conexão' }; }
    if (!arquivos.includes(arq) || !paginas.has(arq)) return; // foto tirada enquanto lia
    paginas.set(arq, p); recalcular();
  }
  function recalcular() {
    const lista = arquivos.filter(a => paginas.has(a)).map(a => paginas.get(a));
    if (tipo !== 'Com nota' || !lista.length) { leitura = null; auto = {}; naoRec = []; info(''); formulario(); return; }
    const vistas = {}, boas = [];
    let repetidas = 0;
    lista.forEach(p => {
      if (p.estado !== 'ok') return;
      const k = p.res.numero && p.res.folha ? p.res.numero + '|' + p.res.folha : '';
      if (k && vistas[k]) { repetidas++; return; }
      if (k) vistas[k] = 1; boas.push(p.res);
    });
    const pri = c => (boas.find(r => r[c] && (!Array.isArray(r[c]) || r[c].length)) || {})[c];
    leitura = boas.length ? { forn: pri('forn') || '', cnpj: pri('cnpj') || '', valor: pri('valor') || '', vencimentos: pri('vencimentos') || [] } : null;
    const nomes = ((dados && dados.fornecedores) || []).map(f => f.nome);
    if (leitura && leitura.forn && nomes.includes(leitura.forn) && !$('rForn').value) $('rForn').value = leitura.forn;
    if (leitura && leitura.valor && !$('rValor').value) $('rValor').value = Number(leitura.valor).toFixed(2).replace('.', ',');
    // Itens: cada linha da nota → item do fornecedor (aprendido, escolhido ou por palavras parecidas).
    const f = $('rForn').value, itensF = ((dados && dados.itens[f]) || []).map(x => x.item);
    const mapa = (dados && dados.mapa) || [];
    const novoAuto = {}; naoRec = [];
    boas.forEach(r => (r.linhas || []).forEach(l => {
      let item = escolhas[l.t], fator = 1, conhecido = !!item;
      if (item === '-') return; // "não é do estoque"
      if (!item) {
        const m = mapa.find(x => itensF.includes(x.item) && (nrm(x.d) === nrm(l.t) || (nrm(x.d).length > 6 && (nrm(l.t).includes(nrm(x.d)) || nrm(x.d).includes(nrm(l.t))))));
        if (m) { item = m.item; fator = m.f || 1; conhecido = true; }
      }
      if (!item) {
        const fl = new Set(fichas(l.t)); let melhor = 0, empate = false;
        itensF.forEach(it => {
          const fi = fichas(it); if (!fi.length) return;
          const ok = fi.filter(w => fl.has(w)), sc = ok.length / fi.length;
          if (!ok.some(w => /[a-z]{3,}/.test(w))) return;
          if (sc > melhor) { melhor = sc; item = it; empate = false; } else if (sc === melhor && sc > 0) empate = true;
        });
        if (melhor < 0.5 || empate) item = '';
      }
      if (!item) { naoRec.push(l); return; }
      const q = Math.round(l.qtd / fator * 1000) / 1000;
      if (novoAuto[item]) novoAuto[item].dup.push(q);
      else novoAuto[item] = { q, qtdNota: l.qtd, un: l.un, conhecido, dup: [] };
    }));
    Object.keys(auto).forEach(it => { if (!manual.has(it) && !novoAuto[it]) delete qtd[it]; });
    Object.keys(novoAuto).forEach(it => { if (!manual.has(it)) qtd[it] = novoAuto[it].q; });
    auto = novoAuto;
    formulario();
    // Resumo
    const lendoN = lista.filter(p => p.estado === 'lendo').length, erros = lista.filter(p => p.estado === 'erro');
    const partes = [];
    if (leitura) {
      const curto = leitura.forn && ((dados.fornecedores.find(x => x.nome === leitura.forn) || {}).curto || leitura.forn);
      const venc = (leitura.vencimentos || []).map(v => v.data + (v.valor ? ' (' + reais(v.valor) + ')' : '')).join(', ');
      partes.push('📄 <b>Lido da nota' + (boas.length > 1 ? ' (' + boas.length + ' folhas)' : '') + '. Confira:</b>');
      if (curto || !lendoN) partes.push(curto ? '✓ Fornecedor: ' + esc(curto) : '⚠ Fornecedor não reconhecido' + (leitura.cnpj ? ' (CNPJ ' + esc(leitura.cnpj) + '). Escolha na lista: o app aprende para a próxima.' : '. Escolha na lista.'));
      if (leitura.valor) partes.push('✓ Valor: ' + reais(leitura.valor));
      if (venc) partes.push('✓ Vencimento: ' + esc(venc));
      const n = Object.keys(auto).length;
      if (n) partes.push('✓ ' + n + (n > 1 ? ' itens preenchidos' : ' item preenchido') + ' (abaixo)');
      if (naoRec.length && f) partes.push('⚠ ' + naoRec.length + ' linha(s) da nota sem item: veja embaixo');
    }
    if (repetidas) partes.push('⚠ ' + repetidas + ' foto(s) da mesma folha: não contei de novo');
    if (lendoN) partes.push('🔎 Lendo ' + (lista.length > 1 ? 'folha ' + (lista.length - lendoN + 1) + ' de ' + lista.length : 'a nota') + '…');
    if (erros.length) partes.push('⚠ Não consegui ler ' + (erros.length > 1 ? erros.length + ' fotos' : (lista.length > 1 ? '1 foto' : 'a nota')) + '. Preencha abaixo.' +
      (erros[0].erro ? '<br><small>Motivo: ' + esc(erros[0].erro) + '</small>' : ''));
    info(partes.join('<br>'));
  }
  $('rCamera').addEventListener('change', () => { adicionar([...$('rCamera').files]); $('rCamera').value = ''; });
  $('rArquivo').addEventListener('change', () => { adicionar([...$('rArquivo').files]); $('rArquivo').value = ''; });
  function miniaturas() {
    $('rMiniaturas').innerHTML = arquivos.map((a, i) => `<div class="miniatura">
      ${a.pdf ? '📄 PDF' : `<img src="${a.dataUrl}" alt="Foto ${i + 1}">`}
      <button type="button" data-tirar="${i}" aria-label="Tirar arquivo ${i + 1}">×</button></div>`).join('');
  }
  $('rMiniaturas').addEventListener('click', e => {
    const b = e.target.closest('[data-tirar]'); if (!b) return;
    const i = Number(b.dataset.tirar);
    paginas.delete(arquivos[i]); arquivos.splice(i, 1); miniaturas(); recalcular();
  });

  // ---------- Tipo, fornecedor e itens ----------
  function marcarTipo(v) {
    $('rTipo').querySelectorAll('.opcao').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.v === v)));
    tipo = v; formulario();
  }
  $('rTipo').addEventListener('click', e => {
    const b = e.target.closest('.opcao'); if (!b) return;
    marcarTipo(b.dataset.v);
    if (tipo === 'Com nota') arquivos.forEach(a => { if (!paginas.has(a)) lerNota(a); });
    recalcular();
  });
  $('rForn').addEventListener('change', () => { qtd = {}; manual = new Set(); auto = {}; recalcular(); });
  function formulario() {
    $('rCorpo').hidden = !tipo;
    const com = tipo === 'Com nota';
    // Com nota: a foto vem logo depois da escolha. Sem nota: vai para o fim, opcional.
    if (com) $('rCorpo').insertBefore($('rFotoBloco'), $('rFornRot')); else $('rFotoFim').appendChild($('rFotoBloco'));
    $('rFotoRot').textContent = com ? '2. Foto da nota' : '4. Foto da mercadoria (opcional)';
    $('rFotoDica').hidden = !com;
    $('rFornRot').textContent = (com ? '3' : '2') + '. Fornecedor';
    if (!com) info('');
    $('rValorBloco').hidden = !com;
    const f = $('rForn').value, itens = (dados && dados.itens[f]) || [];
    $('rItensBloco').hidden = !f || !itens.length;
    $('rItensRot').textContent = com ? '4. O que chegou (opcional: conferir com a nota)' : '3. O que chegou (obrigatório)';
    const nota = it => {
      const a = com && auto[it.item]; if (!a) return '';
      let h = '<small class="lido">📄 lido da nota: ' + String(a.qtdNota).replace('.', ',') + ' ' + esc(a.un) + '</small>';
      if (a.dup.length) h += '<small class="alerta">⚠ apareceu ' + (a.dup.length + 1) + ' vezes na nota (' + [a.q].concat(a.dup).map(v => String(v).replace('.', ',')).join(' e ') + '), confira</small>';
      else if (!a.conhecido && /^(CX|CXA|FD|FDO|DZ|PCT|PC|PAC|PCTE|SC|SAC|BD|BDJ)$/.test(a.un)) h += '<small class="alerta">⚠ confira a unidade (nota em ' + esc(a.un) + ')</small>';
      return h;
    };
    const opcoes = itens.map(it => `<option value="${esc(it.item)}">${esc(it.item)}</option>`).join('');
    $('rNaoRec').hidden = !com || !naoRec.length || !f;
    $('rNaoRecLista').innerHTML = (com && f ? naoRec : []).map(l => `<div class="nao-rec"><span>${esc(l.t)} <b>${String(l.qtd).replace('.', ',')} ${esc(l.un)}</b></span>
      <select class="campo" data-texto="${esc(l.t)}"><option value="">Qual item é?</option>${opcoes}<option value="-">Não é do estoque</option></select></div>`).join('');
    $('rItens').innerHTML = itens.map(it => `<div class="item-rec"><span>${esc(it.item)}<small>${esc(it.un)}</small>${nota(it)}</span>
      <div class="linha-passo mini">
        <button type="button" class="btn-passo" data-item="${esc(it.item)}" data-d="-1" aria-label="Menos">−</button>
        <input class="campo num" inputmode="decimal" data-item="${esc(it.item)}" value="${qtd[it.item] ? String(qtd[it.item]).replace('.', ',') : ''}" placeholder="0">
        <button type="button" class="btn-passo" data-item="${esc(it.item)}" data-d="1" aria-label="Mais">+</button></div></div>`).join('');
  }
  $('rItens').addEventListener('click', e => {
    const b = e.target.closest('.btn-passo'); if (!b) return;
    const it = b.dataset.item; manual.add(it); qtd[it] = Math.max(0, (qtd[it] || 0) + Number(b.dataset.d));
    const i = [...$('rItens').querySelectorAll('input')].find(x => x.dataset.item === it);
    if (i) i.value = qtd[it] ? String(qtd[it]).replace('.', ',') : '';
  });
  $('rItens').addEventListener('input', e => { const i = e.target.closest('input[data-item]'); if (i) { manual.add(i.dataset.item); qtd[i.dataset.item] = num(i.value); } });
  $('rNaoRecLista').addEventListener('change', e => {
    const sel = e.target.closest('select[data-texto]'); if (!sel || !sel.value) return;
    escolhas[sel.dataset.texto] = sel.value; recalcular();
  });

  // ---------- Registrar ----------
  function erro(m) { $('rErro').textContent = m; $('rErro').hidden = !m; if (m) $('rErro').scrollIntoView({ block: 'center' }); }
  $('rEnviar').onclick = async () => {
    const forn = $('rForn').value;
    const itens = Object.keys(qtd).filter(k => qtd[k] > 0).map(k => ({ item: k, qtd: qtd[k] }));
    if (!tipo) return erro('Diga se veio com nota ou sem nota.');
    if (tipo === 'Com nota' && !arquivos.length) return erro('Falta a foto da nota.');
    if (!forn) return erro('Escolha o fornecedor.');
    if (tipo === 'Sem nota' && !itens.length) return erro('Sem nota: coloque quanto chegou de cada item.');
    erro('');
    await Fila.adicionar('recebimento', {
      quem: App.usuario(), quando: new Date().toISOString(), tipo, forn, valor: num($('rValor').value) || '', itens, arquivos,
      cnpj: tipo === 'Com nota' && leitura ? leitura.cnpj || '' : '', vencimentos: tipo === 'Com nota' && leitura ? leitura.vencimentos || [] : [],
      aprender: tipo === 'Com nota' ? Object.keys(escolhas).filter(t => escolhas[t] && escolhas[t] !== '-').map(t => ({ texto: t, item: escolhas[t], fator: 1 })) : []
    });
    App.toast(navigator.onLine ? '✓ Recebimento registrado.' : '✓ Guardado no celular. Vai sozinho quando voltar a internet.');
    limpar(); location.hash = '#inicio';
  };
  $('rLimpar').onclick = () => { if (confirm('Apagar as fotos e tudo o que foi preenchido?')) { limpar(); window.scrollTo(0, 0); } };
  function limpar() {
    tipo = ''; arquivos = []; qtd = {}; leitura = null; paginas.clear(); manual = new Set(); auto = {}; escolhas = {}; naoRec = []; info(''); $('rValor').value = ''; $('rForn').value = '';
    $('rTipo').querySelectorAll('.opcao').forEach(x => x.setAttribute('aria-pressed', 'false'));
    miniaturas(); formulario(); erro('');
  }

  async function abrir() {
    dados = JSON.parse(localStorage.getItem('recebimento') || 'null');
    if (navigator.onLine && CONFIG.APPS_SCRIPT_URL) {
      try {
        const j = await (await fetch(CONFIG.APPS_SCRIPT_URL + '?acao=recebimento')).json();
        if (j.ok) { dados = j; localStorage.setItem('recebimento', JSON.stringify(j)); }
      } catch (e) { /* usa o guardado */ }
    }
    const atual = $('rForn').value;
    $('rForn').innerHTML = '<option value="">Escolha o fornecedor…</option>' +
      ((dados && dados.fornecedores) || []).map(f => `<option value="${esc(f.nome)}">${esc(f.curto)}</option>`).join('');
    $('rForn').value = atual; formulario();
  }
  document.addEventListener('tela', e => { if (e.detail === 'recebimento') abrir(); });
  if (!$('tela-recebimento').hidden) abrir();
})();
