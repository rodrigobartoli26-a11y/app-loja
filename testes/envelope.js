// Lacre do envelope (Fechamento.gs) e lista para depósito (Envelope.gs) com planilhas de mentira. Uso: node testes/envelope.js
const fs = require('fs'), vm = require('vm'), path = require('path'), assert = require('assert');
const txt = v => typeof v === 'string' && v[0] === "'" ? v.slice(1) : v; // o ' da frente some na planilha
const aba = (l, larg = 40) => ({ l, getName: () => 'x', getSheetId: () => 1, getLastRow: () => l.length, getMaxColumns: () => larg, appendRow: r => l.push(r.map(txt)), insertColumnsAfter: (a, n) => { larg += n; }, setFrozenRows() {},
  getRange: (a, b, n = 1, m = 1) => { assert(b + m - 1 <= larg, 'fora da planilha'); const cel = { getValue: () => (l[a - 1] || [])[b - 1] === undefined ? '' : l[a - 1][b - 1],
    getValues: () => [...Array(n)].map((_, i) => [...Array(m)].map((_, j) => (l[a - 1 + i] || [])[b - 1 + j] === undefined ? '' : l[a - 1 + i][b - 1 + j])),
    setValue: v => { l[a - 1][b - 1] = txt(v); return cel; }, setValues: v => { v.forEach((r, i) => r.forEach((x, j) => { l[a - 1 + i][b - 1 + j] = txt(x); })); return cel; },
    setFontWeight: () => cel, setBackground: () => cel, setFontColor: () => cel }; return cel; } });
const g = vm.createContext({ console, Date, Utilities: { formatDate: d => d.toISOString().slice(0, 10) } }), pasta = path.join(__dirname, '..', 'apps-script');
fs.readdirSync(pasta).filter(f => f.endsWith('.gs')).forEach(f => vm.runInContext(fs.readFileSync(path.join(pasta, f), 'utf8'), g, { filename: f }));
const roda = c => vm.runInContext(c, g), cab = roda('FECH_CAB.slice(0, 33)');
const F = aba([[...cab]], 33), X = aba([[], [], [], [new Date('2030-01-01T00:00:00Z'), 'Envelope', '', '', 0]]);
g.ss = { getSheetByName: n => n === 'Fechamentos de caixa' ? F : null, getSpreadsheetTimeZone: () => 'UTC' };
g.gs = { getSheetByName: () => X, getSpreadsheetTimeZone: () => 'UTC' };
g.SpreadsheetApp = { openById: () => g.gs };
roda("planilha_ = () => ss; pastaFechamentos_ = () => ({}); semCaixa_ = () => []; const hj = hoje_; hoje_ = (s, d) => d ? hj(s, d) : '2026-12-26';");

// Leitura do número
const le = t => { g.t = t; return roda('lacreDoTexto_(t)'); };
assert.strictEqual(le('LOJA DATA MOVIMENTO\n10477375\nVALOR R$ 350,00 22/12/2026\n10477375\nDESDE 1974 10/2017'), '10477375');
assert.strictEqual(le('Nº 0012345\nR$ 1.350,00\nCNPJ 12.345.678/0001-90\nTel (98) 99999-1234'), '0012345', 'guarda os zeros; ignora CNPJ e telefone');
assert.strictEqual(le('AB1234567 valor 250,00'), 'AB1234567');
assert.strictEqual(le('Lacre: 555666\n777888'), '555666', 'o que vem depois de "Lacre" ganha');
assert.strictEqual(le('555666\n777888'), '', 'na dúvida não escolhe');
assert.strictEqual(le('350,00 Thalia 22/12'), '');

// Gravar, repetir e corrigir
const fecha = (id, data, envelope, lacre, mais) => { g.id = id; g.d = { data, quem: 'Ana', envelope, lacre, alertas: [], ...mais }; return roda('gravarFechamento_(id, d)'); };
assert(fecha('1-a', '2026-12-22', 200, '0012345').ok);
assert.deepStrictEqual([F.l[0][33], F.l[1][33]], ['Lacre do envelope', '0012345'], 'cria a coluna e guarda os zeros');
fecha('2-a', '2026-12-23', 150.5, '12345'); assert(/o lacre 12345 já estava no caixa de 22\/12/.test(F.l[2][27]), 'repetido avisa');
fecha('3-a', '2026-12-23', 150.5, '0012346', { corrige: '2-a', motivo: 'número errado' });
assert(F.l[2][33] === '0012346' && /Lacre 12345 → 0012346/.test(F.l[2][32]) && !/já estava/.test(F.l[2][27]));
fecha('4-a', '2026-12-23', 150.5, undefined, { corrige: '2-a', motivo: 'app antigo' }); assert.strictEqual(F.l[2][33], '0012346', 'versão antiga não apaga o lacre');
fecha('5-a', '2026-12-24', 0, '');
assert.deepStrictEqual(JSON.parse(roda('JSON.stringify(dadosFechamento_().lacres)')), [{ d: '2026-12-22', n: '0012345' }, { d: '2026-12-23', n: '0012346' }]);

// Lista para depositar
const dia = d => new Date(d + 'T00:00:00Z'), env = () => JSON.parse(roda('JSON.stringify(envelopes_(ss))'));
X.l.push([dia('2026-12-10'), 'Envelope', 'Lacre nº 0012340', '', 300], [dia('2026-12-11'), 'Envelope', '', '', 100.1], [dia('2026-12-22'), 'Envelope', '', '', 999, '', '', '', 'app']);
let e = env(); const soma = () => Math.round(e.abertos.reduce((s, x) => s + x.v, 0) * 100) / 100;
assert.deepStrictEqual(e.abertos.map(x => [x.d, x.v, x.lacre]), [['2026-12-10', 300, '0012340'], ['2026-12-11', 100.1, ''], ['2026-12-22', 200, '0012345'], ['2026-12-23', 150.5, '0012346']]);
assert(soma() === 750.6 && e.guardado === 750.6);
X.l.push([dia('2026-12-24'), 'Depósito', '', '', 450.1]); e = env();
assert.deepStrictEqual(e.abertos.map(x => [x.d, x.v, x.de]), [['2026-12-22', 150, 200], ['2026-12-23', 150.5, 0]], 'os mais antigos saem primeiro');
assert.strictEqual(soma(), e.guardado);
X.l.push([dia('2026-12-25'), 'Depósito', '', '', 9999]); e = env(); assert.deepStrictEqual([e.abertos.length, e.guardado], [0, 0]);
console.log('Envelope.gs OK');
