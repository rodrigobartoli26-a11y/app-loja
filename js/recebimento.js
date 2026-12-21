// Tela Recebimento: primeiro Com nota / Sem nota.
// Com nota: foto da nota → (com internet) o Google lê e pré-preenche fornecedor, valor e vencimento → confere → itens (opcional).
// Sem nota: fornecedor → itens (obrigatório) → foto da mercadoria (opcional). Itens viram Entrada no estoque (aba Baixas).
(function () {
  const $ = id => document.getElementById(id);
  const esc = t => String(t == null ? '' : t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const num = v => { const n = Number(String(v).replace(',', '.')); return String(v).trim() === '' || isNaN(n) ? 0 : n; };
  let dados = null, tipo = '', arquivos = [], qtd = {}, leitura = null, lendo = 0;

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
      try { arquivos.push(await lerArquivo(f)); } catch (e) { App.toast('⚠ ' + e.message); }
    }
    miniaturas();
    if (arquivos.length && !leitura && tipo === 'Com nota') lerNota(arquivos[0]);
  }

  // ---------- Leitura da nota (OCR do Google) ----------
  function info(html) { $('rLeitura').innerHTML = html; $('rLeitura').hidden = !html; }
  const reais = v => 'R$ ' + Number(v).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+,)/g, '.');
  async function lerNota(arq) {
    if (!navigator.onLine || !CONFIG.APPS_SCRIPT_URL) { info('📵 Sem internet: escolha o fornecedor na lista.'); return; }
    const vez = ++lendo;
    info('🔎 Lendo a nota…');
    try {
      const r = await fetch(CONFIG.APPS_SCRIPT_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ acao: 'lerNota', dados: { dataUrl: arq.dataUrl } }) });
      const j = await r.json();
      if (vez !== lendo || !arquivos.includes(arq)) return;
      if (!j.ok || !j.lido) { info('⚠ Não consegui ler a nota. Preencha abaixo.' + (j.erro ? '<br><small>Motivo: ' + esc(j.erro) + '</small>' : '')); return; }
      leitura = j; preencher(j);
    } catch (e) { if (vez === lendo) info('⚠ Não consegui ler a nota agora. Preencha abaixo.'); }
  }
  function preencher(j) {
    const nomes = ((dados && dados.fornecedores) || []).map(f => f.nome);
    if (j.forn && nomes.includes(j.forn) && !$('rForn').value) { $('rForn').value = j.forn; qtd = {}; }
    if (j.valor && !$('rValor').value) $('rValor').value = String(j.valor.toFixed(2)).replace('.', ',');
    formulario();
    const curto = j.forn && ((dados.fornecedores.find(f => f.nome === j.forn) || {}).curto || j.forn);
    const venc = (j.vencimentos || []).map(v => v.data + (v.valor ? ' (' + reais(v.valor) + ')' : '')).join(', ');
    info('📄 <b>Lido da nota. Confira:</b><br>' +
      (curto ? '✓ Fornecedor: ' + esc(curto) : '⚠ Fornecedor não reconhecido' + (j.cnpj ? ' (CNPJ ' + esc(j.cnpj) + '). Escolha na lista: o app aprende para a próxima.' : '. Escolha na lista.')) +
      (j.valor ? '<br>✓ Valor: ' + reais(j.valor) : '') + (venc ? '<br>✓ Vencimento: ' + esc(venc) : ''));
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
    arquivos.splice(i, 1); miniaturas();
    if (i === 0) { leitura = null; lendo++; info(''); if (arquivos.length && tipo === 'Com nota') lerNota(arquivos[0]); }
  });

  // ---------- Tipo, fornecedor e itens ----------
  function marcarTipo(v) {
    $('rTipo').querySelectorAll('.opcao').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.v === v)));
    tipo = v; formulario();
  }
  $('rTipo').addEventListener('click', e => {
    const b = e.target.closest('.opcao'); if (!b) return;
    marcarTipo(b.dataset.v);
    if (tipo === 'Com nota' && arquivos.length && !leitura) lerNota(arquivos[0]);
  });
  $('rForn').addEventListener('change', () => { qtd = {}; formulario(); });
  function formulario() {
    $('rCorpo').hidden = !tipo;
    const com = tipo === 'Com nota';
    // Com nota: a foto vem logo depois da escolha. Sem nota: vai para o fim, opcional.
    if (com) $('rCorpo').insertBefore($('rFotoBloco'), $('rFornRot')); else $('rFotoFim').appendChild($('rFotoBloco'));
    $('rFotoRot').textContent = com ? '2. Foto da nota' : '4. Foto da mercadoria (opcional)';
    $('rFornRot').textContent = (com ? '3' : '2') + '. Fornecedor';
    if (!com) info('');
    $('rValorBloco').hidden = !com;
    const f = $('rForn').value, itens = (dados && dados.itens[f]) || [];
    $('rItensBloco').hidden = !f || !itens.length;
    $('rItensRot').textContent = com ? '4. O que chegou (opcional: conferir com a nota)' : '3. O que chegou (obrigatório)';
    $('rItens').innerHTML = itens.map(it => `<div class="item-rec"><span>${esc(it.item)}<small>${esc(it.un)}</small></span>
      <div class="linha-passo mini">
        <button type="button" class="btn-passo" data-item="${esc(it.item)}" data-d="-1" aria-label="Menos">−</button>
        <input class="campo num" inputmode="decimal" data-item="${esc(it.item)}" value="${qtd[it.item] ? String(qtd[it.item]).replace('.', ',') : ''}" placeholder="0">
        <button type="button" class="btn-passo" data-item="${esc(it.item)}" data-d="1" aria-label="Mais">+</button></div></div>`).join('');
  }
  $('rItens').addEventListener('click', e => {
    const b = e.target.closest('.btn-passo'); if (!b) return;
    const it = b.dataset.item; qtd[it] = Math.max(0, (qtd[it] || 0) + Number(b.dataset.d));
    const i = [...$('rItens').querySelectorAll('input')].find(x => x.dataset.item === it);
    if (i) i.value = qtd[it] ? String(qtd[it]).replace('.', ',') : '';
  });
  $('rItens').addEventListener('input', e => { const i = e.target.closest('input[data-item]'); if (i) qtd[i.dataset.item] = num(i.value); });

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
      cnpj: tipo === 'Com nota' && leitura ? leitura.cnpj || '' : '', vencimentos: tipo === 'Com nota' && leitura ? leitura.vencimentos || [] : []
    });
    App.toast(navigator.onLine ? '✓ Recebimento registrado.' : '✓ Guardado no celular. Vai sozinho quando voltar a internet.');
    limpar(); location.hash = '#inicio';
  };
  function limpar() {
    tipo = ''; arquivos = []; qtd = {}; leitura = null; lendo++; info(''); $('rValor').value = ''; $('rForn').value = '';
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
