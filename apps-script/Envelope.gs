/**
 * Dinheiro guardado dos fechamentos (o "envelope" da franquia; aqui o depósito é por boletos): quanto está guardado e quando é hora de depositar.
 * Só a Gestão vê (pedido do Rodrigo em 24/12). Só leitura: guardado = envelopes desde ENV_INICIO, menos os depósitos, tudo na aba Extratos da planilha "Gestão do mês":
 *  - Tipo "Envelope": lançado à mão ou pelo app. O fechamento feito no app vale na hora, mesmo antes de a Conferência levar a linha para lá.
 *    Lançado à mão, o número do lacre vai na coluna Detalhe ("Lacre 0012345"). No app ele vem da aba Fechamentos de caixa.
 *  - Tipo "Depósito": lançado quando aparece no extrato do banco. É ele que tira o aviso; ninguém marca nada no app.
 */
const ENV_CADA = 1000;
const ENV_INICIO = '2026-12-01'; // o último depósito foi em 01/12, com o dinheiro de novembro; o que entrou desde então está guardado (Rodrigo, 24/12)

// { guardado, depositado, desde, depositos: os últimos 5, do mais novo para o mais antigo, abertos: envelopes ainda guardados }
// abertos: do mais antigo para o mais novo, { d, v, lacre, de, espera }. espera: em dúvida, a Gestão ainda não marcou "Conferido"; só depois entra na lista para depositar. Cada depósito cobre primeiro os mais antigos; de = valor inteiro do que só foi coberto em parte. A soma dá sempre o guardado.
function envelopes_(ss) {
  const hoje = hoje_(ss), fech = ccFechamentos_(ss, ENV_INICIO, hoje), por = {}, lac = {}, esp = {}, dep = [], g = SpreadsheetApp.openById(GS_ID), ex = g.getSheetByName('Extratos'), n = gsLivre_(ex, 4) - 4;
  if (n > 0) ex.getRange(4, 1, n, CC_E_N).getValues().forEach(r => {
    const d = gsIso_(g, r[0]), v = Number(r[4]) || 0; if (!d || d < ENV_INICIO || d > hoje) return;
    if (r[1] === 'Envelope' && r[8] !== GS_APP) { por[d] = v; lac[d] = lacreLimpo_((String(r[2]).match(/lacre[\s:nº°.]*([\w-]{4,20})/i) || [])[1]); } // a linha do app é cópia do fechamento, que é lido abaixo
    if (r[1] === 'Depósito' && v > 0) dep.push({ d: d, v: rsCent_(v), quem: String(r[2]) });
  });
  Object.keys(fech).forEach(d => { por[d] = Number(fech[d][23]) || 0; lac[d] = lacreLimpo_(fech[d][FECH_LACRE]); esp[d] = !!envEspera_(fech[d]); });
  const soma = l => l.reduce((s, v) => s + v, 0), depositado = rsCent_(soma(dep.map(x => x.v)));
  let resta = Math.round(depositado * 100); const abertos = [];
  Object.keys(por).sort().forEach(d => {
    const c = Math.round(por[d] * 100), usa = Math.min(resta, c); if (c <= 0) return; resta -= usa;
    if (c > usa) abertos.push({ d: d, v: (c - usa) / 100, lacre: lac[d] || '', de: usa ? c / 100 : 0, espera: !!esp[d] });
  });
  return { abertos: abertos, guardado: rsCent_(Math.max(0, soma(Object.keys(por).map(d => por[d])) - depositado)), depositado: depositado, desde: ENV_INICIO,
    depositos: dep.sort((a, b) => b.d.localeCompare(a.d)).slice(0, 5) };
}
// Avisa ao completar R$ 1.000 e de novo a cada R$ 1.000. "Estou ciente" vale só para esse degrau; um depósito recomeça a conta.
function avisosEnvelope_(ss) {
  const e = envelopes_(ss), degrau = Math.floor(e.guardado / ENV_CADA + 1e-9); if (degrau < 1) return [];
  return [{ tipo: 'critico', icone: '$', titulo: 'É hora de depositar o dinheiro guardado', sub: 'R$ ' + e.guardado.toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+,)/g, '.') + ' guardados em ' + e.abertos.length + (e.abertos.length === 1 ? ' envelope' : ' envelopes'), gestao: true, dono: true, envelope: e.guardado, abertos: e.abertos,
    ciente: [ciChave_('envelope', [degrau, e.depositado.toFixed(2)])] }];
}
