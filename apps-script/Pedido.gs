/* ===================== PEDIDO A FORNECEDORES (tela do app, Gestão) =====================
 * Lê a aba Pedido (mesma lógica do app antigo): C estoque, D sugerido, E ajuste, F final, H fornecedor, I item, J un, K mín, L alvo, M múlt;
 * painel T:W (T fornecedor, W feito); AB = fornecedor só desta vez.
 * Feito: marca W, grava o pedido na aba "Pedidos feitos" com a previsão de entrega (avisos de entrega/atraso).
 */
const PF_ABA = 'Pedidos feitos';
const PF_CAB = ['Data', 'Quem', 'Fornecedor', 'Item', 'Qtd', 'Previsão de entrega', 'Status', 'ID'];

// Último pedido (mesmo ID) do fornecedor que não foi desfeito nem cancelado. travado = alguma coisa dele já chegou.
function ultimoPedido_(vals, forn) {
  let id = '', data = null;
  vals.forEach(r => { if (r[2] === forn && r[7] && ['Desfeito', 'Cancelado'].indexOf(String(r[6])) < 0 && r[0] instanceof Date && (!data || r[0] >= data)) { id = r[7]; data = r[0]; } });
  if (!id) return null;
  return { id: id, data: data, travado: vals.some(r => r[7] === id && ['Aguardando entrega', 'Desfeito', 'Cancelado'].indexOf(String(r[6])) < 0) };
}

// Carnes: compradas cruas no RR, voltam desfiadas em pacotes de 1 kg. Rendimento em Consumo!B7 (frango) e B8 (carne).
function carnesCruas_(ss) {
  const r = ss.getSheetByName('Consumo').getRange('B7:B8').getValues();
  const rend = (v, padrao) => (Number(v) > 0 && Number(v) <= 1 ? Number(v) : padrao);
  return { 'Frango Desfiado 1kg': { nome: 'Filé de frango (cru)', rend: rend(r[0][0], 0.6) }, 'Carne Desfiada 1kg': { nome: 'Bife do vazio (cru)', rend: rend(r[1][0], 0.5) } };
}

function dadosPedido_() {
  const ss = planilha_(), tz = ss.getSpreadsheetTimeZone();
  const sh = ss.getSheetByName('Pedido');
  const v = sh.getRange('A4:M303').getValues();
  const curto = {}, fone = {}, todos = [];
  ss.getSheetByName('Cadastro').getRange('K2:Q61').getValues().forEach(r => {
    if (r[0]) { curto[r[0]] = String(r[5] || r[0]); fone[r[0]] = String(r[6] || ''); }
    if (r[0] && r[1] !== 'Não') todos.push(r[0]);
  });
  const padrao = {};
  ss.getSheetByName('Cadastro').getRange('A2:C301').getValues().forEach(r => { if (r[0]) padrao[r[0]] = r[2]; });
  const feito = {};
  sh.getRange('T4:W63').getValues().forEach(r => { if (r[0]) feito[r[0]] = r[3] === true; });
  const preco = {};
  ss.getSheetByName('Preços').getRange('A5:D300').getValues().forEach(r => { if (r[0] && typeof r[3] === 'number') preco[r[0]] = r[3]; });
  const n = x => (typeof x === 'number' ? x : null);
  const cruas = carnesCruas_(ss);
  const itens = [];
  v.forEach(r => {
    if (!r[8]) return;
    itens.push({ item: String(r[8]), un: String(r[9] || ''), forn: String(r[7] || ''), padrao: String(padrao[r[8]] || r[7] || ''), est: n(r[2]),
      sug: n(r[3]) || 0, aj: r[4] === '' ? null : n(r[4]), fin: n(r[5]) || 0, min: n(r[10]) || 0, alvo: n(r[11]) || 0,
      mult: n(r[12]) || 1, preco: preco[r[8]] == null ? null : preco[r[8]], cru: cruas[r[8]] || null });
  });
  const forn = [];
  todos.concat(itens.map(x => x.forn)).forEach(f => { if (f && forn.indexOf(f) < 0) forn.push(f); });
  const extra = fornExtra_(ss); // contato, pedido mínimo, dias e pagamento (Ajustes › Fornecedores)
  const dc = ss.getSheetByName('Consumo').getRange('B4').getValue();
  const pf = ss.getSheetByName(PF_ABA), feitos = pf ? linhas_(pf, 8) : [];
  const travado = f => { const u = feito[f] ? ultimoPedido_(feitos, f) : null; return !!(u && u.travado); };
  return { ok: true, itens: itens, forn: forn.map(f => ({ nome: f, curto: curto[f] || f, feito: !!feito[f], travado: travado(f), fone: fone[f] || '', info: extra[f] || null })),
    dataContagem: dc instanceof Date ? Utilities.formatDate(dc, tz, 'dd/MM') : String(dc || '') };
}

