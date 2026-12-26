/**
 * Hortifruti pago por Pix (pedido do Rodrigo, 26/12): as notas vão somando, por fornecedor, e com 5 em aberto a Gestão recebe o aviso para pagar.
 * A lista é a própria aba "Contas à Pagar": conta do fornecedor de hortifruti, sem vencimento e sem DATA PGTO. Não existe outra soma guardada:
 *  - nota recebida pela equipe entra sozinha (hxLancar_); nota mandada pelo chat é lançada lá com o nome do fornecedor no começo e a data da nota em RECEBIMENTO;
 *  - marcou como paga (aqui ou em Contas a pagar), sai da conta e a próxima nota começa de novo.
 * O widget do celular do Rodrigo usa a mesma regra: mudou aqui, mudar lá.
 */
const HX_NOTAS = 5, HX_CAT = 'HORTIFRUTI';

function hxForn_(t) { const n = rsForn_(t); return HORTI_FORN.find(f => n.indexOf(rsForn_(f)) === 0) || ''; }
// "Eco Frutas nota de 16/12 (morango, banana)" → "morango, banana": o nome e o dia já aparecem ao lado.
function hxDet_(oque, forn) { return oque.slice(forn.length).replace(/^\s*[–-]?\s*nota (de|recebida em) \d{2}\/\d{2}\s*/i, '').replace(/^\(total ([^()]*)\) – saldo$/, 'saldo da nota de $1').replace(/^\(([^()]*)\)$/, '$1').trim(); }
// Um grupo por fornecedor: { forn, notas: [{ chave, d, det, valor }], total, faltam }. faltam = quantas notas até o aviso.
function hxGrupos_(contas) {
  const g = {};
  contas.forEach(c => {
    if (c.temPgto || c.venc || !(c.valor > 0)) return;
    const f = hxForn_(c.oque); if (f) (g[f] = g[f] || []).push({ chave: c.chave, d: c.receb, det: hxDet_(c.oque, f), valor: c.valor });
  });
  return Object.keys(g).sort().map(f => ({ forn: f, notas: g[f].sort((a, b) => a.d.localeCompare(b.d)), total: rsCent_(g[f].reduce((s, n) => s + n.valor, 0)), faltam: Math.max(0, HX_NOTAS - g[f].length) }));
}

