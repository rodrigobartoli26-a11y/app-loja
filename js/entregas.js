// Tela Entregas: pedidos aguardando entrega e conferência pedido × nota. A equipe só olha; os botões, os valores e a conferência são da Gestão.
// Chegou (falta nota) / Atrasou (nova data) / Cancelado; o que faltou na nota: Vai chegar depois / Encerrar.
(function () {
  const $ = id => document.getElementById(id);
  const esc = t => String(t == null ? '' : t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const fmt = n => String(Math.round(n * 100) / 100).replace('.', ',');
  const ddmm = iso => iso ? iso.slice(8, 10) + '/' + iso.slice(5, 7) : '?';
  const dias = (a, b) => Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / 864e5);
  let dados = null, verRecebidos = false, alvo = null;
  const abertos = new Set(); // Gestão: uma linha por pedido; o toque abre os itens e os botões

  // Ovos: compra em caixa fechada (12 cartelas).
  const qtdTxt = (item, q) => { const c = (CONFIG.CAIXA_FECHADA || {})[item]; if (!c || !(q > 0)) return fmt(q); const n = q / c.cada; return fmt(n) + (n === 1 ? ' caixa' : ' caixas') + ' (' + fmt(q) + ' cartelas)'; };
  function situacao(g) {
    const st = g.itens.map(i => i.status);
    if (st.includes('Faltou')) return '⚠ chegou faltando item';
    if (st.includes('Chegou, falta nota')) return '📄 chegou, falta lançar a nota';
    if (st.includes('Aguardando entrega')) {
      const d = g.prev ? dias(g.prev, dados.hoje) : 0;
      return d > 0 ? '⚠ atrasado ' + d + ' dia' + (d > 1 ? 's' : '') : d === 0 ? '⏳ chega hoje' : '⏳ aguardando';
    }
    return '✓ recebido';
  }
  const diaSem = iso => iso ? new Date(iso + 'T12:00:00').toLocaleDateString('pt-BR', { weekday: 'long' }).replace('-feira', '') + ', ' + ddmm(iso) : 'sem data';
  const podeDesfazer = g => App.ehGestao() && g.itens.some(i => ['Chegou, falta nota', 'Recebido', 'Faltou'].includes(i.status));
  function cartao(g) {
    const gestao = App.ehGestao(), aguard = g.itens.some(i => i.status === 'Aguardando entrega');
    const itens = g.itens.map(i => i.status === 'Faltou'
      ? `<div class="ent-falta"><span>⚠ <b>${esc(App.nome(i.item))}</b> (${esc(App.detalhe(i.item))}): pediu ${qtdTxt(i.item, i.qtd)}, chegou ${i.chegou ? qtdTxt(i.item, i.chegou) : 0}</span>
         ${gestao ? `<div class="dois"><button type="button" class="btn-acao" data-a="depois" data-p="${esc(g.id)}" data-i="${esc(i.item)}">📅 Vai chegar depois</button><button type="button" class="btn-acao" data-a="encerrar" data-p="${esc(g.id)}" data-i="${esc(i.item)}">✕ Encerrar</button></div>` : ''}</div>`
      : `<li>${esc(App.nome(i.item))} <small>${esc(App.detalhe(i.item))}</small>: <b>${qtdTxt(i.item, i.qtd)}</b>${i.cru ? ' (' + i.cru + ' kg cru)' : ''}${i.status === 'Recebido' ? ' ✓' : ''}</li>`);
    return `<div class="cartao${aguard && situacao(g).startsWith('⚠') ? ' destaque' : ''}">
      <div class="cartao-topo"><b>${esc(g.forn)} – pedido de ${ddmm(g.feito)}</b><small>${gestao ? 'previsto ' + ddmm(g.prev) : 'Previsão: <b>' + diaSem(g.prev) + '</b>'} · <b>${situacao(g)}</b></small></div>
      <ul class="ent-itens">${itens.filter(x => x.startsWith('<li')).join('')}</ul>${itens.filter(x => !x.startsWith('<li')).join('')}
      ${gestao && aguard ? `<div class="acoes"><button type="button" class="btn-acao forte" data-a="chegou" data-p="${esc(g.id)}">✓ Chegou</button><button type="button" class="btn-acao" data-a="atrasou" data-p="${esc(g.id)}">📅 Atrasou</button><button type="button" class="btn-acao" data-a="cancelado" data-p="${esc(g.id)}">✕ Cancelado</button></div>
        <small class="nota">✓ Chegou = a mercadoria veio, mas falta a nota. O estoque só sobe quando a loja lança a nota no Recebimento.</small>` : ''}
      ${podeDesfazer(g) ? `<button type="button" class="btn-link" data-a="desfazer" data-p="${esc(g.id)}">↩ Desfazer chegada</button>` : ''}</div>`;
  }
  // Só para a Gestão: fornecedor, situação e quantos itens; aberto, mostra o cartão inteiro.
  const falta = prev => { const n = prev ? dias(dados.hoje, prev) : null; return n === null ? 'sem data' : n === 1 ? 'amanhã, ' + ddmm(prev) : diaSem(prev); };
  function linha(id, nome, sub, alerta, corpo) {
    const ab = abertos.has(id);
    return `<div class="en-item"><button type="button" class="aj-item sem-ico" data-ab="${esc(id)}" aria-expanded="${ab}"><span><b>${esc(nome)}</b><small${alerta ? ' class="alerta"' : ''}>${esc(sub)}</small></span><span class="av-ir" aria-hidden="true">${ab ? '▲' : '▼'}</span></button>${ab ? corpo() : ''}</div>`;
  }
  function pedidos(l) {
    if (!App.ehDono()) return l.map(cartao).join('');
    return '<div class="fi-grupo">' + l.map(g => { const s = situacao(g), n = g.itens.length; return linha('p' + g.id, g.forn, (s === '⏳ aguardando' ? falta(g.prev) : s) + ', ' + n + (n === 1 ? ' item' : ' itens'), s[0] === '⚠', () => cartao(g)); }).join('') + '</div>';
  }
  // Recebimentos que não entraram no estoque: nota sem pedido, sem nota, repetida ou com item fora do pedido.
  function conferir() {
    const l = dados.conferir || []; if (!l.length || !App.ehGestao()) return '';
    return '<h2 class="secao">Conferir antes de entrar no estoque</h2>' + l.map(x => `<div class="cartao destaque"><div class="cartao-topo"><b>⚠ ${esc(App.trocarNomes(x.porque))}</b>
        <small>${esc(x.forn || 'Sem fornecedor')}${x.valor ? ' · ' + reais(x.valor) : ''}${x.dataNota ? ' · nota de ' + ddmm(x.dataNota) : ''}<br>Lançado por ${esc(x.quem)} em ${ddmm(x.dia)} ${esc(x.hora)}</small></div>
      ${x.jaContada ? `<p class="nota forte">A nota é de antes da contagem de ${ddmm(x.contagem)}: a mercadoria já deve estar contada. Nesse caso, toque em "Só guardar a nota".</p>` : ''}
      ${x.itens.length ? `<ul class="ent-itens">${x.itens.map(i => `<li>${esc(App.nome(i.item))} <small>${esc(App.detalhe(i.item))}</small>: <b>${fmt(i.qtd)}</b></li>`).join('')}</ul>` : '<p class="nota">Nenhum item para somar no estoque.</p>'}
      ${x.arquivos.length ? `<div class="hi-links">${x.arquivos.map((u, i) => `<a href="${esc(u)}" target="_blank" rel="noopener">📷 Foto${x.arquivos.length > 1 ? ' ' + (i + 1) : ''}</a>`).join('')}</div>` : ''}
      <div class="acoes">${x.itens.length ? `<button type="button" class="btn-acao forte" data-cf="somar" data-r="${esc(x.id)}">✓ Somar no estoque</button>` : ''}<button type="button" class="btn-acao" data-cf="guardar" data-r="${esc(x.id)}">${x.tipo === 'Sem nota' ? '📄 Só guardar o registro' : '📄 Só guardar a nota'}</button><button type="button" class="btn-acao" data-cf="excluir" data-r="${esc(x.id)}">↩ Desfazer</button></div></div>`).join('') + '<h2 class="secao">Pedidos</h2>';
  }
  async function decidir(b) {
    const x = dados.conferir.find(z => z.id === b.dataset.r), a = b.dataset.cf; if (!x) return;
    const txt = { somar: 'Tem certeza que quer somar no estoque o que veio de ' + x.forn + '?', guardar: 'Tem certeza que quer guardar sem somar no estoque? Use quando a mercadoria já estava na contagem.', excluir: 'Tem certeza que quer desfazer este recebimento de ' + x.forn + '? Ele fica no histórico como desfeito.' }[a];
    if (!await App.confirmar(txt, { somar: '✓ Somar', guardar: '✓ Só guardar', excluir: '↩ Desfazer' }[a], 'Voltar')) return;
    if (a === 'excluir') await Fila.adicionar('recebimentoExcluir', { rec: x.id, motivo: 'Desfeito na conferência', quem: App.usuario() });
    else await Fila.adicionar('recebimentoConferir', { rec: x.id, decisao: a, quem: App.usuario() });
    dados.conferir = dados.conferir.filter(z => z !== x); localStorage.setItem('entDados', JSON.stringify(dados)); desenhar();
    App.toast(navigator.onLine ? '✓ Registrado.' : '✓ Guardado. Vai sozinho quando voltar a internet.');
  }
  // Carne crua e o que foi triturar: a nota já entrou, falta o Gabriel entregar. Só entra no estoque quando ele entrega.
  function comGabriel() {
    const l = dados.gabriel || []; if (!l.length) return '';
    return '<h2 class="secao">Aguardando o Gabriel entregar</h2><p class="dica">Sai daqui quando a entrega dele é lançada em Recebimento › Gabriel.</p>' + gabrielLista(l);
  }
  function gabrielLista(l) {
    const ha = x => (n => n > 0 ? 'com o Gabriel há ' + n + (n === 1 ? ' dia' : ' dias') : 'foi para ele hoje')(dias(x.d, dados.hoje || new Date().toLocaleDateString('sv-SE')));
    const inteiro = x => `<div class="cartao"><div class="cartao-topo"><b>${esc(x.forn)} – nota de ${ddmm(x.d)}</b><small>${ha(x)}</small></div>
      <ul class="ent-itens">${x.itens.map(i => `<li>${esc(App.nome(i.item))}: <b>cerca de ${fmt(i.falta)}</b> <small>${esc(App.detalhe(i.item))}${i.falta < i.qtd ? ', faltam de ' + fmt(i.qtd) : ''}</small></li>`).join('')}</ul>
      ${App.ehGestao() ? `<button type="button" class="btn-link" data-gok="${esc(x.rec)}">✓ Ele já entregou tudo</button>` : ''}</div>`;
    return App.ehDono() ? '<div class="fi-grupo">' + l.map(x => linha('g' + x.rec, x.forn + ', nota de ' + ddmm(x.d), ha(x), false, () => inteiro(x))).join('') + '</div>' : l.map(inteiro).join('');
  }
  async function gabrielOk(rec) {
    const x = dados.gabriel.find(z => z.rec === rec); if (!x) return;
    if (!await App.confirmar('Tem certeza que o Gabriel já entregou tudo?\n\n' + x.forn + ', nota de ' + ddmm(x.d) + '\n' + x.itens.map(i => '• ' + App.nome(i.item) + ': cerca de ' + fmt(i.falta)).join('\n') + '\n\nSó tira da lista. O estoque não muda.', '✓ Já entregou', 'Voltar')) return;
    await Fila.adicionar('entrega', { acao: 'gabrielOk', rec, quem: App.usuario() });
    dados.gabriel = dados.gabriel.filter(z => z !== x); localStorage.setItem('entDados', JSON.stringify(dados)); desenhar();
    App.toast(navigator.onLine ? '✓ Registrado.' : '✓ Guardado. Vai sozinho quando voltar a internet.');
  }
  function desenhar() {
    if (!dados) return;
    const ativos = dados.pedidos.filter(g => g.itens.some(i => i.status !== 'Recebido')), rec = dados.pedidos.filter(g => !ativos.includes(g));
    $('enLista').innerHTML = conferir() + (ativos.length ? pedidos(ativos) : '<p class="info">✓ Nenhum pedido a chegar.</p>') + comGabriel() +
      (rec.length ? `<button type="button" class="btn-link" id="enVerRec">${verRecebidos ? '▴ Esconder' : '▾ Ver'} recebidos (últimos 10 dias): ${rec.length}</button>` + (verRecebidos ? rec.map(cartao).join('') : '') : '');
  }
  function aplicar(d) {
    const g = dados.pedidos.find(x => x.id === d.pedido); if (!g) return;
    if (d.acao === 'desfazer') { g.itens.forEach(i => { i.status = 'Aguardando entrega'; i.chegou = null; }); g.comNota = false; return; }
    g.itens.forEach(i => {
      if (d.item && i.item !== d.item) return;
      if (d.acao === 'chegou' && i.status === 'Aguardando entrega') i.status = 'Chegou, falta nota';
      if (d.acao === 'atrasou' && i.status === 'Aguardando entrega') g.prev = d.data;
      if (d.acao === 'cancelado' && i.status === 'Aguardando entrega') i.status = 'Cancelado';
      if (d.acao === 'encerrar' && i.status === 'Faltou') i.status = 'Faltou – encerrado';
      if (d.acao === 'depois' && i.status === 'Faltou') { i.qtd = i.qtd - (i.chegou || 0); i.status = 'Aguardando entrega'; g.prev = d.data; }
    });
    g.itens = g.itens.filter(i => ['Cancelado', 'Faltou – encerrado'].indexOf(i.status) < 0);
    if (!g.itens.length) dados.pedidos = dados.pedidos.filter(x => x !== g);
  }
  async function enviar(d) {
    d.quem = App.usuario();
    await Fila.adicionar('entrega', d); aplicar(d); localStorage.setItem('entDados', JSON.stringify(dados)); desenhar();
    App.toast(navigator.onLine ? '✓ Registrado.' : '✓ Guardado. Vai sozinho quando voltar a internet.');
  }
  $('enLista').addEventListener('click', async e => {
    if (e.target.id === 'enVerRec') { verRecebidos = !verRecebidos; desenhar(); return; }
    const ab = e.target.closest('[data-ab]'); if (ab) { const k = ab.dataset.ab; if (!abertos.delete(k)) abertos.add(k); desenhar(); const f = $('enLista').querySelector(`[data-ab="${CSS.escape(k)}"]`); if (f) f.focus({ preventScroll: true }); return; }
    if (!App.ehGestao()) return;
    const gk = e.target.closest('[data-gok]'); if (gk) return gabrielOk(gk.dataset.gok);
    const cf = e.target.closest('[data-cf]'); if (cf) return decidir(cf);
    const b = e.target.closest('[data-a]'); if (!b) return;
    const d = { pedido: b.dataset.p, acao: b.dataset.a, item: b.dataset.i || '' }, g = dados.pedidos.find(x => x.id === d.pedido);
    if (d.acao === 'atrasou' || d.acao === 'depois') {
      alvo = d; $('enDataTit').textContent = (d.acao === 'depois' ? App.nome(d.item) + ' – quando chega o que faltou?' : g.forn + ' – nova previsão de entrega');
      const t = new Date(Date.now() + 864e5); $('enData').value = new Date(t - t.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
      $('enDlg').hidden = false; return;
    }
    const txt = { desfazer: 'Tem certeza que quer desfazer a chegada de ' + g.forn + ' (pedido de ' + ddmm(g.feito) + ')? O pedido volta para "aguardando".' +
        (g.comNota ? '\n\nOs itens dessa nota saem do estoque, e a nota terá que ser lançada de novo no Recebimento.' : '\n\nNada sai do estoque, porque a nota ainda não foi lançada.') +
        (g.contaLancada ? '\n\n⚠ O vencimento dessa nota já está em Contas a pagar e NÃO é apagado: tire lá se precisar.' : ''),
      chegou: 'Tem certeza que a mercadoria de ' + g.forn + ' chegou, mas a nota ainda não foi lançada? A loja recebe aviso para mandar a nota.', cancelado: 'Tem certeza que quer cancelar o pedido de ' + g.forn + ' de ' + ddmm(g.feito) + '?', encerrar: 'Tem certeza que quer encerrar ' + App.nome(d.item) + '? O que faltou não vai mais chegar.' }[d.acao];
    if (await App.confirmar(txt, { desfazer: '↩ Desfazer', chegou: '✓ Chegou', cancelado: '✕ Cancelar pedido', encerrar: '✕ Encerrar' }[d.acao], 'Voltar')) enviar(d);
  });
  $('enCancelar').onclick = () => { $('enDlg').hidden = true; alvo = null; };
  $('enOk').onclick = () => { if (!$('enData').value) return; $('enDlg').hidden = true; alvo.data = $('enData').value; enviar(alvo); alvo = null; };

  const reais = v => 'R$ ' + Number(v || 0).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+,)/g, '.');

  async function abrir() {
    const gestao = App.ehGestao();
    $('enDica').textContent = App.ehDono() ? 'Toque no pedido para ver os itens e os botões.' : gestao ? 'Pedidos feitos que ainda não chegaram e o que veio faltando na nota.' : 'O que a loja pediu e ainda vai chegar. É só para olhar: quando chegar, lance no Recebimento.';
    dados = JSON.parse(localStorage.getItem('entDados') || 'null'); desenhar();
    if (!dados) $('enLista').innerHTML = navigator.onLine ? '' : '<p class="info">⚠ Sem internet. Abra com internet uma vez para ver as entregas.</p>';
    // Com envio pendente, a planilha ainda está atrasada: mostra o que está no celular.
    if (navigator.onLine && CONFIG.APPS_SCRIPT_URL && !(dados && await Fila.pendente(['entrega', 'pedidoFeito', 'recebimento', 'recebimentoConferir', 'recebimentoExcluir']))) {
      try {
        const era = localStorage.getItem('entDados'), j = await App.ler('entregas', null, !!dados); if (!j.ok) throw new Error(j.erro);
        if (dados) await App.semDigitar('entregas');
        if (localStorage.getItem('entDados') !== era) return; // mexeu enquanto isso: essa lista já ficou velha
        if (!gestao) j.conferir = []; const novo = JSON.stringify(j); if (novo === era) return;
        dados = j; localStorage.setItem('entDados', novo); desenhar();
      } catch (err) { if (!dados) $('enLista').innerHTML = '<p class="info">⚠ Não consegui carregar. Motivo: ' + esc(App.motivo(err)) + '.</p>'; }
    }
  }
  document.addEventListener('tela', e => { if (e.detail === 'entregas') abrir(); });
  if (!$('tela-entregas').hidden) abrir(); // página atualizada já nesta tela
})();
