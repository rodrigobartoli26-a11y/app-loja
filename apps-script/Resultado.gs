/**
 * Financeiro › CMV e DRE (só a Gestão, pelo POST 'ler' com PIN): limite de compras por categoria e resultado da semana e do mês.
 * Grava só o resumo da aba "Limite do mês" (widget) e atualiza a planilha "Gestão do mês" (Gestao.gs), que é a base do mês atual; e nenhum valor do negócio fica no código (o repositório é público).
 *  - Vendas: fechamento de caixa do app; no dia em que não houver, as Movimentações da cópia de consulta da franquia.
 *  - Compras: pela DATA DA NOTA (aba Preços e, enquanto a nota não foi lançada lá, o Recebimento do app). A franquia conta pela data do pagamento.
 *  - Metas de cada categoria: aba "CMV" da cópia de consulta (coluna C). Mudou lá, muda aqui.
 *  - Contas: média por dia dos 3 últimos meses fechados (fixas, variáveis e embalagens), para o aluguel não pesar numa semana só.
 *  - DRE: valor bruto das Movimentações da cópia, por mês, nas mesmas divisões da franquia. Taxas: bruto menos o líquido que caiu na conta; na venda ainda sem o líquido, a taxa estimada da aba "Taxas".
 *  - Estoque: cada contagem x custo do Cadastro, para o custo real (o que tinha + o que comprou - o que sobrou).
 */
const FRANQ_ID = '16NotfAru48fu4DjTH_t-PZFjyRtpkxYgalnv5EN7Ljg';
const RS_SEM_NOTA = ['HORTIFRUTI', 'FRETE']; // quase nunca têm nota lançada: vale o pagamento até aparecer o primeiro recebimento no app

const rsMaiu_ = t => String(t || '').trim().toUpperCase();
const rsForn_ = t => normal_(t).replace(/ /g, '');
const rsCent_ = v => Math.round(v * 100) / 100;

// Um mês por vez, junto com o mês anterior (previsão, contagens) e 6 dias depois (semanas que cortam o mês).
function dadosResultado_(mesPedido) {
  const ss = planilha_(), hoje = hoje_(ss), mes = mesPedido_(mesPedido, hoje), j = janela_(mes), cad = rsCadastro_(ss), dentro = d => d >= j.antes && d <= j.ate && d <= hoje;
  let fr = null; try { fr = frLer_(hoje, j.meses); } catch (e) { console.error(e); }
  const v = vendasDias_(ss, hoje, j.antes, j.ate, fr);
  const pagos = []; if (fr) j.meses.forEach(m => { if (fr.mes[m]) fr.mes[m].pagos.forEach(p => pagos.push(p)); });
  const compras = rsCompras_(ss, cad, ''), notas = compras.filter(c => c.nota).map(c => c.d).sort();
  RS_SEM_NOTA.forEach(cat => {
    const ini = compras.filter(c => c.c === cat).map(c => c.d).sort()[0] || '9999';
    pagos.filter(p => p.c === cat && (cat === 'FRETE' || p.d < ini)).forEach(p => compras.push({ d: p.d, c: cat, v: p.v, pago: true }));
  });
  // Meses de antes das notas item a item: vale o que foi pago, como na franquia.
  const comeco = (notas[0] || '9999-99').slice(0, 7) + '-01', dre = {};
  pagos.filter(p => p.d < comeco && RS_SEM_NOTA.indexOf(p.c) < 0).forEach(p => compras.push({ d: p.d, c: p.c, v: p.v, pago: true }));
  if (fr && fr.mes[mes] && fr.mes[mes].dre) dre[mes] = fr.mes[mes].dre;
  // Base da gestão: do mês da planilha em diante, as compras e contagens valem como estão nela (Gestao.gs).
  const taxas = taxasVendas_(ss), atual = mes === hoje.slice(0, 7), g = gestao_({ ss: ss, hoje: hoje, de: j.antes, cad: cad, fr: fr, vendas: v.dias, compras: compras, taxas: taxas, atualizar: atual });
  let lista = compras, cont = rsContagens_(ss, cad, '', hoje);
  if (g) {
    lista = compras.filter(c => c.d < g.mes + '-01').concat(g.compras.filter(c => c.d >= g.mes + '-01'));
    const da = {}; g.contagens.forEach(c => { da[c.d] = c; });
    cont = cont.filter(c => !da[c.d]).concat(g.contagens.map(c => { // havia uma contagem no meio que não está na planilha: a diferença é a da conta antiga
      const velha = cont.find(k => k.d === c.d), meio = cont.filter(k => k.d < c.d).pop(); return velha && meio && !da[meio.d] ? Object.assign({}, c, { dif: velha.dif }) : c;
    })).sort((a, b) => a.d.localeCompare(b.d)); delete g.compras; delete g.contagens;
  }
  return { ok: true, hoje: hoje, mes: mes, gestao: g && g.mes === mes ? g : null, inicio: v.inicio, franquia: !!fr, metas: fr ? fr.metas : [], contasDia: fr ? frContasDia_(fr, hoje) : 0, dre: dre, dreTot: fr ? fr.dreTot : {}, taxas: taxas,
    vendas: v.dias.filter(x => vdTotal_(x) > 0).map(x => Object.assign({}, x, { b: rsCent_(vdTotal_(x)) })),
    compras: rsSoma_(lista.filter(c => dentro(c.d))), comecoNotas: comeco, ultimaNota: notas.length ? notas[notas.length - 1] : '', contagens: cont.filter(c => dentro(c.d)) };
}

