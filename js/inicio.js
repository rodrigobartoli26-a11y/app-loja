// Tela inicial: botões grandes em cima e avisos em cartões escuros embaixo, com a cor só na faixa, no ícone e no "⚠ Urgente" (escolhido pelo Rodrigo em 27/12). Funções parecidas ficam num botão só (Estoque, Compras e entregas, Outras tarefas).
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
    'Gestão': { frente: ['financeiro', 'rotina', 'compras', 'loja', 'pendencias'], // Ajustes fica no topo (btnAjustes)
      loja: ['hortifruti', 'contagem', 'embalagens', 'deposito', 'descarte', 'checklists', 'fechamento', 'historico'], compras: ['pedido', 'recebimento', 'entregas'] },
    'Supervisora': { frente: ['checklists', 'hortifruti', 'recebimento', 'fechamento', 'estoque', 'compras', 'pendencias', 'historico'],
      estoque: ['contagem', 'embalagens', 'deposito', 'descarte'], compras: ['pedido', 'entregas'] },
    // Funcionárias: na frente o que fazem no dia a dia; o que é da semana ou de vez em quando fica em Outras tarefas.
    'Equipe': { frente: ['checklists', 'hortifruti', 'recebimento', 'deposito', 'descarte', 'fechamento', 'outros'],
      outros: ['contagem', 'entregas', 'pendencias'] }
  };
  // Ícones em traço, na cor do texto.
  const DES = {
    dinheiro: '<rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="12" cy="12" r="2.6"/><path d="M6.5 12h.01M17.5 12h.01"/>',
    prancheta: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V3h6v1M8.500 13l2.400 2.400 4.600-5"/>',
    caminhao: '<path d="M2.500 6h11v10h-11zM13.500 9.500h4l3.500 3.500v3h-7.500z"/><circle cx="7" cy="17.500" r="1.900"/><circle cx="17" cy="17.500" r="1.900"/>',
    loja: '<path d="M4 10v10h16V10M3 10l2-6h14l2 6zM10 20v-6h4v6"/>',
    chave: '<path d="M14.500 6.500a4 4 0 0 1 5-2l-2.600 2.600 1.900 1.900 2.600-2.600a4 4 0 0 1-5.400 5L8 19.500a2 2 0 0 1-3-3l8.200-8a4 4 0 0 1 1.300-2z"/>',
    lista: '<path d="M9 6h11M9 12h11M9 18h11M4.500 6h.01M4.500 12h.01M4.500 18h.01"/>',
    caixa: '<path d="M12 3l8.500 4.500v9L12 21l-8.500-4.500v-9zM3.500 7.500L12 12l8.500-4.500M12 12v9"/>',
    folha: '<path d="M5 19C4 10 10 4 20 4c0 10-6 16-15 15zM5 19l8-8"/>',
    foto: '<path d="M4 7h3.500L9 5h6l1.500 2H20a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1z"/><circle cx="12" cy="13" r="3.500"/>',
    lixo: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"/>',
    relogio: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.500 2"/>',
    mais: '<circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/>',
    carrinho: '<path d="M3 4h2.500l2.500 11h10l2-8H6.500"/><circle cx="9.500" cy="19" r="1.500"/><circle cx="16.500" cy="19" r="1.500"/>'
  };
  const DE_TAREFA = { financeiro: 'dinheiro', fechamento: 'dinheiro', banco: 'dinheiro', rotina: 'prancheta', checklists: 'prancheta', compras: 'carrinho', pedido: 'carrinho', entregas: 'caminhao', recebimento: 'foto', loja: 'loja', estoque: 'caixa', deposito: 'caixa', embalagens: 'caixa', contagem: 'caixa', hortifruti: 'folha', descarte: 'lixo', pendencias: 'chave', historico: 'relogio', outros: 'mais' };
  const desenho = k => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (DES[DE_TAREFA[k]] || DES.lista) + '</svg>';
  const tela = () => TELAS[(App.sessao() || {}).papel] || TELAS.Equipe;
  const esc = x => String(x).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  function montar() {
    // O primeiro é o destaque amarelo. Os outros ficam todos do mesmo tamanho, sem buraco no fim: 6 = duas linhas de três; 4 = duas de dois;
    // 7 = três por linha, com o destaque ocupando dois lugares.
    const T = tela(), n = T.frente.length - 1;
    $('gradeInicio').className = 'grade' + (n % 3 === 1 && n !== 4 ? '' : ' inteiro') + (n === 4 ? ' dois' : '');
    $('gradeInicio').innerHTML = T.frente.map((k, i) => `<a class="botao${i ? '' : ' destaque'}" href="#${k}">${desenho(k === 'compras' && App.ehDono() ? 'entregas' : k)}<b>${esc(TAREFAS[k][1])}</b></a>`).join('');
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
  // Depois de buscar: "✓ Atualizado" ou "✕ Não atualizou".
  let vezAv = 0, situacao = '', memoria = null, buscouEm = 0;
  // Ordem (Rodrigo, 27/12): rotina atrasada, estoque crítico, os outros urgentes e, por fim, o que ainda está no prazo.
  // A lista "Rotinas da loja hoje" (a.feito) não aparece mais aqui: a Gestão e a Supervisora veem no Histórico do dia. Cada rotina tem o próprio aviso (a.naLinha), que só vale no dia.
  // "Estou ciente" e "Marcar como feito": o aviso sai na hora e a planilha é avisada por trás. Se ela recusar, ele volta.
  const tirados = new Set(), marcaDe = a => new Date().toDateString() + (a.marca || (a.ciente || []).join('\n') || '-');
  function tirar(a, acao, dados, certo) {
    const k = marcaDe(a), fora = l => l.filter(x => marcaDe(x) !== k), voltar = m => { tirados.delete(k); App.toast('⚠ ' + m); carregarAvisos(true); };
    tirados.add(k); aberto = ''; lista = fora(lista); if (memoria) memoria.av = fora(memoria.av); localStorage.setItem('avisos', JSON.stringify(fora(lerGuardados())));
    desenharAvisos(); App.toast(certo);
    App.comPin(acao, dados).then(j => { if (!j.ok && !j.sessao) voltar(j.erro || 'Não consegui marcar.'); }, e => voltar(App.motivo(e) + '. O aviso voltou para a tela. Tente de novo.'));
  }
  const peso = a => a.pin ? 0 : a.tipo !== 'critico' ? 4 : a.naLinha || a.ir === 'fechamento' ? 1 : a.itens ? 2 : 3;
  const filtrar = av => { const gestao = App.ehGestao(), deHoje = localStorage.getItem('avisosDia') === new Date().toDateString(); return av.filter(a => !a.feito && (deHoje || !a.naLinha) && (gestao ? !a.soEquipe : !a.gestao) && (!a.dono || App.ehDono()) && !tirados.has(marcaDe(a))).sort((a, b) => peso(a) - peso(b)); };
  // Abrindo o app: a logo segura até os avisos chegarem. Depois, aparecem os que já tem e a atualização vai por trás, sem mostrar nada.
  // Círculo só quando não há nenhum aviso de hoje para mostrar; passou de 5 segundos: mostra os antigos embaixo dele.
  let velhos = false, esperaVelhos, jaAbriu = '';
  async function carregarAvisos(porTras) {
    const minha = ++vezAv, dia = new Date().toDateString(), quem = (App.sessao() || {}).id, daqui = localStorage.getItem('avisosDia') === dia;
    const guardados = lerGuardados(), tem = navigator.onLine && !!CONFIG.APPS_SCRIPT_URL;
    let av = memoria && memoria.quem === quem && memoria.dia === dia ? memoria.av : daqui || !tem ? guardados : [];
    const minhas = memoria && memoria.quem === quem && memoria.dia === dia, salvou = Carrega.salvando(), primeira = !minhas && !porTras && jaAbriu !== quem, gira = !salvou && !porTras && !minhas;
    if (primeira) jaAbriu = quem; // a logo é uma vez só por entrada; se a pessoa já passou dela, os avisos giram no lugar deles
    const solta = tem && (salvou || primeira) ? Carrega.abrir('Atualizando os avisos', { modo: salvou ? 'cartao' : 'logo', sempre: true }) : () => {};
    situacao = !tem ? 'falhou' : gira || !situacao ? 'carrega' : minhas && Date.now() - buscouEm > 12e4 ? 'velho' : situacao; lista = filtrar(av);
    if (situacao === 'carrega') { velhos = false; clearTimeout(esperaVelhos); esperaVelhos = setTimeout(() => { velhos = true; if (situacao === 'carrega') desenharAvisos(); }, 5000); }
    desenharAvisos();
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
    solta(); if (minha !== vezAv) return; // já há uma busca mais nova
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
  window.addEventListener('online', () => { if (!$('tela-inicio').hidden) carregarAvisos(true); });
  // Um cartão por aviso, até 6 à vista (urgentes primeiro). A tela inteira cabe sem rolar: ver coube(). O resto fica em "Ver todos", que diz se tem urgente lá.
  let mostra = 3;
  // Aviso que só informa traz "ciente": toca, lê inteiro e tira da tela. Os outros somem quando forem resolvidos.
  let lista = [], todos = false, aberto = '';
  const chaveDe = a => a.banco ? 'banco' + a.banco.id : a.ciente ? a.ciente.join('\n') : a.aprova ? 'aprova' + a.aprova.id : a.itens ? 'itens' : a.contas ? 'contas' : a.pix ? 'pix' + a.pix.forn : '';
  const reais = v => 'R$ ' + Number(v || 0).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+,)/g, '.');
  const qt = v => Number(v).toLocaleString('pt-BR');
  const lerGuardados = () => JSON.parse(localStorage.getItem('avisos') || '[]');
  // Botões e avisos cabem sem rolar, em qualquer tamanho de tela: se não couber, primeiro diminui os botões e os cartões, depois mostra menos avisos.
  // Com algo aberto (ver todos, um aviso) a pessoa pediu para ver: aí pode rolar, e nada muda de tamanho.
  // Não comparar scrollHeight com innerHeight: em tela de medida quebrada (1080 px / 2,625) o arredondamento dá 1 px de diferença
  // e o app achava que nunca cabia. A altura da página é o maior entre 100dvh (min-height) e o conteúdo: passou do mínimo, não coube.
  function coube() {
    const b = document.body, min = parseFloat(getComputedStyle(b).minHeight) || window.innerHeight;
    return b.getBoundingClientRect().height <= min + 1.5 && $('avisos').getBoundingClientRect().bottom + window.scrollY <= window.innerHeight + 2;
  }
  function desenharAvisos() {
    if (todos || aberto || grupoAb || $('tela-inicio').hidden) return pintar();
    // O quadro cresce com a quantidade: até 6 avisos, com letra maior quando sobra espaço.
    for (const [n, jeito] of [[6, 'folga'], [6, ''], [5, 'folga'], [5, ''], [4, 'folga'], [4, ''], [3, 'folga'], [3, ''], [4, 'aperto'], [3, 'aperto'], [2, 'aperto'], [1, 'aperto']]) {
      mostra = n; ['folga', 'aperto'].forEach(c => $('tela-inicio').classList.toggle(c, jeito === c)); pintar();
      if (coube()) return;
    }
  }
  // Gestão: uma linha por assunto; o toque mostra os avisos dela. Assunto com um aviso só mostra o próprio aviso.
  const ASSUNTOS = { pagar: 'Pagar', compras: 'Compras e entregas', dinheiro: 'Dinheiro da loja', loja: 'Loja' }, DO_ASSUNTO = { pagar: 'financeiro', compras: 'entregas', dinheiro: 'financeiro', loja: 'loja' };
  const assunto = a => a.pin || a.rotina || a.itens ? '' : a.contas || a.pix ? 'pagar' : a.banco || a.envelope || a.aprova || a.abertos || a.ligacao ? 'dinheiro' : a.precos || ['entregas', 'pedido', 'embalagens', 'recebimento'].includes(a.ir) || /^Hortifruti aguardando/.test(a.titulo) ? 'compras' : 'loja';
  const curto = a => a.pix ? a.pix.forn : a.contas ? a.titulo.replace(/^Contas a pagar: /, '') : a.titulo.replace(/^(.*?) – pedido de .* não chegou$/, '$1 atrasado').replace(/^Conferir recebimento: /, 'conferir ').replace(/^Preço subiu.*/, 'preço subiu');
  let grupoAb = '';
  function linhas() {
    if (!App.ehDono()) return lista.map(a => ({ av: [a] }));
    const g = {}, l = [];
    lista.forEach(a => { const k = assunto(a); if (!k) return l.push({ av: [a] }); if (!g[k]) l.push(g[k] = { k, av: [] }); g[k].av.push(a); });
    // Mesma ordem de peso(); no empate, Pagar, Compras e entregas, Dinheiro da loja, Loja e Minha rotina. O estoque crítico fica sempre sozinho, para não se esconder num assunto.
    const o = x => x.k ? Object.keys(ASSUNTOS).indexOf(x.k) : 9, p = x => Math.min(...x.av.map(peso));
    return l.sort((a, b) => p(a) - p(b) || o(a) - o(b));
  }
  const temUrg = x => x.av.some(a => a.tipo === 'critico');
  let larg = 0, alt = 0;
  window.addEventListener('resize', () => { if (larg === innerWidth && alt === innerHeight) return; larg = innerWidth; alt = innerHeight; if (!$('tela-inicio').hidden) desenharAvisos(); });
  new ResizeObserver(() => { if (!$('tela-inicio').hidden) desenharAvisos(); }).observe($('barraFila')); // a faixa da fila entrou ou saiu: muda o espaço
  // A letra do app chega depois (às vezes em partes) e muda a altura.
  if (document.fonts && document.fonts.ready) { const medir = () => { if (!$('tela-inicio').hidden) desenharAvisos(); }; document.fonts.ready.then(medir); document.fonts.addEventListener('loadingdone', medir); }
  // k = desenho do cartão. Sem k: aviso dentro de um assunto aberto, em linha simples.
  const iconeDe = a => a.itens ? 'estoque' : a.contas || a.pix || a.banco || a.envelope || a.aprova || a.abertos ? 'financeiro' : a.precos ? 'compras' : a.rotina ? 'rotina' : a.ir;
  const pontaE = k => '<span class="av-ico" aria-hidden="true">' + (k !== undefined ? desenho(k) : '•') + '</span>';
  // Uma seta só, à direita; vira para baixo quando o aviso está aberto (css, aria-expanded).
  const SETA = '<span class="av-ir" aria-hidden="true"><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5.500 2.500L11 8l-5.500 5.500"/></svg></span>';
  // Linha de baixo do aviso. "⚠ Urgente" vem sempre no começo dela, igual em todos. Aberto, os detalhes já estão embaixo: fica só o "⚠ Urgente".
  const embaixo = (urg, txt, some) => '<small' + (some && !urg ? ' hidden' : '') + '>' + (urg ? '<em>⚠ Urgente</em>' + (some || !txt ? '' : ' · ') : '') + (some ? '' : esc(App.trocarNomes(txt || ''))) + '</small>';
  const cartao = (av, html) => '<div class="av-cx' + (av.some(a => a.tipo === 'critico') ? ' urgente' : '') + '">' + html + '</div>';
  function umAviso(a, k) {
    const u = a.tipo === 'critico';
    return a.itens || a.contas || a.pix || a.precos || a.marca || a.envelope || a.banco || a.aprova || (a.ciente && App.ehGestao()) ? informa(a, lista.indexOf(a), k) : `<a class="av-linha${u ? ' urgente' : ''}" ${a.ir ? 'href="#' + esc(a.ir) + '"' : 'role="button" tabindex="0" ' + (a.pin ? 'data-pin' : 'data-abre')}>${pontaE(k)}
        <span class="txt"><b>${esc(App.trocarNomes(a.titulo))}</b>${embaixo(u, a.sub)}</span>${SETA}</a>`;
  }
  const grupoAberto = x => grupoAb === x.k || !!aberto && x.av.some(a => chaveDe(a) === aberto);
  function umaLinha(x) {
    if (x.av.length === 1) return cartao(x.av, umAviso(x.av[0], iconeDe(x.av[0]) || ''));
    const ab = grupoAberto(x), u = temUrg(x);
    return cartao(x.av, `<a class="av-linha av-grupo${u ? ' urgente' : ''}" role="button" tabindex="0" data-grupo="${x.k}" aria-expanded="${ab}">${pontaE(DO_ASSUNTO[x.k])}<span class="txt"><b>${ASSUNTOS[x.k]}: ${x.av.length} avisos</b>${embaixo(u, x.av.map(curto).join(', '), ab)}</span>${SETA}</a>` + (ab ? '<div class="av-dentro">' + x.av.map(a => umAviso(a)).join('') + '</div>' : ''));
  }
  function pintar() {
    const gira = situacao === 'carrega', l = gira && !velhos ? [] : linhas(), ver = todos ? l.length : Math.min(mostra, l.length), resto = l.length - ver, urgResto = l.slice(ver).filter(temUrg).length;
    const st = { carrega: '', velho: '', ok: '✓ Atualizado', falhou: '✕ Não atualizou' }[situacao];
    $('avisos').innerHTML = '<div class="av-cab"><b>Avisos</b>' + (l.length ? '<span class="av-n">' + lista.length + '</span>' : '') + '<small class="av-st ' + situacao + '" role="status">' + st + '</small></div>' +
      (gira ? '<p class="av-busca"><i class="roda" aria-hidden="true"></i>Buscando os avisos</p>' : lista.length ? '' : '<p class="av-vazio">' + (situacao === 'ok' ? 'Nenhum aviso agora.' : 'Sem avisos guardados.') + '</p>') + l.slice(0, ver).map(umaLinha).join('') +
      (resto > 0 || todos && l.length > mostra ? '<button type="button" class="av-mais" aria-expanded="' + todos + '">' + (todos ? '▲ Ver menos' : 'Ver todos os ' + lista.length + ' avisos' + (urgResto ? ' (⚠ mais ' + urgResto + (urgResto === 1 ? ' urgente)' : ' urgentes)') : '')) + '</button>' : '') +
      (situacao === 'falhou' && navigator.onLine ? '<button type="button" class="av-mais" data-denovo>↻ Tentar de novo</button>' : '');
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
    App.toast('✓ Envelope conferido.'); desenharAvisos(); carregarAvisos(true);
  }
  function informa(a, i, k) {
    const ab = aberto === chaveDe(a), u = a.tipo === 'critico';
    return `<a class="av-linha${a.tipo === 'critico' ? ' urgente' : ''}${ab ? ' abre' : ''}${a.itens ? ' nomes' : ''}" role="button" tabindex="0" data-inf="${i}" aria-expanded="${ab}">${pontaE(k)}
        <span class="txt"><b>${esc(App.trocarNomes(a.titulo))}</b>${embaixo(u, a.sub, ab && (a.itens || a.precos))}</span>${SETA}</a>` +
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
    tirar({ marca: k }, 'alertaFeito', { k }, '✓ Marcado como feito.');
  }
  async function marcarCiente(a) {
    if (!navigator.onLine) return App.toast('⚠ Precisa de internet para marcar.');
    if (!await App.confirmar('Tem certeza que quer tirar este aviso da sua tela?\n\n' + App.trocarNomes(a.titulo) + '\n\nFica anotado que você viu.', '✓ Estou ciente', 'Voltar')) return;
    tirar(a, 'ciente', { titulo: a.titulo, chaves: a.ciente }, '✓ Anotado. O aviso saiu da tela.');
  }
  $('avisos').addEventListener('click', e => {
    const gr = e.target.closest('[data-grupo]'); if (gr) { const k = gr.dataset.grupo, x = linhas().find(y => y.k === k), ab = grupoAberto(x); grupoAb = ab ? '' : k; if (ab || !x.av.some(a => chaveDe(a) === aberto)) aberto = ''; return desenharAvisos(); }
    if (e.target.closest('a[href="#financeiro"]')) App.irConta = true; // aviso de conta: abre direto em Contas a pagar
    const inf = e.target.closest('[data-inf]'), ci = e.target.closest('[data-ciente]');
    if (inf) { const c = chaveDe(lista[inf.dataset.inf]); aberto = aberto === c ? '' : c; return desenharAvisos(); }
    const ap = e.target.closest('[data-aprova]'); if (ap) return aprovarEnvelope(lista.find(x => x.aprova && x.aprova.id === ap.dataset.aprova));
    if (ci) return marcarCiente(lista[ci.dataset.ciente]);
    const mf = e.target.closest('[data-marca]'); if (mf) return marcarFeito(mf.dataset.marca, mf.dataset.nome);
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
  document.addEventListener('filaEnviada', () => { if (!$('tela-inicio').hidden) carregarAvisos(true); });
  hoje();
  // app.js já abriu a tela antes deste arquivo carregar: atualiza agora se a inicial estiver aberta.
  { const t = document.querySelector('.tela:not([hidden])'); if (t) navegar(t.id.slice(5)); }
  if (!$('tela-inicio').hidden) atualizar();
})();
