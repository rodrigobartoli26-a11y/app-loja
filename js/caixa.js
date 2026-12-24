// Financeiro › Fluxo de caixa (só Gestão): saldo do banco e previsão dos próximos 30 dias. Quem calcula é a planilha "Gestão do mês" (Caixa.gs); aqui só mostra.
// Só o saldo é digitado. Nada fica gravado no celular; enquanto a Gestão usa o app, a última previsão fica na memória.
(function () {
  const $ = id => document.getElementById(id);
  const esc = t => String(t == null ? '' : t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const sinal = v => (v < 0 ? '-' : ''), cent = v => sinal(v) + 'R$ ' + Math.abs(v).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+,)/g, '.');
  const reais = v => (Math.round(v) < 0 ? '-' : '') + 'R$ ' + Math.abs(Math.round(v)).toString().replace(/\B(?=(\d{3})+$)/g, '.'); // previsão: sem centavos
  const num = t => { t = String(t).replace(/[R$\s]/g, ''); return t === '' ? NaN : Number(t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t); };
  const SEM = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'], dt = s => new Date(s + 'T12:00:00Z');
  const dm = s => s.slice(8, 10) + '/' + s.slice(5, 7), dia = s => SEM[dt(s).getUTCDay()] + ', ' + dm(s), dif = (a, b) => Math.round((dt(b) - dt(a)) / 864e5);
  const soma = (l, f) => l.reduce((s, x) => s + f(x), 0);
  const lin = (t, v, sub, cls) => '<div class="linha' + (cls ? ' ' + cls : '') + '"><span>' + t + (sub ? '<small class="nota">' + sub + '</small>' : '') + '</span><b>' + v + '</b></div>';
  let dados = null, dono = '', aberto = '', pedido = 0, buscando = false, ocupado = false;

  function desenhar() {
    $('cxSaldoBtn').hidden = !dados || !$('cxForm').hidden;
    if (!dados) { $('cxCorpo').innerHTML = ''; return; }
    const s = dados.saldo, idade = s.dia ? dif(s.dia, dados.hoje) : 0;
    const saldo = '<div class="hi-fech">' + lin('Saldo na conta', cent(s.v), s.dia ? 'C6 + Santander, no fim de ' + dia(s.dia) : '', 'grande') + '</div>';
    const reserva = '<h2 class="secao">Reserva da Stone</h2><div class="hi-fech">' + lin('Fora da conta acima', cent(s.reserva), 'emergência' + (s.reservaDia ? ', valor de ' + dm(s.reservaDia) : '')) + '</div>';
    if (dados.velho) { $('cxCorpo').innerHTML = saldo + '<p class="aviso">O saldo está muito antigo para fazer a previsão. Toque em "Digitar o saldo".</p>' + reserva; return; }
    const l = dados.dias, menor = l.reduce((a, b) => b.saldo < a.saldo ? b : a), fim = l[l.length - 1], falta = s.minimo - menor.saldo, abaixo = l.filter(d => d.saldo < s.minimo).length;
    const cor = v => v < 0 ? 'ruim' : v < s.minimo ? 'rs-alerta' : 'bom';
    const frase = menor.saldo < 0 ? '✕ Vai faltar dinheiro nesse dia' : falta > 0 ? '⚠ Fica ' + reais(falta) + ' abaixo do mínimo' : '✓ Fica acima do mínimo';
    const pend = dados.contas.filter(c => c.s === 'Vencida'), semV = dados.contas.filter(c => c.s === 'Sem vencimento');
    const linhas = l.map(d => {
      const ab = aberto === d.d, contas = dados.contas.filter(c => c.d === d.d);
      return '<button type="button" class="cx-dia" data-d="' + d.d + '" aria-expanded="' + ab + '"><span>' + (ab ? '▼ ' : '▶ ') + dia(d.d) + (d === menor ? '<small>mais apertado</small>' : '') + '</span><b class="' + cor(d.saldo) + '">' + (d.saldo < 0 ? '✕ ' : d.saldo < s.minimo ? '⚠ ' : '✓ ') + reais(d.saldo) + '</b></button>' +
        (ab ? '<div class="cx-det">' + lin('Entra das vendas', reais(d.entra)) + contas.map(c => lin(esc((App.contas ? App.contas.nome({ oque: c.n }) : [c.n]).filter(Boolean).join(' ')), reais(-c.v), c.s ? { Vencida: '⚠ vencida', Paga: '✓ paga', 'Sem vencimento': 'sem vencimento' }[c.s] || '' : '')).join('') + (d.compras ? lin('Compras novas e diárias', reais(-d.compras), 'estimativa') : '') + '</div>' : '');
    }).join('');
    $('cxCorpo').innerHTML = saldo +
      (idade > 7 ? '<p class="aviso">Esse saldo tem ' + idade + ' dias. Digite o de agora para a previsão ficar certa.</p>' : '') +
      (dados.contasErro ? '<p class="aviso">Não consegui ler as contas a pagar agora. A previsão usa as da última vez.</p>' : '') +
      '<h2 class="secao">Dia mais apertado</h2><div class="hi-fech">' + '<div class="rs-topo"><div><small>' + dia(menor.d) + '</small><strong class="' + cor(menor.saldo) + '">' + reais(menor.saldo) + '</strong></div><div><small>Mínimo na conta</small><strong>' + reais(s.minimo) + '</strong></div></div><p class="rs-frase ' + cor(menor.saldo) + '">' + frase + '</p>' +
      (abaixo ? '<small class="nota">' + abaixo + ' de ' + l.length + ' dias abaixo do mínimo.</small>' : '') + '</div>' +
      (pend.length ? '<p class="aviso">' + (pend.length === 1 ? '1 conta vencida entra' : pend.length + ' contas vencidas entram') + ' como se você fosse pagar ' + (pend[0].d === dados.hoje ? 'hoje' : 'amanhã') + ': ' + reais(soma(pend, c => c.v)) + '. Já pagou? Marque em Contas.</p>' : '') +
      '<h2 class="secao">Até ' + dm(fim.d) + '</h2><div class="hi-fech">' + lin('Começa ' + (l[0].d === dados.hoje ? 'hoje' : 'amanhã') + ' com', reais(l[0].saldo - l[0].entra + l[0].contas + l[0].compras), l[0].d === dados.hoje ? 'saldo digitado mais o que entrou e saiu depois, estimado' : '') + lin('+ Entra das vendas', reais(soma(l, d => d.entra)), 'já sem as taxas') + lin('− Contas a pagar', reais(soma(l, d => d.contas))) + lin('− Compras novas e diárias', reais(soma(l, d => d.compras)), 'estimativa') + lin('Saldo em ' + dm(fim.d), reais(fim.saldo)) + '</div>' +
      '<h2 class="secao">Dia a dia</h2><div class="hi-fech cx-lista">' + linhas + '</div><p class="nota">Saldo previsto no fim de cada dia. Toque no dia para ver o que entra e o que sai.</p>' +
      '<h2 class="secao">Pró-labore (estimativa)</h2><div class="hi-fech">' + lin('Dá para tirar hoje', reais(dados.prolabore), '', 'grande') + '<small class="nota">' + (dados.prolabore > 0 ? 'Sem deixar a conta abaixo de ' + reais(s.minimo) + ' em nenhum dia da previsão, e sem passar do resultado previsto do mês (' + reais(dados.resultado) + ').' : falta >= 0 ? 'Tirar agora deixaria a conta abaixo do mínimo de ' + reais(s.minimo) + '.' : 'O mês não deve dar lucro.') + ' A regra ainda depende de você e do seu sócio.</small></div>' + reserva +
      '<p class="nota">Como é feita: cartão e Pix caem no dia seguinte e o iFood, às quartas. Compras novas são pagas 7 dias depois.' + (semV.length ? ' Contas sem vencimento (' + reais(soma(semV, c => c.v)) + ') entram já no primeiro dia.' : '') + ' O pró-labore não está nas saídas. Tudo vem da planilha Gestão do mês.</p>';
  }
  $('cxCorpo').addEventListener('click', e => { const b = e.target.closest('[data-d]'); if (!b) return; aberto = aberto === b.dataset.d ? '' : b.dataset.d; desenhar(); const n = $('cxCorpo').querySelector('[data-d="' + b.dataset.d + '"]'); if (n) n.focus({ preventScroll: true }); });

  // ---------- Digitar o saldo ----------
  const erro = m => { $('cxErro').textContent = m; $('cxErro').hidden = !m; };
  function fechar() { $('cxForm').reset(); $('cxForm').hidden = true; erro(''); desenhar(); }
  $('cxSaldoBtn').onclick = () => {
    $('cxForm').hidden = false; $('cxDia').value = $('cxDia').max = dados.hoje; $('cxDia').min = new Date(dt(dados.hoje) - 25 * 864e5).toISOString().slice(0, 10);
    $('cxRes').value = dados.saldo.reserva.toFixed(2).replace('.', ','); desenhar(); $('cxC6').focus();
  };
  $('cxCancelar').onclick = fechar;
  $('cxForm').addEventListener('submit', async e => {
    e.preventDefault(); if (ocupado) return;
    const c6 = num($('cxC6').value), santander = num($('cxSan').value), reserva = num($('cxRes').value), d = $('cxDia').value;
    if (isNaN(c6) || isNaN(santander)) return erro('Coloque o saldo dos dois bancos. Se estiver zerado, coloque 0.');
    if (isNaN(reserva) || reserva < 0) return erro('Confira o valor da reserva da Stone.');
    if (!d || d > dados.hoje || d < $('cxDia').min) return erro('Confira o dia: até hoje, no máximo 25 dias atrás.');
    erro('');
    if (!await App.confirmar('O saldo está certo?\n\nC6: ' + cent(c6) + '\nSantander: ' + cent(santander) + '\nTotal: ' + cent(c6 + santander) + '\nNo fim de ' + dia(d) + '\n\nReserva da Stone: ' + cent(reserva), '✓ Salvar', 'Voltar')) return;
    if (!navigator.onLine) return App.toast('⚠ Precisa de internet para salvar o saldo.');
    ocupado = true; pedido++; buscando = false; App.toast('⏳ Salvando…'); let j;
    try { j = await App.comPin('caixaSaldo', { dia: d, c6, santander, reserva }); } catch (er) { return App.toast('⚠ Sem conexão. Confira se o saldo mudou e tente de novo.'); } finally { ocupado = false; }
    if (j.sessao || !App.ehDono()) return;
    if (!j.ok) return App.toast('⚠ ' + (j.erro || 'Não consegui salvar.'));
    dados = j; dono = (App.sessao() || {}).id; $('cxInfo').textContent = ''; App.toast('✓ Saldo salvo.'); fechar();
  });

  // ---------- Ler ----------
  function carregar() {
    if (buscando || ocupado) return;
    if (!navigator.onLine || !CONFIG.APPS_SCRIPT_URL) { $('cxInfo').textContent = '⚠ Sem internet. O fluxo de caixa não fica guardado no celular.'; return; }
    const meu = ++pedido, quem = (App.sessao() || {}).id; buscando = true; $('cxInfo').textContent = dados ? '⏳ Atualizando…' : '⏳ Carregando da planilha…';
    App.ler('caixa').then(j => {
      if (meu !== pedido) return; buscando = false;
      if (!j.ok) throw new Error(j.erro);
      const igual = JSON.stringify(dados) === JSON.stringify(j); dados = j; dono = quem; $('cxInfo').textContent = ''; if (!igual) desenhar();
    }).catch(e => { if (meu !== pedido) return; buscando = false; $('cxInfo').textContent = '⚠ Não consegui ' + (dados ? 'atualizar' : 'carregar') + '. Motivo: ' + App.motivo(e) + '. Volte e abra de novo.'; });
  }
  // Tocou em Fluxo: mostra o que tem e lê de novo, porque uma conta pode ter sido paga agora.
  document.addEventListener('abaCaixa', () => { if (dados) desenhar(); carregar(); });
  document.addEventListener('tela', () => {
    pedido++; buscando = false; aberto = ''; $('cxInfo').textContent = '';
    if (!App.ehDono() || (App.sessao() || {}).id !== dono) dados = null; // saiu ou trocou de pessoa: apaga da memória
    $('cxForm').reset(); $('cxForm').hidden = true; erro(''); $('cxCorpo').innerHTML = ''; $('cxSaldoBtn').hidden = true;
  });
})();
