/**
 * Financeiro › Conferência (só a Gestão, com PIN): Degust x fechamento x extratos (Getnet, C6, iFood) x banco, e onde estão as diferenças.
 * Quem calcula é a planilha "Gestão do mês": aba Conciliação (uma linha por dia e forma), Extratos (envelopes, depósitos, repasses, vales, saldos) e Conferência (resumo do mês). O app só mostra.
 * O que o app leva para ela, com "app" na coluna Origem:
 *  - Conciliação: Degust e fechamento (Fechamentos de caixa; sem ele, só o valor das Movimentações da cópia da franquia) e o que caiu no banco (líquido VALIDADO das Movimentações).
 *  - Extratos: o envelope de cada fechamento. Os depósitos são lançados à mão, pelo extrato (Envelope.gs só lê).
 * Linha sem "app" foi conferida à mão: o app só completa o "Caiu no banco" que estiver vazio. O valor dos extratos (coluna E) é sempre preenchido à mão.
 * Célula vazia = falta o dado, nunca diferença. As fórmulas são copiadas da linha 4: não apagar essa linha.
 */
const CC_N = 14, CC_E_N = 9; // colunas até Origem: Conciliação A:N, Extratos A:I
const CC_FORMAS = [['Dinheiro', 'din', [10], [15]], ['Pix', 'pix', [11], [16]], ['Crédito', 'cred', [8], [13]], ['Débito', 'deb', [9, 12], [14, 17]], ['iFood', 'ifood', [], [21]]]; // nome, forma, colunas do sistema e do real no FECH_CAB (débito junta o vale)

// { '2026-12-23': linha do fechamento }. Mais de um no dia: vale o último.
function ccFechamentos_(ss, ini, hoje) {
  const sh = abaFech_(ss), m = {};
  if (sh) linhas_(sh, FECH_CAB.length).forEach(r => { const d = r[0] instanceof Date ? hoje_(ss, r[0]) : String(r[0]); if (ISO_.test(d) && d >= ini && d <= hoje) m[d] = r; });
  return m;
}
const ccSoma_ = (r, cols) => { const l = cols.map(c => r[c]).filter(v => typeof v === 'number'); return l.length ? rsCent_(l.reduce((s, v) => s + v, 0)) : ''; };
const ccMuda_ = (a, b) => a === '' || b === '' ? a !== b : Math.abs(Number(a) - b) > 0.005;

function ccGravar_(g, ss, hoje, mes) {
  const ini = mes + '-01', fim = gsFimMes_(mes), sh = g.getSheetByName('Conciliação'), livre = gsLivre_(sh, 4); if (livre <= 4) throw new Error('A linha 4 da aba Conciliação foi apagada');
  let fr = null; try { fr = frLer_(hoje, [mes]); } catch (e) { console.error(e); }
  const fech = ccFechamentos_(ss, ini, hoje), v = vendasDias_(ss, hoje, ini, fim, fr).dias.filter(x => vdTotal_(x) > 0), liq = fr && fr.mes[mes] ? fr.mes[mes].liq : {}, por = {}, novas = [];
  sh.getRange(4, 1, livre - 4, CC_N).getValues().forEach((r, i) => { const d = gsIso_(g, r[0]); if (d) por[d + '|' + r[1]] = { lin: i + 4, r: r }; });
  v.forEach(x => CC_FORMAS.forEach(f => {
    const r = fech[x.d], caiu = f[1] === 'din' || f[1] === 'ifood' ? '' : (liq[x.d] || {})[f[1]] || '', ja = por[x.d + '|' + f[0]];
    const certo = r ? [ccSoma_(r, f[2]), ccSoma_(r, f[3])] : ['', x[f[1]] === undefined ? '' : x[f[1]]];
    if (!ja) return novas.push([dataLanc_(g, x.d), f[0], certo[0], certo[1], '', caiu]);
    if (ja.r[13] === GS_APP) certo.forEach((n, k) => { if (ccMuda_(ja.r[2 + k], n)) sh.getRange(ja.lin, 3 + k).setValue(n); });
    if (caiu !== '' && (ja.r[5] === '' || ja.r[13] === GS_APP && ccMuda_(ja.r[5], caiu))) sh.getRange(ja.lin, 6).setValue(caiu);
  }));
  if (novas.length) {
    const n = novas.length; if (livre + n > sh.getMaxRows()) sh.insertRowsAfter(sh.getMaxRows(), n + 200);
    sh.getRange(livre, 1, n, 6).setValues(novas); sh.getRange(livre, CC_N, n, 1).setValues(novas.map(() => [GS_APP]));
    [[7, 6], [15, 5]].forEach(c => sh.getRange(4, c[0], 1, c[1]).copyTo(sh.getRange(livre, c[0], n, c[1]), SpreadsheetApp.CopyPasteType.PASTE_FORMULA, false));
  }
  // Envelopes. Um por dia; o que foi escrito à mão vale.
  const ex = g.getSheetByName('Extratos'), le = gsLivre_(ex, 4), tem = {}; if (le <= 4) throw new Error('A linha 4 da aba Extratos foi apagada');
  ex.getRange(4, 1, le - 4, CC_E_N).getValues().forEach((r, i) => { if (r[1] === 'Envelope') tem[gsIso_(g, r[0])] = { lin: i + 4, v: r[4], app: r[8] === GS_APP }; });
  const env = {}; Object.keys(fech).forEach(d => { const n = Number(fech[d][23]) || 0; if (n > 0) env[d] = rsCent_(n); });
  const falta = Object.keys(env).filter(d => !tem[d]).sort();
  Object.keys(env).forEach(d => { if (tem[d] && tem[d].app && ccMuda_(tem[d].v, env[d])) ex.getRange(tem[d].lin, 5).setValue(env[d]); });
  if (falta.length) {
    ex.getRange(le, 1, falta.length, 5).setValues(falta.map(d => [dataLanc_(g, d), 'Envelope', '', '', env[d]])); ex.getRange(le, CC_E_N, falta.length, 1).setValues(falta.map(() => [GS_APP]));
    ex.getRange(4, 6, 1, 2).copyTo(ex.getRange(le, 6, falta.length, 2), SpreadsheetApp.CopyPasteType.PASTE_FORMULA, false);
  }
  // Caixa excluído ou corrigido sem envelope: sai o que o app criou. Sem a cópia da franquia não dá para saber dos dias, então não apaga.
  const apaga = (aba, l) => l.sort((a, b) => b - a).forEach(n => { if (n > 4) aba.deleteRow(n); }); // de baixo para cima
  apaga(ex, Object.keys(tem).filter(d => tem[d].app && d >= ini && d <= fim && !env[d]).map(d => tem[d].lin));
  if (!fr) return;
  const venda = {}; v.forEach(x => { venda[x.d] = 1; });
  apaga(sh, Object.keys(por).filter(k => por[k].r[13] === GS_APP && k.slice(0, 10) >= ini && k.slice(0, 10) <= fim && !venda[k.slice(0, 10)]).map(k => por[k].lin));
}

