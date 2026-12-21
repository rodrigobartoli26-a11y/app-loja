/**
 * Recebimento (chegou mercadoria ou nota). Fase 1: foto(s) + Com nota / Sem nota + fornecedor + itens (opcional com nota,
 * obrigatório sem nota). Itens viram Entrada na aba Baixas. Fotos/PDF no Drive "02 - Entrada/Notas e boletos".
 * Leitura automática da nota (OCR): LeituraNota.gs. Aba "Recebimentos":
 * ID | Data | Quem | Tipo | Fornecedor | Valor | Itens | Arquivos | Status | Vencimentos | CNPJ
 */
const REC_ABA = 'Recebimentos';
const REC_CAB = ['ID', 'Data', 'Quem', 'Tipo', 'Fornecedor', 'Valor', 'Itens', 'Arquivos', 'Status', 'Vencimentos', 'CNPJ'];

// Fornecedores (Cadastro K, nome curto P) e itens de cada um (Cadastro A, un B, fornecedor C).
function dadosRecebimento_() {
  const cad = planilha_().getSheetByName('Cadastro').getRange('A2:P301').getValues();
  const forn = [], itens = {};
  cad.forEach(r => { if (r[10]) forn.push({ nome: String(r[10]), curto: String(r[15] || r[10]) }); });
  cad.forEach(r => { if (r[0] && r[2]) (itens[String(r[2])] = itens[String(r[2])] || []).push({ item: String(r[0]), un: String(r[1] || '') }); });
  return { ok: true, fornecedores: forn, itens: itens };
}

// dados = { quem, quando, tipo: 'Com nota'|'Sem nota', forn, valor, itens: [{item, qtd}], arquivos: [{nome, dataUrl}] }
function gravarRecebimento_(id, d) {
  const ss = planilha_();
  const sh = aba_(ss, REC_ABA, REC_CAB);
  if (linhas_(sh, 1).some(r => r[0] === id)) return { ok: true, repetido: true };
  if (sh.getRange('J1').getValue() === '') sh.getRange('J1:K1').setValues([['Vencimentos', 'CNPJ']])
    .setFontWeight('bold').setBackground('#272B12').setFontColor('#FFFFFF');
  const quando = d.quando ? new Date(d.quando) : new Date();
  const base = Utilities.formatDate(quando, ss.getSpreadsheetTimeZone(), 'yyyy-MM-dd') + ' ' + d.forn + ' ' +
    (d.tipo === 'Com nota' ? 'nota' : 'mercadoria sem nota');
  const pasta = pastaNotas_();
  const links = (d.arquivos || []).map((a, i) => {
    const partes = String(a.dataUrl).split(','), mime = (partes[0].match(/data:([^;]+)/) || [])[1] || 'image/jpeg';
    const ext = mime === 'application/pdf' ? '.pdf' : '.jpg';
    const nome = base + ((d.arquivos.length > 1) ? ' ' + (i + 1) : '') + ext;
    return pasta.createFile(Utilities.newBlob(Utilities.base64Decode(partes[1]), mime, nome)).getUrl();
  });
  const itens = (d.itens || []).filter(it => Number(it.qtd) > 0);
  if (itens.length) {
    const bx = ss.getSheetByName('Baixas');
    const rows = itens.map(it => [quando, d.quem, it.item, Number(it.qtd), 'Entrada']);
    bx.getRange(bx.getLastRow() + 1, 1, rows.length, 5).setValues(rows);
  }
  sh.appendRow([id, quando, d.quem, d.tipo, d.forn, d.valor ? Number(d.valor) : '',
    itens.map(it => it.item + ': ' + it.qtd).join('; '), links.join('\n'), d.tipo === 'Com nota' ? 'Nota a lançar' : 'Entrada registrada',
    (d.vencimentos || []).map(v => v.data + (v.valor ? ' R$ ' + Number(v.valor).toFixed(2).replace('.', ',') : '')).join('; '),
    d.cnpj ? "'" + String(d.cnpj).replace(/\D/g, '') : '']);
  if (d.tipo === 'Com nota' && d.cnpj) aprenderCnpj_(d.cnpj, d.forn);
  return { ok: true };
}

function pastaNotas_() {
  const ps = DriveApp.getFoldersByName('02 - Entrada');
  const entrada = ps.hasNext() ? ps.next() : DriveApp.getRootFolder();
  const sub = entrada.getFoldersByName('Notas e boletos');
  return sub.hasNext() ? sub.next() : entrada.createFolder('Notas e boletos');
}
