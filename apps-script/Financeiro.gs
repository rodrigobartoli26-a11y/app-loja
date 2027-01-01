/**
 * Financeiro › Contas a pagar. Só a Gestão (Rodrigo), sempre com a entrada pelo PIN conferida aqui no servidor.
 * Lê e grava só na planilha "Lançamentos pendentes – meu Crepe" (aba "Contas à Pagar"). A planilha da franquia (.xlsm) não é tocada.
 *  - Pago: preenche DATA PGTO (G) e "COMO FOI PAGO" (K). Quando os bancos estiverem ligados, o robô preenche os mesmos campos.
 *  - Não autorizado: a linha sai de "Contas à Pagar" e vai para a aba "Não autorizadas" (dá para voltar).
 *  - Contas fixas (aluguel, royalties…): Fixas.gs.
 *  - Incluir conta: linha nova com ORIGEM "App manual <id>".
 */
const CP_COLS = 11, CP_NA_ABA = 'Não autorizadas', CP_MANUAL = 'App manual ';

/* ---------- Tudo que o app lê: só com a entrada pelo PIN ---------- */
// d = { token, que, data }
const avisosPara_ = p => avisos_(p).filter(a => a.ir === 'embalagens' && !podeEmbalagens_(p) ? false : a.semDono ? p.papel !== 'Gestão' : a.soEquipe ? p.papel === 'Equipe' : a.dono ? p.papel === 'Gestão' : a.gestao ? p.papel === 'Gestão' || p.papel === 'Supervisora' : true);
function lerComPin_(d) {
  const p = pessoaDoToken_(d.token), papel = p ? p.papel : '';
  if (d.que === 'avisos') {
    return { ok: true, semPin: !p, avisos: !p ? [] : avisosPara_(p) };
  }
  const quem = { foto: ['Gestão'], financeiro: ['Gestão'], vendas: ['Gestão'], resultado: ['Gestão'], relatorio: ['Gestão'], caixa: ['Gestão'], conciliacao: ['Gestão'], ajustes: ['Gestão'], equipe: ['Gestão'], boletos: ['Gestão'], rotina: ['Gestão'], recados: ['Gestão'], recadoImagem: EQ_PAPEIS, vencimentos: ['Gestão'], historico: ['Gestão', 'Supervisora'], pedido: ['Gestão', 'Supervisora'], embalagens: ['Gestão', 'Supervisora'],
    fechamento: EQ_PAPEIS, pendencias: EQ_PAPEIS, itens: EQ_PAPEIS, dados: EQ_PAPEIS, checklists: EQ_PAPEIS, recebimento: EQ_PAPEIS, contagem: EQ_PAPEIS, entregas: EQ_PAPEIS, limite: EQ_PAPEIS, banco: EQ_PAPEIS }[d.que];
  if (!quem) return { ok: false, erro: 'acao desconhecida' };
  if (quem.indexOf(papel) < 0) return semPin_();
  if (d.que === 'financeiro') return dadosFinanceiro_();
  if (d.que === 'caixa') return dadosCaixa_(); // sempre na hora: muda com cada conta paga
  if (d.que === 'conciliacao') return dadosConciliacao_(); // só abre quando a pessoa toca; grava na planilha, então não fica guardada
  if (d.que === 'boletos') return { ok: true, itens: conferirBoletos_(bolLimpos_(d.itens)) };
  if (d.que === 'pendencias') return listaPendencias_(p);
  if (d.que === 'rotina') return dadosRotina_();
  if (d.que === 'recados') return dadosRecados_();
  if (d.que === 'recadoImagem') return recadoImagem_(p, d.id);
  if (d.que === 'foto') return fotoApp_(d.id); // Fotos.gs
  if (d.que === 'vendas') return guardado_('vendas' + mesPedido_(d.mes, hoje_(planilha_())), () => dadosVendas_(d.mes), r => r.franquia);
  if (d.que === 'ajustes') return lerAjustes_();
  if (d.que === 'equipe') return dadosEquipe_(true);
  const resultado = mes => guardado_('resultado' + mesPedido_(mes, hoje_(planilha_())), () => { const r = dadosResultado_(mes); gravarLimite_(r); return r; }, r => r.franquia);
  if (d.que === 'resultado') return resultado(d.mes);
  if (d.que === 'relatorio') return dadosRelatorio_(d.mes, resultado);
  if (d.que === 'limite') { gravarHorarios_(); resultado(''); return { ok: true }; } // só atualiza as abas que o widget lê; nenhum valor vai para o celular
  if (d.que === 'vencimentos') return dadosVencimentos_();
  if (d.que === 'historico') { // excluir é só da Gestão: a Supervisora não recebe nem os botões nem a lista do que foi excluído
    const h = historico_(d.data); if (papel === 'Gestão') return h;
    h.excluidos = []; if (h.fechamento) delete h.fechamento.del; h.grupos.forEach(g => g.itens.forEach(x => { delete x.del; })); return h;
  }
  if (d.que === 'banco') return dadosBanco_(p);
  if (d.que === 'itens') return dadosItens_();
  if (d.que === 'dados') return dadosApp2_();
  if (d.que === 'checklists') return checklistsHoje_();
  if (d.que === 'recebimento') return dadosRecebimento_();
  if (d.que === 'contagem') return dadosContagem_();
  if (d.que === 'pedido') return dadosPedido_();
  if (d.que === 'embalagens') return podeEmbalagens_(p) ? dadosEmbalagens_() : { ok: false, erro: 'As embalagens estão só com a Gestão.' };
  if (d.que === 'entregas') { const e = dadosEntregas_(); if (papel === 'Equipe') e.conferir = []; return e; }
  return dadosFechamento_(papel !== 'Equipe' && ISO_.test(String(d.data || '')) ? d.data : '');
}
// Contas demoradas (Vendas, CMV e DRE) ficam prontas por 10 minutos no Google, nunca no celular. O envio que muda essas contas apaga (mudouAlgo_).
// Mudança feita direto na planilha aparece em até 10 minutos. serve(r): só guarda resposta completa.
function guardado_(nome, conta, serve, seg) {
  const cache = CacheService.getScriptCache(), k = ['PRONTO', nome, hoje_(planilha_()), cache.get('MUDOU') || '0'].concat(nome.indexOf('avisos') === 0 ? cache.get('MUDOU_AV') || '0' : []).join('_'), g = cache.get(k);
  if (g) return JSON.parse(g);
  const r = conta();
  try { if (r.ok && serve(r)) cache.put(k, JSON.stringify(r), seg || 600); } catch (e) { /* passou do tamanho: calcula sempre */ }
  return r;
}
// O que cada envio desatualiza. Quem não está nas listas apaga tudo: na dúvida (ou envio novo), deixar fora delas.
// MUDA_NADA: não aparece nos avisos guardados nem em Vendas, CMV e DRE. MUDA_AVISOS: só nos avisos da tela inicial.
const MUDA_NADA = ['descarte', 'ciente', 'contagemImagem', 'caixaSaldo', 'recadoLi'];
const MUDA_AVISOS = ['recadoAdm', 'alertaFeito', 'checklist', 'massas', 'pendencia', 'pendenciaResolvida', 'pendenciaMudar', 'lembreteAdm', 'lembreteFeito', 'deposito', 'hortiEnviado', 'hortiCancelar', 'pedidoSalvar', 'pedidoFeito', 'conta', 'bancoCriar', 'bancoCancelar', 'bancoEnviar', 'bancoOk', 'bancoObs', 'bancoDif'];
function mudouAlgo_(acao) {
  if (MUDA_NADA.indexOf(acao) >= 0) return;
  try { CacheService.getScriptCache().put(MUDA_AVISOS.indexOf(acao) >= 0 ? 'MUDOU_AV' : 'MUDOU', Utilities.getUuid(), 21600); } catch (e) { /* vale até 10 minutos */ }
}
function semPin_() { return { ok: false, sessao: true, erro: 'Entre de novo com o seu PIN.' }; }
function ehDonoToken_(t) { const p = pessoaDoToken_(t); return p && p.papel === 'Gestão' ? p : null; }

