// Tela inicial: avisos no topo + botões. Funções parecidas ficam num botão só (Estoque, Compras e entregas, Outras tarefas).
(function () {
  const $ = id => document.getElementById(id);
  // Cada tarefa uma vez só. A tela de cada papel diz o que fica na frente e o que fica dentro de um botão.
  const TAREFAS = {
    hortifruti: ['H', 'Hortifruti e Massas', 'contagem diária'], contagem: ['C', 'Contagem semanal', 'todo domingo'],
    embalagens: ['E', 'Embalagens', 'contagem e pedido Caixa Mix'], deposito: ['D', 'Buscar no depósito', 'o que pegar'],
    descarte: ['X', 'Descarte', 'perda e motivo'], pedido: ['P', 'Pedido a fornecedores', 'o que pedir e enviar'],
    recebimento: ['R', 'Recebimento', 'o que chegou'], entregas: ['→', 'Entregas', 'o que vai chegar'],
    checklists: ['✓', 'Checklists', 'abrir e fechar'], fechamento: ['$', 'Fechamento de caixa', 'fim do dia'],
    rotina: ['☑', 'Minha rotina', 'hoje, semana e mês'], pendencias: ['!', 'Pendências', 'conserto ou falta'], historico: ['◷', 'Histórico do dia', 'o que foi lançado'],
    financeiro: ['%', 'Financeiro', 'contas e vendas'], equipe: ['≡', 'Ajustes', 'senhas, produtos'],
    estoque: ['E', 'Estoque', 'contar e baixar'], compras: ['P', 'Compras e entregas', 'pedir e receber'],
    loja: ['L', 'Loja', 'estoque e caixa'],
    outros: ['+', 'Outras tarefas', 'contagem semanal, entregas, pendências']
  };
  const TELAS = {
    'Gestão': { frente: ['rotina', 'financeiro', 'compras', 'loja', 'pendencias', 'equipe'],
      loja: ['hortifruti', 'contagem', 'embalagens', 'deposito', 'descarte', 'checklists', 'fechamento', 'historico'], compras: ['pedido', 'recebimento', 'entregas'] },
    'Supervisora': { frente: ['hortifruti', 'recebimento', 'checklists', 'fechamento', 'estoque', 'compras', 'pendencias', 'historico'],
      estoque: ['contagem', 'embalagens', 'deposito', 'descarte'], compras: ['pedido', 'entregas'] },
    // Funcionárias: na frente o que fazem no dia a dia; o que é da semana ou de vez em quando fica em Outras tarefas.
    'Equipe': { frente: ['checklists', 'hortifruti', 'deposito', 'recebimento', 'descarte', 'fechamento', 'outros'],
      outros: ['contagem', 'entregas', 'pendencias'] }
  };
  const tela = () => TELAS[(App.sessao() || {}).papel] || TELAS.Equipe;
  const esc = x => String(x).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  function montar() {
    const v = tela().frente, g = $('gradeInicio');
    // Número ímpar de botões: Minha rotina (ou o último) ocupa a linha toda.
    const largo = v.length % 2 ? v.includes('rotina') ? v.indexOf('rotina') : v.length - 1 : -1;
    g.innerHTML = v.map((k, i) => { const [l, t, d] = TAREFAS[k]; return `<a class="botao${i === largo ? ' largo' : ''}" href="#${k}"><span class="ico">${esc(l)}</span><span class="txt"><b>${esc(t)}</b><small>${esc(d)}</small></span></a>`; }).join('');
    g.style.setProperty('--linhas', Math.ceil(v.length / 2)); g.style.setProperty('--linhas3', Math.ceil(v.length / 3));
  }
  // Botão que junta tarefas: a escolha fica lá dentro. O "Voltar" da tarefa escolhida volta para essa lista.
  let veio = '';
  function abrirGrupo(k) {
    $('tela-' + k).innerHTML = `<div class="cab-tela"><a href="#inicio" class="voltar">◀ Voltar</a><h1>${TAREFAS[k][1]}</h1></div><div class="fi-grupo">` + tela()[k].map(x => { const [l, t, d] = TAREFAS[x];
      return `<a class="aj-item" href="#${x}"><span class="ico" aria-hidden="true">${esc(l)}</span><span><b>${esc(t)}</b><small>${esc(d)}</small></span><span class="av-ir" aria-hidden="true">▶</span></a>`; }).join('') + '</div>';
  }
  const GRUPOS = ['estoque', 'compras', 'loja', 'outros'];
  function navegar(aberta) {
    const T = tela();
    if (GRUPOS.includes(aberta)) { if (!T[aberta]) { location.replace('#inicio'); return; } veio = aberta; return abrirGrupo(aberta); }
    if (aberta === 'inicio') veio = '';
    const v = document.querySelector('#tela-' + aberta + ' > .cab-tela > a.voltar');
    if (v) v.setAttribute('href', '#' + ((T[veio] || []).includes(aberta) ? veio : 'inicio'));
  }

  // Avisos: vêm da planilha (acao=avisos) e ficam guardados para abrir sem internet.
  // Formato: [{ tipo: 'critico'|'normal', icone: '!', titulo: '...', sub: '...', gestao: true|false, ir: 'hortifruti' }]
  // Enquanto busca, mostra os que já tem (só os de hoje) com "⏳ Carregando"; depois "✓ Atualizado" ou "✕ Não atualizou".
  let vezAv = 0, situacao = '', memoria = null, buscouEm = 0;
  // "Rotinas da loja hoje" não é aviso: fica fora da conta e aparece numa linha só, embaixo, para todos. A equipe vê também o aviso de cada uma na hora de lembrar.
  let feito = null, verFeito = false;
  const filtrar = av => { const gestao = App.ehGestao(); feito = localStorage.getItem('avisosDia') === new Date().toDateString() && av.find(a => a.feito) || null; return av.filter(a => !a.feito && !(feito && gestao && a.naLinha) && (gestao ? !a.soEquipe : !a.gestao) && (!a.dono || App.ehDono())).sort((a, b) => (b.tipo === 'critico') - (a.tipo === 'critico')); };
  async function carregarAvisos() {
    const minha = ++vezAv, dia = new Date().toDateString(), quem = (App.sessao() || {}).id, daqui = localStorage.getItem('avisosDia') === dia;
    const guardados = lerGuardados(), tem = navigator.onLine && !!CONFIG.APPS_SCRIPT_URL;
    let av = memoria && memoria.quem === quem && memoria.dia === dia ? memoria.av : daqui || !tem ? guardados : [];
    situacao = tem ? 'carrega' : 'falhou'; lista = filtrar(av); desenharAvisos();
    if (!tem) return;
    let certo = false;
    try {
      await App.confirmado(); // a confirmação do PIN já traz os avisos
      const ja = App.avisosJa; App.avisosJa = null;
      const j = ja && ja.quem === quem && Date.now() - ja.em < 6e4 ? { ok: true, avisos: ja.avisos } : await App.ler('avisos');
      if (minha === vezAv && j.ok && Array.isArray(j.avisos)) {
        av = j.avisos; certo = true; buscouEm = Date.now();
        localStorage.setItem('avisos', JSON.stringify(av.filter(a => !a.dono && !a.meu))); localStorage.setItem('avisosDia', dia); // contas a pagar e depósito da pessoa não ficam guardados no celular
        if (j.semPin) av = [{ tipo: 'critico', titulo: 'Entre de novo com o seu PIN', sub: 'toque aqui para digitar', pin: true }].concat(av);
        memoria = { quem, dia, av };
      }
    } catch (e) { /* ficam os guardados */ }
    if (minha !== vezAv) return; // já há uma busca mais nova
    if (!certo && !av.length) av = guardados;
    situacao = certo ? 'ok' : 'falhou'; lista = filtrar(av); desenharAvisos();
    if (certo) atualizarLimite();
  }
  // Mantém em dia a aba "Limite do mês", que o widget lê. Em segundo plano, no máximo a cada 30 minutos; a resposta não traz valor nenhum.
  function atualizarLimite() {
    if (Date.now() - Number(localStorage.getItem('limiteEm') || 0) < 18e5) return;
    localStorage.setItem('limiteEm', Date.now());
    App.ler('limite').catch(() => localStorage.removeItem('limiteEm'));
  }
  // Voltou para o app depois de um tempo: busca de novo, para "Atualizado" ser verdade.
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !$('tela-inicio').hidden && Date.now() - buscouEm > 12e4) carregarAvisos(); });
  window.addEventListener('online', () => { if (!$('tela-inicio').hidden) carregarAvisos(); });
  // Um bloco só, com até 6 avisos à vista (urgentes primeiro). A tela inteira cabe sem rolar: ver caber(). O resto fica em "ver mais", que diz se tem urgente lá.
  let mostra = 3;
  // Aviso que só informa traz "ciente": toca, lê inteiro e tira da tela. Os outros somem quando forem resolvidos.
  let lista = [], todos = false, aberto = '';
  const chaveDe = a => a.banco ? 'banco' + a.banco.id : a.ciente ? a.ciente.join('\n') : a.aprova ? 'aprova' + a.aprova.id : a.itens ? 'itens' : a.contas ? 'contas' : a.pix ? 'pix' + a.pix.forn : '';
  const reais = v => 'R$ ' + Number(v || 0).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+,)/g, '.');
  const horaTxt = v => { const m = Math.round(v * 60); return Math.floor(m / 60) + 'h' + (m % 60 ? String(m % 60).padStart(2, '0') : ''); };
  const qt = v => Number(v).toLocaleString('pt-BR');
  const lerGuardados = () => JSON.parse(localStorage.getItem('avisos') || '[]');
  // Todos os botões sempre à vista, em qualquer tamanho de tela: se não couber, primeiro aperta as linhas, depois mostra menos avisos.
  // Com algo aberto (ver mais, um aviso, as rotinas) a pessoa pediu para ver: aí pode rolar, e nada muda de tamanho.
  // Não comparar scrollHeight com innerHeight: em tela de medida quebrada (1080 px / 2,625) o arredondamento dá 1 px de diferença
  // e o app achava que nunca cabia. A altura da página é o maior entre 100dvh (min-height) e o conteúdo: passou do mínimo, não coube.
  function coube() {
    const b = document.body, min = parseFloat(getComputedStyle(b).minHeight) || window.innerHeight;
    return b.getBoundingClientRect().height <= min + 1.5 && $('gradeInicio').getBoundingClientRect().bottom + window.scrollY <= window.innerHeight + 2;
  }
  function desenharAvisos() {
    if (todos || aberto || grupoAb || verFeito || $('tela-inicio').hidden) return pintar();
    // O quadro cresce com a quantidade: até 6 avisos, com letra maior quando sobra espaço.
    for (const [n, jeito] of [[6, 'folga'], [6, ''], [5, 'folga'], [5, ''], [4, 'folga'], [4, ''], [3, 'folga'], [3, ''], [3, 'aperto desc'], [3, 'aperto'], [2, 'aperto'], [1, 'aperto']]) {
      mostra = n; ['folga', 'aperto', 'desc'].forEach(c => $('tela-inicio').classList.toggle(c, jeito.split(' ').includes(c))); pintar();
      if (coube()) return;
    }
  }
  // Gestão: uma linha por assunto; o toque mostra os avisos dela. Assunto com um aviso só mostra o próprio aviso.
  const ASSUNTOS = { pagar: 'Pagar', compras: 'Compras e entregas', dinheiro: 'Dinheiro da loja', loja: 'Loja' };
  const assunto = a => a.pin || a.rotina ? '' : a.contas || a.pix ? 'pagar' : a.banco || a.envelope || a.aprova || a.abertos || a.ligacao ? 'dinheiro' : a.precos || ['entregas', 'pedido', 'embalagens', 'recebimento'].includes(a.ir) || /^Hortifruti aguardando/.test(a.titulo) ? 'compras' : 'loja';
  const curto = a => a.pix ? a.pix.forn : a.contas ? a.titulo.replace(/^Contas a pagar: /, '') : a.titulo.replace(/^(.*?) – pedido de .* não chegou$/, '$1 atrasado').replace(/^Conferir recebimento: /, 'conferir ').replace(/^Preço subiu.*/, 'preço subiu');
  let grupoAb = '';
  function linhas() {
    if (!App.ehDono()) return lista.map(a => ({ av: [a] }));
    const g = {}, l = [];
    lista.forEach(a => { const k = assunto(a); if (!k) return l.push({ av: [a] }); if (!g[k]) l.push(g[k] = { k, av: [] }); g[k].av.push(a); });
    // Ordem fixa: o que é urgente antes; depois Pagar, Compras e entregas, Dinheiro da loja, Loja e Minha rotina.
    const o = x => x.k ? Object.keys(ASSUNTOS).indexOf(x.k) : x.av[0].pin ? -1 : 9;
    return l.sort((a, b) => temUrg(b) - temUrg(a) || o(a) - o(b));
  }
  const temUrg = x => x.av.some(a => a.tipo === 'critico');
  let larg = 0, alt = 0;
  window.addEventListener('resize', () => { if (larg === innerWidth && alt === innerHeight) return; larg = innerWidth; alt = innerHeight; if (!$('tela-inicio').hidden) desenharAvisos(); });
  new ResizeObserver(() => { if (!$('tela-inicio').hidden) desenharAvisos(); }).observe($('barraFila')); // a faixa da fila entrou ou saiu: muda o espaço
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (!$('tela-inicio').hidden) desenharAvisos(); }); // a letra do app chega depois e muda a altura
  function umAviso(a) {
    return a.itens || a.contas || a.pix || a.precos || a.marca || a.envelope || a.banco || a.aprova || (a.ciente && App.ehGestao()) ? informa(a, lista.indexOf(a)) : `<a class="av-linha${a.tipo === 'critico' ? ' urgente' : ''}" ${a.ir ? 'href="#' + esc(a.ir) + '"' : 'role="button" tabindex="0" ' + (a.pin ? 'data-pin' : 'data-abre')}><span class="av-ico" aria-hidden="true">${a.tipo === 'critico' ? '⚠' : '•'}</span>
        <span class="txt"><b>${esc(App.trocarNomes(a.titulo))}</b><small>${esc(App.trocarNomes(a.sub))}</small></span><span class="av-ir" aria-hidden="true">${a.ir || a.pin ? '▶' : '▼'}</span></a>`;
  }
  const grupoAberto = x => grupoAb === x.k || !!aberto && x.av.some(a => chaveDe(a) === aberto);
  function umaLinha(x) {
    if (x.av.length === 1) return umAviso(x.av[0]);
    const ab = grupoAberto(x), u = temUrg(x);
    return `<a class="av-linha av-grupo${u ? ' urgente' : ''}" role="button" tabindex="0" data-grupo="${x.k}" aria-expanded="${ab}"><span class="av-ico" aria-hidden="true">${u ? '⚠' : '•'}</span><span class="txt"><b>${ASSUNTOS[x.k]}: ${x.av.length} avisos</b><small${ab ? ' hidden' : ''}>${esc(App.trocarNomes(x.av.map(curto).join(', ')))}</small></span><span class="av-ir" aria-hidden="true">${ab ? '▲' : '▼'}</span></a>` + (ab ? '<div class="av-dentro">' + x.av.map(umAviso).join('') + '</div>' : '');
  }
  function pintar() {
    const l = linhas(), urg = lista.filter(a => a.tipo === 'critico').length, ver = todos ? l.length : Math.min(mostra, l.length), resto = l.length - ver, urgResto = l.slice(ver).filter(temUrg).length;
    const st = { carrega: '⏳ Carregando…', ok: '✓ Atualizado', falhou: '✕ Não atualizou' }[situacao];
    $('avisos').innerHTML = '<div class="av-cab"><b>Avisos</b>' + (urg ? '<small class="urg">⚠ ' + urg + (urg === 1 ? ' urgente' : ' urgentes') + '</small>' : '') + '<small class="av-st ' + situacao + '" role="status">' + st + '</small></div>' +
      (lista.length ? '' : '<p class="av-vazio">' + (situacao === 'ok' ? 'Nenhum aviso agora.' : situacao === 'carrega' ? 'Buscando os avisos na planilha…' : 'Sem avisos guardados.') + '</p>') + l.slice(0, ver).map(umaLinha).join('') +
      (resto > 0 || todos && l.length > mostra ? '<button type="button" class="av-mais" aria-expanded="' + todos + '">' + (todos ? '▲ ver menos' : '▼ ver mais ' + resto + (urgResto ? ' (⚠ ' + urgResto + (urgResto === 1 ? ' urgente)' : ' urgentes)') : '')) + '</button>' : '') +
      linhaFeito() +
      (situacao === 'falhou' && navigator.onLine ? '<button type="button" class="av-mais" data-denovo>↻ Tentar de novo</button>' : '');
  }
  function linhaFeito() {
    if (!feito) return '';
    const falta = feito.feito.filter(x => !x.ok).length, atras = feito.feito.filter(x => x.atrasado).length;
    const st = x => x.ok ? '<span class="ok">✓ ' + esc(x.quem.split(' ')[0]) + (x.hora ? ', ' + x.hora : '') + (x.faltaram ? ', faltou ' + x.faltaram : '') + '</span>' : x.atrasado ? '<span class="atraso">⚠ atrasado</span>' : '<span>ainda não</span>', marcar = x => x.alerta && !x.ok ? '<button type="button" class="btn-acao" data-marca="' + esc(x.k) + '" data-nome="' + esc(x.n) + '">✓ Marcar como feito</button>' : '';
    return '<div class="av-feito' + (atras ? ' atraso' : '') + '"><button type="button" data-feito-hoje aria-expanded="' + verFeito + '"><span>' + (atras ? '⚠ ' : falta ? '' : '✓ ') + '<b>' + esc(feito.titulo) + '</b><small>' + (atras ? atras + (atras === 1 ? ' atrasada. ' : ' atrasadas. ') : '') + esc(feito.sub) + '</small></span><span class="av-ir" aria-hidden="true">' + (verFeito ? '▲' : '▼') + '</span></button>' +
      (verFeito ? '<ul>' + feito.feito.map(x => { const t = '<b>' + esc(x.n) + (x.ate ? '<small>' + (x.tarefa ? esc(x.tarefa) + ', ' : '') + 'até ' + horaTxt(x.ate) + '</small>' : '') + '</b>' + st(x); return '<li>' + (x.ir && !x.ok ? '<a href="#' + esc(x.ir) + '">' + t + '<span class="av-ir" aria-hidden="true">▶</span></a>' : t) + marcar(x) + '</li>'; }).join('') + '</ul>' + (App.ehGestao() ? '<button type="button" class="btn-acao" data-anteriores>◀ Ver dias anteriores</button>' : '') : '') + '</div>';
  }
  // Contas vencidas e de hoje, ali mesmo na tela inicial. Para marcar como paga, abre o Financeiro.
  function listaContas(a) {
    const dias = v => Math.round((Date.parse(a.hoje + 'T12:00:00Z') - Date.parse(v + 'T12:00:00Z')) / 864e5);
    return '<div class="av-contas">' + a.contas.map(c => { const n = dias(c.venc), [nome, det] = App.contas ? App.contas.nome(c) : [c.oque, ''];
      return '<div><span>' + esc(nome) + (det ? '<small>' + esc(det) + '</small>' : '') + '</span><b>' + reais(c.valor) + '<small>' + (n > 0 ? '⚠ ' + c.venc.slice(8, 10) + '/' + c.venc.slice(5, 7) + ', há ' + n + (n === 1 ? ' dia' : ' dias') : 'vence hoje') + '</small></b></div>'; }).join('') +
      '</div><div class="av-acoes"><a class="btn-acao forte" href="#' + esc(a.ir) + '">▶ Abrir Contas a pagar</a></div>';
  }
  // Preço que subiu: nome, preço e unidade como estão na nota.
  function listaPrecos(a) {
    return '<div class="av-contas">' + a.precos.map(p => '<div><span>' + esc(p.n) + '<small>' + esc(p.forn) + ', ' + p.d.slice(8, 10) + '/' + p.d.slice(5, 7) + '</small><small>Antes: ' + reais(p.de) + (p.antes ? ' (' + esc(p.antes) + ')' : '') + '</small></span><b>' +
      reais(p.para) + '<small>' + (p.un ? 'por ' + esc(p.un) : '') + '</small><small>▲ ' + p.sobe + '%</small></b></div>').join('') + '</div>';
  }
  // Envelope em dúvida: a Gestão compara com a foto, completa o lacre se faltar e marca "Conferido".
  function aprovar(a) {
    const x = a.aprova;
    return '<p class="nota">Com o envelope na mão: o lacre é o da foto? A emenda está bem fechada? O dinheiro está certo?</p><div class="av-contas"><div><span>Tem que ter no envelope<small>fechado por ' + esc(x.quem) + '</small></span><b>' + reais(x.v) + '</b></div>' + (x.lacre ? '<div><span>Lacre lido</span><b>' + esc(x.lacre) + '</b></div>' : '') + '</div>' +
      (x.lacre ? '' : '<label for="avLacre" class="rot">Número do lacre, como está na foto</label><input id="avLacre" class="campo" autocomplete="off" autocapitalize="characters" maxlength="20">') +
      '<div class="av-acoes">' + (x.foto ? '<a class="btn-acao" href="' + esc(x.foto) + '" target="_blank" rel="noopener">📷 Ver a foto</a>' : '') + '<button type="button" class="btn-acao forte" data-aprova="' + esc(x.id) + '">✓ Conferido</button></div>';
  }
  async function aprovarEnvelope(a) {
    if (marcando) return; if (!navigator.onLine) return App.toast('⚠ Precisa de internet para marcar.');
    const x = a.aprova, lacre = x.lacre || ($('avLacre').value || '').trim(); if (lacre.length < 4) { App.toast('⚠ Digite o número do lacre que está na foto.'); return $('avLacre').focus(); }
    if (!await App.confirmar('Tem certeza que conferiu este envelope?\n\nLacre ' + lacre + ', com ' + reais(x.v) + '. Ele entra na lista para depositar.', '✓ Conferido', 'Voltar')) return;
    marcando = true; let j; try { j = await App.comPin('envelopeOk', { id: x.id, lacre }); } catch (e) { return App.toast('⚠ ' + App.motivo(e) + '. Tente de novo.'); } finally { marcando = false; }
    if (!j.ok) return j.sessao ? null : App.toast('⚠ ' + (j.erro || 'Não consegui marcar.'));
    aberto = ''; const fora = l => l.filter(y => chaveDe(y) !== chaveDe(a)); lista = fora(lista); if (memoria) memoria.av = fora(memoria.av);
    App.toast('✓ Envelope conferido.'); carregarAvisos();
  }
  function informa(a, i) {
    const ab = aberto === chaveDe(a);
    return `<a class="av-linha${a.tipo === 'critico' ? ' urgente' : ''}${ab ? ' abre' : ''}" role="button" tabindex="0" data-inf="${i}" aria-expanded="${ab}"><span class="av-ico" aria-hidden="true">${a.tipo === 'critico' ? '⚠' : '•'}</span>
        <span class="txt"><b>${esc(App.trocarNomes(a.titulo))}</b><small${ab && (a.itens || a.precos) ? ' hidden' : ''}>${esc(App.trocarNomes(a.sub))}</small></span><span class="av-ir" aria-hidden="true">${ab ? '▲' : '▼'}</span></a>` +
      (ab && a.itens ? '<div class="av-itens"><div class="cab"><span>Item</span><span>Tem</span><span>Mínimo</span></div>' + a.itens.map(x => '<div><span>' + esc(App.nome(x.n)) + ' <small>' + esc(App.detalhe(x.n)) + '</small></span><b>' + (x.tem > 0 ? '▼ ' + qt(x.tem) : '✕ acabou') + '</b><span>' + qt(x.min) + '</span></div>').join('') + '</div>' : '') +
      (ab && a.contas ? listaContas(a) : '') +
      (ab && a.pix ? HortiPix.html(a.pix, a.hoje) : '') +
      (ab && a.precos ? listaPrecos(a) : '') +
      (ab && a.marca ? '<div class="av-acoes"><button type="button" class="btn-acao forte" data-marca="' + esc(a.marca) + '" data-nome="' + esc(a.titulo) + '">✓ Marcar como feito</button></div>' : '') +
      (ab && a.aprova ? aprovar(a) : '') + (ab && a.banco ? Guardado.lote(a.banco) : '') + (ab && a.abertos ? Guardado.html(a.abertos) : '') + (ab && a.envelope ? '<p class="av-env">Ao enviar para depósito, os envelopes saem desta lista. A baixa vem quando o depósito aparece no extrato do C6. Em "Estou ciente", ele volta quando completar mais R$ 1.000.</p>' : '') +
      (ab && a.ciente ? '<div class="av-acoes">' + (a.ir ? '<a class="btn-acao" href="#' + esc(a.ir) + '">▶ Ver</a>' : '') + '<button type="button" class="btn-acao forte" data-ciente="' + i + '">✓ Estou ciente</button></div>' : '');
  }
  // Alerta antigo, sem tarefa: qualquer pessoa marca, e some para todos até o próximo dia.
  let marcando = false;
  async function marcarFeito(k, nome) {
    if (marcando) return; if (!navigator.onLine) return App.toast('⚠ Precisa de internet para marcar.');
    if (!await App.confirmar('Tem certeza que já foi feito?\n\n' + nome + '\n\nFica anotado o seu nome e a hora.', '✓ Já foi feito', 'Voltar')) return;
    marcando = true; let j; try { j = await App.comPin('alertaFeito', { k }); } catch (e) { return App.toast('⚠ ' + App.motivo(e) + '. Tente de novo.'); } finally { marcando = false; }
    if (!j.ok) return j.sessao ? null : App.toast('⚠ ' + (j.erro || 'Não consegui marcar.'));
    aberto = ''; const fora = l => l.filter(x => x.marca !== k); lista = fora(lista); if (memoria) memoria.av = fora(memoria.av); localStorage.setItem('avisos', JSON.stringify(fora(lerGuardados())));
    App.toast(j.repetido ? '✓ Já estava marcado hoje.' : '✓ Marcado como feito.'); carregarAvisos();
  }
  async function marcarCiente(a) {
    if (!navigator.onLine) return App.toast('⚠ Precisa de internet para marcar.');
    if (!await App.confirmar('Tem certeza que quer tirar este aviso da sua tela?\n\n' + App.trocarNomes(a.titulo) + '\n\nFica anotado que você viu.', '✓ Estou ciente', 'Voltar')) return;
    let j; try { j = await App.comPin('ciente', { titulo: a.titulo, chaves: a.ciente }); } catch (e) { return App.toast('⚠ ' + App.motivo(e) + '. Tente de novo.'); }
    if (!j.ok) return j.sessao ? null : App.toast('⚠ ' + (j.erro || 'Não consegui marcar.'));
    const fora = l => l.filter(x => chaveDe(x) !== chaveDe(a));
    aberto = ''; lista = fora(lista); if (memoria) memoria.av = fora(memoria.av); localStorage.setItem('avisos', JSON.stringify(fora(lerGuardados())));
    desenharAvisos(); App.toast('✓ Anotado. O aviso saiu da tela.');
  }
  $('avisos').addEventListener('click', e => {
    const gr = e.target.closest('[data-grupo]'); if (gr) { const k = gr.dataset.grupo, x = linhas().find(y => y.k === k), ab = grupoAberto(x); grupoAb = ab ? '' : k; if (ab || !x.av.some(a => chaveDe(a) === aberto)) aberto = ''; return desenharAvisos(); }
    if (e.target.closest('a[href="#financeiro"]')) App.irConta = true; // aviso de conta: abre direto em Contas a pagar
    const inf = e.target.closest('[data-inf]'), ci = e.target.closest('[data-ciente]');
    if (inf) { const c = chaveDe(lista[inf.dataset.inf]); aberto = aberto === c ? '' : c; return desenharAvisos(); }
    const ap = e.target.closest('[data-aprova]'); if (ap) return aprovarEnvelope(lista.find(x => x.aprova && x.aprova.id === ap.dataset.aprova));
    if (ci) return marcarCiente(lista[ci.dataset.ciente]);
    const mf = e.target.closest('[data-marca]'); if (mf) return marcarFeito(mf.dataset.marca, mf.dataset.nome);
    if (e.target.closest('[data-anteriores]')) { App.irHistorico = true; location.hash = '#historico'; return; }
    if (e.target.closest('[data-feito-hoje]')) { verFeito = !verFeito; return desenharAvisos(); }
    if (e.target.closest('[data-denovo]')) return carregarAvisos(); if (e.target.closest('[data-pin]')) return App.sair(); if (e.target.closest('.av-mais')) { todos = !todos; desenharAvisos(); }
    const l = e.target.closest('[data-abre]'); if (l) l.classList.toggle('abre'); }); // aviso sem tela própria: mostra o texto inteiro

  function hoje() {
    const d = new Date();
    const t = d.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' }).replace('.', '');
    $('hoje').textContent = t.charAt(0).toUpperCase() + t.slice(1);
  }

  function atualizar() {
    grupoAb = '';
    montar();
    hoje(); carregarAvisos();
  }
  document.addEventListener('tela', e => { navegar(e.detail); if (e.detail === 'inicio') atualizar(); });
  // Depósito criado, cancelado ou conferido (js/guardado.js): busca de novo; o que acabou de ser criado já aparece aberto.
  document.addEventListener('depositoMudou', e => { if ($('tela-inicio').hidden) return; aberto = e.detail ? 'banco' + e.detail : ''; if (memoria) memoria.av = memoria.av.filter(a => !a.abertos && !a.banco); carregarAvisos(); });
  // Hortifruti pago (js/hortipix.js): o aviso sai na hora.
  document.addEventListener('pixPago', () => { if ($('tela-inicio').hidden) return; aberto = ''; lista = lista.filter(a => !a.pix); if (memoria) memoria.av = memoria.av.filter(a => !a.pix); carregarAvisos(); });
  // O que estava na fila chegou à planilha: os avisos podem ter mudado (ex.: caixa corrigido).
  document.addEventListener('filaEnviada', () => { if (!$('tela-inicio').hidden) carregarAvisos(); });
  hoje();
  // app.js já abriu a tela antes deste arquivo carregar: atualiza agora se a inicial estiver aberta.
  { const t = document.querySelector('.tela:not([hidden])'); if (t) navegar(t.id.slice(5)); }
  if (!$('tela-inicio').hidden) atualizar();
})();