function dadosConciliacao_() {
  const ss = planilha_(), hoje = hoje_(ss), g = SpreadsheetApp.openById(GS_ID), mes = gsIso_(g, gsRegras_(g)('Mês do DRE').v).slice(0, 7); if (!mes) throw new Error('Falta o mês na aba Regras');
  const out = { ok: true, hoje: hoje, mes: mes, erroGravar: false }, lock = LockService.getUserLock(); // a mesma trava de Gestao.gs: dois pedidos juntos criariam linhas repetidas
  if (lock.tryLock(8000)) try { ccGravar_(g, ss, hoje, mes); } catch (e) { console.error(e); out.erroGravar = true; } finally { SpreadsheetApp.flush(); lock.releaseLock(); } else out.erroGravar = true;
  const n = v => { if (v === '') return null; if (typeof v !== 'number') throw new Error('A conferência da Gestão do mês está com erro de cálculo'); return rsCent_(v); };
  const t = v => { v = String(v); if (/^#(REF|N\/A|VALUE|ERROR|NAME|DIV|NUM)/.test(v)) throw new Error('A conferência da Gestão do mês está com erro de cálculo'); return v; };
  const cf = g.getSheetByName('Conferência'), sh = g.getSheetByName('Conciliação'), ex = g.getSheetByName('Extratos'), ler = (aba, cols) => { const q = gsLivre_(aba, 4) - 4; return q > 0 ? aba.getRange(4, 1, q, cols).getValues() : []; };
  out.resumo = cf.getRange('A4:J9').getValues().map(r => ({ n: t(r[0]), degust: n(r[1]), fech: n(r[2]), ext: n(r[3]), dCaixa: n(r[4]), dExt: n(r[5]), caiu: n(r[6]), dBanco: n(r[7]), semDado: Number(r[9]) || 0 }));
  const d = cf.getRange('B12:B14').getValues().map(r => n(r[0])); out.dinheiro = { envelopes: d[0], depositos: d[1], falta: d[2] };
  try { out.envelope = envelopes_(ss); lbGravarBaixas_(ss, out.envelope.lotes); lbExtratos_(ss); } catch (e) { console.error(e); } // Envelope.gs
  try { out.ligacoes = ligacoes_(g); } catch (e) { console.error(e); } // Ligacoes.gs
  out.linhas = ler(sh, 18).map(r => ({ d: gsIso_(g, r[0]), f: t(r[1]), degust: n(r[2]), fech: n(r[3]), ext: n(r[4]), caiu: n(r[5]), dCaixa: n(r[6]), dExt: n(r[7]), dBanco: n(r[9]), s: t(r[10]), onde: t(r[11]), obs: t(r[12]), total: n(r[14]), motivo: t(r[15]), eExt: r[16] === 'dif', eBanco: r[17] === 'dif' }))
    .filter(r => r.d.slice(0, 7) === mes).sort((a, b) => a.d.localeCompare(b.d));
  // Do mês, e o que ficou aberto de antes.
  out.extratos = ler(ex, 8).map(r => ({ d: gsIso_(g, r[0]), t: t(r[1]), det: t(r[2]), esp: n(r[3]), real: n(r[4]), dif: n(r[5]), s: t(r[6]), obs: t(r[7]) }))
    .filter(r => r.d && r.t !== 'Envelope' && (r.d.slice(0, 7) >= mes || ['Diferença', 'Falta dado'].indexOf(r.s) >= 0)).sort((a, b) => a.d.localeCompare(b.d));
  return out;
}
