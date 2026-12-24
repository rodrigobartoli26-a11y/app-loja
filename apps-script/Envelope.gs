/**
 * Dinheiro guardado dos fechamentos (o "envelope" da franquia; aqui o depósito é por boletos): quanto está guardado e quando é hora de depositar.
 * Só a Gestão vê (pedido do Rodrigo em 24/12). Só leitura: guardado = envelopes desde ENV_INICIO, menos os depósitos, tudo na aba Extratos da planilha "Gestão do mês":
 *  - Tipo "Envelope": lançado à mão ou pelo app. O fechamento feito no app vale na hora, mesmo antes de a Conferência levar a linha para lá.
 *  - Tipo "Depósito": lançado quando aparece no extrato do banco. É ele que tira o aviso; ninguém marca nada no app.
 */
const ENV_CADA = 1000;
const ENV_INICIO = '2026-12-01'; // o último depósito foi em 01/12, com o dinheiro de novembro; o que entrou desde então está guardado (Rodrigo, 24/12)

// { guardado, depositado, desde, depositos: os últimos 5, do mais novo para o mais antigo }
function envelopes_(ss) {
  const hoje = hoje_(ss), fech = ccFechamentos_(ss, ENV_INICIO, hoje), por = {}, dep = [], g = SpreadsheetApp.openById(GS_ID), ex = g.getSheetByName('Extratos'), n = gsLivre_(ex, 4) - 4;
  if (n > 0) ex.getRange(4, 1, n, CC_E_N).getValues().forEach(r => {
    const d = gsIso_(g, r[0]), v = Number(r[4]) || 0; if (!d || d < ENV_INICIO || d > hoje) return;
    if (r[1] === 'Envelope' && r[8] !== GS_APP) por[d] = v; // a linha do app é cópia do fechamento, que é lido abaixo
    if (r[1] === 'Depósito' && v > 0) dep.push({ d: d, v: rsCent_(v), quem: String(r[2]) });
  });
  Object.keys(fech).forEach(d => { por[d] = Number(fech[d][23]) || 0; });
  const soma = l => l.reduce((s, v) => s + v, 0), depositado = rsCent_(soma(dep.map(x => x.v)));
  return { guardado: rsCent_(Math.max(0, soma(Object.keys(por).map(d => por[d])) - depositado)), depositado: depositado, desde: ENV_INICIO,
    depositos: dep.sort((a, b) => b.d.localeCompare(a.d)).slice(0, 5) };
}
// Avisa ao completar R$ 1.000 e de novo a cada R$ 1.000. "Estou ciente" vale só para esse degrau; um depósito recomeça a conta.
function avisosEnvelope_(ss) {
  const e = envelopes_(ss), degrau = Math.floor(e.guardado / ENV_CADA + 1e-9); if (degrau < 1) return [];
  return [{ tipo: 'critico', icone: '$', titulo: 'É hora de depositar o dinheiro guardado', sub: 'R$ ' + e.guardado.toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+,)/g, '.') + ' guardados', gestao: true, dono: true, envelope: e.guardado,
    ciente: [ciChave_('envelope', [degrau, e.depositado.toFixed(2)])] }];
}
