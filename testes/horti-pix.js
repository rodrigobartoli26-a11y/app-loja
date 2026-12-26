// Hortifruti pago por Pix (HortiPix.gs) com planilhas de mentira e valores inventados. Uso: node testes/horti-pix.js
const fs = require('fs'), vm = require('vm'), path = require('path'), assert = require('assert');
const aba = l => ({ l, getLastRow: () => l.length, getName: () => 'x', getSheetId: () => 1, appendRow: r => l.push(r), deleteRow: n => l.splice(n - 1, 1), getRange: (a, b, n = 1, m = 1) => { const c = {
  getValue: () => (l[a - 1] || [])[b - 1] ?? '', getValues: () => [...Array(n)].map((_, i) => [...Array(m)].map((_, j) => (l[a - 1 + i] || [])[b - 1 + j] ?? '')), getFormulaR1C1: () => '', copyTo() {}, setNumberFormat: () => c, setFontWeight: () => c, setBackground: () => c, setFontColor: () => c,
  setValue: v => c.setValues([[v]]), setValues: v => { v.forEach((r, i) => r.forEach((x, j) => { (l[a - 1 + i] = l[a - 1 + i] || [])[b - 1 + j] = x; })); return c; } }; return c; } });
const g = vm.createContext({ console: { error: e => { throw e; }, log: console.log }, Date, Utilities: { formatDate: (d, f, m) => m === 'yyyy-MM-dd' ? d.toISOString().slice(0, 10) : d.toISOString(), parseDate: s => new Date(s + 'T00:00:00Z') } }), pasta = path.join(__dirname, '..', 'apps-script');
fs.readdirSync(pasta).filter(f => f.endsWith('.gs')).forEach(f => vm.runInContext(fs.readFileSync(path.join(pasta, f), 'utf8'), g, { filename: f }));
const roda = c => vm.runInContext(c, g), js = c => JSON.parse(roda('JSON.stringify(' + c + ') || "null"')), D = d => new Date(d + 'T00:00:00Z'), fuso = () => 'UTC';
const conta = (dia, oque, v, mais = {}) => ['SDI', D(dia), mais.venc || '', oque, 'HORTIFRUTI', v, mais.pago || '', '', mais.origem || '', '', ''];
const CP = [['UNID'], conta('2026-12-09', 'Eco Frutas nota de 09/12 (total R$ 20,00) – saldo', 10.1), conta('2026-12-12', 'Eco Frutas nota de 12/12', 20.2), conta('2026-12-16', 'Eco Frutas nota de 16/12 (morango, banana)', 30.3),
  conta('2026-12-10', 'Eco Frutas nota de 10/12', 99, { pago: D('2026-12-11') }), conta('2026-12-10', 'Eco Frutas boleto', 77, { venc: D('2026-12-30') }), conta('2026-12-17', 'Ricco nota de 17/12', 5), conta('2026-12-17', 'RR nota de 17/12', 500)];
const REC = [['ID']], abas = { Recebimentos: aba(REC), Baixas: aba([['Data']]), Consumo: aba([['', '']]) }, mails = [];
g.ss = { getSheetByName: n => abas[n] || null, getSpreadsheetTimeZone: fuso }; g.lanc = { getSheetByName: n => n === 'Contas à Pagar' ? g.cp : null, getSpreadsheetTimeZone: fuso }; g.cp = aba(CP);
g.SpreadsheetApp = { openById: () => g.lanc, flush() {}, CopyPasteType: {} }; g.MailApp = { sendEmail: (...a) => mails.push(a) }; g.Session = { getEffectiveUser: () => ({ getEmail: () => 'x' }) };
roda("planilha_ = () => ss; pessoaDoToken_ = t => ({ rod: { nome: 'Rodrigo', papel: 'Gestão' }, sup: { nome: 'Sup', papel: 'Supervisora' } })[t] || null; pastaNotas_ = () => null; carnesCruas_ = () => ({}); baixarPedidos_ = () => ({ achou: true, sobra: {} }); triturados_ = () => []; dadosFinanceiro_ = () => ({ ok: true, horti: hxGrupos_(contas_(lanc, cp)) });");
const grupos = () => js('hxGrupos_(contas_(lanc, cp))'), eco = () => grupos().find(x => x.forn === 'Eco Frutas');
const receber = (id, d) => { g.id = id; g.d = Object.assign({ quem: 'Ana', quando: '2026-12-26T15:00:00Z', tipo: 'Com nota', forn: 'Eco Frutas', dataNota: '2026-12-26', itens: [{ item: 'Alface', qtd: 2 }], vencimentos: [] }, d); return js('gravarRecebimento_(id, d)'); };

// Soma por fornecedor; paga, com vencimento (boleto) e de outro fornecedor ficam fora.
assert.deepStrictEqual(grupos().map(x => [x.forn, x.notas.length, x.total, x.faltam]), [['Eco Frutas', 3, 60.6, 2], ['Ricco', 1, 5, 4]]);
assert.deepStrictEqual(eco().notas.map(n => [n.d, n.det]), [['2026-12-09', 'saldo da nota de R$ 20,00'], ['2026-12-12', ''], ['2026-12-16', 'morango, banana']]);
assert.deepStrictEqual(js('avisosHorti_()'), []);
// Nota recebida pela equipe entra; reenvio, nota que já estava lançada, boleto, outro fornecedor e nota sem valor não.
receber('r1', { valor: 40.4, numero: '77' }); assert.strictEqual(eco().total, 101); assert(CP[8][8] === 'App Recebimento r1 p1' && CP[8][2] === '' && CP[8][3] === 'Eco Frutas nota de 26/12 (Alface)' && REC[1][11] === 'Vencimento lançado');
receber('r1', { valor: 40.4 }); receber('r2', { valor: 20.2, dataNota: '2026-12-12' }); receber('r3', { valor: 9, vencimentos: [{ data: '10/01/2027', valor: 9 }] }); receber('r4', { forn: 'RR', valor: 9 }); receber('r5', {});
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
console.log('Hortifruti por Pix OK');
