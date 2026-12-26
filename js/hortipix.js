// Fornecedores pagos por Pix (hortifruti, Gabriel, Mar Doce): as notas em aberto de cada fornecedor, a soma, a imagem, o comprovante e "Já paguei". Os dados vêm de HortiPix.gs.
// Aparece no aviso da tela inicial (com 5 notas ou entrega sem valor) e em Financeiro › Contas (sempre que houver nota em aberto).
(function () {
  const esc = t => String(t == null ? '' : t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const reais = v => 'R$ ' + Number(v || 0).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+,)/g, '.');
  const num = v => { const t = String(v || '').replace(/[R$\s]/g, ''), x = Number(t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t); return isNaN(x) ? 0 : Math.round(x * 100) / 100; };
  const dm = d => d ? d.slice(8, 10) + '/' + d.slice(5, 7) : 'sem data', n = q => q + (q === 1 ? ' nota' : ' notas');
  const semana = d => d ? new Date(d + 'T12:00:00').toLocaleDateString('pt-BR', { weekday: 'long' }).replace('-feira', '') : '';
  // Escolhas que não podem se perder quando a tela redesenha. O comprovante fica em js/comprovante.js.
  let dias = {}, valores = {}, temperos = {}, fotos = {}, abrir = '';
  const grupos = {};

  // Gabriel: valor fixo da produção (já preenchido) + temperos, com a foto da nota deles se tiver. ch = id da entrega.
  const fotoNota = ch => fotos[ch] ? '<div class="av-contas"><div class="bc-foto"><img src="' + fotos[ch] + '" alt="Nota dos temperos"><span>Nota dos temperos</span><button type="button" class="btn-acao" data-gab-tira aria-label="Tirar a foto">✕ Tirar</button></div></div>'
    : '<p class="rot">Nota dos temperos (se tiver)</p><div class="dois">' + [['📷 Tirar foto', ' capture="environment"'], ['🖼️ Galeria', '']].map(b => '<label class="btn-foto">' + b[0] + '<input type="file" accept="image/*"' + b[1] + ' hidden data-gab-foto></label>').join('') + '</div>';
  const campoTemp = ch => '<label class="rot">Temperos e outros (R$)<input class="campo" inputmode="decimal" autocomplete="off" placeholder="se tiver" data-gab-temp value="' + esc(temperos[ch] || '') + '"></label>';
  const prodDe = x => valores[x.rec] !== undefined ? valores[x.rec] : x.gab.prod === '' ? '' : Number(x.gab.prod).toFixed(2).replace('.', ',');
  const totGab = x => Math.round((num(prodDe(x)) + num(temperos[x.rec])) * 100) / 100;
  const linhaEntrega = x => '<div class="av-contas"><div><span>' + dm(x.d) + ' <small>' + esc([semana(x.d), App.trocarNomes(x.itens)].filter(Boolean).join(', ')) + '</small></span></div></div>';
  function gabriel(x) {
    return linhaEntrega(x) + '<div data-rec="' + esc(x.rec) + '">' + (x.gab.resto ? '<p class="nota forte">Parece o resto da produção entregue em ' + dm(x.gab.resto) + ', por isso a produção está em zero. Se for outra, coloque o valor.</p>' : x.gab.prod === '' ? '<p class="nota">Sem carne nesta entrega: coloque o valor, se ele cobrou.</p>' : '') +
      '<label class="rot">Produção (R$)<input class="campo" inputmode="decimal" autocomplete="off" data-pix-valor value="' + esc(prodDe(x)) + '"></label>' + campoTemp(x.rec) + fotoNota(x.rec) +
      '<p class="gd-tot"><span>Total desta entrega</span><b data-gab-tot>' + reais(totGab(x)) + '</b></p><button type="button" class="btn-acao forte" data-pix-por>✓ Salvar valor</button></div>';
  }
  // Nota de temperos que chegou depois do valor salvo e antes do Pix.
  const maisTemp = n => !n.rec ? '' : abrir !== n.rec ? '<div class="av-acoes"><button type="button" class="btn-acao" data-gab-mais="' + esc(n.rec) + '">+ Temperos na entrega de ' + dm(n.d) + '</button></div>'
    : '<div data-rec="' + esc(n.rec) + '">' + campoTemp(n.rec) + fotoNota(n.rec) + '<div class="av-acoes"><button type="button" class="btn-acao" data-gab-mais="">Voltar</button><button type="button" class="btn-acao forte" data-gab-soma>✓ Somar temperos</button></div></div>';
  function semValor(g) {
    return !g.semValor.length ? '' : '<p class="nota forte">⚠ Falta o valor desta entrega. Coloque para entrar na soma.</p>' + g.semValor.map(x => x.gab ? gabriel(x) : linhaEntrega(x) +
      '<div class="av-acoes" data-rec="' + esc(x.rec) + '"><input class="campo" inputmode="decimal" autocomplete="off" placeholder="Valor em R$" aria-label="Valor da entrega de ' + dm(x.d) + '" data-pix-valor value="' + esc(valores[x.rec] || '') + '"><button type="button" class="btn-acao forte" data-pix-por>✓ Salvar valor</button></div>').join('');
  }
  function html(g, hoje) {
    g.semValor = g.semValor || []; grupos[g.forn] = { g, hoje }; const dia = dias[g.forn] && dias[g.forn] <= hoje ? dias[g.forn] : hoje;
    return '<div class="gd" data-pix="' + esc(g.forn) + '">' + semValor(g) + (!g.notas.length ? '' : '<div class="av-contas">' + g.notas.map(x => '<div><span>' + dm(x.d) + ' <small>' + esc([semana(x.d), App.trocarNomes(x.det)].filter(Boolean).join(', ')) + '</small></span><b>' + reais(x.valor) + '</b></div>').join('') + '</div>' +
      '<p class="gd-tot"><span>Total, ' + n(g.notas.length) + '</span><b>' + reais(g.total) + '</b></p>' + g.notas.map(maisTemp).join('') + Comprovante.html('pix|' + g.forn, g.total) +
      '<label class="rot">Dia do Pix<input type="date" class="campo" data-pix-dia max="' + hoje + '" value="' + dia + '"></label>' +
      '<div class="av-acoes"><button type="button" class="btn-acao" data-pix-img>📲 Enviar imagem…</button><button type="button" class="btn-acao forte" data-pix-pago>✓ Já paguei</button></div>') + '</div>';
  }
  function imagem(g) {
    const l = g.notas.map(x => ({ t: 'lin', forte: true, a: dm(x.d) + (x.d ? ', ' + semana(x.d) : ''), sub: App.trocarNomes(x.det), v: reais(x.valor), cor: '#000' }));
    const a = g.notas[0].d, b = g.notas[g.notas.length - 1].d;
    return Relatorio.enviar('PAGAR ' + g.forn.toUpperCase() + ' POR PIX', 'notas de ' + dm(a) + (a === b ? '' : ' a ' + dm(b)), document.createElement('div'),
      [{ t: 'sec', a: 'Dia da nota', v: 'Valor' }].concat(l, { t: 'lin', grande: true, forte: true, caixa: true, a: 'Total (' + n(g.notas.length) + ')', v: reais(g.total), cor: '#000' }));
  }
  async function pago(g, data) {
    if (Comprovante.lendo()) return App.toast('⚠ Espere terminar de ler o comprovante.');
    if (!data) return App.toast('⚠ Escolha o dia do Pix.');
    const k = 'pix|' + g.forn, comp = Comprovante.dados(k), txt = !comp ? 'Sem comprovante.' : 'Comprovante: ' + (comp.valor ? reais(comp.valor) : 'valor não lido') + (comp.data ? ', ' + dm(comp.data) : '') + '\n' + (Comprovante.aviso(k, g.total, data) || '✓ Igual ao total.');
    if (!await App.confirmar('Tem certeza que já pagou?\n\n' + g.forn + ', ' + n(g.notas.length) + '\n' + reais(g.total) + '\nPix em ' + dm(data) + '\n\n' + txt + '\n\nIsso só anota o pagamento. O app não faz o Pix.', '✓ Já paguei', 'Voltar')) return;
    if (await App.contas.gravar({ op: 'pixHorti', chaves: g.notas.map(x => x.chave), data, comp }, g.forn + ': ' + n(g.notas.length) + ', pagamento anotado.')) { delete dias[g.forn]; Comprovante.limpar(k); document.dispatchEvent(new CustomEvent('pixPago')); }
  }
  async function porValor(g, rec) {
    const x = g.semValor.find(s => s.rec === rec), v = num(valores[rec]); if (!x) return;
    if (x.gab) {
      const t = num(temperos[rec]), tot = totGab(x), p = num(prodDe(x));
      if (!tot && !x.gab.resto && !/^0/.test(prodDe(x))) return App.toast('⚠ Coloque o valor. Se não tem nada a pagar, escreva 0.');
      if (!await App.confirmar('Tem certeza que o valor é este?\n\nGabriel, entrega de ' + dm(x.d) + '\nProdução: ' + reais(p) + '\nTemperos e outros: ' + reais(t) + '\nTotal: ' + reais(tot) + (fotos[rec] ? '\nCom a foto da nota' : '') + '\n\n' + (tot ? 'Fica pendente até você marcar o Pix.' : 'Nada a pagar por esta entrega. Ela só sai da lista.'), '✓ Salvar valor', 'Voltar')) return;
      if (await App.contas.gravar({ op: 'valorHorti', rec, valor: tot, temperos: t, zero: !tot, foto: fotos[rec] }, tot ? 'Valor salvo: ' + reais(tot) + '.' : 'Entrega sem valor a pagar.')) { limpa(rec); document.dispatchEvent(new CustomEvent('pixPago')); }
      return;
    }
    if (!(v > 0)) return App.toast('⚠ Coloque o valor da entrega.');
    if (!await App.confirmar('Tem certeza que o valor é este?\n\n' + g.forn + ', entrega de ' + dm(x.d) + '\n' + App.trocarNomes(x.itens) + '\n' + reais(v) + '\n\nEntra na soma para pagar por Pix.', '✓ Salvar valor', 'Voltar')) return;
    if (await App.contas.gravar({ op: 'valorHorti', rec, valor: v }, 'Valor salvo: ' + reais(v) + '.')) { delete valores[rec]; document.dispatchEvent(new CustomEvent('pixPago')); }
  }
  const limpa = rec => { delete valores[rec]; delete temperos[rec]; delete fotos[rec]; abrir = ''; };
  async function somaTemp(g, rec) {
    const x = g.notas.find(n => n.rec === rec), t = num(temperos[rec]); if (!x) return; if (!(t > 0)) return App.toast('⚠ Coloque o valor dos temperos.');
    if (!await App.confirmar('Tem certeza que quer somar os temperos?\n\nGabriel, entrega de ' + dm(x.d) + '\nAntes: ' + reais(x.valor) + '\nTemperos: ' + reais(t) + '\nTotal: ' + reais(x.valor + t), '✓ Somar', 'Voltar')) return;
    if (await App.contas.gravar({ op: 'temperos', rec, chave: x.chave, temperos: t, foto: fotos[rec] }, 'Temperos somados: ' + reais(t) + '.')) { limpa(rec); document.dispatchEvent(new CustomEvent('pixPago')); }
  }
  // Redesenha só o grupo mostrado (foto, abrir temperos), sem perder o que foi digitado.
  function refaz(c) { const x = grupos[c.dataset.pix]; c.outerHTML = html(x.g, x.hoje); }
  document.addEventListener('input', e => {
    const r = e.target.closest('[data-rec]'), c = e.target.closest('[data-pix]'); if (!r || !c) return; const rec = r.dataset.rec;
    if (e.target.matches('[data-pix-valor]')) valores[rec] = e.target.value; else if (e.target.matches('[data-gab-temp]')) temperos[rec] = e.target.value; else return;
    const x = grupos[c.dataset.pix].g.semValor.find(s => s.rec === rec), t = r.querySelector('[data-gab-tot]'); if (x && x.gab && t) t.textContent = reais(totGab(x));
  });
  document.addEventListener('change', async e => {
    const c = e.target.closest('[data-pix]'); if (!c) return; const x = grupos[c.dataset.pix];
    if (e.target.matches('[data-gab-foto]') && e.target.files[0]) { const rec = e.target.closest('[data-rec]').dataset.rec, u = await App.lerFoto(e.target.files[0], 1800, 0.82); if (u && c.isConnected) { fotos[rec] = u; refaz(c); } return; }
    if (e.target.matches('[data-pix-dia]')) dias[x.g.forn] = e.target.value;
  });
  document.addEventListener('click', e => {
    const gb = e.target.closest('[data-gab-mais], [data-gab-tira], [data-gab-soma]');
    if (gb) {
      const cx = gb.closest('[data-pix]'); if (gb.matches('[data-gab-soma]')) return somaTemp(grupos[cx.dataset.pix].g, gb.closest('[data-rec]').dataset.rec);
      if (gb.matches('[data-gab-tira]')) delete fotos[gb.closest('[data-rec]').dataset.rec]; else abrir = gb.dataset.gabMais;
      return refaz(cx);
    }
    const b = e.target.closest('[data-pix-img], [data-pix-pago], [data-pix-por]'); if (!b) return;
    const c = b.closest('[data-pix]'), g = grupos[c.dataset.pix].g;
    if (b.matches('[data-pix-img]')) imagem(g);
    else if (b.matches('[data-pix-por]')) porValor(g, b.closest('[data-rec]').dataset.rec);
    else pago(g, c.querySelector('[data-pix-dia]').value);
  });
  // Leu o comprovante: o dia do Pix passa a ser o dele.
  document.addEventListener('comprovante', e => {
    const forn = e.detail.k.slice(0, 4) === 'pix|' && e.detail.k.slice(4), x = grupos[forn]; if (!x || !e.detail.data || e.detail.data > x.hoje) return;
    dias[forn] = e.detail.data; document.querySelectorAll('[data-pix]').forEach(c => { const i = c.dataset.pix === forn && c.querySelector('[data-pix-dia]'); if (i) i.value = dias[forn]; });
  });
  document.addEventListener('tela', () => { dias = {}; valores = {}; temperos = {}; fotos = {}; abrir = ''; });
  window.HortiPix = { html };
})();
