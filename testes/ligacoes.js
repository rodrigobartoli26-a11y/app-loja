// Ligacoes.gs com uma planilha de mentira. Uso: node testes/ligacoes.js
const fs = require('fs'), vm = require('vm'), path = require('path'), assert = require('assert');
const dia = d => new Date(d + 'T00:00:00Z'), pasta = path.join(__dirname, '..', 'apps-script');
let linhas, escrito;
const aba = { getRange: (a, c) => typeof a === 'string' ? { getValues: () => a === 'A4:A10' ? linhas.slice(0, 7).map(r => [r[0]]) : linhas } : { setValue: v => { escrito = [a, c, v.toISOString().slice(0, 10)]; } } };
let existe = true;
const g = vm.createContext({ console, Date, SpreadsheetApp: { openById: () => ({ getSheetByName: n => n === 'Ligações' && existe ? aba : null, getSpreadsheetTimeZone: () => 'UTC' }) },
  Utilities: { formatDate: d => d.toISOString().slice(0, 10), parseDate: dia } });
fs.readdirSync(pasta).filter(f => f.endsWith('.gs')).forEach(f => vm.runInContext(fs.readFileSync(path.join(pasta, f), 'utf8'), g, { filename: f }));
const roda = c => JSON.parse(vm.runInContext('JSON.stringify(' + c + ')', g));
const V = ['', '', '', '', '', ''], monta = (sg, sc, rob = '') => [['Degust', dia('2030-01-10'), '', 10, 'Em dia', 'fechamento'], ['Getnet', dia('2030-01-08'), rob, 10, sg, 'robô'], V, V, V, V, V, ['Validade', 'Vence em', '', '', 'Situação', ''], ['Certificado', dia('2030-02-27'), '', 30, sc, 'renovar o A1'], V];

linhas = monta('Em dia', 'Em dia');
assert.deepEqual(roda('avisosLigacoes_()'), []);
assert.equal(roda("ligacoes_(SpreadsheetApp.openById(''))").length, 3); // o título "Validade" não é ligação
linhas = monta('Atrasada', 'Renovar');
let a = roda('avisosLigacoes_()');
assert.equal(a.length, 2); assert.ok(a.every(x => x.dono && x.ciente.length === 1));
assert.equal(a[0].titulo, 'Dados parados: Getnet'); assert.match(a[0].sub, /só até 08\/01/); assert.match(a[1].sub, /vence em 27\/02, renovar o A1/);
linhas = monta('Robô parado', '#REF!', dia('2030-01-05'));
a = roda('avisosLigacoes_()'); assert.match(a[0].sub, /não roda desde 05\/01/); assert.equal(a.length, 2); // conta quebrada também avisa
vm.runInContext("hoje_=()=>'2030-01-20'; lgRobo_('Getnet')", g); assert.deepEqual(escrito, [5, 3, '2030-01-20']);
existe = false; assert.deepEqual(roda('avisosLigacoes_()'), []); vm.runInContext("lgRobo_('Getnet')", g);
console.log('Ligações OK');
