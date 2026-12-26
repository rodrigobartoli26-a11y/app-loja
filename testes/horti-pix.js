// Hortifruti pago por Pix (HortiPix.gs) com planilhas de mentira e valores inventados. Uso: node testes/horti-pix.js
const fs = require('fs'), vm = require('vm'), path = require('path'), assert = require('assert');
const aba = l => ({ l, getLastRow: () => l.length, getName: () => 'x', getSheetId: () => 1, appendRow: r => l.push(r), deleteRow: n => l.splice(n - 1, 1), getRange: (a, b, n = 1, m = 1) => { const t = /^([A-Z])(\d+)(?::([A-Z])(\d+))?$/.exec(a); if (t) { const col = x => x.charCodeAt(0) - 64; a = +t[2]; b = col(t[1]); if (t[3]) { n = +t[4] - a + 1; m = col(t[3]) - b + 1; } } const c = {
  getValue: () => (l[a - 1] || [])[b - 1] ?? '', getValues: () => [...Array(n)].map((_, i) => [...Array(m)].map((_, j) => (l[a - 1 + i] || [])[b - 1 + j] ?? '')), getFormulaR1C1: () => '', copyTo() {}, setNumberFormat: () => c, setFontWeight: () => c, setBackground: () => c, setFontColor: () => c,
  setValue: v => c.setValues([[v]]), setValues: v => { v.forEach((r, i) => r.forEach((x, j) => { (l[a - 1 + i] = l[a - 1 + i] || [])[b - 1 + j] = x; })); return c; } }; return c; } });
const g = vm.createContext({ console: { error: e => { throw e; }, log: console.log }, Date, Utilities: { formatDate: (d, f, m) => m === 'yyyy-MM-dd' ? d.toISOString().slice(0, 10) : d.toISOString(), parseDate: s => new Date(s + 'T00:00:00Z') } }), pasta = path.join(__dirname, '..', 'apps-script');
fs.readdirSync(pasta).filter(f => f.endsWith('.gs')).forEach(f => vm.runInContext(fs.readFileSync(path.join(pasta, f), 'utf8'), g, { filename: f }));
const roda = c => vm.runInContext(c, g), js = c => JSON.parse(roda('JSON.stringify(' + c + ') || "null"')), D = d => new Date(d + 'T00:00:00Z'), fuso = () => 'UTC';
const conta = (dia, oque, v, mais = {}) => ['SDI', D(dia), mais.venc || '', oque, 'HORTIFRUTI', v, mais.pago || '', '', mais.origem || '', '', ''];
const CP = [['UNID'], conta('2026-12-09', 'Eco Frutas nota de 09/12 (total R$ 20,00) – saldo', 10.1), conta('2026-12-12', 'Eco Frutas nota de 12/12', 20.2), conta('2026-12-16', 'Eco Frutas nota de 16/12 (morango, banana)', 30.3),
  conta('2026-12-10', 'Eco Frutas nota de 10/12', 99, { pago: D('2026-12-11') }), conta('2026-12-10', 'Eco Frutas boleto', 77, { venc: D('2026-12-30') }), conta('2026-12-17', 'Ricco nota de 17/12', 5), conta('2026-12-17', 'RR nota de 17/12', 500)];
