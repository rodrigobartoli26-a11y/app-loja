// Financeiro › Fluxo de caixa (só Gestão): saldo do banco e previsão dos próximos 30 dias. Quem calcula é a planilha "Gestão do mês" (Caixa.gs); aqui só mostra.
// O saldo chega sozinho dos bancos (robô, todo dia de manhã); só dá para digitar quando ele para. Nada fica gravado no celular; enquanto a Gestão usa o app, a última previsão fica na memória.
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
  let dados = null, dono = '', aberto = '', todos = false, pedido = 0, buscando = false, ocupado = false;

  // O robô lê o saldo todo dia de manhã. Mais de 2 dias sem chegar: ele parou, e aí aparece o botão de digitar.
  const PAROU = 2, semRobo = () => dados.velho || !dados.saldo.dia || dif(dados.saldo.dia, dados.hoje) > PAROU;
  const SEMANA = 7; // dias à vista no Dia a dia, antes de "Ver todos"

  function desenhar() {
    $('cxSaldoBtn').hidden = !dados || !$('cxForm').hidden || !semRobo();
    if (!dados) { $('cxCorpo').innerHTML = ''; return; }
    const s = dados.saldo;
    const saldo = '<div class="hi-fech">' + lin('Saldo na conta', cent(s.v), s.dia ? 'C6 + Santander, no fim de ' + dia(s.dia) : '', 'grande') + '</div>' +
      (semRobo() ? '<p class="aviso">' + (s.dia ? 'O saldo não chega dos bancos desde ' + dm(s.dia) + '.' : 'O saldo ainda não chegou dos bancos.') + ' O computador precisa estar ligado antes das 10h. Se não der, toque em "Digitar o saldo".' + (dados.velho ? ' Com um saldo tão antigo não dá para fazer a previsão.' : '') + '</p>' : '');
    const reserva = Dobra.html('cxReserva', 'Reserva da Stone', cent(s.reserva), '<p class="nota">Emergência: fica fora do saldo e da previsão.' + (s.reservaDia ? ' Valor de ' + dm(s.reservaDia) + '.' : '') + ' A Stone não está ligada ao app: atualize uma vez por mês.</p><button type="button" class="btn-acao" data-reserva>✏ Atualizar o valor</button>');
    if (dados.velho) { $('cxCorpo').innerHTML = saldo + reserva; return; }
    const l = dados.dias, menor = l.reduce((a, b) => b.saldo < a.saldo ? b : a), fim = l[l.length - 1], falta = s.minimo - menor.saldo, abaixo = l.filter(d => d.saldo < s.minimo).length;
    const cor = v => v < 0 ? 'ruim' : v < s.minimo ? 'rs-alerta' : 'bom';
    const frase = menor.saldo < 0 ? '✕ Vai faltar dinheiro nesse dia' : falta > 0 ? '⚠ Fica ' + reais(falta) + ' abaixo do mínimo' : '✓ Fica acima do mínimo';
    const pend = dados.contas.filter(c => c.s === 'Vencida'), semV = dados.contas.filter(c => c.s === 'Sem vencimento');
    const linha = d => {
      const ab = aberto === d.d, contas = dados.contas.filter(c => c.d === d.d);
      return '<button type="button" class="cx-dia" data-d="' + d.d + '" aria-expanded="' + ab + '"><span>' + (ab ? '▾ ' : '▶ ') + dia(d.d) + (d === menor ? '<small>mais apertado</small>' : '') + '</span><b class="' + cor(d.saldo) + '">' + (d.saldo < 0 ? '✕ ' : d.saldo < s.minimo ? '⚠ ' : '✓ ') + reais(d.saldo) + '</b></button>' +
        (ab ? '<div class="cx-det">' + lin('Entra das vendas', reais(d.entra)) + contas.map(c => lin(esc((App.contas ? App.contas.nome({ oque: c.n }) : [c.n]).filter(Boolean).join(' ')), reais(-c.v), c.s ? { Vencida: '⚠ vencida', Paga: '✓ paga', 'Sem vencimento': 'sem vencimento' }[c.s] || '' : '')).join('') + (d.compras ? lin('Compras novas e diárias', reais(-d.compras), 'estimativa') : '') + '</div>' : '');
    };
    const mostra = todos ? l : l.slice(0, SEMANA);
    $('cxCorpo').innerHTML = saldo +
      (dados.contasErro ? '<p class="aviso">Não consegui ler as contas a pagar agora. A previsão usa as da última vez.</p>' : '') +
      '<h2 class="secao">Dia mais apertado</h2><div class="hi-fech">' + '<div class="rs-topo"><div><small>' + dia(menor.d) + '</small><strong class="' + cor(menor.saldo) + '">' + reais(menor.saldo) + '</strong></div><div><small>Mínimo na conta</small><strong>' + reais(s.minimo) + '</strong></div></div><p class="rs-frase ' + cor(menor.saldo) + '">' + frase + '</p>' +
      (abaixo ? '<small class="nota">' + abaixo + ' de ' + l.length + ' dias abaixo do mínimo.</small>' : '') + '</div>' +
      (pend.length ? '<p class="aviso">' + (pend.length === 1 ? '1 conta vencida entra' : pend.length + ' contas vencidas entram') + ' como se você fosse pagar ' + (pend[0].d === dados.hoje ? 'hoje' : 'amanhã') + ': ' + reais(soma(pend, c => c.v)) + '. Já pagou? Marque em Contas.</p>' : '') +
      Dobra.html('cxDias', 'Dia a dia', 'até ' + dm(fim.d), mostra.map(linha).join('') + (l.length > SEMANA ? '<button type="button" class="btn-link" data-todos>' + (todos ? 'Ver só os próximos ' + SEMANA + ' dias' : 'Ver todos os ' + l.length + ' dias') + '</button>' : '') + '<p class="nota">Saldo previsto no fim de cada dia. Toque no dia para ver o que entra e o que sai.</p>') +
      Dobra.html('cxConta', 'O que entra e sai', reais(fim.saldo) + ' em ' + dm(fim.d), lin('Começa ' + (l[0].d === dados.hoje ? 'hoje' : 'amanhã') + ' com', reais(l[0].saldo - l[0].entra + l[0].contas + l[0].compras), l[0].d === dados.hoje ? 'saldo dos bancos mais o que entrou e saiu depois, estimado' : '') + lin('+ Entra das vendas', reais(soma(l, d => d.entra)), 'já sem as taxas') + lin('− Contas a pagar', reais(soma(l, d => d.contas))) + lin('− Compras novas e diárias', reais(soma(l, d => d.compras)), 'estimativa') + lin('Saldo em ' + dm(fim.d), reais(fim.saldo)) +
        '<p class="nota">Cartão e Pix caem no dia seguinte e o iFood, às quartas. Compras novas são pagas 7 dias depois.' + (semV.length ? ' Contas sem vencimento (' + reais(soma(semV, c => c.v)) + ') entram já no primeiro dia.' : '') + ' O pró-labore não está nas saídas. Tudo vem da planilha Gestão do mês.</p>') +
      Dobra.html('cxPro', 'Pró-labore (estimativa)', reais(dados.prolabore), lin('Dá para tirar hoje', reais(dados.prolabore), '', 'grande') + '<p class="nota">' + (dados.prolabore > 0 ? 'Sem deixar a conta abaixo de ' + reais(s.minimo) + ' em nenhum dia da previsão, e sem passar do resultado previsto do mês (' + reais(dados.resultado) + ').' : falta >= 0 ? 'Tirar agora deixaria a conta abaixo do mínimo de ' + reais(s.minimo) + '.' : 'O mês não deve dar lucro.') + ' A regra ainda depende de você e do seu sócio.</p>') + reserva;
  }
  $('cxCorpo').addEventListener('click', e => {
    if (e.target.closest('[data-reserva]')) return abrir(true);
    if (e.target.closest('[data-todos]')) { todos = !todos; desenhar(); return $('cxCorpo').querySelector('[data-todos]').focus({ preventScroll: true }); }
    const b = e.target.closest('[data-d]'); if (!b) return; aberto = aberto === b.dataset.d ? '' : b.dataset.d; desenhar(); const n = $('cxCorpo').querySelector('[data-d="' + b.dataset.d + '"]'); if (n) n.focus({ preventScroll: true });
  });

  // ---------- Digitar: o saldo (só quando o robô para) ou a reserva da Stone ----------
  let soReserva = false;
  const erro = m => { $('cxErro').textContent = m; $('cxErro').hidden = !m; };
  function fechar() { $('cxForm').reset(); $('cxForm').hidden = true; erro(''); desenhar(); }
  function abrir(res) {
    soReserva = res; $('cxForm').reset(); erro(''); $('cxForm').hidden = false; $('cxBancos').hidden = res; $('cxStone').hidden = !res;
    $('cxDia').value = $('cxDia').max = dados.hoje; $('cxDia').min = new Date(dt(dados.hoje) - 25 * 864e5).toISOString().slice(0, 10);
    $('cxRes').value = dados.saldo.reserva.toFixed(2).replace('.', ','); desenhar(); $(res ? 'cxRes' : 'cxC6').focus(); $('cxForm').scrollIntoView({ block: 'center' });
  }
  $('cxSaldoBtn').onclick = () => abrir(false);
  $('cxCancelar').onclick = fechar;
  $('cxForm').addEventListener('submit', async e => {
    e.preventDefault(); if (ocupado) return;
    let d, txt;
    if (soReserva) {
      const reserva = num($('cxRes').value); if (isNaN(reserva) || reserva < 0) return erro('Confira o valor da reserva da Stone.');
      d = { reserva }; txt = 'A reserva da Stone está certa?\n\n' + cent(reserva);
    } else {
      const c6 = num($('cxC6').value), santander = num($('cxSan').value), q = $('cxDia').value;
      if (isNaN(c6) || isNaN(santander)) return erro('Coloque o saldo dos dois bancos. Se estiver zerado, coloque 0.');
      if (!q || q > dados.hoje || q < $('cxDia').min) return erro('Confira o dia: até hoje, no máximo 25 dias atrás.');
      d = { dia: q, c6, santander }; txt = 'O saldo está certo?\n\nC6: ' + cent(c6) + '\nSantander: ' + cent(santander) + '\nTotal: ' + cent(c6 + santander) + '\nNo fim de ' + dia(q);
    }
    erro('');
    if (!await App.confirmar(txt, '✓ Salvar', 'Voltar')) return;
    if (!navigator.onLine) return App.toast('⚠ Precisa de internet para salvar.');
    ocupado = true; pedido++; buscando = false; let j;
    try { j = await App.comPin('caixaSaldo', d); } catch (er) { return App.toast('⚠ Sem conexão. Confira se o valor mudou e tente de novo.'); } finally { ocupado = false; }
    if (j.sessao || !App.ehDono()) return;
    if (!j.ok) return App.toast('⚠ ' + (j.erro || 'Não consegui salvar.'));
    dados = j; dono = (App.sessao() || {}).id; $('cxInfo').textContent = ''; App.toast(soReserva ? '✓ Reserva salva.' : '✓ Saldo salvo.'); fechar();
  });

  // ---------- Ler ----------
  function carregar() {
    if (buscando || ocupado) return;
    if (!navigator.onLine || !CONFIG.APPS_SCRIPT_URL) { $('cxInfo').textContent = '⚠ Sem internet. O fluxo de caixa não fica guardado no celular.'; return; }
    const meu = ++pedido, quem = (App.sessao() || {}).id; buscando = true; $('cxInfo').textContent = '';
    App.ler('caixa', null, !!dados).then(j => {
      if (meu !== pedido) return; buscando = false;
      if (!j.ok) throw new Error(j.erro);
      const igual = JSON.stringify(dados) === JSON.stringify(j); dados = j; dono = quem; $('cxInfo').textContent = ''; if (!igual) desenhar();
    }).catch(e => { if (meu !== pedido) return; buscando = false; $('cxInfo').textContent = '⚠ Não consegui ' + (dados ? 'atualizar' : 'carregar') + '. Motivo: ' + App.motivo(e) + '. Volte e abra de novo.'; });
  }
  // Tocou em Fluxo: mostra o que tem e lê de novo, porque uma conta pode ter sido paga agora.
  document.addEventListener('abaCaixa', () => { if (dados) desenhar(); carregar(); });
  document.addEventListener('tela', () => {
    pedido++; buscando = false; aberto = ''; todos = false; $('cxInfo').textContent = '';
    if (!App.ehDono() || (App.sessao() || {}).id !== dono) dados = null; // saiu ou trocou de pessoa: apaga da memória
    $('cxForm').reset(); $('cxForm').hidden = true; erro(''); $('cxCorpo').innerHTML = ''; $('cxSaldoBtn').hidden = true;
  });
})();