// dados = { ajustes: { item: número | '' }, fornecedores: { item: fornecedor | '' } }
function salvarPedido_(d) {
  const tem = (o, k) => o && Object.prototype.hasOwnProperty.call(o, k);
  const sh = planilha_().getSheetByName('Pedido');
  const itens = sh.getRange('I4:I303').getValues();
  const col = sh.getRange('E4:E303'), colF = sh.getRange('AB4:AB303');
  const aj = col.getValues(), fo = colF.getValues();
  itens.forEach((r, k) => {
    if (!r[0]) return;
    if (tem(d.ajustes, r[0])) { const x = d.ajustes[r[0]]; aj[k][0] = (x === '' || x === null) ? '' : Number(x); }
    if (tem(d.fornecedores, r[0])) fo[k][0] = d.fornecedores[r[0]] || '';
  });
  col.setValues(aj); colF.setValues(fo);
  return { ok: true };
}

// dados = { quem, quando, forn, feito: bool, previsao: 'aaaa-mm-dd', itens: [{item, qtd}], ajustes, fornecedores }
function pedidoFeito_(id, d) {
  const ss = planilha_();
  const ult = d.feito ? null : ultimoPedido_(linhas_(aba_(ss, PF_ABA, PF_CAB), 8), d.forn);
  if (ult && ult.travado) return { ok: true, travado: true }; // já chegou: só dá para mexer desfazendo a chegada em Entregas
  if (d.ajustes || d.fornecedores) salvarPedido_(d);
  const sh = ss.getSheetByName('Pedido'), t = sh.getRange('T4:T63').getValues();
  for (let k = 0; k < t.length; k++) if (t[k][0] === d.forn) { sh.getRange(4 + k, 23).setValue(!!d.feito); break; }
  const pf = aba_(ss, PF_ABA, PF_CAB);
  const vals = linhas_(pf, 8);
  if (d.feito) {
    if (vals.some(r => r[7] === id)) return { ok: true, repetido: true };
    const quando = d.quando ? new Date(d.quando) : new Date();
    const prev = d.previsao ? new Date(d.previsao + 'T12:00:00') : '';
    const linhas = (d.itens || []).filter(x => Number(x.qtd) > 0).map(x => [quando, d.quem || '', d.forn, x.item, Number(x.qtd), prev, 'Aguardando entrega', id]);
    if (linhas.length) pf.getRange(pf.getLastRow() + 1, 1, linhas.length, 8).setValues(linhas);
  } else {
    // Desfez o Feito: cancela o último pedido desse fornecedor (nada dele chegou ainda).
    vals.forEach((r, k) => { if (ult && r[7] === ult.id && r[6] === 'Aguardando entrega') pf.getRange(k + 2, 7).setValue('Desfeito'); });
  }
  return { ok: true };
}

