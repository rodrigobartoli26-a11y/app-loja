/**
 * Financeiro › Resultado do mês › Relatório (só a Gestão, com PIN; Rodrigo, 01/01): junta o fechamento do mês inteiro, diz o que ainda falta e sugere um plano de ação.
 * Não calcula de novo o que já existe: DRE, CMV e caixa vêm da planilha "Gestão do mês" (Gestao.gs); as diferenças, da aba Conferência.
 * A aba "Relatório do mês" traz o que só existe por mês: vendas por produto e hora (notas da Linx), ingredientes usados x vendidos e as linhas "Falta" (dado esperado, escrito à mão).
 * Plano de ação: regras fixas em rmPlano_, só com os números do mês. É sugestão: nunca aponta culpado nem motivo que os números não mostram.
 * "Retrato": o relatório pronto fica guardado na aba a cada leitura. Quando a planilha passa para o mês seguinte, o mês fechado continua aqui como estava.
 */
const RM_ABA = 'Relatório do mês', RM_N = 7, RM_MES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const RM_ING_P = 0.2, RM_ING_RS = 100; // ingrediente só vira ação se usou 20% a mais e passou de R$ 100

const rmReais_ = v => 'R$ ' + String(Math.abs(Math.round(v))).replace(/\B(?=(\d{3})+$)/g, '.');
const rmNum_ = v => String(Math.round(v * 10) / 10).replace('.', ',');
const rmPct_ = v => rmNum_(v * 100) + '%';
const rmDm_ = d => d.slice(8, 10) + '/' + d.slice(5, 7);
const rmE_ = l => l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' e ' + l[l.length - 1];
// ['2026-12-29', '2026-12-30'] → '29 e 30/12'; três dias seguidos ou mais viram 'de 23 a 30/12'.
function rmDias_(l) {
  const g = []; l.forEach(d => { const u = g[g.length - 1]; if (u && vdDia_(u[1], 1) === d) u[1] = d; else g.push([d, d]); });
  const t = []; g.forEach(x => { if (x[0] === x[1]) t.push(x[0].slice(8)); else if (vdDia_(x[0], 1) === x[1]) t.push(x[0].slice(8), x[1].slice(8)); else t.push(x[0].slice(8) + ' a ' + x[1].slice(8)); });
  return l.length ? rmE_(t) + '/' + l[0].slice(5, 7) : '';
}

function rmLinhas_(g) {
  const sh = g.getSheetByName(RM_ABA); if (!sh) return [];
  const n = gsLivre_(sh, 4) - 4, num = v => typeof v === 'number' ? v : 0;
  return n < 1 ? [] : sh.getRange(4, 1, n, RM_N).getValues().map((r, i) => ({ lin: i + 4, m: r[0] instanceof Date ? gsIso_(g, r[0]).slice(0, 7) : String(r[0]).trim(), p: String(r[1]), n: String(r[2]), q: num(r[3]), v: num(r[4]), d: num(r[5]), o: String(r[6]) }));
}

