// Tela Recebimento: "Lançar nota" (com a saída "Não tenho a nota" dentro), Gabriel ou Irineu.
// Nota sem pedido, sem nota ou repetida fica esperando a Gestão (Entregas) e não entra no estoque.
// Com nota: foto da nota → (com internet) o Google lê e pré-preenche fornecedor, valor e vencimento → confere → itens (opcional).
// Sem nota: fornecedor → itens (obrigatório) → foto da mercadoria (opcional). Itens viram Entrada no estoque (aba Baixas).
(function () {
  const $ = id => document.getElementById(id);
  const esc = t => String(t == null ? '' : t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const num = v => { const n = Number(String(v).replace(',', '.')); return String(v).trim() === '' || isNaN(n) ? 0 : n; };
  const GABRIEL = 'Carnes do Gabriel', IRINEU = 'Irineu';     // chegam sempre sem nota: botão próprio, só com os itens deles
  const direto = t => t === GABRIEL || t === IRINEU;
  const fmtq = v => v ? String(Math.round(v * 100) / 100).replace('.', ',') : '0';
  // Ovos chegam em caixa fechada: a pessoa digita caixas; no estoque entra na unidade do Cadastro (12 cartelas).
  const caixa = it => tipo !== 'Com nota' && (CONFIG.CAIXA_FECHADA || {})[it] || null, porCx = it => caixa(it) ? caixa(it).cada : 1;
  const fornIrineu = () => ((((dados && dados.fornecedores) || []).find(f => /irineu/i.test(f.nome)) || {}).nome) || 'Irineu Citrus';
  const isoHoje = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
  const dm = iso => iso.slice(8, 10) + '/' + iso.slice(5, 7);
  const carnes = () => (dados && dados.carnes) || ['Frango Desfiado 1kg', 'Carne Desfiada 1kg'];
  const tritura = () => (dados && dados.tritura) || [];       // queijo, presunto e peru: às vezes vão para o Gabriel triturar
  const vaiGabriel = it => { const t = tritura().find(x => x.item === it); return !!t && (gabSim[it] === undefined ? t.sempre : gabSim[it]); };
  let gabSim = {};
  let dados = null, tipo = '', arquivos = [], qtd = {}, leitura = null, valorAuto = '', fornTrocar = false, valorEditando = false, soma = null, dataAuto = '';

  // ---------- Fotos e PDF ----------
  // forte: maior e com mais contraste, para a segunda leitura (não é a que fica guardada).
  function lerArquivo(f, forte) {
    return new Promise((ok, erroL) => {
      if (f.type === 'application/pdf') {
        if (f.size > 8e6) return erroL(new Error('PDF muito grande (máx. 8 MB).'));
        const fr = new FileReader(); fr.onload = () => ok({ nome: f.name, dataUrl: fr.result, pdf: true }); fr.readAsDataURL(f); return;
      }
      const img = new Image();
      img.onload = () => {
        const k = Math.min(1, (forte ? 2600 : 1600) / Math.max(img.width, img.height)); // nota precisa ficar legível
        const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        const cx = c.getContext('2d'); if (forte) cx.filter = 'grayscale(1) contrast(1.35)';
        cx.drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(img.src);
        ok({ nome: f.name, dataUrl: c.toDataURL('image/jpeg', 0.8) });
      };
      img.onerror = () => erroL(new Error('Não consegui abrir esse arquivo.'));
      img.src = URL.createObjectURL(f);
    });
  }
  async function adicionar(lista) {
    // Com nota: a 1ª foto zera o que estava na tela (fornecedor, total, itens). Vale só o que a nota ler.
    if (tipo === 'Com nota' && !arquivos.length && lista.length) {
      $('rForn').value = ''; $('rValor').value = ''; valorAuto = ''; $('rData').value = dataAuto = ''; fornTrocar = false; valorEditando = false;
      qtd = {}; manual = new Set(); auto = {}; escolhas = {}; naoRec = []; incluidos = new Set(); editando = new Set();
    }
    for (const f of lista) {
      try { const a = await lerArquivo(f); originais.set(a, f); arquivos.push(a); if (tipo === 'Com nota') lerNota(a); } catch (e) { App.toast('⚠ ' + e.message); }
    }
    miniaturas();
  }

  // ---------- Leitura da nota (OCR do Google): cada folha é lida ao entrar; o app junta tudo, em qualquer ordem ----------
  const originais = new WeakMap(); // arquivo → foto como saiu da câmera
  const paginas = new Map();   // arquivo → { estado: 'lendo'|'ok'|'erro', res, erro }
  let manual = new Set(), auto = {}, escolhas = {}, naoRec = [], incluidos = new Set(), editando = new Set();
  function info(html) { $('rLeitura').innerHTML = html; $('rLeitura').hidden = !html; }
  const reais = v => 'R$ ' + Number(v).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+,)/g, '.');
  const nrm = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const PARADAS = new Set(['pacote', 'pct', 'und', 'unid', 'com', 'para', 'caixa', 'tipo', 'sabor', 'pote', 'cartela', 'saco', 'balde', 'rolo', 'pack']);
  const fichas = t => nrm(t).split(' ').filter(w => (w.length >= 3 || /^\d+(g|kg|ml|l)$/.test(w)) && !PARADAS.has(w));
  async function pedirLeitura(dataUrl) {
    const r = await fetch(CONFIG.APPS_SCRIPT_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ acao: 'lerNota', token: App.token(), dados: { dataUrl } }) });
    return r.json();
  }
  // Soma dos itens lidos (valor de cada linha) x total dos produtos (ou da nota). falta > 0: não leu algum produto.
  function conferirSoma(boas) {
    const linhas = [].concat(...boas.map(r => r.linhas || [])), semPreco = linhas.filter(l => !(l.v > 0)).length;
    const prod = (boas.find(r => r.valorProdutos) || {}).valorProdutos, ref = prod || (boas.find(r => r.valor && r.valorRotulado) || boas.find(r => r.valor) || {}).valor;
    if (!linhas.length || !ref) return null;
    const cent = v => Math.round(v * 100) / 100, itens = cent(linhas.reduce((a, l) => a + (l.v > 0 ? l.v : 0), 0)), falta = cent(ref - itens);
    return { itens, ref, prod: !!prod, falta, semPreco, total: linhas.length, ok: !semPreco && Math.abs(falta) <= Math.max(1, ref * 0.005) };
  }
  const naoBate = s => !!s && !s.ok && !s.semPreco;
  // A soma não deu o total: lê de novo, uma vez, com a foto maior e mais contraste. Fica a leitura que chegar mais perto do total.
  let relendo = false;
  async function reler() {
    const alvo = arquivos.filter(a => { const p = paginas.get(a); return p && p.estado === 'ok' && !p.relida && !a.pdf && originais.get(a); });
    if (!alvo.length || !navigator.onLine) return;
    relendo = true; alvo.forEach(a => { paginas.get(a).relida = true; }); recalcular();
    const novas = await Promise.all(alvo.map(async a => { try { const j = await pedirLeitura((await lerArquivo(originais.get(a), true)).dataUrl); return j.ok && j.lido ? j : null; } catch (e) { return null; } }));
    relendo = false;
    const boas = () => [...paginas.values()].filter(p => p.estado === 'ok').map(p => p.res);
    const nota = s => !s ? 1e9 : Math.abs(s.falta) + (s.semPreco ? 0.5 : 0);
    alvo.forEach((a, i) => {
      const p = paginas.get(a), nova = novas[i]; if (!p || !nova) return; // foto tirada enquanto lia
      const velha = p.res, antes = nota(conferirSoma(boas()));
      p.res = Object.assign({}, nova); ['forn', 'cnpj', 'numero', 'folha', 'dataNota', 'valor', 'valorProdutos', 'valorRotulado'].forEach(k => { if (!p.res[k] && velha[k]) p.res[k] = velha[k]; });
      if (!(nota(conferirSoma(boas())) < antes)) p.res = velha;
    });
    recalcular();
  }
  async function lerNota(arq) {
    if (!navigator.onLine || !CONFIG.APPS_SCRIPT_URL) { paginas.set(arq, { estado: 'erro', erro: 'sem internet' }); recalcular(); return; }
    paginas.set(arq, { estado: 'lendo' }); recalcular();
    let p;
    try {
      const j = await pedirLeitura(arq.dataUrl);
      p = j.ok && j.lido ? { estado: 'ok', res: j } : { estado: 'erro', erro: j.erro || '' };
    } catch (e) { p = { estado: 'erro', erro: 'sem conexão' }; }
    if (!arquivos.includes(arq) || !paginas.has(arq)) return; // foto tirada enquanto lia
    paginas.set(arq, p); recalcular();
  }
  function fornPelosItens(boas) {
    const mapa = (dados && dados.mapa) || [], todos = todosItens(), achados = {}; // item → fornecedor no Cadastro
    boas.forEach(r => (r.linhas || []).forEach(l => {
      const c = Casar.casar(l, todos, mapa, escolhas), i = c.item && todos.find(x => x.item === c.item);
      if (i) achados[i.item] = i.forn;
    }));
    // Um item só é pouco para sugerir; e uma linha lida errada não pode derrubar as outras.
    const v = Object.values(achados), conta = x => v.filter(y => y === x).length, f = v.slice().sort((a, b) => conta(b) - conta(a))[0];
    return conta(f) >= 2 && conta(f) >= v.length * 0.7 && dados.fornecedores.some(x => x.nome === f) ? f : '';
  }
  function recalcular() {
    const lista = arquivos.filter(a => paginas.has(a)).map(a => paginas.get(a));
    if (tipo !== 'Com nota' || !lista.length) { leitura = null; auto = {}; naoRec = []; soma = null; info(''); formulario(); return; }
    const vistas = {}, boas = [];
    let repetidas = 0;
    lista.forEach(p => {
      if (p.estado !== 'ok') return;
      const k = p.res.numero && p.res.folha ? p.res.numero + '|' + p.res.folha : '';
      if (k && vistas[k]) { repetidas++; return; }
      if (k) vistas[k] = 1; boas.push(p.res);
    });
    const pri = c => (boas.find(r => r[c] && (!Array.isArray(r[c]) || r[c].length)) || {})[c];
    const comValor = boas.find(r => r.valor && r.valorRotulado) || boas.find(r => r.valor) || {}; // total da nota tem preferência
    leitura = boas.length ? { forn: pri('forn') || '', cnpj: pri('cnpj') || '', numero: pri('numero') || '', valor: comValor.valor || '', vencimentos: pri('vencimentos') || [] } : null;
    soma = conferirSoma(boas);
    const nomes = ((dados && dados.fornecedores) || []).map(f => f.nome);
    // A foto não mostrou o fornecedor nem o CNPJ: se quase todos os itens reconhecidos são do mesmo, sugere esse. Quem recebe confere.
    // Com CNPJ lido e desconhecido não sugere: é fornecedor novo ou compra em outro lugar.
    if (leitura && !leitura.forn && !leitura.cnpj && !fornTrocar) {
      const s = fornPelosItens(boas);
      if (s && (!$('rForn').value || $('rForn').value === s)) { leitura.forn = s; leitura.pelosItens = true; }
    }
    if (leitura && leitura.forn && nomes.includes(leitura.forn) && !fornTrocar) $('rForn').value = leitura.forn; // a nota manda (só a pessoa trocando muda)
    if (leitura && leitura.valor) {
      const v = Number(leitura.valor).toFixed(2).replace('.', ',');
      if (!$('rValor').value || $('rValor').value === valorAuto) { $('rValor').value = v; valorAuto = v; }
    }
    const dn = pri('dataNota'); if (dn && (!$('rData').value || $('rData').value === dataAuto)) $('rData').value = dataAuto = dn;
    // Itens: cada linha da nota → item do fornecedor (aprendido, escolhido ou por palavras parecidas).
    const f = $('rForn').value, itensF = (dados && dados.itens[f]) || [];
    const mapa = (dados && dados.mapa) || [], todos = todosItens();
    const novoAuto = {}; naoRec = [];
    boas.forEach(r => (r.linhas || []).forEach(l => {
      let c = Casar.casar(l, itensF, mapa, escolhas), outro = '';
      if (c.fora) return; // "não é do estoque"
      if (!c.item && escolhas[l.t] === undefined) {
        // não é do fornecedor? tenta nos outros, só se bater muito bem
        // (o que já foi confirmado antes está no mapa aprendido: entra sem aviso)
        const o = Casar.casar(l, todos.filter(x => x.forn !== f), mapa, {});
        if (o.item) { c = o; outro = o.conhecido ? '' : (todos.find(x => x.item === o.item) || {}).forn || ''; }
      }
      if (!c.item) { naoRec.push(l); return; }
      const q = Math.round(l.qtd / (c.fator || 1) * 1000) / 1000;
      if (novoAuto[c.item]) novoAuto[c.item].dup.push(q);
      else novoAuto[c.item] = { q, qtdNota: l.qtd, un: l.un, conhecido: c.conhecido, outro, dup: [], texto: l.t, fator: c.fator || 1 };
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
      if (curto || !lendoN) partes.push(curto ? (leitura.pelosItens ? '⚠ Fornecedor: parece ' + esc(curto) + ', pelos itens. Confira.' : '✓ Fornecedor: ' + esc(curto)) : '⚠ Fornecedor não reconhecido' + (leitura.cnpj ? ' (CNPJ ' + esc(leitura.cnpj) + '). Escolha na lista: o app aprende para a próxima.' : '. Escolha na lista.'));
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
    if (relendo) partes.push('🔎 A soma dos itens não deu o total. Lendo de novo…');
    info(partes.join('<br>'));
    // Só com todas as folhas lidas; falta de preço em uma parte das linhas também vale uma segunda leitura.
    if (!relendo && !lendoN && soma && !soma.ok && soma.semPreco < soma.total) reler();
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
    if (v !== tipo && (direto(v) || direto(tipo))) { qtd = {}; manual = new Set(); incluidos = new Set(); $('rForn').value = ''; } // não mistura com o que foi digitado no outro tipo
    $('rTipo').querySelectorAll('.opcao').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.v === (v === 'Sem nota' ? 'Com nota' : v))));
    tipo = v; formulario();
  }
  $('rTipo').addEventListener('click', e => {
    const b = e.target.closest('.opcao'); if (!b) return;
    marcarTipo(b.dataset.v);
    if (tipo === 'Com nota') arquivos.forEach(a => { if (!paginas.has(a)) lerNota(a); });
    recalcular();
  });
  // Sem nota: some o que foi lido de alguma foto; volta para a foto se achar a nota.
  const trocarNota = v => { limpar(); marcarTipo(v); recalcular(); };
  $('rNaoTenho').onclick = async () => { if (arquivos.length && !await App.confirmar('Tem certeza que quer tirar a foto da nota e lançar sem nota?', '✓ Sem nota')) return; trocarNota('Sem nota'); $('rMotivo').focus(); };
  $('rTemNota').onclick = () => trocarNota('Com nota');
  // Outra foto: joga fora a leitura e abre a câmera. A foto nova zera a tela (adicionar).
  $('rOutraFoto').onclick = () => { arquivos = []; paginas.clear(); miniaturas(); recalcular(); $('rCamera').click(); };
  $('rFornTrocar').onclick = () => { fornTrocar = true; formulario(); Escolher.abrir($('rForn')); };
  $('rValorEd').onclick = () => { valorEditando = true; formulario(); $('rValor').focus(); };
  $('rValorOk').onclick = () => {
    const v = num(String($('rValor').value).replace(/\.(?=\d{3}(?:\D|$))/g, '')); $('rValor').value = v ? v.toFixed(2).replace('.', ',') : ''; valorAuto = '';
    if (v) { valorEditando = false; formulario(); }
  };
  $('rForn').addEventListener('change', () => { qtd = {}; manual = new Set(); auto = {}; incluidos = new Set(); editando = new Set(); recalcular(); });
  function formulario() {
    $('rCorpo').hidden = !tipo;
    const com = tipo === 'Com nota';
    // Com nota: a foto vem logo depois da escolha. Sem nota: vai para o fim, opcional.
    if (com) $('rCorpo').insertBefore($('rFotoBloco'), $('rFornRot')); else $('rFotoFim').appendChild($('rFotoBloco'));
    const gab = direto(tipo);
    $('rFornRot').hidden = gab;
    $('rFotoRot').textContent = com ? '2. Foto da nota' : (gab ? '3.' : '5.') + ' Foto da mercadoria (opcional)';
    $('rFotoDica').hidden = $('rNaoTenho').hidden = !com;
    $('rFornRot').textContent = '3. Fornecedor';
    if (!com) info('');
    // Com nota: fornecedor e total vêm da leitura. Só abre a lista se não reconheceu (ou se pedir para trocar).
    const lendo = [...paginas.values()].some(p => p.estado === 'lendo'), lidas = com && arquivos.length > 0 && !lendo;
    const reconhecido = com && leitura && leitura.forn && $('rForn').value === leitura.forn && !fornTrocar;
    const fCurto = n => ((dados && dados.fornecedores.find(x => x.nome === n)) || {}).curto || n;
    $('rFornLido').hidden = !com || (lidas && !reconhecido);
    $('rFornTrocar').hidden = !reconhecido;
    $('rFornTxt').textContent = !com ? '' : reconhecido ? (leitura.pelosItens ? '⚠ ' + fCurto($('rForn').value) + ' (pelos itens, confira)' : '✓ ' + fCurto($('rForn').value) + ' (lido da nota)') : !arquivos.length ? 'Tire a foto da nota primeiro.' : 'Lendo a nota…';
    $('rForn').hidden = gab || (com && !(lidas && !reconhecido));
    $('rValorBloco').hidden = !com || !arquivos.length;
    $('rDataBloco').hidden = !com || !lidas; $('rMotivoBloco').hidden = tipo !== 'Sem nota';
    mostrarPedido();
    if (com && lidas && !$('rValor').value && !valorEditando) valorEditando = true; // não leu o total: pede para digitar
    $('rValorVer').hidden = valorEditando; $('rValorEdit').hidden = !valorEditando;
    $('rValorTxt').textContent = $('rValor').value ? reais(num($('rValor').value)) : (lendo ? 'lendo…' : '—');
    $('rSoma').hidden = !com || !soma || lendo;
    $('rSoma').hidden = $('rSoma').hidden || relendo; $('rOutraFoto').hidden = $('rSoma').hidden || !naoBate(soma);
    if (soma) {
      $('rSoma').className = soma.ok ? 'lido' : naoBate(soma) ? 'aviso' : 'alerta';
      $('rSoma').textContent = soma.ok ? '✓ Soma dos itens confere com a nota (' + reais(soma.itens) + ')'
        : naoBate(soma) ? textoSoma() + (soma.falta > 0 ? ' Tire outra foto, com a nota inteira e de perto. Se tiver outra folha, inclua também.' : ' Tire outra foto ou confira as quantidades.')
          : '⚠ Não li o preço de ' + (soma.semPreco === soma.total ? 'nenhum item' : soma.semPreco + (soma.semPreco > 1 ? ' itens' : ' item')) + ', então não deu para conferir a soma. Veja se todos os produtos da nota estão aqui embaixo.';
    }
    const f = $('rForn').value, itensF = (dados && dados.itens[f]) || [], todos = todosItens();
    const nota = it => {
      const a = com && auto[it.item], tri = com && tritura().some(x => x.item === it.item);
      let h = tri ? `<button type="button" class="opcao gab-btn" data-gab="${esc(it.item)}" aria-pressed="${vaiGabriel(it.item)}">Foi para o Gabriel triturar</button>` +
        (vaiGabriel(it.item) ? '<small class="gabriel">🥩 Entra no estoque quando o Gabriel entregar</small>' : '') : '';
      if (!a) return h;
      h += carnes().includes(it.item) ? '<small class="gabriel">🥩 Vai para o Gabriel: não entra no estoque</small>' : '';
      h += '<small class="lido">📄 lido da nota: ' + String(a.qtdNota).replace('.', ',') + ' ' + esc(a.un) + '</small>';
      if (a.outro) h += '<small class="alerta">⚠ no Cadastro é do ' + esc(a.outro) + ', confira</small>';
      if (a.dup.length) h += '<small class="alerta">⚠ apareceu ' + (a.dup.length + 1) + ' vezes na nota (' + [a.q].concat(a.dup).map(v => String(v).replace('.', ',')).join(' e ') + '), confira</small>';
      else if (!a.conhecido && /^(CX|CXA|FD|FDO|DZ|PCT|PC|PAC|PCTE|SC|SAC|BD|BDJ)$/.test(a.un)) h += '<small class="alerta">⚠ confira a unidade (nota em ' + esc(a.un) + ')</small>';
      return h;
    };
    const nomeLista = i => App.nome(i.item) + ' – ' + App.detalhe(i.item, i.un);
    // Lista para escolher: primeiro os do fornecedor, depois os outros.
    const opcoesDe = (excluir) => {
      const doF = itensF.filter(i => !excluir.has(i.item)), outros = todos.filter(i => i.forn !== f && !excluir.has(i.item));
      return doF.map(i => `<option value="${esc(i.item)}" data-busca="${esc(i.item)}">${esc(nomeLista(i))}</option>`).join('') +
        (outros.length ? '<optgroup label="Outros fornecedores">' + outros.map(i => `<option value="${esc(i.item)}" data-busca="${esc(i.item)}">${esc(nomeLista(i))}</option>`).join('') + '</optgroup>' : '');
    };
    $('rNaoRec').hidden = !com || !naoRec.length || !f;
    $('rNaoRecLista').innerHTML = (com && f ? naoRec : []).map(l => `<div class="nao-rec"><span>${esc(l.t)} <b>${String(l.qtd).replace('.', ',')} ${esc(l.un)}</b></span>
      <select class="campo" data-texto="${esc(l.t)}"><option value="">Qual item é?</option>${opcoesDe(new Set())}<option value="-">Não é do estoque</option></select></div>`).join('');
    if (com) {
      // Com nota: só os itens lidos (e os incluídos à mão). Número travado; "Corrigir" abre o campo.
      const nomes = [...new Set([...Object.keys(auto), ...incluidos])];
      const lista = nomes.map(n => todos.find(i => i.item === n) || { item: n, un: '' });
      $('rItensBloco').hidden = !lidas || (!f && !lista.length);
      $('rItensRot').textContent = '4. O que chegou' + (lista.length ? ' (confira com a nota)' : '');
      $('rItens').innerHTML = (lista.length ? '' : '<p class="dica">Nenhum item lido ainda. Use "+ Incluir item" se precisar.</p>') + lista.map(it => {
        const ed = editando.has(it.item), k = esc(it.item);
        return `<div class="item-rec"><span>${esc(App.nome(it.item))}<small>${esc(App.detalhe(it.item, it.un))}</small>${nota(it)}${manual.has(it.item) && auto[it.item] ? '<small class="lido">✏️ corrigido</small>' : ''}</span>
          ${ed ? `<div class="corrigir"><input class="campo num" inputmode="decimal" data-item="${k}" value="${qtd[it.item] ? fmtq(qtd[it.item]) : ''}" placeholder="0">
              <button type="button" class="btn-acao forte" data-ok="${k}">OK</button></div>`
            : `<div class="travado"><b class="qtd-grande">${fmtq(qtd[it.item])}</b>
              <button type="button" class="btn-acao" data-editar="${k}">✏️ Corrigir</button>
              ${incluidos.has(it.item) && !auto[it.item] ? `<button type="button" class="btn-link" data-tirar-item="${k}">Tirar</button>` : ''}</div>`}</div>`;
      }).join('');
      $('rIncluirBloco').hidden = !f || !lidas;
      $('rIncluirSel').innerHTML = '<option value="">Escolha o item…</option>' + opcoesDe(new Set(nomes));
      return;
    }
    // Sem nota: lista do fornecedor + itens de outros fornecedores incluídos à mão.
    const extras = [...incluidos].filter(n => !itensF.some(i => i.item === n)).map(n => todos.find(i => i.item === n) || { item: n, un: '' });
    const itens = tipo === GABRIEL ? carnes().map(n => ({ item: n, un: 'pacotes prontos de 1 kg' })).concat(tritura()) : tipo === IRINEU ? (dados && dados.itens[fornIrineu()]) || [] : itensF.concat(extras);
    $('rIncluirBloco').hidden = gab || !f;
    $('rIncluirSel').innerHTML = '<option value="">Escolha o item…</option>' +
      todos.filter(i => i.forn !== f && !incluidos.has(i.item)).map(i => `<option value="${esc(i.item)}" data-busca="${esc(i.item)}">${esc(nomeLista(i))} (${esc(i.forn)})</option>`).join('');
    $('rItensBloco').hidden = !gab && (!f || !itens.length);
    $('rItensRot').textContent = tipo === GABRIEL ? '2. Quantos sacos o Gabriel entregou?' : gab ? '2. Quanto o Irineu entregou?' : '4. O que chegou (obrigatório)';
    $('rItens').innerHTML = itens.map(it => `<div class="item-rec"><span>${esc(App.nome(it.item))}<small>${caixa(it.item) ? 'caixa fechada (' + esc(caixa(it.item).detalhe) + ')' : tipo === GABRIEL && carnes().includes(it.item) ? esc(it.un) : esc(App.detalhe(it.item, it.un))}</small></span>
      <div class="linha-passo mini">
        <button type="button" class="btn-passo" data-item="${esc(it.item)}" data-d="-1" aria-label="Menos">−</button>
        <input class="campo num" inputmode="decimal" data-item="${esc(it.item)}" value="${qtd[it.item] ? fmtq(qtd[it.item] / porCx(it.item)) : ''}" placeholder="0">
        <button type="button" class="btn-passo" data-item="${esc(it.item)}" data-d="1" aria-label="Mais">+</button></div></div>`).join('');
  }
  // Acha o pedido da nota: mesmo fornecedor, feito até a data da nota e com algum item igual (mesma regra da planilha, em Pedido.gs).
  function acharPedido() {
    const f = $('rForn').value, d = tipo === 'Com nota' ? $('rData').value : isoHoje(), nomes = Object.keys(qtd).filter(k => qtd[k] > 0);
    const dias = a => Math.round((new Date(d + 'T12:00:00') - new Date(a + 'T12:00:00')) / 864e5);
    return ((dados && dados.pedidos) || []).filter(p => p.forn === f && p.data <= d && (p.espera || dias(p.data) <= 7) && (!nomes.length || p.itens.some(i => nomes.includes(i))))
      .sort((a, b) => b.data.localeCompare(a.data))[0] || null;
  }
  function repetida() {
    if (tipo !== 'Com nota' || !leitura || !leitura.numero) return null;
    return ((dados && dados.recentes) || []).find(x => x.forn === $('rForn').value && x.numero === leitura.numero && (x.dataNota === $('rData').value || Math.abs(x.valor - num($('rValor').value)) < 0.01)) || null;
  }
  // Por que este recebimento precisa da conferência da Gestão ('' = não precisa).
  const textoSoma = () => 'Os itens lidos somam ' + reais(soma.itens) + ' e ' + (soma.prod ? 'os produtos da nota' : 'a nota') + ' ' + (soma.prod ? 'somam ' : 'soma ') + reais(soma.ref) + '. ' + (soma.falta > 0 ? 'Faltam ' + reais(soma.falta) + ': algum produto não foi lido.' : 'Sobram ' + reais(-soma.falta) + ': algum número foi lido errado.');
  // Quem recebe já acertou à mão (corrigiu ou incluiu item)? Então a soma da leitura não vale mais.
  const faltaProduto = () => tipo === 'Com nota' && naoBate(soma) && !incluidos.size && !manual.size;
  function precisaConferir() {
    if (direto(tipo)) return '';
    const r = repetida();
    return faltaProduto() && !r ? 'A soma dos itens não bate com a nota' : r ? 'Essa nota já foi lançada em ' + dm(r.dia) : tipo === 'Sem nota' && !App.ehGestao() ? 'Está sem nota' : acharPedido() ? '' : 'Não achei um pedido desta compra';
  }
  function mostrarPedido() {
    const pronto = tipo && !direto(tipo) && $('rForn').value && (tipo === 'Sem nota' || $('rData').value), pq = pronto ? precisaConferir() : '', p = pronto && acharPedido();
    $('rPedido').hidden = !pronto;
    $('rPedido').textContent = !pronto ? '' : pq ? '⏳ ' + pq + '. Pode registrar: ' + (App.ehGestao() ? 'o app pergunta se soma no estoque.' : 'a Gestão confere antes de entrar no estoque.') : '✓ Pedido de ' + dm(p.data) + ' encontrado.';
  }
  $('rData').addEventListener('change', mostrarPedido);
  function todosItens() {
    const out = [];
    Object.keys((dados && dados.itens) || {}).forEach(fo => dados.itens[fo].forEach(i => out.push({ item: i.item, un: i.un, forn: fo })));
    return out;
  }
  $('rItens').addEventListener('click', e => {
    const gb = e.target.closest('[data-gab]'); if (gb) { gabSim[gb.dataset.gab] = !vaiGabriel(gb.dataset.gab); formulario(); return; }
    const ed = e.target.closest('[data-editar]'), ok = e.target.closest('[data-ok]'), ti = e.target.closest('[data-tirar-item]');
    if (ed) { editando.add(ed.dataset.editar); formulario(); const i = [...$('rItens').querySelectorAll('input')].find(x => x.dataset.item === ed.dataset.editar); if (i) i.focus(); return; }
    if (ok) {
      const it = ok.dataset.ok, i = [...$('rItens').querySelectorAll('input')].find(x => x.dataset.item === it);
      qtd[it] = i ? num(i.value) : 0; manual.add(it); editando.delete(it); formulario(); return;
    }
    if (ti) { const it = ti.dataset.tirarItem; incluidos.delete(it); editando.delete(it); delete qtd[it]; manual.delete(it); formulario(); return; }
    const b = e.target.closest('.btn-passo'); if (!b) return;
    const it = b.dataset.item; manual.add(it); qtd[it] = Math.max(0, (qtd[it] || 0) + Number(b.dataset.d) * porCx(it));
    const i = [...$('rItens').querySelectorAll('input')].find(x => x.dataset.item === it);
    if (i) i.value = qtd[it] ? fmtq(qtd[it] / porCx(it)) : '';
  });
  $('rItens').addEventListener('input', e => {
    const i = e.target.closest('input[data-item]'); if (!i || tipo === 'Com nota') return; // com nota: só vale ao tocar OK
    manual.add(i.dataset.item); qtd[i.dataset.item] = num(i.value) * porCx(i.dataset.item); mostrarPedido();
  });
  $('rIncluir').onclick = () => { $('rIncluirSel').hidden = false; Escolher.abrir($('rIncluirSel')); };
  $('rIncluirSel').addEventListener('change', () => {
    const it = $('rIncluirSel').value; if (!it) return;
    incluidos.add(it); if (tipo === 'Com nota') editando.add(it); $('rIncluirSel').hidden = true; formulario();
    const i = [...$('rItens').querySelectorAll('input')].find(x => x.dataset.item === it); if (i) i.focus();
  });
  $('rNaoRecLista').addEventListener('change', e => {
    const sel = e.target.closest('select[data-texto]'); if (!sel || !sel.value) return;
    escolhas[sel.dataset.texto] = sel.value; recalcular();
  });

  // ---------- Registrar ----------
  // O que a pessoa confirmou vira "aprendido": na próxima nota entra direto, sem aviso.
  function aprender() {
    const out = Object.keys(escolhas).filter(t => escolhas[t] && escolhas[t] !== '-').map(t => ({ texto: t, item: escolhas[t], fator: 1 }));
    Object.keys(auto).forEach(it => {
      const a = auto[it];
      if (!a.conhecido && a.texto && qtd[it] > 0 && !out.some(x => x.texto === a.texto)) out.push({ texto: a.texto, item: it, fator: a.fator });
    });
    return out;
  }
  function erro(m) { $('rErro').textContent = m; $('rErro').hidden = !m; if (m) $('rErro').scrollIntoView({ block: 'center' }); }
  $('rEnviar').onclick = async () => {
    const forn = tipo === GABRIEL ? 'Gabriel' : tipo === IRINEU ? fornIrineu() : $('rForn').value;
    const itens = Object.keys(qtd).filter(k => qtd[k] > 0).map(k => ({ item: k, qtd: qtd[k] }));
    if (!tipo) return erro('Escolha: Lançar nota, Gabriel ou Irineu.');
    if (tipo === 'Com nota' && !arquivos.length) return erro('Falta a foto da nota.');
    if (!forn) return erro('Escolha o fornecedor.');
    if (tipo === GABRIEL && !itens.length) return erro('Coloque quantos sacos chegaram de cada item.');
    if (tipo === IRINEU && !itens.length) return erro('Coloque quanto chegou de ovos ou de laranja.');
    if (tipo === 'Sem nota' && !itens.length) return erro('Sem nota: coloque quanto chegou de cada item.');
    if (tipo === 'Sem nota' && !$('rMotivo').value.trim()) return erro('Escreva por que está sem nota.');
    if (tipo === 'Com nota' && !$('rData').value) return erro('Coloque a data da nota.');
    if (tipo === 'Com nota' && $('rData').value > isoHoje()) return erro('A data da nota está no futuro. Confira.');
    if (tipo === 'Com nota' && editando.size) return erro('Toque em OK no item que está corrigindo.');
    if (tipo === 'Com nota' && relendo) return erro('Espere um pouco: estou lendo a nota de novo.');
    if (tipo === 'Com nota' && valorEditando && $('rValor').value) return erro('Toque em OK no total da nota.');
    erro('');
    const difere = faltaProduto() ? soma.falta : 0;
    if (difere && !await App.confirmar(textoSoma() + '\n\nO melhor é voltar e tirar outra foto.', '✓ Registrar assim mesmo', 'Voltar', '⚠ A soma não bate')) return;
    // A Gestão decide na hora (não faz sentido esperar por ela mesma). A equipe não responde nada.
    const espera = precisaConferir(); let decisao = '';
    if (App.ehGestao() && !direto(tipo)) {
      decisao = !espera || await App.confirmar(espera + '.\n\nEssa mercadoria deve somar no estoque agora? Se ela já estava na última contagem, escolha "Só guardar".', '✓ Somar no estoque', 'Só guardar') ? 'somar' : 'guardar';
    }
    const perguntou = App.ehGestao() && !direto(tipo) && !!espera; // já respondeu somar ou só guardar
    // Gabriel trouxe queijo ou presunto e nenhuma nota foi marcada: a nota do fornecedor já pode ter somado.
    const duvida = tipo === GABRIEL ? itens.map(i => i.item).filter(i => tritura().some(t => t.item === i && !t.sempre) && !((dados && dados.foramGabriel) || []).includes(i)) : [];
    if (duvida.length && App.ehGestao()) {
      decisao = await App.confirmar(duvida.map(App.nome).join(' e ') + ': nenhuma nota foi marcada como "Foi para o Gabriel triturar".\n\nSe a nota desse produto já somou no estoque, escolha "Só guardar", para não contar duas vezes.', '✓ Somar no estoque', 'Só guardar') ? 'somar' : 'guardar';
    }
    if (!perguntou && !(duvida.length && App.ehGestao())) {
      const l = itens.map(i => '• ' + (caixa(i.item) ? App.nome(i.item) : App.comDetalhe(i.item)) + ': ' + (caixa(i.item) ? fmtq(i.qtd / porCx(i.item)) + (i.qtd === porCx(i.item) ? ' caixa' : ' caixas') + ' (' + fmtq(i.qtd) + ' cartelas)' : String(i.qtd).replace('.', ',')) + (tipo === 'Com nota' && vaiGabriel(i.item) ? ' (foi para o Gabriel)' : '')).join('\n');
      if (!await App.confirmar('Tem certeza que quer registrar este recebimento?\n\n' + forn + (num($('rValor').value) ? ' – ' + reais(num($('rValor').value)) : '') + (l ? '\n' + l : ''), '✓ Registrar', 'Voltar')) return;
    }
    await Fila.adicionar('recebimento', {
      gabriel: tipo === 'Com nota' ? itens.map(i => i.item).filter(vaiGabriel) : [],
      decisao, difere, numero: tipo === 'Com nota' && leitura ? leitura.numero || '' : '',
      quem: App.usuario(), quando: new Date().toISOString(), tipo, forn, valor: num($('rValor').value) || '', itens, arquivos,
      dataNota: tipo === 'Com nota' ? $('rData').value : '', semNotaMotivo: tipo === 'Sem nota' ? $('rMotivo').value.trim() : '',
      cnpj: tipo === 'Com nota' && leitura ? leitura.cnpj || '' : '', vencimentos: tipo === 'Com nota' && leitura ? leitura.vencimentos || [] : [],
      aprender: tipo === 'Com nota' ? aprender() : []
    });
    App.toast((espera || duvida.length) && !decisao ? '✓ Enviado. A Gestão vai conferir antes de entrar no estoque.' : navigator.onLine ? '✓ Recebimento registrado.' : '✓ Guardado no celular. Vai sozinho quando voltar a internet.');
    limpar(); location.hash = '#inicio';
  };
  $('rLimpar').onclick = async () => { if (await App.confirmar('Tem certeza que quer apagar as fotos e tudo o que foi preenchido?')) { limpar(); window.scrollTo(0, 0); } };
  function limpar() {
    $('rData').value = dataAuto = ''; $('rMotivo').value = '';
    tipo = ''; arquivos = []; qtd = {}; gabSim = {}; leitura = null; paginas.clear(); manual = new Set(); auto = {}; escolhas = {}; naoRec = []; incluidos = new Set(); editando = new Set(); info(''); $('rValor').value = ''; valorAuto = ''; fornTrocar = false; valorEditando = false; soma = null; $('rForn').value = '';
    $('rTipo').querySelectorAll('.opcao').forEach(x => x.setAttribute('aria-pressed', 'false'));
    miniaturas(); formulario(); erro('');
  }

  // ---------- Já lançados (desfazer em caso de erro) ----------
  let verRec = false, excluindo = '';
  function recentes() {
    const eu = App.ehGestao(), lista = ((dados && dados.recentes) || []).filter(x => eu || x.dia === isoHoje()); // equipe: só os de hoje
    $('rRecentes').innerHTML = !lista.length ? '' : `<button type="button" class="btn-acao" id="rVerRec" aria-expanded="${verRec}">${verRec ? '▴ Esconder' : '▾ Já lançados: ver ou desfazer'} (${lista.length})</button>` +
      (!verRec ? '' : lista.map(x => `<div class="cartao" data-rec="${esc(x.id)}"><div class="cartao-topo"><b>${esc(x.forn || 'Sem fornecedor')}${x.valor ? ' – ' + reais(x.valor) : ''}</b><small>${dm(x.dia)} ${esc(x.hora)} • ${esc(x.quem)} • ${esc(x.tipo)}</small></div>
        ${x.espera ? '<p class="nota forte">⏳ Esperando a Gestão conferir</p>' : ''}<ul class="ent-itens">${x.itens.map(i => `<li>${esc(App.nome(i.item))} <small>${esc(App.detalhe(i.item))}</small>: <b>${String(i.qtd).replace('.', ',')}</b></li>`).join('')}</ul>
        ${excluindo === x.id ? `<label for="rExMotivo">Por que vai desfazer?</label><textarea id="rExMotivo" class="campo" rows="2" placeholder="Ex.: nota lançada errada"></textarea>
          <div class="dois"><button type="button" class="btn-acao" data-ex="nao">Voltar</button><button type="button" class="btn-acao forte" data-ex="sim">↩ Desfazer</button></div>`
        : '<button type="button" class="btn-acao" data-ex="abrir">↩ Desfazer</button>'}</div>`).join(''));
  }
  $('rRecentes').addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.id === 'rVerRec') { verRec = !verRec; excluindo = ''; return recentes(); }
    const id = b.closest('[data-rec]').dataset.rec, x = dados.recentes.find(z => z.id === id);
    if (b.dataset.ex === 'abrir') { excluindo = id; recentes(); $('rExMotivo').focus(); return; }
    if (b.dataset.ex === 'nao') { excluindo = ''; return recentes(); }
    const motivo = $('rExMotivo').value.trim();
    if (!motivo) return App.toast('⚠ Escreva por que vai desfazer.');
    if (!await App.confirmar('Tem certeza que quer desfazer o recebimento de ' + (x.forn || 'sem fornecedor') + '? O que entrou no estoque sai, e o pedido volta a esperar a entrega.' +
      (x.conta ? '\n\n⚠ O vencimento dessa nota já está em Contas a pagar e NÃO é apagado: tire lá se precisar.' : ''), '↩ Desfazer')) return;
    await Fila.adicionar('recebimentoExcluir', { rec: id, motivo, quem: App.usuario() });
    dados.recentes = dados.recentes.filter(z => z.id !== id); localStorage.setItem('recebimento', JSON.stringify(dados)); excluindo = '';
    recentes(); App.toast(navigator.onLine ? '✓ Recebimento desfeito.' : '✓ Guardado. Desfaz quando voltar a internet.');
  });

  async function abrir() {
    dados = JSON.parse(localStorage.getItem('recebimento') || 'null');
    mostrar(); // com o que já está no celular, sem esperar a planilha
    if (!navigator.onLine || !CONFIG.APPS_SCRIPT_URL) return;
    try {
      const j = await App.ler('recebimento'), novo = JSON.stringify(j);
      if (!j.ok || novo === localStorage.getItem('recebimento') || await Fila.pendente(['recebimentoExcluir'])) return;
      // Está digitando: troca a lista só quando sair do campo, para não fechar o teclado.
      const campo = document.activeElement, digita = campo && $('tela-recebimento').contains(campo) && /^(INPUT|SELECT|TEXTAREA)$/.test(campo.tagName);
      if (digita) await new Promise(ok => campo.addEventListener('blur', () => setTimeout(ok, 300), { once: true }));
      if (dados && await Fila.pendente(['recebimentoExcluir', 'recebimento'])) return; // lançou enquanto isso: essa lista já ficou velha
      dados = j; localStorage.setItem('recebimento', novo); mostrar();
    } catch (e) { /* fica o guardado */ }
  }
  function mostrar() {
    const atual = $('rForn').value;
    $('rForn').innerHTML = '<option value="">Escolha o fornecedor…</option>' +
      ((dados && dados.fornecedores) || []).map(f => `<option value="${esc(f.nome)}">${esc(f.curto)}</option>`).join('');
    $('rForn').value = atual; if (paginas.size) recalcular(); else formulario();
    if (!excluindo) recentes();
  }
  document.addEventListener('tela', e => { if (e.detail === 'recebimento') abrir(); });
  if (!$('tela-recebimento').hidden) abrir();
})();
