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
// CNPJ da própria loja (destinatário): nunca é o fornecedor.
const CNPJ_LOJA = ['59715481000164'];
const CNPJ_SEMENTE = { '45902690000102': 'caixa' };
const RAZAO_SEMENTE = { 'M D V DE ARAUJO': 'eco frutas', 'MDV DE ARAUJO': 'eco frutas', 'CANTINHO DISTRIBUIDORA': 'cantinho' };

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
    // Texto lido pelo Google: abre o Doc temporário (serviço Documentos; autorizar uma vez com autorizarLeitura).
    texto = DocumentApp.openById(doc.id).getBody().getText();
  } finally {
    try { DriveApp.getFileById(doc.id).setTrashed(true); } catch (e) { /* fica na pasta, sem problema */ }
  }
  return Object.assign({ ok: true }, analisarNota_(texto, dadosRecebimento_().fornecedores));
}

// Separado para poder testar sem o Google.
function analisarNota_(texto, fornecedores) {
  const t = String(texto || ''), norm = normal_(t);
  const cnpjs = (t.match(/\d{2}\.?\d{3}\.?\d{3}\s?\/?\s?\d{4}\s?-?\s?\d{2}/g) || []).map(c => c.replace(/\D/g, '')).filter(c => c.length === 14 && CNPJ_LOJA.indexOf(c) < 0);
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
  // Valor total: maior valor logo depois de um rótulo de total; senão o maior valor da nota.
  const VALG = /(\d{1,3}(?:\.\d{3})*,\d{2})/g;
  const valores = trecho => (trecho.match(VALG) || []).map(dinheiro_);
  let valor = '';
  const rotulos = [/total\s+da\s+nota/ig, /valor\s+a\s+pagar/ig, /total\s+a\s+pagar/ig, /valor\s+total/ig];
  for (const r of rotulos) {
    let m, achou = [];
    while ((m = r.exec(t))) achou = achou.concat(valores(t.slice(m.index, m.index + 160)));
    if (achou.length) { valor = Math.max.apply(null, achou); break; }
  }
  if (!valor) { const todos = valores(t); if (todos.length) valor = Math.max.apply(null, todos); }
  if (!(valor > 0)) valor = '';
  // Vencimentos: datas depois da emissão (até ~400 dias), com o valor logo em seguida quando houver.
  const dt = s => { const p = s.split('/'); return new Date(Number(p[2]), Number(p[1]) - 1, Number(p[0])); };
  const em = t.match(/emiss[aã]o\D{0,40}?(\d{2}\/\d{2}\/\d{4})/i);
  const base = em ? dt(em[1]) : new Date();
  const vencimentos = [], vistos = {};
  if (/fatura|duplicata|venc/i.test(t)) {
    const re = /(\d{2}\/\d{2}\/\d{4})(?:\D{0,40}?(\d{1,3}(?:\.\d{3})*,\d{2}))?/g;
    let m;
    while ((m = re.exec(t)) && vencimentos.length < 6) {
      const d = dt(m[1]), dias = (d - base) / 864e5;
      if (dias >= 1 && dias <= 400 && !vistos[m[1]]) { vistos[m[1]] = 1; vencimentos.push({ data: m[1], valor: m[2] ? dinheiro_(m[2]) : '' }); }
    }
  }
  // Nº da nota e folha (para não contar a mesma folha duas vezes) e linhas de produto.
  const num = t.match(/N[°ºo]\.?\s*:?\s*(\d{3}\.\d{3}\.\d{3}|\d{4,9})/i);
  const fol = t.match(/FOLHA\s*:?\s*(\d+)\s*\/\s*(\d+)/i);
  return { forn: forn, cnpj: cnpj, valor: valor, vencimentos: vencimentos, lido: t.length > 30,
    numero: num ? num[1].replace(/\D/g, '').replace(/^0+/, '') : '', folha: fol ? fol[1] + '/' + fol[2] : '',
    linhas: linhasProduto_(t) };
}

