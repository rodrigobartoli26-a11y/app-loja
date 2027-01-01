/**
 * Ajustes do app que mexem na planilha (só a Gestão, com PIN): produtos, fornecedores, metas do CMV e taxas.
 *  - Produtos: Cadastro C (fornecedor), D (mínimo), E (alvo), F (múltiplo), G (entra no pedido), H (origem do alvo), J (quem conta),
 *    X (nome no app), Y (detalhe), Z (marcas) e AA (local na contagem); mínimo do quiosque na aba "Lista do quiosque", coluna C.
 *    A coluna A nunca muda: é a chave. Produto novo entra na linha seguinte à última: assim ninguém muda de número na aba Pedido.
 *  - Fornecedores: Cadastro K (nome, não muda: é a chave), L (entra no pedido), P (nome curto) e Q (WhatsApp). Contato, pedido mínimo, dias de pedido,
 *    pagamento e observação ficam na aba "Fornecedores". O prazo de entrega fica nos ajustes do script (Equipe.gs).
 *  - Metas: aba "CMV" da cópia de consulta, coluna C. Taxas: aba "Taxas", coluna B.
 * Nunca escreve por cima de fórmula. A planilha oficial da franquia (.xlsm) não é tocada.
 */
const AJ_FIXOS = ['Interno', 'Eco Frutas', 'Irineu Citrus', 'Ricco']; // massas e hortifruti ficam fora do pedido de propósito (têm tela própria)
const AJ_TELA_PROPRIA = AJ_FIXOS.concat('Caixamix'); // Caixamix: pedido pela tela Embalagens
const FN_ABA = 'Fornecedores', FN_CAB = ['Fornecedor', 'Falar com', 'Pedido mínimo (R$)', 'Dias de pedido', 'Como paga', 'Observação'];
const FN_DIAS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

