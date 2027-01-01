/**
 * API do app novo (PWA no GitHub Pages). Arquivo NOVO dentro do mesmo projeto Apps Script
 * da Planilha de Compras (usa planilha_() que já existe lá).
 *
 * Instalar (uma vez):
 *  1) No Apps Script: + Arquivo > Script > nome "ApiApp" > colar este código.
 *  2) No doGet() que já existe, colocar como PRIMEIRA linha:
 *       if (e && e.parameter && e.parameter.acao) return apiGet_(e);
 *     e trocar "function doGet()" por "function doGet(e)".
 *  3) Implantar > Gerenciar implantações > lápis > Nova versão. Copiar a URL do App da Web
 *     para APPS_SCRIPT_URL em js/config.js do app.
 *
 * Sem senhas nem credenciais aqui. Bancos e iFood NÃO passam por este script (ver /integrations).
 */

// Sem PIN só saem os nomes da equipe, para a tela de entrada. Todo o resto é por POST 'ler' com a entrada do PIN (Financeiro.gs).
function apiGet_(e) {
  abrirUmaVez_();
  // Tela do PIN aberta: já deixa os avisos prontos no Google enquanto a pessoa digita. Não devolve dado nenhum.
  if (e.parameter.acao === 'preparar') { try { umaLeitura_(() => avisos_({ papel: 'Equipe' })); } catch (err) { console.error(err); }
    try { const h = hoje_(planilha_()); frLer_(h, [h.slice(0, 7)]); } catch (err) { console.error(err); } // adianta o Financeiro
    return json_({ ok: true }); }
  return json_(e.parameter.acao === 'equipe' ? dadosEquipe_() : semPin_());
}

// Itens do Cadastro. det: unidade de contagem (Cadastro B), para o Descarte saber se é peso ou unidade/fração.
function dadosItens_() {
  const cad = planilha_().getSheetByName('Cadastro');
  const det = cad.getRange(2, 1, cad.getLastRow() - 1, 26).getValues().filter(r => String(r[0]).trim()).map(r => ({ n: String(r[0]).trim(), un: String(r[1] || '').trim(), f: String(r[2] || '').trim(),
    nome: String(r[23] || '').trim(), det: String(r[24] || '').trim(), marcas: String(r[25] || '').trim() })); // X a Z: como aparece no app; a coluna A continua sendo a chave
  return { ok: true, itens: det.map(x => x.n), det: det };
}

// Nome do produto para e-mail: "Água com Gás (pacote com 12)".
function nomesApp_() {
  const m = {}; try { dadosItens_().det.forEach(x => { m[x.n] = (x.nome || x.n) + (x.nome && x.det ? ' (' + x.det + ')' : ''); }); } catch (e) { console.error(e); } // sem a lista, fica o nome do Cadastro
  return i => m[i] || i;
}

// Todo envio precisa da entrada pelo PIN. O token vem no pacote (fila do app) ou nos dados (telas da Gestão, que conferem de novo quem é).
const SO_GESTAO_ENVIA = ['excluir', 'hortiEnviado', 'hortiCancelar', 'pendenciaResolvida', 'recebimentoConferir', 'pedidoSalvar', 'pedidoFeito', 'entrega', 'embalagens', 'ciente', 'lojaNaoAbriu'];
function podeEnviar_(r) {
  const p = pessoaDoToken_(r.token || (r.dados || {}).token);
  return !!p && (SO_GESTAO_ENVIA.indexOf(r.acao) < 0 || p.papel !== 'Equipe') && (r.acao !== 'embalagens' || podeEmbalagens_(p));
}

// Entrada pelo PIN. Com d.avisos, já devolve os avisos da tela inicial: uma ida à planilha em vez de duas.
function entrarJa_(d) {
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  let r; try { r = entrar_(d); } finally { lock.releaseLock(); }
  if (r.ok && d.avisos) try { r.avisos = umaLeitura_(() => avisosPara_(r.pessoa)); } catch (e) { console.error(e); }
  return r;
}