// resultado: a mesma leitura de CMV e DRE, já pronta por 10 minutos (Financeiro.gs).
function dadosRelatorio_(mesPedido, resultado) {
  const hoje = hoje_(planilha_()), g = SpreadsheetApp.openById(GS_ID), todas = rmLinhas_(g), ult = vdDia_(hoje.slice(0, 7) + '-01', -1).slice(0, 7);
  const meses = todas.map(x => x.m).concat(ult).filter((m, i, a) => ISO_MES_.test(m) && m <= ult && a.indexOf(m) === i).sort(), mes = meses.indexOf(String(mesPedido || '')) >= 0 ? String(mesPedido) : ult;
  const l = todas.filter(x => x.m === mes), ret = l.filter(x => x.p === 'Retrato')[0], r = resultado(mes), cab = { ok: true, hoje: hoje, mes: mes, meses: meses };
  if (!r.gestao && ret) try { return Object.assign(JSON.parse(ret.o), cab, { guardado: ret.n }); } catch (e) { console.error(e); }
  const x = { hoje: hoje, mes: mes, l: l, G: r.gestao, vendas: r.vendas, metas: r.metas, compras: r.compras };
  if (r.gestao) Object.assign(x, rmPlanilha_(g, mes));
  const out = rmMontar_(x);
  if (r.gestao) rmGuardar_(g, mes, hoje, ret, out);
  return Object.assign(out, cab);
}
function rmPlanilha_(g, mes) {
  const ler = (aba, cols) => { const sh = g.getSheetByName(aba), n = gsLivre_(sh, 4) - 4; return n < 1 ? [] : sh.getRange(4, 1, n, cols).getValues(); }, doMes = r => gsIso_(g, r[0]).slice(0, 7) === mes;
  const conf = {}; g.getSheetByName('Conferência').getRange('A4:F9').getValues().forEach(r => { conf[String(r[0])] = typeof r[4] === 'number' ? r[4] : 0; });
  const ifood = ligacoes_(g).filter(k => k.n === 'iFood')[0];
  return { dias: ler('Vendas', GS_V_ORIGEM).filter(doMes).map(r => ({ d: gsIso_(g, r[0]), linx: /linx/i.test(String(r[GS_V_ORIGEM - 1])) })), conf: conf, ifoodAte: ifood ? ifood.d : '',
    estimados: ler('Custos', 6).filter(r => doMes(r) && r[5] === 'Estimado').map(r => ({ n: String(r[2]), v: Number(r[3]) || 0 })) };
}
function rmGuardar_(g, mes, hoje, ret, out) {
  const lock = LockService.getUserLock(); if (!lock.tryLock(3000)) return;
  try {
    const txt = JSON.stringify(out), sh = g.getSheetByName(RM_ABA); if (!sh || txt.length > 45000 || (ret && ret.o === txt)) return;
    const lin = gsLivre_(sh, 4), ja = rmLinhas_(g).filter(x => x.m === mes && x.p === 'Retrato')[0]; // lê de novo: a linha pode ter mudado de lugar
    sh.getRange(ja ? ja.lin : lin, 1, 1, RM_N).setNumberFormat('@').setValues([[mes, 'Retrato', hoje, '', '', '', txt]]);
  } catch (e) { console.error(e); } finally { SpreadsheetApp.flush(); lock.releaseLock(); }
}

/* ---------- Só contas, sem planilha (testes/relatorio-mes.js) ---------- */
function rmMontar_(x) {
  const G = x.G, parte = p => x.l.filter(k => k.p === p), soma = (l, k) => l.reduce((s, y) => s + y[k], 0), dias = parte('Dia'), horas = parte('Hora'), canc = parte('Canceladas')[0], per = parte('Período')[0];
  const out = { resumo: null, dre: [], vendas: null, ingredientes: null, compras: [], caixa: null, falta: rmFalta_(x, parte), plano: [] };
  if (G) {
    const venda = G.dre[0].v, res = G.dre[G.dre.length - 1].v, antes = vdDia_(x.mes + '-01', -1).slice(0, 7), a = x.vendas.filter(v => v.d.slice(0, 7) === antes);
    out.resumo = { venda: venda, res: res, cmv: G.cmv[0].p, meta: G.cmv[0].meta, cmvAte: G.cmv[0].ate, menor: G.caixa.menor, menorDia: G.caixa.dia, minimo: G.caixa.minimo, ant: a.length >= 20 ? { mes: antes, v: rsCent_(a.reduce((s, v) => s + v.b, 0)) } : null };
    out.dre = G.dre.map(k => ({ n: k.n, v: k.v }));
    // Compras contra a meta sobre a venda de verdade do mês (o "limite" do CMV usa previsão com folga; aqui o mês acabou).
    const gasto = {}; x.compras.filter(c => c.d.slice(0, 7) === x.mes && c.c !== 'EMBALAGENS').forEach(c => { gasto[c.c] = (gasto[c.c] || 0) + c.v; });
    out.compras = x.metas.filter(m => m.c !== 'EMBALAGENS').map(m => ({ c: m.c, v: rsCent_(gasto[m.c] || 0), meta: rsCent_(venda * m.p) }));
    const c = x.conf || {}; out.caixa = { din: rsCent_(c['Dinheiro'] || 0), resto: rsCent_((c['Pix'] || 0) + (c['Crédito'] || 0) + (c['Débito'] || 0)) };
  }
  if (dias.length) {
    const n = soma(dias, 'q'), v = soma(dias, 'v'), h = k => Number(k.n.slice(0, 2)), pico = horas.filter(k => h(k) >= 16 && h(k) <= 20), almoco = horas.filter(k => h(k) >= 11 && h(k) <= 13), g = {}; parte('Grupo').forEach(k => { g[k.n] = k.q; });
    const comida = (g['Crepes'] || 0) + (g['Tapiocas'] || 0) + (g['Mini crepes'] || 0);
    out.vendas = { n: n, v: rsCent_(v), media: rsCent_(v / n), pico: soma(pico, 'q') / n, almoco: soma(almoco, 'q') / n, bebida: comida ? (g['Bebidas'] || 0) / comida : 0, produtos: parte('Produto').slice(0, 8).map(k => ({ n: k.n, q: k.q, v: k.v })), horas: horas.map(k => ({ n: k.n, q: k.q, v: k.v })), canc: canc ? { n: canc.q, v: canc.v, o: canc.o } : null };
  }
  const ing = parte('Ingrediente').map(k => ({ n: k.n, usou: k.q, pedia: k.d, v: k.v, un: k.o }));
  if (ing.length) out.ingredientes = { de: per ? per.o.slice(0, 10) : '', ate: per ? per.o.slice(-10) : '', itens: ing };
  out.plano = rmPlano_(out);
  return out;
}
const rmAcima_ = o => o.ingredientes ? o.ingredientes.itens.filter(k => k.v >= RM_ING_RS && k.pedia > 0 && k.usou / k.pedia - 1 >= RM_ING_P).sort((a, b) => b.v - a.v) : [];

