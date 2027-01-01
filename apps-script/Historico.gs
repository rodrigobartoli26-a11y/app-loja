/* ===================== HISTÓRICO DO DIA (Gestão) =====================
 * Junta, num lugar só, o que a equipe lançou num dia: fechamento de caixa, checklists, depósito,
 * recebimentos, descartes, hortifruti, massas e pendências. Só lê; não grava nada.
 * GET ?acao=historico&data=yyyy-MM-dd  (sem data = hoje)
 * Pedidos: fornecedores, embalagens e hortifruti feitos no dia, com a situação de agora.
 * del = [tipo, chave] para excluir o lançamento (Excluir.gs); excluidos = o que já foi excluído do dia.
 * feito = rotinas do dia e o que ficou sem fazer nos dias anteriores (Rotinas.gs).
 * Resposta: { ok, data, fechamento: {...}|null, grupos: [{ id, titulo, itens: [{ hora, quem, txt, sub, links: [{t, url}] }] }] }
 */
function historico_(dataTxt) {
  const ss = planilha_(), tz = ss.getSpreadsheetTimeZone();
  const dia = dataTxt && /^\d{4}-\d{2}-\d{2}$/.test(dataTxt) ? dataTxt : hoje_(ss);
  const ehDia = v => v instanceof Date ? Utilities.formatDate(v, tz, 'yyyy-MM-dd') === dia : String(v).slice(0, 10) === dia;
  const hora = v => v instanceof Date ? Utilities.formatDate(v, tz, 'HH:mm') : '';
  const ord = v => v instanceof Date ? v.getTime() : 0;
  const aba = (nome, n) => { const sh = ss.getSheetByName(nome); return sh ? linhas_(sh, n) : []; };
  const links = txt => String(txt || '').split('\n').map(l => l.trim()).filter(Boolean).map(l => {
    const m = l.match(/^(.*?):\s*(https:\/\/\S+)$/) || l.match(/^()(https:\/\/\S+)$/);
    return m ? { t: m[1] || 'Foto', url: m[2] } : null;
  }).filter(Boolean);
  const num = v => (Math.round((Number(v) || 0) * 100) / 100).toString().replace('.', ',');
  const grupos = [];
  const grupo = (id, titulo, itens) => { itens.sort((a, b) => a.o - b.o); itens.forEach(x => delete x.o); grupos.push({ id: id, titulo: titulo, itens: itens }); };

  // Fechamento de caixa (o último do dia, se lançaram mais de um)
  let fechamento = null;
  if (typeof FECH_ABA !== 'undefined') (sh => sh ? linhas_(sh, FECH_CAB.length) : [])(abaFech_(ss)).forEach(r => {
    if (!ehDia(r[0])) return;
    fechamento = { del: ['caixa', String(r[FECH_ID])], quem: r[1], totalDia: r[22], balcaoSistema: r[18], balcaoReal: r[19], diferenca: r[20], delivery: r[21],
      envelope: r[23], lacre: lacreLimpo_(r[FECH_LACRE]), tickets: Number(r[FECH_TICK]) || 0, seguinte: r[24], alertas: String(r[27] || ''), obs: String(r[28] || ''),
      imagem: String(r[30] || '').match(/https:\/\/\S+/) ? String(r[30]).match(/https:\/\/\S+/)[0] : '', fotos: links(r[29]) };
  });

  grupo('pedidos', 'Pedidos', pedidosDoDia_(ss, dia, num));

  // Checklists: ID | Data | Quem | Checklist | Feitos | Total | Faltaram | Obs | Fotos | Início | Fim
  grupo('checklists', 'Checklists', aba('Checklists', 11).filter(r => ehDia(r[1])).map(r => ({ o: ord(r[1]), del: ['checklist', String(r[0])], hora: hora(r[1]), quem: r[2],
    txt: r[3] + ' – ' + r[4] + ' de ' + r[5], sub: (r[6] ? 'Faltou: ' + r[6] : '') + (r[7] ? (r[6] ? ' • ' : '') + 'Obs: ' + r[7] : ''),
    alerta: Number(r[4]) < Number(r[5]), links: links(r[8]) })));

  // Depósito: linhas "Baixa" da aba Baixas, juntadas por quem + minuto
  const dep = {};
  aba('Baixas', 5).forEach(r => {
    if (r[4] !== 'Baixa' || !ehDia(r[0])) return;
    const k = hora(r[0]) + '|' + r[1];
    (dep[k] = dep[k] || { o: ord(r[0]), hora: hora(r[0]), quem: r[1], lista: [] }).lista.push(r[2] + ' – ' + num(r[3]));
  });
  aba(DEPF_ABA, 6).forEach(r => { // o que não pegou, na mesma busca
    if (!ehDia(r[0])) return;
    const k = hora(r[0]) + '|' + r[1], x = dep[k] = dep[k] || { o: ord(r[0]), hora: hora(r[0]), quem: r[1], lista: [] };
    (x.falta = x.falta || []).push(r[2] + ': ' + r[4]);
  });
  grupo('deposito', 'Buscar no depósito', Object.keys(dep).map(k => { const d = dep[k];
    return { o: d.o, del: ['deposito', k], hora: d.hora, quem: d.quem, txt: d.lista.length + ' ite' + (d.lista.length > 1 ? 'ns saíram' : 'm saiu') + ' do estoque', alerta: !!d.falta, sub: d.lista.join('\n') + (d.falta ? '\n\nNão pegou:\n' + d.falta.join('\n') : '') }; }));

  // Recebimentos: ID | Data | Quem | Tipo | Fornecedor | Valor | Itens | Arquivos | Status | Vencimentos | CNPJ
  grupo('recebimento', 'Recebimentos', aba('Recebimentos', REC_CAB.length).filter(r => ehDia(r[1])).map(r => ({ o: ord(r[1]) + (r[8] === 'Desfeito' ? 1e12 : 0), desfeito: r[8] === 'Desfeito', del: ['recebimento', String(r[0])], conta: r[11] === 'Vencimento lançado', // desfeitos por último
    espera: r[14] === 'Esperando' && r[8] !== 'Desfeito', alerta: r[14] === 'Esperando' && r[8] !== 'Desfeito', hora: hora(r[1]), quem: r[2],
    txt: (r[4] || 'Sem fornecedor') + ' – ' + r[3] + (r[5] ? ' – R$ ' + num(r[5]) : ''), sub: String(r[6] || '').split('; ').concat(r[12] || '').filter(Boolean).join('\n'),
    links: links(r[7]) })));

  // Descartes: Data | Quem | Item | Peso (kg) | Motivo | Foto | ID | Unidade | Fração
  grupo('descarte', 'Descartes', aba('Descartes', 9).filter(r => ehDia(r[0])).map(r => ({ o: ord(r[0]), del: ['descarte', String(r[6])], hora: hora(r[0]), quem: r[1],
    txt: r[2] + ' – ' + (/^\d/.test(String(r[7])) ? r[7] : num(r[3]) + ' kg'), sub: r[4] ? 'Motivo: ' + r[4] : '',
    links: links(r[5]) })));

  // Hortifruti: Data | Quem | Fornecedor | Item | Tem agora | Pedir | Status | Enviado em | ID  (juntado por envio)
  const ho = {};
  aba(HORTI_ABA, 9).forEach(r => {
    if (!ehDia(r[0])) return;
    const k = hora(r[0]) + '|' + r[1];
    (ho[k] = ho[k] || { o: ord(r[0]), hora: hora(r[0]), quem: r[1], st: r[6], l: [] }).l.push(r[3] + ': tem ' + num(r[4]) + (Number(r[5]) ? ', pedir ' + (CAIXA_FECHADA[r[3]] ? pedirTxt_(r[3], r[5]) : num(r[5])) : ''));
  });
  // Contagem que não precisou pedir nada só aparece na aba Baixas.
  aba('Baixas', 5).forEach(r => {
    if (r[4] !== 'Hortifruti' || !ehDia(r[0])) return;
    const k = hora(r[0]) + '|' + r[1], h = ho[k] = ho[k] || { o: ord(r[0]), hora: hora(r[0]), quem: r[1], st: 'sem pedido', l: [] };
    if (!h.l.some(t => t.indexOf(r[2] + ': ') === 0)) h.l.push(r[2] + ': tem ' + num(r[3]));
  });
  grupo('hortifruti', 'Hortifruti', Object.keys(ho).map(k => { const h = ho[k];
    return { o: h.o, del: ['horti', k], hora: h.hora, quem: h.quem, txt: 'Contagem – ' + (h.st || ''), sub: h.l.join('\n') }; }));

  // Massas: Rodadas (Data | Registrado por | Quem rodou | Massa | Baldes | Massas | ... | Massas Mini) + contagem (Data | Quem | Item | Rodei | Tem agora)
  const massas = aba('Rodadas de massa', 9).filter(r => ehDia(r[0])).map(r => ({ o: ord(r[0]), del: ['rodada', excRodadaChave_(r)], hora: hora(r[0]), quem: r[2] || r[1],
    txt: 'Rodou ' + r[3] + ': ' + num(r[4]) + (/integral/i.test(r[3]) ? ' receita' : ' balde') + (Number(r[4]) > 1 ? 's, ' : ', ') + massaTxt_(r[3], Number(r[5]) || 0) + (Number(r[8]) ? ' + Mini: ' + massaTxt_('mini', Number(r[8])) : ''), sub: '' }));
  const mc = {};
  aba('Massas', 7).forEach(r => { if (!ehDia(r[0])) return; const k = r[6] || hora(r[0]) + r[1];
    (mc[k] = mc[k] || { o: ord(r[0]), hora: hora(r[0]), quem: r[1], l: [] }).l.push(r[2] + ': tem ' + massaTxt_(r[2], r[4])); });
  Object.keys(mc).forEach(k => massas.push({ o: mc[k].o, del: ['massas', k], hora: mc[k].hora, quem: mc[k].quem, txt: 'Contagem das massas', sub: mc[k].l.join('\n') }));
  grupo('massas', 'Massas', massas);

  // Pendências abertas ou resolvidas no dia: ID | Aberta em | Quem | O quê | Tipo | Urgente | Foto | Status | Resolvida em | Resolvida por | Obs
  const pend = [];
  aba('Pendências', 11).forEach(r => {
    if (ehDia(r[1])) pend.push({ o: ord(r[1]), del: ['pendencia', String(r[0])], hora: hora(r[1]), quem: r[2], txt: (r[5] === 'Sim' ? 'URGENTE: ' : '') + r[3], sub: r[4] + ' • ' + r[7], alerta: r[5] === 'Sim', links: links(r[6]) });
    if (ehDia(r[8])) pend.push({ o: ord(r[8]), del: ['pendencia', String(r[0])], hora: hora(r[8]), quem: r[9], txt: 'Resolvida: ' + r[3], sub: r[10] ? 'Obs: ' + r[10] : '' });
  });
  grupo('pendencias', 'Pendências', pend);

  let feito = null; try { feito = rotinasHistorico_(ss, dia); } catch (e) { console.error(e); } // sem isso, o resto do dia aparece igual
  return { ok: true, data: dia, fechamento: fechamento, grupos: grupos, excluidos: excluidosDoDia_(ss, dia), feito: feito };
}