/* ---------- Planilha ---------- */
function abaContas_() { const l = SpreadsheetApp.openById(LANC_ID); return { lanc: l, cp: l.getSheetByName('Contas à Pagar') }; }
// Data 'yyyy-mm-dd' como a planilha guarda (meia-noite no fuso dela).
function dataLanc_(lanc, iso) { return Utilities.parseDate(iso, lanc.getSpreadsheetTimeZone(), 'yyyy-MM-dd'); }
const ISO_ = /^\d{4}-\d{2}-\d{2}$/;
// Linhas preenchidas. A fórmula do STATUS já vem pronta até o fim da aba, então getLastRow() não serve para achar a última conta.
function contas_(lanc, sh) {
  const iso = v => v instanceof Date ? Utilities.formatDate(v, lanc.getSpreadsheetTimeZone(), 'yyyy-MM-dd') : '';
  const vistos = {}, out = [];
  linhas_(sh, CP_COLS).forEach((r, i) => {
    if (!String(r[3]).trim() && r[5] === '') return;
    const c = { lin: i + 2, receb: iso(r[1]), venc: iso(r[2]), oque: String(r[3]).trim(), cat: String(r[4]), valor: Math.round((Number(r[5]) || 0) * 100) / 100,
      pago: iso(r[6]), temPgto: r[6] !== '', origem: String(r[8]), como: String(r[10] || '') };
    // Sem ID na planilha: a conta é reconhecida pelo próprio conteúdo, para nunca marcar a linha errada se a ordem mudar.
    const base = [iso(r[1]), c.venc, c.oque, c.valor, c.origem].join('|');
    vistos[base] = (vistos[base] || 0) + 1;
    c.chave = base + '#' + vistos[base];
    out.push(c);
  });
  return out;
}
// Grava uma conta logo depois da última preenchida. vals = colunas A a K; H (status) fica com a fórmula.
function novaConta_(lanc, cp, vals) {
  const l = contas_(lanc, cp), lin = l.length ? l[l.length - 1].lin + 1 : 2;
  cp.getRange(lin, 1, 1, 7).setValues([vals.slice(0, 7)]);
  cp.getRange(lin, 9, 1, 3).setValues([[vals[8] || '', vals[9] || '', vals[10] || '']]);
  if (lin > 2) {
    const f = cp.getRange(lin - 1, 8).getFormulaR1C1(); if (f) cp.getRange(lin, 8).setFormulaR1C1(f);
    cp.getRange(lin - 1, 1, 1, 10).copyTo(cp.getRange(lin, 1, 1, 10), SpreadsheetApp.CopyPasteType.PASTE_FORMAT, false);
  }
}
function abaNaoAut_(lanc) {
  return lanc.getSheetByName(CP_NA_ABA) ? lanc.getSheetByName(CP_NA_ABA)
    : aba_(lanc, CP_NA_ABA, ['UNID', 'RECEBIMENTO', 'VENCIMENTO', 'DETALHADO', 'SUB CATEGORIA', 'VALOR', 'DATA PGTO', 'MARCADO POR', 'ORIGEM (arquivo)', 'NA VERSÃO', 'MARCADO EM']);
}

