// Contagem.gs: diferenças do esperado (aba, e-mail e aviso) com uma planilha de mentira. Uso: node testes/contagem.js
const fs = require('fs'), vm = require('vm'), path = require('path'), assert = require('assert');
const col = s => [...s].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0);
const aba = (l, nome) => ({ l, getName: () => nome, getSheetId: () => nome, getLastRow: () => l.length, appendRow: r => l.push(r), setFrozenRows() {},
  getRange(a, b, n = 1, m = 1) {
    if (typeof a === 'string') { const x = a.match(/^([A-Z]+)(\d+)(?::([A-Z]+)(\d+))?$/); b = col(x[1]); n = x[4] ? x[4] - x[2] + 1 : 1; m = x[3] ? col(x[3]) - b + 1 : 1; a = +x[2]; }
    const ler = () => [...Array(n)].map((_, i) => [...Array(m)].map((_, j) => { const v = (l[a - 1 + i] || [])[b - 1 + j]; return v === undefined ? '' : v; }));
    const est = { setFontWeight: () => est, setBackground: () => est, setFontColor: () => est, getValues: ler, getValue: () => ler()[0][0], setValues: v => v.forEach((r, i) => { l[a - 1 + i] = l[a - 1 + i] || []; r.forEach((x, j) => { l[a - 1 + i][b - 1 + j] = x; }); }) };
    return est;
  } });
const D = h => new Date('2030-01-' + h + ':00Z'), cad = (n, forn) => [n, 'pacote', forn || 'Mateus', 1, 5, 1, 'Sim', '', '', 'Equipe'];
const abas = {}, cria = (n, l) => (abas[n] = aba(l, n));
cria('Cadastro', [['Item'], cad('Sal'), cad('Leite'), cad('Queijo'), cad('Novo'), cad('Massa Integral', 'Interno')]);
cria('Contagem', [['F', 'Item'], ['', 'Sal', '', 8], ['', 'Leite', '', 50], ['', 'Queijo', '', 10]]);
cria('Consumo', [[], [], [], ['', D('01T20:00')]]);
cria('Baixas', [['Data'], [D('01T10:00'), 'A', 'Sal', 5, 'Baixa'], [D('03T10:00'), 'A', 'Leite', 24, 'Entrada'], [D('04T10:00'), 'A', 'Leite', 30, 'Baixa'], [D('08T23:00'), 'A', 'Queijo', 4, 'Baixa']]);
const props = {}, mails = [], P = { getProperty: k => props[k] || null, setProperty: (k, v) => { props[k] = v; } };
const g = vm.createContext({ console, Date, props, mails, PropertiesService: { getScriptProperties: () => P }, Session: { getEffectiveUser: () => ({ getEmail: () => 'x@x' }) },
  MailApp: { sendEmail: (...a) => mails.push(a) }, Utilities: { formatDate: d => d.toISOString().slice(0, 10) } }), pasta = path.join(__dirname, '..', 'apps-script');
fs.readdirSync(pasta).filter(f => f.endsWith('.gs')).forEach(f => vm.runInContext(fs.readFileSync(path.join(pasta, f), 'utf8'), g, { filename: f }));
let quebra = false;
props.AJUSTES = JSON.stringify({ difPct: 0, difMin: 0 }); // sem margem; a margem é testada à parte
g.ss = { getSheetByName: n => abas[n] || null, insertSheet: n => cria(n, []), getSpreadsheetTimeZone: () => 'UTC' };
g.processa = (ss, nv) => { abas.Contagem.l.slice(1).forEach(r => { r[3] = Number(nv[r[1]][0]); }); if (quebra) throw new Error('caiu'); abas.Consumo.l[3][1] = new Date(abas.Consumo.l[3][1].getTime() + 6048e5); };
vm.runInContext('planilha_ = () => ss; processarContagem_ = processa;', g);
const grava = (id, valores, quando) => { g.d = { quem: 'Ana', quando, valores }; return vm.runInContext(`gravarContagem_('${id}', d)`, g); }, avisos = () => vm.runInContext('avisosContagem_(ss)', g);
const agora = Date.now; g.Date.now = () => +D('08T22:00');

