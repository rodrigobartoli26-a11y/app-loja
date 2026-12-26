// Hortifruti pago por Pix: as notas em aberto de cada fornecedor, a soma, a imagem e "Já paguei". Os dados vêm de HortiPix.gs.
// Aparece no aviso da tela inicial (com 5 notas) e em Financeiro › Contas (sempre que houver nota em aberto).
(function () {
  const esc = t => String(t == null ? '' : t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const reais = v => 'R$ ' + Number(v || 0).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+,)/g, '.');
  const dm = d => d ? d.slice(8, 10) + '/' + d.slice(5, 7) : 'sem data', n = q => q + (q === 1 ? ' nota' : ' notas');
  const semana = d => d ? new Date(d + 'T12:00:00').toLocaleDateString('pt-BR', { weekday: 'long' }).replace('-feira', '') : '';
  const grupos = {}, dias = {}; // dias: dia do Pix escolhido, para não se perder quando a tela redesenha

  function html(g, hoje) {
    grupos[g.forn] = g; const dia = dias[g.forn] && dias[g.forn] <= hoje ? dias[g.forn] : hoje;
    return '<div class="gd" data-pix="' + esc(g.forn) + '"><div class="av-contas">' + g.notas.map(x => '<div><span>' + dm(x.d) + ' <small>' + esc([semana(x.d), App.trocarNomes(x.det)].filter(Boolean).join(', ')) + '</small></span><b>' + reais(x.valor) + '</b></div>').join('') + '</div>' +
      '<p class="gd-tot"><span>Total, ' + n(g.notas.length) + '</span><b>' + reais(g.total) + '</b></p>' +
      '<label class="rot">Dia do Pix<input type="date" class="campo" data-pix-dia max="' + hoje + '" value="' + dia + '"></label>' +
      '<div class="av-acoes"><button type="button" class="btn-acao" data-pix-img>📲 Enviar imagem…</button><button type="button" class="btn-acao forte" data-pix-pago>✓ Já paguei</button></div></div>';
  }
  function imagem(g) {
    const l = g.notas.map(x => ({ t: 'lin', forte: true, a: dm(x.d) + (x.d ? ', ' + semana(x.d) : ''), sub: App.trocarNomes(x.det), v: reais(x.valor), cor: '#000' }));
    const a = g.notas[0].d, b = g.notas[g.notas.length - 1].d;
    return Relatorio.enviar('PAGAR ' + g.forn.toUpperCase() + ' POR PIX', 'notas de ' + dm(a) + (a === b ? '' : ' a ' + dm(b)), document.createElement('div'),
      [{ t: 'sec', a: 'Dia da nota', v: 'Valor' }].concat(l, { t: 'lin', grande: true, forte: true, caixa: true, a: 'Total (' + n(g.notas.length) + ')', v: reais(g.total), cor: '#000' }));
  }
  async function pago(g, data) {
    if (!data) return App.toast('⚠ Escolha o dia do Pix.');
    if (!await App.confirmar('Tem certeza que já pagou?\n\n' + g.forn + ', ' + n(g.notas.length) + '\n' + reais(g.total) + '\nPix em ' + dm(data) + '\n\nIsso só anota o pagamento. O app não faz o Pix.', '✓ Já paguei', 'Voltar')) return;
    if (await App.contas.gravar({ op: 'pixHorti', chaves: g.notas.map(x => x.chave), data }, g.forn + ': ' + n(g.notas.length) + ', pagamento anotado.')) { delete dias[g.forn]; document.dispatchEvent(new CustomEvent('pixPago')); }
  }
  document.addEventListener('change', e => { if (e.target.matches('[data-pix-dia]')) dias[e.target.closest('[data-pix]').dataset.pix] = e.target.value; });
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-pix-img], [data-pix-pago]'); if (!b) return;
    const c = b.closest('[data-pix]'), g = grupos[c.dataset.pix];
    if (b.matches('[data-pix-img]')) imagem(g); else pago(g, c.querySelector('[data-pix-dia]').value);
  });
  window.HortiPix = { html };
})();