/* ---------- Aba "Limite do mês" (Planilha de Compras): o widget do celular do Rodrigo lê daqui ---------- */
// MESMA conta de limites() em js/resultado.js, para o mês atual: mudou lá, mudar aqui. A previsão de vendas vem da planilha "Gestão do mês"; sem ela, a conta antiga. Regravada a cada cálculo, sem histórico.
const LM_ABA = 'Limite do mês', LM_CAB = ['Categoria', 'Limite do mês', 'Comprado no mês', 'Mês', 'Atualizado em'], LM_FOLGA = 0.9;
function limiteMes_(r) {
  if (!r.franquia || !r.metas.length || r.mes !== r.hoje.slice(0, 7)) return [];
  const total = l => l.reduce((s, x) => s + x, 0), vendas = r.vendas.filter(v => v.d.slice(0, 7) === r.mes).map(v => v.b);
  const dias = new Date(Date.UTC(+r.mes.slice(0, 4), +r.mes.slice(5, 7), 0)).getUTCDate(), antes = new Date(Date.UTC(+r.mes.slice(0, 4), +r.mes.slice(5, 7) - 2, 1)).toISOString().slice(0, 7);
  const base = r.gestao ? r.gestao.base : LM_FOLGA * (vendas.length ? total(vendas) / vendas.length * dias : total(r.vendas.filter(v => v.d.slice(0, 7) === antes).map(v => v.b)));
  if (!base) return [];
  const gasto = {}; r.compras.filter(c => c.d.slice(0, 7) === r.mes && c.c !== 'EMBALAGENS').forEach(c => { gasto[c.c] = (gasto[c.c] || 0) + c.v; });
  const cats = r.metas.filter(m => m.c !== 'EMBALAGENS').sort((a, b) => b.p - a.p).map(m => [m.c, rsCent_(base * m.p), rsCent_(gasto[m.c] || 0)]);
  return [['TOTAL', rsCent_(total(cats.map(c => c[1]))), rsCent_(total(Object.keys(gasto).map(k => gasto[k])))]].concat(cats); // o total inclui compra sem categoria, como na tela
}
function gravarLimite_(r) {
  try {
    const l = limiteMes_(r); if (!l.length) return;
    const sh = aba_(planilha_(), LM_ABA, LM_CAB), agora = new Date(), velhas = Math.max(0, sh.getLastRow() - 1 - l.length);
    const linhas = l.map(x => x.concat(r.mes, agora)); for (let i = 0; i < velhas; i++) linhas.push(['', '', '', '', '']);
    sh.getRange(2, 4, linhas.length, 1).setNumberFormat('@'); // "2026-12" como texto; sem isso vira data
    sh.getRange(2, 1, linhas.length, LM_CAB.length).setValues(linhas);
  } catch (e) { console.error(e); } // o widget fica com o valor anterior; a tela não depende disto
}

