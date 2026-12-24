// Financeiro › Conferência (só Gestão): Degust x fechamento x Getnet, C6 e iFood x banco. Quem calcula é a planilha "Gestão do mês" (Conciliacao.gs); aqui só mostra.
// Dado que falta aparece como "falta", nunca como diferença. Nada fica gravado no celular; a última leitura fica na memória enquanto a Gestão usa o app.
(function () {
  const $ = id => document.getElementById(id);
  const esc = t => String(t == null ? '' : t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const cent = v => 'R$ ' + Math.abs(v).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+,)/g, '.');
  const dif = v => Math.abs(v) < 0.005 ? cent(0) : (v < 0 ? '− ' : '+ ') + cent(v);
  const SEM = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
  const MES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const dm = s => s.slice(8, 10) + '/' + s.slice(5, 7), dia = s => SEM[new Date(s + 'T12:00:00Z').getUTCDay()] + ', ' + dm(s);
  const soma = (l, f) => l.reduce((s, x) => s + f(x), 0), tem = v => v !== null && v !== undefined;
  const lin = (t, v, sub, cls) => '<div class="linha' + (cls ? ' ' + cls : '') + '"><span>' + t + (sub ? '<small class="nota">' + sub + '</small>' : '') + '</span><b>' + v + '</b></div>';
  const bloco = (titulo, corpo, nota) => corpo ? '<h2 class="secao">' + titulo + '</h2><div class="hi-fech">' + corpo + '</div>' + (nota ? '<p class="nota">' + nota + '</p>' : '') : '';
  const EXTRATO = { Pix: 'C6', iFood: 'iFood' }, deQuem = r => EXTRATO[r.f] ? 'do ' + EXTRATO[r.f] : 'da Getnet', unicos = l => l.filter((d, i, a) => a.indexOf(d) === i);
  const fora = t => t.replace(/Caixa: R\$ [\d.,]+ a (menos|mais) que no Degust\.\s*/, ''); // a diferença do caixa já aparece em outro lugar
  let dados = null, dono = '', aberto = '', pedido = 0, buscando = false;

  // Diferença contra o extrato ou o banco: uma linha por dia e forma.
  function erro(r) {
    const v = r.eExt ? r.dExt : r.eBanco ? r.dBanco : null;
    return lin(dm(r.d) + ' · ' + esc(r.f), v === null ? (tem(r.ext) ? cent(r.ext) : '?') : dif(v), esc([fora(r.onde), r.obs].filter(Boolean).join(' ')));
  }
  function noCaixa() {
    const R = n => dados.resumo.find(r => r.n === n) || {}, din = R('Dinheiro').dCaixa || 0, resto = (R('Pix').dCaixa || 0) + (R('Crédito').dCaixa || 0) + (R('Débito').dCaixa || 0), tot = din + resto;
    const trocado = din < 0 && resto > 0 && Math.abs(tot) < -din / 2;
    return lin('Dinheiro', dif(din), 'contado ' + cent(R('Dinheiro').fech) + ', no Degust ' + cent(R('Dinheiro').degust)) + lin('Cartão e Pix', dif(resto), 'pago de verdade menos o que está no Degust') + lin('No total', dif(tot), '', 'grande') +
      (trocado ? '<p class="nota forte">⚠ Provável venda registrada em dinheiro no Degust e paga em cartão ou Pix: falta em um e sobra quase o mesmo no outro.</p>' : '');
  }
  function doDia(l) {
    return '<p class="nota forte">' + esc(l[0].motivo || 'Falta o Degust ou o fechamento deste dia.') + '</p>' + l.map(r => lin(esc(r.f), tem(r.dCaixa) ? dif(r.dCaixa) : r.f === 'iFood' && tem(r.fech) ? (tem(r.dExt) ? dif(r.dExt) : cent(r.fech)) : 'falta dado',
      [tem(r.degust) ? 'Degust ' + cent(r.degust) : '', tem(r.fech) ? 'fechamento ' + cent(r.fech) : '', tem(r.ext) ? (EXTRATO[r.f] || 'Getnet') + ' ' + cent(r.ext) : '', tem(r.caiu) ? 'caiu ' + cent(r.caiu) : ''].filter(Boolean).join(' · ') + (fora(r.onde) || r.obs ? '. ' + esc([fora(r.onde), r.obs].filter(Boolean).join(' ')) : ''))).join('');
  }

  // Dinheiro guardado agora: envelopes dos fechamentos menos o que a Gestão marcou como depositado (Envelope.gs).
  function guardado() {
    const E = dados.envelope; if (!E) return '';
    return bloco('Dinheiro guardado para depositar', lin('Guardado', cent(E.guardado), 'dos fechamentos desde ' + dm(E.desde) + ', menos os depósitos', 'grande') +
      (E.guardado > 0 ? '<div class="av-env"><label for="ccEnv">Quanto você depositou?</label><input id="ccEnv" class="campo" inputmode="decimal" autocomplete="off" value="' + E.guardado.toFixed(2).replace('.', ',') + '"><button type="button" class="btn-acao forte" data-deposito>✓ Já depositei</button></div>' : '') +
      E.depositos.map(x => lin('Depósito de ' + dm(x.d), cent(x.v), esc(x.quem) + (x.id ? ' <button type="button" class="hi-exc" data-excdep="' + esc(x.id) + '">🗑 Excluir</button>' : ''))).join(''), 'O app avisa a cada R$ 1.000. Depositou em vários boletos? Marque a soma, ou uma parte de cada vez.');
  }
  async function mudarEnvelope(e) {
    let j = null;
    if (e.target.closest('[data-deposito]')) j = await App.depositeiEnvelope($('ccEnv').value, dados.envelope.guardado);
    else {
      const id = e.target.closest('[data-excdep]').dataset.excdep, x = dados.envelope.depositos.find(y => y.id === id);
      if (!await App.confirmar('Tem certeza que quer excluir este depósito?\n\n' + dm(x.d) + ', ' + cent(x.v) + '\n\nO valor volta para os envelopes.', '🗑 Excluir', 'Voltar')) return;
      try { j = await App.comPin('envelopeDepositado', { excluir: id }); } catch (er) { return App.toast('⚠ Sem conexão. Tente de novo.'); }
      if (!j.ok) { if (!j.sessao) App.toast('⚠ ' + (j.erro || 'Não consegui excluir.')); return; } App.toast('✓ Excluído.');
    }
    if (j && j.envelope && dados) { dados.envelope = j.envelope; desenhar(); }
  }
  function desenhar() {
    $('ccRel').hidden = !dados || !dados.linhas.length;
    if (!dados) { $('ccCorpo').innerHTML = ''; return; }
    const L = dados.linhas, X = dados.extratos;
    if (!L.length) { $('ccCorpo').innerHTML = '<p class="info">Ainda não há vendas para conferir neste mês.</p>'; return; }
    const dias = unicos(L.map(r => r.d)), ult = dias[dias.length - 1];
    const ifood = L.filter(r => r.f === 'iFood' && (r.eExt || !tem(r.fech) && r.ext)), cart = L.filter(r => r.f !== 'iFood' && (r.eExt || r.eBanco)), outros = X.filter(x => x.s === 'Diferença' && x.t !== 'Vale');
    const vales = X.filter(x => x.t === 'Vale'), rep = X.filter(x => x.t === 'Repasse iFood');
    const semCaixa = unicos(L.filter(r => r.f !== 'iFood' && (!tem(r.fech) || !tem(r.degust))).map(r => r.d)), semExt = L.filter(r => r.f !== 'Dinheiro' && tem(r.fech) && !tem(r.ext)), esperando = unicos(L.filter(r => ['Pix', 'Crédito', 'Débito'].indexOf(r.f) >= 0 && !tem(r.caiu)).map(r => r.d)), semBanco = X.filter(x => x.s === 'Falta dado');
    const falta = (t, l) => l.length ? lin(t, l.length + (l.length === 1 ? ' dia' : ' dias'), l.map(dm).join(', ')) : '';
    const estado = x => tem(x.real) && !(x.s === 'Diferença' && !x.real) ? (x.s === 'Certo' ? '✓ ' : '') + cent(x.real) : (x.s === 'Diferença' ? '✕ não achei' : x.s === 'Aguardando' ? 'a cair' : 'falta o extrato');
    $('ccCorpo').innerHTML = (dados.erroGravar ? '<p class="aviso">Não consegui levar os dados novos para a planilha agora. O que aparece é da última vez.</p>' : '') +
      '<p class="nota">Vendas de ' + dm(dias[0]) + ' a ' + dm(ult) + ' de ' + dados.mes.slice(0, 4) + '. Sinal de menos (−) é falta e de mais (+) é sobra.</p>' +
      bloco('No caixa: Degust x contado', noCaixa()) +
      bloco('No iFood', ifood.map(erro).join(''), ifood.length ? 'Fechamento comparado com o relatório do iFood (vendas sem a taxa de entrega).' : '') +
      bloco('Nos cartões, no Pix e no banco', cart.map(erro).join('') + outros.map(x => lin(dm(x.d) + ' · ' + esc(x.t), dif(x.dif), esc(x.obs))).join('')) +
      (ifood.length || cart.length || outros.length ? '' : '<p class="info">✓ Nenhuma diferença nos extratos que já temos.</p>') +
      bloco('Falta dado (não é erro)', falta('Degust ou fechamento', semCaixa) + unicos(semExt.map(deQuem)).map(q => falta('Extrato ' + q, unicos(semExt.filter(r => deQuem(r) === q).map(r => r.d)))).join('') +
        falta('Cartão ou Pix sem o valor do banco', esperando) +
        semBanco.map(x => lin(esc(x.t) + ' de ' + dm(x.d), tem(x.esp) ? cent(x.esp) : '?', esc(x.obs || x.det))).join('')) +
      '<div class="cc-dias"><h2 class="secao">Dia a dia no caixa</h2><div class="hi-fech cx-lista">' + dias.map(d => {
        const l = L.filter(r => r.d === d), ab = aberto === d, t = l[0].total, ok = l[0].motivo.indexOf('Caixa certo') === 0, semDado = !l[0].motivo;
        return '<button type="button" class="cx-dia" data-d="' + d + '" aria-expanded="' + ab + '"><span>' + (ab ? '▼ ' : '▶ ') + dia(d) + (l[0].motivo.indexOf('Provável') === 0 ? '<small>forma trocada</small>' : '') + '</span><b>' + (semDado ? 'falta dado' : (ok ? '✓ ' : '⚠ ') + dif(t || 0)) + '</b></button>' + (ab ? '<div class="cx-det">' + doDia(l) + '</div>' : '');
      }).join('') + '</div><p class="nota">Total do dia sem o iFood. Forma trocada: falta em uma forma de pagamento e sobra em outra. Toque no dia para ver.</p></div>' +
      '<div class="cc-env">' + guardado() + '</div>' +
      bloco('Repasses do iFood', rep.map(x => lin('Dia ' + dm(x.d), estado(x), esc(x.det) + (tem(x.esp) ? ', esperado ' + cent(x.esp) : ''))).join('')) +
      bloco('Vales', vales.map(x => lin('Previsto para ' + dm(x.d), estado(x), esc([x.det + '.', x.obs].filter(Boolean).join(' ')))).join('')) +
      '<p class="nota">Tudo vem da planilha Gestão do mês (abas Conferência, Conciliação e Extratos).</p>';
  }
  $('ccCorpo').addEventListener('click', e => { if (e.target.closest('[data-deposito],[data-excdep]')) return mudarEnvelope(e); const b = e.target.closest('[data-d]'); if (!b) return; aberto = aberto === b.dataset.d ? '' : b.dataset.d; desenhar(); const n = $('ccCorpo').querySelector('[data-d="' + b.dataset.d + '"]'); if (n) n.focus({ preventScroll: true }); });
  // Na imagem vai o resumo; o dia a dia fica só na tela.
  $('ccRel').onclick = () => { const c = $('ccCorpo').cloneNode(true), d = c.querySelectorAll('.cc-dias, .cc-env'); d.forEach(x => x.remove()); Relatorio.enviar('RELATÓRIO – CONFERÊNCIA', MES[+dados.mes.slice(5) - 1] + ' de ' + dados.mes.slice(0, 4), c); };

  function carregar() {
    if (buscando) return;
    if (!navigator.onLine || !CONFIG.APPS_SCRIPT_URL) { $('ccInfo').textContent = '⚠ Sem internet. A conferência não fica guardada no celular.'; return; }
    const meu = ++pedido, quem = (App.sessao() || {}).id; buscando = true; $('ccInfo').textContent = dados ? '⏳ Atualizando…' : '⏳ Carregando da planilha…';
    App.ler('conciliacao').then(j => {
      if (meu !== pedido) return; buscando = false;
      if (!j.ok) throw new Error(j.erro);
      const igual = JSON.stringify(dados) === JSON.stringify(j); dados = j; dono = quem; $('ccInfo').textContent = ''; if (!igual) desenhar();
    }).catch(e => { if (meu !== pedido) return; buscando = false; $('ccInfo').textContent = '⚠ Não consegui ' + (dados ? 'atualizar' : 'carregar') + '. Motivo: ' + App.motivo(e) + '. Volte e abra de novo.'; });
  }
  document.addEventListener('abaConferencia', () => { if (dados) desenhar(); carregar(); });
  document.addEventListener('tela', () => {
    pedido++; buscando = false; aberto = ''; $('ccInfo').textContent = '';
    if (!App.ehDono() || (App.sessao() || {}).id !== dono) dados = null; // saiu ou trocou de pessoa: apaga da memória
    $('ccCorpo').innerHTML = ''; $('ccRel').hidden = true;
  });
})();
