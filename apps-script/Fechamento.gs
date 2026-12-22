/**
 * Fechamento de caixa (fim do dia).
 * Fotos lidas pelo OCR grátis do Google (igual à nota do Recebimento):
 *   Degust "Fechamento de caixa"  → SISTEMA (dinheiro, débito, crédito, pix, vale) + fundo inicial (abertura)
 *   Getnet "Fechamento final"     → REAL crédito e débito (soma dos SUB TOTAL de cada bandeira)
 *   C6 Pay "Relatório totais"     → REAL pix (Total VENDA)
 *   iFood Gestor de Pedidos       → DELIVERY (Total faturado)
 * Só a contagem do dinheiro é manual. O app só PRÉ-PREENCHE: a pessoa confere.
 * Grava na aba "Fechamentos de caixa" e guarda fotos + imagem no Drive (02 - Entrada/Fechamentos de caixa).
 */
const FECH_ABA = 'Fechamentos de caixa';
const FECH_CAB = ['Data', 'Registrado por', 'Abertura (fundo)', 'Dinheiro contado', 'Acréscimos', 'Saídas', 'Justificativa',
  'Dinheiro ref. vendas', 'Sistema crédito', 'Sistema débito', 'Sistema dinheiro', 'Sistema pix', 'Sistema vale',
  'Real crédito', 'Real débito', 'Real dinheiro', 'Real pix', 'Real vale', 'Total balcão sistema', 'Total balcão real',
  'Diferença', 'Delivery iFood', 'Total vendas do dia', 'Envelope depósito', 'Caixa dia seguinte',
  'Cédulas do dia', 'Cédulas dia seguinte', 'Alertas', 'Obs', 'Fotos', 'Imagem', 'ID'];

// ---------- Leitura (OCR) ----------
// d = { tipo: 'degust'|'getnet'|'c6'|'ifood', dataUrl }
function lerFechamento_(d) {
  if (typeof Drive === 'undefined') return { ok: false, erro: 'Leitura de foto ainda não ligada no Apps Script.' };
  const partes = String(d.dataUrl || '').split(',');
  const mime = (partes[0].match(/data:([^;]+)/) || [])[1] || 'image/jpeg';
  const blob = Utilities.newBlob(Utilities.base64Decode(partes[1]), mime, 'leitura-fechamento');
  const doc = Drive.Files.create({ name: 'leitura temporária de fechamento', mimeType: 'application/vnd.google-apps.document',
    parents: [pastaFechamentos_().getId()] }, blob, { ocrLanguage: 'pt' });
  let texto = '';
  try { texto = DocumentApp.openById(doc.id).getBody().getText(); }
  finally { try { DriveApp.getFileById(doc.id).setTrashed(true); } catch (e) { /* fica na pasta */ } }
  return Object.assign({ ok: true, tipo: d.tipo }, analisarFechamento_(d.tipo, texto));
}

// O OCR às vezes troca ponto por vírgula ou põe espaço no meio do valor ("R$ 1,308, 20", "R$ 1 308,20").
// Espaço só é aceito depois de "R$": sem isso "12 571,31" (quantidade e valor) viraria 12571,31.
const FECH_DIN = /R\$\s*\d{1,3}(?:[.,\s]\s?\d{3})*\s?[.,]\s?\d{2}(?!\d)|(?<![\d.,])(?:\d{1,3}(?:[.,]\d{3})+|\d+)[.,]\d{2}(?![\d]|[.,]\d)/g;
function fechSem_(t) { return String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase(); }
function fechValores_(linha) { return (String(linha).match(FECH_DIN) || []).map(v => Number(v.replace(/\D/g, '')) / 100); }
// Primeiro valor na linha da palavra; se a linha não tiver valor, procura nas 2 seguintes.
function fechDepois_(L, i, ultimo) {
  for (let k = i; k < Math.min(L.length, i + 3); k++) {
    const v = fechValores_(L[k]);
    if (v.length) return ultimo ? v[v.length - 1] : v[0];
  }
  return null;
}
function fechData_(t) {
  const x = String(t).toUpperCase().match(/(\d{2})\s*\/\s*(JAN|FEV|MAR|ABR|MAI|JUN|JUL|AGO|SET|OUT|NOV|DEZ)\.?\s*\/\s*(\d{4})/); // C6: 20/DEZ./2026
  if (x) return x[3] + '-' + ('0' + ('JANFEVMARABRMAIJUNJULAGOSETOUTNOVDEZ'.indexOf(x[2]) / 3 + 1)).slice(-2) + '-' + x[1];
  const m = String(t).match(/(\d{2})\/(\d{2})\/(\d{2,4})/);
  if (!m) return '';
  const a = m[3].length === 2 ? '20' + m[3] : m[3];
  return a + '-' + m[2] + '-' + m[1];
}