/* ---------- Tela ---------- */
function dadosFinanceiro_() {
  const x = abaContas_(), ss = planilha_(), todas = contas_(x.lanc, x.cp), hoje = hoje_(ss), na = x.lanc.getSheetByName(CP_NA_ABA);
  const lim = hoje_(ss, new Date(Date.now() - 30 * 864e5));
  const pub = c => ({ chave: c.chave, venc: c.venc, oque: c.oque, valor: c.valor, pago: c.pago, como: c.como, manual: c.origem.indexOf(CP_MANUAL) === 0 });
  const venc = (a, b) => (a.venc || '9999').localeCompare(b.venc || '9999') || b.valor - a.valor;
  let conferir = 0; try { conferir = dadosVencimentos_().itens.length; } catch (e) {}
  let fx = { abertas: [], pagas: [], semValor: [] }, fixasErro = false; try { fx = fixas_(x.lanc, hoje); } catch (e) { console.error(e); fixasErro = true; }
  let c6 = []; try { c6 = pcSugestoes_(x.lanc, hoje, todas.filter(c => !c.temPgto || c.pago).concat(fx.abertas, fx.pagas)); } catch (e) { console.error(e); } // PagamentosC6.gs
  return { ok: true, hoje: hoje, conferir: conferir, c6: c6, fixasErro: fixasErro, semValor: fx.semValor, horti: hxGrupos_(todas, hxSemValor_(ss)),
    abertas: todas.filter(c => !c.temPgto).map(pub).concat(fx.abertas).sort(venc),
    pagas: todas.filter(c => c.pago && c.pago >= lim).map(pub).concat(fx.pagas.filter(c => c.pago >= lim)).sort((a, b) => b.pago.localeCompare(a.pago)),
    naoAut: na ? contas_(x.lanc, na).reverse().slice(0, 30).map(pub) : [] };
}

