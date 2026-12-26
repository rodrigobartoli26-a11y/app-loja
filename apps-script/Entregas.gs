/**
 * Entregas (Gestão): pedidos feitos aguardando entrega + conferência pedido × nota.
 * Lê a aba "Pedidos feitos" (A Data, B Quem, C Fornecedor, D Item, E Qtd, F Previsão, G Status, H ID, I Chegou).
 * Ações: Chegou (falta nota) / Atrasou (nova data) / Cancelado; e para o que faltou: Vai chegar depois / Encerrar.
 */
function dadosEntregas_() {
  const ss = planilha_(), pf = ss.getSheetByName(PF_ABA);
  if (!pf || pf.getLastRow() < 2) return { ok: true, pedidos: [], recebidos: [], conferir: paraConferir_(ss), gabriel: comGabriel_(ss) };
  const tz = ss.getSpreadsheetTimeZone(), iso = x => x instanceof Date ? Utilities.formatDate(x, tz, 'yyyy-MM-dd') : '';
  const lim = iso(new Date(Date.now() - 10 * 864e5));
  const pagos = {}, shR = ss.getSheetByName(REC_ABA);
  if (shR) linhas_(shR, 12).forEach(r => { if (r[11] === 'Vencimento lançado' && !contaSozinha_(r)) pagos[r[0]] = 1; });
  const vals = pf.getRange(2, 1, pf.getLastRow() - 1, 10).getValues(), grupos = {}, cruas = carnesCruas_(ss);
  vals.forEach(r => {
    const st = String(r[6]), ativo = ['Aguardando entrega', 'Chegou, falta nota', 'Faltou'].indexOf(st) >= 0;
    if (!ativo && !(st === 'Recebido' && iso(r[0]) >= lim)) return;
    const g = grupos[r[7]] || (grupos[r[7]] = { id: r[7], forn: r[2], feito: iso(r[0]), quem: r[1], prev: iso(r[5]), itens: [], comNota: false, contaLancada: false });
    if (r[9]) { g.comNota = true; if (recsDe_(r[9]).some(x => pagos[x])) g.contaLancada = true; }
    g.itens.push({ item: r[3], qtd: Number(r[4]) || 0, status: st, chegou: r[8] === '' ? null : Number(r[8]),
      cru: cruas[r[3]] ? Math.round((Number(r[4]) || 0) / cruas[r[3]].rend) : null });
  });
  const lista = Object.keys(grupos).map(k => grupos[k]).sort((a, b) => (a.prev || '9').localeCompare(b.prev || '9'));
  return { ok: true, hoje: iso(new Date()), pedidos: lista, conferir: paraConferir_(ss), gabriel: comGabriel_(ss) };
}