// Degust: o OCR costuma separar a tabela (nomes numa parte, números em outra). As linhas são refeitas pela conta do
// próprio relatório: Sistema, % do total, Manual, % do total. Devolve [{ chave: valor do sistema }] conferido, ou null.
const FECH_FORMAS = [['dinheiro', /^\s*DINHEIRO\b/], ['debito', /^\s*DEBITO\b/], ['credito', /^\s*CREDITO\b/], ['pix', /^\s*PIX\b/],
  ['ifood', /^\s*IFOOD/], ['vale', /^\s*(VALE|VOUCHER|TICKET|REFEI|VR\b|ALIMENT)/]];
function fechTabelaDegust_(L, U, ini, total) {
  let fim = U.length;
  for (let i = ini; i < U.length; i++) if (/^\s*(EXPLIC|TROCO)/.test(U[i])) { fim = i; break; }
  const nomes = [], v = [];
  for (let i = ini; i < fim; i++) {
    const f = FECH_FORMAS.find(x => x[1].test(U[i])); if (f) nomes.push(f[0]);
    fechValores_(L[i]).forEach(x => v.push(x));
  }
  if (!nomes.length) return null;
  const tentar = T => {
    const linhas = [], bate = (a, p) => Math.abs(a / T * 100 - p) < 0.02;
    for (let i = 0; i + 3 < v.length;) {
      if (v[i] <= T + 0.005 && bate(v[i], v[i + 1]) && bate(v[i + 2], v[i + 3])) { linhas.push(v[i]); i += 4; } else i++;
    }
    return linhas.length === nomes.length && Math.abs(linhas.reduce((s, x) => s + x, 0) - T) < 0.05 ? linhas : null;
  };
  const totais = (typeof total === 'number' ? [total] : []).concat(v.filter(x => x > 0));
  for (let k = 0; k < totais.length; k++) {
    const linhas = tentar(totais[k]);
    if (linhas) { const r = { total: totais[k], valores: {} }; nomes.forEach((n, i) => { r.valores[n] = linhas[i]; }); return r; }
  }
  return null;
}

