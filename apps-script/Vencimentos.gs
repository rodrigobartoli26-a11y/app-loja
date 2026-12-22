/**
 * Vencimentos das notas → Contas a pagar (planilha "Lançamentos pendentes – meu Crepe", aba "Contas à Pagar").
 * O Recebimento lê o vencimento da nota (Fatura/Duplicatas). Em Entregas, a Gestão confere/corrige e toca em
 * (SUB CATEGORIA fica em branco: uma nota mistura categorias; Claude preenche ao lançar a nota item a item.)
 * Confirmar: só então entra (coluna L da aba Recebimentos marca o que já foi; em Contas a pagar a coluna I "Nota a lançar" continua para o lançamento da nota). Revisão do Rodrigo. Sem duplicar (ORIGEM = "App Recebimento <id> p<n>").
 */
const LANC_ID = '1xHAAL4Y6EAopSuq313raN-hwhj9RleFiPhErrTYn0jg';
const VENC_FEITO = ['Vencimento lançado', 'Sem boleto'];
// Categoria sugerida por fornecedor (a última usada em Contas à Pagar vale mais que esta lista).
const CATEG_FORN = { 'Mateus': 'INSUMOS GERAIS', 'Assaí': 'INSUMOS GERAIS', 'Atacadão': 'INSUMOS GERAIS', 'RR': 'PROTEÍNAS',
  'Caixamix': 'EMBALAGENS', 'Caixa Mix': 'EMBALAGENS', 'Eco Frutas': 'HORTIFRUTI', 'Ricco': 'HORTIFRUTI', 'Irineu Citrus': 'HORTIFRUTI',
  'Mar Doce': 'BEBIDAS', 'Dona da Fruta': 'BEBIDAS', 'Cantinho Doce': 'INSUMOS GERAIS', 'Scala': 'LATICÍNIOS' };

function vencData_(t) { const m = String(t).match(/(\d{2})\/(\d{2})\/(\d{2,4})/); if (!m) return ''; return (m[3].length === 2 ? '20' + m[3] : m[3]) + '-' + m[2] + '-' + m[1]; }

function dadosVencimentos_() {
  const ss = planilha_(), sh = ss.getSheetByName(REC_ABA);
  const lanc = SpreadsheetApp.openById(LANC_ID), cp = lanc.getSheetByName('Contas à Pagar');
  const categorias = lanc.getSheetByName('Listas').getRange('A7:A60').getValues().map(r => String(r[0]).trim()).filter(Boolean);
  const ultimaCat = {};
  if (cp.getLastRow() > 1) cp.getRange(2, 4, cp.getLastRow() - 1, 2).getValues().forEach(r => { if (r[0] && r[1]) ultimaCat[String(r[0]).toLowerCase()] = r[1]; });
  const catDe = forn => { const f = String(forn).toLowerCase(); let c = '';
    Object.keys(ultimaCat).forEach(k => { if (k.indexOf(f) === 0) c = ultimaCat[k]; }); return c || CATEG_FORN[forn] || ''; };
  const lista = [];
  if (sh && sh.getLastRow() > 1) {
    const lim = new Date(Date.now() - 60 * 864e5);
    sh.getRange(2, 1, sh.getLastRow() - 1, 12).getValues().forEach(r => {
      if (r[3] !== 'Com nota' || r[8] === 'Desfeito' || VENC_FEITO.indexOf(String(r[11])) >= 0 || !(r[1] instanceof Date) || r[1] < lim) return;
      const venc = String(r[9] || '').split(';').map(p => p.trim()).filter(Boolean).map(p => {
        const v = p.match(/R\$\s*([\d.]+,\d{2})/); return { data: vencData_(p), valor: v ? Number(v[1].replace(/\./g, '').replace(',', '.')) : '' };
      }).filter(v => v.data);
      lista.push({ id: r[0], data: hoje_(ss, r[1]), forn: r[4], valor: Number(r[5]) || '', venc: venc, categoria: catDe(r[4]), arquivos: String(r[7] || '').split('\n')[0] });
    });
  }
  return { ok: true, itens: lista.reverse(), categorias: categorias };
}

// d = { rec: id do recebimento, parcelas: [{data:'yyyy-mm-dd', valor}], categoria, semBoleto }
function confirmarVencimento_(id, d) {
  const ss = planilha_(), sh = ss.getSheetByName(REC_ABA); if (!sh) return { ok: false, erro: 'Sem recebimentos.' };
  const linhas = linhas_(sh, 10), k = linhas.findIndex(r => r[0] === d.rec);
  if (k < 0) return { ok: false, erro: 'Recebimento não encontrado.' };
  const r = linhas[k];
  if (sh.getRange('L1').getValue() === '') sh.getRange('L1').setValue('Contas a pagar');
  if (d.semBoleto) { sh.getRange(k + 2, 12).setValue('Sem boleto'); return { ok: true }; }
  const cp = SpreadsheetApp.openById(LANC_ID).getSheetByName('Contas à Pagar');
  const origens = cp.getLastRow() > 1 ? cp.getRange(2, 9, cp.getLastRow() - 1, 1).getValues().map(x => String(x[0])) : [];
  const parc = (d.parcelas || []).filter(p => p.data && Number(p.valor) > 0);
  parc.forEach((p, i) => {
    const origem = 'App Recebimento ' + d.rec + ' p' + (i + 1);
    if (origens.indexOf(origem) >= 0) return;
    const desc = r[4] + ' – nota recebida em ' + Utilities.formatDate(r[1], ss.getSpreadsheetTimeZone(), 'dd/MM') + (parc.length > 1 ? ' (parcela ' + (i + 1) + '/' + parc.length + ')' : '');
    const lin = cp.getLastRow() + 1;
    cp.getRange(lin, 1, 1, 10).setValues([['SDI', r[1], new Date(p.data + 'T12:00:00'), desc, '', Number(p.valor), '', '', origem, '']]);
    // STATUS (H) é fórmula na planilha? Copia a da linha de cima.
    const f = cp.getRange(lin - 1, 8).getFormulaR1C1(); if (f) cp.getRange(lin, 8).setFormulaR1C1(f);
    cp.getRange(lin - 1, 1, 1, 10).copyTo(cp.getRange(lin, 1, 1, 10), SpreadsheetApp.CopyPasteType.PASTE_FORMAT, false);
  });
  sh.getRange(k + 2, 12).setValue('Vencimento lançado');
  return { ok: true, lancadas: parc.length };
}