function lerAjustes_() {
  const ss = planilha_(), cad = ss.getSheetByName('Cadastro').getRange('A2:AA301').getValues(), n = v => v === '' || !isFinite(v) ? '' : Number(v), t = v => String(v == null ? '' : v).trim(), quiosque = {}, ideal = {};
  ajQuiosque_(ss).forEach(q => { quiosque[q.item] = n(q.min); ideal[q.item] = q.ideal || [null, null]; }); // só os itens da lista do depósito têm mínimo no quiosque
  const unicos = l => l.filter((x, i) => x && l.indexOf(x) === i), LOC = typeof LOCAL !== 'undefined' ? LOCAL : {};
  const extra = fornExtra_(ss);
  let metas = []; try { metas = ajMetas_().map(m => ({ c: m.c, p: m.p })); } catch (e) { console.error(e); }
  return { ok: true,
    produtos: cad.filter(r => r[0]).map(r => ({ item: String(r[0]), un: String(r[1]), forn: String(r[2]), min: n(r[3]), alvo: n(r[4]), mult: n(r[5]), pede: String(r[6]) !== 'Não', fixo: AJ_FIXOS.indexOf(String(r[2])) >= 0,
      conta: String(r[9]) === 'Rodrigo' ? 'Gestão' : 'Equipe', nome: t(r[23]), det: t(r[24]), marcas: t(r[25]), quiosque: quiosque[t(r[0])], ideal: ideal[t(r[0])], local: t(r[26]) || LOC[r[0]] || 'Outros' })),
    locais: unicos((typeof LOCAIS_ORDEM !== 'undefined' ? LOCAIS_ORDEM : []).concat('Outros')), listas: unicos(ajQuiosque_(ss).map(q => q.local)), categorias: unicos(cad.map(r => t(r[18]))).sort(),
    fornecedores: cad.filter(r => r[10]).map(r => Object.assign({ nome: String(r[10]), zap: String(r[16]), curto: t(r[15]) || String(r[10]), pede: String(r[11]) !== 'Não', propria: AJ_TELA_PROPRIA.indexOf(String(r[10])) >= 0,
      itens: cad.filter(x => x[0] && String(x[2]) === String(r[10])).length }, extra[String(r[10])] || FN_VAZIO)),
    metas: metas, taxas: ajTaxas_(ss).map(t => ({ nome: t.nome, p: t.p })) };
}
// Aba "Fornecedores": { nome: { contato, minimo, dias: 'Seg, Qui', paga, obs } }. Usada também na tela Pedido.
const FN_VAZIO = { contato: '', minimo: '', dias: '', paga: '', obs: '' };
function fornExtra_(ss) {
  const sh = ss.getSheetByName(FN_ABA), o = {}, t = v => String(v == null ? '' : v).trim(); if (!sh) return o;
  linhas_(sh, FN_CAB.length).forEach((r, k) => { if (t(r[0])) o[t(r[0])] = { contato: t(r[1]), minimo: Number(r[2]) > 0 ? Number(r[2]) : '', dias: t(r[3]), paga: t(r[4]), obs: t(r[5]), lin: k + 2 }; });
  return o;
}
// Quantidade ideal do dia no quiosque: [segunda a quinta, sexta a domingo]; null = só se precisar. Base: lista da líder da equipe (Rodrigo, 01/01/2027).
// A aba "Lista do quiosque" manda quando as colunas D e E estão preenchidas (a Gestão muda em Ajustes › Produtos); "-" = só se precisar.
const IDEAL_PADRAO = {
  'Molho Tomate Pizza 170g Bonare / Tambaú / Predilecta / Marata': [3, 3],
  'Cappuccino Maratá 200g': [2, 2],
  'Acucar kg': [1, 1],
  'Fecula de Mandioca Amafil': [1, 1],
  'Milho 170g Predilecta / Bonare / Marata / Tambau': [2, 2],
  'Palmito 270g  Floripa / Mariza / Vale Fértil / Predilecta': [1, 1],
  'Amendoim Granulado 1kg': [1, 1],
  'Capsula Cafe Doce Gusto Au Lait cx': [1, 1],
  'Capsula Cafe Doce Gusto Café Matinal cx': [1, 1],
  'Barbecue 1L Cepera / Predilecta': [1, 1],
  'Saco Confeiteiro G 25un': [1, 1],
  'Luvas Plasticas': [2, 2],
  'Toucas descartaveis': [1, 1],
  'Pano multi uso Perfex Rolo 600un': [null, null],
  'Garrafa Suco 1L': [4, 4],
  'Garrafa Suco 400ml': [6, 6],
  'Ketchup Sache Cepera / Heinz / Helmans': [2, 2],
  'Maionese Sache Cepera/ Helmans / Predilecta / Heinz': [2, 2],
  'Mostarda Sache Cepera / Predilecta / Heinz / Helmans': [1, 1],
  'Pimenta Sache': [1, 1],
  'Papel Forro Bandeja Barra Gordura Pack c/400': [1, 1],
  'Saco Kraft Delivery Meu Crepe Pack c/50': [1, 1],
  'Delivery Crepe G Pack c/50': [1, 1],
  'Delivery Crepe P Pack c/50': [1, 1],
  'Delivery Tapioca Pack c/50': [1, 1],
  'Emb. Tapioca Pack c/50': [1, 1],
  'Tampa Copo 400ml Suco Pack c/50 Maratá': [1, 1],
  'Tampa Copo Cafe - Pacote c/100': [1, 1],
  'Copos Suco Meu Crepe Pack c/50': [1, 1],
  'Copos de Cafe Meu Crepe c/50': [1, 1],
  'Copo Descartavel 200ml': [1, 1],
  'Canudo Fino 500un': [1, 1],
  'Canudo Grosso': [1, 1],
  'Papel Toalha': [1, 1],
  'Cone Crepe G Pack c/50': [4, 4],
  'Cone Crepe P Pack c/50': [2, 2],
  'Sacola Branca 2kg (24x24) Reforçada': [1, 1],
  'Sacola Branca 5kg (30x40) Reforçada': [1, 1],
  'Plastico Filme 1000m': [null, null],
  'Leite Integral': [2, 2],
  'Leite Zero Lactose': [1, 1],
  'Guardanapo Meu Crepe cx c/1000': [null, null],
  'Laranja saco 20kg': [0.5, 0.5],
  'Coca Cola Zero 350ml Pack c/6': [3, 4],
  'Coca cola 350ml Pack c/6': [2, 2],
  'Fanta Laranja 350ml Pack c/6': [1, 1],
  'Fanta Uva 350ml Pack c/6': [1, 1],
  'Guarana Antartica 350ml Pack c/12': [1, 1],
  'Guarana Jesus 350ml Pack c/6': [1, 1],
  'H2O Limoneto': [0.5, 0.5],
  'H2O Limao': [0.5, 0.5],
  'Agua Mineral Pack c/12': [2, 2],
  'Agua c/ Gas  Pack c/12': [0.5, 0.5],
  'Polpa Abacaxi c/ Hortela 500g': [2, 2],
  'Polpa Cupuacu 500g': [2, 2],
  'Polpa de Caja 500g': [2, 2],
  'Polpa Acerola 500g': [2, 2],
  'Polpa Goiaba 500g': [2, 2],
  'Polpa de Maracujá 500g': [2, 2],
  'Frango Desfiado 1kg': [3, 4],
  'Carne Desfiada 1kg': [3, 4],
  'Peito de Peru Ralado 250g': [1, 1],
  'Calabresa Fatiada': [1, 2.5],
  'Bacon em Cubos 1kg Firmeza / Aurora': [1, 1],
  'Cheddar Cremoso Puranata 1,2kg': [1, 1],
  'Requeijao Cremoso Tirolez / Scala': [3, 3],
  'Morango Bandeja': [2, 2],
  'Rucula': [null, null],
  'Alface': [null, null],
  'Tomate': [2, 2],
  'Creme de Ricota 200g Vigor / Tirolez / Quatá': [1, 1],
  'Doce de Leite 800g Itambé / Frimesa': [2, 2],
  'Nutella 650g': [2, 2],
  'Tomate Seco Balde': [null, null],
  'Azeitona Fatiada': [null, null],
  'Oregano 200g': [1, 1],
  'Leite Condensado 395g Piracanjuba / Italac / Itambé': [null, null],
  'Esponja / Bucha Cozinha PCT c/4': [1, 1],
  'Agua Sanitaria 5L': [1, 1],
  'Alcool Liquido 1L': [1, 1],
  'Desinfetante 1L': [1, 1],
  'Veja': [1, 1],
  'Rolo Saco lixo 50L Extra Forte': [1, 1],
  'Detergente 5L Limpol / Ipe': [1, 1],
  'Queijo Mussarela Ralada': [5, 7.5],
  'Presunto Ralado': [2.5, 5],
  'Massa Tradicional': [4, 5],
  'Massa Integral': [2, 2],
  'Massa Tradicional Mini': [2, 2]
};
function idealQuiosque_(item, d, e) {
  const p = IDEAL_PADRAO[item], um = (v, k) => v === '' || v === undefined || v === null ? (p ? p[k] : undefined) : v === '-' || !isFinite(v) ? null : Number(v);
  const s = um(d, 0), f = um(e, 1); return s === undefined && f === undefined ? undefined : [s === undefined ? null : s, f === undefined ? null : f];
}
function ajQuiosque_(ss) {
  const sh = ss.getSheetByName('Lista do quiosque'); if (!sh) return [];
  return linhas_(sh, 5).map((r, k) => ({ local: String(r[0]).trim(), item: String(r[1]).trim(), min: r[2], ideal: idealQuiosque_(String(r[1]).trim(), r[3], r[4]), cel: col => sh.getRange(k + 2, col || 3) })).filter(q => q.item);
}
function ajMetas_() {
  const sh = SpreadsheetApp.openById(FRANQ_ID).getSheetByName('CMV');
  return sh.getRange('B11:C20').getValues().map((r, k) => ({ c: String(r[0]).trim(), p: Number(r[1]) || 0, cel: () => sh.getRange(11 + k, 3) })).filter(m => m.c);
}
function ajTaxas_(ss) {
  const sh = ss.getSheetByName('Taxas'); if (!sh) return [];
  return linhas_(sh, 2).map((r, k) => ({ nome: String(r[0]).trim(), p: Number(r[1]) || 0, cel: () => sh.getRange(k + 2, 2) })).filter(t => VD_TAXAS[t.nome.toLowerCase()]);
}

