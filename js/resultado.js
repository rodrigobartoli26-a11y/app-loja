// Financeiro › CMV e DRE (só Gestão). No mês aberto, a base é a planilha "Gestão do mês" (dados.gestao, Gestao.gs): DRE por competência e CMV real pelas contagens. Nos outros meses e sem ela, a conta de antes.
// CMV: gasto do mês por categoria contra a meta; o número principal é SEM embalagens (como em Ajustes › Metas), e elas vêm à parte. DRE: mês pela cópia da franquia, semana pela conta do app.
// Lê um mês por vez: o atual ao abrir o Financeiro; outro mês só quando a pessoa muda. Só leitura; nada fica gravado no celular. Enquanto a Gestão está usando o app, o último resultado fica na memória, para abrir na hora.
(function () {
  const $ = id => document.getElementById(id);
  const esc = t => String(t == null ? '' : t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const reais = v => (v < 0 ? '-' : '') + 'R$ ' + Math.abs(Math.round(v)).toString().replace(/\B(?=(\d{3})+$)/g, '.'); // sem centavos: é estimativa
  const MES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const EMB = 'EMBALAGENS';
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
  const pct1 = v => (Math.round(v * 1000) / 10).toFixed(1).replace('.', ',') + '%';
  let dados = null, meses = {}, aba = 'R', modo = 'M', ref = '', pedido = 0, abertos = {}, dono = '', buscando = '', faltando = false; // faltando: o mês pedido ainda não está na memória

  const periodo = () => aba === 'D' && modo === 'S' ? [segunda(ref), mais(segunda(ref), 6)] : [ref.slice(0, 7) + '-01', fimMes(ref)];
  const entre = (l, a, b) => l.filter(x => x.d >= a && x.d <= b);
  const lin = (t, v, sub, cls) => '<div class="linha' + (cls ? ' ' + cls : '') + '"><span>' + t + (sub ? '<small class="nota">' + sub + '</small>' : '') + '</span><b>' + v + '</b></div>';

  /* ---------- Limite de compras do mês ---------- */
  function limites(ini, fim) {
    const vendas = entre(dados.vendas, ini, fim), compras = entre(dados.compras, ini, fim), aberto = fim >= dados.hoje;
    if (!dados.franquia) return '';
    const G = dados.gestao;
    if (!dados.metas.length) return '<p class="aviso">Não consegui ler as metas na cópia da franquia (aba "CMV"). Tente de novo mais tarde.</p>';
    let base = soma(vendas, v => v.b), de = 'Vendas do mês: ' + reais(base);
    if (aberto) {
      const dias = +fim.slice(8, 10);
      if (vendas.length) { base = base / vendas.length * dias * FOLGA; de = 'Previsão de vendas do mês: ' + reais(base) + ' (média de ' + vendas.length + (vendas.length === 1 ? ' dia' : ' dias') + ', com 10% de folga)'; }
      else { const a = mais(ini, -1); base = soma(entre(dados.vendas, a.slice(0, 7) + '-01', a), v => v.b) * FOLGA; de = 'Ainda sem vendas no mês. Uso as do mês passado, com 10% de folga'; }
    }
    if (G) { base = G.base; de = 'Previsão de vendas do mês, com folga: ' + reais(base) + '. Conta da planilha Gestão do mês'; }
    if (!base) return '<p class="info">Sem vendas para calcular o limite deste mês.</p>';
    const gasto = {}, pago = {}; compras.forEach(c => { gasto[c.c] = (gasto[c.c] || 0) + c.v; if (c.pago) pago[c.c] = true; });
    const cats = dados.metas.map(m => ({ c: m.c, p: m.p, lim: base * m.p, g: gasto[m.c] || 0 })).sort((a, b) => b.p - a.p); // ordem fixa: a que mais pesa no CMV primeiro
    const emb = c => c.c === EMB, tudo = soma(compras, c => c.v), metaTudo = soma(cats, c => c.p), semEmb = cats.filter(c => !emb(c));
    const total = soma(semEmb, c => c.lim), comprou = tudo - (gasto[EMB] || 0), resta = total - comprou, dias = dif(dados.hoje, fim) + 1;
    const real = soma(vendas, v => v.b), meta = total / base;
    const dm0 = dados.dre[ini.slice(0, 7)], pagou = dm0 && ini >= dados.comecoNotas ? soma(Object.keys(dm0.cmv).filter(k => k !== EMB), k => dm0.cmv[k]) : 0;
    const barra = (p, m) => { const max = Math.max(p, m) * 1.08; return '<div class="rs-barra" aria-hidden="true"><i style="width:' + (p / max * 100).toFixed(1) + '%"></i><u style="left:' + (m / max * 100).toFixed(1) + '%"></u></div>'; };
    const linha = c => {
      const r = c.lim - c.g, passou = r < 0, perto = aberto && !passou && c.g / c.lim >= PERTO;
      return '<div class="rs-cat"><div class="linha"><span>' + esc(nomeCat(c.c)) + '</span><b><em>' + pct1(c.g / base) + '</em> ' + reais(c.g) + '</b></div>' + barra(c.g / base, c.p) +
        '<div class="linha rs-sub"><span>meta ' + pct1(c.p) + (pago[c.c] && ini >= dados.comecoNotas ? ', pelo que foi pago' : '') + '</span><span' + (passou ? ' class="ruim"' : perto ? ' class="rs-alerta"' : '') + '>' +
        (passou ? '✕ passou ' + reais(-r) : (perto ? '⚠ ' : '✓ ') + (aberto ? 'ainda pode ' : 'sobrou ') + reais(r)) + '</span></div></div>';
    };
    // Resumo da parte fechada: quantas passaram do limite; se nenhuma, quantas estão perto.
    const situacao = l => { const p = l.filter(c => c.g > c.lim).length, q = l.filter(c => aberto && c.g <= c.lim && c.g / c.lim >= PERTO).length; return p ? ['✕ ' + (l.length === 1 ? 'passou' : p + (p === 1 ? ' passou' : ' passaram')), 'ruim'] : q ? ['⚠ ' + (l.length === 1 ? 'perto do limite' : q + ' perto do limite'), 'rs-alerta'] : ['✓ dentro do limite', 'bom']; };
    const sitC = situacao(semEmb), sitE = situacao(cats.filter(emb));
    const outras = compras.filter(c => !dados.metas.some(m => m.c === c.c));
    const topo = !G ? '<div class="hi-fech"><div class="rs-topo"><div><small>CMV sem embalagens</small><strong>' + pct1(comprou / base) + '</strong></div><div><small>Meta</small><strong>' + pct1(meta) + '</strong></div></div>' + barra(comprou / base, meta) : cmvReal(G, barra) + '<h2 class="secao">Compras do mês</h2><div class="hi-fech">';
    return avisoNotas(ini, fim, vendas) + topo +
      '<p class="rs-frase ' + (resta < 0 ? 'ruim' : 'bom') + '">' + (resta < 0 ? '✕ Passou ' : aberto ? '✓ Ainda pode comprar ' : '✓ Sobrou ') + reais(Math.abs(resta)) + '</p>' +
      lin('Comprou no mês', reais(comprou), ini >= dados.comecoNotas ? 'pela data da nota' : '') + (pagou ? lin('Pagou no mês', reais(pagou), 'pela data do pagamento, igual à planilha da franquia') : '') + lin('Limite do mês', reais(total)) +
      (aberto && resta > 0 && dias > 7 ? lin('Por semana, até o fim do mês', reais(resta / (dias / 7))) : '') + (aberto && real && !G ? lin('Sobre as vendas até agora', pct1(comprou / real)) : '') + '<small class="nota">' + de + '</small></div>' +
      Dobra.html('rsCats', G ? 'Compras por categoria' : 'Por categoria', sitC[0], semEmb.map(linha).join('') + '<p class="nota">O risco branco na barra é a meta.' + (G ? ' Aqui a % é do que foi comprado sobre a previsão de vendas. Não é o CMV real.' : '') + '</p>', sitC[1]) +
      Dobra.html('rsEmb', 'Embalagens', sitE[0], cats.filter(emb).map(linha).join('') + (G ? lin('Compras com embalagens', reais(tudo), 'limite ' + reais(base * metaTudo)) : lin('CMV com embalagens', pct1(tudo / base) + ' · ' + reais(tudo), 'meta ' + pct1(metaTudo))), sitE[1]) + '<button type="button" class="btn-link" data-meta>✏ Mudar a meta do CMV</button>' +
      (outras.length ? '<p class="nota">Sem categoria no Cadastro: ' + reais(soma(outras, c => c.v)) + '.</p>' : '');
  }

  // O que a mercadoria custou de verdade: estoque do começo + compras - estoque do fim, sobre a venda entre as contagens.
  function cmvReal(G, barra) {
    const [m, w] = G.cmv, frase = c => '<p class="rs-frase ' + (c.p > c.meta ? 'ruim">✕ Acima da meta' : 'bom">✓ Dentro da meta') + '</p>';
    return '<div class="hi-fech"><div class="rs-topo"><div><small>CMV real do mês</small><strong>' + pct1(m.p) + '</strong></div><div><small>Meta</small><strong>' + pct1(m.meta) + '</strong></div></div>' + barra(m.p, m.meta) + frase(m) +
      lin('Última semana', (w.p > w.meta ? '✕ ' : '✓ ') + pct1(w.p), 'contagens de ' + dm(w.de) + ' e ' + dm(w.ate)) + '<small class="nota">Sem embalagens. O que foi usado entre as contagens de ' + dm(m.de) + ' e ' + dm(m.ate) + ', sobre as vendas desses dias.</small></div>';
  }

  /* ---------- DRE por competência, da planilha Gestão do mês ---------- */
  const GRUPO = ['Pessoal', 'Ocupação', 'Administrativo', 'Outros']; // grupos da aba Custos
  // Ponto de equilíbrio: a planilha calcula (aba DRE, linhas 19 a 21), aqui só mostra.
  function equilibrio(G, venda) {
    const [min, media] = G.equilibrio || [], falta = G.minimo - venda;
    return Dobra.html('rsPe', 'Ponto de equilíbrio', min ? reais(min) + ' por dia' : reais(G.minimo), (min ? lin('Precisa vender por dia', reais(min), 'para pagar os custos do mês, sem lucro nem prejuízo', 'grande') + lin('Média por dia até agora', (media < min ? '✕ ' : '✓ ') + reais(media), '', media < min ? 'ruim' : 'bom') : '') +
      lin('No mês inteiro', reais(G.minimo), falta > 0 ? 'faltam ' + reais(falta) : '✓ as vendas do mês já passaram desse valor'));
  }
  function dreGestao(G) {
    const aberto = G.ate.slice(0, 7) === dados.hoje.slice(0, 7); // mês fechado não é mais parcial
    const venda = G.dre[0].v, prev = G.dre[0].p, res = G.dre[G.dre.length - 1], limpo = n => n.replace(/^\([−=]\)\s*/, ''), sinal = v => (v < 0 ? '✕ Faltou ' : '✓ Sobrou ') + reais(Math.abs(v)), cor = v => v < 0 ? 'ruim' : 'bom';
    const abre = (id, t) => '<button type="button" class="rs-dre forte" data-dre="' + id + '" aria-expanded="' + !!abertos[id] + '"><span>' + (abertos[id] ? '▾ ' : '▶ ') + t + '</span>';
    const tabela = (k, total) => G.dre.map((x, i) => {
      const nome = limpo(x.n), v = x[k], fim = i === G.dre.length - 1, custo = x.n.startsWith('(−)'), celulas = '<b>' + reais(custo ? -v : v) + '</b><em>' + pct1(v / total) + '</em>';
      if (fim) return '<div class="rs-dre fim ' + cor(v) + '"><span>' + (k === 'p' ? (v < 0 ? '✕ Deve faltar' : '✓ Deve sobrar') : (v < 0 ? '✕ Faltou' : '✓ Sobrou') + (aberto ? ' (parcial)' : '')) + '</span><b>' + reais(Math.abs(v)) + '</b><em>' + pct1(Math.abs(v) / total) + '</em></div>';
      const g = GRUPO.find(n => custo && nome.startsWith(n)), itens = g && G.custos.filter(c => c.g === g && c[k]), t = nome.charAt(0) + nome.slice(1).replace(/^[A-ZÀ-Ú ]+$/, u => u.toLowerCase());
      if (!itens || !itens.length) return '<div class="rs-dre' + (custo ? '' : ' forte') + '"><span>' + esc(t) + '</span>' + celulas + '</div>';
      return abre('g' + k + g, esc(t)) + celulas + '</button>' + (abertos['g' + k + g] ? itens.sort((a, b) => b[k] - a[k]).map(c => '<div class="rs-dre dentro"><span>' + esc(c.n) + '</span><b>' + reais(-c[k]) + '</b><em>' + pct1(c[k] / total) + '</em></div>').join('') : '');
    }).join('');
    const cab = '<div class="rs-dre cab"><span></span><b>Valor</b><em>% vendas</em></div>', pago = G.comp[G.comp.length - 1].a;
    return '<div class="hi-fech"><div class="rs-topo"><div><small>Resultado até ' + dm(G.ate) + '</small><strong class="' + cor(res.v) + '">' + sinal(res.v) + '</strong></div></div><p class="rs-frase rs-alerta">⚠ ' + (aberto ? 'Parcial, antes' : 'Antes') + ' do pró-labore. Não é dinheiro livre na conta.</p>' +
      lin('Previsão do mês', (res.p < 0 ? '✕ Deve faltar ' : '✓ Deve sobrar ') + reais(Math.abs(res.p)), 'vendas de ' + reais(prev)) + '</div>' + equilibrio(G, venda) +
      '<h2 class="secao">DRE</h2><div class="hi-fech">' + cab + tabela('v', venda) + '</div>' +
      '<div class="hi-fech">' + abre('prev', 'Previsão do mês inteiro') + '<b>' + reais(res.p) + '</b><em></em></button>' + (abertos.prev ? cab + tabela('p', prev) : '') +
      abre('comp', 'Comparar com o que foi pago') + '<b></b><em></em></button>' + (abertos.comp ? '<div class="rs-comp cab"><span></span><b>Pago</b><b>Do mês</b></div>' + G.comp.map((c, i) => '<div class="rs-comp' + (i === G.comp.length - 1 ? ' fim' : '') + '"><span>' + esc(c.n === 'RESULTADO' ? 'Resultado' : c.n) + '</span><b>' + reais(c.a) + '</b><b>' + reais(c.b) + '</b></div>').join('') +
        '<p class="nota">"Pago" conta tudo que saiu da conta neste mês, como na planilha da franquia. "Do mês" conta só o que é deste mês, mesmo que seja pago depois. A diferença é de ' + reais(Math.abs(res.v - pago)) + '.</p>' + lin('Se o 13º e o aluguel dobrado pesassem só em dezembro', reais(G.semDividir)) : '') + '</div>' +
      '<button type="button" class="vd-item" data-fluxo><span>Quanto dá para retirar</span><b>Fluxo de caixa ▶</b></button>' +
      '<p class="nota">Cada venda e cada custo entra no mês em que aconteceu. Tudo vem da planilha Gestão do mês.</p>';
  }

  /* ---------- DRE do mês: mesmas divisões da franquia, mais as taxas ---------- */
  // Ordem das linhas igual em todos os meses: CMV pela meta, o resto pelo total de todos os meses.
  function ordem(bloco) {
    const t = dados.dreTot[bloco] || {};
    const peso = k => { const m = bloco === 'cmv' && dados.metas.find(x => x.c === k); return m ? 1e12 + m.p : t[k] || 0; };
    return (a, b) => peso(b) - peso(a);
  }
  function dre(ini) {
    const d = dados.dre[ini.slice(0, 7)], todo = o => soma(Object.keys(o), k => o[k]);
    if (!d || !todo(d.vendas)) return '<p class="info">Nenhuma venda lançada neste mês na cópia da franquia.</p>';
    const vendas = todo(d.vendas), semLiq = d.semLiq || d.vendas, estima = TAXA.some(k => semLiq[k] && dados.taxas[k]); // o que já caiu na conta usa a taxa real; o resto, a estimada
    const taxas = (d.taxaReal || 0) + soma(TAXA, k => (semLiq[k] || 0) * (dados.taxas[k] || 0)), semTaxa = TAXA.some(k => semLiq[k] && dados.taxas[k] === undefined);
    const cmv = todo(d.cmv), fixo = todo(d.fixo), varia = todo(d.variavel), franquia = vendas - cmv - fixo - varia, res = franquia - taxas;
    const l = (t, v, cls) => '<div class="rs-dre' + (cls ? ' ' + cls : '') + '"><span>' + t + '</span><b>' + reais(v) + '</b><em>' + pct1((cls && cls !== 'forte' ? v : Math.abs(v)) / vendas) + '</em></div>';
    const grupo = (id, t, bloco, v, o = d[bloco]) => '<button type="button" class="rs-dre forte" data-dre="' + id + '" aria-expanded="' + !!abertos[id] + '"><span>' + (abertos[id] ? '▾ ' : '▶ ') + t + '</span><b>' + reais(-v) + '</b><em>' + pct1(v / vendas) + '</em></button>' +
      (abertos[id] ? Object.keys(o).filter(k => o[k]).sort(ordem(bloco)).map(k => '<div class="rs-dre dentro"><span>' + esc(nomeCat(k)) + '</span><b>' + reais(-o[k]) + '</b><em>' + pct1(o[k] / vendas) + '</em></div>').join('') : '');
    const embal = d.cmv[EMB] || 0, semEmb = Object.assign({}, d.cmv, { [EMB]: 0 }), dentro = (t, v) => '<div class="rs-dre dentro"><span>' + t + '</span><b>' + reais(-v) + '</b><em>' + pct1(v / vendas) + '</em></div>';
    const nomes = { cred: 'CRÉDITO', deb: 'DÉBITO', din: 'DINHEIRO', pix: 'PIX', ifood: 'IFOOD', outras: 'OUTRAS' }, formas = {}; Object.keys(d.vendas).sort(ordem('vendas')).forEach(k => { formas[nomes[k]] = -d.vendas[k]; });
    const aberto = ini.slice(0, 7) === dados.hoje.slice(0, 7), parte = aberto || !cmv || !fixo;
    const vGrupo = '<button type="button" class="rs-dre forte" data-dre="v" aria-expanded="' + !!abertos.v + '"><span>' + (abertos.v ? '▾ ' : '▶ ') + 'Vendas</span><b>' + reais(vendas) + '</b><em>100%</em></button>' +
      (abertos.v ? Object.keys(formas).map(k => '<div class="rs-dre dentro"><span>' + (k === 'IFOOD' ? 'iFood' : nomeCat(k)) + '</span><b>' + reais(-formas[k]) + '</b><em>' + pct1(-formas[k] / vendas) + '</em></div>').join('') : '');
    return (parte ? '<p class="aviso">Parcial: vendas lançadas na planilha até ' + dm(d.ate) + (aberto ? '. O mês não acabou e ainda faltam contas.' : '. Parece faltar mercadoria ou contas deste mês.') + '</p>' : '') +
      '<div class="hi-fech"><div class="rs-topo"><div><small>' + (parte ? 'Resultado até agora' : 'Resultado do mês') + '</small><strong class="' + (res < 0 ? 'ruim' : 'bom') + '">' + (res < 0 ? '✕ Faltou ' : '✓ Sobrou ') + reais(Math.abs(res)) + '</strong></div></div><p class="nota">' + pct1(Math.abs(res) / vendas) + ' das vendas</p></div>' +
      '<h2 class="secao">DRE</h2><div class="hi-fech"><div class="rs-dre cab"><span></span><b>Valor</b><em>% vendas</em></div>' + vGrupo + l('Taxas' + (!estima ? '' : d.taxaReal ? ' (parte estimada)' : ' (estimadas)'), -taxas) +
      grupo('c', 'CMV sem embalagens', 'cmv', cmv - embal, semEmb) + l('Embalagens', -embal, 'forte') + dentro('CMV com embalagens', cmv) + grupo('a', 'Despesas variáveis', 'variavel', varia) + grupo('f', 'Despesas fixas', 'fixo', fixo) +
      l(res < 0 ? '✕ Faltou (líquido)' : '✓ Sobrou (líquido)', Math.abs(res), 'fim ' + (res < 0 ? 'ruim' : 'bom')) + l('Como na franquia, sem as taxas', franquia, 'dentro') + '</div>' +
      '<p class="nota">Toque numa linha com ▶ para ver o que tem dentro. Líquido = vendas menos taxas, CMV, embalagens e despesas. O CMV é pelo que foi pago no mês, igual à franquia.</p>' + (semTaxa ? '<p class="aviso">Falta uma taxa na aba "Taxas" da Planilha de Compras.</p>' : '');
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
    const max = 1, a = perto(mais(ini, -1), max), b = perto(fim, max); if (!a || !b || a.d >= b.d) return null;
    const v = soma(entre(dados.compras, mais(a.d, 1), b.d).filter(c => c.c !== EMB), c => c.v) - soma(entre(dados.contagens, mais(a.d, 1), b.d), c => c.dif);
    return v > 0 ? { v, a: a.d, b: b.d } : null;
  }
  function resultado(ini, fim) {
    const vendas = entre(dados.vendas, ini, fim), titulo = '<h2 class="secao">Resultado da semana</h2>';
    if (!vendas.length) return titulo + '<p class="info">Nenhuma venda lançada nesta semana.</p>';
    const tot = soma(vendas, v => v.b), pct = v => Math.round(v / tot * 100) + '% das vendas';
    const faltaTaxa = TAXA.some(k => dados.taxas[k] === undefined && vendas.some(v => v[k])), taxas = soma(vendas, v => soma(TAXA, k => (v[k] || 0) * (dados.taxas[k] || 0)));
    const compras = soma(entre(dados.compras, ini, fim).filter(c => c.c !== EMB), c => c.v), emDia = notasEmDia(ini, fim, vendas), real = emDia ? custoReal(ini, fim) : null;
    const cmv = real ? real.v : compras, contas = dados.contasDia * vendas.length, sobra = tot - taxas - cmv - contas, pouco = emDia && cmv < tot * POUCO, completo = emDia && !pouco && dados.contasDia > 0 && !faltaTaxa;
    const passados = dif(ini, fim < dados.hoje ? fim : mais(dados.hoje, -1)) + 1, faltam = passados - vendas.filter(v => v.d < dados.hoje).length;
    const parcial = [], espera = !real && fim >= dados.hoje; // semana aberta: compra não é CMV, então não mostra a porcentagem
    if (fim >= dados.hoje) parcial.push('a semana não acabou');
    if (faltam > 0) parcial.push('faltam as vendas de ' + faltam + (faltam === 1 ? ' dia' : ' dias'));
    if (!emDia) parcial.push('faltam as notas depois de ' + (dados.ultimaNota ? dm(dados.ultimaNota) : 'tudo'));
    if (pouco) parcial.push('mercadoria muito baixa para as vendas, parece faltar nota');
    if (emDia && !real && fim >= dados.comecoNotas && fim < dados.hoje) parcial.push('sem contagem de estoque no começo ou no fim');
    if (faltaTaxa) parcial.push('falta uma taxa na aba "Taxas"');
    return titulo + '<div class="hi-fech">' + lin('Vendas', reais(tot), vendas.length + (vendas.length === 1 ? ' dia' : ' dias')) + lin('− Taxas', reais(taxas), 'cartão e iFood, estimadas') +
      lin(real ? '− CMV real da semana' : '− Compras da semana, sem embalagens', reais(cmv), (real ? pct1(cmv / tot) + ' das vendas' : !espera ? pct(cmv) : 'o CMV real sai depois da contagem de domingo') + (!real && fim < dados.comecoNotas ? ', pelo que foi pago' : '') + (real ? ', pela contagem de ' + dm(real.a) + ' a ' + dm(real.b) : '')) +
      lin('− Contas e embalagens', dados.contasDia ? reais(contas) : '?', 'média dos últimos 3 meses') +
      (completo ? lin(sobra < 0 ? '✕ Faltou' : '✓ Sobrou', reais(Math.abs(sobra)), pct(Math.abs(sobra)), 'grande ' + (sobra < 0 ? 'ruim' : 'bom')) : '') + '</div>' +
      (parcial.length ? '<p class="aviso">' + (completo ? 'Parcial: ' : 'Ainda não dá para dizer quanto sobrou: ') + parcial.join('; ') + '.</p>' : '');
  }

  // No mês aberto sem a planilha: diz que o número é o do jeito antigo, para não confundir.
  const avisoAntigo = ini => ini.slice(0, 7) === dados.hoje.slice(0, 7) ? '<p class="aviso">A planilha Gestão do mês não abriu ou ainda está no mês passado. Este DRE conta o que foi pago, como na franquia.</p>' : '';

  function desenhar() {
    $('rsNav').hidden = $('rsRelArea').hidden = !dados; if (!dados) { $('rsCorpo').innerHTML = ''; return; }
    const doMes = aba === 'R' || modo === 'M', [ini, fim] = periodo(), doRef = meses[ref.slice(0, 7)];
    $('rsTipo').hidden = aba === 'R';
    ['M', 'S'].forEach(m => $('rs' + m).setAttribute('aria-selected', m === modo));
    $('rsNome').textContent = doMes ? MES[+ini.slice(5, 7) - 1] + ' de ' + ini.slice(0, 4) : dm(ini) + ' a ' + dm(fim);
    $('rsDepois').disabled = fim >= dados.hoje;
    $('rsAntes').disabled = ini <= dados.inicio; $('rsRelArea').hidden = !doRef;
    if (!doRef) { $('rsCorpo').innerHTML = ''; return carregar(ref.slice(0, 7)); } // outro mês: busca e desenha quando chegar
    dados = doRef; if (faltando) { pedido++; faltando = false; App.largar('resultado'); } // voltou para um mês que já tem
    $('rsCorpo').innerHTML = (dados.franquia ? '' : '<p class="aviso">Não consegui abrir a cópia da franquia: faltam as metas, as contas e as vendas antigas.</p>') + (aba === 'R' ? limites(ini, fim) : doMes ? (dados.gestao ? dreGestao(dados.gestao) : dados.franquia ? avisoAntigo(ini) + dre(ini) : '') : resultado(ini, fim));
  }
  // Relatório em imagem. No DRE do mês vão todas as linhas abertas, mesmo as fechadas na tela.
  $('rsRel').onclick = () => {
    const caixa = document.createElement('div'), antes = abertos, doMes = aba === 'D' && modo === 'M';
    if (doMes) { abertos = { v: true, c: true, a: true, f: true }; GRUPO.forEach(g => { abertos['gv' + g] = true; }); caixa.innerHTML = dados.gestao ? dreGestao(dados.gestao) : dre(periodo()[0]); caixa.querySelectorAll('[data-dre="comp"], [data-dre="prev"], [data-fluxo]').forEach(b => b.remove()); abertos = antes; }
    Relatorio.enviar('RELATÓRIO – ' + (aba === 'R' ? 'CMV' : doMes ? 'DRE' : 'SEMANA'), $('rsNome').textContent + (aba === 'R' || doMes ? '' : ' de ' + periodo()[1].slice(0, 4)), doMes ? caixa : $('rsCorpo'));
  };
  $('rsCorpo').addEventListener('click', e => { if (e.target.closest('[data-fluxo]')) { $('fiAbaF').click(); window.scrollTo(0, 0); return; } if (e.target.closest('[data-meta]')) { App.irAjuste = 'metas'; location.hash = '#equipe'; return; } const b = e.target.closest('[data-dre]'); if (!b) return; abertos[b.dataset.dre] = !abertos[b.dataset.dre]; desenhar(); });
  // Trocou entre mês e semana dentro do período atual: vai para o de hoje.
  const trocar = m => { const [a, b] = periodo(); if (dados.hoje >= a && dados.hoje <= b) ref = dados.hoje; modo = m; desenhar(); };
  $('rsM').onclick = () => trocar('M'); $('rsS').onclick = () => trocar('S');
  const andar = n => { const [a, b] = periodo(); ref = n < 0 ? mais(a, -1) : mais(b, 1); if (ref > dados.hoje) ref = dados.hoje; desenhar(); };
  $('rsAntes').onclick = () => andar(-1); $('rsDepois').onclick = () => andar(1);

  // Já tem o mês na memória: mostra e troca por trás, se mudou.
  function carregar(mes) {
    if (!navigator.onLine || !CONFIG.APPS_SCRIPT_URL) { $('rsInfo').textContent = '⚠ Sem internet. O resultado não fica guardado no celular.'; return; }
    if (mes && buscando === mes + pedido) return; // já está vindo
    const meu = ++pedido, quem = (App.sessao() || {}).id; buscando = mes + meu; faltando = !mes || !meses[mes]; $('rsInfo').textContent = '';
    App.ler('resultado', mes ? { mes } : {}, !faltando).then(j => {
      if (meu !== pedido) return; buscando = '';
      if (!j.ok) throw new Error(j.erro);
      const igual = JSON.stringify(meses[j.mes]) === JSON.stringify(j);
      if (!dados) { dados = j; ref = j.hoje; }
      faltando = false; meses[j.mes] = j; dono = quem; $('rsInfo').textContent = ''; if (!igual) desenhar();
    }).catch(e => { if (meu !== pedido) return; buscando = ''; $('rsInfo').textContent = '⚠ Não consegui ' + (mes && meses[mes] ? 'atualizar' : 'carregar') + '. Motivo: ' + App.motivo(e) + '. Volte e abra de novo.'; });
  }
  document.addEventListener('abaResultado', e => { aba = e.detail; if (dados) desenhar(); });
  document.addEventListener('tela', e => {
    modo = 'M'; abertos = {}; pedido++; $('rsInfo').textContent = '';
    if (!App.ehDono() || (App.sessao() || {}).id !== dono) { dados = null; meses = {}; } // saiu ou trocou de pessoa: apaga da memória
    else if (dados) { const h = new Date().toLocaleDateString('sv-SE'), m = meses[h.slice(0, 7)]; meses = m && m.hoje === h ? { [m.mes]: m } : {}; dados = m && m.hoje === h ? m : null; ref = h; } // volta para hoje; os outros meses são lidos de novo
    if (e.detail !== 'financeiro') { $('rsCorpo').innerHTML = ''; return; }
    desenhar(); if (App.ehDono()) carregar(dados ? dados.mes : ''); // já vai lendo, antes de tocar em CMV ou DRE
  });
  // Página atualizada já nesta tela: app.js abriu antes de financeiro.js, vendas.js, caixa.js e este carregarem. Este é o último, então avisa todos.
  if (!$('tela-financeiro').hidden) document.dispatchEvent(new CustomEvent('tela', { detail: 'financeiro' }));
})();
