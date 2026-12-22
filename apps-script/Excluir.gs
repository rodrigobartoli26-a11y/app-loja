/* ===================== EXCLUIR UM LANÇAMENTO (só Gestão, no Histórico do dia) =====================
 * Apaga a linha da planilha e o efeito dela: o estoque volta, o pedido volta a esperar e a conta não paga sai de Contas a pagar.
 * As fotos vão para a lixeira do Drive. Fica só uma linha na aba "Excluídos": o que era, quem excluiu e quando.
 * A contagem semanal e a de embalagens não passam por aqui: o pedido e o consumo são calculados com elas.
 * d = { token, tipo, chave, dia: 'yyyy-mm-dd' do lançamento, txt }
 */
const EXC_ABA = 'Excluídos', EXC_CAB = ['Dia do lançamento', 'Excluído em', 'Por', 'O que era', 'ID'];
const EXC_NOME = { caixa: 'Fechamento de caixa', checklist: 'Checklist', deposito: 'Buscar no depósito', recebimento: 'Recebimento', descarte: 'Descarte', horti: 'Contagem do hortifruti',
  hortiPedido: 'Pedido de hortifruti', rodada: 'Massa', massas: 'Contagem das massas', pendencia: 'Pendência', pedido: 'Pedido' };

function excluirLancamento_(id, d) {
  const p = ehDonoToken_(d.token); if (!p) return semPin_();
  const fn = { caixa: excCaixa_, checklist: excChecklist_, deposito: excDeposito_, recebimento: excRecebimento_, descarte: excDescarte_, horti: excHorti_,
    hortiPedido: excHortiPedido_, rodada: excRodada_, massas: excMassas_, pendencia: excPendencia_, pedido: excPedido_ }[d.tipo];
  const chave = String(d.chave || ''), dia = String(d.dia || '');
  if (!fn || !chave || !ISO_.test(dia)) return { ok: false, erro: 'Não sei qual lançamento excluir.' };
  const ss = planilha_(), sx = aba_(ss, EXC_ABA, EXC_CAB);
  if (linhas_(sx, 5).some(r => r[4] === id)) return { ok: true, repetido: true };
  const r = fn(ss, chave, dia, p);
  if (r.erro) return { ok: false, erro: r.erro };
  if (!r.n) return { ok: true, repetido: true }; // já não estava na planilha
  sx.appendRow([dia, new Date(), p.nome, EXC_NOME[d.tipo] + (d.txt ? ': ' + String(d.txt).replace(/\s+/g, ' ').slice(0, 120) : ''), id]);
  return { ok: true, aviso: r.aviso || '' };
}
// O que foi excluído de um dia: uma linha por lançamento.
function excluidosDoDia_(ss, dia) {
  const sh = ss.getSheetByName(EXC_ABA), tz = ss.getSpreadsheetTimeZone(); if (!sh) return [];
  return linhas_(sh, 5).filter(r => (r[0] instanceof Date ? hoje_(ss, r[0]) : String(r[0])) === dia)
    .map(r => ({ txt: String(r[3]), quem: String(r[2]), quando: r[1] instanceof Date ? Utilities.formatDate(r[1], tz, "dd/MM 'às' HH:mm") : '' }));
}

// Apaga as linhas em que serve(r) é verdade, de baixo para cima, e manda para a lixeira as fotos das colunas fotos (a partir de 0). Devolve as linhas apagadas.
function excLinhas_(sh, cols, serve, fotos) {
  if (!sh) return [];
  const l = linhas_(sh, cols), fora = [];
  for (let i = l.length - 1; i >= 0; i--) if (serve(l[i])) { sh.deleteRow(i + 2); fora.unshift(l[i]); }
  fora.forEach(r => (fotos || []).forEach(c => (String(r[c]).match(/\/d\/[\w-]{20,}/g) || []).forEach(m => { try { DriveApp.getFileById(m.slice(3)).setTrashed(true); } catch (e) { /* já não existe */ } })));
  return fora;
}
const excHora_ = (ss, v) => Utilities.formatDate(v, ss.getSpreadsheetTimeZone(), 'HH:mm');
// Lançamento sem ID: reconhecido por dia + hora + quem, como aparece no Histórico ("18:43|Thalia").
const excMinuto_ = (ss, data, quem, dia, chave) => data instanceof Date && hoje_(ss, data) === dia && excHora_(ss, data) + '|' + quem === chave;