function doPost(e) {
  abrirUmaVez_(); let acao = '';
  // Leitura da nota (OCR): só lê, não grava nada; fica fora da trava para não segurar os outros envios.
  try {
    const r0 = JSON.parse(e.postData.contents);
    if (r0.acao === 'robo') return json_(robo_(r0)); // Robo.gs: confere a chave própria dele, não o PIN
    if (['ler', 'entrar', 'vencimento'].indexOf(r0.acao) < 0 && !podeEnviar_(r0)) return json_(semPin_()); // esses três conferem sozinhos
    if (r0.acao === 'entrar') return json_(entrarJa_(r0.dados || {}));
    if (r0.acao === 'lerNota') return json_(lerNota_(r0.dados || {}));
    if (r0.acao === 'ler') return json_(umaLeitura_(() => lerComPin_(r0.dados || {})));
    if (r0.acao === 'lerBoletos') return json_(lerBoletos_(r0.dados || {}));
    if (r0.acao === 'lerComprovante') return json_(lerComprovante_(r0.dados || {}));
    if (r0.acao === 'lerPix') return json_(lerPix_(r0.dados || {}));
    if (r0.acao === 'lerFechamento') return json_(lerFechamento_(r0.dados || {}));
  } catch (err) { return json_({ ok: false, erro: String(err) }); }
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const req = JSON.parse(e.postData.contents); acao = String(req.acao);
    if (req.acao === 'equipeAdm') return json_(equipeAdm_(req.dados || {}));
    if (req.acao === 'ajuste') return json_(ajusteAdm_(req.dados || {}));
    if (req.acao === 'descarte') return json_(gravarDescarte_(req.id, req.dados));
    if (req.acao === 'horti') return json_(gravarHorti_(req.id, req.dados));
    if (req.acao === 'hortiEnviado') return json_(marcarHortiEnviado_(req.id, req.dados));
    if (req.acao === 'hortiCancelar') return json_(marcarHortiEnviado_(req.id, req.dados, true));
    if (req.acao === 'massas') return json_(gravarMassas_(req.id, req.dados));
    if (req.acao === 'checklist') return json_(gravarChecklist_(req.id, req.dados));
    if (req.acao === 'pendencia') return json_(gravarPendencia_(req.id, req.dados));
    if (req.acao === 'pendenciaResolvida') return json_(resolverPendencia_(req.id, req.dados));
    if (req.acao === 'pendenciaMudar') return json_(pendenciaMudar_(req.dados || {}));
    if (req.acao === 'lembreteAdm') return json_(lembreteAdm_(req.dados || {}));
    if (req.acao === 'lembreteFeito') return json_(lembreteFeito_(req.id, req.dados || {}));
    if (req.acao === 'recebimento') return json_(gravarRecebimento_(req.id, req.dados));
    if (req.acao === 'recebimentoExcluir') return json_(excluirRecebimento_(req.id, req.dados || {}));
    if (req.acao === 'recebimentoConferir') return json_(conferirRecebimento_(req.id, req.dados || {}));
    if (req.acao === 'contagem') return json_(gravarContagem_(req.id, req.dados));
    if (req.acao === 'contagemImagem') return json_(gravarImagemContagem_(req.dados || {}));
    if (req.acao === 'deposito') return json_(gravarDeposito_(req.id, req.dados));
    if (req.acao === 'alertaFeito') return json_(alertaFeito_(req.dados || {}));
    if (req.acao === 'recadoLi') return json_(recadoLi_(req.dados || {}));
    if (req.acao === 'recadoAdm') return json_(recadoAdm_(req.dados || {}));
    if (req.acao === 'ciente') return json_(ciente_(req.dados || {}));
    if (req.acao === 'pedidoSalvar') return json_(salvarPedido_(req.dados || {}));
    if (req.acao === 'pedidoFeito') return json_(pedidoFeito_(req.id, req.dados || {}));
    if (req.acao === 'vencimento') {
      // Envio de versão antiga do app (sem a entrada do PIN): não grava e sai da fila; a nota continua em "Vencimentos para conferir".
      if ((req.dados || {}).token === undefined) return json_({ ok: true, ignorado: true });
      return json_(ehDonoToken_(req.dados.token) ? confirmarVencimento_(req.id, req.dados) : semPin_());
    }
    if (req.acao === 'conta') return json_(contaPagar_(req.id, req.dados || {}));
    if (req.acao === 'caixaSaldo') return json_(caixaSaldo_(req.dados || {}));
    if (req.acao === 'entrega') return json_(acaoEntrega_(req.id, req.dados || {}));
    if (req.acao === 'excluir') return json_(excluirLancamento_(req.id, req.dados || {}));
    if (req.acao === 'embalagens') return json_(gravarEmbalagens_(req.id, req.dados || {}));
    if (req.acao === 'fechamento') return json_(gravarFechamento_(req.id, req.dados || {}));
    if (req.acao === 'envelopeOk') return json_(envelopeOk_(req.dados || {}));
    if (req.acao === 'bancoCriar') return json_(bancoCriar_(req.id, req.dados || {}));
    if (req.acao === 'bancoCancelar') return json_(bancoCancelar_(req.dados || {}));
    if (req.acao === 'bancoEnviar') return json_(bancoEnviar_(req.dados || {}));
    if (req.acao === 'bancoObs') return json_(bancoObs_(req.dados || {}));
    if (req.acao === 'bancoDif') return json_(bancoDif_(req.dados || {}));
    if (req.acao === 'bancoOk') return json_(bancoOk_(req.dados || {}));
    if (req.acao === 'lojaNaoAbriu') return json_(lojaNaoAbriu_(req.dados || {}));
    return json_({ ok: false, erro: 'acao desconhecida' });
  } catch (err) {
    return json_({ ok: false, erro: String(err) });
  } finally {
    mudouAlgo_(acao);
    lock.releaseLock();
  }
}

