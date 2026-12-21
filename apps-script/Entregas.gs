/**
 * Entregas (Gestão): pedidos feitos aguardando entrega + conferência pedido × nota.
 * Lê a aba "Pedidos feitos" (A Data, B Quem, C Fornecedor, D Item, E Qtd, F Previsão, G Status, H ID, I Chegou).
 * Ações: Chegou (falta nota) / Atrasou (nova data) / Cancelado; e para o que faltou: Vai chegar depois / Encerrar.
 */
function dadosEntregas_() {
  const ss = planilha_(), pf = ss.getSheetByName(PF_ABA);
  if (!pf || pf.getLastRow() < 2) return { ok: true, pedidos: [], recebidos: [] };
  const tz = ss.getSpreadsheetTimeZone(), iso = x => x instanceof Date ? Utilities.formatDate(x, tz, 'yyyy-MM-dd') : '';
  const lim = iso(new Date(Date.now() - 10 * 864e5));
  const vals = pf.getRange(2, 1, pf.getLastRow() - 1, 9).getValues(), grupos = {};
  vals.forEach(r => {
    const st = String(r[6]), ativo = ['Aguardando entrega', 'Chegou, falta nota', 'Faltou'].indexOf(st) >= 0;
    if (!ativo && !(st === 'Recebido' && iso(r[0]) >= lim)) return;
    const g = grupos[r[7]] || (grupos[r[7]] = { id: r[7], forn: r[2], feito: iso(r[0]), quem: r[1], prev: iso(r[5]), itens: [] });
    g.itens.push({ item: r[3], qtd: Number(r[4]) || 0, status: st, chegou: r[8] === '' ? null : Number(r[8]) });
  });
  const lista = Object.keys(grupos).map(k => grupos[k]).sort((a, b) => (a.prev || '9').localeCompare(b.prev || '9'));
  return { ok: true, hoje: iso(new Date()), pedidos: lista };
}

// d = { pedido: ID, acao: 'chegou'|'atrasou'|'cancelado'|'depois'|'encerrar', data: 'yyyy-mm-dd', item }
function acaoEntrega_(id, d) {
  const ss = planilha_(), pf = ss.getSheetByName(PF_ABA); if (!pf) return { ok: false, erro: 'Sem pedidos.' };
  const props = PropertiesService.getScriptProperties();
  if (props.getProperty('ENT_' + id)) return { ok: true, repetido: true };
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