// Junta por dia, categoria e origem, para mandar pouca coisa ao celular.
function rsSoma_(l) {
  const s = {}; l.forEach(c => { const k = [c.d, c.c, c.pago ? 1 : 0].join('|'); (s[k] = s[k] || { d: c.d, c: c.c, v: 0, pago: !!c.pago }).v += c.v; });
  return Object.keys(s).sort().map(k => Object.assign(s[k], { v: rsCent_(s[k].v) }));
}

/* ---------- Cadastro: categoria (S), fator (U) e custo (V) ---------- */
function rsCadastro_(ss) {
  const item = {}, conta = {}, forn = {};
  ss.getSheetByName('Cadastro').getRange('A2:V301').getValues().forEach(r => {
    if (!r[0]) return;
    const cat = rsMaiu_(r[18]), f = rsForn_(r[2]);
    item[String(r[0])] = { cat: cat, forn: f, custo: (Number(r[20]) || 0) * (Number(r[21]) || 0) };
    if (cat && f) { conta[f] = conta[f] || {}; conta[f][cat] = (conta[f][cat] || 0) + 1; }
  });
  // Item sem categoria: vale a do fornecedor (a lista de Vencimentos.gs ou a mais comum entre os itens dele).
  Object.keys(conta).forEach(f => { forn[f] = Object.keys(conta[f]).sort((a, b) => conta[f][b] - conta[f][a])[0]; });
  Object.keys(CATEG_FORN).forEach(f => { forn[rsForn_(f)] = CATEG_FORN[f]; });
  return { item: item, cat: (i, f) => (item[i] && (item[i].cat || forn[item[i].forn])) || forn[rsForn_(f)] || 'SEM CATEGORIA' };
}

/* ---------- Compras pela data da nota: [{ d, c, v, nota }] ---------- */
function rsCompras_(ss, cad, lim) {
  const out = [], pr = ss.getSheetByName('Preços'), nums = {};
  if (pr && pr.getLastRow() >= 5) pr.getRange(5, 14, pr.getLastRow() - 4, 8).getValues().forEach(r => { // N Data, O Fornecedor, P Nota, Q Item, U Total
    if (!(r[0] instanceof Date) || !(Number(r[7]) > 0)) return;
    const d = hoje_(ss, r[0]); if (soNum_(r[2])) nums[rsForn_(r[1]) + '|' + rsNota_(r[2])] = 1;
    if (d >= lim) out.push({ d: d, c: cad.cat(String(r[3]), r[1]), v: Number(r[7]), nota: true, forn: String(r[1]), nf: String(r[2]), item: String(r[3] || r[4] || 'Item') });
  });
  const sh = ss.getSheetByName(REC_ABA);
  if (sh) linhas_(sh, REC_CAB.length).forEach(r => {
    // Gabriel: a carne já contou pela nota do fornecedor; aqui só o serviço dele com os temperos, em Proteínas, como ele sempre foi lançado.
    if (r[3] === GABRIEL) { const g = r[1] instanceof Date ? hoje_(ss, r[1]) : ''; if (g && g >= lim && r[8] !== 'Desfeito' && Number(r[5]) > 0) out.push({ d: g, c: 'PROTEÍNAS', v: Number(r[5]), nota: false, forn: HX_GAB, nf: 'sem nota', item: 'Produção do Gabriel' }); return; }
    if (!(r[1] instanceof Date) || r[8] === 'Desfeito' || /^Nota repetida/.test(String(r[16]))) return;
    if (r[3] === 'Com nota' && r[8] !== 'Nota a lançar') return; // já lançada na aba Preços
    if (soNum_(r[17]) && nums[rsForn_(r[4]) + '|' + rsNota_(r[17])]) return;
    const d = r[13] instanceof Date ? hoje_(ss, r[13]) : hoje_(ss, r[1]); if (d < lim) return;
    // O valor da nota é dividido entre as categorias pelo custo dos itens; sem valor digitado, vale o custo do Cadastro.
    const custos = itensDoTexto_(r[6]).map(it => ({ i: it.item, c: cad.cat(it.item, r[4]), v: (cad.item[it.item] ? cad.item[it.item].custo : 0) * (Number(it.qtd) || 0) }));
    const de = { d: d, nota: r[3] === 'Com nota', forn: String(r[4] || r[3]), nf: String(r[17] || 'sem nota') }, soma = custos.reduce((s, c) => s + c.v, 0), total = Number(r[5]) || soma; if (!(total > 0)) return;
    if (soma > 0) custos.filter(c => c.v > 0).forEach(c => out.push(Object.assign({ c: c.c, v: total * c.v / soma, item: String(c.i) }, de)));
    else out.push(Object.assign({ c: cad.cat('', r[4]), v: total, item: 'Recebimento sem itens' }, de));
  });
  return out;
}
// "208101 (folha 1)" e "000208101" são a mesma nota.
function rsNota_(t) { return soNum_(String(t).split('(')[0]).replace(/^0+/, ''); }