function rmFalta_(x, parte) {
  const f = [], add = (t, o) => f.push({ t: t, o: o || '' }), fim = gsFimMes_(x.mes);
  if (!x.G) add('Resultado, CMV e caixa', 'A planilha Gestão do mês não está neste mês ou não abriu.');
  else {
    const tem = {}; x.dias.forEach(k => { tem[k.d] = k.linx ? 1 : 2; }); const semVenda = [], semCaixa = [];
    for (let d = x.mes + '-01'; d <= fim && d < x.hoje; d = vdDia_(d, 1)) if (!tem[d]) { if (!naoAbre_(d)) semVenda.push(d); } else if (tem[d] === 1) semCaixa.push(d);
    if (semVenda.length) add('Vendas de ' + rmDias_(semVenda), 'Sem elas, o resultado aparece menor e o CMV maior do que são.');
    if (semCaixa.length) add('Fechamento de caixa de ' + rmDias_(semCaixa), 'A venda do balcão já entrou pelas notas. Faltam iFood, cartões, Pix e o dinheiro contado.');
    if (x.ifoodAte && x.ifoodAte < fim) add('Relatório do iFood depois de ' + rmDm_(x.ifoodAte), 'Portal do iFood, uma vez por mês. Troca a taxa estimada pela real.');
    const ate = x.G.cmv[0].ate; if (ate < fim) add('Contagem de estoque do fim do mês', 'O CMV vai até a contagem de ' + rmDm_(ate) + '.');
    if (x.estimados.length) add(x.estimados.length + (x.estimados.length === 1 ? ' custo ainda estimado' : ' custos ainda estimados') + ', ' + rmReais_(x.estimados.reduce((s, c) => s + c.v, 0)), x.estimados.map(c => c.n).join(', ') + '.');
  }
  if (!parte('Dia').length) add('Vendas por produto', 'As notas da Linx chegam por e-mail todo dia 1º.');
  if (!parte('Ingrediente').length) add('Ingredientes usados x vendidos', 'Depende das contagens, das compras e das notas da Linx.');
  parte('Falta').forEach(k => add(k.n, k.o));
  return f;
}

