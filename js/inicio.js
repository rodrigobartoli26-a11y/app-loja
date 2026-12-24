// Tela inicial: avisos no topo + botões em 3 seções (Dia a dia, Rotinas, Gestão).
// Botões "pronto: false" aparecem no lugar certo, marcados "EM BREVE", até a tela ficar pronta.
(function () {
  const $ = id => document.getElementById(id);
  const BOTOES = {
    gradeDia: [
      { l: 'C', t: 'Contagem semanal', s: 'todo domingo', h: 'contagem', pronto: true },
      { l: 'H', t: 'Hortifruti e Massas', s: 'contagem diária', h: 'hortifruti', pronto: true },
      { l: 'D', t: 'Buscar no depósito', s: 'lista do que pegar', h: 'deposito', pronto: true },
      { l: 'R', t: 'Recebimento', s: 'chegou mercadoria', h: 'recebimento', pronto: true },
      { l: 'X', t: 'Descarte', s: 'perda e motivo', h: 'descarte', pronto: true },
      { l: '→', t: 'Entregas', s: 'o que vai chegar', h: 'entregas', pronto: true, equipe: true },
      { l: '!', t: 'Pendências', s: 'conserto ou falta', h: 'pendencias', pronto: true }
    ],
    gradeRotinas: [
      { l: '✓', t: 'Checklists', s: 'abrir, fechar, limpar', h: 'checklists', pronto: true },
      { l: '$', t: 'Fechamento de caixa', s: 'fim do dia', h: 'fechamento', pronto: true }
    ],
    gradeGestao: [
      { l: 'P', t: 'Pedido a fornecedores', s: 'o que pedir e enviar', h: 'pedido', pronto: true },
      { l: 'E', t: 'Embalagens', s: 'contagem Caixa Mix', h: 'embalagens', pronto: true },
      { l: '→', t: 'Entregas', s: 'pedidos que vão chegar', h: 'entregas', pronto: true },
      { l: '◷', t: 'Histórico do dia', s: 'tudo que foi lançado', h: 'historico', pronto: true },
      { l: '$', t: 'Financeiro', s: 'contas, vendas, CMV', h: 'financeiro', pronto: true, dono: true },
      { l: '≡', t: 'Ajustes', s: 'senhas, produtos, metas', h: 'equipe', pronto: true, dono: true }
    ]
  };
  const esc = x => String(x).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  function montar() {
    Object.keys(BOTOES).forEach(id => {
      $(id).innerHTML = BOTOES[id].map(b => b.pronto
        ? `<a class="botao"${b.dono ? ' data-dono' : ''}${b.equipe ? ' data-equipe' : ''} href="#${b.h}"><span class="ico">${esc(b.l)}</span><span class="txt"><b>${esc(b.t)}</b><small>${esc(b.s)}</small></span></a>`
        : `<button type="button" class="botao em-breve"${b.dono ? ' data-dono' : ''} data-nome="${esc(b.t)}"><span class="ico">${esc(b.l)}</span><span class="txt"><b>${esc(b.t)}</b><small>${esc(b.s)}</small><em>EM BREVE</em></span></button>`
      ).join('');
    });
    document.querySelectorAll('.botao.em-breve').forEach(b =>
      b.onclick = () => App.toast('🛠 ' + b.dataset.nome + ': tela em construção.'));
  }

  // Avisos: vêm da planilha (acao=avisos) e ficam guardados para abrir sem internet.
  // Formato: [{ tipo: 'critico'|'normal', icone: '!', titulo: '...', sub: '...', gestao: true|false, ir: 'hortifruti' }]
  // Enquanto busca, mostra os que já tem (só os de hoje) com "⏳ Carregando"; depois "✓ Atualizado" ou "✕ Não atualizou".
  let vezAv = 0, situacao = '', memoria = null, buscouEm = 0;
  // "Feito hoje" não é aviso: fica fora da conta e aparece numa linha só, embaixo (Gestão).
  let feito = null, verFeito = false;
  const filtrar = av => { const gestao = App.ehGestao(); feito = gestao && localStorage.getItem('avisosDia') === new Date().toDateString() && av.find(a => a.feito) || null; return av.filter(a => !a.feito && !(feito && a.naLinha) && (gestao || !a.gestao) && (!a.dono || App.ehDono())).sort((a, b) => (b.tipo === 'critico') - (a.tipo === 'critico')); };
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
        localStorage.setItem('avisos', JSON.stringify(av.filter(a => !a.dono))); localStorage.setItem('avisosDia', dia); // contas a pagar não ficam guardadas no celular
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
  // Um bloco só, com até 3 avisos à vista (urgentes primeiro). A tela inteira cabe sem rolar: ver caber(). O resto fica em "ver mais", que diz se tem urgente lá.
  let mostra = 3;
  // Aviso que só informa traz "ciente": toca, lê inteiro e tira da tela. Os outros somem quando forem resolvidos.
  let lista = [], todos = false, aberto = '';
  const chaveDe = a => a.ciente ? a.ciente.join('\n') : a.itens ? 'itens' : a.contas ? 'contas' : '';
  const reais = v => 'R$ ' + Number(v || 0).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+,)/g, '.');
  const horaTxt = v => { const m = Math.round(v * 60); return Math.floor(m / 60) + 'h' + (m % 60 ? String(m % 60).padStart(2, '0') : ''); };
  const qt = v => Number(v).toLocaleString('pt-BR');
  const lerGuardados = () => JSON.parse(localStorage.getItem('avisos') || '[]');
  // Todos os botões sempre à vista, em qualquer tamanho de tela: se não couber, primeiro aperta as linhas, depois mostra menos avisos.
  // Com algo aberto (ver mais, um aviso, Feito hoje) a pessoa pediu para ver: aí pode rolar, e nada muda de tamanho.
  function desenharAvisos() {
    if (todos || aberto || verFeito || $('tela-inicio').hidden) return pintar();
    for (const [n, aperta] of [[3, false], [3, true], [2, true], [1, true]]) {
      mostra = n; $('tela-inicio').classList.toggle('aperto', aperta); pintar();
      if (document.documentElement.scrollHeight <= window.innerHeight) return;
    }
  }
  let larg = 0, alt = 0;
  window.addEventListener('resize', () => { if (larg === innerWidth && alt === innerHeight) return; larg = innerWidth; alt = innerHeight; if (!$('tela-inicio').hidden) desenharAvisos(); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (!$('tela-inicio').hidden) desenharAvisos(); }); // a letra do app chega depois e muda a altura
  function pintar() {
    const urg = lista.filter(a => a.tipo === 'critico').length, ver = todos ? lista.length : Math.min(mostra, lista.length), resto = lista.length - ver, urgResto = urg - lista.slice(0, ver).filter(a => a.tipo === 'critico').length;
    const st = { carrega: '⏳ Carregando…', ok: '✓ Atualizado', falhou: '✕ Não atualizou' }[situacao];
    $('avisos').innerHTML = '<div class="av-cab"><b>Avisos</b>' + (urg ? '<small class="urg">⚠ ' + urg + (urg === 1 ? ' urgente' : ' urgentes') + '</small>' : '') + '<small class="av-st ' + situacao + '" role="status">' + st + '</small></div>' +
      (lista.length ? '' : '<p class="av-vazio">' + (situacao === 'ok' ? 'Nenhum aviso agora.' : situacao === 'carrega' ? 'Buscando os avisos na planilha…' : 'Sem avisos guardados.') + '</p>') + lista.slice(0, ver).map((a, i) =>
      a.itens || a.contas || a.precos || a.marca || a.envelope || (a.ciente && App.ehGestao()) ? informa(a, i) : `<a class="av-linha${a.tipo === 'critico' ? ' urgente' : ''}" ${a.ir ? 'href="#' + esc(a.ir) + '"' : 'role="button" tabindex="0" ' + (a.pin ? 'data-pin' : 'data-abre')}><span class="av-ico" aria-hidden="true">${a.tipo === 'critico' ? '⚠' : '•'}</span>
        <span class="txt"><b>${esc(App.trocarNomes(a.titulo))}</b><small>${esc(App.trocarNomes(a.sub))}</small></span><span class="av-ir" aria-hidden="true">${a.ir || a.pin ? '▶' : '▼'}</span></a>`).join('') +
      (resto > 0 || todos && lista.length > mostra ? '<button type="button" class="av-mais" aria-expanded="' + todos + '">' + (todos ? '▲ ver menos' : '▼ ver mais ' + resto + (urgResto ? ' (⚠ ' + urgResto + (urgResto === 1 ? ' urgente)' : ' urgentes)') : '')) + '</button>' : '') +
      linhaFeito() +
      (situacao === 'falhou' && navigator.onLine ? '<button type="button" class="av-mais" data-denovo>↻ Tentar de novo</button>' : '');
  }
  function linhaFeito() {
    if (!feito) return '';
    const falta = feito.feito.filter(x => !x.ok).length, atras = feito.feito.filter(x => x.atrasado).length;
    const st = x => x.ok ? '<span class="ok">✓ ' + esc(x.quem.split(' ')[0]) + (x.hora ? ', ' + x.hora : '') + (x.faltaram ? ', faltou ' + x.faltaram : '') + '</span>' : x.atrasado ? '<span class="atraso">⚠ atrasado</span>' : '<span>ainda não</span>', marcar = x => x.alerta && !x.ok ? '<button type="button" class="btn-acao" data-marca="' + esc(x.k) + '" data-nome="' + esc(x.n) + '">✓ Marcar como feito</button>' : '';
    return '<div class="av-feito' + (atras ? ' atraso' : '') + '"><button type="button" data-feito-hoje aria-expanded="' + verFeito + '"><span>' + (atras ? '⚠ ' : falta ? '' : '✓ ') + '<b>' + esc(feito.titulo) + '</b>' + (atras ? ', ' + atras + (atras === 1 ? ' atrasado' : ' atrasados') : falta ? '' : ', tudo pronto') + '</span><span class="av-ir" aria-hidden="true">' + (verFeito ? '▲' : '▼') + '</span></button>' +
      (verFeito ? '<ul>' + feito.feito.map(x => '<li><b>' + esc(x.n) + (x.ate ? '<small>até ' + horaTxt(x.ate) + '</small>' : '') + '</b>' + st(x) + marcar(x) + '</li>').join('') + '</ul><button type="button" class="btn-acao" data-anteriores>◀ Ver dias anteriores</button>' : '') + '</div>';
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
  function informa(a, i) {
    const ab = aberto === chaveDe(a);
    return `<a class="av-linha${a.tipo === 'critico' ? ' urgente' : ''}${ab ? ' abre' : ''}" role="button" tabindex="0" data-inf="${i}" aria-expanded="${ab}"><span class="av-ico" aria-hidden="true">${a.tipo === 'critico' ? '⚠' : '•'}</span>
        <span class="txt"><b>${esc(App.trocarNomes(a.titulo))}</b><small${ab && (a.itens || a.precos) ? ' hidden' : ''}>${esc(App.trocarNomes(a.sub))}</small></span><span class="av-ir" aria-hidden="true">${ab ? '▲' : '▼'}</span></a>` +
      (ab && a.itens ? '<div class="av-itens"><div class="cab"><span>Item</span><span>Tem</span><span>Mínimo</span></div>' + a.itens.map(x => '<div><span>' + esc(App.nome(x.n)) + ' <small>' + esc(App.detalhe(x.n)) + '</small></span><b>' + (x.tem > 0 ? '▼ ' + qt(x.tem) : '✕ acabou') + '</b><span>' + qt(x.min) + '</span></div>').join('') + '</div>' : '') +
      (ab && a.contas ? listaContas(a) : '') +
      (ab && a.precos ? listaPrecos(a) : '') +
      (ab && a.marca ? '<div class="av-acoes"><button type="button" class="btn-acao forte" data-marca="' + esc(a.marca) + '" data-nome="' + esc(a.titulo) + '">✓ Marcar como feito</button></div>' : '') +
      (ab && a.envelope ? '<div class="av-env"><label for="avEnv">Quanto você depositou?</label><input id="avEnv" class="campo" inputmode="decimal" autocomplete="off" value="' + a.envelope.toFixed(2).replace('.', ',') + '"><button type="button" class="btn-acao forte" data-deposito="' + a.envelope + '">✓ Já depositei</button><small>Foram vários boletos? Digite a soma. Em "Estou ciente", o aviso volta quando completar mais R$ 1.000.</small></div>' : '') +
      (ab && a.ciente ? '<div class="av-acoes">' + (a.ir ? '<a class="btn-acao" href="#' + esc(a.ir) + '">▶ Ver</a>' : '') + '<button type="button" class="btn-acao' + (a.envelope ? '' : ' forte') + '" data-ciente="' + i + '">✓ Estou ciente</button></div>' : '');
  }
  // Alerta incluído pela Gestão: qualquer pessoa marca, e some para todos até o próximo dia.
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
    const inf = e.target.closest('[data-inf]'), ci = e.target.closest('[data-ciente]');
    if (inf) { const c = chaveDe(lista[inf.dataset.inf]); aberto = aberto === c ? '' : c; return desenharAvisos(); }
    if (ci) return marcarCiente(lista[ci.dataset.ciente]);
    const dp = e.target.closest('[data-deposito]'); if (dp) return App.depositeiEnvelope($('avEnv').value, +dp.dataset.deposito).then(j => { if (j) { aberto = ''; carregarAvisos(); } });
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
    $('blocoGestao').hidden = !App.ehGestao();
    document.querySelectorAll('[data-equipe]').forEach(b => { b.hidden = App.ehGestao(); }); // a Gestão tem o Entregas dela, com os botões
    document.querySelectorAll('[data-dono]').forEach(b => { b.hidden = !App.ehDono(); });
    $('tela-inicio').classList.toggle('muitos', App.ehGestao()); // a Gestão tem mais botões: só o nome
    // Número ímpar de botões: o último ocupa a linha toda.
    document.querySelectorAll('#tela-inicio .grade').forEach(g => { const v = [...g.children].filter(b => !b.hidden); [...g.children].forEach(b => b.classList.toggle('largo', v.length % 2 === 1 && b === v[v.length - 1])); g.style.setProperty('--linhas', Math.ceil(v.length / 2)); g.style.setProperty('--linhas3', Math.ceil(v.length / 3)); });
    hoje(); carregarAvisos();
  }
  document.addEventListener('tela', e => { if (e.detail === 'inicio') atualizar(); });
  // O que estava na fila chegou à planilha: os avisos podem ter mudado (ex.: caixa corrigido).
  document.addEventListener('filaEnviada', () => { if (!$('tela-inicio').hidden) carregarAvisos(); });
  montar(); hoje();
  // app.js já abriu a tela antes deste arquivo carregar: atualiza agora se a inicial estiver aberta.
  if (!$('tela-inicio').hidden) atualizar();
})();