const REC = [['ID']], abas = { Recebimentos: aba(REC), Baixas: aba([['Data']]), Consumo: aba([[], [], [], [], [], [], [], [], [], [], [], ['Produção', 400]]) }, mails = [];
g.ss = { getSheetByName: n => abas[n] || null, getSpreadsheetTimeZone: fuso }; g.lanc = { getSheetByName: n => n === 'Contas à Pagar' ? g.cp : null, getSpreadsheetTimeZone: fuso }; g.cp = aba(CP);
g.SpreadsheetApp = { openById: () => g.lanc, flush() {}, CopyPasteType: {} }; g.MailApp = { sendEmail: (...a) => mails.push(a) }; g.Session = { getEffectiveUser: () => ({ getEmail: () => 'x' }) };
roda("planilha_ = () => ss; pessoaDoToken_ = t => ({ rod: { nome: 'Rodrigo', papel: 'Gestão' }, sup: { nome: 'Sup', papel: 'Supervisora' } })[t] || null; pastaNotas_ = () => null; carnesCruas_ = () => ({}); baixarPedidos_ = () => ({ achou: true, sobra: {} }); triturados_ = () => []; dadosFinanceiro_ = () => ({ ok: true, horti: hxGrupos_(contas_(lanc, cp), hxSemValor_(ss)) });");
const abaNova = g.aba_; g.ss.insertSheet = n => (abas[n] = Object.assign(aba([]), { setFrozenRows() {} }));
const grupos = () => js('hxGrupos_(contas_(lanc, cp), hxSemValor_(ss))'), eco = () => grupos().find(x => x.forn === 'Eco Frutas');
const receber = (id, d) => { g.id = id; g.d = Object.assign({ quem: 'Ana', quando: '2026-12-26T15:00:00Z', tipo: 'Com nota', forn: 'Eco Frutas', dataNota: '2026-12-26', itens: [{ item: 'Alface', qtd: 2 }], vencimentos: [] }, d); return js('gravarRecebimento_(id, d)'); };

// Soma por fornecedor; paga, com vencimento (boleto) e de outro fornecedor ficam fora.
assert.deepStrictEqual(grupos().map(x => [x.forn, x.notas.length, x.total, x.faltam]), [['Eco Frutas', 3, 60.6, 2], ['Ricco', 1, 5, 4]]);
assert.deepStrictEqual(eco().notas.map(n => [n.d, n.det]), [['2026-12-09', 'saldo da nota de R$ 20,00'], ['2026-12-12', ''], ['2026-12-16', 'morango, banana']]);
assert.deepStrictEqual(js('avisosHorti_()'), []);
// Nota recebida pela equipe entra; reenvio, nota que já estava lançada, boleto, outro fornecedor e nota sem valor não.
receber('r1', { valor: 40.4, numero: '77' }); assert.strictEqual(eco().total, 101); assert(CP[8][8] === 'App Recebimento r1 p1' && CP[8][2] === '' && CP[8][3] === 'Eco Frutas nota de 26/12 (Alface)' && REC[1][11] === 'Vencimento lançado');
receber('r1', { valor: 40.4 }); receber('r2', { valor: 20.2, dataNota: '2026-12-12' }); receber('r3', { valor: 9, vencimentos: [{ data: '10/01/2027', valor: 9 }] }); receber('r4', { forn: 'Mateus', valor: 9 }); receber('r5', { forn: 'RR' });
assert(eco().notas.length === 4 && REC[2][11] === 'Vencimento lançado' && !REC[3][11] && !REC[4][11] && !REC[5][11] && !mails.length);
// Nota repetida espera: só entra se a Gestão somar.
receber('r6', { valor: 41, numero: '77' }); assert(eco().notas.length === 4 && REC[6][14] === 'Esperando');
g.d = { rec: 'r6', decisao: 'somar', quem: 'Rodrigo' }; js("conferirRecebimento_('', d)"); assert.strictEqual(eco().notas.length, 5);
// Com 5: um aviso e um e-mail; a 6ª soma no aviso e não manda outro e-mail.
let a = js('avisosHorti_()'); assert(a.length === 1 && a[0].dono && a[0].tipo === 'critico' && a[0].sub === '5 notas, total R$ 142,00' && mails.length === 1 && /5 notas, R\$ 142,00/.test(mails[0][1]), JSON.stringify([a, mails]));
receber('r7', { valor: 8, dataNota: '2026-12-25', tipo: 'Sem nota', semNotaMotivo: 'x' }); assert(eco().notas.length === 6 && mails.length === 1);
// Desfazer tira a que não foi paga.
js("tirarEntradas_(ss, { r7: 1 }, '')"); assert(eco().notas.length === 5 && REC[7][8] === 'Desfeito');
// Pagar: só a Gestão, nada pela metade, a contagem recomeça.
const pagar = d => { g.d = Object.assign({ token: 'rod', op: 'pixHorti', data: '2026-12-26' }, d); return js("contaPagar_('', d)"); }, k = eco().notas.map(n => n.chave), antes = JSON.stringify(CP);
g.hj = '2026-12-26'; roda('{ const h = hoje_; hoje_ = (s, d) => d ? h(s, d) : hj; }');
assert(!pagar({ token: 'sup', chaves: k }).ok && pagar({ chaves: k.concat('outra') }).mudou && !pagar({ chaves: [] }).ok && !pagar({ chaves: k, data: '2026-12-27' }).ok && pagar({ chaves: [js('contas_(lanc, cp)').find(c => /^RR/.test(c.oque)).chave] }).mudou && JSON.stringify(CP) === antes);
const r = pagar({ chaves: k }); assert(r.ok && !eco() && CP.filter(c => /^Pix de 5 notas/.test(c[10])).length === 5); assert.deepStrictEqual(js('avisosHorti_()'), []);
js("tirarEntradas_(ss, { r1: 1 }, '')"); assert(CP.some(c => c[8] === 'App Recebimento r1 p1'), 'paga não sai');
receber('r8', { valor: 3 }); assert(eco().notas.length === 1 && eco().faltam === 4);

