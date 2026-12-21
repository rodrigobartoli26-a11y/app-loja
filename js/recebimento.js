// Tela Recebimento (fase 1): fotos/PDF → Com nota / Sem nota → fornecedor → itens que chegaram → Registrar.
// Itens viram Entrada no estoque (aba Baixas). Leitura automática da nota (OCR) fica para a fase 2.
(function () {
  const $ = id => document.getElementById(id);
  const esc = t => String(t == null ? '' : t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const num = v => { const n = Number(String(v).replace(',', '.')); return String(v).trim() === '' || isNaN(n) ? 0 : n; };
  let dados = null, tipo = '', arquivos = [], qtd = {};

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
    arquivos.splice(Number(b.dataset.tirar), 1); miniaturas();
  });

  // ---------- Tipo, fornecedor e itens ----------
  $('rTipo').addEventListener('click', e => {
    const b = e.target.closest('.opcao'); if (!b) return;
    $('rTipo').querySelectorAll('.opcao').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
    tipo = b.dataset.v; formulario();
  });
  $('rForn').addEventListener('change', () => { qtd = {}; formulario(); });
  function formulario() {
    $('rValorBloco').hidden = tipo !== 'Com nota';
    const f = $('rForn').value, itens = (dados && dados.itens[f]) || [];
    $('rItensBloco').hidden = !f || !itens.length;
    $('rItensRot').textContent = tipo === 'Sem nota' ? '4. O que chegou (obrigatório)' : '4. O que chegou (opcional: conferir com a nota)';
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
    if (!arquivos.length) return erro(tipo === 'Sem nota' ? 'Falta a foto da mercadoria.' : 'Falta a foto da nota.');
    if (!tipo) return erro('Diga se veio com nota ou sem nota.');
    if (!forn) return erro('Escolha o fornecedor.');
    if (tipo === 'Sem nota' && !itens.length) return erro('Sem nota: coloque quanto chegou de cada item.');
    erro('');
    await Fila.adicionar('recebimento', {
      quem: App.usuario(), quando: new Date().toISOString(), tipo, forn, valor: num($('rValor').value) || '', itens, arquivos
    });
    App.toast(navigator.onLine ? '✓ Recebimento registrado.' : '✓ Guardado no celular. Vai sozinho quando voltar a internet.');
    limpar(); location.hash = '#inicio';
  };
  function limpar() {
    tipo = ''; arquivos = []; qtd = {}; $('rValor').value = ''; $('rForn').value = '';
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
