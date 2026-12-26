/**
 * Hortifruti pago por Pix (pedido do Rodrigo, 26/12): as notas vão somando, por fornecedor, e com 5 em aberto a Gestão recebe o aviso para pagar.
 * A lista é a própria aba "Contas à Pagar": conta do fornecedor de hortifruti, sem vencimento e sem DATA PGTO. Não existe outra soma guardada:
 *  - nota recebida pela equipe entra sozinha (hxLancar_); nota mandada pelo chat é lançada lá com o nome do fornecedor no começo e a data da nota em RECEBIMENTO;
 *  - marcou como paga (aqui ou em Contas a pagar), sai da conta e a próxima nota começa de novo.
 * Entrega sem nota (Irineu): fica em semValor até a Gestão pôr o valor (hxValor_). O valor vai para a linha do recebimento, de onde o CMV lê, e daí para as contas: uma vez em cada lugar.
 * Comprovante do Pix: opcional, só a Gestão. O app lê valor e data para comparar com a soma; a foto fica no Drive e o link vai em "COMO FOI PAGO" de cada nota paga.
 */
const HX_NOTAS = 5, HX_CAT = 'HORTIFRUTI', HX_LIVRE = ['Irineu Citrus']; // HX_LIVRE: ele paga na semana seguinte e às vezes junta duas (Rodrigo, 26/12); a regra das 5 não vale

function hxForn_(t) { const n = rsForn_(t); return HORTI_FORN.find(f => n.indexOf(rsForn_(f)) === 0) || ''; }
// "Eco Frutas nota de 16/12 (morango, banana)" → "morango, banana": o nome e o dia já aparecem ao lado.
function hxDet_(oque, forn) { return oque.slice(forn.length).replace(/^\s*[–-]?\s*(?:nota|entrega) (de|recebida em) \d{2}\/\d{2}\s*/i, '').replace(/^\(total ([^()]*)\) – saldo$/, 'saldo da nota de $1').replace(/^\(([^()]*)\)$/, '$1').trim(); }
// Um grupo por fornecedor: { forn, notas: [{ chave, d, det, valor }], total, faltam, livre, semValor: [{ rec, d, itens }] }. faltam = quantas notas até o aviso.
function hxGrupos_(contas, semValor) {
  const g = {}, sv = semValor || [];
  sv.forEach(s => { g[s.forn] = g[s.forn] || []; });
  contas.forEach(c => {
    if (c.temPgto || c.venc || !(c.valor > 0)) return;
    const f = hxForn_(c.oque); if (f) (g[f] = g[f] || []).push({ chave: c.chave, d: c.receb, det: hxDet_(c.oque, f), valor: c.valor });
  });
  return Object.keys(g).sort().map(f => ({ forn: f, notas: g[f].sort((a, b) => a.d.localeCompare(b.d)), total: rsCent_(g[f].reduce((s, n) => s + n.valor, 0)), faltam: Math.max(0, HX_NOTAS - g[f].length), livre: HX_LIVRE.indexOf(f) >= 0,
    semValor: sv.filter(s => s.forn === f).map(s => ({ rec: s.rec, d: s.d, itens: s.itens })) }));
}
const hxItens_ = t => itensDoTexto_(t).map(i => String(i.qtd).replace('.', ',') + ' x ' + i.item).join(', ');
const hxDia_ = (ss, r) => hoje_(ss, r[13] instanceof Date ? r[13] : r[1]);
// Entregas de hortifruti recebidas no app sem valor. Repetida que a Gestão ainda não somou, desfeita, com boleto ou já nas contas ficam fora.
function hxSemValor_(ss) {
  const sh = ss.getSheetByName(REC_ABA); if (!sh) return [];
  return linhas_(sh, REC_CAB.length).map((r, i) => ({ r: r, lin: i + 2 })).filter(x => { const r = x.r;
    return HORTI_FORN.indexOf(String(r[4])) >= 0 && !(Number(r[5]) > 0) && r[1] instanceof Date && r[8] !== 'Desfeito' && !String(r[9]).trim() && !r[11] && !(/^Nota repetida/.test(String(r[16])) && r[14] !== 'Somado no estoque'); })
    .map(x => ({ rec: String(x.r[0]), forn: String(x.r[4]), d: hxDia_(ss, x.r), itens: hxItens_(x.r[6]), lin: x.lin, r: x.r })).sort((a, b) => a.d.localeCompare(b.d));
}
// A Gestão põe o valor de uma entrega. d = { rec, valor }. Devolve null se deu certo.
function hxValor_(ss, d) {
  const valor = rsCent_(Number(d.valor) || 0); if (!(valor > 0)) return { ok: false, erro: 'Coloque o valor da entrega.' };
  const sh = ss.getSheetByName(REC_ABA), e = hxSemValor_(ss).find(x => x.rec === String(d.rec));
  if (!e) return sh && linhas_(sh, REC_CAB.length).some(r => String(r[0]) === String(d.rec) && r[8] !== 'Desfeito' && Number(r[5]) === valor) ? null // reenvio
    : { ok: false, mudou: true, erro: 'Essa entrega mudou na planilha. Atualizei a lista: confira de novo.' };
  const r = e.r.slice(); r[5] = valor;
  hxLancar_(ss, sh, r, e.lin); // primeiro a conta: se falhar, a entrega continua sem valor e dá para tentar de novo
  sh.getRange(e.lin, 6).setValue(valor);
  mudouAlgo_('recebimento'); // o CMV usa esse valor
  return null;
}