// d = { token, op: 'pago'|'desfazer'|'naoAutorizada'|'voltar'|'incluir'|'boletos'|'pixHorti'|'valorHorti'|'temperos'|'vencer'|'apagar', chave, data, oque, valor, venc, itens }. Devolve a lista já atualizada.
function contaPagar_(id, d) {
  const eu = ehDonoToken_(d.token); if (!eu) return semPin_();
  const x = abaContas_(), ss = planilha_(), hoje = hoje_(ss);
  const agora = Utilities.formatDate(new Date(), ss.getSpreadsheetTimeZone(), 'dd/MM/yyyy HH:mm');
  const sumiu = { ok: false, mudou: true, erro: 'Essa conta mudou na planilha. Atualizei a lista: tente de novo.' };
  const pronto = () => { SpreadsheetApp.flush(); return dadosFinanceiro_(); };
  if (String(d.chave || '').indexOf('fixa|') === 0) return fixaAcao_(d, eu, x.lanc, hoje, agora) || pronto(); // conta fixa (Fixas.gs)
  if (d.op === 'incluir') {
    const oque = String(d.oque || '').replace(/^[=+\-@\s]+/, '').replace(/\s+/g, ' ').trim().slice(0, 120), valor = Math.round(Number(d.valor) * 100) / 100;
    if (!oque || !(valor > 0) || (d.venc && !ISO_.test(d.venc))) return { ok: false, erro: 'Confira a descrição, o valor e o vencimento.' };
    // Mesmo envio chegando 2x: não duplica.
    if (!contas_(x.lanc, x.cp).some(c => c.origem === CP_MANUAL + id))
      novaConta_(x.lanc, x.cp, ['SDI', dataLanc_(x.lanc, hoje), d.venc ? dataLanc_(x.lanc, d.venc) : '', oque, '', valor, '', '', CP_MANUAL + id, '', '']);
    return pronto();
  }
  if (d.op === 'boletos') { // boletos lidos dos prints do C6 (Boletos.gs)
    const l = bolLimpos_(d.itens); if (!l.length) return { ok: false, erro: 'Escolha pelo menos um boleto.' };
    incluirBoletos_(x, id, l, hoje);
    return pronto();
  }
  if (d.op === 'c6sim' || d.op === 'c6nao') return pcResposta_(x, d, eu, hoje, agora) || pronto(); // pagamento que saiu do C6 (PagamentosC6.gs)
  if (d.op === 'pixHorti') return hxPagar_(x, d, eu, hoje, agora) || pronto(); // várias notas num Pix só (HortiPix.gs)
  if (d.op === 'temperos') return hxTemperos_(ss, x, Object.assign({ dia: hoje }, d)) || pronto(); // nota de temperos do Gabriel que chegou depois
  if (d.op === 'valorHorti') return hxValor_(ss, Object.assign({ dia: hoje }, d)) || pronto(); // valor da entrega que veio sem nota
  if (d.op === 'voltar') {
    const na = abaNaoAut_(x.lanc), c = contas_(x.lanc, na).find(k => k.chave === d.chave); if (!c) return sumiu;
    const r = na.getRange(c.lin, 1, 1, CP_COLS).getValues()[0];
    novaConta_(x.lanc, x.cp, r.slice(0, 7).concat(['', r[8], r[9], '']));
    na.deleteRow(c.lin);
    return pronto();
  }
  const c = contas_(x.lanc, x.cp).find(k => k.chave === d.chave); if (!c) return sumiu;
  if (d.op === 'pago') {
    if (!ISO_.test(d.data || '') || d.data > hoje) return { ok: false, erro: 'A data do pagamento não pode ser depois de hoje.' };
    // d.juntas: outras contas do mesmo fornecedor pagas no mesmo Pix (RR, Gabriel, Mar Doce…). d.comp: comprovante, opcional (HortiPix.gs).
    const todas = contas_(x.lanc, x.cp), l = [c].concat((d.juntas || []).filter(k => k !== d.chave).map(k => todas.find(y => y.chave === k))); if (l.some(y => !y)) return sumiu;
    return pagarContas_(x, l, d, c.oque, (l.length > 1 ? 'Pagamento de ' + l.length + ' contas marcado' : 'Marcado') + ' no app por ' + eu.nome + ' em ' + agora) || pronto();
  }
  if (d.op === 'desfazer') {
    x.cp.getRange(c.lin, 7).setValue(''); x.cp.getRange(c.lin, CP_COLS).setValue('');
    return pronto();
  }
  if (c.temPgto) return sumiu;
  if (d.op === 'vencer') { // mudar o vencimento de uma conta em aberto
    if (!ISO_.test(d.venc || '')) return { ok: false, erro: 'Escolha o novo vencimento.' };
    x.cp.getRange(c.lin, 3).setValue(dataLanc_(x.lanc, d.venc)).setNumberFormat('dd/mm/yyyy');
    return pronto();
  }
  if (d.op === 'naoAutorizada') {
    const na = abaNaoAut_(x.lanc), r = x.cp.getRange(c.lin, 1, 1, CP_COLS).getValues()[0];
    na.appendRow(r.slice(0, 7).concat([eu.nome, r[8], r[9], agora]));
    x.cp.deleteRow(c.lin);
    return pronto();
  }
  if (d.op === 'apagar') { // só conta incluída à mão no app
    if (c.origem.indexOf(CP_MANUAL) !== 0) return { ok: false, erro: 'Só dá para apagar conta incluída à mão.' };
    x.cp.deleteRow(c.lin);
    return pronto();
  }
  return { ok: false, erro: 'acao desconhecida' };
}

