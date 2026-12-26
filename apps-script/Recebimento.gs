/**
 * Recebimento (chegou mercadoria ou nota). Fase 1: foto(s) + Com nota / Sem nota + fornecedor + itens (opcional com nota,
 * obrigatório sem nota). Itens viram Entrada na aba Baixas. Fotos/PDF no Drive "02 - Entrada/Notas e boletos".
 * Carnes (frango e carne): a nota do RR é da carne crua, que vai para o Gabriel. Ela fica registrada, mas NÃO entra no estoque.
 * O estoque só sobe com o tipo "Carnes do Gabriel" (pacotes prontos entregues na loja), que também soma em Consumo!J19:J20
 * (o que entrou na semana, para o histórico e os "dias que dura"). "Estoque agora" soma só a aba Baixas: somar as duas contaria em dobro.
 * Queijo e presunto às vezes, e peito de peru sempre, vão para o Gabriel triturar: na nota, o item marcado (d.gabriel) não entra no estoque
 * e fica na Observação ("Foi para o Gabriel: …"); entra quando o Gabriel entrega. Se ele entrega queijo ou presunto sem nota marcada,
 * a nota já pode ter somado: essa parte espera a Gestão, para não contar duas vezes.
 * Leitura automática da nota (OCR): LeituraNota.gs. Aba "Recebimentos":
 * ID | Data | Quem | Tipo | Fornecedor | Valor | Itens | Arquivos | Status | Vencimentos | CNPJ | Contas a pagar | Observação | Data da nota
 * Conferência (colunas O a R): nota sem pedido, sem nota, repetida ou com item fora do pedido NÃO entra no estoque até a Gestão decidir
 * em Entregas. O = Esperando / Somado no estoque / Só guardado; P = itens que ficaram esperando; Q = motivo; R = nº da nota.
 * Irineu (ovos e laranja) nunca tem nota: tipo próprio. "Sem nota" pede o motivo (Observação).
 */
const GABRIEL = 'Carnes do Gabriel';
const REC_ABA = 'Recebimentos';
const GAB_FOI = 'Foi para o Gabriel: ', GAB_DIAS = 21;
const REC_CAB = ['ID', 'Data', 'Quem', 'Tipo', 'Fornecedor', 'Valor', 'Itens', 'Arquivos', 'Status', 'Vencimentos', 'CNPJ', 'Contas a pagar', 'Observação', 'Data da nota',
  'Conferência', 'Itens a conferir', 'Por que conferir', 'Nº da nota'];
// Aba criada antes destas colunas: completa o cabeçalho.
function cabRec_(sh) {
  const tem = sh.getRange(1, 10, 1, REC_CAB.length - 9).getValues()[0];
  for (let c = 10; c <= REC_CAB.length; c++) { if (tem[c - 10] === '') sh.getRange(1, c).setValue(REC_CAB[c - 1]).setFontWeight('bold').setBackground('#272B12').setFontColor('#FFFFFF'); }
}

