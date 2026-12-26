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

// Dias para pagar, contados da data da nota (Rodrigo, 26/12). A nota destes entra sozinha em Contas a pagar; em Financeiro dá para mudar o vencimento.
const PRAZO_PAGAR = { 'RR': 7 };
const contaSozinha_ = r => !!hxDe_(r) || PRAZO_PAGAR[r[4]] !== undefined;
// A conta que Claude lançou pela nota traz o número dela: "RR NF 1883 (…)".
const contaTemNf_ = (oque, nf) => String(nf || '').length > 2 && (String(oque).match(/\d+/g) || []).some(n => n.replace(/^0+/, '') === String(nf).replace(/^0+/, ''));
// "15/01/2027 R$ 100,00; …" → [{ data, valor: '' = não lido }]
function vencLidos_(t) {
  return String(t || '').split(';').map(p => p.trim()).filter(Boolean).map(p => {
    const v = p.match(/R\$\s*([\d.]+,\d{2})/); return { data: vencData_(p), valor: v ? Number(v[1].replace(/\./g, '').replace(',', '.')) : '' };
  }).filter(v => v.data);
}
// Nota recebida → Contas a pagar, sem esperar a Gestão. r = linha de Recebimentos; lin = número dela. Devolve true se a nota já está nas contas.
function lancarConta_(ss, sh, r, lin) {
  if (hxDe_(r)) return hxLancar_(ss, sh, r, lin);
  const forn = String(r[4]), prazo = PRAZO_PAGAR[forn], valor = rsCent_(Number(r[5]) || 0);
  if (prazo === undefined || r[3] !== 'Com nota' || !(valor > 0) || r[11]) return false;
  const x = abaContas_(), na = x.lanc.getSheetByName(CP_NA_ABA), dia = hxDia_(ss, r), nf = soNum_(r[17]), origem = 'App Recebimento ' + r[0] + ' p';
  const ja = contas_(x.lanc, x.cp).concat(na ? contas_(x.lanc, na) : []).some(c => c.origem.indexOf(origem) === 0 || (new RegExp('^' + forn + '\\b', 'i').test(c.oque) && (contaTemNf_(c.oque, nf) || (c.valor === valor && c.receb === dia))));
  if (!ja) {
    // Vencimento escrito na nota vale, se fizer sentido (depois da nota e com a soma certa). Senão, o prazo combinado.
    const lidos = vencLidos_(r[9]).map((v, i, l) => ({ data: v.data, valor: v.valor === '' && l.length === 1 ? valor : Number(v.valor) || 0 }));
    const serve = lidos.length && lidos.every(v => v.data > dia && v.data <= vdDia_(dia, 90)) && Math.abs(lidos.reduce((s, v) => s + v.valor, 0) - valor) < 0.02;
    const itens = itensDoTexto_(r[6]).map(i => i.item).join(', ').slice(0, 90);
    (serve ? lidos : [{ data: vdDia_(dia, prazo), valor: valor }]).forEach((p, i, l) => novaConta_(x.lanc, x.cp, ['SDI', dataLanc_(x.lanc, dia), dataLanc_(x.lanc, p.data),
      forn + (nf ? ' NF ' + nf + ', ' : ' – ') + 'nota de ' + dia.slice(8, 10) + '/' + dia.slice(5, 7) + (itens ? ' (' + itens + ')' : '') + (l.length > 1 ? ' parcela ' + (i + 1) + '/' + l.length : ''), '', p.valor, '', '', origem + (i + 1), '', '']));
  }
  sh.getRange(lin, 12).setValue('Vencimento lançado');
  return true;
}

function vencData_(t) { const m = String(t).match(/(\d{2})\/(\d{2})\/(\d{2,4})/); if (!m) return ''; return (m[3].length === 2 ? '20' + m[3] : m[3]) + '-' + m[2] + '-' + m[1]; }

function dadosVencimentos_() {
  const ss = planilha_(), sh = ss.getSheetByName(REC_ABA);
  const x = abaContas_(), lanc = x.lanc, cp = x.cp, jaTem = contas_(lanc, cp);
  const categorias = lanc.getSheetByName('Listas').getRange('A7:A60').getValues().map(r => String(r[0]).trim()).filter(Boolean);
  const ultimaCat = {};
  jaTem.forEach(c => { if (c.oque && c.cat) ultimaCat[c.oque.toLowerCase()] = c.cat; });
  const catDe = forn => { const f = String(forn).toLowerCase(); let c = '';
    Object.keys(ultimaCat).forEach(k => { if (k.indexOf(f) === 0) c = ultimaCat[k]; }); return c || CATEG_FORN[forn] || ''; };
  const lista = [];
  if (sh && sh.getLastRow() > 1) {
    const lim = new Date(Date.now() - 60 * 864e5);
    linhas_(sh, REC_CAB.length).forEach(r => {
      if (r[3] !== 'Com nota' || r[8] === 'Desfeito' || VENC_FEITO.indexOf(String(r[11])) >= 0 || !(r[1] instanceof Date) || r[1] < lim) return;
      if (hxDe_(r) && !(Number(r[5]) > 0) && !String(r[9]).trim()) return; // só falta o valor: aparece no aviso do Pix
      const venc = vencLidos_(r[9]), prazo = PRAZO_PAGAR[r[4]], sugere = !venc.length && prazo !== undefined;
      if (sugere) venc.push({ data: vdDia_(hxDia_(ss, r), prazo), valor: '' });
      lista.push({ id: r[0], data: hoje_(ss, r[1]), forn: r[4], valor: Number(r[5]) || '', venc: venc, prazo: sugere ? prazo : null, categoria: catDe(r[4]), arquivos: String(r[7] || '').split('\n')[0] });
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
  cabRec_(sh);
  if (d.semBoleto) { sh.getRange(k + 2, 12).setValue('Sem boleto'); return { ok: true }; }
  const x = abaContas_(), na = x.lanc.getSheetByName(CP_NA_ABA);
  const origens = contas_(x.lanc, x.cp).concat(na ? contas_(x.lanc, na) : []).map(c => c.origem);
  const parc = (d.parcelas || []).filter(p => ISO_.test(p.data || '') && Number(p.valor) > 0);
  parc.forEach((p, i) => {
    const origem = 'App Recebimento ' + d.rec + ' p' + (i + 1);
    if (origens.indexOf(origem) >= 0) return;
    const desc = r[4] + ' – nota recebida em ' + Utilities.formatDate(r[1], ss.getSpreadsheetTimeZone(), 'dd/MM') + (parc.length > 1 ? ' (parcela ' + (i + 1) + '/' + parc.length + ')' : '');
    novaConta_(x.lanc, x.cp, ['SDI', dataLanc_(x.lanc, hoje_(ss, r[1])), dataLanc_(x.lanc, p.data), desc, '', Number(p.valor), '', '', origem, '', '']);
  });
  sh.getRange(k + 2, 12).setValue('Vencimento lançado');
  return { ok: true, lancadas: parc.length };
}