// Tela inicial (só Gestão): o que venceu e o que vence hoje.
function avisosContas_(ss) {
  const x = abaContas_(), hoje = hoje_(ss), todas = contas_(x.lanc, x.cp).filter(c => !c.temPgto);
  try { fixasAviso_(x.lanc, hoje).forEach(c => todas.push(c)); } catch (e) { console.error(e); }
  const ab = todas.filter(c => c.venc && c.venc <= hoje);
  if (!ab.length) return [];
  const at = ab.filter(c => c.venc < hoje), hj = ab.length - at.length, t = [];
  if (at.length) t.push(at.length + (at.length === 1 ? ' vencida' : ' vencidas'));
  if (hj) t.push(hj + (hj === 1 ? ' vence hoje' : ' vencem hoje'));
  const total = ab.reduce((s, c) => s + c.valor, 0).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+,)/g, '.');
  return [{ tipo: 'critico', icone: '$', titulo: 'Contas a pagar: ' + t.join(' e '), sub: 'total R$ ' + total, ir: 'financeiro', gestao: true, dono: true,
    contas: ab.sort((a, b) => a.venc.localeCompare(b.venc) || b.valor - a.valor).map(c => ({ oque: c.oque, valor: c.valor, venc: c.venc, fixa: !!c.fixa })), hoje: hoje }]; // a lista abre ali mesmo; nunca fica guardada no celular (dono)
}