// Desfaz a chegada de um pedido. Se já tinha recebimento lançado, tira do estoque o que ele deu de entrada
// (apaga as linhas "Entrada" daquele recebimento) e o pedido volta a "Aguardando entrega".
const ENT_CHEGOU = ['Chegou, falta nota', 'Recebido', 'Faltou', 'Recebido em parte', 'Faltou – encerrado'];
function desfazerChegada_(ss, pf, pedido) {
  const recs = {};
  linhas_(pf, 10).forEach(r => { if (r[7] === pedido && ENT_CHEGOU.indexOf(String(r[6])) >= 0) recsDe_(r[9]).forEach(x => { recs[x] = 1; }); });
  voltarPedidos_(pf, r => r[7] === pedido || recsDe_(r[9]).some(x => recs[x]));
  return tirarEntradas_(ss, recs, '');
}
// Pedidos que passam em cond voltam a "Aguardando entrega".
function voltarPedidos_(pf, cond) {
  const vals = linhas_(pf, 10), fora = {};
  vals.forEach((r, k) => {
    const st = String(r[6]);
    if (fora[k]) { pf.getRange(k + 2, 7).setValue('Desfeito'); return; }
    if (ENT_CHEGOU.indexOf(st) < 0 || !cond(r)) return;
    // "Vai chegar depois" tinha criado outra linha com o que faltava: ela sai, senão o item fica pedido duas vezes.
    if (st === 'Recebido em parte') vals.forEach((x, j) => { if (j > k && x[7] === r[7] && x[3] === r[3]) fora[j] = 1; });
    pf.getRange(k + 2, 7).setValue('Aguardando entrega'); pf.getRange(k + 2, 9, 1, 2).setValues([['', '']]);
  });
}
function itensDoTexto_(t) { return String(t || '').split('; ').filter(Boolean).map(x => { const i = x.lastIndexOf(': '); return { item: x.slice(0, i), qtd: Number(x.slice(i + 2)) }; }); }
// Tira do estoque as entradas dos recebimentos em recs ({ id: 1 }) e marca cada um como "Desfeito". Devolve quantas linhas saíram.
function tirarEntradas_(ss, recs, obs) {
  const shR = ss.getSheetByName(REC_ABA), bx = ss.getSheetByName('Baixas'); let tirados = 0;
  if (!shR || !bx) return tirados;
  linhas_(shR, REC_CAB.length).forEach((r, k) => {
    if (!recs[r[0]] || r[8] === 'Desfeito') return;
    // O que entrou de verdade: tudo menos o que ficou para conferir (que só entrou se a Gestão somou, em outra linha).
    const esp = itensDoTexto_(r[15]), falta = itensDoTexto_(r[6]).map(f => { const e = esp.find(x => x.item === f.item); return { item: f.item, qtd: f.qtd - (e ? e.qtd : 0) }; }).filter(f => f.qtd > 1e-6)
      .concat(r[14] === 'Somado no estoque' ? esp : []);
    const lin = linhas_(bx, 5), con = ss.getSheetByName('Consumo'), cont = con.getRange('B4').getValue(), carnes = Object.keys(carnesCruas_(ss));
    for (let i = lin.length - 1; i >= 0; i--) { // de baixo para cima: apagar linha muda a posição das seguintes
      const b = lin[i];
      if (b[4] !== 'Entrada' || !(b[0] instanceof Date) || Math.abs(b[0] - r[1]) > 1500 || b[1] !== r[2]) continue;
      const j = falta.findIndex(f => f.item === b[2] && Math.abs(f.qtd - Number(b[3])) < 1e-6);
      if (j < 0) continue;
      bx.deleteRow(i + 2); falta.splice(j, 1); tirados++;
      // Carnes do Gabriel também somaram em Consumo J19:J20 (zerado a cada contagem semanal).
      const c = r[3] === GABRIEL ? carnes.indexOf(b[2]) : -1;
      if (c >= 0 && (!(cont instanceof Date) || r[1] > cont)) { const cel = con.getRange(19 + c, 10); cel.setValue(Math.max(0, (Number(cel.getValue()) || 0) - Number(b[3])) || ''); }
    }
    shR.getRange(k + 2, 9).setValue('Desfeito');
    if (r[11] === 'Vencimento lançado' && contaSozinha_(r)) try { hxTirar_(r[0]); } catch (e) { console.error(e); }
    if (obs) { cabRec_(shR); shR.getRange(k + 2, 13).setValue([r[12], obs].filter(Boolean).join(' | ')); }
  });
  return tirados;
}

// acao 'gabrielOk' (d.rec): ver Gabriel.gs.
// d = { pedido: ID, acao: 'desfazer'|'chegou'|'atrasou'|'cancelado'|'depois'|'encerrar', data: 'yyyy-mm-dd', item }
function acaoEntrega_(id, d) {
  if (d.acao === 'gabrielOk') return gabrielOk_(d);
  const ss = planilha_(), pf = ss.getSheetByName(PF_ABA); if (!pf) return { ok: false, erro: 'Sem pedidos.' };
  const props = PropertiesService.getScriptProperties();
  if (props.getProperty('ENT_' + id)) return { ok: true, repetido: true };
  if (d.acao === 'desfazer') {
    const n = desfazerChegada_(ss, pf, d.pedido);
    props.setProperty('ENT_' + id, '1');
    return { ok: true, tirados: n };
  }
  const nova = d.data ? new Date(d.data + 'T12:00:00') : null;
  linhas_(pf, 8).forEach((r, k) => {
    if (r[7] !== d.pedido || (d.item && r[3] !== d.item)) return;
    const st = String(r[6]), lin = k + 2;
    if (d.acao === 'chegou' && st === 'Aguardando entrega') pf.getRange(lin, 7).setValue('Chegou, falta nota');
    else if (d.acao === 'atrasou' && st === 'Aguardando entrega' && nova) pf.getRange(lin, 6).setValue(nova);
    else if (d.acao === 'cancelado' && st === 'Aguardando entrega') pf.getRange(lin, 7).setValue('Cancelado');
    else if (d.acao === 'depois' && st === 'Faltou') {
      // O que faltou vira um novo "aguardando" com a quantidade que falta e a nova data.
      const falta = (Number(r[4]) || 0) - (Number(pf.getRange(lin, 9).getValue()) || 0);
      pf.getRange(lin, 7).setValue('Recebido em parte');
      if (falta > 0) pf.appendRow([new Date(), d.quem || '', r[2], r[3], falta, nova || r[5], 'Aguardando entrega', r[7], '']);
    } else if (d.acao === 'encerrar' && st === 'Faltou') pf.getRange(lin, 7).setValue('Faltou – encerrado');
  });
  props.setProperty('ENT_' + id, '1');
  return { ok: true };
}