// Tirar ou pôr um item (ou fornecedor) no pedido muda a linha dos outros na aba Pedido, mas o que foi marcado à mão fica parado: ajustes (E) e
// fornecedor trocado (AB) de cada item; Enviar (V) e Feito (W) de cada fornecedor. Guarda de quem era cada um e devolve na linha certa depois.
function ajSemTrocar_(ss, muda) {
  const sh = ss.getSheetByName('Pedido'); if (!sh) return muda();
  const PARTES = [{ chave: 'I', cols: ['E', 'AB'], ate: 303, vazio: '' }, { chave: 'T', cols: ['V', 'W'], ate: 63, vazio: false }];
  const ler = (c, ate) => sh.getRange(c + '4:' + c + ate).getValues().map(r => r[0]);
  PARTES.forEach(p => { p.antes = ler(p.chave, p.ate); p.v = p.cols.map(c => ler(c, p.ate)); });
  const res = muda(); if (!res.ok) return res;
  PARTES.forEach(p => {
    const agora = ler(p.chave, p.ate); if (p.antes.join('|') === agora.join('|')) return;
    p.cols.forEach((c, n) => {
      const v = p.v[n], de = {}; if (!v.some(y => y !== '' && y !== false)) return;
      p.antes.forEach((it, i) => { if (it !== '' && v[i] !== '') de[it] = v[i]; });
      sh.getRange(c + '4:' + c + p.ate).setValues(agora.map(it => [de[it] === undefined ? p.vazio : de[it]]));
    });
  });
  return res;
}

