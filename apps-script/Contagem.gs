/* ===================== CONTAGEM SEMANAL (tela do app) =====================
 * Itens: Cadastro (sem os do Rodrigo, os escondidos do pedido, hortifruti e massas), na ordem dos locais.
 * "Esperado" = última contagem (aba Contagem) − baixas + entradas (aba Baixas) desde a data da contagem (Consumo!B4).
 * Gravar: usa processarContagem_ do Código.gs (mesmo caminho do app antigo: Contagem, Histórico, Pedido, e-mail).
 */
function dadosContagem_() {
  const ss = planilha_();
  const cad = ss.getSheetByName('Cadastro');
  const linhas = cad.getRange('A2:J301').getValues().filter(r => r[0]);
  const fora = {};
  cad.getRange('K2:L61').getValues().forEach(r => { if (r[0] && r[1] === 'Não') fora[r[0]] = 1; });
  const LOC = typeof LOCAL !== 'undefined' ? LOCAL : {}, DIC = typeof DICA !== 'undefined' ? DICA : {};
  const ORD = (typeof LOCAIS_ORDEM !== 'undefined' ? LOCAIS_ORDEM : []).concat(['Outros']);
  const naoHortiMassa = r => HORTI_FORN.indexOf(String(r[2])) < 0 && LOC[r[0]] !== 'Hortifruti' && !(String(r[2]) === 'Interno' && /^Massa/i.test(r[0]));
  const entraContagem = r => r[9] !== 'Rodrigo' && r[6] !== 'Não' && !fora[r[2]] && naoHortiMassa(r);
  const mapa = (r, i) => ({ item: String(r[0]), un: String(r[1] || ''), local: LOC[r[0]] || 'Outros', i: i,
      dica: DIC[r[0]] || (/c\/ ?\d+/i.test(r[0]) ? 'Conte PACOTES (' + r[0].match(/c\/ ?\d+/i)[0] + '), não unidades soltas' : '') });
  // Buscar no depósito: TODOS os itens (inclui embalagens e o que o Rodrigo conta), menos hortifruti e massas.
  // Se existir a aba "Lista do quiosque" (Local | Item | Mínimo no quiosque), o depósito mostra só esses itens,
  // na ordem da aba e agrupados pelo Local (como a lista de papel). Os outros itens do Cadastro só aparecem na busca.
  let itensDeposito, outrosDeposito = [];
  const lq = ss.getSheetByName('Lista do quiosque');
  if (lq && lq.getLastRow() > 1) {
    const un = {}; linhas.forEach(r => { un[String(r[0])] = String(r[1] || ''); });
    const vistos = {};
    itensDeposito = lq.getRange(2, 1, lq.getLastRow() - 1, 3).getValues().filter(r => String(r[1]).trim() && String(r[0]).trim())
      .map(r => { const it = String(r[1]).trim(); vistos[it] = 1;
        return { item: it, un: un[it] || '', local: String(r[0]).trim(), min: r[2] === '' ? null : Number(r[2]) }; });
    outrosDeposito = linhas.filter(r => !vistos[String(r[0])]).map(r => ({ item: String(r[0]), un: String(r[1] || ''), local: 'Outros itens' }));
  } else {
    itensDeposito = linhas.filter(naoHortiMassa).map(mapa)
      .sort((a, b) => (ORD.indexOf(a.local) - ORD.indexOf(b.local)) || (a.i - b.i)).map(x => { delete x.i; return x; });
  }
  const itens = linhas.filter(entraContagem)
    .map((r, i) => ({ item: String(r[0]), un: String(r[1] || ''), local: LOC[r[0]] || 'Outros', i: i,
      dica: DIC[r[0]] || (/c\/ ?\d+/i.test(r[0]) ? 'Conte PACOTES (' + r[0].match(/c\/ ?\d+/i)[0] + '), não unidades soltas' : '') }))
    .sort((a, b) => (ORD.indexOf(a.local) - ORD.indexOf(b.local)) || (a.i - b.i));

  // Esperado
  const ult = {};
  const col = ss.getSheetByName('Contagem');
  if (col) col.getRange('A2:E400').getValues().forEach(r => { if (r[1] !== '' && r[3] !== '') ult[r[1]] = Number(r[3]) || 0; });
  const desde = ss.getSheetByName('Consumo').getRange('B4').getValue();
  const mov = {};
  if (desde instanceof Date) linhas_(ss.getSheetByName('Baixas'), 5).forEach(r => {
    if (!(r[0] instanceof Date) || r[0] < desde) return;
    const q = Number(r[3]) || 0;
    if (r[4] === 'Entrada') mov[r[2]] = (mov[r[2]] || 0) + q;
    else if (r[4] === 'Baixa') mov[r[2]] = (mov[r[2]] || 0) - q;
  });
  itens.forEach(it => {
    if (ult[it.item] === undefined) { it.esperado = null; return; }
    it.esperado = Math.max(0, Math.round((ult[it.item] + (mov[it.item] || 0)) * 100) / 100);
    delete it.i;
  });
  return { ok: true, itens: itens, itensDeposito: itensDeposito, outrosDeposito: outrosDeposito, desde: desde instanceof Date ? desde.toISOString() : '',
    locaisDica: typeof LOCAL_DICA !== 'undefined' ? LOCAL_DICA : {} };
}

// dados = { quem, quando, valores: { item: qtd } }
function gravarContagem_(id, d) {
  const props = PropertiesService.getScriptProperties();
  if (props.getProperty('CONT_' + id)) return { ok: true, repetido: true };
  if (typeof processarContagem_ !== 'function') return { ok: false, erro: 'Falta o processarContagem_ no Código.gs' };
  const nv = { 'Quem está contando?': [d.quem || ''] };
  Object.keys(d.valores || {}).forEach(k => { nv[k] = [String(d.valores[k])]; });
  processarContagem_(planilha_(), nv);
  props.setProperty('CONT_' + id, '1');
  const q = new Date(d.quando || Date.now()); // guardada sem internet: vale a hora em que contou
  props.setProperty('CONT_ULTIMA', JSON.stringify({ id: String(id), quando: (isNaN(q) ? new Date() : q).getTime(), quem: String(d.quem || ''), n: Object.keys(d.valores || {}).length }));
  return { ok: true };
}
// Aviso da Gestão: a contagem semanal foi feita. Fica por 3 dias ou até tocar em "Estou ciente"; contagem nova traz outro aviso.
const CONT_AVISO_DIAS = 3;
function avisosContagem_(ss) {
  const c = JSON.parse(PropertiesService.getScriptProperties().getProperty('CONT_ULTIMA') || 'null');
  if (!c || Date.now() - c.quando > CONT_AVISO_DIAS * 864e5) return [];
  return [{ icone: 'C', titulo: 'Contagem semanal feita' + (c.quem ? ' por ' + c.quem : ''), sub: Utilities.formatDate(new Date(c.quando), ss.getSpreadsheetTimeZone(), "dd/MM 'às' HH:mm") + ', ' + c.n + (c.n === 1 ? ' item' : ' itens') + '. Já dá para fazer o pedido.',
    ir: 'pedido', gestao: true, ciente: [ciChave_('contagem', [c.id])] }];
}
