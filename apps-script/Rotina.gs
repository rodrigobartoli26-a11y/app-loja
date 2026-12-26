/**
 * Minha rotina (só a Gestão; Rodrigo, 26/12): o que ele precisa fazer e que nenhum aviso do app já cobra. Não tem cadastro próprio:
 * são os lembretes "Só Gestão" da aba "Lembretes" (Pendencias.gs), com frequência, próxima data, onde abrir e detalhe. O ✓ é o mesmo lembreteFeito_.
 * Pendências, rotinas do quiosque, contas e notas NÃO entram aqui (pedido dele, 26/12): já estão nos avisos da tela inicial.
 * O widget lê a aba "Lembretes" (A a H): mudou coluna aqui, mudar lá.
 */
function dadosRotina_() {
  return { ok: true, hoje: hoje_(planilha_()), itens: lembretes_(true).filter(l => l.soGestao).map(l => ({ id: l.id, oque: l.oque, freq: l.freq, proxima: l.proxima, ultima: l.ultima, abrir: rtAbrir_(l.abrir), nota: l.nota })) };
}
// Só tela do app ou endereço https; qualquer outra coisa escrita na planilha não vira link.
function rtAbrir_(t) { return /^(#[a-z]+|https:\/\/[^\s"'<>]+)$/.test(t) ? t : ''; }
// Tela inicial: uma linha só com o que chegou na data.
function avisosRotina_(ss) {
  const hoje = hoje_(ss), l = lembretes_().filter(x => x.soGestao && x.proxima <= hoje), at = l.filter(x => x.proxima < hoje).length; if (!l.length) return [];
  return [{ rotina: true, tipo: at ? 'critico' : '', icone: '✓', titulo: 'Minha rotina: ' + [at ? at + (at === 1 ? ' atrasado' : ' atrasados') : '', l.length > at ? l.length - at + ' para hoje' : ''].filter(Boolean).join(' e '), sub: l.map(x => x.oque).join(', '), ir: 'rotina', gestao: true, dono: true }];
}