// d = { token, op: 'novo' | 'produto' | 'fornecedor' | 'fornecedorNovo' | 'fornecedorExcluir' | 'metas' | 'taxas', ... }. Devolve a lista nova.
function ajusteAdm_(d) {
  if (!ehDonoToken_(d.token)) return semPin_();
  const ss = planilha_(), cad = ss.getSheetByName('Cadastro'), erro = t => ({ ok: false, erro: t }), dia_ = () => Utilities.formatDate(new Date(), ss.getSpreadsheetTimeZone(), 'dd/MM/yyyy');
  let chave = d.op === 'produto' ? String(d.item).trim() : '';
  // Confere todas as células antes de gravar a primeira: ou muda tudo, ou nada.
  const gravar = (l, depois) => {
    if (l.some(x => x[0].getFormula())) return erro('Essa célula tem fórmula na planilha. Não mudei nada.');
    l.forEach(x => { if (x[2]) x[0].setNumberFormat('@'); x[0].setValue(x[1]); }); // x[2]: é texto, para "10/12" não virar data
    if (depois) depois(); SpreadsheetApp.flush(); return lerAjustes_();
  };
  if (d.op === 'novo' || d.op === 'produto') {
    const novo = d.op === 'novo', v = cad.getRange('A2:AA301').getValues(), k = novo ? v.reduce((u, r, i) => r[0] ? i : u, -1) + 1 : v.findIndex(r => r[0] && String(r[0]) === String(d.item));
    if (k < 0) return erro('Não achei esse produto no Cadastro.'); if (k >= v.length) return erro('O Cadastro está cheio (300 produtos).');
    const r = v[k], lin = k + 2, ok = (x, min) => typeof x === 'number' && isFinite(x) && x >= min && x <= 100000;
    if (!ok(d.min, 0) || !ok(d.alvo, 0) || !ok(d.mult, 0.001)) return erro('Confira os números.');
    if (d.alvo < d.min) return erro('O alvo não pode ser menor que o mínimo.');
    const forns = cad.getRange('K2:K61').getValues().map(x => String(x[0])).filter(String); if (forns.indexOf(d.forn) < 0) return erro('Escolha um fornecedor da lista.');
    const fixo = AJ_FIXOS.indexOf(novo ? d.forn : String(r[2])) >= 0; if (novo && d.forn === 'Interno') return erro('Massas e produtos feitos na loja só pela planilha.'); if (fixo !== (AJ_FIXOS.indexOf(d.forn) >= 0)) return erro('Hortifruti e massas não trocam para fornecedor comum, nem o contrário.');
    const m = [], por = (col, x, velho) => { if (x !== velho) m.push([cad.getRange(lin, col), x]); }, texto = (col, x) => { if (x !== String(r[col - 1]).trim()) m.push([cad.getRange(lin, col), x, true]); };
    por(3, d.forn, String(r[2])); por(4, d.min, r[3]); por(5, d.alvo, r[4]); por(6, d.mult, r[5]);
    if (!fixo) por(7, d.pede ? 'Sim' : 'Não', String(r[6]) || (novo ? '' : 'Sim'));
    if (!fixo && d.conta) por(10, d.conta === 'Gestão' ? 'Rodrigo' : 'Equipe', String(r[9]));
    if (!fixo && d.local) { // só grava quando muda: vazio continua valendo o local de sempre
      const atual = String(r[26]).trim() || (typeof LOCAL !== 'undefined' && LOCAL[r[0]]) || 'Outros'; if (d.local !== atual) texto(27, String(d.local).trim().slice(0, 40)); }
    if (d.nome !== undefined) { // versão antiga do app não manda nome, detalhe e marcas
      const limpo = x => String(x || '').replace(/\s+/g, ' ').replace(/^[=+@\s]+/, '').trim().slice(0, 80), tres = [limpo(d.nome), limpo(d.det), limpo(d.marcas)], junto = x => (x[0] + '|' + x[1]).toLowerCase();
      if (!tres[0]) return erro('O nome não pode ficar vazio.');
      if (v.some((x, i) => i !== k && x[0] && junto([String(x[23]).trim(), String(x[24]).trim()]) === junto(tres))) return erro('Já existe outro produto com esse nome e esse detalhe.');
      tres.forEach((x, i) => texto(24 + i, x));
      if (novo) {
        // A chave (coluna A) não muda mais. Sem ; : | no nome: os textos de pedido e recebimento separam os itens com eles.
        const un = /^(kg|quilos?)$/i.test(tres[1]) ? 'kg' : tres[1]; if (!un) return erro('Escreva como o produto vem.');
        chave = (tres[0] + (/^(un|unidade|kg|quilos?)$/i.test(un) ? '' : ' ' + un.replace(/\bcom (?=\d)/i, 'c/'))).replace(/[;:|]+/g, ' ').replace(/\s+/g, ' ').trim();
        if (v.some(x => String(x[0]).trim().toLowerCase() === chave.toLowerCase())) return erro('Já existe um produto com esse nome.');
        const custo = Number(d.custo) || 0; if (custo < 0 || custo > 100000) return erro('Confira o preço.');
        texto(1, chave); texto(2, un); if (fixo) { por(7, 'Sim', ''); por(10, 'Equipe', ''); } if (d.categoria) texto(19, limpo(d.categoria));
        if (custo) { por(21, 1, ''); por(22, custo, ''); }
        texto(23, 'Cadastrado no app em ' + dia_() + '. Falta ligar ao item da franquia.');
      }
    }
    if (novo && !chave) return erro('O nome não pode ficar vazio.');
    // Entrar na lista do depósito: linha nova no fim da aba; o app agrupa pelo local.
    if (d.lista && ajQuiosque_(ss).every(q => q.item !== chave)) {
      const lq = ss.getSheetByName('Lista do quiosque'), n = lq ? lq.getLastRow() + 1 : 0, min = d.quiosque === undefined ? 0 : d.quiosque;
      if (!lq || ajQuiosque_(ss).every(q => q.local !== d.lista)) return erro('Escolha um lugar da lista do depósito.'); if (!ok(min, 0)) return erro('Confira o mínimo no quiosque.');
      m.push([lq.getRange(n, 1), d.lista], [lq.getRange(n, 2), chave, true], [lq.getRange(n, 3), min]);
    }
    if (d.quiosque !== undefined && !d.lista) {
      if (!ok(d.quiosque, 0)) return erro('Confira o mínimo no quiosque.');
      ajQuiosque_(ss).filter(q => q.item === String(d.item).trim() && q.min !== d.quiosque).forEach(q => m.push([q.cel(), d.quiosque]));
    }
    // Ideal do dia (colunas D e E): '' = só se precisar.
    let cab = false;
    if (d.ideal && !d.lista) {
      if (!d.ideal.every(x => x === null || ok(x, 0))) return erro('Confira a quantidade ideal.');
      ajQuiosque_(ss).filter(q => q.item === String(d.item).trim()).forEach(q => d.ideal.forEach((x, i) => { if (x !== (q.ideal || [null, null])[i]) { m.push([q.cel(4 + i), x === null ? '-' : x]); cab = true; } }));
    }
    if (cab) { const lq = ss.getSheetByName('Lista do quiosque'); ['Ideal seg a qui', 'Ideal sex a dom'].forEach((x, i) => { if (!lq.getRange(1, 4 + i).getValue()) m.push([lq.getRange(1, 4 + i), x]); }); }
    if (d.alvo !== r[4]) m.push([cad.getRange(lin, 8), 'ajustado no app em ' + dia_()]);
    return ajSemTrocar_(ss, () => gravar(m));
  }
  if (d.op === 'fornecedor' || d.op === 'fornecedorNovo' || d.op === 'fornecedorExcluir') return ajFornecedor_(ss, cad, d, gravar, erro);
  if (d.op === 'metas' || d.op === 'taxas') {
    const lista = d.op === 'metas' ? ajMetas_() : ajTaxas_(ss), m = [];
    for (const x of d.lista || []) {
      const a = lista.find(y => (y.c || y.nome) === x.nome), p = Number(x.p);
      if (!a || !(p >= 0 && p < 1)) return erro('Confira a porcentagem de ' + x.nome + '.');
      if (Math.abs(a.p - p) > 1e-9) m.push([a.cel(), p]);
    }
    const r = gravar(m); if (d.op === 'metas') frMudou_(); // as metas ficam na cópia da franquia
    return r;
  }
  return erro('acao desconhecida');
}