// Fornecedores (Cadastro K, nome curto P) e itens de cada um (Cadastro A, un B, fornecedor C).
function dadosRecebimento_() {
  const ss = planilha_(), cad = ss.getSheetByName('Cadastro').getRange('A2:P301').getValues();
  const forn = [], itens = {};
  const recs = ss.getSheetByName(REC_ABA) ? linhas_(ss.getSheetByName(REC_ABA), REC_CAB.length) : [], tri = triturados_(ss, cad); // cada aba lida uma vez só
  cad.forEach(r => { if (r[10]) forn.push({ nome: String(r[10]), curto: String(r[15] || r[10]) }); });
  cad.forEach(r => { if (r[0] && r[2]) (itens[String(r[2])] = itens[String(r[2])] || []).push({ item: String(r[0]), un: String(r[1] || '') }); });
  return { ok: true, fornecedores: forn, itens: itens, mapa: mapaNota_(), carnes: Object.keys(carnesCruas_(ss)),
    tritura: tri, foramGabriel: foramGabriel_(ss, recs, tri),
    pedidos: pedidosAbertos_(ss), recentes: recebimentosRecentes_(ss, recs) };
}
// Só os fornecedores, para a leitura da nota não esperar a tela inteira.
function fornecedores_() {
  return planilha_().getSheetByName('Cadastro').getRange('K2:P301').getValues().filter(r => r[0]).map(r => ({ nome: String(r[0]), curto: String(r[5] || r[0]) }));
}
// Pedidos que ainda esperam nota (a tela mostra se achou), com o hortifruti já enviado ao fornecedor.
function pedidosAbertos_(ss) {
  const pf = ss.getSheetByName(PF_ABA);
  return pf ? pedidosEmAberto_(ss, linhas_(pf, 8)).map(o => ({ forn: o.forn, data: o.data, espera: o.espera, itens: o.itens })) : [];
}
// Mesma nota já lançada: mesmo fornecedor e número, e também a mesma data ou o mesmo valor (o número pode ser lido errado).
function notaRepetida_(ss, linhas, d) {
  if (!d.numero) return null;
  return linhas.find(r => r[4] === d.forn && soNum_(r[17]) === soNum_(d.numero) && r[8] !== 'Desfeito' &&
    ((r[13] instanceof Date && hoje_(ss, r[13]) === d.dataNota) || (Number(d.valor) > 0 && Math.abs(Number(r[5]) - Number(d.valor)) < 0.01))) || null;
}
const soNum_ = v => String(v || '').replace(/\D/g, '');
// Itens que o Gabriel tritura: [{ item, un, sempre }]. sempre = nunca fica na loja antes de triturar.
function triturados_(ss, cad) {
  const nomes = (cad || ss.getSheetByName('Cadastro').getRange('A2:B301').getValues()).map(r => String(r[0]));
  return [[/^Queijo Mussarela/i, 'sacos de 1 kg', false], [/^Presunto/i, 'sacos de 1 kg', false], [/^Peito de Peru/i, 'sacos de 250 g', true]]
    .map(t => ({ item: nomes.find(n => t[0].test(n)), un: t[1], sempre: t[2] })).filter(t => t.item);
}
// Itens que alguma nota recente mandou para o Gabriel.
function foramGabriel_(ss, linhas, tri) {
  const lim = Date.now() - GAB_DIAS * 864e5, notas = linhas.filter(r => r[8] !== 'Desfeito' && r[1] instanceof Date && r[1].getTime() >= lim).map(r => String(r[12]).split(' | ').find(x => x.indexOf(GAB_FOI) === 0) || '');
  return (tri || triturados_(ss)).map(t => t.item).filter(i => notas.some(n => n.slice(GAB_FOI.length).split('; ').indexOf(i) >= 0));
}
const textoItens_ = l => l.map(it => it.item + ': ' + it.qtd).join('; ');