// Irineu: entrega sem nota espera o valor; o valor entra uma vez no recebimento (CMV) e uma nas contas.
const iri = () => grupos().find(x => x.forn === 'Irineu Citrus'), porValor = d => { g.d = Object.assign({ token: 'rod', op: 'valorHorti' }, d); return js("contaPagar_('', d)"); };
const entrega = (id, dia) => receber(id, { tipo: 'Irineu', forn: 'Irineu Citrus', dataNota: dia, itens: [{ item: 'Laranja saco 20kg', qtd: 2 }, { item: 'Ovo', qtd: 12 }] });
entrega('i1', '2026-12-22'); entrega('i2', '2026-12-26');
assert.deepStrictEqual(iri().semValor, [{ rec: 'i1', d: '2026-12-22', itens: '2 x Laranja saco 20kg, 12 x Ovo' }, { rec: 'i2', d: '2026-12-26', itens: '2 x Laranja saco 20kg, 12 x Ovo' }]); assert(!iri().notas.length && iri().total === 0);
a = js('avisosHorti_()'); assert(a.length === 1 && a[0].dono && !a[0].tipo && a[0].sub === '2 entregas sem valor', JSON.stringify(a));
const linhaI = REC.find(r => r[0] === 'i1'), nCP = CP.length;
assert(!porValor({ token: 'sup', rec: 'i1', valor: 300 }).ok && !porValor({ rec: 'i1', valor: 0 }).ok && porValor({ rec: 'nada', valor: 3 }).mudou && linhaI[5] === '' && CP.length === nCP);
assert(porValor({ rec: 'i1', valor: 320.5 }).ok && linhaI[5] === 320.5 && linhaI[11] === 'Vencimento lançado' && CP.length === nCP + 1);
assert(porValor({ rec: 'i1', valor: 320.5 }).ok && porValor({ rec: 'i1', valor: 99 }).mudou && CP.length === nCP + 1, 'reenvio não duplica');
assert(iri().total === 320.5 && iri().notas[0].det === '2 x Laranja saco 20kg, 12 x Ovo' && iri().semValor.length === 1);
js("tirarEntradas_(ss, { i2: 1 }, '')"); assert(!iri().semValor.length); js("tirarEntradas_(ss, { i1: 1 }, '')"); assert(!iri());
// Comprovante: guardado uma vez, com o link em cada nota paga; opcional; sem ele salvo, nada é marcado.
entrega('i3', '2026-12-23'); entrega('i4', '2026-12-24'); porValor({ rec: 'i3', valor: 100 }); porValor({ rec: 'i4', valor: 50 });
const salvos = []; g.pastaEntrada_ = n => ({ createFile: b => { salvos.push(n + '/' + b.nome); return { getUrl: () => 'https://drive/x' }; } }); g.lbFoto_ = u => u === 'ruim' ? null : { setName(n) { this.nome = n; return this; } };
const ki = iri().notas.map(n => n.chave); assert(!pagar({ chaves: ki, comp: { dataUrl: 'ruim' } }).ok && iri().notas.length === 2);
const comp = { dataUrl: 'foto', valor: 150, data: '2026-12-25' }; assert(pagar({ chaves: ki, data: '2026-12-25', comp }).ok && pagar({ chaves: ki, data: '2026-12-25', comp }).ok && !iri());
assert.deepStrictEqual(salvos, ['Comprovantes de Pix/2026-12-25 Pix Irineu Citrus R$ 150,00.jpg']); assert.strictEqual(CP.filter(c => /^Pix de 2 notas .*; comprovante \(R\$ 150,00, 25\/12\): https:\/\/drive\/x$/.test(c[10])).length, 2);
// O Irineu não segue a regra das 5: nem aviso de pagar, nem e-mail.
const mailsAntes = mails.length; for (let i = 1; i <= 5; i++) { entrega('j' + i, '2026-12-0' + i); porValor({ rec: 'j' + i, valor: 10 + i }); }
a = js('avisosHorti_()'); assert(iri().notas.length === 5 && iri().livre && a.length === 1 && !a[0].tipo && a[0].titulo === 'Irineu Citrus: pagamento pendente' && a[0].sub === '5 em aberto, total R$ 65,00' && mails.length === mailsAntes, JSON.stringify(a));
// "Pago" de qualquer conta: duas do mesmo fornecedor no mesmo Pix, com um comprovante só; sem comprovante continua valendo.
CP.push(conta('2026-12-16', 'RR NF 1 (mussarela)', 70, { venc: D('2026-12-17') }), conta('2026-12-18', 'RR NF 2', 30, { venc: D('2026-12-24') }), conta('2026-12-20', 'Limpeza da caixa d’água', 200));
const chaveDe = t => js('contas_(lanc, cp)').find(c => c.oque.indexOf(t) === 0).chave, pago = d => pagar(Object.assign({ op: 'pago' }, d)), cr = [chaveDe('RR NF 1'), chaveDe('RR NF 2')], de = t => CP.find(c => String(c[3]).indexOf(t) === 0);
assert(pago({ chave: cr[0], juntas: ['sumiu'] }).mudou && !pago({ chave: cr[0], comp: { dataUrl: 'ruim' } }).ok && !de('RR NF 1')[6]);
const reenvio = { chave: cr[0], juntas: [cr[1]], comp: { dataUrl: 'foto', valor: 100, data: '2026-12-26' } }; assert(pago(reenvio).ok && pago(reenvio).ok);
assert(salvos.length === 2 && salvos[1] === 'Comprovantes de Pix/2026-12-26 Pix RR NF 1 (mussarela) R$ 100,00.jpg' && [de('RR NF 1'), de('RR NF 2')].every(c => c[6] && /^Pagamento de 2 contas marcado .*; comprovante \(R\$ 100,00, 26\/12\): https/.test(c[10])));
assert(pago({ chave: chaveDe('Limpeza') }).ok && /^Marcado no app por Rodrigo em [^;]*$/.test(de('Limpeza')[10]) && salvos.length === 2);
// Nota de carne entregue direto no Gabriel: não entra no estoque; entra só o que ele entrega pronto.
const BX = abas.Baixas.l, bx0 = BX.length; g.carnesCruas_ = () => ({ 'Carne Desfiada 1kg': {}, 'Frango Desfiado 1kg': {} }); g.triturados_ = () => [{ item: 'Presunto Ralado', un: '', sempre: false }];
receber('c1', { forn: 'RR', valor: 900, itens: [{ item: 'Carne Desfiada 1kg', qtd: 50 }, { item: 'Presunto Ralado', qtd: 10 }, { item: 'Calabresa Fatiada', qtd: 5 }], gabriel: ['Presunto Ralado'], decisao: 'somar' });
assert.deepStrictEqual(BX.slice(bx0).map(b => [b[2], b[3]]), [['Calabresa Fatiada', 5]]);
receber('c2', { tipo: 'Carnes do Gabriel', forn: 'Gabriel', dataNota: '', itens: [{ item: 'Carne Desfiada 1kg', qtd: 25 }, { item: 'Presunto Ralado', qtd: 10 }] });
assert.deepStrictEqual(BX.slice(bx0 + 1).map(b => [b[2], b[3]]), [['Carne Desfiada 1kg', 25], ['Presunto Ralado', 10]]);
const cmv = js("rsCompras_({ getSheetByName: n => n === 'Preços' ? null : ss.getSheetByName(n), getSpreadsheetTimeZone: () => 'UTC' }, { cat: () => 'X', item: { 'Carne Desfiada 1kg': { custo: 10 }, 'Presunto Ralado': { custo: 10 }, 'Calabresa Fatiada': { custo: 10 } } }, '')").filter(c => /RR|Gabriel/.test(c.forn) && c.item !== 'Recebimento sem itens');
assert(Math.abs(cmv.reduce((s, c) => s + c.v, 0) - 900) < 0.01, 'a carne conta uma vez no CMV');
// Nota do RR: entra sozinha nas contas, vence 7 dias depois da nota (ou no dia escrito nela), uma vez só; desfazer tira a não paga.
const RR = t => CP.filter(c => String(c[3]).indexOf(t) === 0), iso = d => d && d.toISOString().slice(0, 10), rr = (id, d) => receber(id, Object.assign({ forn: 'RR', dataNota: '2026-12-20', itens: [{ item: 'Calabresa Fatiada', qtd: 5 }], decisao: 'somar' }, d));
rr('q1', { valor: 700, numero: '4001' }); let c1 = RR('RR NF 4001'); assert(c1.length === 1 && iso(c1[0][2]) === '2026-12-27' && c1[0][5] === 700 && c1[0][3] === 'RR NF 4001, nota de 20/12 (Calabresa Fatiada)' && REC.find(x => x[0] === 'q1')[11] === 'Vencimento lançado');
rr('q2', { valor: 100, numero: '4002', vencimentos: [{ data: '30/12/2026', valor: 60 }, { data: '05/01/2027', valor: 40 }] }); assert.deepStrictEqual(RR('RR NF 4002').map(c => [iso(c[2]), c[5]]), [['2026-12-30', 60], ['2027-01-05', 40]]);
rr('q3', { valor: 100, numero: '4003', vencimentos: [{ data: '01/02/2020', valor: 100 }] }); assert.strictEqual(iso(RR('RR NF 4003')[0][2]), '2026-12-27', 'data lida errada não vale');
CP.push(conta('2026-12-18', 'RR NF 4004 (entrega 1, 18/12): lagarto', 55, { venc: D('2026-12-24') })); rr('q4', { valor: 55, numero: '4004' }); assert(RR('RR NF 4004').length === 1, 'já lançada pelo chat não entra de novo');
const venceu = pago({ op: 'vencer', chave: chaveDe('RR NF 4003'), venc: '2027-01-10' }); assert(venceu.ok && iso(RR('RR NF 4003')[0][2]) === '2027-01-10' && !pago({ op: 'vencer', chave: chaveDe('RR NF 4003'), venc: '' }).ok && !pago({ op: 'vencer', token: 'sup', chave: chaveDe('RR NF 4003'), venc: '2027-01-11' }).ok);
js("tirarEntradas_(ss, { q2: 1 }, '')"); assert(!RR('RR NF 4002').length && RR('RR NF 4001').length === 1);
// Mar Doce: pendente, sem vencimento, sem a regra das 5.
receber('m1', { forn: 'Mar Doce', valor: 30, itens: [{ item: 'Agua', qtd: 2 }], decisao: 'somar' }); const mar = grupos().find(x => x.forn === 'Mar Doce'); assert(mar.livre && mar.total === 30 && !RR('Mar Doce')[0][2] && RR('Mar Doce')[0][4] === 'BEBIDAS');
// Gabriel: a entrega (c2, acima) espera o valor; o valor vira uma conta e entra uma vez no CMV (a carne já contou pela nota), sem mexer no estoque.
const gab = () => grupos().find(x => x.forn === 'Gabriel'), nBx = BX.length, compras = () => js("rsCompras_({ getSheetByName: n => n === 'Preços' ? null : ss.getSheetByName(n), getSpreadsheetTimeZone: () => 'UTC' }, { cat: () => 'X', item: {} }, '')").reduce((s, c) => s + c.v, 0), cmvAntes = compras();
assert(gab().semValor.length === 1 && !gab().notas.length && porValor({ rec: 'c2', valor: 250 }).ok && porValor({ rec: 'c2', valor: 250 }).ok && gab().total === 250 && gab().livre && RR('Gabriel').length === 1 && !RR('Gabriel')[0][2] && BX.length === nBx && Math.abs(compras() - cmvAntes - 250) < 0.01);
assert.deepStrictEqual(RR('Gabriel')[0].slice(3, 5), ['Gabriel entrega de 26/12 (25 x Carne Desfiada 1kg, 10 x Presunto Ralado)', 'PROTEÍNAS']);
assert.strictEqual(js("hxForn_('Gabriela Silva diária')"), ''); assert.strictEqual(js("hxForn_('Gabriel Fulano (cozinheiro)')"), '');
// Com o Gabriel: abre com a nota, fecha com a entrega (nota c1: 50 de carne e 10 de presunto; c2 trouxe 25 e 10).
const com = () => js('comGabriel_(ss)').map(n => [n.rec, n.itens.map(i => [i.item, i.falta])]);
assert.deepStrictEqual(com(), [['c1', [['Carne Desfiada 1kg', 25]]]]);
receber('c3', { forn: 'Mateus', valor: 10, dataNota: '2026-12-26', itens: [{ item: 'Frango Desfiado 1kg', qtd: 40 }, { item: 'Presunto Ralado', qtd: 3 }], decisao: 'somar' }); assert.deepStrictEqual(com()[1], ['c3', [['Frango Desfiado 1kg', 40]]]);
abas['Estoque agora'] = aba([[], [], [], [], ['Frango Desfiado 1kg', '', '', '', 17, 35, 'ABAIXO DO MÍNIMO'], ['Carne Desfiada 1kg', '', '', '', 20, 15, 'OK']]);
a = js('avisosGabriel_(ss)'); assert(a.length === 1 && a[0].gestao && a[0].sub === 'Frango Desfiado 1kg: tem 17, mínimo 35; com ele cerca de 40 desde 26/12', JSON.stringify(a));
// A conta vai para a aba que o widget lê; sem mudança não grava de novo, e o que ele entregou sai.
const comGab = () => (abas['Com o Gabriel'] || { l: [] }).l.slice(1).map(r => r.slice(0, 3)).filter(r => r[0]); assert.deepStrictEqual(comGab(), [['Carne Desfiada 1kg', 25, '2026-12-26'], ['Frango Desfiado 1kg', 40, '2026-12-26']]);
g.aba_ = () => { throw new Error('gravou sem mudança'); }; js('avisosGabriel_(ss)'); g.aba_ = abaNova;
receber('c4', { tipo: 'Carnes do Gabriel', forn: 'Gabriel', dataNota: '', itens: [{ item: 'Carne Desfiada 1kg', qtd: 22 }] }); assert.deepStrictEqual(com().map(x => x[0]), ['c3'], 'até 15% a menos fecha');
assert.deepStrictEqual(gab().semValor[0].gab, { prod: 0, resto: '2026-12-26' }, 'mesma produção em duas entregas paga uma vez');
js("tirarEntradas_(ss, { c4: 1 }, '')"); assert.strictEqual(com().length, 2); g.d = { acao: 'gabrielOk', rec: 'c3', quem: 'Rodrigo' }; js("acaoEntrega_('x1', d)"); js("acaoEntrega_('x2', d)"); assert(com().length === 1 && !js('avisosGabriel_(ss)').length); assert.deepStrictEqual(comGab(), [['Carne Desfiada 1kg', 25, '2026-12-26']]);
// Produção nova: valor fixo sugerido, mais temperos com foto; temperos que chegam depois somam uma vez; entrega sem nada a pagar só sai da lista.
receber('c5', { tipo: 'Carnes do Gabriel', forn: 'Gabriel', dataNota: '', itens: [{ item: 'Frango Desfiado 1kg', qtd: 38 }] }); receber('c6', { tipo: 'Carnes do Gabriel', forn: 'Gabriel', dataNota: '', itens: [{ item: 'Presunto Ralado', qtd: 3 }] });
assert.deepStrictEqual(gab().semValor.map(x => x.gab), [{ prod: 400, resto: '' }, { prod: '', resto: '' }]);
const fotosT = []; g.pastaNotas_ = () => ({ createFile: b => { fotosT.push(b.nome); return { getUrl: () => 'https://drive/t' }; } });
assert(!porValor({ rec: 'c5', valor: 430, temperos: 30, foto: 'ruim' }).ok && porValor({ rec: 'c5', valor: 430, temperos: 30, foto: 'f' }).ok && fotosT[0] === '2026-12-26 Gabriel temperos.jpg' && REC.find(x => x[0] === 'c5')[7] === 'https://drive/t');
const g5 = () => gab().notas.find(n => n.rec === 'c5'), kt = g5().chave, somaT = d => pagar(Object.assign({ op: 'temperos', rec: 'c5', chave: kt }, d)); assert.strictEqual(g5().det, '38 x Frango Desfiado 1kg, temperos R$ 30,00');
assert(!somaT({ temperos: 0 }).ok && somaT({ temperos: 12.5 }).ok && somaT({ temperos: 12.5 }).mudou && g5().valor === 442.5 && REC.find(x => x[0] === 'c5')[5] === 442.5 && /temperos R\$ 30,00, temperos R\$ 12,50\)$/.test(RR('Gabriel').pop()[3]));
const nG = RR('Gabriel').length; assert(!porValor({ rec: 'c6', valor: 0 }).ok && porValor({ rec: 'c6', valor: 0, zero: true }).ok && !gab().semValor.length && RR('Gabriel').length === nG);
// Previsão de entrega: RR 2 dias; Mar Doce só terça e sexta; de madrugada vale a noite anterior. Ajuste antigo salvo não apaga os prazos novos.
g.PropertiesService = { getScriptProperties: () => ({ getProperty: k => k === 'AJUSTES' ? JSON.stringify({ completo: true, prazos: { Mateus: 3 } }) : null }) }; g.hojeReal = null; roda('hoje_ = (s, d) => (d || new Date()).toISOString().slice(0, 10)');
const prev = (f, q) => { g.f = f; g.q = q; return js('previsaoEntrega_(ss, f, new Date(q))').slice(0, 10); };
assert.deepStrictEqual([prev('RR', '2026-12-21T14:00:00Z'), prev('Mateus', '2026-12-21T14:00:00Z'), prev('Eco Frutas', '2026-12-21T23:30:00Z'), prev('Eco Frutas', '2026-12-22T00:40:00Z')], ['2026-12-23', '2026-12-24', '2026-12-22', '2026-12-22']);
assert.deepStrictEqual(['2026-12-21', '2026-12-22', '2026-12-25', '2026-12-26'].map(d => prev('Mar Doce', d + 'T14:00:00Z')), ['2026-12-22', '2026-12-25', '2026-12-29', '2026-12-29']);
// Leitura do comprovante (textos inventados, no jeito de C6, Santander e Nubank).
const ler = t => { g.t = t; const x = js("analisarPix_(t, '2026-12-26')"); return [x.reconhecida, x.valor, x.data, x.agendado]; };
assert.deepStrictEqual(ler('Comprovante de transferência\nPix enviado\nValor\nR$ 1.320,00\nData e hora da transação\n11/12/2026 às 10:22\nEmitido em 26/12/2026'), [true, 1320, '2026-12-11', false]);
assert.deepStrictEqual(ler('Pix realizado!\nR$ 685,50\nPara Fulano\nRealizado em 11 de dezembro de 2026 às 09:01\nSaldo disponível R$ 9.999,00'), [true, 685.5, '2026-12-11', false]);
assert.deepStrictEqual(ler('Comprovante de transferência\n03 DEZ 2026 - 08:10:00\nValor R$ 320,00\nTipo de transferência Pix\nTarifa R$ 1,00'), [true, 320, '2026-12-03', false]);
assert.deepStrictEqual(ler('Pix agendado\nValor R$ 10,00\nData do pagamento 30/12/2026'), [true, 10, '', true]);
assert.deepStrictEqual(ler('Pix\nR$ 10,00\nR$ 20,00\n01/12/2026\n02/12/2026'), [true, null, '', false]); assert.deepStrictEqual(ler('Lista de compras\nR$ 10,00'), [false, null, '', false]);
console.log('Hortifruti por Pix OK');