// Cai no meio e a fila manda de novo: as diferenças são contra a contagem anterior, uma vez só. A baixa depois da contagem não entra na conta.
quebra = true; assert.throws(() => grava('c1', { Sal: 8, Leite: 40, Queijo: 12.5, Novo: 3 }, D('08T20:00').toISOString())); assert(!mails.length);
quebra = false; assert(grava('c1', { Sal: 8, Leite: 40, Queijo: 12.5, Novo: 3 }, D('08T20:00').toISOString()).ok);
const X = abas['Diferenças da contagem'].l;
assert.deepStrictEqual(X.slice(1).map(r => r.slice(2, 9)), [['Leite', 44, 40, -4, 50, 24, 30], ['Queijo', 10, 12.5, 2.5, 10, 0, 0]]);
assert(mails.length === 1 && /2 itens diferentes/.test(mails[0][1]) && /Queijo: deveria ter 10, contou 12,5 \(▲ sobrou 2,5/.test(mails[0][2]) && /▼ faltou 4/.test(mails[0][3].htmlBody));
assert(grava('c1', {}).repetido && X.length === 3 && mails.length === 1, 'reenvio não repete');
let a = avisos()[0]; assert(a.gestao && a.titulo === 'Contagem semanal: 2 itens diferentes' && a.diferencas[0].n === 'Queijo' && a.ciente[0] === 'contagem|c1');
// Margem de partida (10% ou 1): o leite (faltou 4 de 44) sai da cobrança; com preço, a maior em R$ vem primeiro.
delete props.AJUSTES; assert.deepStrictEqual(avisos()[0].diferencas.map(x => x.n), ['Queijo']);
props.AJUSTES = JSON.stringify({ difPct: 5, difMin: 1 }); const L = abas.Cadastro.l.find(r => r[0] === 'Leite'); L[20] = 1; L[21] = 30;
assert.deepStrictEqual(avisos()[0].diferencas.map(x => [x.n, x.rs]), [['Leite', 120], ['Queijo', 0]]); assert(Array.isArray(avisos()[0].semBaixa));
props.AJUSTES = JSON.stringify({ difPct: 0, difMin: 0 });
// Tudo igual: nem linha nem e-mail, e o aviso volta a ser o de contagem feita.
abas.Baixas.l.length = 1; assert(grava('c2', { Sal: 8, Leite: 40, Queijo: 12.5, Novo: 3 }, D('08T21:00').toISOString()).ok);
a = avisos()[0]; assert(X.length === 3 && mails.length === 1 && /^Contagem semanal feita/.test(a.titulo) && !a.diferencas);
Date.now = agora; assert.strictEqual(vm.runInContext("massaTxt_('Massa Tradicional', 300) + massaTxt_('Massa Integral', 10) + massaTxt_('Massa Tradicional Mini', 25)", g), '10 pacotes (300 massas)1 pacote (10 massas)2,5 pacotes (25 massas)');
console.log('Contagem.gs OK');
// Massas: o mínimo do Cadastro é em pacotes e vai para o app em massas; o rendimento aparece em pacotes.
g.linhaM = ['Massa Tradicional', 'pacote 30un', 'Interno', 5, 16]; abas.Cadastro.l.push(g.linhaM);
let ms = vm.runInContext('dadosApp2_()', g).massas; assert.deepStrictEqual(ms.map(m => [m.item, m.min]), [['Massa Integral', 10], ['Massa Tradicional', 150]]);
g.d = { quem: 'Ana', linhas: [{ item: 'Massa Tradicional', rodei: 300, tem: 300 }], rodadas: [{ quem: 'Ana', massa: 'Massa Tradicional', baldes: 5, discos: 300, mini: 20 }] };
assert(vm.runInContext("gravarMassas_('m1', d)", g).ok); assert.strictEqual(abas['Rodadas de massa'].l[1][6], 64);
assert.strictEqual(vm.runInContext("rendTrad_(ss.getSheetByName(RODADAS_ABA))[0].d", g), 320);
console.log('Massas OK');
