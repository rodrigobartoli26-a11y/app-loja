// Financeiro › Resultado do mês › Relatório (só Gestão): o fechamento do mês num lugar só, com o que falta e o plano de ação. Quem calcula é RelatorioMes.gs; aqui só mostra.
// Abre no último mês que acabou. Nada fica gravado no celular; a última leitura fica na memória enquanto a Gestão usa o app.
(function () {
  const $ = id => document.getElementById(id);
  const esc = t => String(t == null ? '' : t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const reais = v => (v < 0 ? '-' : '') + 'R$ ' + Math.abs(Math.round(v)).toString().replace(/\B(?=(\d{3})+$)/g, '.');
  const num = v => (Math.round(v * 10) / 10).toString().replace('.', ','), pct = v => (Math.round(v * 1000) / 10).toFixed(1).replace('.', ',') + '%';
  const MES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const dm = s => s.slice(8, 10) + '/' + s.slice(5, 7), nomeMes = m => MES[+m.slice(5) - 1] + ' de ' + m.slice(0, 4), cat = c => (c.charAt(0).toUpperCase() + c.slice(1).toLowerCase()).replace(/\bcmv\b/i, 'CMV').replace('ifood', 'iFood').replace('Simples nacional', 'Simples Nacional');
  const lin = (t, v, sub, cls) => '<div class="linha' + (cls ? ' ' + cls : '') + '"><span>' + t + (sub ? '<small class="nota">' + sub + '</small>' : '') + '</span><b>' + v + '</b></div>';
  let dados = null, meses = {}, dono = '', pedido = 0, postas = new Set(), ocupado = false;

  function resumo(R) {
    if (!R) return '';
    const a = R.ant, dif = a && a.v ? R.venda / a.v - 1 : 0;
    return '<div class="hi-fech"><div class="rs-topo"><div><small>Resultado, antes do pró-labore</small><strong class="' + (R.res < 0 ? 'ruim' : 'bom') + '">' + (R.res < 0 ? '✕ Faltou ' : '✓ Sobrou ') + reais(Math.abs(R.res)) + '</strong></div></div>' +
      lin('Vendas', reais(R.venda), a ? (dif < 0 ? '▼ ' : '▲ ') + pct(Math.abs(dif)) + (dif < 0 ? ' abaixo' : ' acima') + ' de ' + MES[+a.mes.slice(5) - 1] : '') +
      lin('CMV real', (R.cmv > R.meta ? '✕ ' : '✓ ') + pct(R.cmv), 'meta ' + pct(R.meta) + ', contagem de ' + dm(R.cmvAte), R.cmv > R.meta ? 'ruim' : 'bom') + '</div>';
  }
  function plano(l) {
    if (!l.length) return '<h2 class="secao">Plano de ação sugerido</h2><p class="info">✓ Nada passou dos limites neste mês.</p>';
    return '<h2 class="secao">Plano de ação sugerido</h2>' + l.map((x, i) => '<div class="hi-fech rm-acao">' + lin((i + 1) + '. ' + esc(x.t), x.v ? reais(x.v) : '', '', 'forte') + '<p class="nota">' + esc(x.p) + '</p><p class="nota forte">Como: ' + esc(x.c) + '</p>' +
      '<button type="button" class="btn-acao" data-acao="' + i + '"' + (postas.has(dados.mes + x.l) ? ' disabled>✓ Na sua rotina' : '>+ Pôr na minha rotina') + '</button></div>').join('') + '<p class="nota">O valor é o tamanho da diferença no mês, não uma economia garantida. Os itens se cruzam, então não some.</p>';
  }
  function montar() {
    const D = dados, V = D.vendas, I = D.ingredientes, C = D.caixa, f = D.falta || [];
    const passou = (D.compras || []).filter(c => c.v > c.meta).length, acima = I ? I.itens.filter(x => x.v > 0).reduce((s, x) => s + x.v, 0) : 0;
    return (D.guardado ? '<p class="nota">Mês fechado. Números guardados em ' + dm(D.guardado) + '.</p>' : '') +
      (f.length ? Dobra.html('rmFalta', '⚠ Prévia: o que falta', f.length, f.map(x => lin(esc(x.t), '', esc(x.o))).join(''), 'rs-alerta') : '<p class="rs-frase bom">✓ Mês completo</p>') +
      resumo(D.resumo) + plano(D.plano || []) +
      '<h2 class="secao">Detalhes</h2>' +
      (V ? Dobra.html('rmVendas', 'Vendas no balcão', reais(V.v), lin('Notas', V.n, 'média de ' + reais(V.media) + ' cada') + lin('Das 16h às 21h', pct(V.pico), 'das notas') + lin('Das 11h às 14h', pct(V.almoco), 'das notas') + (V.canc ? lin('Canceladas', V.canc.n, reais(V.canc.v)) : '') +
        '<p class="nota forte cc-sub">Mais vendidos</p>' + V.produtos.map(p => lin(esc(p.n), p.q, reais(p.v))).join('') + '<p class="nota">Das notas da Linx, sem iFood e sem as canceladas.</p>') : '') +
      (I ? Dobra.html('rmIng', 'Ingredientes: usado x vendido', acima > 0 ? '+ ' + reais(acima) : '✓', I.itens.slice().sort((a, b) => b.v - a.v).map(x => lin(esc(x.n), (x.v > 0 ? '+ ' : '− ') + reais(Math.abs(x.v)), 'usou ' + num(x.usou) + ' ' + esc(x.un) + ', as vendas pediam ' + num(x.pedia))).join('') +
        '<p class="nota">De ' + dm(I.de) + ' a ' + dm(I.ate) + '. iFood estimado. Lanche da equipe, perdas e erro de contagem não estão descontados.</p>', acima > 0 ? 'rs-alerta' : '') : '') +
      (D.compras && D.compras.length ? Dobra.html('rmComp', 'Compras x meta', passou ? '✕ ' + passou + (passou === 1 ? ' passou' : ' passaram') : '✓ dentro', D.compras.slice().sort((a, b) => b.meta - a.meta).map(c => lin(cat(esc(c.c)), (c.v > c.meta ? '✕ ' : '✓ ') + reais(c.v), 'meta ' + reais(c.meta), c.v > c.meta ? 'ruim' : '')).join(''), passou ? 'ruim' : 'bom') : '') +
      (D.dre && D.dre.length ? Dobra.html('rmDre', 'DRE', reais(D.dre[D.dre.length - 1].v), D.dre.map(x => lin(esc(cat(x.n.replace(/^\([−=]\)\s*/, ''))), reais(x.n.startsWith('(−)') ? -x.v : x.v), D.dre[0].v ? pct(x.v / D.dre[0].v) + ' das vendas' : '')).join('')) : '') +
      (C ? Dobra.html('rmCaixa', 'Caixa x Degust', (C.din + C.resto < 0 ? '− ' : '+ ') + reais(Math.abs(C.din + C.resto)), lin('Dinheiro', (C.din < 0 ? '− ' : '+ ') + reais(Math.abs(C.din))) + lin('Cartão e Pix', (C.resto < 0 ? '− ' : '+ ') + reais(Math.abs(C.resto))) + '<p class="nota">Menos é falta, mais é sobra. Dia a dia em Banco, Conferência.</p>') : '');
  }
  function desenhar() {
    $('rmNav').hidden = $('rmRel').hidden = !dados; if (!dados) { $('rmCorpo').innerHTML = ''; return; }
    const i = dados.meses.indexOf(dados.mes); $('rmNome').textContent = nomeMes(dados.mes); $('rmAntes').disabled = i <= 0; $('rmDepois').disabled = i >= dados.meses.length - 1;
    $('rmCorpo').innerHTML = montar();
  }
  const andar = n => { const m = dados && dados.meses[dados.meses.indexOf(dados.mes) + n]; if (!m) return; if (meses[m]) { dados = meses[m]; desenhar(); } carregar(m); };
  $('rmAntes').onclick = () => andar(-1); $('rmDepois').onclick = () => andar(1);
  $('rmRel').onclick = () => Relatorio.enviar('RELATÓRIO DO MÊS', nomeMes(dados.mes) + (dados.falta.length ? ' · prévia' : ''), $('rmCorpo'), null, true);
  // Ação escolhida vira tarefa da Minha rotina, para daqui a 7 dias. A data muda lá.
  $('rmCorpo').addEventListener('click', async e => {
    const b = e.target.closest('[data-acao]'); if (!b || ocupado || !dados) return;
    const x = dados.plano[+b.dataset.acao], k = dados.mes + x.l, d = new Date(Date.parse(dados.hoje + 'T12:00:00Z') + 7 * 864e5).toISOString().slice(0, 10), oque = cat(MES[+dados.mes.slice(5) - 1]) + ': ' + x.l;
    if (!navigator.onLine) return App.toast('⚠ Precisa de internet para mudar a rotina.');
    if (!await App.confirmar('Pôr na sua rotina?\n\n' + oque + '\nPara ' + dm(d) + '. Dá para mudar a data em Minha rotina.', '✓ Pôr', 'Voltar')) return;
    ocupado = true; let j; try { j = await App.comPin('lembreteAdm', { rotina: true, soGestao: true, op: 'salvar', id: '', oque, freq: 'Uma vez só', proxima: d }); } catch (er) { return App.toast('⚠ ' + App.motivo(er) + '. Tente de novo.'); } finally { ocupado = false; }
    if (!j.ok) { if (!j.sessao) App.toast('⚠ ' + (j.erro || 'Não consegui salvar.')); return; }
    postas.add(k); b.disabled = true; b.textContent = '✓ Na sua rotina'; App.toast('✓ Está em Minha rotina.');
  });

  function carregar(mes) {
    if (!navigator.onLine || !CONFIG.APPS_SCRIPT_URL) { $('rmInfo').textContent = '⚠ Sem internet. O relatório não fica guardado no celular.'; return; }
    const meu = ++pedido, quem = (App.sessao() || {}).id; $('rmInfo').textContent = '';
    App.ler('relatorio', mes ? { mes } : {}, !!(mes ? meses[mes] : dados)).then(j => {
      if (meu !== pedido) return; if (!j.ok) throw new Error(j.erro);
      const igual = JSON.stringify(dados) === JSON.stringify(j); dados = meses[j.mes] = j; dono = quem; if (!igual) desenhar();
    }).catch(e => { if (meu === pedido) $('rmInfo').textContent = '⚠ Não consegui ' + (dados ? 'atualizar' : 'carregar') + '. Motivo: ' + App.motivo(e) + '. Volte e abra de novo.'; });
  }
  document.addEventListener('abaRelatorio', () => { desenhar(); carregar(dados ? dados.mes : ''); });
  document.addEventListener('tela', () => {
    pedido++; $('rmInfo').textContent = '';
    if (!App.ehDono() || (App.sessao() || {}).id !== dono) { dados = null; meses = {}; postas.clear(); } // saiu ou trocou de pessoa: apaga da memória
    $('rmCorpo').innerHTML = ''; $('rmNav').hidden = $('rmRel').hidden = true;
  });
})();