// Nota recebida → Contas à Pagar. r = linha da aba Recebimentos; lin = número dela. Devolve true se a nota já está nas contas.
// Nota que Claude já tinha lançado (mesmo fornecedor, dia e valor) não entra de novo. Com vencimento é boleto: segue o caminho dos outros fornecedores.
function hxLancar_(ss, sh, r, lin) {
  const forn = HORTI_FORN.indexOf(String(r[4])) >= 0 ? String(r[4]) : '', valor = rsCent_(Number(r[5]) || 0);
  if (!forn || !(valor > 0) || String(r[9]).trim() || r[11]) return false;
  const x = abaContas_(), na = x.lanc.getSheetByName(CP_NA_ABA), dia = hoje_(ss, r[13] instanceof Date ? r[13] : r[1]), origem = 'App Recebimento ' + r[0] + ' p1';
  const tem = contas_(x.lanc, x.cp), ja = tem.concat(na ? contas_(x.lanc, na) : []).some(c => c.origem === origem || (hxForn_(c.oque) === forn && c.receb === dia && c.valor === valor));
  if (!ja) {
    const itens = itensDoTexto_(r[6]).map(i => i.item).join(', ').slice(0, 90);
    novaConta_(x.lanc, x.cp, ['SDI', dataLanc_(x.lanc, dia), '', forn + ' nota de ' + dia.slice(8, 10) + '/' + dia.slice(5, 7) + (itens ? ' (' + itens + ')' : ''), HX_CAT, valor, '', '', origem, '', '']);
  }
  sh.getRange(lin, 12).setValue('Vencimento lançado');
  if (!ja) try { SpreadsheetApp.flush(); hxEmail_(hxGrupos_(contas_(x.lanc, x.cp)).find(g => g.forn === forn)); } catch (e) { console.error(e); } // sem o e-mail, o aviso do app continua
  return true;
}
// Um e-mail só, quando completa as 5.
function hxEmail_(g) {
  if (!g || g.notas.length !== HX_NOTAS) return;
  const seguro = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;'), dm = d => d.slice(8, 10) + '/' + d.slice(5, 7), td = 'padding:8px 12px;border-bottom:1px solid #999;';
  const titulo = 'Pagar ' + g.forn + ' por Pix: ' + g.notas.length + ' notas, ' + lbReais_(g.total);
  MailApp.sendEmail(Session.getEffectiveUser().getEmail(), titulo, titulo + '\n\n' + g.notas.map(n => dm(n.d) + ': ' + lbReais_(n.valor)).join('\n') + '\n\nTotal: ' + lbReais_(g.total),
    { htmlBody: '<p style="font-size:18px"><b>' + seguro(titulo) + '</b></p><table style="border-collapse:collapse;font-size:16px">' +
      g.notas.map(n => '<tr><td style="' + td + '"><b>' + dm(n.d) + '</b></td><td style="' + td + '">' + seguro(n.det) + '</td><td style="' + td + 'text-align:right"><b>' + lbReais_(n.valor) + '</b></td></tr>').join('') +
      '<tr style="background:#FFB62C"><td style="' + td + '" colspan="2"><b>Total</b></td><td style="' + td + 'text-align:right"><b>' + lbReais_(g.total) + '</b></td></tr></table><p style="font-size:16px">Depois do Pix, marque como pagas no app. Lá também dá para enviar a imagem com os dias e os valores.</p>' });
}
// Recebimento desfeito: a conta em aberto sai. A que já foi paga fica, porque o dinheiro saiu.
function hxTirar_(rec) {
  const x = abaContas_(); contas_(x.lanc, x.cp).filter(c => !c.temPgto && c.origem === 'App Recebimento ' + rec + ' p1').reverse().forEach(c => x.cp.deleteRow(c.lin));
}

// Tela inicial, só Gestão.
function avisosHorti_() {
  const x = abaContas_();
  return hxGrupos_(contas_(x.lanc, x.cp)).filter(g => !g.faltam).map(g => ({ tipo: 'critico', icone: '$', titulo: 'Pagar ' + g.forn + ' por Pix', sub: g.notas.length + ' notas, total ' + lbReais_(g.total), ir: 'financeiro', gestao: true, dono: true, pix: g, hoje: hoje_(planilha_()) }));
}

// As notas mostradas foram pagas num Pix só. d = { chaves, data }. Confere todas antes de gravar a primeira.
function hxPagar_(x, d, eu, hoje, agora) {
  if (!ISO_.test(d.data || '') || d.data > hoje) return { ok: false, erro: 'A data do pagamento não pode ser depois de hoje.' };
  const todas = contas_(x.lanc, x.cp), l = (d.chaves || []).map(k => todas.find(c => c.chave === k));
  if (!l.length || l.some(c => !c || !hxForn_(c.oque))) return { ok: false, mudou: true, erro: 'As notas mudaram na planilha. Atualizei a lista: confira o total de novo.' };
  if (!x.cp.getRange(1, CP_COLS).getValue()) x.cp.getRange(1, CP_COLS).setValue('COMO FOI PAGO');
  l.filter(c => !c.temPgto).forEach(c => {
    x.cp.getRange(c.lin, 7).setValue(dataLanc_(x.lanc, d.data)).setNumberFormat('dd/mm/yyyy');
    x.cp.getRange(c.lin, CP_COLS).setValue('Pix de ' + l.length + (l.length === 1 ? ' nota' : ' notas') + ' marcado no app por ' + eu.nome + ' em ' + agora);
  });
  return null;
}