// Nota recebida → Contas à Pagar. r = linha da aba Recebimentos; lin = número dela. Devolve true se a nota já está nas contas.
// Nota que Claude já tinha lançado (mesmo fornecedor, dia e valor) não entra de novo. Com vencimento é boleto: segue o caminho dos outros fornecedores.
function hxLancar_(ss, sh, r, lin) {
  const forn = HORTI_FORN.indexOf(String(r[4])) >= 0 ? String(r[4]) : '', valor = rsCent_(Number(r[5]) || 0);
  if (!forn || !(valor > 0) || String(r[9]).trim() || r[11]) return false;
  const x = abaContas_(), na = x.lanc.getSheetByName(CP_NA_ABA), dia = hxDia_(ss, r), semNota = r[3] !== 'Com nota', origem = 'App Recebimento ' + r[0] + ' p1';
  const tem = contas_(x.lanc, x.cp), ja = tem.concat(na ? contas_(x.lanc, na) : []).some(c => c.origem === origem || (hxForn_(c.oque) === forn && c.receb === dia && c.valor === valor));
  if (!ja) {
    const itens = (semNota ? hxItens_(r[6]) : itensDoTexto_(r[6]).map(i => i.item).join(', ')).slice(0, 90);
    novaConta_(x.lanc, x.cp, ['SDI', dataLanc_(x.lanc, dia), '', forn + (semNota ? ' entrega de ' : ' nota de ') + dia.slice(8, 10) + '/' + dia.slice(5, 7) + (itens ? ' (' + itens + ')' : ''), HX_CAT, valor, '', '', origem, '', '']);
  }
  sh.getRange(lin, 12).setValue('Vencimento lançado');
  if (!ja) try { SpreadsheetApp.flush(); hxEmail_(hxGrupos_(contas_(x.lanc, x.cp)).find(g => g.forn === forn)); } catch (e) { console.error(e); } // sem o e-mail, o aviso do app continua
  return true;
}
// Um e-mail só, quando completa as 5.
function hxEmail_(g) {
  if (!g || g.livre || g.notas.length !== HX_NOTAS) return;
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
  const x = abaContas_(), ss = planilha_(), falta = g => g.semValor.length + (g.semValor.length === 1 ? ' entrega sem valor' : ' entregas sem valor');
  return hxGrupos_(contas_(x.lanc, x.cp), hxSemValor_(ss)).filter(g => !g.faltam && !g.livre || g.semValor.length).map(g => Object.assign(g.faltam || g.livre
    ? { titulo: g.forn + ': colocar o valor da entrega', sub: falta(g) }
    : { tipo: 'critico', titulo: 'Pagar ' + g.forn + ' por Pix', sub: g.notas.length + ' notas, total ' + lbReais_(g.total) + (g.semValor.length ? '; mais ' + falta(g) : '') },
    { icone: '$', ir: 'financeiro', gestao: true, dono: true, pix: g, hoje: hoje_(ss) }));
}

// As notas mostradas foram pagas num Pix só. d = { chaves, data, comp: { dataUrl, valor, data } }, comp opcional. Confere todas antes de gravar a primeira.
function hxPagar_(x, d, eu, hoje, agora) {
  if (!ISO_.test(d.data || '') || d.data > hoje) return { ok: false, erro: 'A data do pagamento não pode ser depois de hoje.' };
  const todas = contas_(x.lanc, x.cp), l = (d.chaves || []).map(k => todas.find(c => c.chave === k));
  if (!l.length || l.some(c => !c || !hxForn_(c.oque))) return { ok: false, mudou: true, erro: 'As notas mudaram na planilha. Atualizei a lista: confira o total de novo.' };
  return pagarContas_(x, l, d, hxForn_(l[0].oque), 'Pix de ' + l.length + (l.length === 1 ? ' nota' : ' notas') + ' marcado no app por ' + eu.nome + ' em ' + agora);
}
// Marca como pagas as contas de l que ainda estão em aberto, com o mesmo comprovante (opcional). Devolve null se deu certo.
function pagarContas_(x, l, d, nome, como) {
  const abertas = l.filter(c => !c.temPgto); if (!abertas.length) return null; // reenvio
  const comp = guardarComprovante_(d, nome); if (comp.erro) return comp; // a foto primeiro: se não salvar, nada fica marcado
  if (!x.cp.getRange(1, CP_COLS).getValue()) x.cp.getRange(1, CP_COLS).setValue('COMO FOI PAGO');
  abertas.forEach(c => {
    x.cp.getRange(c.lin, 7).setValue(dataLanc_(x.lanc, d.data)).setNumberFormat('dd/mm/yyyy');
    x.cp.getRange(c.lin, CP_COLS).setValue(como + comp.txt);
  });
  return null;
}

