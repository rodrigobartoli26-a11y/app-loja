// Tela inicial: avisos no topo + botões em 3 seções (Dia a dia, Rotinas, Gestão).
// Botões "pronto: false" aparecem no lugar certo, marcados "EM BREVE", até a tela ficar pronta.
(function () {
  const $ = id => document.getElementById(id);
  const BOTOES = {
    gradeDia: [
      { l: 'C', t: 'Contagem semanal', s: 'todo domingo', h: 'contagem', pronto: true },
      { l: 'H', t: 'Hortifruti e Massas', s: 'contagem diária', h: 'hortifruti', pronto: true },
      { l: 'D', t: 'Buscar no depósito', s: 'lista do que pegar', h: 'deposito', pronto: true },
      { l: 'R', t: 'Recebimento', s: 'chegou mercadoria ou nota', h: 'recebimento', pronto: true },
      { l: 'X', t: 'Descarte', s: 'perda, peso e motivo', h: 'descarte', pronto: true },
      { l: '→', t: 'Entregas', s: 'o que vai chegar', h: 'entregas', pronto: true, equipe: true },
      { l: '!', t: 'Pendências', s: 'conserto, falta ou aviso', h: 'pendencias', pronto: true }
    ],
    gradeRotinas: [
      { l: '✓', t: 'Checklists', s: 'abrir, fechar e limpar', h: 'checklists', pronto: true },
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
  let vezAv = 0;
  async function carregarAvisos() {
    const minha = ++vezAv;
    let av = JSON.parse(localStorage.getItem('avisos') || '[]');
    if (navigator.onLine && CONFIG.APPS_SCRIPT_URL) {
      try {
        const j = await App.ler('avisos');
        if (minha === vezAv && j.ok && Array.isArray(j.avisos)) {
          av = j.avisos; localStorage.setItem('avisos', JSON.stringify(av.filter(a => !a.dono))); // contas a pagar não ficam guardadas no celular
          if (j.semPin && App.ehGestao()) av = [{ tipo: 'critico', titulo: 'Entre de novo com o seu PIN', sub: 'toque em "Trocar" para ver os avisos da Gestão', gestao: true }].concat(av);
        }
      } catch (e) { /* usa os guardados */ }
    }
    if (minha !== vezAv) return; // já há uma busca mais nova
    const gestao = App.ehGestao();
    lista = av.filter(a => (gestao || !a.gestao) && (!a.dono || App.ehDono())).sort((a, b) => (b.tipo === 'critico') - (a.tipo === 'critico'));
    desenharAvisos();
  }
  // Um bloco só: os urgentes sempre à vista, o resto em "ver mais". Cada aviso ocupa pouco espaço.
  let lista = [], todos = false;
  function desenharAvisos() {
    const urg = lista.filter(a => a.tipo === 'critico').length, ver = todos ? lista.length : Math.max(urg, Math.min(2, lista.length)), resto = lista.length - ver;
    $('avisos').innerHTML = !lista.length ? '' : '<div class="av-cab"><b>Avisos</b><small>' + (urg ? '⚠ ' + urg + (urg === 1 ? ' urgente' : ' urgentes') : 'nada urgente') + '</small></div>' + lista.slice(0, ver).map(a =>
      `<a class="av-linha${a.tipo === 'critico' ? ' urgente' : ''}" ${a.ir ? 'href="#' + esc(a.ir) + '"' : 'role="button" tabindex="0" data-abre'}><span class="av-ico" aria-hidden="true">${a.tipo === 'critico' ? '⚠' : '•'}</span>
        <span class="txt"><b>${esc(a.titulo)}</b><small>${esc(a.sub || '')}</small></span><span class="av-ir" aria-hidden="true">${a.ir ? '▶' : '▼'}</span></a>`).join('') +
      (resto > 0 || todos && lista.length > Math.max(urg, 2) ? '<button type="button" class="av-mais" aria-expanded="' + todos + '">' + (todos ? '▲ ver menos' : '▼ ver mais ' + resto) + '</button>' : '');
  }
  $('avisos').addEventListener('click', e => { if (e.target.closest('.av-mais')) { todos = !todos; desenharAvisos(); }
    const l = e.target.closest('[data-abre]'); if (l) l.classList.toggle('abre'); }); // aviso sem tela própria: mostra o texto inteiro

  function hoje() {
    const d = new Date();
    const t = d.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' }).replace('.', '');
    $('hoje').textContent = t.charAt(0).toUpperCase() + t.slice(1);
  }

  function rodape() {
    $('rodape').textContent = navigator.onLine ? '● Online • tudo salvo no celular' : '○ Sem internet • registros guardados no celular';
  }
  window.addEventListener('online', rodape); window.addEventListener('offline', rodape);

  function atualizar() {
    $('blocoGestao').hidden = !App.ehGestao();
    document.querySelectorAll('[data-equipe]').forEach(b => { b.hidden = App.ehGestao(); }); // a Gestão tem o Entregas dela, com os botões
    document.querySelectorAll('[data-dono]').forEach(b => { b.hidden = !App.ehDono(); });
    hoje(); rodape(); carregarAvisos();
  }
  document.addEventListener('tela', e => { if (e.detail === 'inicio') atualizar(); });
  // O que estava na fila chegou à planilha: os avisos podem ter mudado (ex.: caixa corrigido).
  document.addEventListener('filaEnviada', () => { if (!$('tela-inicio').hidden) carregarAvisos(); });
  montar();
  // app.js já abriu a tela antes deste arquivo carregar: atualiza agora se a inicial estiver aberta.
  if (!$('tela-inicio').hidden) atualizar();
})();
