/* ===================== HISTÓRICO DO DIA (Gestão) =====================
 * Junta, num lugar só, o que a equipe lançou num dia: fechamento de caixa, checklists, depósito,
 * recebimentos, descartes, hortifruti, massas e pendências. Só lê; não grava nada.
 * GET ?acao=historico&data=yyyy-MM-dd  (sem data = hoje)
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
  if (typeof FECH_ABA !== 'undefined') aba(FECH_ABA, 32).forEach(r => {
    if (!ehDia(r[0])) return;
    fechamento = { quem: r[1], totalDia: r[22], balcaoSistema: r[18], balcaoReal: r[19], diferenca: r[20], delivery: r[21],
      envelope: r[23], seguinte: r[24], alertas: String(r[27] || ''), obs: String(r[28] || ''),
      imagem: String(r[30] || '').match(/https:\/\/\S+/) ? String(r[30]).match(/https:\/\/\S+/)[0] : '', fotos: links(r[29]) };
  });

  // Checklists: ID | Data | Quem | Checklist | Feitos | Total | Faltaram | Obs | Fotos | Início | Fim
  grupo('checklists', 'Checklists', aba('Checklists', 11).filter(r => ehDia(r[1])).map(r => ({ o: ord(r[1]), hora: hora(r[1]), quem: r[2],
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
    return { o: d.o, hora: d.hora, quem: d.quem, txt: d.lista.length + ' ite' + (d.lista.length > 1 ? 'ns saíram' : 'm saiu') + ' do estoque', alerta: !!d.falta, sub: d.lista.join('\n') + (d.falta ? '\n\nNão pegou:\n' + d.falta.join('\n') : '') }; }));

  // Recebimentos: ID | Data | Quem | Tipo | Fornecedor | Valor | Itens | Arquivos | Status | Vencimentos | CNPJ
  grupo('recebimento', 'Recebimentos', aba('Recebimentos', REC_CAB.length).filter(r => ehDia(r[1])).map(r => ({ o: ord(r[1]) + (r[8] === 'Desfeito' ? 1e12 : 0), desfeito: r[8] === 'Desfeito', // desfeitos por último
    espera: r[14] === 'Esperando' && r[8] !== 'Desfeito', alerta: r[14] === 'Esperando' && r[8] !== 'Desfeito', hora: hora(r[1]), quem: r[2],
    txt: (r[4] || 'Sem fornecedor') + ' – ' + r[3] + (r[5] ? ' – R$ ' + num(r[5]) : ''), sub: String(r[6] || '').split('; ').concat(r[12] || '').filter(Boolean).join('\n'),
    links: links(r[7]) })));

  // Descartes: Data | Quem | Item | Peso (kg) | Motivo | Foto | ID | Unidade | Fração
  grupo('descarte', 'Descartes', aba('Descartes', 9).filter(r => ehDia(r[0])).map(r => ({ o: ord(r[0]), hora: hora(r[0]), quem: r[1],
    txt: r[2] + ' – ' + (r[7] && r[7] !== 'kg' ? num(r[8] || r[3]) + ' ' + r[7] : num(r[3]) + ' kg'), sub: r[4] ? 'Motivo: ' + r[4] : '',
    links: links(r[5]) })));

  // Hortifruti: Data | Quem | Fornecedor | Item | Tem agora | Pedir | Status | Enviado em | ID  (juntado por envio)
  const ho = {};
  aba(HORTI_ABA, 9).forEach(r => {
    if (!ehDia(r[0])) return;
    const k = r[8] || hora(r[0]) + r[1];
    (ho[k] = ho[k] || { o: ord(r[0]), hora: hora(r[0]), quem: r[1], st: r[6], l: [] }).l.push(r[3] + ': tem ' + num(r[4]) + (Number(r[5]) ? ', pedir ' + (CAIXA_FECHADA[r[3]] ? pedirTxt_(r[3], r[5]) : num(r[5])) : ''));
  });
  grupo('hortifruti', 'Hortifruti', Object.keys(ho).map(k => { const h = ho[k];
    return { o: h.o, hora: h.hora, quem: h.quem, txt: 'Contagem – ' + (h.st || ''), sub: h.l.join('\n') }; }));

  // Massas: Rodadas (Data | Registrado por | Quem rodou | Massa | Baldes | Discos | ... | Discos Mini) + contagem (Data | Quem | Item | Rodei | Tem agora)
  const massas = aba('Rodadas de massa', 9).filter(r => ehDia(r[0])).map(r => ({ o: ord(r[0]), hora: hora(r[0]), quem: r[2] || r[1],
    txt: 'Rodou ' + r[3] + ': ' + num(r[4]) + ' balde(s), ' + num(r[5]) + ' discos' + (Number(r[8]) ? ' + ' + num(r[8]) + ' mini' : ''), sub: '' }));
  const mc = {};
  aba('Massas', 7).forEach(r => { if (!ehDia(r[0])) return; const k = r[6] || hora(r[0]) + r[1];
    (mc[k] = mc[k] || { o: ord(r[0]), hora: hora(r[0]), quem: r[1], l: [] }).l.push(r[2] + ': tem ' + num(r[4])); });
  Object.keys(mc).forEach(k => massas.push({ o: mc[k].o, hora: mc[k].hora, quem: mc[k].quem, txt: 'Contagem das massas', sub: mc[k].l.join('\n') }));
  grupo('massas', 'Massas', massas);

  // Pendências abertas ou resolvidas no dia: ID | Aberta em | Quem | O quê | Tipo | Urgente | Foto | Status | Resolvida em | Resolvida por | Obs
  const pend = [];
  aba('Pendências', 11).forEach(r => {
    if (ehDia(r[1])) pend.push({ o: ord(r[1]), hora: hora(r[1]), quem: r[2], txt: (r[5] === 'Sim' ? 'URGENTE: ' : '') + r[3], sub: r[4] + ' • ' + r[7], alerta: r[5] === 'Sim', links: links(r[6]) });
    if (ehDia(r[8])) pend.push({ o: ord(r[8]), hora: hora(r[8]), quem: r[9], txt: 'Resolvida: ' + r[3], sub: r[10] ? 'Obs: ' + r[10] : '' });
  });
  grupo('pendencias', 'Pendências', pend);

  return { ok: true, data: dia, fechamento: fechamento, grupos: grupos };
}