/* ---------- Contagens: valor do estoque, sem embalagens ---------- */
// dif = quanto o estoque mudou desde a contagem anterior, só com os itens contados nas duas.
// rsContadas_: { '2026-12-20': { item: quantidade } }
function rsContadas_(ss) {
  const por = {}, soma = (d, item, q) => { if (typeof q === 'number') (por[d] = por[d] || {})[item] = q; };
  const h = ss.getSheetByName('Histórico');
  if (h) linhas_(h, 3).forEach(r => { if (r[0] instanceof Date) { const d = hoje_(ss, r[0]); soma(d, String(r[1]), r[2]); } });
  // A contagem atual só vai para o Histórico quando chega a próxima.
  const con = ss.getSheetByName('Consumo'), b4 = con ? con.getRange('B4').getValue() : '';
  if (b4 instanceof Date) { const d = hoje_(ss, b4); delete por[d]; ss.getSheetByName('Pedido').getRange('C4:I303').getValues().forEach(r => { if (r[6]) soma(d, String(r[6]), r[0]); }); }
  return por;
}
function rsContagens_(ss, cad, lim, hoje) {
  const por = {}, qt = rsContadas_(ss);
  Object.keys(qt).filter(d => d >= lim).forEach(d => Object.keys(qt[d]).forEach(item => {
    const c = cad.item[item]; if (c && c.custo && c.cat !== 'EMBALAGENS') (por[d] = por[d] || {})[item] = qt[d][item] * c.custo;
  }));
  let ant = null;
  return Object.keys(por).filter(d => d <= hoje).sort().map(d => {
    const a = por[d], v = Object.keys(a).reduce((s, i) => s + a[i], 0);
    const dif = ant ? Object.keys(a).reduce((s, i) => s + (i in ant ? a[i] - ant[i] : 0), 0) : 0;
    ant = a; return { d: d, v: rsCent_(v), dif: rsCent_(dif) };
  });
}

