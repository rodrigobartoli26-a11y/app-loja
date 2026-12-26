/**
 * Financeiro › Contas fixas (aluguel, royalties, impostos…), dentro de Contas a pagar.
 * A lista vem da aba "Contas à Pagar" da CÓPIA de consulta da franquia, linhas 7 a 26. A planilha oficial (.xlsm) não é tocada.
 *  - Cada conta vence uma vez por mês. O mês pago fica na aba "Fixas pagas" de "Lançamentos pendentes": a cópia só guarda a última data,
 *    e sem esse registro a conta não paga de um mês sumiria quando o mês virasse.
 *  - Pago no mesmo mês do vencimento: preenche também DATA PGTO (I) na cópia, para ela mostrar PAGO. Fora do mês, não: marcaria o mês errado.
 *  - Mudar o valor: grava em VALOR (H) da cópia. Nunca grava por cima de fórmula.
 */
const FX_ABA = 'Fixas pagas', FX_CAB = ['MÊS', 'CONTA', 'VENCIMENTO', 'VALOR', 'DATA PGTO', 'COMO FOI PAGO'];
const FX_INICIO = '2026-12', FX_LINHA = 7, FX_N = 20, FX_ADIANTE = 10, FX_CACHE = 'FIXAS_AVISO2';

function fxMes_(m, n) { const t = (+m.slice(0, 4)) * 12 + (+m.slice(5, 7)) - 1 + n; return Math.floor(t / 12) + '-' + ('0' + (t % 12 + 1)).slice(-2); }
function fxVenc_(m, dia) { const u = new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7), 0)).getUTCDate(); return m + '-' + ('0' + Math.min(dia, u)).slice(-2); }
function fxNome_(t) { return String(t).replace(/\s+/g, ' ').trim(); }

// Linhas da cópia: [{ lin, nome, dia, valor, pgto }]
function fxLinhas_(f) {
  const tz = f.getSpreadsheetTimeZone(), sh = f.getSheetByName('Contas à Pagar');
  return sh.getRange(FX_LINHA, 4, FX_N, 6).getValues().map((r, i) => ({ lin: FX_LINHA + i, fixo: rsMaiu_(r[0]) === 'FIXO', dia: Number(r[1]), nome: fxNome_(r[2]), // D Recebimento, E Dia, F Detalhado, H Valor, I Data pgto
    valor: Math.round((Number(r[4]) || 0) * 100) / 100, pgto: r[5] instanceof Date ? Utilities.formatDate(r[5], tz, 'yyyy-MM-dd') : '' })).filter(c => c.fixo && c.nome && c.dia >= 1 && c.dia <= 31);
}
// Pagamentos registrados: [{ lin, mes, nome, valor, pago, como }]
function fxPagos_(lanc) {
  const sh = lanc.getSheetByName(FX_ABA), tz = lanc.getSpreadsheetTimeZone(); if (!sh) return [];
  return linhas_(sh, FX_CAB.length).map((r, i) => ({ lin: i + 2, mes: r[0] instanceof Date ? Utilities.formatDate(r[0], tz, 'yyyy-MM') : String(r[0]).trim(), nome: fxNome_(r[1]), valor: Number(r[3]) || 0,
    pago: r[4] instanceof Date ? Utilities.formatDate(r[4], tz, 'yyyy-MM-dd') : '', como: String(r[5] || '') })).filter(p => p.nome && p.mes);
}
// { abertas, pagas, semValor }, no mesmo formato das outras contas, com fixa: true. Do 1º mês do controle até os próximos dias.
function fixas_(lanc, hoje, adiante) { // adiante: dias à frente (Fluxo de caixa); todas = também as sem valor, com o mês
  const contas = fxLinhas_(SpreadsheetApp.openById(FRANQ_ID)), pagos = fxPagos_(lanc), mes = hoje.slice(0, 7), out = { abertas: [], pagas: [], semValor: [], todas: [] };
  const ate = new Date(Date.parse(hoje + 'T12:00:00Z') + (adiante || FX_ADIANTE) * 864e5).toISOString().slice(0, 10);
  contas.forEach(c => {
    for (let m = FX_INICIO; m <= ate.slice(0, 7) || m <= mes; m = fxMes_(m, 1)) {
      const venc = fxVenc_(m, c.dia); if (m > mes && venc > ate) continue;
      const reg = pagos.find(p => p.mes === m && p.nome === c.nome), naCopia = c.pgto.slice(0, 7) === m;
      const x = { chave: 'fixa|' + m + '|' + c.nome, fixa: true, venc: venc, oque: c.nome, valor: reg && reg.valor ? reg.valor : c.valor, pago: reg ? reg.pago : naCopia ? c.pgto : '', como: reg ? reg.como : '', manual: false };
      out.todas.push({ mes: m, oque: c.nome, venc: venc, valor: x.valor, pago: x.pago });
      if (x.pago) { if (x.valor > 0) out.pagas.push(x); } else if (c.valor > 0) out.abertas.push(x); else if (m === mes) out.semValor.push(x);
    }
  });
  return out;
}

