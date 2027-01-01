// Parte do Financeiro que abre e fecha (Rodrigo, 01/01: telas curtas): começa fechada, com o resumo à direita. O toque só mostra ou esconde, sem redesenhar a tela.
// A imagem do relatório (relatorio.js) sai sempre com tudo aberto.
(function () {
  const abertas = new Set(), seta = k => abertas.has(k) ? '▾ ' : '▶ ';
  // k: nome único da parte; cls: cor do resumo (ruim, rs-alerta, bom).
  const html = (k, titulo, resumo, corpo, cls) => !corpo ? '' : '<section class="cc-parte"><h2><button type="button" class="cx-dia" data-dobra="' + k + '" aria-expanded="' + abertas.has(k) + '"><span><i aria-hidden="true">' + seta(k) + '</i>' + titulo + '</span><b' + (cls ? ' class="' + cls + '"' : '') + '>' + resumo + '</b></button></h2><div class="cc-corpo"' + (abertas.has(k) ? '' : ' hidden') + '>' + corpo + '</div></section>';
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-dobra]'); if (!b) return;
    const k = b.dataset.dobra, abre = !abertas.has(k); if (abre) abertas.add(k); else abertas.delete(k);
    b.setAttribute('aria-expanded', abre); b.querySelector('i').textContent = seta(k); b.closest('h2').nextElementSibling.hidden = !abre;
  });
  document.addEventListener('tela', () => abertas.clear());
  window.Dobra = { html };
})();
