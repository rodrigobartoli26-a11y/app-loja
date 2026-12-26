// Rotina.gs e o ✓ dos itens, com uma planilha de mentira. Uso: node testes/rotina.js
const fs = require('fs'), vm = require('vm'), path = require('path'), assert = require('assert');
const aba = l => ({ l, getLastRow: () => l.length, appendRow: r => l.push(r), getName: () => 'x', getSheetId: () => 1,
  getRange: (a, b, n = 1, m = 1) => ({ getValues: () => l.slice(a - 1, a - 1 + n).map(r => [...Array(m)].map((_, j) => r[b - 1 + j] === undefined ? '' : r[b - 1 + j])),
    setValue: v => { l[a - 1][b - 1] = v; }, setValues: v => v.forEach((r, i) => r.forEach((x, j) => { l[a - 1 + i][b - 1 + j] = x; })) }) });
const L = [['ID'], ['sem', 'Pedido', 'Toda semana', '2026-12-28', 'Sim', 'Rodrigo', '', 'Sim', '#pedido', 'Depois da contagem'], ['gord', 'Gordura', 'A cada 2 meses', 'sem data', 'Sim', 'Rodrigo', '', 'Sim', 'javascript:x', ''],
  ['email-1', 'Auditoria', 'Uma vez só', '2026-12-20', 'Sim', 'E-mail', '', 'Sim', 'https://mail.google.com/x', ''], ['eq', 'Da equipe', 'Todo mês', '2026-12-20', 'Sim', 'Rodrigo', '', 'Não'], ['eq2', 'Equipe sem data', 'Todo mês', 'sem data', 'Sim', 'Rodrigo', '', 'Não'], ['off', 'Apagado', 'Todo mês', '2026-12-20', 'Não', 'Rodrigo', '', 'Sim']];
const abas = { Lembretes: aba(L), 'Pendências': aba([['ID']]) };
const g = vm.createContext({ console, Date, SpreadsheetApp: { flush() {} }, Utilities: { formatDate: d => d.toISOString().slice(0, 10) } }), pasta = path.join(__dirname, '..', 'apps-script');
fs.readdirSync(pasta).filter(f => f.endsWith('.gs')).forEach(f => vm.runInContext(fs.readFileSync(path.join(pasta, f), 'utf8'), g, { filename: f }));
g.ss = { getSheetByName: n => abas[n] || null, getSpreadsheetTimeZone: () => 'UTC' };
g.gente = { sup: { nome: 'Sup', papel: 'Supervisora' }, rod: { nome: 'Rodrigo', papel: 'Gestão' } };
g.av = [{ gestao: true, tipo: 'critico', titulo: 'Contas', ir: 'financeiro' }, { gestao: true, titulo: 'Preço', ciente: ['x'] }, { gestao: true, titulo: 'Depositar', tipo: 'critico', ciente: ['x'], abertos: [] }, { gestao: true, titulo: 'Com Ana', banco: {} },
  { gestao: true, titulo: '16 pendências', ir: 'pendencias' }, { gestao: true, rotina: true, titulo: 'Minha rotina' }, { titulo: 'Da loja' }, { feito: [], titulo: 'Rotinas' }];
vm.runInContext(`planilha_ = () => ss; pessoaDoToken_ = t => gente[t] || null; avisos_ = () => av; hoje_ = (s, d) => d ? d.toISOString().slice(0, 10) : '2026-12-26';
  abaContas_ = () => ({}); contas_ = () => [{ venc: '2026-12-26', valor: 5 }, { venc: '2026-12-30', valor: 10 }, { venc: '2027-01-02', valor: 1.5 }, { venc: '2027-01-03', valor: 7 }]; fixas_ = () => ({ abertas: [] });`, g);
const f = (n, d) => { g.d = d; return JSON.parse(JSON.stringify(vm.runInContext(n, g))); }, ler = t => f('lerComPin_(d)', { token: t, que: 'rotina' });
assert(ler('sup').sessao && ler('x').sessao, 'só a Gestão');
let r = ler('rod'); assert.deepStrictEqual(r.itens.map(x => [x.id, x.proxima, x.abrir]), [['gord', '', ''], ['email-1', '2026-12-20', 'https://mail.google.com/x'], ['sem', '2026-12-28', '#pedido']]);
assert.deepStrictEqual(r.auto.map(a => [a.t, a.ir, a.hoje]), [['Contas', 'financeiro', true], ['Depositar', 'inicio', true], ['16 pendências', 'pendencias', false], ['2 contas vencem nos próximos 7 dias', 'financeiro', false]]);
assert.strictEqual(r.auto[3].sub, 'R$ 11,50');
assert.deepStrictEqual(f('avisosRotina_(ss)').map(a => [a.titulo, a.sub, a.tipo]), [['Minha rotina: 1 atrasado', 'Auditoria', 'critico']]);
assert.deepStrictEqual(f('listaPendencias_({ papel: "Gestão", nome: "Rodrigo" })').lembretes.map(x => x.id), ['eq'], 'os da Gestão não ficam em Pendências');
// ✓: sem data conta a partir de hoje; avulso sai e a linha fica (não entra de novo); repetido não anda duas vezes.
const feito = (lembrete, prevista, dia) => f('lembreteFeito_("i' + Math.random() + '", d)', { lembrete, prevista, quem: 'Rodrigo', quando: dia + 'T12:00:00Z' });
feito('gord', '', '2026-12-26'); assert.deepStrictEqual([L[2][3], L[2][6]], ['2027-02-26', '2026-12-26']);
assert(feito('gord', '', '2026-12-26').repetido && L[2][3] === '2027-02-26');
feito('email-1', '2026-12-20', '2026-12-26'); assert(L[3][4] === 'Não' && L.length === 7);
feito('sem', '2026-12-28', '2027-01-02'); assert.strictEqual(L[1][3], '2027-01-04', 'atrasou 5 dias: continua segunda');
const px = (a, b, c) => { g.a = [a, b, c]; return vm.runInContext('lembProxima_(...a)', g); };
assert.deepStrictEqual([px('2026-12-28', '2026-12-26', 'Toda semana'), px('2026-12-28', '2027-01-04', 'Toda semana'), px('2027-01-05', '2027-01-20', 'Todo mês'), px('2027-01-31', '2027-01-31', 'Todo mês'), px('2026-12-01', '2026-12-20', 'A cada 15 dias'), px('2026-12-01', '2026-12-03', 'A cada 15 dias')],
  ['2027-01-04', '2027-01-11', '2027-02-05', '2027-02-28', '2027-01-04', '2026-12-16']);
r = f('lembreteAdm_(d)', { token: 'rod', rotina: true, op: 'salvar', id: 'sem', oque: 'Pedido novo', freq: 'Toda semana', proxima: '2027-01-05', soGestao: true });
assert(r.auto === null && r.itens.find(x => x.id === 'sem').nota === 'Depois da contagem' && L[1][1] === 'Pedido novo', 'mudar mantém onde abrir e o detalhe');
assert(!f('lembreteAdm_(d)', { token: 'sup', rotina: true, op: 'apagar', id: 'sem' }).ok);
console.log('Rotina.gs OK');
