// Financeiro › Resultado (só Gestão). Mês: quanto ainda dá para comprar de cada categoria. Semana: vendas menos taxas, mercadoria e contas.
// Só leitura; nada fica no celular.
(function () {
  const $ = id => document.getElementById(id);
  const esc = t => String(t == null ? '' : t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const reais = v => (v < 0 ? '-' : '') + 'R$ ' + Math.abs(Math.round(v)).toString().replace(/\B(?=(\d{3})+$)/g, '.'); // sem centavos: é estimativa
  const MES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const TAXA = ['cred', 'deb', 'vale', 'pix', 'ifood'];
  const FOLGA = 0.9; // enquanto o mês não acaba, conta com 90% da previsão de vendas (a mesma folga da planilha da franquia)
  const POUCO = 0.2; // mercadoria abaixo de 20% das vendas: quase certo que falta nota
  const PERTO = 0.8; // a partir de 80% do limite, avisa
  const dt = s => new Date(s + 'T12:00:00Z'), iso = d => d.toISOString().slice(0, 10);
  const mais = (s, n) => { const d = dt(s); d.setUTCDate(d.getUTCDate() + n); return iso(d); };
  const dif = (a, b) => Math.round((dt(b) - dt(a)) / 864e5);
  const dm = s => s.slice(8, 10) + '/' + s.slice(5, 7), segunda = s => mais(s, -((dt(s).getUTCDay() + 6) % 7));
  const fimMes = s => { const d = dt(s.slice(0, 7) + '-01'); d.setUTCMonth(d.getUTCMonth() + 1); d.setUTCDate(0); return iso(d); };
  const soma = (l, f) => l.reduce((s, x) => s + f(x), 0);
  const nomeCat = c => c.charAt(0) + c.slice(1).toLowerCase();
  let dados = null, modo = 'M', ref = '', pedido = 0;

  const periodo = () => modo === 'S' ? [segunda(ref), mais(segunda(ref), 6)] : [ref.slice(0, 7) + '-01', fimMes(ref)];
  const entre = (l, a, b) => l.filter(x => x.d >= a && x.d <= b);
  const lin = (t, v, sub, cls) => '<div class="linha' + (cls ? ' ' + cls : '') + '"><span>' + t + (sub ? '<small class="nota">' + sub + '</small>' : '') + '</span><b>' + v + '</b></div>';

  /* ---------- Limite de compras do mês ---------- */
  function limites(ini, fim) {
    const vendas = entre(dados.vendas, ini, fim), compras = entre(dados.compras, ini, fim), aberto = fim >= dados.hoje;
    if (!dados.franquia) return '';
    if (!dados.metas.length) return '<p class="aviso">Não consegui ler as metas na cópia da franquia (aba "CMV"). Tente de novo mais tarde.</p>';
    let base = soma(vendas, v => v.b), de = 'Vendas do mês: ' + reais(base);
    if (aberto) {
      const dias = +fim.slice(8, 10);
      if (vendas.length) { base = base / vendas.length * dias * FOLGA; de = 'Previsão de vendas do mês: ' + reais(base) + ' (média de ' + vendas.length + (vendas.length === 1 ? ' dia' : ' dias') + ', com 10% de folga)'; }
      else { const a = mais(ini, -1); base = soma(entre(dados.vendas, a.slice(0, 7) + '-01', a), v => v.b) * FOLGA; de = 'Ainda sem vendas no mês. Uso as do mês passado, com 10% de folga'; }
    }
    if (!base) return '<p class="info">Sem vendas para calcular o limite deste mês.</p>';
    const gasto = {}, pago = {}; compras.forEach(c => { gasto[c.c] = (gasto[c.c] || 0) + c.v; if (c.pago) pago[c.c] = true; });
    const cats = dados.metas.map(m => ({ c: m.c, p: m.p, lim: base * m.p, g: gasto[m.c] || 0 })).sort((a, b) => b.g / b.lim - a.g / a.lim || b.lim - a.lim);
    const total = soma(cats, c => c.lim), comprou = soma(compras, c => c.v), resta = total - comprou, sem = dif(dados.hoje, fim) + 1;
    const cartao = c => {
      const r = c.lim - c.g, u = c.g / c.lim, passou = r < 0, perto = !passou && u >= PERTO;
      return '<div class="rs-cat' + (passou || perto ? ' alerta' : '') + '"><b>' + esc(nomeCat(c.c)) + '</b><div class="rs-barra" aria-hidden="true"><i style="width:' + Math.min(100, Math.round(u * 100)) + '%"></i></div>' +
        '<b>' + (passou ? '✕ Passou ' + reais(-r) : (perto ? '⚠ Perto do limite: ' : '✓ ') + (aberto ? 'ainda pode ' : 'sobrou ') + reais(r)) + '</b>' +
        '<small class="nota">Comprou ' + reais(c.g) + ' de ' + reais(c.lim) + ' (meta ' + String(Math.round(c.p * 1000) / 10).replace('.', ',') + '%)' + (pago[c.c] && ini >= dados.comecoNotas ? ', pelo que foi pago' : '') + '</small></div>';
    };
    const outras = compras.filter(c => !dados.metas.some(m => m.c === c.c));
    return '<h2 class="secao">Limite de compras do mês</h2>' + avisoNotas(ini, fim, vendas) + '<div class="hi-fech' + (resta < 0 ? ' alerta' : '') + '">' +
      lin(resta < 0 ? '✕ Passou' : aberto ? 'Ainda pode comprar' : 'Sobrou', reais(Math.abs(resta)), '', 'grande') +
      lin('Já comprou', reais(comprou)) + lin('Limite do mês', reais(total), String(Math.round(total / base * 1000) / 10).replace('.', ',') + '% das vendas, com embalagens') +
      (aberto && resta > 0 && sem > 7 ? lin('Por semana, até o fim do mês', reais(resta / (sem / 7))) : '') + '<small class="nota">' + de + '</small></div>' +
      '<h2 class="secao">Por categoria</h2>' + cats.map(cartao).join('') +
      (outras.length ? '<p class="nota">Sem categoria no Cadastro: ' + reais(soma(outras, c => c.v)) + '.</p>' : '');
  }

  // As notas entram depois da compra. Se pararam dias antes da última venda, o gasto mostrado está menor que o real.
  function notasEmDia(ini, fim, vendas) {
    if (fim < dados.comecoNotas) return true; // meses de antes das notas: vale o que foi pago
    const ate = vendas.length ? vendas[vendas.length - 1].d : fim;
    return !!dados.ultimaNota && dados.ultimaNota >= mais(ate, -4);
  }
  function avisoNotas(ini, fim, vendas) {
    if (notasEmDia(ini, fim, vendas)) return '';
    return '<p class="aviso">Notas lançadas só até ' + (dados.ultimaNota ? dm(dados.ultimaNota) : '(nenhuma)') + '. O que foi comprado depois ainda não aparece aqui.</p>';
  }

  /* ---------- Resultado ---------- */
  // Custo real = compras entre as duas contagens - quanto o estoque cresceu.
  function custoReal(ini, fim) {
    if (fim >= dados.hoje || ini < mais(dados.comecoNotas, -3)) return null; // a contagem pode ser do fim de semana antes da 1ª nota
    const perto = (alvo, max) => dados.contagens.filter(c => Math.abs(dif(c.d, alvo)) <= max).sort((a, b) => Math.abs(dif(a.d, alvo)) - Math.abs(dif(b.d, alvo)))[0];
    const max = modo === 'S' ? 1 : 4, a = perto(mais(ini, -1), max), b = perto(fim, max); if (!a || !b || a.d >= b.d) return null;
    const v = soma(entre(dados.compras, mais(a.d, 1), b.d).filter(c => c.c !== 'EMBALAGENS'), c => c.v) - soma(entre(dados.contagens, mais(a.d, 1), b.d), c => c.dif);
    return v > 0 ? { v, a: a.d, b: b.d } : null;
  }
  function resultado(ini, fim) {
    const vendas = entre(dados.vendas, ini, fim), titulo = '<h2 class="secao">' + (modo === 'S' ? 'Resultado da semana' : 'Resultado do mês') + '</h2>';
    if (!vendas.length) return titulo + '<p class="info">Nenhuma venda lançada ' + (modo === 'S' ? 'nesta semana' : 'neste mês') + '.</p>';
    const tot = soma(vendas, v => v.b), pct = v => Math.round(v / tot * 100) + '% das vendas';
    const faltaTaxa = TAXA.some(k => dados.taxas[k] === undefined && vendas.some(v => v[k])), taxas = soma(vendas, v => soma(TAXA, k => (v[k] || 0) * (dados.taxas[k] || 0)));
    const compras = soma(entre(dados.compras, ini, fim).filter(c => c.c !== 'EMBALAGENS'), c => c.v), emDia = notasEmDia(ini, fim, vendas), real = emDia ? custoReal(ini, fim) : null;
    const cmv = real ? real.v : compras, doMes = modo === 'M' && dados.contasMes[ini.slice(0, 7)], contas = doMes || dados.contasDia * vendas.length, sobra = tot - taxas - cmv - contas, pouco = emDia && cmv < tot * POUCO, completo = emDia && !pouco && dados.contasDia > 0 && !faltaTaxa;
    const passados = dif(ini, fim < dados.hoje ? fim : mais(dados.hoje, -1)) + 1, faltam = passados - vendas.filter(v => v.d < dados.hoje).length;
    const parcial = [];
    if (fim >= dados.hoje) parcial.push(modo === 'S' ? 'a semana não acabou' : 'o mês não acabou');
    if (faltam > 0) parcial.push('faltam as vendas de ' + faltam + (faltam === 1 ? ' dia' : ' dias'));
    if (!emDia) parcial.push('faltam as notas depois de ' + (dados.ultimaNota ? dm(dados.ultimaNota) : 'tudo'));
    if (pouco) parcial.push('mercadoria muito baixa para as vendas, parece faltar nota');
    if (emDia && !real && fim >= dados.comecoNotas && fim < dados.hoje) parcial.push('sem contagem de estoque no começo ou no fim');
    if (faltaTaxa) parcial.push('falta uma taxa na aba "Taxas"');
    return titulo + '<div class="hi-fech">' + lin('Vendas', reais(tot), vendas.length + (vendas.length === 1 ? ' dia' : ' dias')) + lin('− Taxas', reais(taxas), 'cartão e iFood, estimadas') +
      lin(real ? '− CMV (o que foi usado)' : '− Compras de mercadoria', reais(cmv), pct(cmv) + (!real && fim < dados.comecoNotas ? ', pelo que foi pago' : '') + (real ? ', pela contagem de ' + dm(real.a) + ' a ' + dm(real.b) : '')) +
      lin('− Contas e embalagens', dados.contasDia ? reais(contas) : '?', doMes ? 'pagas no mês' : 'média dos últimos 3 meses') +
      (completo ? lin(sobra < 0 ? '✕ Faltou' : '✓ Sobrou', reais(Math.abs(sobra)), pct(Math.abs(sobra)), 'grande') : '') + '</div>' +
      (parcial.length ? '<p class="aviso">' + (completo ? 'Parcial: ' : 'Ainda não dá para dizer quanto sobrou: ') + parcial.join('; ') + '.</p>' : '');
  }

  function desenhar() {
    $('rsNav').hidden = !dados; if (!dados) { $('rsCorpo').innerHTML = ''; return; }
    const [ini, fim] = periodo(), cedo = dados.vendas.length ? dados.vendas[0].d : dados.hoje;
    ['M', 'S'].forEach(m => $('rs' + m).setAttribute('aria-selected', m === modo));
    $('rsNome').textContent = modo === 'S' ? dm(ini) + ' a ' + dm(fim) : MES[+ini.slice(5, 7) - 1] + ' de ' + ini.slice(0, 4);
    $('rsDepois').disabled = fim >= dados.hoje; $('rsAntes').disabled = mais(ini, -1).slice(0, 7) <= cedo.slice(0, 7) && modo === 'M' || ini <= cedo; // o 1º mês lido vem cortado
    $('rsCorpo').innerHTML = (dados.franquia ? '' : '<p class="aviso">Não consegui abrir a cópia da franquia: faltam as metas, as contas e as vendas antigas.</p>') + (modo === 'M' ? limites(ini, fim) : '') + resultado(ini, fim);
  }
  // Trocou entre mês e semana dentro do período atual: vai para o de hoje.
  const trocar = m => { const [a, b] = periodo(); if (dados.hoje >= a && dados.hoje <= b) ref = dados.hoje; modo = m; desenhar(); };
  $('rsM').onclick = () => trocar('M'); $('rsS').onclick = () => trocar('S');
  const andar = n => { const [a, b] = periodo(); ref = n < 0 ? mais(a, -1) : mais(b, 1); if (ref > dados.hoje) ref = dados.hoje; desenhar(); };
  $('rsAntes').onclick = () => andar(-1); $('rsDepois').onclick = () => andar(1);

  document.addEventListener('abaResultado', async () => {
    if (dados) return;
    if (!navigator.onLine || !CONFIG.APPS_SCRIPT_URL) { $('rsInfo').textContent = '⚠ Sem internet. O resultado não fica guardado no celular.'; return; }
    const meu = ++pedido; $('rsInfo').textContent = '⏳ Calculando… pode levar alguns segundos.';
    try {
      const j = await App.ler('resultado'); if (meu !== pedido || $('tela-financeiro').hidden) return;
      if (!j.ok) throw new Error(j.erro);
      dados = j; ref = j.hoje; $('rsInfo').textContent = ''; desenhar();
    } catch (e) { if (meu === pedido) $('rsInfo').textContent = '⚠ Não consegui carregar. Motivo: ' + App.motivo(e) + '. Volte e abra de novo.'; }
  });
  document.addEventListener('tela', () => { pedido++; dados = null; modo = 'M'; $('rsInfo').textContent = ''; desenhar(); });
})();
