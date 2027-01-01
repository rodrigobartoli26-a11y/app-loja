// Relatório do mês (RelatorioMes.gs): o que falta, plano de ação e retrato do mês fechado, com números inventados. Uso: node testes/relatorio-mes.js
const fs = require('fs'), vm = require('vm'), path = require('path'), assert = require('assert'), pasta = path.join(__dirname, '..', 'apps-script');
const g = vm.createContext({ console, Date, Utilities: { formatDate: d => d.toISOString().slice(0, 10) }, SpreadsheetApp: { openById: () => g.livro, flush() {} }, LockService: { getUserLock: () => ({ tryLock: () => true, releaseLock() {} }) } });
fs.readdirSync(pasta).filter(f => f.endsWith('.gs')).forEach(f => vm.runInContext(fs.readFileSync(path.join(pasta, f), 'utf8'), g, { filename: f }));
const roda = (c, x) => { g.x = x; return JSON.parse(vm.runInContext('JSON.stringify(' + c + ')', g)); };
const L = (p, n, q = 0, v = 0, d = 0, o = '') => ({ m: '2030-03', p, n, q, v, d, o }), dias = [...Array(31)].map((_, i) => '2030-03-' + String(i + 1).padStart(2, '0'));
const G = (o = {}) => Object.assign({ dre: [{ n: 'VENDA BRUTA', v: 10000 }, { n: '(=) RESULTADO', v: 500 }], cmv: [{ ate: '2030-03-31', p: 0.3, meta: 0.32 }], caixa: { menor: 9000, dia: 'Em 05/04', minimo: 5000 } }, o);
const base = o => Object.assign({ hoje: '2030-04-01', mes: '2030-03', l: [], G: G(), vendas: [], metas: [{ c: 'FRIOS', p: 0.1 }, { c: 'EMBALAGENS', p: 0.1 }], compras: [{ d: '2030-03-02', c: 'FRIOS', v: 900 }], dias: dias.map(d => ({ d, linx: false })), conf: {}, ifoodAte: '2030-03-31', estimados: [] }, o);

assert.equal(roda('rmDias_(x)', ['2030-03-03', '2030-03-05', '2030-03-06', '2030-03-08', '2030-03-09', '2030-03-10']), '03, 05, 06 e 08 a 10/03');
// Tudo certo: sem falta e sem ação.
const linx = [L('Dia', '2030-03-01', 100, 3000), L('Hora', '12h', 30, 900), L('Hora', '17h', 70, 2100), L('Grupo', 'Crepes', 100), L('Grupo', 'Bebidas', 90), L('Canceladas', 'x', 1, 30), L('Período', 'Ingredientes', 0, 0, 0, '2030-03-01 a 2030-03-31'), L('Ingrediente', 'Queijo', 10, 5, 9.9, 'kg')];
let r = roda('rmMontar_(x)', base({ l: linx })); assert.deepEqual(r.falta, []); assert.deepEqual(r.plano, []); assert.equal(r.vendas.almoco, 0.3);
// Faltas: dia sem venda, dia só pelas notas, iFood, contagem, estimados, linha à mão.
r = roda('rmMontar_(x)', base({ l: linx.concat(L('Falta', 'Entregas')), dias: dias.slice(0, 30).map((d, i) => ({ d, linx: i > 27 })), ifoodAte: '2030-03-20', G: G({ cmv: [{ ate: '2030-03-28', p: 0.3, meta: 0.32 }] }), estimados: [{ n: 'Folha', v: 1000 }] }));
assert.deepEqual(r.falta.map(f => f.t), ['Vendas de 31/03', 'Fechamento de caixa de 29 e 30/03', 'Relatório do iFood depois de 20/03', 'Contagem de estoque do fim do mês', '1 custo ainda estimado, R$ 1.000', 'Entregas']);
// Plano: caixa primeiro, depois por valor; item barato ou perto da ficha não entra.
r = roda('rmMontar_(x)', base({ G: G({ cmv: [{ ate: '2030-03-31', p: 0.4, meta: 0.32 }], caixa: { menor: -50, dia: 'Em 05/04', minimo: 5000 } }), compras: [{ d: '2030-03-02', c: 'FRIOS', v: 1500 }, { d: '2030-02-02', c: 'FRIOS', v: 9000 }], conf: { Dinheiro: -400, Pix: 300, 'Crédito': 80 },
  l: [L('Dia', '2030-03-01', 100, 3000), L('Hora', '12h', 5, 100), L('Hora', '17h', 95, 2900), L('Grupo', 'Crepes', 100), L('Grupo', 'Bebidas', 60), L('Canceladas', 'x', 5, 150, 0, '3 foram refeitas'), L('Período', 'Ingredientes', 0, 0, 0, '2030-03-02 a 2030-03-28'), L('Ingrediente', 'Presunto', 20, 700, 10, 'kg'), L('Ingrediente', 'Milho', 2, 9, 1, 'kg'), L('Ingrediente', 'Queijo', 110, 300, 100, 'kg')] }));