// { t: o que fazer, p: por quê, c: como, v: quanto está em jogo (ou null), l: texto curto para a Minha rotina }. O dinheiro em caixa primeiro; o resto pelo tamanho.
function rmPlano_(o) {
  const s = [], R = o.resumo, V = o.vendas, ac = rmAcima_(o);
  if (ac.length) {
    const tres = ac.slice(0, 3);
    s.push({ t: 'Pesar as porções de ' + rmE_(tres.map(k => k.n.toLowerCase())), v: rsCent_(ac.reduce((a, k) => a + k.v, 0)),
      p: 'De ' + rmDm_(o.ingredientes.de) + ' a ' + rmDm_(o.ingredientes.ate) + ', ' + 'usado x pedido pelas vendas: ' + tres.map(k => k.n.toLowerCase() + ' ' + rmNum_(k.usou) + ' x ' + rmNum_(k.pedia) + ' ' + k.un).join('; ') + '. O valor soma os ' + ac.length + ' itens que mais passaram.',
      c: 'Por uma semana, pesar 5 porções por turno e comparar com a ficha técnica. Anotar lanche da equipe, perda e produto refeito. A conta não mostra o motivo.', l: 'pesar porções de ' + rmE_(tres.map(k => k.n.toLowerCase())) });
  }
  const pass = o.compras.filter(c => c.v > c.meta * 1.05 && c.v - c.meta >= 100).sort((a, b) => (b.v - b.meta) - (a.v - a.meta));
  if (R && pass.length && R.cmv > R.meta) s.push({ t: 'Segurar as compras de ' + rmE_(pass.slice(0, 3).map(c => c.c.toLowerCase())), v: rsCent_(pass.reduce((a, c) => a + c.v - c.meta, 0)),
    p: 'O CMV real foi ' + rmPct_(R.cmv) + ' e a meta é ' + rmPct_(R.meta) + '. ' + pass.slice(0, 3).map(c => c.c.charAt(0) + c.c.slice(1).toLowerCase() + ': ' + rmReais_(c.v - c.meta) + ' acima').join('; ') + '.',
    c: 'Antes do próximo pedido, usar primeiro o que está no estoque e pedir só o que ficou abaixo do mínimo.', l: 'segurar compras de ' + rmE_(pass.slice(0, 3).map(c => c.c.toLowerCase())) });
  if (o.caixa && o.caixa.din < -50) {
    const troca = o.caixa.resto > 0 && Math.abs(o.caixa.din + o.caixa.resto) < -o.caixa.din / 2;
    s.push({ t: 'Conferir a forma de pagamento no Degust', v: -o.caixa.din, p: 'No mês, o dinheiro contado ficou ' + rmReais_(o.caixa.din) + ' abaixo do Degust' + (troca ? ', e cartão e Pix ficaram ' + rmReais_(o.caixa.resto) + ' acima. Quase se anulam: parece venda marcada na forma errada.' : '. Cartão e Pix: ' + rmReais_(o.caixa.resto) + (o.caixa.resto < 0 ? ' abaixo.' : ' acima.')),
      c: 'Marcar a forma certa na hora da venda e conferir a diferença no fechamento, no mesmo dia.', l: 'rever forma de pagamento no Degust' });
  }
  s.sort((a, b) => b.v - a.v);
  // Nota cancelada não é prejuízo certo: fica depois das ações com valor e sem valor do lado.
  if (V && V.canc && V.canc.n / (V.n + V.canc.n) >= 0.02) s.push({ t: 'Anotar o motivo de cada nota cancelada', v: null, p: V.canc.n + ' notas canceladas, que somam ' + rmReais_(V.canc.v) + '. ' + (V.canc.o ? V.canc.o + '. ' : '') + 'As notas não dizem o motivo.', c: 'Escrever o motivo e o número da nota nova no fechamento do dia.', l: 'pedir o motivo das notas canceladas' });
  if (R && R.menor < R.minimo) s.unshift({ t: 'Segurar retiradas até o caixa passar do mínimo', v: null, p: 'O menor saldo previsto é ' + (R.menor < 0 ? '−' : '') + rmReais_(R.menor) + (R.menorDia ? ' (' + R.menorDia.charAt(0).toLowerCase() + R.menorDia.slice(1) + ')' : '') + ' e o mínimo é ' + rmReais_(R.minimo) + '. A reserva da Stone não entra nessa conta.', c: 'Olhar Banco, Fluxo de caixa antes de cada retirada.', l: 'rever o caixa antes de retirar' });
  if (V && V.bebida > 0 && V.bebida < 0.85) s.push({ t: 'Oferecer bebida em todo crepe' + (V.almoco < 0.15 ? ' e testar um combo no almoço' : ''), v: null, p: 'Saem ' + Math.round(V.bebida * 10) + ' bebidas para cada 10 crepes ou tapiocas' + (V.almoco < 0.15 ? ', e só ' + rmPct_(V.almoco) + ' das vendas são das 11h às 14h' : '') + '.', c: 'Testar por duas semanas e comparar no próximo relatório.', l: 'testar oferta de bebida' + (V.almoco < 0.15 ? ' e combo no almoço' : '') });
  return s;
}
