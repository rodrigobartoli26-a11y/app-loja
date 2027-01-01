// Prioridade sugerida pelo texto da pendência (Rodrigo, 31/12): o que atrapalha a produção, o funcionamento da loja ou o atendimento vem primeiro.
// "Urgente" nunca é automático: só quando a pessoa escolhe (manda e-mail). Este arquivo é IGUAL em js/prioridade.js e apps-script/Prioridade.gs (testes/pendencias.js confere).
const PRIO_NIVEIS = ['Urgente', 'Alta', 'Média', 'Baixa'];
const PRIO_ALTA = [
  ['a produção', /crepeira|chapa|fogao|\bgas\b|forno|micro-? ?ondas|geladeira|freezer|refrigera|liquidificador|batedeira|balanca|triturador|espremedor|maquina|cafeteira|exaustor|\bmassas?\b|insumo|ingrediente|torneira|\bpia\b|\bagua\b/],
  ['o funcionamento da loja', /energia|\bluz\b|disjuntor|tomada|curto|choque|fumaca|incendio|vazamento|vazando|pingando|esgoto|entup|gordura|\bratos?\b|barata|praga|internet|wi-?fi|sistema|computador|impressora|cadeado|\bportas?\b|\blona\b|vidro|alarme|ar.condicionado/],
  ['o atendimento', /maquininha|getnet|ifood|chamador|cliente|atendimento|cardapio|entrega|balcao|troco|embalage/]
];
const PRIO_BAIXA = /adesivo|pintura|pintar|decora|cachepo|enfeite|estetic|reserva|cartaz/, PRIO_FALHA = /quebr|parou|parad|queim|acabou|falh|\bsem\b|nao (funciona|liga|esquenta|gela|abre|fecha)/;
// { p: nível, por: o que atrapalha, o: ordem dentro do nível }
function prioridadeDoTexto_(oque) {
  const t = String(oque || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const o = PRIO_ALTA.findIndex(x => x[1].test(t));
  if (PRIO_BAIXA.test(t) && !PRIO_FALHA.test(t)) return { p: 'Baixa', por: '', o: 3 };
  return o < 0 ? { p: 'Média', por: '', o: 3 } : { p: 'Alta', por: PRIO_ALTA[o][0], o: o };
}
// x = { oque, prio (escolhida por alguém; vazia = automática), urgente }
function prioridade_(x) { return PRIO_NIVEIS.indexOf(x.prio) >= 0 ? x.prio : x.urgente ? 'Urgente' : prioridadeDoTexto_(x.oque).p; }
// Ordem da lista: nível, depois o que atrapalha (produção, loja, atendimento) e, por fim, a mais antiga.
function prioridadeOrdem_(a, b) {
  const peso = x => PRIO_NIVEIS.indexOf(prioridade_(x)) * 10 + prioridadeDoTexto_(x.oque).o;
  return peso(a) - peso(b) || String(a.aberta).localeCompare(String(b.aberta));
}
