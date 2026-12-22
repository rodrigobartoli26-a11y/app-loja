/**
 * Recebimento (chegou mercadoria ou nota). Fase 1: foto(s) + Com nota / Sem nota + fornecedor + itens (opcional com nota,
 * obrigatório sem nota). Itens viram Entrada na aba Baixas. Fotos/PDF no Drive "02 - Entrada/Notas e boletos".
 * Carnes (frango e carne): a nota do RR é da carne crua, que vai para o Gabriel. Ela fica registrada, mas NÃO entra no estoque.
 * O estoque só sobe com o tipo "Carnes do Gabriel" (pacotes prontos entregues na loja), que também soma em Consumo!J19:J20.
 * Leitura automática da nota (OCR): LeituraNota.gs. Aba "Recebimentos":
 * ID | Data | Quem | Tipo | Fornecedor | Valor | Itens | Arquivos | Status | Vencimentos | CNPJ | Contas a pagar | Observação | Data da nota
 * Irineu (ovos e laranja) nunca tem nota: tipo próprio. "Sem nota" pede o motivo (Observação).
 */
const GABRIEL = 'Carnes do Gabriel';
const REC_ABA = 'Recebimentos';
const REC_CAB = ['ID', 'Data', 'Quem', 'Tipo', 'Fornecedor', 'Valor', 'Itens', 'Arquivos', 'Status', 'Vencimentos', 'CNPJ', 'Contas a pagar', 'Observação', 'Data da nota'];
// Aba criada antes destas colunas: completa o cabeçalho.
function cabRec_(sh) {
  for (let c = 10; c <= REC_CAB.length; c++) { const x = sh.getRange(1, c); if (x.getValue() === '') x.setValue(REC_CAB[c - 1]).setFontWeight('bold').setBackground('#272B12').setFontColor('#FFFFFF'); }
}

