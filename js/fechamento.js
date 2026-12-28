// Tela Fechamento de caixa (fim do dia).
// Fotos: Degust = SISTEMA; Getnet (crédito/débito) + C6 (pix) = REAL; iFood = delivery. O Google lê e pré-preenche.
// Só o dinheiro é contado à mão (cédulas); na foto do envelope o app confere o lacre e as notas. Gera a imagem no layout do CAIXA DIÁRIO para o grupo Financeiro.
(function () {
  const $ = id => document.getElementById(id);
  const esc = t => String(t == null ? '' : t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const num = v => { const s = String(v == null ? '' : v).trim(); if (!s) return 0; const n = Number(s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s); return isNaN(n) ? 0 : n; };
  const vazio = v => String(v == null ? '' : v).trim() === '';
  const reais = v => (v < -0.004 ? '−' : '') + 'R$ ' + Math.abs(v).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+,)/g, '.');
  const virgula = v => v === null || v === undefined || v === '' ? '' : Number(v).toFixed(2).replace('.', ',');
  const hojeISO = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
  const NOTAS = [200, 100, 50, 20, 10, 5, 2];
  const FOTOS = [
    { k: 'degust', t: 'Degust – Fechamento de caixa', s: 'valores do SISTEMA' },
    { k: 'getnet', t: 'Getnet – Fechamento final', s: 'crédito e débito' },
    { k: 'c6', t: 'C6 Pay – Relatório totais', s: 'Pix' },
    { k: 'ifood', t: 'iFood – Total faturado', s: 'delivery' }
  ];
  const DIN = { k: 'dinheiro', t: 'Foto do envelope', s: 'dinheiro do dia' }; // pedida depois da contagem, só quando vai dinheiro no envelope
  const FORMAS = [['credito', 'Cartão de crédito'], ['debito', 'Cartão de débito'], ['dinheiro', 'Dinheiro'], ['pix', 'Pix'], ['vale', 'Vale refeição/alimentação']];
  const RASCUNHO = 'fechamentoRascunho';
  // Dias com caixa fechado e dias em que a loja não abriu, como estão na planilha (cópia no celular para abrir sem internet).
  const lista = k => { try { return JSON.parse(localStorage.getItem(k) || '[]'); } catch (e) { return []; } };
  let fechados = lista('fechDias'), semCaixa = lista('fechSemCaixa'), lacres = lista('fechLacres'); // lacres: [{ d, n }], os já usados
  // Dias anteriores a hoje que ficaram sem fechar, do mais antigo para o mais novo. Conta a partir do primeiro caixa fechado no app.
  const NAO_ABRE = ['12-25', '01-01']; // a loja nunca abre: não pede caixa. Igual a LOJA_FECHA em Rotinas.gs
  function abertos() {
    const h = hojeISO(), dias = fechados.map(x => x.d).sort(), r = []; if (!dias.length) return r;
    for (const d = new Date(dias[0] + 'T12:00:00Z'); d.toISOString().slice(0, 10) < h; d.setUTCDate(d.getUTCDate() + 1)) {
      const i = d.toISOString().slice(0, 10); if (!dias.includes(i) && !semCaixa.includes(i) && !NAO_ABRE.includes(i.slice(5))) r.push(i);
    }
    return r;
  }
  const alvo = () => abertos()[0] || hojeISO(); // o caixa que tem que ser fechado agora
  const novo = () => ({ data: alvo(), dia: hojeISO(), veio: '', fotos: {}, semIfood: false, hoje: {}, amanha: {}, mov: '', saidas: '', acrescimos: '', just: '',
    sis: {}, real: {}, abertura: '', abDegust: '', abJust: '', trocas: {}, delivery: '', ver: false, obs: '', separei: false, manual: {}, recusa: {}, recusas: {}, lacre: '', tickets: '', envAntes: 0, envTent: 0, pedeOk: false });
  let st = novo(), ultimo = null, enviado = null, fotosEnviadas = null; // { id, fotos } do último fechamento, para o pacote da correção
  try { const r = JSON.parse(localStorage.getItem(RASCUNHO) || 'null'); if (r && r.fotos) { st = Object.assign(novo(), r); if (!r.dia) st.dia = st.data; if (!r.manual) st.separei = false; if (r.abDegust === undefined) st.abDegust = r.abertura || ''; } } catch (e) {}
  function guardar() {
    const leve = Object.assign({}, st, { fotos: {} });
    Object.keys(st.fotos).forEach(k => leve.fotos[k] = { dataUrl: st.fotos[k].dataUrl, estado: st.fotos[k].estado === 'lendo' ? 'erro' : st.fotos[k].estado, res: st.fotos[k].res });
    try { localStorage.setItem(RASCUNHO, JSON.stringify(leve)); } catch (e) { leve.fotos = {}; try { localStorage.setItem(RASCUNHO, JSON.stringify(leve)); } catch (e2) {} }
  }

  // ---------- Troco do dia seguinte ----------
  // Regra do Rodrigo (22/12): ficam todas as notas de 20, 10, 5 e 2 e as moedas; saem para o envelope só as de 200, 100 e 50.
  // Se com isso ficar menos que CONFIG.TROCO_MINIMO (meta), completa com notas de 50. Sem notas de 50, usa 100 e 200 só até CONFIG.TROCO_PISO.
  // st.manual: o que a pessoa mudou à mão em "Separei diferente". O resto o app recalcula sempre que a contagem muda.
  const META = () => CONFIG.TROCO_MINIMO || 350, PISO = () => CONFIG.TROCO_PISO || 250;
  function separar() {
    const h = st.hoje, tem = n => Number(h[n]) || 0, mao = n => st.manual[n] !== undefined, a = {};
    NOTAS.forEach(n => { a[n] = mao(n) ? Math.min(st.manual[n], tem(n)) : n <= 20 ? tem(n) : 0; });
    a.moedas = mao('moedas') && num(st.manual.moedas) < num(h.moedas) ? st.manual.moedas : h.moedas || '';
    const total = () => NOTAS.reduce((s, n) => s + n * a[n], 0) + num(a.moedas);
    const completar = (n, ate) => { while (!mao(n) && total() < ate && a[n] < tem(n)) a[n]++; };
    completar(50, META()); completar(100, PISO()); completar(200, PISO());
    st.amanha = a;
  }

  // ---------- Contas ----------
  function contas() {
    const soma = c => NOTAS.reduce((s, n) => s + n * (Number(c[n]) || 0), 0) + num(c.moedas);
    const c = { contado: soma(st.hoje), seguinte: soma(st.amanha), abertura: num(st.abertura), saidas: st.mov === 'Sim' ? num(st.saidas) : 0, acrescimos: st.mov === 'Sim' ? num(st.acrescimos) : 0 };
    c.refVendas = c.contado - c.abertura - c.acrescimos + c.saidas;
    c.sis = {}; c.real = {}; c.dif = {};
    FORMAS.forEach(([k]) => { c.sis[k] = num(st.sis[k]); c.real[k] = k === 'dinheiro' ? c.refVendas : num(st.real[k]); c.dif[k] = c.real[k] - c.sis[k]; });
    c.totalSistema = FORMAS.reduce((s, [k]) => s + c.sis[k], 0);
    c.totalReal = FORMAS.reduce((s, [k]) => s + c.real[k], 0);
    c.diferenca = c.totalReal - c.totalSistema;
    c.delivery = st.semIfood ? 0 : num(st.delivery);
    c.totalDia = c.totalReal + c.delivery;
    c.envelope = c.contado - c.seguinte;
    c.envNotas = c.envelope - num(st.hoje.moedas) + num(st.amanha.moedas); // a foto só mostra as notas
    return c;
  }
  // Quanto ficou no caixa no fechamento anterior (corrigindo o último, compara com o de antes dele).
  // Só vale um fechamento de dia anterior ao deste caixa.
  const ficou = () => st.corrige ? st.antes || 0 : (ultimo && String(ultimo.data) < st.data && ultimo.seguinte) || 0;
  // A abertura vem sozinha do que ficou no caixa. A do Degust serve para comparar; só vale como abertura se não houver fechamento anterior.
  const puxarAbertura = () => { if (!st.corrige) st.abertura = ficou() ? virgula(ficou()) : st.abDegust; };
  const abErrada = () => !!(ficou() && !vazio(st.abDegust) && Math.abs(ficou() - num(st.abDegust)) > 0.005);
  // ---------- Data das fotos ----------
  const NOMES = { degust: 'Degust', getnet: 'Getnet', c6: 'C6', ifood: 'iFood', dinheiro: 'Envelope' };
  function dataFoto(k) {
    const d = st.fotos[k] && st.fotos[k].res && st.fotos[k].res.data;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d || '')) return '';
    const x = new Date(d + 'T12:00:00Z'); return !isNaN(x) && x.toISOString().slice(0, 10) === d ? d : '';
  }
  const DE = { degust: 'do Degust', getnet: 'da Getnet', c6: 'do C6', ifood: 'do iFood' };
  const outraData = () => Object.keys(st.fotos).filter(k => dataFoto(k) && dataFoto(k) !== st.data);
  // Todas as fotos de outra data mostram o mesmo dia: dá para oferecer a troca da data do caixa.
  const diaFotos = () => { const d = [...new Set(Object.keys(st.fotos).map(dataFoto).filter(Boolean))]; return d.length === 1 && d[0] !== st.data && d[0] <= hojeISO() ? d[0] : ''; };
  // Foto de outra data bloqueia. Só passa (com aviso grande) uma única foto que já foi tirada de novo, com outra foto confirmando a data:
  // aí o provável é a leitura ter errado, e a loja não pode ficar sem fechar.
  const dataTravada = () => { const o = outraData(); return !!o.length && !(o.length === 1 && (st.trocas[o[0]] || 0) >= 1 && Object.keys(st.fotos).some(k => dataFoto(k) === st.data)); };
  const poucoTroco = c => c.contado > 0 && c.seguinte < Math.min(PISO(), c.contado) - 0.004;
  const grande = c => Math.abs(c.diferenca) >= (CONFIG.FECH_TOLERANCIA || 20);          // pede confirmação com aviso grande
  const precisaExplicar = c => Math.abs(c.diferenca) >= (CONFIG.FECH_JUSTIFICA || 50);  // explicação obrigatória
  const retro = () => !st.corrige && st.data < hojeISO();
  const doAberto = () => !st.corrige && st.data === abertos()[0]; // fechando o caixa que ficou aberto: a data antiga é a certa
  const difTxt = v => Math.abs(v) < 0.005 ? '✓ igual' : (v > 0 ? '▲ sobrou ' : '▼ faltou ') + reais(Math.abs(v));

  // ---------- Fotos ----------
  function lerArquivo(f, max) {
    return new Promise((ok, erro) => {
      const img = new Image();
      img.onload = () => {
        const k = Math.min(1, (max || 2000) / Math.max(img.width, img.height)); // cupom comprido: precisa ficar legível
        const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(img.src);
        ok(c.toDataURL('image/jpeg', 0.8));
      };
      img.onerror = () => erro(new Error('Não consegui abrir essa foto.'));
      img.src = URL.createObjectURL(f);
    });
  }
  async function foto(k, f) {
    if (!f) return;
    if (k === 'dinheiro') return fotoEnvelope(f);
    const antes = st.fotos[k];
    try { st.fotos[k] = { dataUrl: await lerArquivo(f), estado: 'lendo' }; } catch (e) { return App.toast('⚠ ' + e.message); }
    // Trocou a foto: o que veio da foto antiga sai, para não ficar valor velho se a nova não for lida.
    if (antes && antes.res && antes.res.lido) limparLidos(k, antes.res.valores || {});
    delete st.recusa[k];
    if (antes) st.trocas[k] = (st.trocas[k] || 0) + 1;
    if (k === 'ifood') st.semIfood = false;
    tela(); ler(k);
  }
  // ---------- Envelope ----------
  // Só pede quando vai dinheiro nele. A pessoa não digita nada: o app lê o lacre e soma as notas. O que ele não conferir não trava o caixa: vira aviso e e-mail para a Gestão.
  // O botão para enviar assim só aparece na segunda foto (ou sem internet). Foto de relatório é recusada sempre.
  // res: { envelope: valor na hora da foto, lido, reconhecida, lacre, soma (null = não sabe contar), notas }
  const semZero = t => String(t || '').replace(/^0+/, ''), somaTxt = r => reais(r.soma) + (r.notas ? ' (' + r.notas + ')' : '');
  const temEnvelope = c => c.envelope > 0.004;
  // Modo teste (Ajustes): fecha sem a foto do envelope ou com ela errada. O envelope fica esperando a conferência, então não entra na lista de depósito.
  const teste = () => !!(CONFIG.AJUSTES || {}).modoTeste;
  async function fotoEnvelope(f) {
    let fo; try { fo = { dataUrl: await lerArquivo(f), estado: 'lendo', res: { envelope: contas().envelope } }; } catch (e) { return App.toast('⚠ ' + e.message); }
    st.fotos.dinheiro = fo; st.pedeOk = false; delete st.recusa.dinheiro; tela();
    lerEnvelope(fo);
  }
  async function lerEnvelope(fo) {
    if (!navigator.onLine || !CONFIG.APPS_SCRIPT_URL) { fo.estado = 'offline'; return tela(); }
    let j = null;
    try {
      const r = await fetch(CONFIG.APPS_SCRIPT_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ acao: 'lerFechamento', token: App.token(), dados: { tipo: 'envelope', dataUrl: fo.dataUrl, valor: fo.res.envelope } }) });
      j = await r.json(); if (!j.ok) j = null;
    } catch (e) { /* fica como não lida */ }
    if (st.fotos.dinheiro !== fo) return; // trocou a foto enquanto lia
    if (j && j.trocada) { delete st.fotos.dinheiro; st.recusa.dinheiro = 'Essa foto é ' + DE[j.trocada] + '. Aqui vai a foto do envelope.'; App.toast('⛔ ' + st.recusa.dinheiro); return tela(); }
    fo.estado = j ? 'ok' : 'erro';
    if (j) Object.assign(fo.res, { lido: true, reconhecida: !!j.reconhecida, fechado: j.fechado !== false, lacre: String(j.lacre || ''), soma: typeof j.soma === 'number' ? j.soma : null, notas: String(j.notas || '') });
    if (envProblemas(contas()).length) st.envTent = (st.envTent || 0) + 1;
    tela();
  }
  // O que está errado na foto do envelope, para a pessoa resolver. [] = pode seguir.
  function envProblemas(c) {
    const fo = st.fotos.dinheiro, r = (fo || {}).res || {}, p = []; if (!fo || fo.estado === 'lendo') return p;
    if (!r.lido) return [fo.estado === 'offline' ? 'foto não lida por falta de internet' : 'não foi possível ler a foto'];
    if (!r.reconhecida) p.push('envelope com as notas à vista não reconhecido na foto');
    else if (!r.fechado) p.push('o envelope não parece fechado');
    const u = r.lacre && lacres.find(x => x.d !== st.data && semZero(x.n) === semZero(r.lacre));
    if (!r.lacre) p.push('número do lacre não identificado na foto'); else if (u) p.push('lacre ' + r.lacre + ' já registrado no caixa de ' + dm(u.d));
    if (r.reconhecida && r.soma !== null && Math.abs(r.soma - c.envNotas) > 0.004) p.push('as notas identificadas na foto somam ' + somaTxt(r) + ' e o valor esperado é ' + reais(c.envNotas));
    return p;
  }
  // O que vai para a planilha esperar a conferência. undefined = correção que não mexeu no envelope.
  function envFalta(c) {
    if (!temEnvelope(c)) return [];
    const r = (st.fotos.dinheiro || {}).res;
    if (!r && teste() && !st.corrige) return ['teste, sem foto do envelope'];
    if (!r) return Math.abs(c.envelope - st.envAntes) > 0.004 ? ['o valor mudou na correção e não teve foto nova'] : undefined;
    const p = envProblemas(c); if (teste()) p.unshift('teste'); return r.lido && r.soma === null ? p.concat('valor das notas não identificado na foto; o esperado é ' + reais(c.envNotas)) : p;
  }
  const lacreVai = c => !temEnvelope(c) ? '' : st.fotos.dinheiro ? st.fotos.dinheiro.res.lacre || '' : st.lacre;
  function limparLidos(k, v) {
    if (k === 'degust') { FORMAS.forEach(([f]) => { if (typeof v[f] === 'number') st.sis[f] = ''; }); if (typeof v.abertura === 'number') st.abDegust = ''; if (v.tickets) st.tickets = ''; }
    if (k === 'getnet') { ['credito', 'debito', 'vale'].forEach(f => { st.real[f] = ''; }); st.real.pixGetnet = ''; }
    if (k === 'c6') st.real.pixC6 = '';
    if (k === 'getnet' || k === 'c6') st.real.pix = vazio(st.real.pixC6) && vazio(st.real.pixGetnet) ? '' : virgula(num(st.real.pixC6) + num(st.real.pixGetnet));
    if (k === 'ifood') st.delivery = '';
  }
  async function ler(k) {
    const fo = st.fotos[k];
    if (!navigator.onLine || !CONFIG.APPS_SCRIPT_URL) { fo.estado = 'offline'; tela(); return; }
    fo.estado = 'lendo';
    try {
      const r = await fetch(CONFIG.APPS_SCRIPT_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ acao: 'lerFechamento', token: App.token(), dados: { tipo: k, dataUrl: fo.dataUrl } }) });
      const j = await r.json();
      if (st.fotos[k] !== fo) return; // trocou a foto enquanto lia
      if (!j.ok) throw new Error(j.erro || 'erro');
      // Relatório de outro lugar não entra. Não reconheceu: pede outra foto uma vez; na segunda aceita sem ler (digita à mão e o Rodrigo é avisado).
      if (j.trocada || (j.naoReconhecida && !st.recusas[k])) {
        if (!j.trocada) st.recusas[k] = 1;
        delete st.fotos[k];
        st.recusa[k] = j.trocada ? 'Essa foto é ' + DE[j.trocada] + '. Aqui vai a foto ' + DE[k] + '.' : 'Não achei nessa foto o que confirma que ela é ' + DE[k] + '. Tire outra, de perto e com o nome aparecendo.';
        App.toast('⛔ ' + st.recusa[k]); tela(); return;
      }
      fo.res = j; fo.estado = j.lido ? 'ok' : 'nada';
      const v = j.valores || {};
      if (k === 'degust') {
        FORMAS.forEach(([f]) => { if (typeof v[f] === 'number') st.sis[f] = virgula(v[f]); else if (j.lido && f === 'vale') st.sis[f] = ''; });
        if (typeof v.abertura === 'number') st.abDegust = virgula(v.abertura);
        if (v.tickets) st.tickets = String(v.tickets);
      }
      if (k === 'getnet') ['credito', 'debito', 'vale'].forEach(f => { if (typeof v[f] === 'number' && (v[f] || f !== 'vale')) st.real[f] = virgula(v[f]); });
      if (k === 'getnet' && v.pix) st.real.pixGetnet = virgula(v.pix);
      if (k === 'c6' && typeof v.pix === 'number') st.real.pixC6 = virgula(v.pix);
      if (k === 'getnet' || k === 'c6') { const p = num(st.real.pixC6) + num(st.real.pixGetnet); if (!vazio(st.real.pixC6) || !vazio(st.real.pixGetnet)) st.real.pix = virgula(p); }
      if (k === 'ifood' && typeof v.delivery === 'number') st.delivery = virgula(v.delivery);
    } catch (e) { if (st.fotos[k] === fo) fo.estado = 'erro'; }
    tela();
  }
  function lido(k) {
    const fo = st.fotos[k];
    if (!fo) return k === 'ifood' && st.semIfood ? '✓ Sem iFood hoje' : st.corrige ? '✓ Foto já enviada' : '';
    const v = (fo.res && fo.res.valores) || {};
    if (fo.estado === 'lendo') return '⏳ Lendo a foto…';
    if (fo.estado === 'offline') return '⚠ Sem internet: digite no Resultado, em ✏ Corrigir números.';
    if (fo.estado === 'erro' || fo.estado === 'nada') return '⚠ Não consegui ler. Tire outra foto mais de perto ou digite no Resultado, em ✏ Corrigir números.';
    const df = dataFoto(k), d = df && df !== st.data ? ' · ⛔ FOTO DO DIA ' + dm(df) : '';
    const errado = fo.res.confere === false, ok = errado ? '⚠ A SOMA NÃO BATEU. Tire outra foto ou confira no papel. Li: ' : '✓ Lido: ';
    if (k === 'degust') return ok + 'crédito ' + reais(num(st.sis.credito)) + ', débito ' + reais(num(st.sis.debito)) + ', dinheiro ' + reais(num(st.sis.dinheiro)) + ', pix ' + reais(num(st.sis.pix)) + (vazio(st.abDegust) ? ' · ⚠ não li a ABERTURA do caixa: toque em ✏ Corrigir números e digite' : ', ABERTURA do caixa ' + reais(num(st.abDegust))) + (nTickets() ? ', ' + nTickets() + ' tickets' : ' · ⚠ não li os TICKETS (TC-Total Cupom)') + d;
    if (k === 'getnet') return ok + 'crédito ' + reais(v.credito || 0) + ', débito ' + reais(v.debito || 0) + (v.vale ? ', vale refeição/alimentação ' + reais(v.vale) : ' · não teve vale refeição/alimentação') + d;
    if (k === 'c6') return ok + 'Pix ' + reais(v.pix || 0) + (fo.res.cartao ? ' · ⚠ tem cartão no C6, confira' : '') + d;
    return ok + 'delivery ' + reais(v.delivery || 0) + d;
  }

  // ---------- Tela ----------
  const nTickets = () => parseInt(st.tickets, 10) || 0;
  const campo = (id, val) => '<input class="campo num fc-num" inputmode="decimal" placeholder="0,00" data-c="' + id + '" value="' + esc(val) + '">';
  // A pessoa conta só a gaveta. O app separa o que fica e o que vai no envelope; "Separei diferente" abre a coluna para digitar.
  const cedCampo = (qual, n) => '<input class="campo num" inputmode="numeric" data-cedq="' + qual + '" data-n="' + n + '" value="' + (st[qual][n] || '') + '" placeholder="0" aria-label="Notas de ' + n + (qual === 'hoje' ? ', tem na gaveta' : ', fica no caixa') + '">';
  const moeCampo = qual => '<input class="campo num" inputmode="decimal" data-moedas="' + qual + '" value="' + esc(st[qual].moedas || '') + '" placeholder="0,00" aria-label="Moedas em reais' + (qual === 'hoje' ? ', tem na gaveta' : ', fica no caixa') + '">';
  const dinheiro = () => '<div class="cartao fc-din"><div class="fc-l4 fc-cab"><span>Nota</span><span>Tem na gaveta</span><span>Fica no caixa</span><span>Envelope</span></div>' +
    NOTAS.map(n => '<div class="fc-l4"><b>R$ ' + n + '</b>' + cedCampo('hoje', n) + (st.separei ? cedCampo('amanha', n) : '<b id="fcFica' + n + '"></b>') + '<b id="fcEnv' + n + '"></b></div>').join('') +
    '<div class="fc-l4"><b>Moedas</b>' + moeCampo('hoje') + (st.separei ? moeCampo('amanha') : '<b id="fcFicamoedas"></b>') + '<b id="fcEnvmoedas"></b></div>' +
    '<div class="fc-sr fc-sep"><span>Total na gaveta <b id="fcTothoje"></b></span><span>Fica no caixa <b id="fcTotamanha"></b></span></div>' +
    '<p class="fc-grande fc-env">Envelope: <b id="fcEnv"></b></p><small class="nota">Escreva no envelope: valor, data e seu nome.</small><p class="aviso" id="fcPiso" hidden></p>' +
    (st.separei ? '<small class="nota">Mude só o que separou diferente. O app acerta o resto e o envelope.</small>' : '') +
    '<button type="button" class="btn-acao" id="fcSepara">' + (st.separei ? '↩ Usar a separação do app' : '✏ Separei diferente') + '</button></div>';
  // Cada forma: nome e diferença em cima; embaixo, sistema e real para conferir.
  const bloco = (k, n, sis, real, cls) => '<div class="fc-f' + (cls || '') + '" id="fcRl' + k + '"><div class="fc-r"><span>' + n + '</span><b class="fc-dif" id="fcR' + k + '"></b></div>' +
    '<div class="fc-sr"><span>Sistema ' + sis + '</span><span>Real ' + real + '</span></div></div>';
  // Aviso no alto: corrigindo um fechamento já enviado, ou botão para corrigir o último (só com a tela em branco).
  const dm = iso => String(iso).slice(8, 10) + '/' + String(iso).slice(5, 7);
  const emBranco = () => !st.corrige && !Object.keys(st.fotos).length && st.mov !== 'Sim' && !contas().contado;
  function topo() {
    if (st.corrige) return '<div class="cartao destaque fc-ult"><b>✏ Corrigindo o fechamento de ' + dm(st.data) + '</b><p class="nota">Mude só o que estava errado. As fotos já foram enviadas; tire outra só se precisar trocar.</p>' +
      '<button type="button" class="btn-acao" id="fcCancelar">Cancelar correção</button></div>';
    if (!ultimo || !ultimo.id || !ultimo.dados) return '';
    return '<div class="cartao fc-ult"><b>Último enviado: ' + dm(ultimo.data) + '</b><p class="nota">Total ' + reais(ultimo.dados.totalDia || 0) + (ultimo.quem ? ' · ' + esc(ultimo.quem) : '') + '</p><button type="button" class="btn-acao" id="fcCorrigir">✏ Errou? Corrigir este fechamento</button></div>';
  }
  // ---------- Um caixa por dia ----------
  let mandado = null; // o último enviado por este celular
  const jaFechado = () => st.corrige ? null : fechados.find(x => x.d === st.data) || (ultimo && ultimo.data === st.data ? { d: ultimo.data, q: ultimo.quem } : null);
  // Tem caixa mais antigo aberto: fecha ele antes. Só trava com a lista conferida na planilha hoje: sem internet, outro celular pode já ter fechado.
  const antesDeste = () => { const a = abertos()[0]; return !st.corrige && a && a < st.data && st.data <= hojeISO() && localStorage.getItem('fechVisto') === hojeISO() ? a : ''; };
  function travaDia() {
    const ab = enviado || jaFechado() ? '' : antesDeste();
    if (ab) {
      $('fcCorpo').classList.add('so-data'); $('fcJa').hidden = false;
      $('fcJa').innerHTML = '<b>O caixa de ' + dm(ab) + ' está aberto.</b><p>Feche primeiro o de ' + dm(ab) + '. Depois feche o de ' + dm(st.data) + '.</p><button type="button" class="btn-acao forte" id="fcAberto" data-dia="' + ab + '">▶ Fechar o caixa de ' + dm(ab) + '</button>';
      return;
    }
    const ja = enviado ? null : jaFechado(), pode = ja && (App.ehGestao() || (ultimo && ultimo.data === ja.d));
    $('fcCorpo').classList.toggle('so-data', !!ja); const e = $('fcJa'); if (!e) return; e.hidden = !ja;
    e.innerHTML = !ja ? '' : '<b>O caixa de ' + dm(ja.d) + ' já foi fechado' + (ja.q ? ' por ' + esc(ja.q) : '') + '.</b><p>Só pode um fechamento por dia. ' +
      (pode ? 'Se algo estava errado, corrija o que já foi enviado.' : 'Se algo estava errado, fale com a Gestão.') + ' Se o caixa é de outro dia, mude a data em cima.</p>' +
      (pode ? '<button type="button" class="btn-acao forte" id="fcCorrigirDia">✏ Corrigir o caixa de ' + dm(ja.d) + '</button>' : '');
  }
  async function corrigirDia() {
    if (ultimo && ultimo.data === st.data && ultimo.dados) return corrigir(ultimo);
    if (!navigator.onLine) return App.toast('⚠ Precisa de internet para corrigir esse dia.');
    let j; try { j = await App.ler('fechamento', { data: st.data }); } catch (e) { return App.toast('⚠ ' + App.motivo(e) + '. Tente de novo.'); }
    if (j.ok && j.ultimo && j.ultimo.data === st.data) corrigir(j.ultimo); else if (!j.sessao) App.toast('⚠ Não achei esse fechamento na planilha.');
  }
  function corrigir(u) {
    const d = u.dados, v = x => virgula(Number(x) || 0);
    st = novo(); enviado = null;
    Object.assign(st, { corrige: u.id, fechouQuem: u.quem || '', antes: u.antes || 0, data: u.data, hoje: Object.assign({}, d.cedulasHoje),
      mov: d.saidas || d.acrescimos ? 'Sim' : '', saidas: d.saidas ? v(d.saidas) : '', acrescimos: d.acrescimos ? v(d.acrescimos) : '', just: d.justificativa || '',
      abertura: v(d.abertura), abDegust: d.abDegust ? v(d.abDegust) : '', abJust: d.abJust || '', delivery: d.delivery ? v(d.delivery) : '', semIfood: !d.delivery, obs: d.obs || '', lacre: d.lacre || '', tickets: d.tickets ? String(d.tickets) : '', envAntes: Number(d.envelope) || 0 });
    FORMAS.forEach(([k]) => { const zero = k === 'vale' && !d.sistema.vale && !d.real.vale; st.sis[k] = zero ? '' : v(d.sistema[k]); if (k !== 'dinheiro') st.real[k] = zero ? '' : v(d.real[k]); });
    st.real.pixC6 = st.real.pix;
    // O que foi separado diferente da regra continua como estava; o resto o app recalcula se a contagem mudar.
    separar();
    const foi = d.cedulasAmanha || {}, auto = st.amanha;
    NOTAS.forEach(n => { if ((Number(foi[n]) || 0) !== auto[n]) st.manual[n] = Number(foi[n]) || 0; });
    if (Math.abs(num(foi.moedas) - num(auto.moedas)) > 0.004) st.manual.moedas = foi.moedas || '0';
    st.separei = !!Object.keys(st.manual).length;
    tela(); window.scrollTo(0, 0);
  }
  const cartao = f => '<div' + (f.k === 'dinheiro' ? ' id="fcDinCartao"' : '') + ' class="cartao fc-foto' + (st.fotos[f.k] || (f.k === 'ifood' && st.semIfood) ? ' feito' : '') + '"><div class="cartao-topo"><b>' + f.t + '</b><small>' + f.s + '</small></div>' +
    (f.k === 'dinheiro' ? '<p class="nota" id="fcDinDica"></p>' : '') +
    (st.recusa[f.k] ? '<p class="aviso fc-err fc-recusa">⛔ ' + esc(st.recusa[f.k]) + '</p>' : '') +
    (st.fotos[f.k] ? '<img class="fc-mini" src="' + st.fotos[f.k].dataUrl + '" alt="Foto ' + f.t + '">' : '') +
    '<label class="btn-foto" for="fcCam' + f.k + '">📷 ' + (st.fotos[f.k] ? 'Trocar a foto' : 'Tirar foto') + '</label>' +
    '<input id="fcCam' + f.k + '" data-foto="' + f.k + '" type="file" accept="image/*" capture="environment" hidden>' +
    (f.k === 'ifood' && !st.fotos.ifood ? '<button type="button" class="opcao fc-sem" id="fcSemIfood" aria-pressed="' + st.semIfood + '">Sem iFood hoje</button>' : '') +
    '<p class="nota forte" aria-live="polite"' + (f.k === 'dinheiro' ? ' id="fcDinEst"' : '') + '>' + (f.k === 'dinheiro' ? '' : esc(lido(f.k))) + '</p>' +
    (f.k === 'dinheiro' ? '<button type="button" class="opcao fc-sem" id="fcPedeOk" aria-pressed="' + !!st.pedeOk + '" hidden>Enviar para conferência da Gestão</button>' : '') + '</div>';
  // Foto do envelope: o cartão só aparece com dinheiro para depositar, e o texto acompanha o valor enquanto a pessoa conta.
  const envMudou = c => { const e = ((st.fotos.dinheiro || {}).res || {}).envelope; return e > 0.004 && Math.abs(e - c.envelope) > 0.004; };
  function textosDinheiro(c, t) {
    const fo = st.fotos.dinheiro, r = (fo || {}).res || {}, p = envProblemas(c), v = reais(c.envelope).replace(' ', '\u00a0');
    $('fcDinCartao').hidden = !temEnvelope(c);
    t('fcDinDica', 'Coloque ' + v + ' no envelope transparente e feche com o lacre. Na foto têm que aparecer o número do lacre e as notas em leque, com só um número de cada nota à vista.');
    t('fcDinEst', !fo ? (teste() && !st.corrige ? 'Modo teste: pode fechar sem esta foto.' : st.corrige ? '✓ Foto já enviada. Se o envelope mudou, tire outra.' : '') : fo.estado === 'lendo' ? '⏳ Conferindo o envelope…' :
      envMudou(c) ? '⚠ O envelope era ' + reais(r.envelope) + ' na foto e agora é ' + reais(c.envelope) + (teste() ? '. Modo teste: pode fechar assim mesmo.' : '. Tire outra foto.') :
      p.length ? '⛔ Problema na foto: ' + p.join('; ') + '.' + (st.pedeOk ? ' A Gestão vai ser avisada.' : teste() ? ' Modo teste: pode fechar assim mesmo.' : ' Tire outra foto.') :
      '✓ Lacre ' + r.lacre + (r.soma === null ? '. As notas serão conferidas pela Gestão.' : ' · ✓ notas somam ' + somaTxt(r)));
    const b = $('fcPedeOk'); b.hidden = !p.length || envMudou(c) || !(st.pedeOk || st.envTent >= 2 || fo.estado === 'offline'); b.setAttribute('aria-pressed', st.pedeOk);
  }
  function tela() {
    if (enviado) return telaEnviado();
    $('fcCorpo').classList.remove('so-data');
    const lendo = Object.values(st.fotos).some(f => f.estado === 'lendo');
    $('fcCorpo').innerHTML = '<div id="fcTopo">' + topo() + '</div>' +
      '<label for="fcData" id="fcDataRot">Data do caixa</label><input id="fcData" class="campo" type="date" max="' + hojeISO() + '" value="' + st.data + '"><div id="fcJa" class="aviso" role="alert" hidden></div><p id="fcRetro" class="aviso" role="alert" hidden></p>' +
      (st.veio && !st.corrige ? '<div class="aviso">Este caixa foi começado em ' + dm(st.veio) + ' e não foi enviado.<button type="button" class="btn-acao forte" id="fcVeio" data-dia="' + st.veio + '">É o caixa de ' + dm(st.veio) + '</button><small class="nota">Se for outro caixa, toque em "Limpar fechamento" no fim da tela.</small></div>' : '') +
      '<div id="fcDatas" class="aviso" role="alert" hidden></div>' +
      '<label>1. Fotos dos relatórios</label><p class="dica">Uma foto de cada, bem de perto e reta. Com internet o app lê sozinho.</p>' +
      FOTOS.map(cartao).join('') +
      // Quase nunca tem: fica fechado e vale "não". Só abre quem teve.
      '<div class="cartao fc-mov"><button type="button" class="opcao" id="fcMov" aria-pressed="' + (st.mov === 'Sim') + '" aria-expanded="' + (st.mov === 'Sim') + '">Teve saída ou entrada de dinheiro no caixa</button>' +
      (st.mov === 'Sim' ? '<div class="fc-ced"><span>Saídas (R$)</span>' + campo('saidas', st.saidas) + '</div><div class="fc-ced"><span>Entradas (R$)</span>' + campo('acrescimos', st.acrescimos) + '</div>' +
        '<label for="fcJust" class="rot">Justifique (o quê, para quem)</label><textarea id="fcJust" class="campo" rows="2">' + esc(st.just) + '</textarea><small class="nota">Não teve? Toque de novo no botão para fechar.</small>'
        : '<small class="nota">Se não teve, não precisa tocar.</small>') + '</div>' +
      '<label>2. Conte o dinheiro</label><p class="dica">Digite só quantas notas tem de cada na gaveta. O app separa o que fica no caixa e o que vai no envelope.</p>' + dinheiro() + cartao(DIN) +
      '<label>3. Resultado</label>' + (lendo ? '<p class="info">⏳ Esperando a leitura das fotos…</p>' : '') +
      '<div class="cartao fc-res">' +
      '<div class="fc-r"><span>Abertura do caixa<small class="fc-peq" id="fcAbDe"></small></span>' + (st.ver && st.corrige ? campo('abertura', st.abertura) : '<b id="fcRab"></b>') + '</div>' +
      (st.ver ? '<div class="fc-r"><span>Abertura no Degust</span>' + campo('abDegust', st.abDegust) + '</div>' : '') +
      '<div id="fcAbBox" hidden><p class="aviso" id="fcAbAviso"></p><label for="fcAbJust" class="rot">Por que a abertura está diferente? (obrigatório)</label><textarea id="fcAbJust" class="campo" rows="2" placeholder="Ex.: abriram o caixa com o valor errado no sistema">' + esc(st.abJust) + '</textarea></div>' +
      FORMAS.map(([k, n]) => bloco(k, n.replace(/^Cartão de c/, 'C').replace(/^Cartão de d/, 'D'), st.ver ? campo('sis.' + k, st.sis[k]) : '<b id="fcS' + k + '"></b>',
        st.ver && k !== 'dinheiro' ? campo('real.' + k, st.real[k]) : '<b id="fcV' + k + '"></b>')).join('') +
      bloco('tot', 'Total balcão', '<b id="fcTotSis"></b>', '<b id="fcTotReal"></b>', ' fc-tot') +
      '<div class="fc-r"><span>Delivery (iFood)</span>' + (st.ver && !st.semIfood ? campo('delivery', st.delivery) : '<b id="fcVdel"></b>') + '</div>' +
      '<div class="fc-r"><span>Tickets<small class="fc-peq">TC-Total Cupom, no Degust</small></span>' + (st.ver ? '<input class="campo num fc-num" inputmode="numeric" placeholder="0" data-c="tickets" value="' + esc(st.tickets) + '">' : '<b id="fcVtick"></b>') + '</div>' +
      '<p class="fc-grande">Total de vendas do dia: <b id="fcTotDia"></b></p>' +
      (st.ver ? '<small class="nota">Dinheiro real = dinheiro contado − abertura − entradas + saídas.</small>' : '') +
      '<button type="button" class="btn-acao" id="fcVer">' + (st.ver ? '✓ Pronto' : '✏ Corrigir números') + '</button></div>' +
      '<div id="fcObsBox"><label for="fcObs" id="fcObsRot"></label><textarea id="fcObs" class="campo" rows="2" placeholder="Ex.: troco errado, venda lançada na forma errada…">' + esc(st.obs) + '</textarea></div>' +
      (st.corrige ? '<label for="fcMotivo">O que estava errado?</label><textarea id="fcMotivo" class="campo" rows="2" placeholder="Ex.: contei as notas de 20 errado">' + esc(st.motivo || '') + '</textarea>' : '') +
      '<p id="fcErro" class="aviso" role="alert" hidden></p>' +
      '<button id="fcFechar" class="btn-principal" type="button">' + (st.corrige ? 'Enviar correção e gerar imagem' : 'Fechar caixa e gerar imagem') + '</button>' +
      (st.corrige ? '' : '<button id="fcLimpar" class="btn-link btn-limpar" type="button">🗑 Limpar fechamento</button>') +
      // Exceção rara (a loja abre todo dia): fica no fim da tela, só para a Gestão, e o Rodrigo é avisado.
      (App.ehGestao() && doAberto() ? '<button id="fcSemCaixa" class="btn-link btn-limpar" type="button" aria-expanded="' + naoAbriu + '">A loja não abriu em ' + dm(st.data) + '?</button>' +
        (naoAbriu ? '<div class="cartao"><label for="fcPorque">Por que a loja não abriu em ' + dm(st.data) + '?</label><textarea id="fcPorque" class="campo" rows="2" maxlength="200" placeholder="Ex.: shopping fechado, falta de energia"></textarea><button type="button" class="btn-acao forte" id="fcMarcar">✓ Marcar que não abriu</button></div>' : '') : '');
    calcular();
  }
  function calcular() {
    separar();
    puxarAbertura();
    const c = contas();
    const t = (id, v) => { const e = $(id); if (e) e.textContent = v; };
    NOTAS.concat('moedas').forEach(n => {
      const m = n === 'moedas', tem = m ? num(st.hoje[n]) : Number(st.hoje[n]) || 0, fica = m ? num(st.amanha[n]) : Number(st.amanha[n]) || 0, vai = tem - fica;
      const f = x => m ? virgula(x) : String(x);
      if (!st.separei) t('fcFica' + n, tem ? f(fica) : '–');
      else { const e = $('fcCorpo').querySelector(m ? '[data-moedas="amanha"]' : '[data-cedq="amanha"][data-n="' + n + '"]'); if (e && e !== document.activeElement) e.value = fica ? f(fica) : ''; }
      t('fcEnv' + n, vai < -0.004 ? '⚠' : tem ? f(vai) : '–');
    });
    $('fcRetro').hidden = !retro(); t('fcRetro', doAberto() ? 'Caixa de ' + dm(st.data) + ' aberto. Feche este primeiro. Depois ' + (abertos().length > 1 ? 'os de ' + abertos().slice(1).concat(hojeISO()).map(dm).join(', ').replace(/, ([^,]*)$/, ' e $1') : 'o de hoje, ' + dm(hojeISO())) + '.' : 'Data diferente do dia: hoje é ' + dm(hojeISO()) + ', e este caixa está como ' + dm(st.data) + '.');
    const od = outraData(), dia = diaFotos();
    $('fcDatas').hidden = !od.length;
    $('fcDatas').innerHTML = !od.length ? '' : '⛔ Foto de outra data: ' + od.map(k => esc(NOMES[k]) + ' é do dia ' + dm(dataFoto(k))).join(', ') + '. Este caixa é do dia ' + dm(st.data) + '. ' +
      (dataTravada() ? 'Não dá para fechar assim: tire a foto do relatório certo' + (dia ? ' ou mude a data do caixa.' : '.') : 'A foto já foi trocada: confira bem antes de fechar.') +
      (dia ? '<button type="button" class="btn-acao forte" id="fcUsarData" data-dia="' + dia + '">Mudar a data do caixa para ' + dm(dia) + '</button>' : '');
    textosDinheiro(c, t);
    t('fcTothoje', reais(c.contado)); t('fcTotamanha', reais(c.seguinte));
    $('fcPiso').hidden = !poucoTroco(c); t('fcPiso', 'Está ficando pouco no caixa: ' + reais(c.seguinte) + '. A meta é ' + reais(META()) + ' e o mínimo é ' + reais(Math.min(PISO(), c.contado)) + '.');
    FORMAS.forEach(([k]) => { t('fcS' + k, vazio(st.sis[k]) && k !== 'vale' ? '…' : reais(c.sis[k])); t('fcV' + k, (k === 'dinheiro' ? !c.contado : vazio(st.real[k]) && k !== 'vale') ? '…' : reais(c.real[k])); });
    t('fcVdel', !st.semIfood && vazio(st.delivery) ? '…' : reais(c.delivery));
    t('fcVtick', nTickets() || '…');
    const td = (id, v, nada) => { t(id, nada ? '…' : difTxt(v)); const e = $(id); if (e) { e.classList.toggle('falta', !nada && v < -0.004); e.classList.toggle('sobra', !nada && v > 0.004); e.classList.toggle('igual', !nada && Math.abs(v) < 0.005); } };
    FORMAS.forEach(([k]) => td('fcR' + k, c.dif[k], k === 'vale' ? false : vazio(st.sis[k]) || (k === 'dinheiro' ? !c.contado : vazio(st.real[k]))));
    $('fcRlvale').hidden = !st.ver && !c.sis.vale && !c.real.vale; // quase nunca tem: só aparece quando tem valor
    td('fcRtot', c.diferenca, !c.totalSistema || !c.contado);
    $('fcObsBox').hidden = !st.obs && (!c.totalSistema || !c.contado || FORMAS.every(([k]) => Math.abs(c.dif[k]) < 0.005));
    t('fcObsRot', precisaExplicar(c) && c.totalSistema && c.contado ? 'Explique a diferença (obrigatório)' : 'Explique a diferença (opcional)');
    t('fcRab', vazio(st.abertura) ? '…' : reais(c.abertura) + (ficou() && !vazio(st.abDegust) && !abErrada() ? ' ✓' : ''));
    t('fcAbDe', !st.corrige && ficou() ? 'ficou no caixa em ' + dm(ultimo.data) : '');
    t('fcTotSis', c.totalSistema ? reais(c.totalSistema) : '…'); t('fcTotReal', c.contado ? reais(c.totalReal) : '…');
    t('fcTotDia', c.contado ? reais(c.totalDia) : '…'); t('fcEnv', c.envelope < 0 ? '⚠ fica mais do que tem' : reais(c.envelope));
    $('fcAbBox').hidden = !abErrada();
    t('fcAbAviso', abErrada() ? 'ABERTURA DIFERENTE: ficou ' + reais(ficou()) + ' no fechamento anterior, e o Degust mostra ' + reais(num(st.abDegust)) + '.' : '');
    if (!st.corrige) $('fcTopo').hidden = !emBranco();
    travaDia();
    guardar();
  }

  // ---------- Eventos ----------
  $('fcCorpo').addEventListener('input', e => {
    const el = e.target;
    if (el.dataset.c) { const [a, b] = el.dataset.c.split('.'); if (b) st[a][b] = el.value; else st[a] = el.value; }
    else if (el.dataset.cedq) { if (el.dataset.cedq === 'amanha') mudarFica(el.dataset.n, el); else st.hoje[el.dataset.n] = Math.max(0, parseInt(el.value, 10) || 0); }
    else if (el.dataset.moedas) { if (el.dataset.moedas === 'amanha') mudarFica('moedas', el); else st.hoje.moedas = el.value; }
    else if (el.id === 'fcJust') st.just = el.value;
    else if (el.id === 'fcAbJust') st.abJust = el.value;
    else if (el.id === 'fcMotivo') st.motivo = el.value;
    else if (el.id === 'fcObs') st.obs = el.value;
    else if (el.id === 'fcData') { st.data = el.value || hojeISO(); st.veio = ''; }
    if (el.classList.contains('fc-errado')) {
      el.classList.remove('fc-errado');
      const l = el.closest('.fc-l4, .fc-f, .fc-r, .fc-ced') || el, p = l.previousElementSibling; if (p && p.classList.contains('fc-err')) p.remove();
    }
    calcular();
  });
  $('fcCorpo').addEventListener('change', e => {
    if (e.target.id === 'fcData') tela(); else if (e.target.dataset.foto) { foto(e.target.dataset.foto, e.target.files[0]); e.target.value = ''; } });
  $('fcCorpo').addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b || !b.parentNode) return; // sem pai: a tela já foi trocada pelo próprio botão
    if (b.id === 'fcMov') { st.mov = st.mov === 'Sim' ? '' : 'Sim'; tela(); }
    else if (['fcUsarData', 'fcVeio', 'fcAberto'].includes(b.id)) { st.data = b.dataset.dia; st.veio = ''; tela(); window.scrollTo(0, 0); }
    else if (b.id === 'fcSemIfood') { st.semIfood = !st.semIfood; tela(); }
    else if (b.id === 'fcPedeOk') { st.pedeOk = !st.pedeOk; calcular(); }
    else if (b.id === 'fcSepara') { st.separei = !st.separei; st.manual = {}; tela(); $('fcSepara').scrollIntoView({ block: 'center' }); }
    else if (b.id === 'fcVer') { st.ver = !st.ver; tela(); }
    else if (b.id === 'fcCorrigir') corrigir(ultimo);
    else if (b.id === 'fcCorrigirDia') corrigirDia();
    else if (b.id === 'fcCancelar') { st = novo(); tela(); window.scrollTo(0, 0); }
    else if (b.id === 'fcSemCaixa') { naoAbriu = !naoAbriu; tela(); (naoAbriu ? $('fcPorque') : $('fcSemCaixa')).scrollIntoView({ block: 'center' }); }
    else if (b.id === 'fcMarcar') marcarSemCaixa();
    else if (b.id === 'fcFechar') fechar();
    else if (b.id === 'fcLimpar') { if (await App.confirmar('Tem certeza que quer apagar este fechamento do celular?', '🗑 Apagar')) { st = novo(); localStorage.removeItem(RASCUNHO); tela(); } }
  });

  // ---------- Fechar ----------
  // Cada erro: { t: texto, s: seletores do que destacar, n: true quando o número é digitado em "Corrigir números" }.
  function falta() {
    const ja = jaFechado(); if (ja) return [{ t: 'mudar a data: o caixa de ' + dm(ja.d) + ' já foi fechado', s: ['#fcData'] }];
    const ab = antesDeste(); if (ab) return [{ t: 'fechar primeiro o caixa de ' + dm(ab), s: ['#fcJa'] }];
    const c = contas(), f = [], erro = (t, s, n) => f.push({ t, s: [].concat(s), n: !!n });
    const cartaoFoto = k => '[data-foto="' + k + '"]';
    if (st.data > hojeISO()) erro('corrigir a data, que está no futuro', '#fcData');
    if (dataTravada()) erro('foto do dia certo (' + outraData().map(k => NOMES[k] + ' é de ' + dm(dataFoto(k))).join(', ') + '; o caixa é de ' + dm(st.data) + ')', outraData().map(cartaoFoto));
    if (!st.corrige) ['degust', 'getnet', 'c6'].forEach(k => { if (!st.fotos[k]) erro('a foto ' + (k === 'getnet' ? 'da ' : 'do ') + NOMES[k], cartaoFoto(k)); });
    if (!st.corrige && !st.fotos.ifood && !st.semIfood) erro('a foto do iFood (ou toque em "Sem iFood hoje")', cartaoFoto('ifood'));
    const lendo = Object.keys(st.fotos).filter(k => st.fotos[k].estado === 'lendo' && (k !== 'dinheiro' || temEnvelope(c)));
    if (lendo.length) erro('esperar a leitura das fotos', lendo.map(cartaoFoto));
    if (st.mov === 'Sim' && !c.saidas && !c.acrescimos) erro('o valor da saída ou da entrada (se não teve, toque no botão para fechar)', ['[data-c="saidas"]', '[data-c="acrescimos"]']);
    if (st.mov === 'Sim' && (c.saidas || c.acrescimos) && !st.just.trim()) erro('justificar a saída/entrada', '#fcJust');
    if (!c.contado) erro('contar o dinheiro da gaveta', '[data-cedq="hoje"]');
    if (!teste() && !st.corrige && c.envelope > 0.004 && !st.fotos.dinheiro) erro('a foto do envelope', cartaoFoto('dinheiro'));
    if (!teste() && envMudou(c) && c.envelope > 0.004) erro('outra foto do envelope, porque o valor mudou', cartaoFoto('dinheiro'));
    const pe = !teste() && temEnvelope(c) && !envMudou(c) && !st.pedeOk ? envProblemas(c) : [];
    if (pe.length) erro('uma foto certa do envelope: ' + pe.join('; '), cartaoFoto('dinheiro'));
    if (poucoTroco(c)) erro('deixar no caixa pelo menos ' + reais(Math.min(PISO(), c.contado)) + ' (está ficando só ' + reais(c.seguinte) + ')',
      Object.keys(st.manual).filter(n => (n === 'moedas' ? num(st.amanha[n]) < num(st.hoje[n]) : st.amanha[n] < (Number(st.hoje[n]) || 0))).map(n => n === 'moedas' ? '[data-moedas="amanha"]' : '[data-cedq="amanha"][data-n="' + n + '"]'));
    // Foto que ainda não foi tirada já está na lista: não pede de novo os números dela.
    const tem = k => st.corrige || !!st.fotos[k];
    if (tem('degust') && (vazio(st.abertura) || (!st.corrige && vazio(st.abDegust)))) erro('o valor da abertura que está no Degust', st.corrige ? '[data-c="abertura"]' : '[data-c="abDegust"]', true);
    if (abErrada() && !st.abJust.trim()) erro('explicar por que a abertura está diferente', '#fcAbJust');
    const semSis = ['credito', 'debito', 'dinheiro', 'pix'].filter(k => tem('degust') && vazio(st.sis[k])), semReal = ['credito', 'debito', 'pix'].filter(k => tem(k === 'pix' ? 'c6' : 'getnet') && vazio(st.real[k]));
    if (!st.corrige && tem('degust') && !nTickets()) erro('os tickets: o número de TC-Total Cupom, no fim do Degust', '[data-c="tickets"]', true);
    if (semSis.length) erro('os valores do sistema (Degust)', semSis.map(k => '[data-c="sis.' + k + '"]'), true);
    if (semReal.length) erro('os valores reais (Getnet e C6)', semReal.map(k => '[data-c="real.' + k + '"]'), true);
    if (tem('ifood') && !st.semIfood && vazio(st.delivery)) erro('o valor do iFood', '[data-c="delivery"]', true);
    if (precisaExplicar(c) && !st.obs.trim()) erro('explicar a diferença de ' + reais(Math.abs(c.diferenca)), '#fcObs');
    if (st.corrige && !(st.motivo || '').trim()) erro('escrever o que estava errado', '#fcMotivo');
    return f;
  }
  // Destaca cada lugar com erro, escreve o que falta em cima dele e sobe a tela até o primeiro.
  function limparErros() { $('fcCorpo').querySelectorAll('.fc-err:not(.fc-recusa)').forEach(x => x.remove()); $('fcCorpo').querySelectorAll('.fc-errado').forEach(x => x.classList.remove('fc-errado')); }
  function mostrarErros(f) {
    limparErros();
    f.forEach(e => e.s.map(s => $('fcCorpo').querySelector(s)).filter(Boolean).forEach((el, i) => {
      const linha = el.closest('.fc-foto, .fc-l4, .fc-f, .fc-r, .fc-ced') || el;
      (linha.classList.contains('fc-foto') ? linha : el).classList.add('fc-errado');
      if (i) return;
      const p = document.createElement('p'); p.className = 'aviso fc-err'; p.textContent = 'Falta: ' + e.t.replace(/^corrigir: /, '') + '.';
      linha.before(p);
    }));
    $('fcErro').textContent = 'Falta: ' + f.map(e => e.t).join('; ') + '.'; $('fcErro').hidden = false;
    // Ordem da tela, não da lista de erros.
    ($('fcCorpo').querySelector('.fc-err:not(.fc-recusa)') || $('fcErro')).scrollIntoView({ block: 'center' });
  }
  // A pessoa mudou quanto fica no caixa. Não pode ficar mais do que foi contado: o número volta para o máximo na hora.
  function mudarFica(n, el) {
    const m = n === 'moedas', tem = m ? num(st.hoje.moedas) : Number(st.hoje[n]) || 0, v = m ? num(el.value) : Math.max(0, parseInt(el.value, 10) || 0);
    if (v <= tem) { st.manual[n] = m ? el.value : v; return; }
    st.manual[n] = m ? virgula(tem) : tem;
    el.value = tem ? st.manual[n] : '';
    App.toast('⚠ ' + (m ? 'Só tem ' + reais(tem) + ' em moedas' : tem ? 'Só tem ' + tem + (tem === 1 ? ' nota' : ' notas') + ' de R$ ' + n : 'Não tem nota de R$ ' + n) + ' na gaveta. Não pode ficar mais que isso.');
  }
  async function fechar() {
    const f = falta();
    if (f.some(x => x.n) && !st.ver) { st.ver = true; tela(); } // falta número: já abre onde digita
    if (f.length) return mostrarErros(f);
    limparErros();
    $('fcErro').hidden = true;
    const c = contas();
    const dia = st.data.split('-').reverse().join('/'), resumo = 'Total do dia ' + reais(c.totalDia) + ', envelope ' + reais(c.envelope) + (lacreVai(c) ? ', lacre ' + lacreVai(c) : '') + '.', sim = st.corrige ? 'Enviar correção' : 'Fechar caixa';
    const od = outraData();
    if (od.length && !await App.confirmar('A foto ' + NOMES[od[0]] + ' parece ser do dia ' + dm(dataFoto(od[0])) + ', e este caixa é do dia ' + dm(st.data) + '.\n\nTem certeza que é a foto certa? A Gestão vai ser avisada.', '✓ É a certa', 'Voltar', '⚠ FOTO DE OUTRA DATA')) return;
    if (retro() && !doAberto() && !await App.confirmar('Hoje é ' + hojeISO().split('-').reverse().join('/') + ', e este caixa é de ' + dia + '.\n\nDeseja realmente fazer o fechamento com data retroativa?', '✓ É de ' + dm(st.data), 'Voltar', '⚠ DATA DIFERENTE DO DIA')) return;
    if (grande(c)) {
      if (!await App.confirmar((c.diferenca < 0 ? '▼ FALTOU ' : '▲ SOBROU ') + reais(Math.abs(c.diferenca)) + '\n\nTem certeza que quer ' + (st.corrige ? 'enviar assim' : 'fechar o caixa assim') + '? Conte o dinheiro de novo antes.\n\n' + resumo, sim, 'Voltar', '⚠ DIFERENÇA NO CAIXA')) return;
    } else if (!await App.confirmar('Tem certeza que quer ' + (st.corrige ? 'enviar a correção do caixa de ' : 'fechar o caixa de ') + dia + '? ' + resumo, sim)) return;
    if (!temEnvelope(c)) delete st.fotos.dinheiro; // tirou a foto e depois a contagem mudou: não vai nada no envelope
    const alertas = teste() ? ['TESTE'] : [];
    if (Math.abs(c.diferenca) >= (CONFIG.FECH_TOLERANCIA || 20)) alertas.push(difTxt(c.diferenca) + ' no total');
    if (retro()) alertas.push('fechado em ' + dm(hojeISO()) + ' com data retroativa');
    const limpo = s => String(s).replace(/\s*[|\n]+\s*/g, ' ').trim();
    if (abErrada()) alertas.push('abertura no Degust ' + reais(num(st.abDegust)) + ' ≠ ficou no caixa ' + reais(ficou()) + ': ' + limpo(st.abJust));
    od.forEach(k => alertas.push('foto ' + NOMES[k] + ' parece ser do dia ' + dataFoto(k).split('-').reverse().join('/')));
    if (FOTOS.some(f => st.fotos[f.k]) && !Object.keys(st.fotos).some(dataFoto)) alertas.push('data das fotos não conferida (o app não conseguiu ler)');
    const semLer = Object.keys(st.fotos).filter(k => (st.fotos[k].res || {}).naoReconhecida);
    const semSoma = Object.keys(st.fotos).filter(k => (st.fotos[k].res || {}).confere === false);
    if (semSoma.length) alertas.push('a soma da foto ' + semSoma.map(k => DE[k]).join(', ') + ' não bateu: confira os valores');
    if (semLer.length) alertas.push('o app não confirmou a foto ' + semLer.map(k => DE[k]).join(', ') + ': confira os valores');
    if (c.saidas) alertas.push('saída de ' + reais(c.saidas) + ': ' + st.just.trim());
    const imagem = desenhar(c);
    const totalTexto = reais(c.totalDia);
    const ced = x => { const o = {}; NOTAS.forEach(n => { if (x[n]) o[n] = x[n]; }); if (num(x.moedas)) o.moedas = virgula(num(x.moedas)); return o; };
    const dados = { quem: App.usuario(), data: st.data, abertura: c.abertura, contado: c.contado, acrescimos: c.acrescimos, saidas: c.saidas, justificativa: st.mov === 'Sim' ? st.just.trim() : '',
      refVendas: c.refVendas, sistema: c.sis, real: c.real, totalSistema: c.totalSistema, totalReal: c.totalReal, diferenca: c.diferenca, delivery: c.delivery,
      totalDia: c.totalDia, envelope: c.envelope, lacre: lacreVai(c), tickets: nTickets(), envFalta: envFalta(c), teste: teste(), seguinte: c.seguinte, cedulasHoje: ced(st.hoje), cedulasAmanha: ced(st.amanha), alertas, obs: st.obs.trim(),
      fotos: Object.keys(st.fotos).map(k => ({ tipo: k, dataUrl: st.fotos[k].dataUrl })), imagem, totalTexto };
    const r2 = o => { Object.keys(o).forEach(k => { if (typeof o[k] === 'number') o[k] = Math.round(o[k] * 100) / 100; else if (o[k] && typeof o[k] === 'object' && !Array.isArray(o[k])) r2(o[k]); }); return o; };
    r2(dados);
    if (st.corrige) { dados.corrige = st.corrige; dados.motivo = st.motivo.trim(); dados.dono = App.ehDono(); }
    const pacote = Object.assign({}, st.corrige && fotosEnviadas && fotosEnviadas.id === st.corrige ? fotosEnviadas.fotos : {});
    Object.keys(st.fotos).forEach(k => pacote[k] = st.fotos[k].dataUrl);
    if (st.semIfood) delete pacote.ifood;
    const antes = ficou(), quemFechou = st.corrige ? st.fechouQuem : dados.quem, corr = st.corrige, id = await Fila.adicionar('fechamento', dados);
    enviado = { dia: hojeISO(), imagem, nome: st.data + ' Fechamento de caixa - ' + totalTexto + (corr ? ' (corrigido)' : '') + '.jpg', total: totalTexto, corr: !!corr, data: st.data, fotos: pacote };
    fotosEnviadas = { id: corr || id, fotos: pacote };
    const leve = Object.assign({}, dados); delete leve.fotos; delete leve.imagem; leve.abDegust = num(st.abDegust); leve.abJust = st.abJust.trim(); // fica no celular para poder corrigir, mesmo sem internet
    mandado = { id: corr || id, data: st.data, seguinte: c.seguinte, quem: quemFechou, antes, dados: leve };
    if (!ultimo || ultimo.data <= mandado.data) { ultimo = mandado; localStorage.setItem('fechUltimo', JSON.stringify(ultimo)); }
    if (!fechados.some(x => x.d === st.data)) { fechados.push({ d: st.data, q: quemFechou }); localStorage.setItem('fechDias', JSON.stringify(fechados)); }
    lacres = lacres.filter(x => x.d !== st.data).concat(dados.lacre ? { d: st.data, n: dados.lacre } : []); localStorage.setItem('fechLacres', JSON.stringify(lacres));
    st = novo(); localStorage.removeItem(RASCUNHO);
    telaEnviado(); window.scrollTo(0, 0);
  }
  // Pacote para o grupo: a imagem do fechamento primeiro, depois as fotos dos relatórios. Já fica pronto antes do toque.
  function arquivos() {
    const arq = (dataUrl, nome) => { const [cab, b64] = dataUrl.split(','), b = atob(b64), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return new File([u], nome, { type: (cab.match(/data:([^;]+)/) || [])[1] || 'image/jpeg' }); };
    return [arq(enviado.imagem, enviado.nome)].concat(FOTOS.concat(DIN).filter(f => enviado.fotos[f.k]).map(f => arq(enviado.fotos[f.k], enviado.data + ' ' + NOMES[f.k] + '.jpg')));
  }
  function baixar(lista) {
    lista.forEach((f, i) => setTimeout(() => { const a = document.createElement('a'), u = URL.createObjectURL(f); a.href = u; a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(u), 1e4); }, i * 400));
  }
  function telaEnviado() {
    const falta1 = enviado.data !== alvo() && !fechados.some(x => x.d === alvo()); // ainda tem caixa aberto: já mostra o próximo
    const pac = arquivos(), nf = pac.length - 1, oque = nf ? 'o relatório e ' + (nf === 1 ? 'a foto' : 'as ' + nf + ' fotos') : 'a imagem';
    $('fcCorpo').innerHTML = '<div class="cartao destaque"><p class="fc-grande">' + (enviado.corr ? '✓ Correção enviada' : '✓ Caixa fechado') + '</p><p class="nota">Registrado na planilha (vai sozinho quando tiver internet). Agora mande ' + oque + ' no grupo Financeiro: vai tudo junto.' + (enviado.corr && ['degust', 'getnet', 'c6'].some(k => !enviado.fotos[k]) ? ' As fotos do primeiro envio não estão mais neste celular; elas já foram para o grupo.' : '') + '</p></div>' +
      '<img class="previa fc-img" src="' + enviado.imagem + '" alt="Imagem do fechamento de caixa">' +
      (nf ? '<div class="fc-pac">' + FOTOS.concat(DIN).filter(f => enviado.fotos[f.k]).map(f => '<figure><img src="' + enviado.fotos[f.k] + '" alt="Foto ' + f.t + '"><figcaption>' + NOMES[f.k] + '</figcaption></figure>').join('') + '</div>' : '') +
      '<button id="fcEnviar" class="btn-principal" type="button">📲 Enviar ' + (nf ? 'relatório + ' + nf + (nf === 1 ? ' foto' : ' fotos') : 'imagem') + '…</button>' +
      '<button id="fcBaixar" class="btn-acao fc-baixar" type="button" style="width:100%">⬇ Salvar no celular</button>' +
      '<button id="fcCorrigir2" class="btn-acao fc-baixar" type="button" style="width:100%">✏ Errou? Corrigir este fechamento</button>' +
      (falta1 ? '<button id="fcNovo" class="btn-acao fc-baixar' + (enviado.corr ? '' : ' forte') + '" type="button" style="width:100%">▶ ' + (enviado.corr ? 'Ir para o caixa de ' : 'Agora feche o caixa de ') + dm(alvo()) + '</button>' : '');
    $('fcEnviar').onclick = async () => {
      try {
        if (navigator.canShare && navigator.canShare({ files: pac })) await navigator.share({ files: pac, text: 'Fechamento de caixa – ' + enviado.total }), enviado && (enviado.mandou = true);
        else { baixar(pac); enviado.mandou = true; App.toast('Imagens salvas. Envie pela galeria.'); }
      } catch (e) { if (e.name !== 'AbortError') App.toast('⚠ Não deu para compartilhar. Use "Salvar no celular".'); }
    };
    $('fcBaixar').onclick = () => { baixar(pac); enviado.mandou = true; App.toast('✓ Salvando ' + pac.length + (pac.length === 1 ? ' imagem.' : ' imagens.')); };
    $('fcCorrigir2').onclick = () => corrigir(mandado || ultimo);
    if (falta1) $('fcNovo').onclick = () => { enviado = null; tela(); };
  }

  // ---------- Imagem no layout do CAIXA DIÁRIO (alto contraste: preto no branco, amarelo só de fundo) ----------
  function desenhar(c) {
    const W = 1080, H = 2200, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const g = cv.getContext('2d'), F = s => '700 ' + s + 'px "Baloo 2", system-ui, sans-serif', N = s => '500 ' + s + 'px "Baloo 2", system-ui, sans-serif';
    g.fillStyle = '#FFFFFF'; g.fillRect(0, 0, W, H);
    const caixa = (x, y, w, h, cor) => { g.fillStyle = cor; g.fillRect(x, y, w, h); };
    const txt = (s, x, y, fonte, cor, al) => { g.font = fonte; g.fillStyle = cor || '#000'; g.textAlign = al || 'left'; g.fillText(s, x, y); };
    const linha = (x1, y1, x2, y2) => { g.strokeStyle = '#000'; g.lineWidth = 2; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); };
    // Cabeçalho
    Envio.cabecalho(g, W, st.corrige ? 'CAIXA – CORRIGIDO' : 'FECHAMENTO DO CAIXA', Envio.diaLongo(new Date(st.data + 'T12:00:00')));
    // Resumo do dinheiro
    let y = 190;
    const titulo = (s, yy) => { caixa(40, yy, W - 80, 48, '#17181B'); txt(s, W / 2, yy + 35, F(28), '#FFFFFF', 'center'); return yy + 48; };
    const par = (rot, val, yy, forte) => { txt(rot, 60, yy + 36, forte ? F(28) : N(28)); txt(val, W - 60, yy + 36, F(28), '#000', 'right'); linha(40, yy + 50, W - 40, yy + 50); return yy + 50; };
    const erro = (s, yy) => { caixa(40, yy, W - 80, 50, '#C00000'); txt(s, 60, yy + 36, F(28), '#FFFFFF'); return yy + 50; };
    y = titulo('DINHEIRO – RESUMO DO DIA', y);
    y = par('Total em dinheiro do dia', reais(c.contado), y);
    y = par('Valor de abertura do caixa', reais(c.abertura), y, true);
    if (abErrada()) { y = erro('⚠ ABERTURA NO DEGUST: ' + reais(num(st.abDegust)) + ' (diferente)', y); txt('Motivo: ' + st.abJust.trim().replace(/\s+/g, ' ').slice(0, 70), 60, y + 32, N(24)); y += 44; }
    y = par('Acréscimos (entradas)', reais(c.acrescimos), y);
    y = par('Saídas', reais(c.saidas), y);
    if (c.saidas || c.acrescimos) { txt('Justificativa: ' + st.just.trim().slice(0, 70), 60, y + 32, N(24)); y += 44; }
    y = par('Valor ref. a vendas', reais(c.refVendas), y, true);
    // Vendas do dia
    y += 24; y = titulo('VENDAS DO DIA', y);
    const X = [60, 520, 760, W - 60];
    const cab = yy => { txt('Forma de pagamento', X[0], yy + 34, F(24)); txt('Sistema', X[1], yy + 34, F(24), '#000', 'right'); txt('Real', X[2], yy + 34, F(24), '#000', 'right'); txt('Diferença', X[3], yy + 34, F(24), '#000', 'right'); linha(40, yy + 48, W - 40, yy + 48); return yy + 48; };
    y = cab(y);
    // Cada forma: só a letra colorida (o amarelo é mais escuro para dar leitura no branco). No total, a caixa inteira. Sempre com ▼ ▲ e a palavra.
    const dif = (v, yy, alt, total) => {
      if (Math.abs(v) < 0.005) return txt('✓ 0,00', X[3], yy + 36, F(28), '#000', 'right');
      if (total) caixa(778, yy + 2, W - 40 - 778, alt - 4, v < 0 ? '#C00000' : '#FFB62C');
      txt((v < 0 ? '▼ faltou ' : '▲ sobrou ') + reais(Math.abs(v)).replace('R$ ', ''), X[3], yy + 36, F(28), total ? (v < 0 ? '#FFFFFF' : '#000') : v < 0 ? '#C00000' : '#B36B00', 'right');
    };
    FORMAS.forEach(([k, n]) => { txt(n, X[0], y + 36, N(28)); txt(reais(c.sis[k]), X[1], y + 36, N(28), '#000', 'right'); txt(reais(c.real[k]), X[2], y + 36, N(28), '#000', 'right');
      dif(c.dif[k], y, 50); linha(40, y + 50, W - 40, y + 50); y += 50; });
    caixa(40, y, W - 80, 52, '#EDEDED');
    txt('Total vendas balcão', X[0], y + 37, F(28)); txt(reais(c.totalSistema), X[1], y + 37, F(28), '#000', 'right'); txt(reais(c.totalReal), X[2], y + 37, F(28), '#000', 'right'); dif(c.diferenca, y, 52, true);
    y += 52; linha(40, y, W - 40, y);
    txt('Total vendas delivery (iFood)', X[0], y + 37, N(28)); txt(reais(c.delivery), X[2], y + 37, F(28), '#000', 'right'); y += 52; linha(40, y, W - 40, y);
    caixa(40, y, W - 80, 64, '#000'); txt('TOTAL DE VENDAS DO DIA', X[0], y + 44, F(30), '#FFFFFF'); txt(reais(c.totalDia), X[3], y + 44, F(34), '#FFB62C', 'right'); y += 64;
    // Conferência do dinheiro
    y += 24; y = titulo('CONFERÊNCIA DO DINHEIRO EM ESPÉCIE', y);
    y = par('Dinheiro total do dia', reais(c.contado), y);
    y = par('Valor do envelope para depósito', reais(c.envelope), y, true);
    if (c.envelope > 0.004) y = par('Lacre do envelope', (lacreVai(c) || 'não lido') + (st.pedeOk && envProblemas(c).length ? ' (em conferência)' : ''), y, true);
    y = par('Caixa pro dia seguinte', reais(c.seguinte), y);
    y = par('Valor total em dinheiro', reais(c.envelope + c.seguinte), y);
    const ok = Math.abs(c.envelope + c.seguinte - c.contado) < 0.005;
    caixa(40, y + 10, W - 80, 56, ok ? '#FFB62C' : '#C00000'); txt('STATUS DO DINHEIRO: ' + (ok ? '✓ OK' : '⚠ CONFERIR'), W / 2, y + 50, F(30), ok ? '#000' : '#FFFFFF', 'center'); y += 80;
    // Cédulas (dia atual × dia seguinte)
    y += 10;
    const ced = (x, rot, cc, tot) => {
      caixa(x, y, 480, 44, '#17181B'); txt(rot, x + 240, y + 31, F(24), '#FFFFFF', 'center'); let yy = y + 44;
      NOTAS.forEach(n => { txt('Notas de ' + n, x + 14, yy + 30, N(24)); txt(String(cc[n] || 0), x + 290, yy + 30, F(24), '#000', 'right'); txt(reais(n * (cc[n] || 0)), x + 466, yy + 30, N(24), '#000', 'right'); linha(x, yy + 40, x + 480, yy + 40); yy += 40; });
      txt('Moedas', x + 14, yy + 30, N(24)); txt(reais(num(cc.moedas)), x + 466, yy + 30, N(24), '#000', 'right'); linha(x, yy + 40, x + 480, yy + 40); yy += 40;
      txt('TOTAL', x + 14, yy + 32, F(26)); txt(reais(tot), x + 466, yy + 32, F(26), '#000', 'right');
    };
    ced(40, 'DINHEIRO EM CAIXA DO DIA', st.hoje, c.contado);
    ced(560, 'DINHEIRO PARA O DIA SEGUINTE', st.amanha, c.seguinte);
    y += 44 + 9 * 40 + 10;
    Envio.rodape(g, W, y, (st.corrige ? 'Fechado por: ' + st.fechouQuem + ' · Corrigido por: ' : 'Fechado por: ') + App.usuario() + (st.obs.trim() ? ' · Obs.: ' + st.obs.trim().slice(0, 60) : ''));
    // A altura muda com as linhas do dia: corta no fim do rodapé.
    const fim = document.createElement('canvas'); fim.width = W; fim.height = y + Envio.RODAPE; fim.getContext('2d').drawImage(cv, 0, 0);
    return fim.toDataURL('image/jpeg', 0.9);
  }

  // ---------- A loja não abriu ----------
  let naoAbriu = false;
  async function marcarSemCaixa() {
    const dia = st.data, motivo = $('fcPorque').value.trim();
    if (motivo.length < 3) { App.toast('⚠ Escreva o motivo.'); return $('fcPorque').focus(); }
    if (!navigator.onLine) return App.toast('⚠ Precisa de internet para marcar.');
    if (!await App.confirmar('Tem certeza que a loja não abriu em ' + dm(dia) + '? Esse dia fica sem caixa e a Gestão vai ser avisada.' + (preenchido() ? '\n\nO que já foi preenchido neste caixa vai ser apagado.' : ''), '✓ Não abriu')) return;
    let j; try { j = await App.comPin('lojaNaoAbriu', { data: dia, motivo }); } catch (e) { return App.toast('⚠ ' + App.motivo(e) + '. Tente de novo.'); }
    if (!j.ok) { if (!j.sessao) App.toast('⚠ ' + (j.erro || 'Não gravou. Tente de novo.')); return; }
    semCaixa.push(dia); localStorage.setItem('fechSemCaixa', JSON.stringify(semCaixa));
    naoAbriu = false; st = novo(); localStorage.removeItem(RASCUNHO); tela(); window.scrollTo(0, 0);
    App.toast('✓ Marcado. A Gestão foi avisada.');
  }

  // ---------- Ao abrir a tela ----------
  // Abre sempre com a data de hoje, ou do caixa mais antigo que ficou aberto; a pessoa muda se precisar. dia = quando a data foi posta: mudou à mão hoje e já preencheu, fica como está.
  // Caixa começado em outro dia e não enviado: o que foi preenchido continua, e um aviso oferece a data antiga (veio).
  const preenchido = () => Object.keys(st.fotos).length > 0 || st.semIfood || !!st.mov || ['abDegust', 'delivery', 'obs'].some(k => !vazio(st[k])) ||
    [st.hoje, st.sis, st.real].some(o => Object.keys(o).some(k => num(o[k]) > 0));
  function dataDeHoje() {
    const h = hojeISO(), a = alvo();
    // Gestão: já mandou para o grupo e saiu da tela; ao voltar, pode escolher outra data (a imagem fica no Histórico do dia).
    if (enviado && (enviado.dia !== h || enviado.mandou && App.ehGestao())) enviado = null;
    if (st.corrige) { if (st.dia !== h) st = novo(); return; }
    if (!preenchido()) { st = novo(); return; }
    if (st.dia === h) return;
    if (st.data !== a) st.veio = st.data;
    st.data = a; st.dia = h; guardar();
  }
  async function abrir() {
    try { ultimo = JSON.parse(localStorage.getItem('fechUltimo') || 'null'); } catch (err) {}
    fechados = lista('fechDias'); semCaixa = lista('fechSemCaixa'); lacres = lista('fechLacres'); naoAbriu = false;
    dataDeHoje(); tela();
    if (!navigator.onLine || !CONFIG.APPS_SCRIPT_URL) return;
    try {
      // Com fechamento ainda na fila, o do celular é mais novo que o da planilha.
      if (await Fila.pendente(['fechamento'])) return;
      const era = alvo(), j = await App.ler('fechamento', null, !!localStorage.getItem('fechVisto'));
      if (!j.ok || await Fila.pendente(['fechamento'])) return;
      ultimo = j.ultimo; localStorage.setItem('fechUltimo', JSON.stringify(ultimo));
      if (Array.isArray(j.fechados)) { fechados = j.fechados; localStorage.setItem('fechDias', JSON.stringify(fechados)); }
      if (Array.isArray(j.semCaixa)) { semCaixa = j.semCaixa; localStorage.setItem('fechSemCaixa', JSON.stringify(semCaixa)); }
      if (Array.isArray(j.lacres)) { lacres = j.lacres; localStorage.setItem('fechLacres', JSON.stringify(lacres)); }
      localStorage.setItem('fechVisto', hojeISO());
      // A planilha mudou o caixa da vez e a pessoa ainda não mexeu em nada: troca a data.
      if (!enviado && !st.corrige && st.data === era && alvo() !== era && !preenchido()) { st = novo(); return tela(); }
      if (!enviado) { if (!st.corrige) $('fcTopo').innerHTML = topo(); calcular(); }
    } catch (err) {}
  }
  document.addEventListener('tela', e => { if (e.detail === 'fechamento') abrir(); });
  // App que ficou aberto nesta tela de um dia para o outro. A câmera também esconde a página: por isso só depois de uma hora fora.
  let saiu = 0;
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { saiu = Date.now(); return; }
    if (saiu && Date.now() - saiu > 36e5 && !$('tela-fechamento').hidden && (enviado || st).dia !== hojeISO()) abrir();
  });
  if (!$('tela-fechamento').hidden) abrir(); // página atualizada já nesta tela
})();
