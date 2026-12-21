/**
 * Pendências do quiosque (manual, botão "Pendências"): equipe registra conserto, falta ou aviso;
 * só a Gestão marca como resolvida. Aba "Pendências" na Planilha de Compras.
 * Colunas: ID | Aberta em | Quem | O quê | Tipo | Urgente | Foto | Status | Resolvida em | Resolvida por | Obs
 */
const PEND_ABA = 'Pendências';
const PEND_CAB = ['ID', 'Aberta em', 'Quem', 'O quê', 'Tipo', 'Urgente', 'Foto', 'Status', 'Resolvida em', 'Resolvida por', 'Obs'];

// dados = { quem, quando, oque, tipo, urgente, foto (base64 opcional) }
function gravarPendencia_(id, d) {
  const ss = planilha_();
  const sh = aba_(ss, PEND_ABA, PEND_CAB);
  if (linhas_(sh, 1).some(r => r[0] === id)) return { ok: true, repetido: true };
  const quando = d.quando ? new Date(d.quando) : new Date();
  let link = '';
  if (d.foto) {
    const nome = Utilities.formatDate(quando, ss.getSpreadsheetTimeZone(), 'yyyy-MM-dd HHmm') + ' Pendência.jpg';
    const blob = Utilities.newBlob(Utilities.base64Decode(String(d.foto).split(',')[1]), 'image/jpeg', nome);
    link = pastaEntrada_('Pendências').createFile(blob).getUrl();
  }
  sh.appendRow([id, quando, d.quem, d.oque, d.tipo, d.urgente ? 'Sim' : 'Não', link, 'Aberta', '', '', '']);
  if (d.urgente) {
    MailApp.sendEmail(Session.getEffectiveUser().getEmail(), 'URGENTE – pendência no quiosque: ' + String(d.oque).slice(0, 60),
      'Registrada por ' + d.quem + ' (' + d.tipo + '):\n\n' + d.oque + (link ? '\n\nFoto: ' + link : '') + '\n\nAbra o app (Pendências) para acompanhar.');
  }
  return { ok: true };
}

// dados = { idPend, quem, obs }
function resolverPendencia_(id, d) {
  const sh = planilha_().getSheetByName(PEND_ABA); if (!sh) return { ok: true };
  const vals = linhas_(sh, 8);
  vals.forEach((r, i) => {
    if (r[0] === d.idPend && r[7] === 'Aberta') sh.getRange(i + 2, 8, 1, 4).setValues([['Resolvida', new Date(), d.quem || '', d.obs || '']]);
  });
  return { ok: true };
}

// Lista para o app: abertas (urgentes primeiro, mais antigas primeiro) + 15 últimas resolvidas.
function listaPendencias_() {
  const sh = planilha_().getSheetByName(PEND_ABA);
  if (!sh) return { ok: true, abertas: [], resolvidas: [] };
  const iso = v => v instanceof Date ? v.toISOString() : '';
  const todas = linhas_(sh, 11).filter(r => r[0]).map(r => ({
    id: r[0], aberta: iso(r[1]), quem: r[2], oque: r[3], tipo: r[4], urgente: r[5] === 'Sim', foto: r[6],
    status: r[7], resolvida: iso(r[8]), por: r[9], obs: r[10] }));
  const abertas = todas.filter(p => p.status === 'Aberta')
    .sort((a, b) => (b.urgente - a.urgente) || a.aberta.localeCompare(b.aberta));
  const resolvidas = todas.filter(p => p.status !== 'Aberta').sort((a, b) => b.resolvida.localeCompare(a.resolvida)).slice(0, 15);
  return { ok: true, abertas: abertas, resolvidas: resolvidas };
}

// Aviso da tela inicial.
function avisoPendencias_() {
  try {
    const l = listaPendencias_().abertas;
    if (!l.length) return null;
    const urg = l.filter(p => p.urgente).length;
    return { tipo: urg ? 'critico' : '', icone: '!', titulo: l.length + (l.length === 1 ? ' pendência aberta' : ' pendências abertas'),
      sub: urg ? urg + ' urgente' + (urg > 1 ? 's' : '') + ': ' + l[0].oque : 'mais antiga: ' + l[0].oque, ir: 'pendencias' };
  } catch (e) { return null; }
}

// Subpasta em "02 - Entrada" (cria se não existir).
function pastaEntrada_(nome) {
  const ps = DriveApp.getFoldersByName('02 - Entrada');
  const entrada = ps.hasNext() ? ps.next() : DriveApp.getRootFolder();
  const sub = entrada.getFoldersByName(nome);
  return sub.hasNext() ? sub.next() : entrada.createFolder(nome);
}
