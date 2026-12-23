/**
 * Ajustes do app que mexem na planilha (só a Gestão, com PIN): produtos, fornecedores, metas do CMV e taxas.
 *  - Produtos: Cadastro C (fornecedor), D (mínimo), E (alvo), F (múltiplo), G (entra no pedido) e H (origem do alvo).
 *  - Fornecedores: Cadastro Q (WhatsApp). O prazo de entrega fica nos ajustes do script (Equipe.gs).
 *  - Metas: aba "CMV" da cópia de consulta, coluna C. Taxas: aba "Taxas", coluna B.
 * Nunca escreve por cima de fórmula. A planilha oficial da franquia (.xlsm) não é tocada.
 */
const AJ_FIXOS = ['Interno', 'Eco Frutas', 'Irineu Citrus', 'Ricco']; // massas e hortifruti ficam fora do pedido de propósito (têm tela própria)

function lerAjustes_() {
  const ss = planilha_(), cad = ss.getSheetByName('Cadastro').getRange('A2:Q301').getValues(), n = v => v === '' || !isFinite(v) ? '' : Number(v);
  let metas = []; try { metas = ajMetas_().map(m => ({ c: m.c, p: m.p })); } catch (e) { console.error(e); }
  return { ok: true,
    produtos: cad.filter(r => r[0]).map(r => ({ item: String(r[0]), un: String(r[1]), forn: String(r[2]), min: n(r[3]), alvo: n(r[4]), mult: n(r[5]), pede: String(r[6]) !== 'Não', fixo: AJ_FIXOS.indexOf(String(r[2])) >= 0 })),
    fornecedores: cad.filter(r => r[10]).map(r => ({ nome: String(r[10]), zap: String(r[16]) })),
    metas: metas, taxas: ajTaxas_(ss).map(t => ({ nome: t.nome, p: t.p })) };
}
function ajMetas_() {
  const sh = SpreadsheetApp.openById(FRANQ_ID).getSheetByName('CMV');
  return sh.getRange('B11:C20').getValues().map((r, k) => ({ c: String(r[0]).trim(), p: Number(r[1]) || 0, cel: () => sh.getRange(11 + k, 3) })).filter(m => m.c);
}
function ajTaxas_(ss) {
  const sh = ss.getSheetByName('Taxas'); if (!sh) return [];
  return linhas_(sh, 2).map((r, k) => ({ nome: String(r[0]).trim(), p: Number(r[1]) || 0, cel: () => sh.getRange(k + 2, 2) })).filter(t => VD_TAXAS[t.nome.toLowerCase()]);
}

// d = { token, op: 'produto' | 'fornecedor' | 'metas' | 'taxas', ... }. Devolve a lista nova.
function ajusteAdm_(d) {
  if (!ehDonoToken_(d.token)) return semPin_();
  const ss = planilha_(), cad = ss.getSheetByName('Cadastro'), erro = t => ({ ok: false, erro: t });
  // Confere todas as células antes de gravar a primeira: ou muda tudo, ou nada.
  const gravar = l => {
    if (l.some(x => x[0].getFormula())) return erro('Essa célula tem fórmula na planilha. Não mudei nada.');
    l.forEach(x => x[0].setValue(x[1])); SpreadsheetApp.flush(); return lerAjustes_();
  };
  if (d.op === 'produto') {
    const v = cad.getRange('A2:G301').getValues(), k = v.findIndex(r => r[0] && String(r[0]) === String(d.item)); if (k < 0) return erro('Não achei esse produto no Cadastro.');
    const r = v[k], lin = k + 2, ok = (x, min) => typeof x === 'number' && isFinite(x) && x >= min && x <= 100000;
    if (!ok(d.min, 0) || !ok(d.alvo, 0) || !ok(d.mult, 0.001)) return erro('Confira os números.');
    if (d.alvo < d.min) return erro('O alvo não pode ser menor que o mínimo.');
    const forns = cad.getRange('K2:K61').getValues().map(x => String(x[0])).filter(String); if (forns.indexOf(d.forn) < 0) return erro('Escolha um fornecedor da lista.');
    const fixo = AJ_FIXOS.indexOf(String(r[2])) >= 0; if (fixo !== (AJ_FIXOS.indexOf(d.forn) >= 0)) return erro('Hortifruti e massas não trocam para fornecedor comum, nem o contrário.');
    const m = [], por = (col, novo, velho) => { if (novo !== velho) m.push([cad.getRange(lin, col), novo]); };
    por(3, d.forn, String(r[2])); por(4, d.min, r[3]); por(5, d.alvo, r[4]); por(6, d.mult, r[5]);
    if (!fixo) por(7, d.pede ? 'Sim' : 'Não', String(r[6]));
    if (d.alvo !== r[4]) m.push([cad.getRange(lin, 8), 'ajustado no app em ' + Utilities.formatDate(new Date(), ss.getSpreadsheetTimeZone(), 'dd/MM/yyyy')]);
    return gravar(m);
  }
  if (d.op === 'fornecedor') {
    const v = cad.getRange('K2:Q61').getValues(), k = v.findIndex(r => r[0] && String(r[0]) === String(d.nome)); if (k < 0) return erro('Não achei esse fornecedor no Cadastro.');
    const z = String(d.zap || '').replace(/\D/g, ''); if (z && (z.length < 10 || z.length > 11)) return erro('O WhatsApp precisa do DDD e do número.');
    if (!(Number(d.prazo) >= 0 && Number(d.prazo) <= 120)) return erro('O prazo é de 0 a 120 dias.');
    const novo = z ? z.slice(0, 2) + ' ' + z.slice(2) : '', velho = String(v[k][6]);
    const res = gravar(novo.replace(/\D/g, '') === velho.replace(/\D/g, '') ? [] : [[cad.getRange(k + 2, 17), novo]]);
    if (res.ok) { const p = {}; p[String(d.nome)] = Math.round(Number(d.prazo)); salvarAjustes_({ prazos: Object.assign({}, ajustes_().prazos, p) }); res.ajustes = ajustes_(); }
    return res;
  }
  if (d.op === 'metas' || d.op === 'taxas') {
    const lista = d.op === 'metas' ? ajMetas_() : ajTaxas_(ss), m = [];
    for (const x of d.lista || []) {
      const a = lista.find(y => (y.c || y.nome) === x.nome), p = Number(x.p);
      if (!a || !(p >= 0 && p < 1)) return erro('Confira a porcentagem de ' + x.nome + '.');
      if (Math.abs(a.p - p) > 1e-9) m.push([a.cel(), p]);
    }
    const r = gravar(m); if (d.op === 'metas') frMudou_(); // as metas ficam na cópia da franquia
    return r;
  }
  return erro('acao desconhecida');
}
