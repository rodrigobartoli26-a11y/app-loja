/**
 * Financeiro › CMV e DRE (só a Gestão, pelo POST 'ler' com PIN): limite de compras por categoria e resultado da semana e do mês.
 * Só lê. Nada é gravado, e nenhum valor do negócio fica no código (o repositório é público).
 *  - Vendas: fechamento de caixa do app; no dia em que não houver, as Movimentações da cópia de consulta da franquia.
 *  - Compras: pela DATA DA NOTA (aba Preços e, enquanto a nota não foi lançada lá, o Recebimento do app). A franquia conta pela data do pagamento.
 *  - Metas de cada categoria: aba "CMV" da cópia de consulta (coluna C). Mudou lá, muda aqui.
 *  - Contas: média por dia dos 3 últimos meses fechados (fixas, variáveis e embalagens), para o aluguel não pesar numa semana só.
 *  - DRE: valor bruto das Movimentações da cópia, por mês, nas mesmas divisões da franquia.
 *  - Estoque: cada contagem x custo do Cadastro, para o custo real (o que tinha + o que comprou - o que sobrou).
 */
const FRANQ_ID = '16NotfAru48fu4DjTH_t-PZFjyRtpkxYgalnv5EN7Ljg';
const RS_SEM_NOTA = ['HORTIFRUTI', 'FRETE']; // quase nunca têm nota lançada: vale o pagamento até aparecer o primeiro recebimento no app
const RS_DIAS = 130;

const rsMaiu_ = t => String(t || '').trim().toUpperCase();
const rsForn_ = t => normal_(t).replace(/ /g, '');
const rsCent_ = v => Math.round(v * 100) / 100;

function dadosResultado_() {
  const ss = planilha_(), hoje = hoje_(ss), lim = hoje_(ss, new Date(Date.now() - RS_DIAS * 864e5)), cad = rsCadastro_(ss);
  let fr = null; try { fr = rsFranquia_(lim, hoje); } catch (e) { console.error(e); }
  const vendas = fr ? fr.vendas : {};
  dadosVendas_().dias.forEach(v => { const t = { b: 0 }; Object.keys(VD_FORMAS).forEach(k => { t[k] = v[k]; t.b += v[k]; }); if (t.b > 0) vendas[v.d] = t; });
  const compras = rsCompras_(ss, cad, lim), notas = compras.filter(c => c.nota).map(c => c.d).sort();
  if (fr) RS_SEM_NOTA.forEach(cat => {
    const ini = compras.filter(c => c.c === cat).map(c => c.d).sort()[0] || '9999';
    fr.pagos.filter(p => p.c === cat && (cat === 'FRETE' || p.d < ini)).forEach(p => compras.push({ d: p.d, c: cat, v: p.v, pago: true }));
  });
  // Meses de antes das notas item a item: vale o que foi pago, como na franquia.
  const comeco = (compras.filter(c => c.nota).map(c => c.d).sort()[0] || '9999-99').slice(0, 7) + '-01';
  if (fr) fr.pagos.filter(p => p.d < comeco && RS_SEM_NOTA.indexOf(p.c) < 0).forEach(p => compras.push({ d: p.d, c: p.c, v: p.v, pago: true }));
  return { ok: true, hoje: hoje, franquia: !!fr, metas: fr ? fr.metas : [], contasDia: fr ? fr.contasDia : 0, dre: fr ? fr.dre : {}, taxas: taxasVendas_(ss),
    vendas: Object.keys(vendas).filter(d => d >= lim && d <= hoje).sort().map(d => Object.assign({ d: d }, vendas[d], { b: rsCent_(vendas[d].b) })),
    compras: rsSoma_(compras.filter(c => c.d >= lim && c.d <= hoje)), comecoNotas: comeco, ultimaNota: notas.length ? notas[notas.length - 1] : '', contagens: rsContagens_(ss, cad, lim, hoje) };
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
    if (d >= lim) out.push({ d: d, c: cad.cat(String(r[3]), r[1]), v: Number(r[7]), nota: true });
  });
  const sh = ss.getSheetByName(REC_ABA);
  if (sh) linhas_(sh, REC_CAB.length).forEach(r => {
    if (!(r[1] instanceof Date) || r[3] === GABRIEL || r[8] === 'Desfeito' || /^Nota repetida/.test(String(r[16]))) return;
    if (r[3] === 'Com nota' && r[8] !== 'Nota a lançar') return; // já lançada na aba Preços
    if (soNum_(r[17]) && nums[rsForn_(r[4]) + '|' + rsNota_(r[17])]) return;
    const d = r[13] instanceof Date ? hoje_(ss, r[13]) : hoje_(ss, r[1]); if (d < lim) return;
    // O valor da nota é dividido entre as categorias pelo custo dos itens; sem valor digitado, vale o custo do Cadastro.
    const custos = itensDoTexto_(r[6]).map(it => ({ c: cad.cat(it.item, r[4]), v: (cad.item[it.item] ? cad.item[it.item].custo : 0) * (Number(it.qtd) || 0) }));
    const soma = custos.reduce((s, c) => s + c.v, 0), total = Number(r[5]) || soma; if (!(total > 0)) return;
    if (soma > 0) custos.filter(c => c.v > 0).forEach(c => out.push({ d: d, c: c.c, v: total * c.v / soma, nota: r[3] === 'Com nota' }));
    else out.push({ d: d, c: cad.cat('', r[4]), v: total, nota: r[3] === 'Com nota' });
  });
  return out;
}
// "208101 (folha 1)" e "000208101" são a mesma nota.
function rsNota_(t) { return soNum_(String(t).split('(')[0]).replace(/^0+/, ''); }

