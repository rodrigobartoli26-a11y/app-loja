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
  let dados = null, dono = '', abertos = new Set(), pedido = 0, buscando = false, imagem = false;
  // Parte que abre e fecha: na tela começa fechada, com o resumo à direita. Na imagem (relatório) sai sempre aberta.
  const seta = k => abertos.has(k) ? '▼ ' : '▶ ', cont = (l, um, mais) => l.length + ' ' + (l.length === 1 ? um : mais);
  const dobra = (k, titulo, resumo, corpo) => corpo ? '<section class="cc-parte"><h2><button type="button" class="cx-dia" data-ab="' + k + '" aria-expanded="' + abertos.has(k) + '"><span><i aria-hidden="true">' + seta(k) + '</i>' + titulo + '</span><b>' + resumo + '</b></button></h2><div class="cc-corpo"' + (abertos.has(k) ? '' : ' hidden') + '>' + corpo + '</div></section>' : '';
  const parte = (k, titulo, resumo, corpo, nota) => !corpo ? '' : imagem ? bloco(titulo, corpo, nota) : dobra(k, titulo, resumo, corpo + (nota ? '<p class="nota">' + nota + '</p>' : ''));
  // Linha com explicação: na tela a explicação só aparece ao tocar.
  const item = (k, t, v, sub) => imagem || !sub ? lin(t, v, sub) : '<button type="button" class="cx-dia" data-ab="' + esc(k) + '" aria-expanded="' + abertos.has(k) + '"><span><i aria-hidden="true">' + seta(k) + '</i>' + t + '</span><b>' + v + '</b></button><div class="cx-det"' + (abertos.has(k) ? '' : ' hidden') + '><p class="nota">' + sub + '</p></div>';

  // Diferença contra o extrato ou o banco: uma linha por dia e forma.
  function erro(r) {
    const v = r.eExt ? r.dExt : r.eBanco ? r.dBanco : null;
    return item('e' + r.d + r.f, dm(r.d) + ' · ' + esc(r.f), v === null ? (tem(r.ext) ? cent(r.ext) : '?') : dif(v), esc([fora(r.onde), r.obs].filter(Boolean).join(' ')));
  }
  function noCaixa() {
    const R = n => dados.resumo.find(r => r.n === n) || {}, { din, resto, tot } = totais();
    const trocado = din < 0 && resto > 0 && Math.abs(tot) < -din / 2;
    return lin('Dinheiro', dif(din), 'contado ' + cent(R('Dinheiro').fech) + ', no Degust ' + cent(R('Dinheiro').degust)) + lin('Cartão e Pix', dif(resto), 'pago de verdade menos o que está no Degust') + lin('No total', dif(tot), '', 'grande') +
      (trocado ? '<p class="nota forte">⚠ Provável venda registrada em dinheiro no Degust e paga em cartão ou Pix: falta em um e sobra quase o mesmo no outro.</p>' : '');
  }
  function totais() {
    const c = n => (dados.resumo.find(r => r.n === n) || {}).dCaixa || 0, din = c('Dinheiro'), resto = c('Pix') + c('Crédito') + c('Débito');
    return { din, resto, tot: din + resto };
  }
  function doDia(l) {
    return '<p class="nota forte">' + esc(l[0].motivo || 'Falta o Degust ou o fechamento deste dia.') + '</p>' + l.map(r => lin(esc(r.f), tem(r.dCaixa) ? dif(r.dCaixa) : r.f === 'iFood' && tem(r.fech) ? (tem(r.dExt) ? dif(r.dExt) : cent(r.fech)) : 'falta dado',
      [tem(r.degust) ? 'Degust ' + cent(r.degust) : '', tem(r.fech) ? 'fechamento ' + cent(r.fech) : '', tem(r.ext) ? (EXTRATO[r.f] || 'Getnet') + ' ' + cent(r.ext) : '', tem(r.caiu) ? 'caiu ' + cent(r.caiu) : ''].filter(Boolean).join(' · ') + (fora(r.onde) || r.obs ? '. ' + esc([fora(r.onde), r.obs].filter(Boolean).join(' ')) : ''))).join('');
  }

  // Dinheiro guardado agora: o dos fechamentos menos os depósitos lançados do extrato (Envelope.gs).
  function guardado() {
    const E = dados.envelope; if (!E) return '';
    const soltos = (E.abertos || []).filter(x => !x.lote), lotes = E.lotes || [], ver = lotes.filter(l => l.alerta).length;
    return dobra('guardado', 'Dinheiro guardado', cent(E.guardado), lin('Guardado', cent(E.guardado), 'dos fechamentos desde ' + dm(E.desde) + ', menos os depósitos', 'grande') +
      E.depositos.map(x => lin('Depósito de ' + dm(x.d), cent(x.v), esc(x.quem))).join('') + '<p class="nota">O app avisa a cada R$ 1.000. O depósito entra aqui quando aparece no extrato do C6.</p>') +
      dobra('envelopes', 'Envelopes para depositar', String(soltos.length), soltos.length ? Guardado.html(E.abertos) : '') +
      dobra('lotes', 'Depósitos e comprovantes', ver ? '⚠ ' + ver + ' para conferir' : String(lotes.length), lotes.map(l => Guardado.lote(l, true)).join(''));
  }
  function desenhar() {
    $('ccRel').hidden = !dados || !dados.linhas.length;
    $('ccCorpo').innerHTML = !dados ? '' : montar();
  }
  function montar() {
    const L = dados.linhas, X = dados.extratos;
    if (!L.length) return '<p class="info">Ainda não há vendas para conferir neste mês.</p>';
    const dias = unicos(L.map(r => r.d)), ult = dias[dias.length - 1];
    const ifood = L.filter(r => r.f === 'iFood' && (r.eExt || !tem(r.fech) && r.ext)), cart = L.filter(r => r.f !== 'iFood' && (r.eExt || r.eBanco)), outros = X.filter(x => x.s === 'Diferença' && x.t !== 'Vale');
    const vales = X.filter(x => x.t === 'Vale'), rep = X.filter(x => x.t === 'Repasse iFood');
    const semCaixa = unicos(L.filter(r => r.f !== 'iFood' && (!tem(r.fech) || !tem(r.degust))).map(r => r.d)), semExt = L.filter(r => r.f !== 'Dinheiro' && tem(r.fech) && !tem(r.ext)), esperando = unicos(L.filter(r => ['Pix', 'Crédito', 'Débito'].indexOf(r.f) >= 0 && !tem(r.caiu)).map(r => r.d)), semBanco = X.filter(x => x.s === 'Falta dado');
    const falta = (t, l) => l.length ? lin(t, l.length + (l.length === 1 ? ' dia' : ' dias'), l.map(dm).join(', ')) : '';
    const estado = x => tem(x.real) && !(x.s === 'Diferença' && !x.real) ? (x.s === 'Certo' ? '✓ ' : '') + cent(x.real) : (x.s === 'Diferença' ? '✕ não achei' : x.s === 'Aguardando' ? 'a cair' : 'falta o extrato');
    const difs = l => '⚠ ' + cont(l, 'diferença', 'diferenças'), ruins = dias.filter(d => { const m = L.find(r => r.d === d).motivo; return m && m.indexOf('Caixa certo') !== 0; });
    const faltas = falta('Degust ou fechamento', semCaixa) + unicos(semExt.map(deQuem)).map(q => falta('Extrato ' + q, unicos(semExt.filter(r => deQuem(r) === q).map(r => r.d)))).join('') +
        falta('Cartão ou Pix sem o valor do banco', esperando) +
        semBanco.map((x, i) => item('s' + i, esc(x.t) + ' de ' + dm(x.d), tem(x.esp) ? cent(x.esp) : '?', esc(x.obs || x.det))).join('');
    const achou = l => { const n = l.filter(x => x.s === 'Diferença').length; return n ? '⚠ ' + n + ' com diferença' : String(l.length); };
    const nFaltas = [semCaixa, esperando].filter(l => l.length).length + unicos(semExt.map(deQuem)).length + semBanco.length;
    return (dados.erroGravar ? '<p class="aviso">Não consegui levar os dados novos para a planilha agora. O que aparece é da última vez.</p>' : '') +
      '<p class="nota">Vendas de ' + dm(dias[0]) + ' a ' + dm(ult) + ' de ' + dados.mes.slice(0, 4) + '. Sinal de menos (−) é falta e de mais (+) é sobra.' + (imagem ? '' : ' Toque em cada parte para abrir.') + '</p>' +
      parte('caixa', 'No caixa: Degust x contado', dif(totais().tot), noCaixa()) +
      parte('ifood', 'No iFood', difs(ifood), ifood.map(erro).join(''), ifood.length ? 'Fechamento comparado com o relatório do iFood (vendas sem a taxa de entrega).' : '') +
      parte('cartoes', 'Cartões, Pix e banco', difs(cart.concat(outros)), cart.map(erro).join('') + outros.map((x, i) => item('o' + i, dm(x.d) + ' · ' + esc(x.t), dif(x.dif), esc(x.obs))).join('')) +
      (ifood.length || cart.length || outros.length ? '' : '<p class="info">✓ Nenhuma diferença nos extratos que já temos.</p>') +
      parte('falta', 'Falta dado (não é erro)', nFaltas + (nFaltas === 1 ? ' item' : ' itens'), faltas) +
      (imagem ? '' : dobra('dias', 'Dia a dia no caixa', ruins.length ? '⚠ ' + cont(ruins, 'dia', 'dias') : '✓ certo', dias.map(d => {
        const l = L.filter(r => r.d === d), ab = abertos.has(d), t = l[0].total, ok = l[0].motivo.indexOf('Caixa certo') === 0, semDado = !l[0].motivo;
        return '<button type="button" class="cx-dia" data-ab="' + d + '" aria-expanded="' + ab + '"><span><i aria-hidden="true">' + seta(d) + '</i>' + dia(d) + (l[0].motivo.indexOf('Provável') === 0 ? '<small>forma trocada</small>' : '') + '</span><b>' + (semDado ? 'falta dado' : (ok ? '✓ ' : '⚠ ') + dif(t || 0)) + '</b></button>' + '<div class="cx-det"' + (ab ? '' : ' hidden') + '>' + doDia(l) + '</div>';
      }).join('') + '<p class="nota">Total do dia sem o iFood. Forma trocada: falta em uma forma de pagamento e sobra em outra. Toque no dia para ver.</p>') + guardado()) +
      parte('repasses', 'Repasses do iFood', achou(rep), rep.map((x, i) => item('r' + i, 'Dia ' + dm(x.d), estado(x), esc(x.det) + (tem(x.esp) ? ', esperado ' + cent(x.esp) : ''))).join('')) +
      parte('vales', 'Vales', achou(vales), vales.map((x, i) => item('v' + i, 'Previsto para ' + dm(x.d), estado(x), esc([x.det + '.', x.obs].filter(Boolean).join(' ')))).join('')) +
      '<p class="nota">Tudo vem da planilha Gestão do mês (abas Conferência, Conciliação e Extratos).</p>';
  }
  $('ccCorpo').addEventListener('click', e => { // só mostra ou esconde: o que está sendo preenchido dentro não se perde
    const b = e.target.closest('[data-ab]'); if (!b) return;
    const k = b.dataset.ab, abre = !abertos.has(k); if (abre) abertos.add(k); else abertos.delete(k);
    b.setAttribute('aria-expanded', abre); b.querySelector('i').textContent = seta(k); (b.closest('h2') || b).nextElementSibling.hidden = !abre;
  });
  // Na imagem vai o resumo; o dia a dia fica só na tela.
  $('ccRel').onclick = () => { const c = document.createElement('div'); imagem = true; try { c.innerHTML = montar(); } finally { imagem = false; } Relatorio.enviar('RELATÓRIO – CONFERÊNCIA', MES[+dados.mes.slice(5) - 1] + ' de ' + dados.mes.slice(0, 4), c); };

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
  document.addEventListener('depositoMudou', () => { if ($('ccCorpo').innerHTML) carregar(); });
  document.addEventListener('abaConferencia', () => { if (dados) desenhar(); carregar(); });
  document.addEventListener('tela', () => {
    pedido++; buscando = false; abertos.clear(); $('ccInfo').textContent = '';
    if (!App.ehDono() || (App.sessao() || {}).id !== dono) dados = null; // saiu ou trocou de pessoa: apaga da memória
    $('ccCorpo').innerHTML = ''; $('ccRel').hidden = true;
  });
})();