/* ---------- Cópia de consulta da franquia ---------- */
// A aba Movimentações é grande (tudo desde 2025). É lida inteira uma vez só, separada por mês, e fica pronta no Google por 6 horas ou até a cópia mudar.
// frLer_(hoje, ['2026-11', '2026-12']) → { inicio, ultimo, metas, contas, dreTot, meses, mes: { '2026-12': { vendas, pagos, tx, dre } }. tx = por dia, taxa já descontada (t) e o que falta cair de cada forma (líquido zero = ainda não caiu). liq = por dia e forma, o líquido VALIDADO (conferido no banco)
function frLer_(hoje, meses) {
  const cache = CacheService.getScriptCache(), pre = ['FR4', frVersao_(cache), hoje].join('_') + '_';
  const g = cache.get(pre + 'geral');
  if (g) {
    const geral = JSON.parse(g), quer = meses.filter((m, i) => geral.meses.indexOf(m) >= 0 && meses.indexOf(m) === i), l = quer.map(m => cache.get(pre + m));
    if (l.every(Boolean)) { geral.mes = {}; quer.forEach((m, i) => { geral.mes[m] = JSON.parse(l[i]); }); return geral; }
  }
  const tudo = rsFranquia_(hoje), geral = Object.assign({}, tudo); delete geral.mes;
  try { tudo.meses.forEach(m => cache.put(pre + m, JSON.stringify(tudo.mes[m]), 21600)); cache.put(pre + 'geral', JSON.stringify(geral), 21600); } catch (e) { console.error(e); } // não coube: lê de novo
  return tudo;
}
// Muda quando a cópia muda. FR_MUDOU: o próprio app gravou nela (metas), e a data do Drive pode demorar a virar.
function frVersao_(cache) {
  let v; try { v = DriveApp.getFileById(FRANQ_ID).getLastUpdated().getTime(); } catch (e) { v = 'm' + Math.floor(Date.now() / 6e5); }
  return v + '_' + (cache.get('FR_MUDOU') || '0');
}
function frMudou_() { try { CacheService.getScriptCache().put('FR_MUDOU', String(Date.now()), 21600); } catch (e) { /* a data do Drive resolve */ } }

