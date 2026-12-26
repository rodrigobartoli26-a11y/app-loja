/**
 * Minha rotina (só a Gestão; Rodrigo, 26/12): tudo o que a Gestão precisa fazer, num lugar só. Não tem cadastro próprio:
 *  - itens: os lembretes "Só Gestão" da aba "Lembretes" (Pendencias.gs), com frequência, próxima data, onde abrir e detalhe. O ✓ é o mesmo lembreteFeito_.
 *  - auto: o que o app já sabe (contas, depósito, pendências, entregas…), tirado dos avisos da tela inicial. Some sozinho quando é resolvido.
 * O widget lê a aba "Lembretes" (A a H): mudou coluna aqui, mudar lá.
 */
const RT_DIAS = 7;
// p = pessoa do PIN, já conferida. mudou: acabou de gravar; os avisos guardados ainda são os de antes, então só vão os itens.
function dadosRotina_(p, mudou) {
  const hoje = hoje_(planilha_()), out = { ok: true, hoje: hoje, auto: null,
    itens: lembretes_(true).filter(l => l.soGestao).map(l => ({ id: l.id, oque: l.oque, freq: l.freq, proxima: l.proxima, ultima: l.ultima, abrir: rtAbrir_(l.abrir), nota: l.nota })) };
  if (mudou) return out;
  out.auto = rtAvisos_(avisosPara_(p));
  try { out.auto = out.auto.concat(rtContas_(hoje)); } catch (e) { console.error(e); out.falhou = true; }
  return out;
}
// Só tela do app ou endereço https; qualquer outra coisa escrita na planilha não vira link.
function rtAbrir_(t) { return /^(#[a-z]+|https:\/\/[^\s"'<>]+)$/.test(t) ? t : ''; }
// Dos avisos, só o que pede uma ação da Gestão. Fica de fora o que só informa ("Estou ciente") e o que está na mão de outra pessoa.
function rtAvisos_(av) {
  return av.filter(a => a.gestao && !a.rotina && !a.feito && (!a.ciente || a.abertos) && (!a.banco || a.tipo === 'critico'))
    .map(a => ({ t: a.titulo, sub: a.sub || '', ir: a.ir || 'inicio', hoje: a.tipo === 'critico' || a.icone === 'H', urgente: a.tipo === 'critico' }));
}
// Contas dos próximos 7 dias, sem as de hoje e as vencidas, que já estão nos avisos.
function rtContas_(hoje) {
  const x = abaContas_(), ate = lembSoma_(hoje, { d: RT_DIAS });
  const l = contas_(x.lanc, x.cp).filter(c => !c.temPgto).concat(fixas_(x.lanc, hoje).abertas).filter(c => c.venc > hoje && c.venc <= ate);
  return l.length ? [{ t: l.length + (l.length === 1 ? ' conta vence' : ' contas vencem') + ' nos próximos ' + RT_DIAS + ' dias', sub: lbReais_(l.reduce((s, c) => s + c.valor, 0)), ir: 'financeiro', hoje: false, urgente: false }] : [];
}
// Tela inicial: uma linha só com o que chegou na data.
function avisosRotina_(ss) {
  const hoje = hoje_(ss), l = lembretes_().filter(x => x.soGestao && x.proxima <= hoje), at = l.filter(x => x.proxima < hoje).length; if (!l.length) return [];
  return [{ rotina: true, tipo: at ? 'critico' : '', icone: '✓', titulo: 'Minha rotina: ' + [at ? at + (at === 1 ? ' atrasado' : ' atrasados') : '', l.length > at ? l.length - at + ' para hoje' : ''].filter(Boolean).join(' e '), sub: l.map(x => x.oque).join(', '), ir: 'rotina', gestao: true, dono: true }];
}