// Linhas de produto: "quantidade + unidade" (ex.: 50,0000 UN; 2 CX) ligada à descrição mais próxima acima (ou na mesma linha).
const UNID = 'UN|UND|UNID|CX|CXA|PC|PCT|PT|PAC|KG|FD|FDO|DZ|LT|L|GL|GF|SC|BD|BDJ|FR|RL|BL|BJ|SAC|PCTE';
const CABECALHO = /\b(CST|CFOP|QTD|QUANT|VLR|VALOR|UNIT|ICMS|IPI|PIS|COFINS|NCM|PRODUTO|SERVI[CÇ]O|C[OÓ]DIGO|DESCRI|TOTAL|BASE|AL[IÍ]Q|CBS|IBS|PESO|FRETE|CNPJ|INSCRI|DANFE|FOLHA|SERIE|S[EÉ]RIE|CHAVE|PROTOCOLO|ENDERE|MUNIC|BAIRRO|DATA|HORA|FATURA|DUPLICATA|VENC|TRANSPORT|RAZ[AÃ]O|ESP[EÉ]CIE|MARCA|NUMERA|INFORMA|RESERVADO|DADOS|DESTINAT|EMITENTE|NATUREZA|CONSULTA|DESCONTO|SEGURO|DESPESAS|OUTRAS)\b/i;
function linhasProduto_(texto) {
  const L = String(texto || '').split(/\r?\n/).map(x => x.trim()).filter(Boolean);
  // Quantidade: "50,0000 UN" / "10 UN" (com espaço; "1KG" grudado é peso da descrição) ou "CX 2 89,90" (unidade antes).
  const reQU = new RegExp('(?:^|\\s)(\\d{1,5}(?:\\.\\d{3})*(?:,\\d{1,4})?)\\s+(' + UNID + ')\\b', 'gi');
  const reUQ = new RegExp('\\b(' + UNID + ')\\s+(\\d{1,5}(?:,\\d{1,4})?)\\s+\\d', 'i');
  const desc = x => /[A-Za-zÀ-ú]{3,}/.test(x) && !CABECALHO.test(x) && (x.match(/[A-Za-zÀ-ú]/g) || []).length >= 4;
  const limpa = x => x.replace(/^\d{5,}\s+/, '').replace(/\s+\d{4}\.\d{2}\.\d{2}.*$/, '').replace(/\s+\d{3,}\/\d{3,}.*$/, '').replace(/\s+/g, ' ').trim();
  const usadas = {}, out = [];
  L.forEach((x, i) => {
    if (CABECALHO.test(x) && !/\d+,\d{4}/.test(x)) return; // linha de cabeçalho (ex.: PESO BRUTO 12,000 KG)
    let m, ult = null;
    reQU.lastIndex = 0;
    while ((m = reQU.exec(x))) if (/,/.test(m[1]) || !/^[1-7]\d{3}$/.test(m[1])) ult = { idx: m.index, q: m[1], un: m[2] }; // 4 dígitos 5102 = CFOP
    const u = x.match(reUQ);
    if (u && (!ult || !/,/.test(ult.q))) ult = { idx: u.index, q: u[2], un: u[1] };
    if (!ult) return;
    const q = /,/.test(ult.q) ? Number(ult.q.replace(/\./g, '').replace(',', '.')) : Number(ult.q.replace(/\./g, ''));
    if (!(q > 0) || q > 100000) return;
    let d = '';
    const antes = limpa(x.slice(0, ult.idx));
    if (desc(antes)) { d = antes; usadas[i] = 1; }
    for (let k = i - 1; !d && k >= Math.max(0, i - 5); k--) if (!usadas[k] && desc(L[k]) && !reQU.test(L[k])) { d = limpa(L[k]); usadas[k] = 1; }
    reQU.lastIndex = 0;
    if (d) out.push({ t: d.slice(0, 120), qtd: q, un: ult.un.toUpperCase() });
  });
  return out.slice(0, 80);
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

// Rodar UMA vez no editor do Apps Script (▶ Executar) e clicar em Permitir: libera a leitura do texto das notas.
function autorizarLeitura() {
  const d = DocumentApp.create('teste de autorização (pode apagar)');
  DriveApp.getFileById(d.getId()).setTrashed(true);
  Logger.log('Leitura de notas autorizada.');
}