// Aba "Descartes": Data | Quem | Item | Peso (kg) | Motivo | Foto | ID | Unidade | Fração da embalagem
function gravarDescarte_(id, d) {
  const ss = planilha_();
  let sh = ss.getSheetByName('Descartes');
  if (!sh) {
    sh = ss.insertSheet('Descartes');
    sh.appendRow(['Data', 'Quem', 'Item', 'Peso (kg)', 'Motivo', 'Foto', 'ID']);
    sh.getRange('A1:G1').setFontWeight('bold').setBackground('#272B12').setFontColor('#FFFFFF');
    sh.setFrozenRows(1);
  }
  if (sh.getRange('H1').getValue() === '') {
    sh.getRange('H1:I1').setValues([['Unidade', 'Fração da embalagem']])
      .setFontWeight('bold').setBackground('#272B12').setFontColor('#FFFFFF');
  }
  // Mesmo envio chegando 2x (internet caiu no meio): não duplica.
  const n = sh.getLastRow();
  if (n > 1 && sh.getRange(2, 7, n - 1, 1).getValues().some(r => r[0] === id)) return { ok: true, repetido: true };

  const quando = d.quando ? new Date(d.quando) : new Date();
  let link = '';
  if (d.foto) {
    const dataTxt = Utilities.formatDate(quando, Session.getScriptTimeZone(), 'yyyy-MM-dd HHmm');
    const blob = Utilities.newBlob(Utilities.base64Decode(String(d.foto).split(',')[1]), 'image/jpeg',
      dataTxt + ' Descarte ' + d.item + '.jpg');
    link = pastaDescartes_().createFile(blob).getUrl();
  }
  // Por peso: Peso (kg) preenchido. Por unidade: Peso vazio, Unidade = "1 un" e Fração = parte da unidade do Cadastro (1 lata de pack c/6 = 0,167).
  const peso = d.pesoKg !== undefined && d.pesoKg !== null && d.pesoKg !== '' ? Number(d.pesoKg) : '';
  const fracao = d.fracao !== undefined && d.fracao !== null && d.fracao !== '' ? Number(d.fracao) : '';
  sh.appendRow([quando, d.quem, d.item, peso, d.motivo, link, id, d.unidade || '', fracao]);
  return { ok: true };
}

