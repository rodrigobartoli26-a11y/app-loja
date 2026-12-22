// Tela Descarte (manual 6.5): item da lista → peso OU unidades (fração do pacote) → motivo → foto → Enviar. Grava quem fez.
(function () {
  const $ = id => document.getElementById(id);
  let motivo = '', fotoBase64 = '';

  $('dMotivos').innerHTML = CONFIG.MOTIVOS_DESCARTE
    .map(m => '<button type="button" class="opcao" aria-pressed="false">' + m + '</button>').join('');
  $('dMotivos').addEventListener('click', e => {
    const b = e.target.closest('.opcao'); if (!b) return;
    $('dMotivos').querySelectorAll('.opcao').forEach(x => x.setAttribute('aria-pressed', 'false'));
    b.setAttribute('aria-pressed', 'true'); motivo = b.textContent;
    $('dMotivoOutro').hidden = motivo !== 'Outro';
  });

  // ---------- Peso ou unidade (pelo item escolhido) ----------
  // Pacote com N unidades (nome "c/6" ou Cadastro "pacote 6un", "cartela 30"): conta em unidades → fração = qtd ÷ N.
  // Cadastro "kg" ou peso no nome/unidade: pesa em kg (fração = kg ÷ peso da embalagem, se houver).
  // Resto (garrafa, frasco, Un...): conta em unidades da própria embalagem.
  let modo = 'peso', info = { n: 1, kgEmb: 0, un: '', nomeUn: 'unidade', emb: 'pacote' };
  // Nome do que se conta, para ficar escrito ao lado do número ("1 bandeja", "3 latas").
  // Primeiro pelo nome do item (pacote com várias unidades e hortifruti); senão, a embalagem do Cadastro ("pote 200g" → pote).
  const NOMES = [[/^alface/i, 'pé'], [/^r[uú]cula/i, 'maço'], [/^banana.*penca/i, 'penca'], [/^morango.*bandeja/i, 'bandeja'], [/^tomate$/i, 'tomate'], [/^massa /i, 'disco'], [/^ovo/i, 'ovo']];
  const DENTRO = [[/coca|fanta|guaran/i, 'lata'], [/^[aá]gua (c\/|mineral)|h2o/i, 'garrafa'], [/^tampa/i, 'tampa'], [/^copo/i, 'copo'], [/^cone/i, 'cone'], [/^(delivery|emb)/i, 'embalagem'], [/^etiqueta/i, 'etiqueta'],
    [/^guardanapo/i, 'guardanapo'], [/^papel forro/i, 'folha'], [/^saco/i, 'saco'], [/^canudo/i, 'canudo'], [/^luva/i, 'luva'], [/^esponja/i, 'esponja']];
  function nomeUn(nome, un, n) {
    const x = NOMES.concat(n > 1 ? DENTRO : []).find(p => p[0].test(nome)); if (x) return x[1];
    const p = un.toLowerCase().split(/[\s\/]/)[0];
    return n > 1 || !p || p === 'un' ? 'unidade' : p === 'kg' ? 'pacote' : p; // vendido em kg, contado: pacote de 1 kg
  }
  const plural = p => /ão$/.test(p) ? p.slice(0, -2) + 'ões' : /m$/.test(p) ? p.slice(0, -1) + 'ns' : p + 's';
  const unDe = q => modo === 'peso' ? 'kg' : q > 0 && q < 2 ? info.nomeUn : plural(info.nomeUn);
  function infoItem(nome) {
    const det = JSON.parse(localStorage.getItem('itensDet') || '[]').find(x => x.n === nome);
    const un = det ? det.un : '';
    const m = nome.match(/c\/\s*(\d+)/i) || un.match(/(\d+)\s*un\b/i) || un.match(/(?:pacote|cartela|pct|caixa|cx)\D*?(\d+)(?![\d.,]|\s*(?:k?g|ml|l)\b)/i);
    const n = m ? Number(m[1]) : 1;
    const pk = (un + ' ' + nome).match(/(\d+(?:[.,]\d+)?)\s*(kg|g)\b/i);
    const kgEmb = pk ? Number(pk[1].replace(',', '.')) / (pk[2].toLowerCase() === 'g' ? 1000 : 1) : 0;
    const porPeso = n === 1 && (/^kg$/i.test(un.trim()) || kgEmb > 0);
    // Hortifruti contado em "Un" (alface, rúcula, morango, tomate, banana): descarta em pedaços (¼ ½ ¾ 1).
    const horti = det && /^un$/i.test(un.trim()) && ['Eco Frutas', 'Ricco', 'Irineu Citrus'].includes(det.f);
    const emb = un.toLowerCase().split(/[\s\/]/)[0];
    return { n, kgEmb, un: un || 'un', nomeUn: nomeUn(nome, un.trim(), n), emb: !emb || emb === 'un' ? 'pacote' : emb, padrao: horti ? 'pedaco' : porPeso ? 'peso' : 'unidade' };
  }
  const ler = () => Number(String($('dPeso').value).replace(',', '.'));
  const fmt = (n, d) => String(Math.round(n * 10 ** d) / 10 ** d).replace('.', ',');
  function fracao() {
    const q = ler(); if (!(q > 0)) return null;
    if (modo === 'unidade' || modo === 'pedaco') return q / info.n;
    return info.kgEmb > 0 ? q / info.kgEmb : null;
  }
  function mostrarFracao() {
    const f = fracao(), q = ler();
    let t = '';
    document.querySelectorAll('#dPedacos .opcao').forEach(b => b.setAttribute('aria-pressed', String(Number(b.dataset.v) === q)));
    $('dUn').textContent = unDe(q); $('dPeso').style.width = Math.max(1, ($('dPeso').value || $('dPeso').placeholder).length) + 0.6 + 'ch';
    const da = /a$/.test(info.emb) ? 'da ' : 'do ';
    if (modo === 'unidade' && info.n > 1) t = q > 0 ? `= ${fmt(f, 3)} ${da}${info.emb} de ${info.n}` : `Conte ${plural(info.nomeUn)}, não ${da === 'da ' ? 'a' : 'o'} ${info.emb} de ${info.n}.`;
    else if (modo === 'peso' && info.kgEmb > 0 && q > 0) t = `= ${fmt(f, 3)} ${info.un}`;
    $('dFracao').textContent = t; $('dFracao').hidden = !t;
  }
  function definirModo(m) {
    modo = m; $('dPeso').value = '';
    const temItem = !!$('dItem').dataset.escolhido;
    $('dQtdRot').textContent = modo === 'peso' ? '2. Peso' : modo === 'pedaco' ? '2. Quanto foi? (toque no pedaço)' : '2. Quantidade';
    $('dPeso').placeholder = modo === 'peso' ? '0,000' : '0';
    $('dPedacos').hidden = modo !== 'pedaco';
    const volta = info.padrao === 'pedaco' ? 'pedaco' : 'unidade';
    $('dTrocarModo').textContent = modo === 'peso' ? (volta === 'pedaco' ? '⇄ Trocar para pedaços' : '⇄ Trocar para ' + info.nomeUn) : '⇄ Trocar para peso (kg)';
    $('dTrocarModo').hidden = !temItem;
    mostrarFracao();
  }
  function escolherItem(nome) {
    $('dItem').value = achou.mostrado = App.nome(nome); achou.escolhido = nome;
    $('dDet').textContent = App.detalhe(nome); $('dDet').hidden = !$('dDet').textContent;
    info = infoItem(nome); definirModo(info.padrao); erro('');
  }
  $('dTrocarModo').onclick = () => definirModo(modo === 'peso' ? (info.padrao === 'pedaco' ? 'pedaco' : 'unidade') : 'peso');
  $('dPedacos').addEventListener('click', e => {
    const b = e.target.closest('.opcao'); if (!b) return;
    $('dPeso').value = fmt(Number(b.dataset.v), 2); mostrarFracao();
  });
  $('dPeso').addEventListener('input', mostrarFracao);
  document.querySelectorAll('#formDescarte .btn-passo').forEach(b => b.onclick = () => {
    const passo = (modo === 'peso' ? 0.1 : modo === 'pedaco' ? 0.25 : 1) * Number(b.dataset.sinal);
    const v = Math.max(0, Math.round(((ler() || 0) + passo) * 1000) / 1000);
    $('dPeso').value = modo === 'peso' ? v.toFixed(3).replace('.', ',') : fmt(v, 2);
    mostrarFracao();
  });

  // Foto reduzida (lado maior 1280 px, JPEG) para caber na fila do celular e enviar rápido.
  ['dFoto', 'dFotoGal'].forEach(id => $(id).addEventListener('change', e => {
    const f = e.target.files[0]; if (!f) return;
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, 1280 / Math.max(img.width, img.height));
      const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      fotoBase64 = c.toDataURL('image/jpeg', 0.72);
      $('dPrevia').src = fotoBase64; $('dPrevia').hidden = false;
      URL.revokeObjectURL(img.src);
    };
    img.src = URL.createObjectURL(f);
  }));

  function erro(msg) { $('dErro').textContent = msg; $('dErro').hidden = !msg; if (msg) $('dErro').scrollIntoView({ block: 'center' }); }

  $('formDescarte').addEventListener('submit', async e => {
    e.preventDefault();
    const escolheu = achou.escolhido && $('dItem').value === achou.mostrado, item = escolheu ? achou.escolhido : $('dItem').value.trim(), q = ler();
    const motivoFinal = motivo === 'Outro' ? 'Outro: ' + $('dMotivoOutro').value.trim() : motivo;
    if (!item) return erro('Falta o item.');
    if (itens.length && !escolheu) return erro('Escolha o item na lista: digite as primeiras letras e TOQUE no nome.');
    if (!(q > 0)) return erro(modo === 'peso' ? 'Falta o peso (em kg, ex.: 0,350).' : 'Falta a quantidade (ex.: 1).');
    if (!motivo || (motivo === 'Outro' && !$('dMotivoOutro').value.trim())) return erro('Falta o motivo.');
    if (!fotoBase64) return erro('Falta a foto.');
    erro('');
    const f = fracao(), quanto = fmt(q, modo === 'peso' ? 3 : 2) + ' ' + unDe(q);
    if (!await App.confirmar('Tem certeza que quer registrar este descarte?\n\n• ' + App.nome(item) + ': ' + quanto + '\n• ' + motivoFinal, '✓ Registrar', 'Voltar')) return;
    await Fila.adicionar('descarte', {
      quem: App.usuario(), item, motivo: motivoFinal, foto: fotoBase64, quando: new Date().toISOString(),
      pesoKg: modo === 'peso' ? q : '',
      unidade: quanto,
      fracao: f == null ? '' : Math.round(f * 1000) / 1000
    });
    App.toast(navigator.onLine ? '✓ Descarte registrado.' : '✓ Guardado no celular. Vai sozinho quando voltar a internet.');
    limpar(); location.hash = '#inicio';
  });

  $('dLimpar').onclick = async () => { if (await App.confirmar('Tem certeza que quer apagar tudo o que foi preenchido neste descarte?')) { limpar(); window.scrollTo(0, 0); } };
  function limpar() {
    $('formDescarte').reset(); motivo = ''; fotoBase64 = ''; delete achou.escolhido; $('dDet').hidden = true; definirModo('peso');
    $('dPrevia').hidden = true; $('dMotivoOutro').hidden = true; $('dSugestoes').hidden = true; erro('');
    $('dMotivos').querySelectorAll('.opcao').forEach(x => x.setAttribute('aria-pressed', 'false'));
  }

  document.addEventListener('tela', async ev => {
    if (ev.detail !== 'descarte') return;
    itens = JSON.parse(localStorage.getItem('itens') || '[]'); // já pode escolher enquanto atualiza
    itens = await App.carregarItens();
  });

  // Lista de itens na tela, logo abaixo do campo (a lista do teclado do Android era difícil de ver).
  let itens = [];
  const achou = $('dItem').dataset; // escolhido = nome do Cadastro (vai para a planilha); mostrado = nome que está no campo
  const semAcento = t => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  function sugerir() {
    const q = semAcento($('dItem').value.trim());
    if (!q) { $('dSugestoes').hidden = true; return; }
    const achados = itens.filter(i => semAcento(i + ' ' + App.nome(i)).includes(q)).slice(0, 8);
    $('dSugestoes').innerHTML = achados.length
      ? achados.map(i => '<button type="button" class="sugestao" data-item="' + esc(i) + '">' + esc(App.nome(i)) + '<small>' + esc(App.detalhe(i)) + '</small></button>').join('')
      : '<p class="sem-sugestao">Nenhum item com esse nome. Confira ou escreva o nome completo.</p>';
    $('dSugestoes').hidden = false;
  }
  App.carregarItens().then(l => { if (!itens.length) itens = l; }); // abriu direto nesta tela
  $('dItem').addEventListener('input', () => {
    if (achou.escolhido && $('dItem').value !== achou.mostrado) { delete achou.escolhido; $('dDet').hidden = true; $('dTrocarModo').hidden = true; }
    sugerir();
  });
  $('dSugestoes').addEventListener('click', e => {
    const b = e.target.closest('.sugestao'); if (!b) return;
    escolherItem(b.dataset.item); $('dSugestoes').hidden = true; $('dItem').blur();
  });
})();