// Separado para poder testar sem o Google.
function analisarFechamento_(tipo, texto) {
  const L = String(texto || '').split(/\r?\n/), U = L.map(fechSem_);
  const achar = (re, de) => { for (let i = de || 0; i < U.length; i++) if (re.test(U[i])) return i; return -1; };
  const r = { valores: {}, lido: false };
  if (tipo === 'degust') {
    const iF = achar(/FUNDO\s*INICIAL/); if (iF >= 0) r.valores.abertura = fechDepois_(L, iF);
    const iD = achar(/DATA\s*ABERTURA/); if (iD >= 0) r.data = fechData_(L[iD]);
    const iR = achar(/RES\.?\s*OPERACIONAL/); if (iR >= 0) r.valores.totalSistema = fechDepois_(L, iR);
    const ini = Math.max(0, achar(/NUMERARIO/));
    const tab = fechTabelaDegust_(L, U, ini, r.valores.totalSistema);
    if (tab) {
      r.valores.totalSistema = tab.total;
      Object.keys(tab.valores).forEach(k => { if (k !== 'ifood') r.valores[k] = tab.valores[k]; });
      if (tab.valores.ifood) r.ifoodSistema = tab.valores.ifood;
    } else FECH_FORMAS.forEach(f => {
      if (f[0] === 'ifood') return;
      const i = achar(f[1], ini);
      if (i >= 0) { const v = fechValores_(L[i]); if (v.length) r.valores[f[0]] = v[0]; }
    });
    r.lido = ['dinheiro', 'debito', 'credito', 'pix'].some(k => typeof r.valores[k] === 'number');
    if (r.lido && typeof r.valores.totalSistema === 'number') {
      const soma = ['dinheiro', 'debito', 'credito', 'pix', 'vale'].reduce((s, k) => s + (Number(r.valores[k]) || 0), 0) + (r.ifoodSistema || 0);
      r.confere = Math.abs(soma - r.valores.totalSistema) < 0.05;
    }
  } else if (tipo === 'getnet') {
    let modo = '', achou = false; const tot = { credito: 0, debito: 0, vale: 0, pix: 0 };
    for (let i = 0; i < U.length; i++) {
      const u = U[i];
      if (/VOUCHER|REFEICAO|ALIMENTACAO/.test(u) && !/SUB\s*TOTAL/.test(u)) modo = 'vale';
      else if (/^\s*CREDITO\b/.test(u)) modo = 'credito';
      else if (/^\s*DEBITO\b/.test(u)) modo = 'debito';
      else if (/^\s*PIX\b/.test(u)) modo = 'pix';
      if (/SUB\s*TOTAL/.test(u) && modo) { const v = fechDepois_(L, i, true); if (v !== null) { tot[modo] += v; achou = true; } }
    }
    Object.keys(tot).forEach(k => tot[k] = Math.round(tot[k] * 100) / 100);
    r.valores = tot; r.lido = achou;
    const iG = achar(/TOTAL\s*GERAL/);
    if (iG >= 0) {
      r.valores.totalGeral = fechDepois_(L, iG, true);
      r.confere = Math.abs(tot.credito + tot.debito + tot.vale + tot.pix - r.valores.totalGeral) < 0.05;
    }
    const iDe = achar(/\bDE\s*:/); r.data = fechData_(iDe >= 0 ? L[iDe] : L.join(' '));
  } else if (tipo === 'c6') {
    // O mesmo total sai em até 3 linhas ("Total", "Total:", "Total VENDA:"): vale o que mais se repete, e avisa se não baterem.
    const votos = {};
    for (let k = 0; k < U.length; k++) if (/^\s*TOTAL/.test(U[k])) { const v = fechDepois_(L, k, true); if (v !== null) votos[v] = (votos[v] || 0) + (/VENDA/.test(U[k]) ? 1.5 : 1); }
    const op = Object.keys(votos).sort((a, b) => votos[b] - votos[a]);
    if (op.length) { r.valores.pix = Number(op[0]); r.lido = true; r.confere = op.length === 1; }
    r.data = fechData_(L.join(' '));
    r.cartao = /CREDITO|DEBITO/.test(U.join(' ')); // C6 com venda de cartão: avisa para conferir
  } else if (tipo === 'ifood') {
    let i = -1; for (let k = U.length - 1; k >= 0; k--) if (/TOTAL\s*FATURADO/.test(U[k])) { i = k; break; }
    if (i >= 0) {
      let v = fechDepois_(L, i, true);
      if (v === null && i > 0) { const a = fechValores_(L[i - 1]); if (a.length) v = a[a.length - 1]; }
      r.valores.delivery = v; r.lido = v !== null;
    }
  }
  return r;
}