/* ---------- Contagens: valor do estoque, sem embalagens ---------- */
// dif = quanto o estoque mudou desde a contagem anterior, só com os itens contados nas duas.
function rsContagens_(ss, cad, lim, hoje) {
  const por = {}, soma = (d, item, q) => {
    const c = cad.item[item]; if (!c || !c.custo || c.cat === 'EMBALAGENS' || typeof q !== 'number') return;
    (por[d] = por[d] || {})[item] = q * c.custo;
  };
  const h = ss.getSheetByName('Histórico');
  if (h) linhas_(h, 3).forEach(r => { if (r[0] instanceof Date) { const d = hoje_(ss, r[0]); if (d >= lim) soma(d, String(r[1]), r[2]); } });
  // A contagem atual só vai para o Histórico quando chega a próxima.
  const con = ss.getSheetByName('Consumo'), b4 = con ? con.getRange('B4').getValue() : '';
  if (b4 instanceof Date) { const d = hoje_(ss, b4); delete por[d]; ss.getSheetByName('Pedido').getRange('C4:I303').getValues().forEach(r => { if (r[6]) soma(d, String(r[6]), r[0]); }); }
  let ant = null;
  return Object.keys(por).filter(d => d <= hoje).sort().map(d => {
    const a = por[d], v = Object.keys(a).reduce((s, i) => s + a[i], 0);
    const dif = ant ? Object.keys(a).reduce((s, i) => s + (i in ant ? a[i] - ant[i] : 0), 0) : 0;
    ant = a; return { d: d, v: rsCent_(v), dif: rsCent_(dif) };
  });
}

/* ---------- Cópia de consulta da franquia ---------- */
function rsFranquia_(lim, hoje) {
  const f = SpreadsheetApp.openById(FRANQ_ID), tz = f.getSpreadsheetTimeZone(), mv = f.getSheetByName('Movimentações');
  const forma = { 'ENTRADA CRÉDITO': 'cred', 'ENTRADA DÉBITO': 'deb', 'ENTRADA DINHEIRO': 'din', 'ENTRADA PIX': 'pix', 'ENTRADA IFOOD': 'ifood' };
  const vendas = {}, pagos = [], contas = {}, comVenda = {}, mes = hoje.slice(0, 7), dre = {}, dreDe = (+hoje.slice(0, 4) - 1) + hoje.slice(4, 7) + '-01';
  mv.getRange(9, 7, Math.max(1, mv.getLastRow() - 8), 12).getValues().forEach(r => { // G Data ... N Subcategoria, P Centro de custo, R Valor bruto
    if (!(r[0] instanceof Date)) return;
    const v = Number(r[11]) || 0, d = Utilities.formatDate(r[0], tz, 'yyyy-MM-dd'), sub = rsMaiu_(r[7]), centro = rsMaiu_(r[9]); if (!v || d > hoje) return;
    // DRE: valor bruto por mês, com as mesmas divisões da aba "DRE" da franquia (as embalagens ficam dentro do CMV).
    const bloco = { 'FATURAMENTO': 'vendas', 'CMV': 'cmv', 'VARIÁVEL': 'variavel', 'FIXO': 'fixo' }[centro];
    if (bloco && d >= dreDe) {
      const x = dre[d.slice(0, 7)] = dre[d.slice(0, 7)] || { vendas: {}, cmv: {}, variavel: {}, fixo: {}, ate: '' }, k = bloco === 'vendas' ? forma[sub] || 'outras' : sub || 'SEM CATEGORIA';
      x[bloco][k] = (x[bloco][k] || 0) + v; if (bloco === 'vendas' && d > x.ate) x.ate = d;
    }
    if (d < lim) return;
    if (centro === 'FATURAMENTO') { const x = vendas[d] = vendas[d] || { b: 0 }; x.b += v; if (forma[sub]) x[forma[sub]] = (x[forma[sub]] || 0) + v; comVenda[d.slice(0, 7)] = 1; return; }
    if (centro === 'CMV') pagos.push({ d: d, c: sub, v: v });
    if (centro === 'FIXO' || centro === 'VARIÁVEL' || sub === 'EMBALAGENS') contas[d.slice(0, 7)] = (contas[d.slice(0, 7)] || 0) + v;
  });
  // Só meses inteiros dentro do período lido.
  const fechados = Object.keys(contas).filter(m => m < mes && m + '-01' >= lim && comVenda[m]).sort().slice(-3);
  const dias = fechados.reduce((s, m) => s + new Date(Date.UTC(+m.slice(0, 4), +m.slice(5), 0)).getUTCDate(), 0);
  const metas = f.getSheetByName('CMV').getRange('B11:C20').getValues().filter(r => r[0] && Number(r[1]) > 0).map(r => ({ c: rsMaiu_(r[0]), p: Number(r[1]) }));
  Object.keys(dre).forEach(m => ['vendas', 'cmv', 'variavel', 'fixo'].forEach(b => Object.keys(dre[m][b]).forEach(k => { dre[m][b][k] = rsCent_(dre[m][b][k]); })));
  return { vendas: vendas, dre: dre, pagos: pagos, metas: metas, contasDia: dias ? rsCent_(fechados.reduce((s, m) => s + contas[m], 0) / dias) : 0 };
}

// Contas fixas da franquia com valor: [{ oque, valor }]. Servem para não incluir de novo um boleto que já é conta fixa.
function contasFixas_() {
  return SpreadsheetApp.openById(FRANQ_ID).getSheetByName('Contas à Pagar').getRange('D7:H26').getValues()
    .filter(r => rsMaiu_(r[0]) === 'FIXO' && Number(r[4]) > 0).map(r => ({ oque: String(r[2]).trim(), valor: Number(r[4]) }));
}