// Lançados nos últimos 7 dias, para excluir em caso de erro.
function recebimentosRecentes_(ss, linhas) {
  const lim = Date.now() - 7 * 864e5, tz = ss.getSpreadsheetTimeZone();
  return linhas.filter(r => r[1] instanceof Date && r[1].getTime() >= lim && r[8] !== 'Desfeito').slice(-15).reverse()
    .map(r => ({ id: String(r[0]), dia: hoje_(ss, r[1]), hora: Utilities.formatDate(r[1], tz, 'HH:mm'), quem: r[2], tipo: r[3], forn: r[4], valor: Number(r[5]) || 0, itens: itensDoTexto_(r[6]), conta: r[11] === 'Vencimento lançado' && HORTI_FORN.indexOf(String(r[4])) < 0, // a do hortifruti sai sozinha ao desfazer
     
      espera: r[14] === 'Esperando', numero: soNum_(r[17]), dataNota: r[13] instanceof Date ? hoje_(ss, r[13]) : '' }));
}
// Excluir um recebimento lançado errado: o estoque volta, o pedido volta a esperar. A linha fica, marcada "Desfeito", com quem e por quê.
// d = { rec, motivo, quem }
function excluirRecebimento_(id, d) {
  const ss = planilha_(), sh = ss.getSheetByName(REC_ABA), todos = sh ? linhas_(sh, REC_CAB.length) : [];
  const r = todos.find(x => x[0] === d.rec);
  if (!r || r[8] === 'Desfeito') return { ok: true, repetido: true }; // já apagado em outro celular: não há mais o que excluir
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

// dados = { quem, quando, tipo: 'Com nota'|'Sem nota'|'Carnes do Gabriel'|'Irineu', dataNota: 'aaaa-mm-dd', semNotaMotivo, forn, valor, itens: [{item, qtd}], arquivos: [{nome, dataUrl}],
//   gabriel: [itens da nota que foram para o Gabriel triturar] }
function gravarRecebimento_(id, d) {
  const ss = planilha_();
  const sh = aba_(ss, REC_ABA, REC_CAB);
  const recs = linhas_(sh, REC_CAB.length); // lida uma vez: a linha nova só entra no fim
  if (recs.some(r => r[0] === id)) return { ok: true, repetido: true };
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
  const carnes = Object.keys(carnesCruas_(ss)), dia = d.dataNota || hoje_(ss, quando);
  const foi = d.tipo === 'Com nota' ? (d.gabriel || []).filter(x => itens.some(it => it.item === x)) : [];
  let entram = itens.filter(it => d.tipo !== 'Com nota' || (carnes.indexOf(it.item) < 0 && foi.indexOf(it.item) < 0)); // carne crua e o que vai triturar: Gabriel
  // Precisa da conferência da Gestão? Gabriel, Irineu e o que a própria Gestão lança (decisao) não precisam.
  let conf = '', porque = '', esperam = [];
  const direto = d.tipo === GABRIEL || d.tipo === 'Irineu', rep = direto ? null : notaRepetida_(ss, recs, d);
  const plano = direto ? null : baixarPedidos_(d.forn, itens, id, dia, true);
  if (direto) { /* Gabriel: conferido abaixo */ }
  else if (d.decisao === 'guardar') { conf = 'Só guardado'; porque = 'Não é de pedido em aberto'; }
  else if (d.decisao !== 'somar') {
    if (rep) porque = 'Nota repetida: nº ' + d.numero + ' já lançada em ' + Utilities.formatDate(rep[1], ss.getSpreadsheetTimeZone(), 'dd/MM');
    else if (d.tipo === 'Sem nota') porque = 'Sem nota: ' + (d.semNotaMotivo || 'sem motivo');
    else if (Number(d.difere)) porque = 'Soma dos itens não bate com a nota: ' + (d.difere > 0 ? 'faltam' : 'sobram') + ' R$ ' + Math.abs(d.difere).toFixed(2).replace('.', ',');
    else if (!plano.achou) porque = 'Não achei pedido desta compra';
    if (porque) conf = 'Esperando';
  }
  const tudo = !!conf; // nada entra e o pedido não baixa
  if (tudo) { esperam = entram; entram = []; }
  else if (!direto && d.decisao !== 'somar' && plano.achou) { // só a parte fora do pedido (ou a mais) espera
    entram.forEach(it => { const x = plano.sobra[it.item]; if (x) esperam.push({ item: it.item, qtd: Math.min(x, Number(it.qtd)) }); });
    if (esperam.length) {
      conf = 'Esperando'; porque = 'Veio fora do pedido ou a mais';
      entram = entram.map(it => { const e = esperam.find(x => x.item === it.item); return { item: it.item, qtd: Math.round((Number(it.qtd) - (e ? e.qtd : 0)) * 1000) / 1000 }; }).filter(it => it.qtd > 0);
    }
  }
  if (d.tipo === GABRIEL && d.decisao !== 'somar') {
    const marc = foramGabriel_(ss, recs), duvida = triturados_(ss).filter(t => !t.sempre && marc.indexOf(t.item) < 0).map(t => t.item);
    esperam = itens.filter(it => duvida.indexOf(it.item) >= 0); entram = itens.filter(it => duvida.indexOf(it.item) < 0);
    conf = !esperam.length ? '' : d.decisao === 'guardar' ? 'Só guardado' : 'Esperando';
    porque = esperam.length ? 'Nenhuma nota marcou que foi para o Gabriel: pode já ter somado pela nota' : '';
  }
  if (entram.length) entradaBaixas_(ss, quando, d.quem, entram);
  if (d.tipo === GABRIEL) { // pacotes entregues na semana: Consumo J19 (frango) e J20 (carne)
    const con = ss.getSheetByName('Consumo');
    entram.forEach(it => { const k = carnes.indexOf(it.item); if (k >= 0) { const c = con.getRange(19 + k, 10); c.setValue((Number(c.getValue()) || 0) + Number(it.qtd)); } });
  }
  sh.appendRow([id, quando, d.quem, d.tipo, d.forn, d.valor ? Number(d.valor) : '',
    textoItens_(itens), links.join('\n'), d.tipo === 'Com nota' ? 'Nota a lançar' : tudo ? 'Sem nota' : 'Entrada registrada',
    (d.vencimentos || []).map(v => v.data + (v.valor ? ' R$ ' + Number(v.valor).toFixed(2).replace('.', ',') : '')).join('; '),
    d.cnpj ? "'" + String(d.cnpj).replace(/\D/g, '') : '', '', [d.semNotaMotivo ? 'Sem nota: ' + d.semNotaMotivo : '', foi.length ? GAB_FOI + foi.join('; ') : ''].filter(Boolean).join(' | '),
    d.dataNota ? new Date(d.dataNota + 'T12:00:00') : '', conf, textoItens_(esperam), porque, d.numero ? "'" + d.numero : '']);
  // Hortifruti é pago por Pix: a nota já entra em Contas a pagar. Repetida só entra se a Gestão disser que vale.
  if (!rep || d.decisao === 'somar') try { const u = sh.getLastRow(); hxLancar_(ss, sh, sh.getRange(u, 1, 1, REC_CAB.length).getValues()[0], u); } catch (e) { console.error(e); } // se falhar, a nota fica em "Vencimentos para conferir"
  if (d.tipo === 'Com nota' && d.cnpj) aprenderCnpj_(d.cnpj, d.forn);
  if (d.tipo === 'Com nota') aprenderItens_(d.forn, d.aprender);
  if (d.forn && d.tipo !== GABRIEL && !tudo && (!plano || plano.achou)) try { baixarPedidos_(d.forn, itens, id, dia, false, plano && plano.lido); } catch (e) {}
  return { ok: true, esperando: conf === 'Esperando' };
}

function entradaBaixas_(ss, quando, quem, itens) {
  const bx = ss.getSheetByName('Baixas');
  bx.getRange(bx.getLastRow() + 1, 1, itens.length, 5).setValues(itens.map(it => [quando, quem, it.item, Number(it.qtd), 'Entrada']));
}

// ---------- Conferência da Gestão ----------
// Recebimentos esperando decisão (tela Entregas). contagem = última contagem semanal: nota de antes dela já deve estar contada.
function paraConferir_(ss) {
  const sh = ss.getSheetByName(REC_ABA); if (!sh) return [];
  const tz = ss.getSpreadsheetTimeZone(), c = ss.getSheetByName('Consumo').getRange('B4').getValue(), cont = c instanceof Date ? hoje_(ss, c) : '';
  return linhas_(sh, REC_CAB.length).filter(r => r[14] === 'Esperando' && r[8] !== 'Desfeito').map(r => {
    const dn = r[13] instanceof Date ? hoje_(ss, r[13]) : '';
    return { id: String(r[0]), dia: r[1] instanceof Date ? hoje_(ss, r[1]) : '', hora: r[1] instanceof Date ? Utilities.formatDate(r[1], tz, 'HH:mm') : '', quem: r[2], tipo: r[3], forn: r[4], valor: Number(r[5]) || 0,
      dataNota: dn, itens: itensDoTexto_(r[15]), porque: String(r[16]), arquivos: String(r[7] || '').split('\n').filter(Boolean), jaContada: !!(dn && cont && dn < cont), contagem: cont };
  });
}
// d = { rec, decisao: 'somar'|'guardar', quem }
function conferirRecebimento_(id, d) {
  const ss = planilha_(), sh = ss.getSheetByName(REC_ABA), todos = sh ? linhas_(sh, REC_CAB.length) : [], k = todos.findIndex(r => r[0] === d.rec);
  if (k < 0) return { ok: false, recusado: true, erro: 'Recebimento não encontrado: já foi apagado' }; // não adianta mandar de novo
  const r = todos[k];
  if (r[14] !== 'Esperando' || r[8] === 'Desfeito') return { ok: true, repetido: true };
  const somar = d.decisao === 'somar', itens = itensDoTexto_(r[15]);
  sh.getRange(k + 2, 15).setValue(somar ? 'Somado no estoque' : 'Só guardado');
  sh.getRange(k + 2, 13).setValue([r[12], (somar ? 'Somado' : 'Só guardado') + ' por ' + (d.quem || '')].filter(Boolean).join(' | '));
  if (!somar) return { ok: true };
  try { hxLancar_(ss, sh, r, k + 2); } catch (e) { console.error(e); } // nota de hortifruti que parecia repetida e vale
  // Entra com a data em que chegou: se já houve contagem depois, a mercadoria estava na prateleira e não soma duas vezes.
  if (itens.length) entradaBaixas_(ss, r[1], r[2], itens);
  if (r[16].indexOf('Veio fora') !== 0 && r[16].indexOf('Nota repetida') !== 0) baixarPedidos_(r[4], itensDoTexto_(r[6]), r[0], r[13] instanceof Date ? hoje_(ss, r[13]) : hoje_(ss, r[1]));
  return { ok: true };
}
function avisosConferir_(ss) {
  return paraConferir_(ss).map(x => ({ tipo: 'critico', icone: '?', titulo: 'Conferir recebimento: ' + (x.forn || 'sem fornecedor'), sub: x.porque + ' • ainda não entrou no estoque', ir: 'entregas', gestao: true }));
}

function pastaNotas_() {
  // Procurar a pasta pelo nome demora: guarda qual é por 6 horas.
  const cache = CacheService.getScriptCache(), id = cache.get('PASTA_NOTAS');
  if (id) { try { const p = DriveApp.getFolderById(id); if (!p.isTrashed()) return p; } catch (e) { /* procura de novo */ } }
  const p = acharPastaNotas_(); cache.put('PASTA_NOTAS', p.getId(), 21600); return p;
}
function acharPastaNotas_() {
  const ps = DriveApp.getFoldersByName('02 - Entrada');
  const entrada = ps.hasNext() ? ps.next() : DriveApp.getRootFolder();
  const sub = entrada.getFoldersByName('Notas e boletos');
  return sub.hasNext() ? sub.next() : entrada.createFolder('Notas e boletos');
}