function excCaixa_(ss, id) { return { n: excLinhas_(ss.getSheetByName(FECH_ABA), FECH_CAB.length, r => String(r[FECH_ID]) === id, [29, 30, FECH_ID + 1]).length }; }
function excChecklist_(ss, id) { return { n: excLinhas_(ss.getSheetByName(CHECK_ABA), CHECK_CAB.length, r => String(r[0]) === id, [8]).length }; }
function excDescarte_(ss, id) { return { n: excLinhas_(ss.getSheetByName('Descartes'), 7, r => String(r[6]) === id, [5]).length }; }
function excPendencia_(ss, id) { return { n: excLinhas_(ss.getSheetByName(PEND_ABA), PEND_CAB.length, r => String(r[0]) === id, [6]).length }; }
function excDeposito_(ss, chave, dia) {
  const serve = r => excMinuto_(ss, r[0], r[1], dia, chave);
  return { n: excLinhas_(ss.getSheetByName('Baixas'), 5, r => r[4] === 'Baixa' && serve(r)).length + excLinhas_(ss.getSheetByName(DEPF_ABA), 6, serve).length };
}
function excRecebimento_(ss, id, dia, p) {
  const sh = ss.getSheetByName(REC_ABA), r = sh && linhas_(sh, REC_CAB.length).find(x => String(x[0]) === id); if (!r) return { n: 0 };
  // Tira do estoque e devolve o pedido, como o "Excluir" do Recebimento; depois a linha sai.
  const u = excluirRecebimento_('', { rec: r[0], quem: p.nome, motivo: 'Histórico' }); if (!u.ok) return { erro: u.erro };
  // Contas a pagar nascidas desta nota: a que já foi paga fica, porque o dinheiro saiu.
  let pagas = 0;
  if (r[11] === 'Vencimento lançado') {
    const x = abaContas_(), minha = c => c.origem.indexOf('App Recebimento ' + id + ' p') === 0, na = x.lanc.getSheetByName(CP_NA_ABA);
    contas_(x.lanc, x.cp).filter(minha).reverse().forEach(c => { if (c.temPgto) pagas++; else x.cp.deleteRow(c.lin); });
    if (na) contas_(x.lanc, na).filter(minha).reverse().forEach(c => na.deleteRow(c.lin));
  }
  const n = excLinhas_(sh, REC_CAB.length, x => String(x[0]) === id, [7]).length;
  return { n: n, aviso: pagas ? 'A conta desta nota já estava paga e continua em Contas a pagar.' : '' };
}
// Contagem do hortifruti: a contagem (aba Baixas) e o que ainda não foi enviado. Pedido já enviado é outro lançamento, em Pedidos.
function excHorti_(ss, chave, dia) {
  const serve = r => excMinuto_(ss, r[0], r[1], dia, chave);
  return { n: excLinhas_(ss.getSheetByName('Baixas'), 5, r => r[4] === 'Hortifruti' && serve(r)).length + excLinhas_(ss.getSheetByName(HORTI_ABA), 9, serve).length };
}
function excHortiPedido_(ss, chave) { return { n: excLinhas_(ss.getSheetByName(HORTI_ABA), 9, r => r[6] === 'Aguardando envio' && r[8] + '|' + r[2] === chave).length }; }
const excRodadaChave_ = r => [r[7], r[2], r[3], r[4], r[5], r[8]].join('|');
function excRodada_(ss, chave) { let n = 0; return { n: excLinhas_(ss.getSheetByName(RODADAS_ABA), 9, r => !n && excRodadaChave_(r) === chave && !!++n).length }; }
// O consumo do dia seguinte é a diferença para a contagem de antes: refaz a conta da próxima contagem de cada massa.
function excMassas_(ss, id) {
  const sh = ss.getSheetByName(MASSAS_ABA), fora = excLinhas_(sh, 7, r => String(r[6]) === id); if (!fora.length) return { n: 0 };
  const l = linhas_(sh, 7);
  fora.forEach(f => {
    let ant = null;
    for (let i = 0; i < l.length; i++) {
      if (l[i][2] !== f[2]) continue;
      if (l[i][0] > f[0]) { sh.getRange(i + 2, 6).setValue(ant === null ? '' : ant + (Number(l[i][3]) || 0) - (Number(l[i][4]) || 0)); break; }
      ant = Number(l[i][4]) || 0;
    }
  });
  return { n: fora.length };
}
// Pedido: sai inteiro. O que já chegou é do Recebimento e continua no estoque.
function excPedido_(ss, id) {
  const pf = ss.getSheetByName(PF_ABA); if (!pf) return { n: 0 };
  const vals = linhas_(pf, 10), meu = vals.find(r => String(r[7]) === id); if (!meu) return { n: 0 };
  const ult = ultimoPedido_(vals, meu[2]), chegou = vals.some(r => String(r[7]) === id && recsDe_(r[9]).length);
  const n = excLinhas_(pf, 10, r => String(r[7]) === id).length;
  if (ult && String(ult.id) === id) { // era o último deste fornecedor: a tela Pedido deixa de mostrar "Feito"
    const sh = ss.getSheetByName('Pedido'), t = sh.getRange('T4:T63').getValues(), k = t.findIndex(x => x[0] === meu[2]);
    if (k >= 0) sh.getRange(4 + k, 23).setValue(false);
  }
  const ho = ss.getSheetByName(HORTI_ABA); // pedido de hortifruti: a contagem continua, o envio não vale mais
  if (ho) linhas_(ho, 9).forEach((r, i) => { if (r[6] === 'Enviado' && r[8] + ' ' + r[2] === id) ho.getRange(i + 2, 7).setValue('Cancelado'); });
  return { n: n, aviso: chegou ? 'O que já chegou deste pedido continua no estoque. Para tirar, exclua também o recebimento.' : '' };
}
