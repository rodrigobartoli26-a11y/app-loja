// Comprovante do Pix, opcional: câmera ou galeria, o app lê valor e data (lerPix, HortiPix.gs) e compara com o total. Só avisa, não impede.
// Usado em "Já paguei" (hortipix.js, chave "pix|fornecedor") e em "✓ Pago" (financeiro.js, chave "conta"). A foto fica só na memória, até pagar ou sair da tela.
(function () {
  const reais = v => 'R$ ' + Number(v || 0).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+,)/g, '.'), dm = d => d.slice(8, 10) + '/' + d.slice(5, 7);
  const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  let comps = {}, lendo = '', vez = 0;

  // O que não bate, em texto; vazio quando está tudo certo ou não há comprovante.
  function aviso(k, total, dia) {
    const c = comps[k]; if (!c) return ''; const dif = c.valor ? Math.round((c.valor - total) * 100) / 100 : 0;
    return [c.agendado && '⚠ Parece um Pix agendado, que ainda não saiu da conta.', !c.valor ? '⚠ Não consegui ler o valor. A foto fica guardada do mesmo jeito.' : dif && '⚠ O comprovante tem ' + reais(Math.abs(dif)) + (dif > 0 ? ' a mais' : ' a menos') + ' que o total.', dia && c.data && c.data !== dia && '⚠ O dia do comprovante é outro: ' + dm(c.data) + '.'].filter(Boolean).join('\n');
  }
  function html(k, total) {
    const c = comps[k];
    return '<div data-comp="' + esc(k) + '" data-total="' + total + '">' + (lendo === k ? '<p class="nota forte" role="status">⏳ Lendo o comprovante…</p>'
      : !c ? '<p class="rot">Comprovante do Pix (se quiser guardar)</p><div class="dois">' + [['📷 Tirar foto', ' capture="environment"'], ['🖼️ Galeria', '']].map(b => '<label class="btn-foto">' + b[0] + '<input type="file" accept="image/*"' + b[1] + ' hidden data-comp-foto' + (lendo ? ' disabled' : '') + '></label>').join('') + '</div>'
      : '<div class="av-contas"><div class="bc-foto"><img src="' + c.dataUrl + '" alt="Comprovante do Pix"><span>' + (c.valor ? reais(c.valor) : 'Valor não lido') + '<small>' + (c.data ? 'Pix em ' + dm(c.data) : 'data não lida') + '</small></span><button type="button" class="btn-acao" data-comp-tira aria-label="Tirar o comprovante">✕ Tirar</button></div></div><p class="nota forte">' + (aviso(k, total) || '✓ Igual ao total.').replace(/\n/g, '<br>') + '</p>') + '</div>';
  }
  function desenhar(k, total) { document.querySelectorAll('[data-comp]').forEach(e => { if (e.dataset.comp === k) e.outerHTML = html(k, total === undefined ? Number(e.dataset.total) : total); }); }
  async function foto(k, arq) {
    if (!arq || lendo) return;
    if (!navigator.onLine) return App.toast('⚠ Precisa de internet para ler o comprovante.');
    const meu = ++vez, dataUrl = await App.lerFoto(arq, 1800, 0.82); if (!dataUrl || meu !== vez) return;
    lendo = k; desenhar(k);
    let j; try { j = await App.comPin('lerPix', { dataUrl }); } catch (e) { j = {}; }
    if (meu !== vez) return; // saiu da tela no meio
    lendo = ''; if (j.sessao) return desenhar(k);
    if (j.ok && !j.reconhecida) App.toast('⚠ Esta foto não parece um comprovante de Pix. Confira.');
    comps[k] = { dataUrl, valor: j.valor || null, data: j.data || '', agendado: !!j.agendado };
    desenhar(k); document.dispatchEvent(new CustomEvent('comprovante', { detail: { k, data: comps[k].data } }));
  }
  document.addEventListener('change', e => { if (e.target.matches('[data-comp-foto]')) foto(e.target.closest('[data-comp]').dataset.comp, e.target.files[0]); });
  document.addEventListener('click', e => { if (!e.target.closest('[data-comp-tira]')) return; const k = e.target.closest('[data-comp]').dataset.comp; delete comps[k]; desenhar(k); });
  document.addEventListener('tela', () => { comps = {}; lendo = ''; vez++; });
  window.Comprovante = { html, aviso, total: desenhar, lendo: () => !!lendo, limpar(k) { delete comps[k]; if (lendo === k) { lendo = ''; vez++; } },
    dados: k => comps[k] && { dataUrl: comps[k].dataUrl, valor: comps[k].valor, data: comps[k].data } };
})();