// d = { op: 'pago'|'desfazer'|'valor', chave, data, valor }. Quem pode já foi conferido em contaPagar_.
function fixaAcao_(d, eu, lanc, hoje, agora) {
  const p = String(d.chave).split('|'), mes = p[1], nome = p.slice(2).join('|'), f = SpreadsheetApp.openById(FRANQ_ID), sh = f.getSheetByName('Contas à Pagar');
  const c = fxLinhas_(f).find(x => x.nome === nome), sumiu = { ok: false, mudou: true, erro: 'Essa conta mudou na planilha. Atualizei a lista: tente de novo.' };
  if (!c || !/^\d{4}-\d{2}$/.test(mes)) return sumiu;
  const grava = (col, v, fmt) => { const r = sh.getRange(c.lin, col); if (r.getFormula()) return false; r.setValue(v); if (fmt) r.setNumberFormat(fmt); return true; };
  CacheService.getScriptCache().remove(FX_CACHE);
  if (d.op === 'valor') {
    const v = Math.round(Number(d.valor) * 100) / 100;
    if (!(v >= 0 && v < 1e6)) return { ok: false, erro: 'Confira o valor.' };
    if (grava(8, v)) { try { cxValorFixa_(nome, v); } catch (e) { console.error(e); } return null; }
    return { ok: false, erro: 'Essa célula tem fórmula na planilha. Não mudei nada.' };
  }
  const reg = fxPagos_(lanc).find(x => x.mes === mes && x.nome === nome);
  if (d.op === 'desfazer') {
    if (reg) lanc.getSheetByName(FX_ABA).deleteRow(reg.lin);
    if (c.pgto.slice(0, 7) === mes) grava(9, '');
    return null;
  }
  if (d.op !== 'pago') return { ok: false, erro: 'acao desconhecida' };
  if (!ISO_.test(d.data || '') || d.data > hoje) return { ok: false, erro: 'A data do pagamento não pode ser depois de hoje.' };
  if (reg || c.pgto.slice(0, 7) === mes) return null; // já marcada (reenvio)
  if (!(c.valor > 0)) return { ok: false, erro: 'Coloque o valor antes de marcar como paga.' };
  const comp = guardarComprovante_(d, nome); if (comp.erro) return comp;
  const aba = aba_(lanc, FX_ABA, FX_CAB), anota = (m, pago, como) => {
    const lin = aba.getLastRow() + 1; aba.getRange(lin, 1).setNumberFormat('@');
    aba.getRange(lin, 1, 1, 6).setValues([[m, nome, dataLanc_(lanc, fxVenc_(m, c.dia)), c.valor, dataLanc_(lanc, pago), como]]);
  };
  if (d.data.slice(0, 7) === mes) {
    // A data que estava na cópia vai ser trocada: guarda antes o mês que ela provava estar pago.
    const m0 = c.pgto.slice(0, 7); if (m0 >= FX_INICIO && !fxPagos_(lanc).some(x => x.mes === m0 && x.nome === nome)) anota(m0, c.pgto, 'Já estava paga na cópia da franquia');
    grava(9, Utilities.parseDate(d.data, f.getSpreadsheetTimeZone(), 'yyyy-MM-dd'), 'dd/mm/yyyy');
  }
  anota(mes, d.data, 'Marcado no app por ' + eu.nome + ' em ' + agora + comp.txt);
  return null;
}

// Para o aviso da tela inicial. Guardado por 10 minutos: abrir a cópia da franquia demora.
function fixasAviso_(lanc, hoje) {
  const cache = CacheService.getScriptCache(), g = cache.get(FX_CACHE);
  if (g) { const j = JSON.parse(g); if (j.hoje === hoje) return j.l; }
  const l = fixas_(lanc, hoje).abertas.map(c => ({ venc: c.venc, valor: c.valor, oque: c.oque, fixa: true }));
  cache.put(FX_CACHE, JSON.stringify({ hoje: hoje, l: l }), 600);
  return l;
}
