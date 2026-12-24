/**
 * Dinheiro guardado dos fechamentos (o "envelope" da franquia; aqui o depósito é por boletos): quanto está guardado e quando é hora de depositar (só a Gestão, pedido do Rodrigo em 24/12).
 * Guardado = envelopes desde ENV_INICIO, menos os depósitos. Tudo na aba Extratos da planilha "Gestão do mês", a mesma que a Conferência usa:
 *  - Tipo "Envelope": lançado à mão ou pelo app. O fechamento feito no app vale na hora, mesmo antes de a Conferência levar a linha para lá.
 *  - Tipo "Depósito": lançado à mão pelo extrato, ou "app" quando a Gestão marca "Já depositei". Um depósito pode ser marcado em partes (vários boletos).
 * Ao lançar um depósito pelo extrato, conferir se já não foi marcado no app, para não descontar duas vezes.
 */
const ENV_CADA = 1000, ENV_MARCA = 'Marcado no app por ';
const ENV_INICIO = '2026-12-01'; // o último depósito foi em 01/12, com o dinheiro de novembro; o que entrou desde então está guardado (Rodrigo, 24/12)

// { guardado, desde, depositos: os últimos 5, do mais novo para o mais antigo (id só nos marcados no app) }
function envelopes_(ss) {
  const hoje = hoje_(ss), fech = ccFechamentos_(ss, ENV_INICIO, hoje), por = {}, dep = [], g = SpreadsheetApp.openById(GS_ID), ex = g.getSheetByName('Extratos'), n = gsLivre_(ex, 4) - 4;
  if (n > 0) ex.getRange(4, 1, n, CC_E_N).getValues().forEach((r, i) => {
    const d = gsIso_(g, r[0]), v = Number(r[4]) || 0; if (!d || d < ENV_INICIO || d > hoje) return;
    if (r[1] === 'Envelope' && r[8] !== GS_APP) por[d] = v; // a linha do app é cópia do fechamento, que é lido abaixo
    if (r[1] === 'Depósito' && v > 0) { const m = r[8] === GS_APP ? String(r[7]).split(' · ') : []; dep.push({ lin: i + 4, d: d, v: rsCent_(v), quem: m[0] || String(r[2]), id: m[1] || '' }); }
  });
  Object.keys(fech).forEach(d => { por[d] = Number(fech[d][23]) || 0; });
  const soma = l => l.reduce((s, v) => s + v, 0), depositado = rsCent_(soma(dep.map(x => x.v)));
  return { guardado: rsCent_(Math.max(0, soma(Object.keys(por).map(d => por[d])) - depositado)), depositado: depositado, desde: ENV_INICIO,
    depositos: dep.sort((a, b) => b.d.localeCompare(a.d) || b.lin - a.lin) };
}
const envTela_ = e => Object.assign({}, e, { depositos: e.depositos.slice(0, 5).map(x => ({ id: x.id, d: x.d, v: x.v, quem: x.quem })) });
// Avisa ao completar R$ 1.000 e de novo a cada R$ 1.000. "Estou ciente" vale só para esse degrau; um depósito recomeça a conta.
function avisosEnvelope_(ss) {
  const e = envelopes_(ss), degrau = Math.floor(e.guardado / ENV_CADA + 1e-9); if (degrau < 1) return [];
  return [{ tipo: 'critico', icone: '$', titulo: 'É hora de depositar o dinheiro guardado', sub: envRs_(e.guardado) + ' guardados', gestao: true, dono: true, envelope: e.guardado,
    ciente: [ciChave_('envelope', [degrau, e.depositado.toFixed(2)])] }];
}
const envRs_ = v => 'R$ ' + v.toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+,)/g, '.');
// d = { token, valor } para marcar, ou { token, excluir: id } para tirar uma marcação errada (só as feitas no app).
function envelopeDepositado_(id, d) {
  const p = ehDonoToken_(d.token); if (!p) return semPin_();
  if (!d.excluir && !id) return { ok: false, erro: 'Falta o código do envio. Tente de novo.' };
  const ss = planilha_(), lock = LockService.getUserLock(); // a trava de quem grava na Gestão do mês
  if (!lock.tryLock(8000)) return { ok: false, erro: 'A planilha está ocupada. Tente de novo.' };
  try {
    const e = envelopes_(ss), g = SpreadsheetApp.openById(GS_ID), ex = g.getSheetByName('Extratos'), x = e.depositos.find(y => y.id && y.id === String(d.excluir || id));
    if (d.excluir) { if (x && x.lin > 4) ex.deleteRow(x.lin); }
    else if (!x) {
      const v = rsCent_(Number(d.valor)), le = gsLivre_(ex, 4);
      if (!(v > 0)) return { ok: false, erro: 'Confira o valor.' };
      if (v > e.guardado + 0.005) return { ok: false, erro: 'O app só tem ' + envRs_(e.guardado) + ' guardados.' };
      if (le <= 4) return { ok: false, erro: 'A linha 4 da aba Extratos foi apagada.' };
      if (le > ex.getMaxRows()) ex.insertRowsAfter(ex.getMaxRows(), 50);
      ex.getRange(le, 1, 1, 5).setValues([[dataLanc_(g, hoje_(ss)), 'Depósito', 'Dinheiro guardado', '', v]]); ex.getRange(le, 8, 1, 2).setValues([[ENV_MARCA + p.nome + ' · ' + id, GS_APP]]);
      ex.getRange(4, 6, 1, 2).copyTo(ex.getRange(le, 6, 1, 2), SpreadsheetApp.CopyPasteType.PASTE_FORMULA, false);
    }
    SpreadsheetApp.flush();
    return { ok: true, repetido: !d.excluir && !!x, envelope: envTela_(envelopes_(ss)) };
  } finally { lock.releaseLock(); }
}
