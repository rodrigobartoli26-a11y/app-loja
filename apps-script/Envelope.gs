/**
 * Dinheiro guardado dos fechamentos (o "envelope" da franquia; aqui o depósito é por boletos): quanto está guardado e quando é hora de depositar.
 * Só a Gestão vê (pedido do Rodrigo em 24/12). Só leitura: guardado = envelopes desde ENV_INICIO, menos os depósitos e menos a diferença de depósito já conferido (lbDif_), tudo na aba Extratos da planilha "Gestão do mês":
 *  - Tipo "Envelope": lançado à mão ou pelo app. O fechamento feito no app vale na hora, mesmo antes de a Conferência levar a linha para lá.
 *    Lançado à mão, o número do lacre vai na coluna Detalhe ("Lacre 0012345"). No app ele vem da aba Fechamentos de caixa.
 *  - Tipo "Depósito": lançado quando aparece no extrato do banco. É ele que dá baixa.
 * Quem leva o dinheiro e os comprovantes: DepositoBanco.gs. Envelope que está com alguém (lote) sai da conta do aviso, mas continua em guardado até o extrato.
 */
const ENV_CADA = 1000;
const ENV_INICIO = '2026-12-01'; // o último depósito foi em 01/12, com o dinheiro de novembro; o que entrou desde então está guardado (Rodrigo, 24/12)

// { guardado, depositado, desde, depositos: os últimos 5, do mais novo para o mais antigo, abertos: envelopes ainda guardados }
// abertos: do mais antigo para o mais novo, { d, v, lacre, de, espera, lote }. lote: já está em um depósito bancário que o extrato não mostrou. espera: em dúvida, a Gestão ainda não marcou "Conferido"; só depois entra na lista para depositar. Cada depósito cobre primeiro os envelopes que foram levados naquele dia ou antes (lotes) e, com o que sobrar, os mais antigos; de = valor inteiro do que só foi coberto em parte. A soma dá sempre o guardado.
function envelopes_(ss) {
  const hoje = hoje_(ss), fech = ccFechamentos_(ss, ENV_INICIO, hoje), por = {}, lac = {}, esp = {}, dep = [], g = SpreadsheetApp.openById(GS_ID), ex = g.getSheetByName('Extratos'), n = gsLivre_(ex, 4) - 4;
  if (n > 0) ex.getRange(4, 1, n, CC_E_N).getValues().forEach(r => {
    const d = gsIso_(g, r[0]), v = Number(r[4]) || 0; if (!d || d < ENV_INICIO || d > hoje) return;
    if (r[1] === 'Envelope' && r[8] !== GS_APP) { por[d] = v; lac[d] = lacreLimpo_((String(r[2]).match(/lacre[\s:nº°.]*([\w-]{4,20})/i) || [])[1]); } // a linha do app é cópia do fechamento, que é lido abaixo
    if (r[1] === 'Depósito' && v > 0) dep.push({ d: d, v: rsCent_(v), quem: String(r[2]) });
  });
  Object.keys(fech).forEach(d => { por[d] = Number(fech[d][23]) || 0; lac[d] = lacreLimpo_(fech[d][FECH_LACRE]); esp[d] = !!envEspera_(fech[d]); });
  const soma = l => l.reduce((s, v) => s + v, 0), depositado = rsCent_(soma(dep.map(x => x.v)));
  const cent = {}, falta = {}, lotes = lbLotes_(ss), ext = dep.map(x => ({ d: x.d, c: Math.round(x.v * 100) })).sort((a, b) => a.d.localeCompare(b.d)); let resta = 0, fora = 0; const abertos = [], com = {};
  Object.keys(por).forEach(d => { cent[d] = falta[d] = Math.max(0, Math.round(por[d] * 100)); });
  const paga = (d, c) => { const usa = Math.min(c, falta[d] || 0); if (usa) falta[d] -= usa; return c - usa; };
  lotes.forEach(l => {
    let precisa = Math.round(lbAlvo_(l) * 100), veio = 0, dia = '';
    ext.filter(x => x.d >= lbDesde_(l)).forEach(x => { const usa = Math.min(x.c, precisa); if (!usa) return; x.c -= usa; precisa -= usa; veio += usa; dia = x.d; });
    l.env.forEach(e => { veio = paga(e.d, veio); }); resta += veio;
    // Faltou dinheiro e a Gestão já conferiu: não há o que depositar. Sai da lista, dos envelopes mais novos para os mais antigos.
    let sai = Math.round(lbForaDaLista_(l) * 100); fora += sai; l.env.slice().reverse().forEach(e => { sai = paga(e.d, sai); }); resta += sai;
    if (!precisa && (l.conf || !l.alerta)) l.baixa = dia || l.d; else l.env.forEach(e => { com[e.d] = l.id; });
  });
  resta += soma(ext.map(x => x.c));
  Object.keys(por).sort().forEach(d => {
    resta = paga(d, resta);
    if (falta[d]) abertos.push({ d: d, v: falta[d] / 100, lacre: lac[d] || '', de: falta[d] < cent[d] ? cent[d] / 100 : 0, espera: !!esp[d], lote: com[d] || '' });
  });
  const vivo = l => !l.baixa || lbDif_(l) > 0 && lbDifSit_(l) === 'apurar'; // ainda pede alguma coisa da Gestão
  return { abertos: abertos, guardado: rsCent_(Math.max(0, soma(Object.keys(por).map(d => por[d])) - depositado - fora / 100)), depositado: depositado, desde: ENV_INICIO,
    apurar: rsCent_(soma(lotes.map(l => lbDifSit_(l) === 'apurar' ? lbDif_(l) : 0))), aprovada: rsCent_(soma(lotes.map(l => lbDifSit_(l) === 'aprovada' ? lbDif_(l) : 0))),
    lotes: lotes.filter(vivo).concat(lotes.filter(l => !vivo(l)).slice(-5).reverse()).map(lbPublico_), depositos: dep.sort((a, b) => b.d.localeCompare(a.d)).slice(0, 5) };
}
// Avisa ao completar R$ 1.000 e de novo a cada R$ 1.000. "Estou ciente" vale só para esse degrau; um depósito recomeça a conta.
function avisosEnvelope_(ss) {
  const e = envelopes_(ss), l = e.abertos.filter(x => !x.lote), livre = rsCent_(l.reduce((s, x) => s + x.v, 0)), degrau = Math.floor(livre / ENV_CADA + 1e-9), av = lbAvisos_(e.lotes); if (degrau < 1) return av;
  const levado = l.length < e.abertos.length ? ['com alguém', rsCent_(e.guardado - livre).toFixed(2)] : [];
  return av.concat([{ tipo: 'critico', icone: '$', titulo: 'É hora de depositar o dinheiro guardado', sub: lbReais_(livre) + ' guardados em ' + l.length + (l.length === 1 ? ' envelope' : ' envelopes'), gestao: true, dono: true, envelope: livre, abertos: l,
    ciente: [ciChave_('envelope', [degrau, e.depositado.toFixed(2)].concat(levado))] }]);
}