// Recebimento do fornecedor: confere item a item com o pedido (conciliação pedido × nota).
// Qual pedido: o mais novo feito ATÉ a data da nota. Nota de antes do pedido é de outra compra: não compara.
// Chegou tudo → "Recebido". Chegou menos → "Faltou" (aparece em Entregas). Sem itens na nota → todos "Recebido".
// Pedido que veio em 2 notas: a 2ª completa o que ficou "Faltou" (até 7 dias depois do pedido).
// Coluna J: ID do(s) recebimento(s), separados por vírgula, para poder desfazer.
const recsDe_ = v => String(v || '').split(',').map(x => x.trim()).filter(Boolean);
// Pedidos que ainda podem receber nota: [{ id, forn, data, espera, faltou, itens: só os que ainda não chegaram }]
function pedidosEmAberto_(ss, vals) {
  const g = {};
  vals.forEach(r => {
    if (!(r[0] instanceof Date)) return;
    const d = hoje_(ss, r[0]), o = g[r[7]] || (g[r[7]] = { id: r[7], forn: r[2], data: d, espera: false, faltou: false, itens: [] });
    if (d < o.data) o.data = d;
    if (r[6] === 'Aguardando entrega' || r[6] === 'Chegou, falta nota') { o.espera = true; o.itens.push(String(r[3])); }
    if (r[6] === 'Faltou') { o.faltou = true; o.itens.push(String(r[3])); }
  });
  return Object.keys(g).map(k => g[k]).filter(o => o.espera || o.faltou);
}
const diasEntre_ = (a, b) => Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / 864e5);
// Se a nota tem itens, o pedido precisa ter pelo menos um deles. A tela do Recebimento usa a mesma regra (acharPedido).
function pedidoDaNota_(ss, vals, forn, dataNota, itens) {
  const nomes = (itens || []).map(i => i.item);
  return pedidosEmAberto_(ss, vals).filter(o => o.forn === forn && o.data <= dataNota && (o.espera || diasEntre_(o.data, dataNota) <= 7) &&
    (!nomes.length || o.itens.some(i => nomes.indexOf(i) >= 0)))
    .sort((x, y) => (y.data < x.data ? -1 : y.data > x.data ? 1 : 0))[0] || null;
}
// Dá baixa no pedido e devolve { achou, sobra: { item: qtd que veio fora do pedido ou a mais } }. simular = só calcula, não grava; devolve junto o que leu (lido), para a gravação logo em seguida não ler tudo de novo.
function baixarPedidos_(forn, itens, recId, dataNota, simular, lido) {
  const ss = planilha_(), pf = ss.getSheetByName(PF_ABA); if (!pf) return { achou: false, sobra: {} };
  const vals = lido ? lido.vals : linhas_(pf, 10), ped = pedidoDaNota_(ss, vals, forn, dataNota || hoje_(ss), itens); if (!ped) return { achou: false, sobra: {} };
  const veio = {}; (itens || []).forEach(it => { veio[it.item] = (veio[it.item] || 0) + (Number(it.qtd) || 0); });
  const temItens = Object.keys(veio).length > 0;
  if (!simular && pf.getRange('I1').getValue() === '') pf.getRange('I1').setValue('Chegou (qtd)');
  if (!simular && pf.getRange('J1').getValue() === '') pf.getRange('J1').setValue('Recebimento (ID)');
  // Vendido por peso (kg, carnes): a nota nunca vem no peso exato. Até 5% a menos conta como recebido.
  const peso = lido ? lido.peso : {}, cruas = lido ? null : carnesCruas_(ss);
  if (!lido) ss.getSheetByName('Cadastro').getRange('A2:B301').getValues().forEach(r => { if (r[0] && (String(r[1]).trim() === 'kg' || cruas[r[0]])) peso[r[0]] = 1; });
  vals.forEach((r, k) => {
    const faltou = r[6] === 'Faltou';
    if (r[7] !== ped.id || r[2] !== forn || !(faltou || r[6] === 'Aguardando entrega' || r[6] === 'Chegou, falta nota')) return;
    const recs = recsDe_(r[9]).concat(recId || []).join(', ');
    if (!temItens) { if (!faltou && !simular) { pf.getRange(k + 2, 7).setValue('Recebido'); pf.getRange(k + 2, 10).setValue(recs); } return; }
    const q = veio[r[3]] || 0, pedido = Number(r[4]) || 0, antes = faltou ? Number(r[8]) || 0 : 0;
    const usado = Math.min(q, Math.max(0, pedido - antes)), total = antes + usado; veio[r[3]] = q - usado;
    if (peso[r[3]] && usado && veio[r[3]] <= pedido * 0.1) veio[r[3]] = 0; // por peso: até 10% a mais é normal
    if (simular || (faltou && !usado)) return;
    pf.getRange(k + 2, 7, 1, 4).setValues([[total >= pedido * (peso[r[3]] ? 0.95 : 1) - 1e-9 ? 'Recebido' : 'Faltou', r[7], total, recs]]);
  });
  const sobra = {}; Object.keys(veio).forEach(k => { if (veio[k] > 1e-6) sobra[k] = Math.round(veio[k] * 1000) / 1000; });
  return { achou: true, sobra: sobra, lido: { vals: vals, peso: peso } };
}

