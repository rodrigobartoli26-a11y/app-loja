// Hortifruti pago por Pix: as notas em aberto de cada fornecedor, a soma, a imagem, o comprovante e "Já paguei". Os dados vêm de HortiPix.gs.
// Aparece no aviso da tela inicial (com 5 notas ou entrega sem valor) e em Financeiro › Contas (sempre que houver nota em aberto).
(function () {
  const esc = t => String(t == null ? '' : t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const reais = v => 'R$ ' + Number(v || 0).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+,)/g, '.');
  const num = v => { const t = String(v || '').replace(/[R$\s]/g, ''), x = Number(t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t); return isNaN(x) ? 0 : Math.round(x * 100) / 100; };
  const dm = d => d ? d.slice(8, 10) + '/' + d.slice(5, 7) : 'sem data', n = q => q + (q === 1 ? ' nota' : ' notas');
  const semana = d => d ? new Date(d + 'T12:00:00').toLocaleDateString('pt-BR', { weekday: 'long' }).replace('-feira', '') : '';
  // Escolhas que não podem se perder quando a tela redesenha. comps: a foto fica só na memória, até pagar ou sair da tela.
  let dias = {}, comps = {}, valores = {}, lendo = '', vez = 0;
  const grupos = {};

  function semValor(g) {
    return !g.semValor.length ? '' : '<p class="nota forte">⚠ Entrega sem nota: coloque o valor para entrar na soma.</p>' + g.semValor.map(x => '<div class="av-contas"><div><span>' + dm(x.d) + ' <small>' + esc([semana(x.d), App.trocarNomes(x.itens)].filter(Boolean).join(', ')) + '</small></span></div></div>' +
      '<div class="av-acoes" data-rec="' + esc(x.rec) + '"><input class="campo" inputmode="decimal" autocomplete="off" placeholder="Valor em R$" aria-label="Valor da entrega de ' + dm(x.d) + '" data-pix-valor value="' + esc(valores[x.rec] || '') + '"><button type="button" class="btn-acao forte" data-pix-por>✓ Salvar valor</button></div>').join('');
  }
  // O que o comprovante diz, comparado com a soma. Só avisa: não impede de marcar.
  function confere(g, c) {
    const dif = c.valor ? Math.round((c.valor - g.total) * 100) / 100 : 0;
    return (c.agendado ? '⚠ Parece um Pix agendado, que ainda não saiu da conta. ' : '') + (!c.valor ? '⚠ Não consegui ler o valor. A foto fica guardada do mesmo jeito.' : !dif ? '✓ Igual à soma das notas.' : '⚠ ' + reais(Math.abs(dif)) + (dif > 0 ? ' a mais' : ' a menos') + ' que a soma das notas.');
  }
  function comprovante(g) {
    const c = comps[g.forn]; if (lendo === g.forn) return '<p class="nota forte" role="status">⏳ Lendo o comprovante…</p>';
    if (!c) return '<p class="rot">Comprovante do Pix (se quiser guardar)</p><div class="dois">' + [['📷 Tirar foto', ' capture="environment"'], ['🖼️ Galeria', '']].map(b => '<label class="btn-foto">' + b[0] + '<input type="file" accept="image/*"' + b[1] + ' hidden data-pix-foto' + (lendo ? ' disabled' : '') + '></label>').join('') + '</div>';
    return '<div class="av-contas"><div class="bc-foto"><img src="' + c.dataUrl + '" alt="Comprovante do Pix"><span>' + (c.valor ? reais(c.valor) : 'Valor não lido') + '<small>' + (c.data ? 'Pix em ' + dm(c.data) : 'data não lida') + '</small></span><button type="button" class="btn-acao" data-pix-tira aria-label="Tirar o comprovante">✕ Tirar</button></div></div><p class="nota forte">' + confere(g, c) + '</p>';
  }
  function html(g, hoje) {
    g.semValor = g.semValor || []; grupos[g.forn] = { g, hoje }; const dia = dias[g.forn] && dias[g.forn] <= hoje ? dias[g.forn] : hoje;
    return '<div class="gd" data-pix="' + esc(g.forn) + '">' + semValor(g) + (!g.notas.length ? '' : '<div class="av-contas">' + g.notas.map(x => '<div><span>' + dm(x.d) + ' <small>' + esc([semana(x.d), App.trocarNomes(x.det)].filter(Boolean).join(', ')) + '</small></span><b>' + reais(x.valor) + '</b></div>').join('') + '</div>' +
      '<p class="gd-tot"><span>Total, ' + n(g.notas.length) + '</span><b>' + reais(g.total) + '</b></p>' + comprovante(g) +
      '<label class="rot">Dia do Pix<input type="date" class="campo" data-pix-dia max="' + hoje + '" value="' + dia + '"></label>' +
      '<div class="av-acoes"><button type="button" class="btn-acao" data-pix-img>📲 Enviar imagem…</button><button type="button" class="btn-acao forte" data-pix-pago>✓ Já paguei</button></div>') + '</div>';
  }
  function redesenhar(forn) { const x = grupos[forn]; document.querySelectorAll('[data-pix]').forEach(e => { if (e.dataset.pix === forn) e.outerHTML = html(x.g, x.hoje); }); }

  function imagem(g) {
    const l = g.notas.map(x => ({ t: 'lin', forte: true, a: dm(x.d) + (x.d ? ', ' + semana(x.d) : ''), sub: App.trocarNomes(x.det), v: reais(x.valor), cor: '#000' }));
    const a = g.notas[0].d, b = g.notas[g.notas.length - 1].d;
    return Relatorio.enviar('PAGAR ' + g.forn.toUpperCase() + ' POR PIX', 'notas de ' + dm(a) + (a === b ? '' : ' a ' + dm(b)), document.createElement('div'),
      [{ t: 'sec', a: 'Dia da nota', v: 'Valor' }].concat(l, { t: 'lin', grande: true, forte: true, caixa: true, a: 'Total (' + n(g.notas.length) + ')', v: reais(g.total), cor: '#000' }));
  }
  async function foto(g, arq, hoje) {
    if (!arq || lendo) return;
    if (!navigator.onLine) return App.toast('⚠ Precisa de internet para ler o comprovante.');
    const meu = ++vez, dataUrl = await App.lerFoto(arq, 1800, 0.82); if (!dataUrl || meu !== vez) return;
    lendo = g.forn; redesenhar(g.forn);
    let j; try { j = await App.comPin('lerPix', { dataUrl }); } catch (e) { j = {}; }
    if (meu !== vez) return; // saiu da tela no meio
    lendo = ''; if (j.sessao) return redesenhar(g.forn);
    if (j.ok && !j.reconhecida) App.toast('⚠ Esta foto não parece um comprovante de Pix. Confira.');
    comps[g.forn] = { dataUrl, valor: j.valor || null, data: j.data || '', agendado: !!j.agendado };
    if (j.data && j.data <= hoje) dias[g.forn] = j.data;
    redesenhar(g.forn);
  }
  async function pago(g, data) {
    if (lendo) return App.toast('⚠ Espere terminar de ler o comprovante.');
    if (!data) return App.toast('⚠ Escolha o dia do Pix.');
    const c = comps[g.forn], txt = !c ? 'Sem comprovante.' : 'Comprovante: ' + (c.valor ? reais(c.valor) : 'valor não lido') + (c.data ? ', ' + dm(c.data) : '') + '\n' + confere(g, c) + (c.data && c.data !== data ? '\n⚠ O dia do comprovante é outro.' : '');
    if (!await App.confirmar('Tem certeza que já pagou?\n\n' + g.forn + ', ' + n(g.notas.length) + '\n' + reais(g.total) + '\nPix em ' + dm(data) + '\n\n' + txt + '\n\nIsso só anota o pagamento. O app não faz o Pix.', '✓ Já paguei', 'Voltar')) return;
    if (await App.contas.gravar({ op: 'pixHorti', chaves: g.notas.map(x => x.chave), data, comp: c ? { dataUrl: c.dataUrl, valor: c.valor, data: c.data } : undefined }, g.forn + ': ' + n(g.notas.length) + ', pagamento anotado.')) { delete dias[g.forn]; delete comps[g.forn]; document.dispatchEvent(new CustomEvent('pixPago')); }
  }
  async function porValor(g, rec) {
    const x = g.semValor.find(s => s.rec === rec), v = num(valores[rec]); if (!x) return;
    if (!(v > 0)) return App.toast('⚠ Coloque o valor da entrega.');
    if (!await App.confirmar('Tem certeza que o valor é este?\n\n' + g.forn + ', entrega de ' + dm(x.d) + '\n' + App.trocarNomes(x.itens) + '\n' + reais(v) + '\n\nEntra na soma para pagar por Pix.', '✓ Salvar valor', 'Voltar')) return;
    if (await App.contas.gravar({ op: 'valorHorti', rec, valor: v }, 'Valor salvo: ' + reais(v) + '.')) { delete valores[rec]; document.dispatchEvent(new CustomEvent('pixPago')); }
  }
  document.addEventListener('input', e => { if (e.target.matches('[data-pix-valor]')) valores[e.target.closest('[data-rec]').dataset.rec] = e.target.value; });
  document.addEventListener('change', e => {
    const c = e.target.closest('[data-pix]'); if (!c) return; const x = grupos[c.dataset.pix];
    if (e.target.matches('[data-pix-dia]')) dias[x.g.forn] = e.target.value;
    if (e.target.matches('[data-pix-foto]')) foto(x.g, e.target.files[0], x.hoje);
  });
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-pix-img], [data-pix-pago], [data-pix-tira], [data-pix-por]'); if (!b) return;
    const c = b.closest('[data-pix]'), g = grupos[c.dataset.pix].g;
    if (b.matches('[data-pix-img]')) imagem(g);
    else if (b.matches('[data-pix-tira]')) { delete comps[g.forn]; delete dias[g.forn]; redesenhar(g.forn); }
    else if (b.matches('[data-pix-por]')) porValor(g, b.closest('[data-rec]').dataset.rec);
    else pago(g, c.querySelector('[data-pix-dia]').value);
  });
  document.addEventListener('tela', () => { dias = {}; comps = {}; valores = {}; lendo = ''; vez++; });
  window.HortiPix = { html };
})();
