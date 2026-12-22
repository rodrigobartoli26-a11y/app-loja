/**
 * Recebimento (chegou mercadoria ou nota). Fase 1: foto(s) + Com nota / Sem nota + fornecedor + itens (opcional com nota,
 * obrigatório sem nota). Itens viram Entrada na aba Baixas. Fotos/PDF no Drive "02 - Entrada/Notas e boletos".
 * Carnes (frango e carne): a nota do RR é da carne crua, que vai para o Gabriel. Ela fica registrada, mas NÃO entra no estoque.
 * O estoque só sobe com o tipo "Carnes do Gabriel" (pacotes prontos entregues na loja), que também soma em Consumo!J19:J20.
 * Leitura automática da nota (OCR): LeituraNota.gs. Aba "Recebimentos":
 * ID | Data | Quem | Tipo | Fornecedor | Valor | Itens | Arquivos | Status | Vencimentos | CNPJ
 */
const GABRIEL = 'Carnes do Gabriel';
const REC_ABA = 'Recebimentos';
const REC_CAB = ['ID', 'Data', 'Quem', 'Tipo', 'Fornecedor', 'Valor', 'Itens', 'Arquivos', 'Status', 'Vencimentos', 'CNPJ'];

// Fornecedores (Cadastro K, nome curto P) e itens de cada um (Cadastro A, un B, fornecedor C).
function dadosRecebimento_() {
  const cad = planilha_().getSheetByName('Cadastro').getRange('A2:P301').getValues();
  const forn = [], itens = {};
  cad.forEach(r => { if (r[10]) forn.push({ nome: String(r[10]), curto: String(r[15] || r[10]) }); });
  cad.forEach(r => { if (r[0] && r[2]) (itens[String(r[2])] = itens[String(r[2])] || []).push({ item: String(r[0]), un: String(r[1] || '') }); });
  return { ok: true, fornecedores: forn, itens: itens, mapa: mapaNota_(), carnes: Object.keys(carnesCruas_(planilha_())) };
}

// Descrição na nota → item do Cadastro (+ fator), aprendido de: aba Preços (lançamentos N:W) e aba "Itens da nota" (app).
// Fator = quantas unidades da nota formam 1 unidade do Cadastro.
const ITN_ABA = 'Itens da nota';
const ITN_CAB = ['Fornecedor', 'Descrição na nota', 'Item (Cadastro)', 'Fator', 'Aprendido em'];
function mapaNota_() {
  const ss = planilha_(), m = [];
  const pr = ss.getSheetByName('Preços');
  if (pr && pr.getLastRow() >= 5) pr.getRange(5, 14, pr.getLastRow() - 4, 10).getValues().forEach(r => {
    if (r[3] && r[4]) m.push({ d: String(r[4]), item: String(r[3]), f: Number(r[9]) || 1 });
  });
  const it = ss.getSheetByName(ITN_ABA);
  if (it) linhas_(it, 4).forEach(r => { if (r[1] && r[2]) m.push({ d: String(r[1]), item: String(r[2]), f: Number(r[3]) || 1 }); });
  return m;
}
function aprenderItens_(forn, lista) {
  if (!lista || !lista.length) return;
  const sh = aba_(planilha_(), ITN_ABA, ITN_CAB);
  const ja = {};
  linhas_(sh, 3).forEach(r => { ja[String(r[1]).toLowerCase() + '|' + r[2]] = 1; });
  const novos = lista.filter(a => a.texto && a.item && !ja[String(a.texto).toLowerCase() + '|' + a.item])
    .map(a => [forn, String(a.texto), String(a.item), Number(a.fator) || 1, new Date()]);
  if (novos.length) sh.getRange(sh.getLastRow() + 1, 1, novos.length, 5).setValues(novos);
}

// dados = { quem, quando, tipo: 'Com nota'|'Sem nota'|'Carnes do Gabriel', forn, valor, itens: [{item, qtd}], arquivos: [{nome, dataUrl}] }
function gravarRecebimento_(id, d) {
  const ss = planilha_();
  const sh = aba_(ss, REC_ABA, REC_CAB);
  if (linhas_(sh, 1).some(r => r[0] === id)) return { ok: true, repetido: true };
  if (sh.getRange('J1').getValue() === '') sh.getRange('J1:K1').setValues([['Vencimentos', 'CNPJ']])
    .setFontWeight('bold').setBackground('#272B12').setFontColor('#FFFFFF');
  const quando = d.quando ? new Date(d.quando) : new Date();
  const base = Utilities.formatDate(quando, ss.getSpreadsheetTimeZone(), 'yyyy-MM-dd') + ' ' + d.forn + ' ' +
    (d.tipo === 'Com nota' ? 'nota' : d.tipo === GABRIEL ? 'carnes' : 'mercadoria sem nota');
  const pasta = pastaNotas_();
  const links = (d.arquivos || []).map((a, i) => {
    const partes = String(a.dataUrl).split(','), mime = (partes[0].match(/data:([^;]+)/) || [])[1] || 'image/jpeg';
    const ext = mime === 'application/pdf' ? '.pdf' : '.jpg';
    const nome = base + ((d.arquivos.length > 1) ? ' ' + (i + 1) : '') + ext;
    return pasta.createFile(Utilities.newBlob(Utilities.base64Decode(partes[1]), mime, nome)).getUrl();
  });
  const itens = (d.itens || []).filter(it => Number(it.qtd) > 0);
  const carnes = Object.keys(carnesCruas_(ss));
  const entram = itens.filter(it => d.tipo !== 'Com nota' || carnes.indexOf(it.item) < 0); // carne crua da nota: vai para o Gabriel
  if (entram.length) {
    const bx = ss.getSheetByName('Baixas');
    const rows = entram.map(it => [quando, d.quem, it.item, Number(it.qtd), 'Entrada']);
    bx.getRange(bx.getLastRow() + 1, 1, rows.length, 5).setValues(rows);
  }
  if (d.tipo === GABRIEL) { // pacotes entregues na semana: Consumo J19 (frango) e J20 (carne)
    const con = ss.getSheetByName('Consumo');
    entram.forEach(it => { const k = carnes.indexOf(it.item); if (k >= 0) { const c = con.getRange(19 + k, 10); c.setValue((Number(c.getValue()) || 0) + Number(it.qtd)); } });
  }
  sh.appendRow([id, quando, d.quem, d.tipo, d.forn, d.valor ? Number(d.valor) : '',
    itens.map(it => it.item + ': ' + it.qtd).join('; '), links.join('\n'), d.tipo === 'Com nota' ? 'Nota a lançar' : 'Entrada registrada',
    (d.vencimentos || []).map(v => v.data + (v.valor ? ' R$ ' + Number(v.valor).toFixed(2).replace('.', ',') : '')).join('; '),
    d.cnpj ? "'" + String(d.cnpj).replace(/\D/g, '') : '']);
  if (d.tipo === 'Com nota' && d.cnpj) aprenderCnpj_(d.cnpj, d.forn);
  if (d.tipo === 'Com nota') aprenderItens_(d.forn, d.aprender);
  if (d.forn && d.tipo !== GABRIEL) try { baixarPedidos_(d.forn, itens, id); } catch (e) {}
  return { ok: true };
}

function pastaNotas_() {
  const ps = DriveApp.getFoldersByName('02 - Entrada');
  const entrada = ps.hasNext() ? ps.next() : DriveApp.getRootFolder();
  const sub = entrada.getFoldersByName('Notas e boletos');
  return sub.hasNext() ? sub.next() : entrada.createFolder('Notas e boletos');
}
