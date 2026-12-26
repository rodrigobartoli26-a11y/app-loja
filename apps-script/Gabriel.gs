/**
 * Mercadoria que está com o Gabriel: nota do RR ou do Mateus com carne crua, ou com item marcado "Foi para o Gabriel triturar".
 * Fica "aguardando o Gabriel entregar" até o Recebimento do tipo "Carnes do Gabriel". Nada é guardado: sai da própria aba Recebimentos.
 * As quantidades da nota já estão em pacotes prontos (o fator da nota aplica o rendimento), por isso são "cerca de": até 15% a menos fecha a pendência.
 * Pagamento (Rodrigo, 26/12): valor fixo por PRODUÇÃO, qualquer que seja o peso, mais os temperos quando ele manda a nota. O valor fixo fica na planilha, em Consumo!B12.
 * A produção é da remessa de carne: entregue em duas vezes, ou com carne de dois fornecedores, paga uma vez só. O app sugere; quem confirma é a Gestão.
 * Sem prazo fixo (Rodrigo, 26/12): o aviso de cobrar só aparece quando o item está abaixo do mínimo e há mercadoria com ele.
 */
const GAB_FOLGA = 0.15, GAB_OK = 'Gabriel já entregou tudo';

// [{ rec, forn, d, itens: [{ item, qtd, falta }] }], da nota mais antiga para a mais nova.
const comGabriel_ = ss => gabrielConta_(ss).notas;
// { notas, resto: { id da entrega: dia da primeira entrega da mesma produção } }
function gabrielConta_(ss) {
  const sh = ss.getSheetByName(REC_ABA); if (!sh) return { notas: [], resto: {} };
  const cruas = carnesCruas_(ss), linhas = linhas_(sh, REC_CAB.length).filter(r => r[1] instanceof Date && r[8] !== 'Desfeito');
  const notas = linhas.filter(r => r[3] === 'Com nota' && !(/^Nota repetida/.test(String(r[16])) && r[14] !== 'Somado no estoque')).map(r => {
    const obs = String(r[12]).split(' | '), foi = (obs.find(x => x.indexOf(GAB_FOI) === 0) || '').slice(GAB_FOI.length).split('; ');
    return { rec: String(r[0]), forn: String(r[4]), d: hxDia_(ss, r), ok: obs.some(x => x.indexOf(GAB_OK) === 0),
      itens: itensDoTexto_(r[6]).filter(i => i.qtd > 0 && (cruas[i.item] || foi.indexOf(i.item) >= 0)).map(i => ({ item: i.item, qtd: i.qtd, falta: i.qtd, real: i.qtd })) };
  }).filter(n => n.itens.length).sort((a, b) => a.d.localeCompare(b.d));
  const resto = {};
  linhas.filter(r => r[3] === GABRIEL).map(r => ({ rec: String(r[0]), d: hoje_(ss, r[1]), itens: itensDoTexto_(r[6]) })).sort((a, b) => a.d.localeCompare(b.d)).forEach(e => {
    // Continuação: só tem carne de produção que já teve entrega. O resto pequeno (nota já fechada pela folga) também conta.
    const carnes = e.itens.filter(i => cruas[i.item] && i.qtd > 0), de = carnes.map(i => {
      const l = notas.filter(n => n.d <= e.d && n.itens.some(x => x.item === i.item && x.falta > 0));
      const n = l[0] || notas.filter(z => z.toc && z.itens.some(x => x.item === i.item && x.real > 0 && i.qtd <= x.real * 1.5)).pop(); return (n && n.toc) || '';
    });
    if (carnes.length && de.every(Boolean)) resto[e.rec] = de[0];
    e.itens.forEach(i => {
      let q = i.qtd; // a entrega fecha primeiro a nota mais antiga
      notas.forEach(n => n.d <= e.d && n.itens.forEach(x => {
        if (x.item !== i.item || !(x.falta > 0) || !(q > 0)) return;
        const usa = Math.min(q, x.falta); q -= usa; x.real -= usa; if (cruas[i.item] && !n.toc) n.toc = e.d; x.falta = Math.round((x.falta - usa) * 100) / 100; if (x.falta <= x.qtd * GAB_FOLGA) x.falta = 0;
      }));
    });
  });
  return { resto: resto, notas: notas.filter(n => !n.ok).map(n => ({ rec: n.rec, forn: n.forn, d: n.d, itens: n.itens.filter(x => x.falta > 0) })).filter(n => n.itens.length) };
}
// Quanto sugerir numa entrega ainda sem valor. e = linha de Recebimentos. { prod: valor fixo, 0 = resto de uma produção já lançada, '' = sem carne; resto: dia da primeira entrega }
function gabrielSugere_(ss, r, conta) {
  const cruas = carnesCruas_(ss), v = Number(ss.getSheetByName('Consumo').getRange('B12').getValue()) || '', resto = conta.resto[String(r[0])] || '';
  return { prod: resto ? 0 : itensDoTexto_(r[6]).some(i => cruas[i.item]) ? v : '', resto: resto };
}
// O rendimento veio bem abaixo do previsto: a Gestão fecha a pendência. Não mexe no estoque. d = { rec, quem }
function gabrielOk_(d) {
  const sh = planilha_().getSheetByName(REC_ABA), l = sh ? linhas_(sh, REC_CAB.length) : [], k = l.findIndex(r => String(r[0]) === String(d.rec));
  if (k < 0 || String(l[k][12]).indexOf(GAB_OK) >= 0) return { ok: true, repetido: true };
  sh.getRange(k + 2, 13).setValue([l[k][12], GAB_OK + ' (' + (d.quem || '') + ')'].filter(Boolean).join(' | '));
  return { ok: true };
}
// Tela inicial, Gestão: cobrar só o que está acabando.
function avisosGabriel_(ss) {
  const com = {}; comGabriel_(ss).forEach(n => n.itens.forEach(i => { const c = com[i.item] = com[i.item] || { d: n.d, q: 0 }; c.q += i.falta; }));
  gravarGabriel_(ss, com); if (!Object.keys(com).length) return [];
  const l = abaixoMinimo_(ss).filter(c => com[c.n]), num = v => String(Math.round(v * 10) / 10).replace('.', ',');
  return !l.length ? [] : [{ tipo: 'critico', icone: 'G', titulo: 'Cobrar a entrega do Gabriel', ir: 'entregas', gestao: true,
    sub: l.map(c => c.n + ': tem ' + num(c.tem) + ', mínimo ' + num(c.min) + '; com ele cerca de ' + num(com[c.n].q) + ' desde ' + lbDm_(com[c.n].d)).join(' • ') }];
}
// Aba "Com o Gabriel" (Planilha de Compras): cópia da conta acima, só para o widget do celular do Rodrigo, que não lê as notas. Não mudar a ordem das colunas.
const GAB_ABA = 'Com o Gabriel', GAB_CAB = ['Produto', 'Com ele (cerca de)', 'Desde', 'Só leitura: o app preenche'];
function gravarGabriel_(ss, com) {
  try {
    const l = Object.keys(com).sort().map(n => [n, Math.round(com[n].q * 10) / 10, com[n].d]), ja = ss.getSheetByName(GAB_ABA), n = ja ? Math.max(0, ja.getLastRow() - 1) : 0;
    while (l.length < n) l.push(['', '', '']);
    if (!l.length || (n === l.length && JSON.stringify(ja.getRange(2, 1, n, 3).getValues()) === JSON.stringify(l))) return;
    const sh = aba_(ss, GAB_ABA, GAB_CAB); sh.getRange(2, 3, l.length, 1).setNumberFormat('@'); // a data fica como texto
    sh.getRange(2, 1, l.length, 3).setValues(l);
  } catch (e) { console.error(e); } // o widget fica com a conta anterior; o aviso do app não depende disto
}