// Pedidos feitos no dia (aba "Pedidos feitos": fornecedores e embalagens; aba do hortifruti: o que foi pedido).
// st = situação, sempre com símbolo + palavra.
function pedidosDoDia_(ss, dia, num) {
  const tz = ss.getSpreadsheetTimeZone(), f = (v, m) => v instanceof Date ? Utilities.formatDate(v, tz, m) : '', out = [], hoje = hoje_(ss);
  const br = iso => iso.slice(8, 10) + '/' + iso.slice(5, 7), pf = ss.getSheetByName(PF_ABA), g = {};
  if (pf) linhas_(pf, 9).forEach(r => { if (r[0] instanceof Date) (g[r[7]] = g[r[7]] || []).push(r); });
  Object.keys(g).forEach(id => {
    const todas = g[id], r0 = todas.reduce((a, b) => (b[0] < a[0] ? b : a)); // "Vai chegar depois" cria linha nova com data posterior
    if (hoje_(ss, r0[0]) !== dia) return;
    const vale = todas.filter(r => r[6] !== 'Desfeito'), base = { del: ['pedido', String(id)], hora: f(r0[0], 'HH:mm'), quem: r0[1], links: [] };
    const lin = (r, s) => r[3] + ': ' + (CAIXA_FECHADA[r[3]] ? pedirTxt_(r[3], r[4]) : num(r[4])) + (s ? ' – ' + s : '');
    if (!vale.length) { out.push(Object.assign(base, { o: r0[0].getTime() + 1e12, txt: r0[2], desfeito: true, sub: todas.map(r => lin(r)).join('\n') })); return; }
    const tem = s => vale.some(r => String(r[6]) === s), ativos = vale.filter(r => r[6] !== 'Cancelado');
    if (!ativos.length) { out.push(Object.assign(base, { o: r0[0].getTime() + 5e11, txt: r0[2], st: '✕ Cancelado', sub: vale.map(r => lin(r)).join('\n') })); return; }
    const espera = ativos.filter(r => r[6] === 'Aguardando entrega'), prev = espera.map(r => r[5] instanceof Date ? hoje_(ss, r[5]) : '').filter(Boolean).sort()[0] || '', faltou = tem('Faltou') || tem('Faltou – encerrado');
    const st = faltou ? '⚠ Faltou item' : tem('Chegou, falta nota') ? '⚠ Chegou, falta a nota'
      : espera.length ? (prev && prev < hoje ? '⚠ Atrasado: era para ' + br(prev) : (espera.length < ativos.length ? '⏳ Chegou em parte' : '⏳ Aguardando') + (prev ? ', previsto ' + br(prev) : '')) : '✓ Chegou';
    const sit = r => ({ 'Aguardando entrega': '⏳ aguardando', 'Chegou, falta nota': '⚠ chegou, falta a nota', 'Recebido': '✓ chegou', 'Recebido em parte': '⏳ chegou só ' + num(r[8]), 'Faltou': '⚠ faltou (chegou ' + num(r[8]) + ')', 'Faltou – encerrado': '⚠ faltou, encerrado (chegou ' + num(r[8]) + ')', 'Cancelado': '✕ cancelado' }[r[6]] || r[6]);
    const iguais = vale.every(r => r[6] === vale[0][6]) && !faltou;
    out.push(Object.assign(base, { o: r0[0].getTime(), txt: r0[2] + ' – ' + ativos.length + (ativos.length === 1 ? ' item' : ' itens'), st: st, alerta: st.charAt(0) === '⚠', sub: vale.map(r => lin(r, iguais ? '' : sit(r))).join('\n') }));
  });
  // Hortifruti contado e ainda não enviado. Depois do envio ele está em "Pedidos feitos", como os outros.
  const sh = ss.getSheetByName(HORTI_ABA), h = {};
  if (sh) linhas_(sh, 9).forEach(r => {
    if (!(r[0] instanceof Date) || hoje_(ss, r[0]) !== dia || r[6] !== 'Aguardando envio' || !(Number(r[5]) > 0)) return;
    const k = r[8] + '|' + r[2]; (h[k] = h[k] || []).push(r);
  });
  Object.keys(h).forEach(k => {
    const l = h[k];
    out.push({ o: l[0][0].getTime(), del: ['hortiPedido', k], hora: f(l[0][0], 'HH:mm'), quem: l[0][1], links: [], txt: l[0][2] + ' (hortifruti) – ' + l.length + (l.length === 1 ? ' item' : ' itens'),
      st: '⏳ Falta enviar ao fornecedor', sub: l.map(r => r[3] + ': ' + (CAIXA_FECHADA[r[3]] ? pedirTxt_(r[3], r[5]) : num(r[5]))).join('\n') });
  });
  return out;
}
