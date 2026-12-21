/**
 * Checklists (abertura, fechamento, limpeza do dia). Aba "Checklists" na Planilha de Compras.
 * Colunas: ID | Data | Quem | Checklist | Feitos | Total | Faltaram | Obs | Fotos | Início | Fim
 * Fotos no Drive "02 - Entrada/Checklists".
 */
const CHECK_ABA = 'Checklists';
const CHECK_CAB = ['ID', 'Data', 'Quem', 'Checklist', 'Feitos', 'Total', 'Faltaram', 'Obs', 'Fotos', 'Início', 'Fim'];
const CHECK_ABERTURA_ATE = 11; // hora (provisório até o Rodrigo definir os horários-limite)

// dados = { quem, tipo: 'abertura'|'fechamento'|'limpeza', nome, inicio, fim, itens: [{t, ok, foto}], obs }
function gravarChecklist_(id, d) {
  const ss = planilha_();
  const sh = aba_(ss, CHECK_ABA, CHECK_CAB);
  if (linhas_(sh, 1).some(r => r[0] === id)) return { ok: true, repetido: true };
  const fim = d.fim ? new Date(d.fim) : new Date();
  const tz = ss.getSpreadsheetTimeZone();
  const links = [];
  (d.itens || []).forEach((it, i) => {
    if (!it.foto) return;
    const nome = Utilities.formatDate(fim, tz, 'yyyy-MM-dd HHmm') + ' ' + d.nome + ' ' + (i + 1) + '.jpg';
    const blob = Utilities.newBlob(Utilities.base64Decode(String(it.foto).split(',')[1]), 'image/jpeg', nome);
    links.push(it.t + ': ' + pastaChecklists_().createFile(blob).getUrl());
  });
  const itens = d.itens || [];
  const faltaram = itens.filter(it => !it.ok).map(it => it.t);
  sh.appendRow([id, fim, d.quem, d.nome, itens.length - faltaram.length, itens.length, faltaram.join('; '), d.obs || '',
    links.join('\n'), d.inicio ? new Date(d.inicio) : '', fim]);
  return { ok: true };
}

// Feitos hoje (para o app mostrar "✓ feito por X às HH:MM").
function checklistsHoje_() {
  const ss = planilha_();
  const sh = ss.getSheetByName(CHECK_ABA);
  if (!sh) return { ok: true, feitos: [] };
  const hoje = hoje_(ss, new Date()), tz = ss.getSpreadsheetTimeZone();
  const feitos = linhas_(sh, 7).filter(r => r[1] instanceof Date && hoje_(ss, r[1]) === hoje)
    .map(r => ({ nome: r[3], quem: r[2], hora: Utilities.formatDate(r[1], tz, 'HH:mm'), feitos: r[4], total: r[5] }));
  return { ok: true, feitos: feitos };
}

function avisoChecklist_() {
  try {
    const ss = planilha_();
    const h = Number(Utilities.formatDate(new Date(), ss.getSpreadsheetTimeZone(), 'H'));
    if (h < CHECK_ABERTURA_ATE) return null;
    if (checklistsHoje_().feitos.some(f => f.nome === 'Abertura')) return null;
    return { tipo: 'critico', icone: '✓', titulo: 'Checklist de abertura não feito', sub: 'passou das ' + CHECK_ABERTURA_ATE + 'h', ir: 'checklists' };
  } catch (e) { return null; }
}

function pastaChecklists_() {
  const ps = DriveApp.getFoldersByName('02 - Entrada');
  const entrada = ps.hasNext() ? ps.next() : DriveApp.getRootFolder();
  const sub = entrada.getFoldersByName('Checklists');
  return sub.hasNext() ? sub.next() : entrada.createFolder('Checklists');
}