// ---------- Último fechamento (para conferir a abertura de hoje) ----------
function dadosFechamento_() {
  const ss = planilha_(), sh = ss.getSheetByName(FECH_ABA);
  if (!sh || sh.getLastRow() < 2) return { ok: true, ultimo: null };
  const r = sh.getRange(sh.getLastRow(), 1, 1, FECH_CAB.length).getValues()[0];
  const data = r[0] instanceof Date ? hoje_(ss, r[0]) : String(r[0]);
  return { ok: true, ultimo: { data: data, seguinte: Number(r[24]) || 0, quem: r[1] } };
}

// ---------- Gravar ----------
function gravarFechamento_(id, d) {
  const ss = planilha_();
  const sh = aba_(ss, FECH_ABA, FECH_CAB);
  if (linhas_(sh, FECH_CAB.length).some(r => r[FECH_CAB.length - 1] === id)) return { ok: true, repetido: true };
  const pasta = pastaFechamentos_();
  const salvar = (dataUrl, nome) => {
    const partes = String(dataUrl || '').split(',');
    if (partes.length < 2) return '';
    const mime = (partes[0].match(/data:([^;]+)/) || [])[1] || 'image/jpeg';
    return pasta.createFile(Utilities.newBlob(Utilities.base64Decode(partes[1]), mime, nome)).getUrl();
  };
  const fotos = (d.fotos || []).map(f => f.tipo + ': ' + salvar(f.dataUrl, d.data + ' Fechamento ' + f.tipo + '.jpg')).join('\n');
  const imagem = d.imagem ? salvar(d.imagem, d.data + ' Fechamento de caixa - ' + d.totalTexto + '.jpg') : '';
  const s = d.sistema || {}, re = d.real || {}, n = v => Number(v) || 0;
  const ced = c => Object.keys(c || {}).filter(k => n(c[k])).map(k => (k === 'moedas' ? 'moedas R$ ' + c[k] : c[k] + '× R$' + k)).join(', ');
  sh.appendRow([d.data, d.quem, n(d.abertura), n(d.contado), n(d.acrescimos), n(d.saidas), d.justificativa || '',
    n(d.refVendas), n(s.credito), n(s.debito), n(s.dinheiro), n(s.pix), n(s.vale),
    n(re.credito), n(re.debito), n(re.dinheiro), n(re.pix), n(re.vale), n(d.totalSistema), n(d.totalReal),
    n(d.diferenca), n(d.delivery), n(d.totalDia), n(d.envelope), n(d.seguinte),
    ced(d.cedulasHoje), ced(d.cedulasAmanha), (d.alertas || []).join(' | '), d.obs || '', fotos, imagem, id]);
  return { ok: true, imagem: imagem };
}

function pastaFechamentos_() {
  const ps = DriveApp.getFoldersByName('02 - Entrada');
  const entrada = ps.hasNext() ? ps.next() : DriveApp.getRootFolder();
  const sub = entrada.getFoldersByName('Fechamentos de caixa');
  return sub.hasNext() ? sub.next() : entrada.createFolder('Fechamentos de caixa');
}

// ---------- Aviso para a Gestão: fechamento com diferença ou alerta (últimos 2 dias) ----------
function avisosFechamento_(ss) {
  const sh = ss.getSheetByName(FECH_ABA);
  if (!sh || sh.getLastRow() < 2) return [];
  const ini = Math.max(2, sh.getLastRow() - 3);
  const linhas = sh.getRange(ini, 1, sh.getLastRow() - ini + 1, FECH_CAB.length).getValues();
  const limite = hoje_(ss, new Date(Date.now() - 2 * 864e5));
  return linhas.filter(r => {
    const data = r[0] instanceof Date ? hoje_(ss, r[0]) : String(r[0]);
    return data >= limite && String(r[27]).trim();
  }).map(r => {
    const data = r[0] instanceof Date ? hoje_(ss, r[0]) : String(r[0]);
    return { icone: '$', titulo: 'Caixa ' + data.slice(8, 10) + '/' + data.slice(5, 7) + ': ' + String(r[27]).split(' | ')[0], sub: 'fechado por ' + r[1], gestao: true };
  });
}
