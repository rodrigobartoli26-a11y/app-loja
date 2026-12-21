/**
 * Recebimento fase 2: leitura da nota pela foto (OCR grátis do Google Drive).
 * A foto vira um Google Doc temporário com o texto (serviço avançado "Drive" v3, mesma permissão de Drive que o app já tem),
 * o texto é lido e o Doc vai para a lixeira. Procura: CNPJ do emitente → fornecedor (aba "CNPJ fornecedores", que o app
 * aprende sozinho a cada recebimento confirmado), nome do fornecedor no texto, valor total e vencimentos (Fatura/Duplicatas).
 * O app só PRÉ-PREENCHE: a pessoa confere antes de registrar.
 */
const CNPJ_ABA = 'CNPJ fornecedores';
const CNPJ_CAB = ['CNPJ', 'Fornecedor', 'Aprendido em'];
// Conhecidos de antes (razão social/CNPJ → pedaço do nome do fornecedor no Cadastro).
const CNPJ_SEMENTE = { '45902690000102': 'caixa' };
const RAZAO_SEMENTE = { 'M D V DE ARAUJO': 'eco frutas', 'MDV DE ARAUJO': 'eco frutas' };

function normal_(t) { return String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); }
function dinheiro_(t) { return Number(String(t).replace(/\./g, '').replace(',', '.')); }

// d = { dataUrl }  →  { ok, forn, cnpj, valor, vencimentos: [{data, valor}], lido }
function lerNota_(d) {
  if (typeof Drive === 'undefined') return { ok: false, erro: 'Leitura de nota ainda não ligada no Apps Script.' };
  const partes = String(d.dataUrl || '').split(',');
  const mime = (partes[0].match(/data:([^;]+)/) || [])[1] || 'image/jpeg';
  const blob = Utilities.newBlob(Utilities.base64Decode(partes[1]), mime, 'leitura-nota');
  const doc = Drive.Files.create({ name: 'leitura temporária de nota', mimeType: 'application/vnd.google-apps.document',
    parents: [pastaNotas_().getId()] }, blob, { ocrLanguage: 'pt' });
  let texto = '';
  try {
    const r = Drive.Files.export(doc.id, 'text/plain', { alt: 'media' });
    texto = typeof r === 'string' ? r : (r && r.getDataAsString ? r.getDataAsString('UTF-8') : String(r || ''));
  } finally {
    try { DriveApp.getFileById(doc.id).setTrashed(true); } catch (e) { /* fica na pasta, sem problema */ }
  }
  return Object.assign({ ok: true }, analisarNota_(texto, dadosRecebimento_().fornecedores));
}

// Separado para poder testar sem o Google.
function analisarNota_(texto, fornecedores) {
  const t = String(texto || ''), norm = normal_(t);
  const cnpjs = (t.match(/\d{2}\.?\d{3}\.?\d{3}\s?\/?\s?\d{4}\s?-?\s?\d{2}/g) || []).map(c => c.replace(/\D/g, '')).filter(c => c.length === 14);
  const cnpj = cnpjs[0] || '';
  const acha = pedaco => {
    const p = normal_(pedaco);
    const f = fornecedores.find(x => normal_(x.nome).indexOf(p) >= 0 || normal_(x.curto).indexOf(p) >= 0);
    return f ? f.nome : '';
  };
  let forn = '';
  // 1) CNPJ já aprendido ou conhecido
  const tabela = cnpjAprendidos_();
  for (const c of cnpjs) { if (tabela[c]) { forn = tabela[c]; break; } if (CNPJ_SEMENTE[c]) { forn = acha(CNPJ_SEMENTE[c]); if (forn) break; } }
  // 2) razão social conhecida
  if (!forn) Object.keys(RAZAO_SEMENTE).forEach(k => { if (!forn && norm.indexOf(normal_(k)) >= 0) forn = acha(RAZAO_SEMENTE[k]); });
  // 3) nome do fornecedor escrito na nota (o mais longo que aparecer)
  if (!forn) {
    let melhor = '';
    fornecedores.forEach(f => [f.nome, f.curto].forEach(n => {
      const p = normal_(n);
      if (p.length >= 4 && (' ' + norm + ' ').indexOf(' ' + p + ' ') >= 0 && p.length > melhor.length) { melhor = p; forn = f.nome; }
    }));
  }
  // Valor total
  const VAL = /(\d{1,3}(?:\.\d{3})*,\d{2})/;
  let valor = '';
  const rotulos = [/valor\s+total\s+da\s+nota/i, /valor\s+a\s+pagar/i, /total\s+a\s+pagar/i, /valor\s+total/i, /\btotal\b/i];
  for (const r of rotulos) {
    const m = t.match(r); if (!m) continue;
    const v = t.slice(m.index + m[0].length, m.index + m[0].length + 120).match(VAL);
    if (v) { valor = dinheiro_(v[1]); break; }
  }
  // Vencimentos (quadro Fatura / Duplicatas)
  const vencimentos = [];
  const fat = t.search(/fatura|duplicata/i);
  if (fat >= 0) {
    const trecho = t.slice(fat, fat + 600), re = /(\d{2}\/\d{2}\/\d{4})(?:\D{0,40}?(\d{1,3}(?:\.\d{3})*,\d{2}))?/g;
    let m;
    while ((m = re.exec(trecho)) && vencimentos.length < 6) vencimentos.push({ data: m[1], valor: m[2] ? dinheiro_(m[2]) : '' });
  }
  return { forn: forn, cnpj: cnpj, valor: valor, vencimentos: vencimentos, lido: t.length > 30 };
}

function cnpjAprendidos_() {
  const sh = planilha_().getSheetByName(CNPJ_ABA);
  const m = {};
  if (sh) linhas_(sh, 2).forEach(r => { if (r[0] && r[1]) m[String(r[0]).replace(/\D/g, '')] = String(r[1]); });
  return m;
}

// Chamado ao registrar um recebimento com nota: guarda CNPJ → fornecedor (a pessoa confirmou o fornecedor).
function aprenderCnpj_(cnpj, forn) {
  cnpj = String(cnpj || '').replace(/\D/g, '');
  if (cnpj.length !== 14 || !forn) return;
  const sh = aba_(planilha_(), CNPJ_ABA, CNPJ_CAB);
  const rows = linhas_(sh, 2);
  const i = rows.findIndex(r => String(r[0]).replace(/\D/g, '') === cnpj);
  if (i >= 0) { if (String(rows[i][1]) !== forn) sh.getRange(i + 2, 2, 1, 2).setValues([[forn, new Date()]]); return; }
  sh.appendRow(["'" + cnpj, forn, new Date()]);
}