// Quando o pedido deve chegar: o prazo do fornecedor e, se ele só entrega em alguns dias da semana, o primeiro desses dias (Ajustes › Fornecedores).
// Pedido de madrugada (antes das 5h) conta como o da noite anterior. Mesma conta em js/envio.js (previsao).
function previsaoEntrega_(ss, forn, quando) {
  const a = ajustes_(), p = a.prazos[forn], dias = a.entregaDias[forn] || [];
  let d = vdDia_(hoje_(ss, new Date(quando.getTime() - 5 * 36e5)), p === undefined ? 1 : p);
  for (let i = 0; i < 6 && dias.length && dias.indexOf(new Date(d + 'T12:00:00Z').getUTCDay()) < 0; i++) d = vdDia_(d, 1);
  return new Date(d + 'T12:00:00');
}

// Avisos: entrega prevista hoje (equipe) e pedido atrasado (Gestão).
function avisosPedidos_(ss) {
  const pf = ss.getSheetByName(PF_ABA), av = []; if (!pf) return av;
  const hoje = hoje_(ss), grupos = {};
  linhas_(pf, 8).forEach(r => {
    if (r[6] === 'Chegou, falta nota') { const k2 = 'nota|' + r[2]; if (!grupos[k2]) { grupos[k2] = 1; av.push({ icone: 'N', titulo: 'Mandar a nota: ' + r[2], sub: 'a mercadoria chegou sem a nota no app', ir: 'recebimento' }); } return; }
    if (r[6] !== 'Aguardando entrega' || !(r[5] instanceof Date)) return;
    const k = r[2] + '|' + hoje_(ss, r[0]); (grupos[k] = grupos[k] || { forn: r[2], feito: r[0], prev: r[5], n: 0 }).n++;
  });
  Object.keys(grupos).forEach(k => {
    if (k.indexOf('nota|') === 0) return;
    const g = grupos[k], p = hoje_(ss, g.prev), dd = x => Utilities.formatDate(x, ss.getSpreadsheetTimeZone(), 'dd/MM');
    if (p === hoje) av.push({ icone: 'E', titulo: 'Entrega prevista hoje: ' + g.forn, sub: g.n + ' itens • confira no Recebimento', ir: 'recebimento' });
    else if (p < hoje) av.push({ tipo: 'critico', icone: 'E', titulo: g.forn + ' – pedido de ' + dd(g.feito) + ' não chegou', sub: 'previsto ' + dd(g.prev) + ' • veja em Entregas', ir: 'entregas', gestao: true });
  });
  return av;
}