// Drive "02 - Entrada/Descartes" (cria a subpasta se não existir).
function pastaDescartes_() {
  const ps = DriveApp.getFoldersByName('02 - Entrada');
  const entrada = ps.hasNext() ? ps.next() : DriveApp.getRootFolder();
  const sub = entrada.getFoldersByName('Descartes');
  return sub.hasNext() ? sub.next() : entrada.createFolder('Descartes');
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

/* ===================== HORTIFRUTI E MASSAS (tela do app) ===================== */
const HORTI_FORN = ['Eco Frutas', 'Irineu Citrus', 'Ricco'];
// Comprado só em caixa fechada: quantas unidades do Cadastro vêm em 1 caixa (igual a CONFIG.CAIXA_FECHADA no app).
const CAIXA_FECHADA = { 'Ovo': 12 };
function pedirTxt_(item, q) { const c = CAIXA_FECHADA[item], n = Number(q) / c; return c && Number(q) > 0 ? String(Math.round(n * 100) / 100).replace('.', ',') + (n === 1 ? ' caixa' : ' caixas') + ' (' + q + ' cartelas)' : String(q); }
const HORTI_ABA = 'Hortifruti pedidos'; // Data | Quem | Fornecedor | Item | Tem agora | Pedir | Status | Enviado em | ID
const MASSAS_ABA = 'Massas';            // Data | Quem | Item | Rodei hoje | Tem agora | Consumo do dia | ID
// Massas em 1 pacote (igual a CONFIG.MASSA_PACOTE no app). As abas Massas e Rodadas guardam em massas; a equipe conta em pacotes, e o mínimo e o alvo do Cadastro são em pacotes.
function massaPacote_(item) { return /integral|mini/i.test(item) ? 10 : 30; }
function massaTxt_(item, q) { const p = Math.round(Number(q) / massaPacote_(item) * 100) / 100; return String(p).replace('.', ',') + (p === 1 ? ' pacote' : ' pacotes') + ' (' + q + ' massas)'; }
const RODADAS_ABA = 'Rodadas de massa'; // Data | Registrado por | Quem rodou | Massa | Baldes | Massas | Massas por balde | ID
const RODADAS_CAB = ['Data', 'Registrado por', 'Quem rodou', 'Massa', 'Baldes', 'Massas', 'Massas por balde', 'ID', 'Massas Mini'];
// Tradicional e Mini saem do mesmo balde: Discos por balde = (Discos + Discos Mini) / Baldes. Integral: a coluna Baldes guarda RECEITAS (Rodrigo, 31/12).

function aba_(ss, nome, cab) {
  let sh = ss.getSheetByName(nome);
  if (!sh) {
    sh = ss.insertSheet(nome);
    sh.appendRow(cab);
    sh.getRange(1, 1, 1, cab.length).setFontWeight('bold').setBackground('#272B12').setFontColor('#FFFFFF');
    sh.setFrozenRows(1);
  }
  return sh;
}
function linhas_(sh, n) {
  const ler = c => { const u = sh.getLastRow(); return u > 1 ? sh.getRange(2, 1, u - 1, c).getValues() : []; };
  if (!LIDAS) return ler(n);
  const nome = sh.getName(), k = nome + '|' + sh.getSheetId(), g = LIDAS[k];
  if (!g || g.n < n) { const c = Math.max(n, larguraAba_(nome)); LIDAS[k] = { n: c, v: ler(c) }; }
  return LIDAS[k].v.map(r => r.slice(0, n)); // cópia: quem recebe pode mexer
}
// Dentro de umaLeitura_ cada aba é lida uma vez só. SÓ para pedidos que não gravam nas abas lidas com linhas_: quem grava precisa ler de novo.
let LIDAS = null;
function umaLeitura_(fn) { LIDAS = {}; try { return fn(); } finally { LIDAS = null; } }
// Abas que várias partes leem com larguras diferentes: já na primeira vez lê a maior.
function larguraAba_(nome) { return { [MASSAS_ABA]: 7, [CHECK_ABA]: 7, [FECH_ABA]: FECH_CAB.length, [REC_ABA]: REC_CAB.length, [PF_ABA]: 9, [LEMB_ABA]: LEMB_CAB.length, [PEND_ABA]: 12 }[nome] || 0; }
// planilha_() vem do Código.gs e abre a Planilha de Compras a cada chamada: aqui passa a abrir uma vez por pedido.
function abrirUmaVez_() { try { const abrir = planilha_; let ss = null; planilha_ = () => ss || (ss = abrir()); } catch (e) { console.error(e); } }

// Dia (yyyy-MM-dd) no fuso da planilha. Cada data é convertida uma vez só: as abas repetem muito as mesmas datas.
const FUSOS = new Map(), DIAS = {};
function hoje_(ss, d) {
  let tz = FUSOS.get(ss); if (!tz) { tz = ss.getSpreadsheetTimeZone(); FUSOS.set(ss, tz); }
  if (!d) return Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd');
  const k = tz + Number(d); return DIAS[k] || (DIAS[k] = Utilities.formatDate(d, tz, 'yyyy-MM-dd'));
}

function dadosApp2_() {
  const ss = planilha_();
  const cad = ss.getSheetByName('Cadastro').getRange('A2:Q301').getValues();
  const forn = {};
  cad.forEach(r => { if (r[10]) forn[String(r[10])] = { curto: String(r[15] || r[10]), whats: String(r[16] || '') }; });

  // Última contagem do hortifruti (aba Baixas, Tipo Hortifruti) e das massas (aba Massas).
  const ultH = {};
  linhas_(ss.getSheetByName('Baixas'), 5).forEach(r => { if (r[4] === 'Hortifruti') ultH[r[2]] = { q: r[3], d: r[0] }; });
  const ultM = {}, consumo = {};
  const shM = ss.getSheetByName(MASSAS_ABA);
  if (shM) linhas_(shM, 6).forEach(r => {
    ultM[r[2]] = { q: r[4], d: r[0] };
    if (r[5] !== '' && Number(r[5]) >= 0) (consumo[r[2]] = consumo[r[2]] || []).push(Number(r[5]));
  });
  const dt = d => d instanceof Date ? d.toISOString() : '';

  const horti = cad.filter(r => r[0] && HORTI_FORN.indexOf(String(r[2])) >= 0).map(r => ({
    item: String(r[0]), un: String(r[1] || 'un'), forn: String(r[2]), min: Number(r[3]) || 0, alvo: Number(r[4]) || 0,
    mult: Number(String(r[5]).replace(',', '.')) || 1, ultima: ultH[r[0]] ? ultH[r[0]].q : null, ultimaData: ultH[r[0]] ? dt(ultH[r[0]].d) : ''
  }));
  const massas = cad.filter(r => r[0] && String(r[2]) === 'Interno' && /^Massa/i.test(r[0])).map(r => {
    const c = (consumo[r[0]] || []).slice(-14);
    const pc = massaPacote_(String(r[0]));
    return { item: String(r[0]), min: (Number(r[3]) || 0) * pc, alvo: (Number(r[4]) || 0) * pc, // para o app vai em massas
      ultima: ultM[r[0]] ? ultM[r[0]].q : null, ultimaData: ultM[r[0]] ? dt(ultM[r[0]].d) : '',
      consumoMedio: c.length ? Math.round(c.reduce((a, b) => a + b, 0) / c.length) : null, dias: c.length };
  });
  // Rendimento (discos por balde) dos últimos 60 registros: média geral e por pessoa.
  const rodadas = { media: null, porPessoa: {} };
  const shR = ss.getSheetByName(RODADAS_ABA);
  if (shR) {
    const rr = rendTrad_(shR).slice(-60), soma = {};
    let b = 0, dsc = 0;
    rr.forEach(r => { b += r.b; dsc += r.d; const p = soma[r.quem] = soma[r.quem] || [0, 0]; p[0] += r.b; p[1] += r.d; });
    if (b) rodadas.media = dsc / b;
    Object.keys(soma).forEach(n => { rodadas.porPessoa[n] = soma[n][1] / soma[n][0]; });
  }
  return { ok: true, horti: horti, massas: massas, rodadas: rodadas, plano: planoSeguro_(ss), fornecedores: forn, pendentes: hortiPendentes_(ss) };
}

function planoSeguro_(ss) { try { return planoMassas_(ss); } catch (e) { console.error(e); return null; } }

function hortiPendentes_(ss) {
  const sh = ss.getSheetByName(HORTI_ABA); if (!sh) return [];
  const out = {};
  linhas_(sh, 9).forEach(r => {
    if (r[6] !== 'Aguardando envio') return;
    const k = r[8] + '|' + r[2];
    out[k] = out[k] || { id: r[8], data: r[0] instanceof Date ? r[0].toISOString() : '', quem: r[1], forn: r[2], itens: [] };
    out[k].itens.push({ item: r[3], tem: r[4], pedir: r[5] });
  });
  return Object.keys(out).map(k => out[k]);
}

// dados = { quem, quando, gestao, contagem: {item: tem}, pedir: {item: qtd} }
function gravarHorti_(id, d) {
  const ss = planilha_();
  const sh = aba_(ss, HORTI_ABA, ['Data', 'Quem', 'Fornecedor', 'Item', 'Tem agora', 'Pedir', 'Status', 'Enviado em', 'ID']);
  if (linhas_(sh, 9).some(r => r[8] === id)) return { ok: true, repetido: true };
  const quando = d.quando ? new Date(d.quando) : new Date();
  const cad = ss.getSheetByName('Cadastro').getRange('A2:C301').getValues();
  const fornDe = {}; cad.forEach(r => { if (r[0]) fornDe[r[0]] = r[2]; });

  const baixas = Object.keys(d.contagem || {}).map(it => [quando, d.quem, it, Number(d.contagem[it]) || 0, 'Hortifruti']);
  if (baixas.length) { const bx = ss.getSheetByName('Baixas'); bx.getRange(bx.getLastRow() + 1, 1, baixas.length, 5).setValues(baixas); }

  const ped = Object.keys(d.pedir || {}).filter(it => Number(d.pedir[it]) > 0)
    .map(it => [quando, d.quem, fornDe[it] || '', it, Number(d.contagem[it]) || 0, Number(d.pedir[it]), 'Aguardando envio', '', id]);
  if (ped.length) sh.getRange(sh.getLastRow() + 1, 1, ped.length, 9).setValues(ped);

  if (ped.length && !d.gestao) {
    const txt = ped.map(r => '• ' + r[2] + ' – ' + r[3] + ': tem ' + r[4] + ', pedir ' + pedirTxt_(r[3], r[5])).join('\n');
    const img = /^data:image\/jpeg;base64,/.test(String(d.imagem)) ? d.imagem : '';
    enviarEmailLista_('Hortifruti aguardando envio – ' + d.quem, 'Contagem do hortifruti de ' + d.quem + '. Abra o app (Hortifruti e Massas) para conferir e enviar' + (img ? '.' : ':\n\n' + txt), img, 'Pedido de hortifruti');
  }
  return { ok: true, pedidos: ped.length };
}

// dados = { idPedido, forn, pedir: {item: qtd final}, quem, quando } — marca o pedido daquele fornecedor como enviado.
// O que foi enviado vira pedido em "Pedidos feitos": aparece em Entregas e o Recebimento confere item a item, como os outros.
// cancelar: o pedido sai de "Aguardando envio" sem ir para "Pedidos feitos".
function marcarHortiEnviado_(id, d, cancelar) {
  const ss = planilha_();
  const sh = ss.getSheetByName(HORTI_ABA); if (!sh) return { ok: true };
  const vals = linhas_(sh, 9), quando = d.quando ? new Date(d.quando) : new Date(), novas = [], prev = cancelar ? '' : previsaoEntrega_(ss, d.forn, quando);
  vals.forEach((r, i) => {
    if (r[8] !== d.idPedido || r[2] !== d.forn || r[6] !== 'Aguardando envio') return;
    if (cancelar) { sh.getRange(i + 2, 7, 1, 2).setValues([['Cancelado', new Date()]]); return; }
    const q = d.pedir && d.pedir[r[3]] !== undefined ? Number(d.pedir[r[3]]) : r[5];
    sh.getRange(i + 2, 6, 1, 3).setValues([[q, 'Enviado', new Date()]]);
    if (q > 0) novas.push([quando, d.quem || r[1], d.forn, r[3], q, prev, 'Aguardando entrega', d.idPedido + ' ' + d.forn]);
  });
  if (novas.length) { const pf = aba_(ss, PF_ABA, PF_CAB); pf.getRange(pf.getLastRow() + 1, 1, novas.length, 8).setValues(novas); }
  return { ok: true };
}

// dados = { quem, quando, linhas: [{ item, rodei, tem }] }
function gravarMassas_(id, d) {
  const ss = planilha_();
  const sh = aba_(ss, MASSAS_ABA, ['Data', 'Quem', 'Item', 'Rodei hoje', 'Tem agora', 'Consumo do dia', 'ID']);
  const vals = linhas_(sh, 7);
  if (vals.some(r => r[6] === id)) return { ok: true, repetido: true };
  const ult = {}; vals.forEach(r => { ult[r[2]] = Number(r[4]) || 0; });
  const quando = d.quando ? new Date(d.quando) : new Date();
  const novas = (d.linhas || []).map(l => {
    const rodei = Number(l.rodei) || 0, tem = Number(l.tem) || 0;
    const consumo = ult[l.item] !== undefined ? ult[l.item] + rodei - tem : '';
    return [quando, d.quem, l.item, rodei, tem, consumo, id];
  });
  if (novas.length) sh.getRange(sh.getLastRow() + 1, 1, novas.length, 7).setValues(novas);
  const rod = (d.rodadas || []).filter(r => r.quem && Number(r.baldes) > 0 && (Number(r.discos) > 0 || Number(r.mini) > 0)).map(r => {
    const b = Number(r.baldes), dc = Number(r.discos) || 0, mi = Number(r.mini) || 0;
    return [quando, d.quem, r.quem, r.massa || 'Massa Tradicional', Math.round(b * 1000) / 1000, dc, Math.round((dc + mi) / b * 10) / 10, id, mi];
  });
  if (rod.length) {
    const sr = aba_(ss, RODADAS_ABA, RODADAS_CAB);
    if (!sr.getRange(1, 9).getValue()) sr.getRange(1, 9).setValue('Massas Mini').setFontWeight('bold').setBackground('#272B12').setFontColor('#FFFFFF');
    sr.getRange(sr.getLastRow() + 1, 1, rod.length, 9).setValues(rod);
  }
  return { ok: true };
}

// Rodadas da Tradicional (com Mini): [{ data, quem, b, d }], d = discos Tradicional + Mini.
function rendTrad_(shR) {
  const u = shR.getLastRow(); if (u < 2) return [];
  return shR.getRange(2, 1, u - 1, 9).getValues().filter(r => !/integral/i.test(r[3]) && Number(r[4]) > 0)
    .map(r => ({ data: r[0], quem: String(r[2]), b: Number(r[4]), d: (Number(r[5]) || 0) + (Number(r[8]) || 0) }));
}

// Avisos da tela inicial. gestao: true = só Rodrigo/supervisora veem.
// p = quem está vendo. ciente: chaves do aviso que a pessoa pode tirar da tela com "Estou ciente" (Ciente.gs).
// O que é igual para todos fica pronto por 5 minutos (avisosGerais_); só o que cada pessoa já viu é conferido na hora.
function avisos_(p) {
  const ss = planilha_(), gestao = !p || p.papel !== 'Equipe';
  let vi = {}; try { if (p && gestao) vi = vistos_(ss, p); } catch (e) { console.error(e); }
  const av = guardado_('avisos' + Utilities.formatDate(new Date(), ss.getSpreadsheetTimeZone(), 'H'), avisosGerais_, r => !r.falhou, 300).avisos;
  if (gestao) { // a equipe não recebe estes
    try { avisosDeposito_(ss, vi).forEach(a => av.push(a)); } catch (e) { console.error(e); }
    try { avisosPreco_(ss, vi).forEach(a => av.push(a)); } catch (e) { console.error(e); }
  }
  try { if (p && p.id) lbMeus_(ss, p).forEach(a => av.unshift(a)); } catch (e) { console.error(e); }
  try { if (p && p.id) recadosPara_(ss, p).forEach(a => av.push(a)); } catch (e) { console.error(e); }
  return av.filter(a => !a.ciente || !a.ciente.every(c => vi[c]));
}
// Ordem do estoque crítico (Rodrigo, 23/12): sem estes a loja não vende; depois frios, o resto e, no fim, as polpas. O widget usa a mesma ordem.
function importancia_(item) {
  const n = String(item).toLowerCase();
  return /mussarela|requeij|frango|carne/.test(n) ? 1 : /presunto|calabresa|bacon|peito de peru/.test(n) ? 2 : /^polpa/.test(n) ? 4 : 3;
}
const abaixoMinimo_ = ss => ss.getSheetByName('Estoque agora').getRange('A5:G40').getValues().filter(r => r[0] && r[6] === 'ABAIXO DO MÍNIMO')
  .map(r => ({ n: String(r[0]), tem: Math.round((Number(r[4]) || 0) * 100) / 100, min: Number(r[5]) || 0 }));
function avisosGerais_() {
  const ss = planilha_(), av = [];
  let falhou = false; // um pedaço não respondeu: mostra o resto, mas não guarda
  const junta = (fn, antes) => { try { fn(ss).forEach(a => antes ? av.unshift(a) : av.push(a)); } catch (e) { falhou = true; console.error(e); } };
  try {
    const crit = abaixoMinimo_(ss).sort((a, b) => importancia_(a.n) - importancia_(b.n) || a.tem / a.min - b.tem / b.min); // o mais importante antes; no mesmo grupo, o que está pior
    if (crit.length) av.push({ itens: crit, tipo: 'critico', icone: '!', titulo: 'Estoque crítico: ' + crit.length + (crit.length === 1 ? ' item' : ' itens'), sub: crit.map(c => c.n).join(', ') });
  } catch (e) { /* aba pode não existir */ }

  const pend = hortiPendentes_(ss);
  if (pend.length) {
    const nomes = pend.map(p => p.forn).filter((x, i, a) => a.indexOf(x) === i);
    av.push({ icone: 'H', titulo: 'Hortifruti aguardando envio', sub: nomes.join(' e '), ir: 'hortifruti', gestao: true });
  }
  // Rendimento baixo da massa (só Gestão): rodadas dos últimos 2 dias abaixo de 90% da média.
  try {
    const shR = ss.getSheetByName(RODADAS_ABA);
    if (shR) {
      const rr = rendTrad_(shR), base = rr.slice(-60);
      const B = base.reduce((a, r) => a + r.b, 0), media = B ? base.reduce((a, r) => a + r.d, 0) / B : 80;
      const pct = x => (x / 30).toFixed(1).replace('.', ','), ref = base.length >= 5 ? media : 80, lim = Date.now() - 2 * 864e5;
      rr.filter(r => r.data instanceof Date && r.data.getTime() >= lim && r.d / r.b < ref * 0.9).forEach(r =>
        av.push({ icone: 'M', titulo: 'Rendimento baixo da massa: ' + r.quem, sub: pct(r.d / r.b) + ' pacotes de 30 por balde (normal ' + pct(ref) + ')', gestao: true, ciente: [ciChave_('massa', [r.data.getTime(), r.quem])] }));
    }
  } catch (e) { falhou = true; console.error(e); }
  [avisosRotina_, avisosGabriel_, avisosPedidos_, avisosContas_, avisosHorti_, avisosFechamento_, avisosEmbalagens_, avisosEnvelope_, avisosLigacoes_, avisosMassas_].forEach(fn => junta(fn));
  junta(avisosSemCaixa_, true);
  junta(feitoHoje_);
  junta(avisosContagem_, true);
  junta(avisosConferir_, true);
  junta(avisosEnvelopeOk_, true);
  junta(avisosCaixaAberto_, true);
  junta(avisosRotinas_, true);
  avisoPendencias_().forEach(a => av.push(a));
  return { ok: true, avisos: av, falhou: falhou };
}

// Preço que subiu mais de 5% em relação à compra anterior (coluna Y da aba "Preços", já calculada lá). Só Gestão.
// Olha as notas dos últimos 21 dias, porque elas são lançadas depois da compra; vale a mais nova de cada item.
// Mostra o preço, a unidade e o nome como estão na nota (pedido do Rodrigo, 24/12). A conversão para a unidade do Cadastro fica só nas contas.
const PRECO_SOBE = 0.05, PRECO_DIAS = 21;
const PRECO_UN = { '': 'unidade', un: 'unidade', cx: 'caixa', pct: 'pacote', pt: 'pacote', rl: 'rolo' };
function avisosPreco_(ss, vi) {
  const sh = ss.getSheetByName('Preços'), n = sh ? sh.getLastRow() - 4 : 0; if (n < 1) return [];
  const lim = Date.now() - PRECO_DIAS * 864e5, ult = {}, ant = {};
  // N Data, O Fornecedor, Q Item, R Descrição na nota, T Preço un. na nota, V Un nota, X Preço un. Cadastro, Y Var. vs compra anterior
  const linhas = sh.getRange(5, 14, n, 12).getValues().filter(r => r[0] instanceof Date && r[3]);
  linhas.forEach(r => {
    if (r[0].getTime() >= lim && (!ult[r[3]] || r[0] >= ult[r[3]].d)) ult[r[3]] = { d: r[0], forn: r[1], desc: precoDesc_(r[4]), nota: Number(r[6]), un: String(r[8]).trim().toLowerCase(), preco: Number(r[10]), sobe: typeof r[11] === 'number' ? r[11] : 0 };
  });
  linhas.forEach(r => { const u = ult[r[3]]; if (u && r[0] < u.d && (!ant[r[3]] || r[0] >= ant[r[3]].d)) ant[r[3]] = { d: r[0], desc: precoDesc_(r[4]), preco: Number(r[10]) }; });
  const rs = v => 'R$ ' + v.toFixed(2).replace('.', ','), dia = d => Utilities.formatDate(d, ss.getSpreadsheetTimeZone(), 'yyyy-MM-dd');
  const chave = i => ciChave_('preco', [dia(ult[i].d), ult[i].preco.toFixed(2), i]);
  const l = Object.keys(ult).filter(i => ult[i].sobe > PRECO_SOBE && ult[i].preco > 0 && !vi[chave(i)]).sort((a, b) => ult[b].sobe - ult[a].sobe);
  if (!l.length) return [];
  const igual = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const precos = l.map(i => {
    const u = ult[i], a = ant[i], temNota = u.nota > 0, para = temNota ? u.nota : u.preco, de = u.preco / (1 + u.sobe);
    // O nome da compra anterior só aparece quando mudou (outra marca) e quando é mesmo a compra usada na conta.
    const outra = a && a.desc && u.desc && igual(a.desc) !== igual(u.desc) && Math.abs(a.preco / de - 1) < 0.02 ? a.desc : '';
    return { n: u.desc || i, forn: String(u.forn), d: dia(u.d), un: temNota ? (PRECO_UN[u.un] || u.un) : '', de: para / (1 + u.sobe), para: para, sobe: Math.round(u.sobe * 100), antes: outra };
  });
  return [{ icone: '$', titulo: 'Preço subiu: ' + l.length + (l.length === 1 ? ' item' : ' itens'), gestao: true, dono: true, ciente: l.map(chave), precos: precos,
    sub: precos.map(p => p.n + ' (' + p.forn + ') de ' + rs(p.de) + ' para ' + rs(p.para) + (p.un ? ' por ' + p.un : '') + ', +' + p.sobe + '%').join('; ') }];
}
// Tira da descrição as anotações de quem lançou: [conferir...], (coletado 9 de 10), – rend. 60%. "(cru)" fica.
function precoDesc_(t) { return String(t || '').replace(/\[[^\]]*\]/g, '').replace(/\((?!cru\))[^)]*\)/gi, '').replace(/ – rend.*$/i, '').replace(/\s+/g, ' ').trim(); }

// Rodar UMA vez pelo editor (Executar) se aparecer "Você não tem permissão para chamar DriveApp":
// força o Google a pedir a permissão do Drive. Marcar todas as caixinhas e Permitir.
function autorizarDrive() {
  DriveApp.createFolder('teste permissao').setTrashed(true); // pede a permissão completa (criar pasta/arquivo)
}