// Fornecedores (Cadastro K, nome curto P) e itens de cada um (Cadastro A, un B, fornecedor C).
function dadosRecebimento_() {
  const ss = planilha_(), cad = ss.getSheetByName('Cadastro').getRange('A2:P301').getValues();
  const forn = [], itens = {};
  cad.forEach(r => { if (r[10]) forn.push({ nome: String(r[10]), curto: String(r[15] || r[10]) }); });
  cad.forEach(r => { if (r[0] && r[2]) (itens[String(r[2])] = itens[String(r[2])] || []).push({ item: String(r[0]), un: String(r[1] || '') }); });
  return { ok: true, fornecedores: forn, itens: itens, mapa: mapaNota_(), carnes: Object.keys(carnesCruas_(ss)),
    pedidos: pedidosAbertos_(ss), recentes: recebimentosRecentes_(ss) };
}
// Pedidos esperando entrega (a tela mostra com qual a nota vai ser comparada).
function pedidosAbertos_(ss) {
  const pf = ss.getSheetByName(PF_ABA); if (!pf) return [];
  const g = {};
  linhas_(pf, 8).forEach(r => {
    if (!(r[0] instanceof Date)) return;
    const o = g[r[7]] || (g[r[7]] = { forn: r[2], data: hoje_(ss, r[0]), espera: false }), d = hoje_(ss, r[0]);
    if (d < o.data) o.data = d;
    if (r[6] === 'Aguardando entrega' || r[6] === 'Chegou, falta nota') o.espera = true;
  });
  return Object.keys(g).map(k => g[k]).filter(o => o.espera).map(o => ({ forn: o.forn, data: o.data }));
}
// Lançados nos últimos 7 dias, para excluir em caso de erro.
function recebimentosRecentes_(ss) {
  const sh = ss.getSheetByName(REC_ABA); if (!sh) return [];
  const lim = Date.now() - 7 * 864e5, tz = ss.getSpreadsheetTimeZone();
  return linhas_(sh, 12).filter(r => r[1] instanceof Date && r[1].getTime() >= lim && r[8] !== 'Desfeito').slice(-15).reverse()
    .map(r => ({ id: String(r[0]), dia: hoje_(ss, r[1]), hora: Utilities.formatDate(r[1], tz, 'HH:mm'), quem: r[2], tipo: r[3], forn: r[4], valor: Number(r[5]) || 0, itens: itensDoTexto_(r[6]), conta: r[11] === 'Vencimento lançado' }));
}
// Excluir um recebimento lançado errado: o estoque volta, o pedido volta a esperar. A linha fica, marcada "Desfeito", com quem e por quê.
// d = { rec, motivo, quem }
function excluirRecebimento_(id, d) {
  const ss = planilha_(), sh = ss.getSheetByName(REC_ABA), todos = sh ? linhas_(sh, REC_CAB.length) : [];
  const r = todos.find(x => x[0] === d.rec);
  if (!r) return { ok: false, erro: 'Recebimento não encontrado.' };
  if (r[8] === 'Desfeito') return { ok: true, repetido: true };
  const pf = ss.getSheetByName(PF_ABA), pedidos = {}, outros = {};
  if (pf) {
    const vals = linhas_(pf, 10);
    vals.forEach(x => { if (recsDe_(x[9]).indexOf(d.rec) >= 0) pedidos[x[7]] = 1; });
    vals.forEach(x => { if (pedidos[x[7]]) recsDe_(x[9]).forEach(y => { if (y !== d.rec) outros[y] = 1; }); });
    voltarPedidos_(pf, x => !!pedidos[x[7]]);
  }
  const n = tirarEntradas_(ss, { [d.rec]: 1 }, 'Excluído em ' + Utilities.formatDate(new Date(), ss.getSpreadsheetTimeZone(), 'dd/MM HH:mm') + ' por ' + (d.quem || '') + ': ' + (d.motivo || ''));
  // O pedido tinha vindo em mais de uma nota: as outras continuam valendo.
  todos.forEach(x => { if (outros[x[0]] && x[8] !== 'Desfeito') baixarPedidos_(x[4], itensDoTexto_(x[6]), x[0], x[13] instanceof Date ? hoje_(ss, x[13]) : String(x[13] || '') || hoje_(ss, x[1])); });
  return { ok: true, tirados: n };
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

// dados = { quem, quando, tipo: 'Com nota'|'Sem nota'|'Carnes do Gabriel'|'Irineu', dataNota: 'aaaa-mm-dd', semNotaMotivo, forn, valor, itens: [{item, qtd}], arquivos: [{nome, dataUrl}] }
function gravarRecebimento_(id, d) {
  const ss = planilha_();
  const sh = aba_(ss, REC_ABA, REC_CAB);
  if (linhas_(sh, 1).some(r => r[0] === id)) return { ok: true, repetido: true };
  cabRec_(sh);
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
    d.cnpj ? "'" + String(d.cnpj).replace(/\D/g, '') : '', '', d.semNotaMotivo ? 'Sem nota: ' + d.semNotaMotivo : '',
    d.dataNota ? new Date(d.dataNota + 'T12:00:00') : '']);
  if (d.tipo === 'Com nota' && d.cnpj) aprenderCnpj_(d.cnpj, d.forn);
  if (d.tipo === 'Com nota') aprenderItens_(d.forn, d.aprender);
  if (d.forn && d.tipo !== GABRIEL) try { baixarPedidos_(d.forn, itens, id, d.dataNota || hoje_(ss, quando)); } catch (e) {}
  return { ok: true };
}

function pastaNotas_() {
  const ps = DriveApp.getFoldersByName('02 - Entrada');
  const entrada = ps.hasNext() ? ps.next() : DriveApp.getRootFolder();
  const sub = entrada.getFoldersByName('Notas e boletos');
  return sub.hasNext() ? sub.next() : entrada.createFolder('Notas e boletos');
}