// d = { op, nome, curto, zap, prazo, pede, contato, minimo, dias: [1, 4], entrega: [2, 5], paga, obs }. O que não vier fica como está (versão antiga do app só manda zap e prazo).
function ajFornecedor_(ss, cad, d, gravar, erro) {
  const v = cad.getRange('K2:Q61').getValues(), limpo = (x, n) => String(x || '').replace(/\s+/g, ' ').replace(/^[=+@\s]+/, '').trim().slice(0, n), igual = (a, b) => String(a).trim().toLowerCase() === String(b).trim().toLowerCase();
  const novo = d.op === 'fornecedorNovo', nome = novo ? limpo(String(d.nome || '').replace(/[,;:|\/]+/g, ' '), 30) : String(d.nome); // sem , ; : | no nome: as fórmulas e os textos separam com eles
  if (!nome) return erro('Escreva o nome do fornecedor.');
  const k = novo ? v.findIndex(r => !r[0]) : v.findIndex(r => r[0] && String(r[0]) === nome);
  if (k < 0) return erro(novo ? 'O Cadastro está cheio (60 fornecedores).' : 'Não achei esse fornecedor no Cadastro.');
  const r = v[k], lin = k + 2, m = [], cel = c => cad.getRange(lin, c);
  if (d.op === 'fornecedorExcluir') {
    if (AJ_TELA_PROPRIA.indexOf(nome) >= 0) return erro('Esse fornecedor tem tela própria no app e não pode ser excluído.');
    if (cad.getRange('C2:C301').getValues().some(x => String(x[0]) === nome)) return erro('Ainda tem produto desse fornecedor. Troque o fornecedor deles antes.');
    const pf = ss.getSheetByName(PF_ABA); if (pf && linhas_(pf, 7).some(x => x[2] === nome && x[6] === 'Aguardando entrega')) return erro('Tem pedido desse fornecedor para chegar.');
    [11, 12, 16, 17].forEach(c => m.push([cel(c), '']));
    return ajSemTrocar_(ss, () => gravar(m, () => { const x = fornExtra_(ss)[nome]; if (x) ss.getSheetByName(FN_ABA).deleteRow(x.lin); }));
  }
  if (novo && v.some(x => x[0] && (igual(x[0], nome) || igual(x[5], nome)))) return erro('Já existe um fornecedor com esse nome.');
  const so = x => String(x || '').replace(/\D/g, ''), z = so(d.zap);
  if (z !== so(r[6])) { if (z && (z.length < 10 || z.length > 11)) return erro('O WhatsApp precisa do DDD e do número.'); m.push([cel(17), z ? z.slice(0, 2) + ' ' + z.slice(2) : '']); }
  if (d.prazo === '' || d.prazo === null || !(Number(d.prazo) >= 0 && Number(d.prazo) <= 120)) return erro('O prazo é de 0 a 120 dias.');
  if (novo) m.push([cel(11), nome, true]);
  if (novo || d.curto !== undefined) {
    const c = limpo(d.curto, 20) || nome.slice(0, 20); if (v.some((x, i) => i !== k && x[0] && (igual(x[5], c) || igual(x[0], c)))) return erro('Já existe outro fornecedor com esse nome curto.');
    if (c !== String(r[5]).trim()) m.push([cel(16), c, true]);
  }
  if (novo || (d.pede !== undefined && AJ_TELA_PROPRIA.indexOf(nome) < 0)) { const p = d.pede === false ? 'Não' : 'Sim'; if (p !== (String(r[1]) || (novo ? '' : 'Sim'))) m.push([cel(12), p]); }
  const temExtra = d.contato !== undefined, min = d.minimo === '' || d.minimo === null || d.minimo === undefined ? 0 : Number(d.minimo);
  if (!(min >= 0 && min <= 100000)) return erro('Confira o pedido mínimo.');
  const linha = [nome, limpo(d.contato, 40), min || '', (Array.isArray(d.dias) ? d.dias : []).map(Number).sort().map(x => FN_DIAS[x]).filter(Boolean).join(', '), limpo(d.paga, 60), limpo(d.obs, 200)];
  return ajSemTrocar_(ss, () => { const res = gravar(m, () => {
    if (temExtra) {
      const x = fornExtra_(ss)[nome];
      if (x || linha.slice(1).some(y => y !== '')) { const sh = aba_(ss, FN_ABA, FN_CAB), g = sh.getRange(x ? x.lin : sh.getLastRow() + 1, 1, 1, FN_CAB.length); g.setNumberFormats([['@', '@', '#,##0.00', '@', '@', '@']]); g.setValues([linha]); }
    }
    const p = {}; p[nome] = Math.round(Number(d.prazo)); const a = ajustes_(), novo = { prazos: Object.assign({}, a.prazos, p) };
    if (Array.isArray(d.entrega)) { const e = {}; e[nome] = d.entrega.map(Number).filter(x => FN_DIAS[x]).sort(); novo.entregaDias = Object.assign({}, a.entregaDias, e); }
    salvarAjustes_(novo);
  }); if (res.ok) res.ajustes = ajustes_(); return res; });
}
