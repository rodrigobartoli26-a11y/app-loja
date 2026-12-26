// Envelopes de dinheiro ainda guardados (só Gestão): lista com o número do lacre e a imagem para mandar a quem vai depositar.
// Aparece no aviso "É hora de depositar" e em Financeiro › Conferência. Os dados vêm prontos de Envelope.gs; aqui nada fica gravado.
(function () {
  const esc = t => String(t == null ? '' : t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const reais = v => 'R$ ' + v.toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+,)/g, '.');
  const dm = d => d.slice(8, 10) + '/' + d.slice(5, 7), total = l => l.reduce((s, x) => s + Math.round(x.v * 100), 0) / 100;
  const n = q => q + (q === 1 ? ' envelope' : ' envelopes');
  let lista = [], fora = {}; // fora: dias que a pessoa tirou desta vez
  const vai = () => lista.filter(x => !fora[x.d] && !x.espera); // em dúvida: só depois de "Conferido" (aviso da tela inicial)
  const parte = x => x.de ? 'falta depositar, de ' + reais(x.de) : '';

  function html(abertos) {
    lista = abertos || []; const l = vai(); if (!lista.length) return '';
    return '<div class="gd"><p class="nota">Os marcados vão na lista. Toque em um para tirar.</p>' + lista.map(x => x.espera ? '<div class="gd-lin"><i aria-hidden="true">⚠</i><span>' + (x.lacre ? 'Lacre ' + esc(x.lacre) : 'Sem número') + '<small>caixa de ' + dm(x.d) + ', confira antes: está nos avisos da tela inicial</small></span><b>' + reais(x.v) + '</b></div>' : '<button type="button" class="gd-lin" role="checkbox" aria-checked="' + !fora[x.d] + '" data-gd="' + x.d + '"><i aria-hidden="true">' + (fora[x.d] ? '' : '✓') + '</i><span>' +
      (x.lacre ? 'Lacre ' + esc(x.lacre) : 'Sem número') + '<small>caixa de ' + dm(x.d) + (x.de ? ', ' + parte(x) : '') + '</small></span><b>' + reais(x.v) + '</b></button>').join('') +
      '<p class="gd-tot"><span>' + n(l.length) + '</span><b>' + reais(total(l)) + '</b></p><button type="button" class="btn-acao forte" data-gd-enviar' + (l.length ? '' : ' disabled') + '>📲 Enviar lista em imagem…</button></div>';
  }
  function imagem(l) {
    const W = 1080, A = 76, H = 236 + l.length * A + 104 + Envio.RODAPE, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const c = cv.getContext('2d'), t = (s, x, y, f, cor, al, larg) => { c.font = f + 'px "Baloo 2", system-ui, sans-serif'; c.fillStyle = cor || '#000'; c.textAlign = al || 'left'; c.fillText(s, x, y, larg); };
    c.fillStyle = '#fff'; c.fillRect(0, 0, W, H);
    Envio.cabecalho(c, W, 'DINHEIRO PARA DEPOSITAR', Envio.diaLongo());
    c.fillStyle = '#17181B'; c.fillRect(40, 180, W - 80, 56);
    t('Caixa do dia', 60, 219, '700 28', '#fff'); t('Número do lacre', 290, 219, '700 28', '#fff'); t('Valor', W - 60, 219, '700 28', '#fff', 'right');
    let y = 236;
    l.forEach((x, k) => {
      if (k % 2) { c.fillStyle = '#EFEFEF'; c.fillRect(40, y, W - 80, A); }
      t(dm(x.d), 60, y + 51, '600 32'); t(x.lacre || 'sem número', 290, y + (x.de ? 38 : 51), x.lacre ? '800 38' : '500 30', '#000', 'left', 480);
      if (x.de) t(parte(x), 290, y + 67, '500 22', '#333', 'left', 480);
      t(reais(x.v), W - 60, y + 51, '700 34', '#000', 'right'); y += A;
    });
    c.fillStyle = '#000'; c.fillRect(40, y, W - 80, 92); t('VALOR TOTAL', 60, y + 60, '700 38', '#fff'); t(reais(total(l)), W - 60, y + 62, '800 50', '#FFB62C', 'right'); y += 92;
    c.strokeStyle = '#000'; c.lineWidth = 3; c.strokeRect(40, 180, W - 80, y - 180);
    Envio.rodape(c, W, y, n(l.length) + (l.some(x => x.lacre) ? ' · Confira o número de cada lacre antes de abrir.' : ''));
    return cv.toDataURL('image/jpeg', 0.9);
  }
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-gd]'), caixa = e.target.closest('.gd');
    if (b) { const d = b.dataset.gd; if (fora[d]) delete fora[d]; else fora[d] = true; caixa.outerHTML = html(lista); const x = document.querySelector('[data-gd="' + d + '"]'); if (x) x.focus({ preventScroll: true }); }
    else if (e.target.closest('[data-gd-enviar]') && vai().length) Envio.compartilhar(imagem(vai()), 'Dinheiro para depositar ' + new Date().toLocaleDateString('sv-SE'));
  });
  document.addEventListener('tela', () => { fora = {}; });
  window.Guardado = { html, imagem };
})();