function rsFranquia_(hoje) {
  const f = SpreadsheetApp.openById(FRANQ_ID), tz = f.getSpreadsheetTimeZone(), mv = f.getSheetByName('Movimentações');
  const forma = { 'ENTRADA CRÉDITO': 'cred', 'ENTRADA DÉBITO': 'deb', 'ENTRADA DINHEIRO': 'din', 'ENTRADA PIX': 'pix', 'ENTRADA IFOOD': 'ifood' };
  const mes = {}, contas = {}, dreTot = { vendas: {}, cmv: {}, variavel: {}, fixo: {} }, iso = {}; let inicio = '', ultimo = '';
  const doMes = m => mes[m] = mes[m] || { vendas: {}, pagos: {}, tx: {}, liq: {}, dre: { vendas: {}, cmv: {}, variavel: {}, fixo: {}, ate: '', taxaReal: 0, semLiq: {} } };
  mv.getRange(9, 7, Math.max(1, mv.getLastRow() - 8), 12).getValues().forEach(r => { // G Data, I Entrada bruta, J Entrada líquida ... N Subcategoria, P Centro de custo, R Valor bruto
    if (!(r[0] instanceof Date)) return;
    const v = Number(r[11]) || 0, liq = typeof r[3] === 'number'; if (!v && !(liq && r[3])) return;
    const t = r[0].getTime(), d = iso[t] = iso[t] || Utilities.formatDate(r[0], tz, 'yyyy-MM-dd'), sub = rsMaiu_(r[7]), centro = rsMaiu_(r[9]), m = d.slice(0, 7); if (d > hoje) return;
    // DRE: valor bruto por mês, com as mesmas divisões da aba "DRE" da franquia (as embalagens ficam dentro do CMV).
    const bloco = { 'FATURAMENTO': 'vendas', 'CMV': 'cmv', 'VARIÁVEL': 'variavel', 'FIXO': 'fixo' }[centro]; if (!bloco) return;
    const x = doMes(m), k = bloco === 'vendas' ? forma[sub] || 'outras' : sub || 'SEM CATEGORIA';
    if (v) { x.dre[bloco][k] = (x.dre[bloco][k] || 0) + v; dreTot[bloco][k] = (dreTot[bloco][k] || 0) + v; }
    if (bloco === 'vendas' && k !== 'din' && k !== 'outras') { // às vezes negativo: acerto de outro dia
      if (liq) x.dre.taxaReal += (Number(r[2]) || 0) - r[3]; else x.dre.semLiq[k] = (x.dre.semLiq[k] || 0) + v;
    }
    if (bloco === 'vendas' && liq && r[3] && rsMaiu_(r[5]) === 'VALIDADO') { const q = x.liq[d] = x.liq[d] || {}; q[k] = (q[k] || 0) + r[3]; }
    if (bloco === 'vendas') {
      const w = x.tx[d] = x.tx[d] || { t: 0 }; if (k !== 'din' && k !== 'outras') { if (liq && r[3]) w.t += (Number(r[2]) || 0) - r[3]; else w[k] = (w[k] || 0) + v; }
    }
    if (!v) return;
    if (bloco === 'vendas') {
      const y = x.vendas[d] = x.vendas[d] || {}; y[k] = (y[k] || 0) + v;
      if (d > x.dre.ate) x.dre.ate = d; if (d > ultimo) ultimo = d; if (!inicio || d < inicio) inicio = d;
    }
    if (bloco === 'cmv') { const p = d + '|' + sub; x.pagos[p] = (x.pagos[p] || 0) + v; }
    if (bloco === 'fixo' || bloco === 'variavel' || sub === 'EMBALAGENS') contas[m] = (contas[m] || 0) + v;
  });
  const cent = o => { Object.keys(o).forEach(k => { o[k] = rsCent_(o[k]); }); return o; }, blocos = ['vendas', 'cmv', 'variavel', 'fixo'];
  Object.keys(mes).forEach(m => { const x = mes[m]; blocos.concat('semLiq').forEach(b => cent(x.dre[b])); if (x.dre.taxaReal < 0) { x.dre.taxaReal = 0; x.dre.semLiq = Object.assign({}, x.dre.vendas); } x.dre.taxaReal = rsCent_(x.dre.taxaReal); // líquido maior que o bruto no mês (lançamento antigo misturado): só a estimada
    Object.keys(x.vendas).forEach(d => cent(x.vendas[d])); Object.keys(x.tx).forEach(d => cent(x.tx[d])); Object.keys(x.liq).forEach(d => cent(x.liq[d]));
    x.pagos = Object.keys(x.pagos).sort().map(p => ({ d: p.slice(0, 10), c: p.slice(11), v: rsCent_(x.pagos[p]) })); });
  const metas = f.getSheetByName('CMV').getRange('B11:C20').getValues().filter(r => r[0] && Number(r[1]) > 0).map(r => ({ c: rsMaiu_(r[0]), p: Number(r[1]) }));
  blocos.forEach(b => cent(dreTot[b]));
  return { inicio: inicio, ultimo: ultimo, metas: metas, contas: cent(contas), comVenda: Object.keys(mes).filter(m => Object.keys(mes[m].vendas).length), dreTot: dreTot, meses: Object.keys(mes).sort(), mes: mes };
}
// Média por dia das contas nos 3 últimos meses fechados.
function frContasDia_(fr, hoje) {
  const fechados = Object.keys(fr.contas).filter(m => m < hoje.slice(0, 7) && fr.comVenda.indexOf(m) >= 0).sort().slice(-3);
  const dias = fechados.reduce((s, m) => s + new Date(Date.UTC(+m.slice(0, 4), +m.slice(5), 0)).getUTCDate(), 0);
  return dias ? rsCent_(fechados.reduce((s, m) => s + fr.contas[m], 0) / dias) : 0;
}

// Contas fixas da franquia com valor: [{ oque, valor }]. Servem para não incluir de novo um boleto que já é conta fixa.
function contasFixas_() {
  return SpreadsheetApp.openById(FRANQ_ID).getSheetByName('Contas à Pagar').getRange('D7:H26').getValues()
    .filter(r => rsMaiu_(r[0]) === 'FIXO' && Number(r[4]) > 0).map(r => ({ oque: String(r[2]).trim(), valor: Number(r[4]) }));
}