assert.deepEqual(r.plano.map(a => a.v), [null, 700, 500, 400, null, null]); assert.match(r.plano[0].p, /−R\$ 50 \(em 05\/04\)/); assert.match(r.plano[1].t, /^Pesar as porções de presunto$/); assert.match(r.plano[3].p, /forma errada/); assert.match(r.plano[4].p, /R\$ 150\. 3 foram refeitas\. As notas/); assert.match(r.plano[5].t, /combo no almoço/);
// Sem a planilha no mês e sem notas: diz o que falta, não inventa número.
r = roda('rmMontar_(x)', base({ G: null })); assert.equal(r.resumo, null); assert.equal(r.falta.length, 3); assert.deepEqual(r.plano, []);

// Retrato: mês fechado volta como foi guardado; mês aberto grava uma linha só.
let linhas = [['2030-03', 'Retrato', '2030-04-10', '', '', '', JSON.stringify({ resumo: { venda: 7 }, falta: [], plano: [] })], ['2030-04', 'Falta', 'Nota', '', '', '', '']]; const gravou = [];
const aba = { getLastRow: () => 3 + linhas.length, getRange: (a, b, n, c) => ({ getValues: () => linhas.slice(a - 4, a - 4 + n).map(l => l.slice(0, c)), setNumberFormat() { return this; }, setValues: v => { gravou.push(a); linhas[a - 4] = v[0]; } }) };
g.livro = { getSheetByName: n => n === 'Relatório do mês' ? aba : null, getSpreadsheetTimeZone: () => 'UTC' };
vm.runInContext("planilha_=()=>null; hoje_=()=>'2030-05-01'", g);
r = roda('dadosRelatorio_("2030-03", () => ({ gestao: null }))'); assert.equal(r.resumo.venda, 7); assert.equal(r.guardado, '2030-04-10'); assert.deepEqual(r.meses, ['2030-03', '2030-04']);
assert.equal(roda('dadosRelatorio_("", () => ({ gestao: null }))').mes, '2030-04', 'abre no último mês que acabou'); assert.equal(roda('dadosRelatorio_("2030-05", () => ({ gestao: null }))').mes, '2030-04');
g.G4 = G({ cmv: [{ ate: '2030-04-30', p: 0.3, meta: 0.32 }] }); vm.runInContext("rmPlanilha_=()=>({dias:[],conf:{},ifoodAte:'',estimados:[]})", g);
for (let i = 0; i < 2; i++) roda('dadosRelatorio_("2030-04", () => ({ gestao: G4, vendas: [], metas: [], compras: [] }))');
assert.deepEqual(gravou, [6]); assert.equal(linhas.length, 3);

// Vendas: a linha marcada "não trocar" fica como está, mesmo com fechamento de teste no app; a outra é atualizada.
const lv = ['(não trocar)', 'app'].map((o, i) => [new Date(dias[i] + 'T12:00:00Z'), 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 'Notas da Linx ' + o]), mexeu = [];
const abaV = { getLastRow: () => 5, getRange: (a, b, n, c) => ({ getValues: () => lv.slice(a - 4, a - 4 + n).map(l => l.slice(0, c)), setValues: () => { mexeu.push(a); } }) };
g.gv = { getSheetByName: () => abaV, getSpreadsheetTimeZone: () => 'UTC' }; g.xv = { vendas: [0, 1].map(i => ({ d: dias[i], din: 50 })) };
vm.runInContext("gsVendas_(gv, xv, '2030-03')", g); assert.deepEqual([...new Set(mexeu)], [5]);
console.log('Relatório do mês OK');