// ---------- Comprovante do Pix: vale para qualquer conta ----------
// d = { data, comp: { dataUrl, valor, data } }. Devolve { txt } para o "COMO FOI PAGO" (vazio sem comprovante) ou { ok: false, erro }.
function guardarComprovante_(d, nome) {
  if (!d.comp || !d.comp.dataUrl) return { txt: '' };
  const b = lbFoto_(d.comp.dataUrl), v = Number(d.comp.valor) > 0 ? lbReais_(d.comp.valor) : 'valor não lido'; if (!b) return { ok: false, erro: 'O comprovante não abriu. Escolha a foto de novo.' };
  return { txt: '; comprovante (' + v + (ISO_.test(String(d.comp.data)) ? ', ' + lbDm_(d.comp.data) : '') + '): ' + pastaEntrada_('Comprovantes de Pix').createFile(b.setName(d.data + ' Pix ' + String(nome).replace(/[\\/:*?"<>|]+/g, ' ').slice(0, 50).trim() + ' ' + v + '.jpg')).getUrl() };
}
// Só lê; não grava. O que não der para ler não impede de guardar a foto.
function lerPix_(d) {
  if (!ehDonoToken_(d.token)) return semPin_();
  if (typeof Drive === 'undefined') return { ok: false, erro: 'Leitura de foto ainda não ligada no Apps Script.' };
  const b = lbFoto_(d.dataUrl); if (!b) return { ok: false, erro: 'Escolha uma imagem.' };
  return Object.assign({ ok: true }, analisarPix_(lbOcr_(b), hoje_(planilha_())));
}
// { reconhecida, agendado, valor: null = não achou, data: '' = não achou }.
function analisarPix_(texto, hoje) {
  const mes = /(\d{1,2})\s*(?:DE\s+|[\/.-]\s*)?(JAN|FEV|MAR|ABR|MAI|JUN|JUL|AGO|SET|OUT|NOV|DEZ)[A-Z]*\.?\s*(?:DE\s+|[\/.-]\s*)?(\d{4})/g; // "11 de dezembro de 2026", "11 DEZ 2026"
  const U = String(texto || '').split(/\r?\n/).filter(l => l.trim()).map(l => fechSem_(l).replace(mes, (t, a, m, n) => ('0' + a).slice(-2) + '/' + m + '/' + n).replace(/(\d{2})-(\d{2})-(\d{4})/g, '$1/$2/$3')), u = U.join('\n');
  const r = { reconhecida: /\bPIX\b/.test(u) || /COMPROVANTE/.test(u) && /TRANSFERENCIA|PAGAMENTO/.test(u), agendado: /AGENDAD/.test(u), valor: null, data: '' }; if (!r.reconhecida) return r;
  // Valor: o que está ao lado de "Valor"; sem isso, só quando a foto mostra um valor único. Saldo e tarifa não contam.
  const fora = /SALDO|TARIFA|LIMITE|\bTAXA\b|DESCONTO|JUROS|MULTA/;
  for (let i = 0; i < U.length && !r.valor; i++) if (/VALOR/.test(U[i]) && !fora.test(U[i])) for (let k = i; k < Math.min(U.length, i + 3) && !fora.test(U[k]); k++) { const v = fechValores_(U[k]).find(x => x > 0); if (v) { r.valor = v; break; } }
  if (!r.valor) { const t = U.filter((l, i) => !fora.test(l + ' ' + (U[i - 1] || ''))).reduce((s, l) => s.concat(fechValores_(l)), []).filter(v => v > 0); if (t.length && t.every(v => v === t[0])) r.valor = t[0]; }
  // Data: a do pagamento. Mais de uma data sem dizer qual é: não escolhe.
  const datas = U.map((l, i) => ({ d: fechData_(l), t: l + ' ' + (i && !fechData_(U[i - 1]) ? U[i - 1] : '') })).filter(x => ISO_.test(x.d) && x.d <= hoje && !/VENC|EMITID|EMISSAO|IMPRESS|NASC/.test(x.t));
  const pg = datas.filter(x => /REALIZAD|EFETUAD|PAGAMENTO|\bPAGO\b|TRANSACAO|TRANSFERENCIA|ENVIAD|DATA/.test(x.t)), l = pg.length ? pg : datas; if (l.length && l.every(x => x.d === l[0].d)) r.data = l[0].d;
  return r;
}
