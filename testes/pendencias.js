// Pendencias.gs (urgente, corrigir, excluir) com uma planilha de mentira. Uso: node testes/pendencias.js
const fs = require('fs'), vm = require('vm'), path = require('path'), assert = require('assert');
const aba = l => ({ l, getLastRow: () => l.length, appendRow: r => l.push(r), deleteRow: n => l.splice(n - 1, 1),
  getRange: (a, b, n = 1, m = 1) => ({ getValues: () => l.slice(a - 1, a - 1 + n).map(r => [...Array(m)].map((_, j) => r[b - 1 + j] === undefined ? '' : r[b - 1 + j])),
    setValue: v => { l[a - 1][b - 1] = v; }, setValues: v => v.forEach((r, i) => r.forEach((x, j) => { l[a - 1 + i][b - 1 + j] = x; })) }) });
const linha = (id, quem, st = 'Aberta') => [id, new Date('2030-01-10T12:00:00Z'), quem, 'Item ' + id, 'Outro', 'Não', '', st, '', '', ''];
const abas = { 'Pendências': aba([['ID'], linha('a', 'Ana'), linha('b', 'Bia'), linha('c', 'Ana', 'Resolvida')]), 'Excluídos': aba([['Dia']]) };
const g = vm.createContext({ console, Date, Utilities: { formatDate: d => d.toISOString().slice(0, 10) } }), pasta = path.join(__dirname, '..', 'apps-script');
fs.readdirSync(pasta).filter(f => f.endsWith('.gs')).forEach(f => vm.runInContext(fs.readFileSync(path.join(pasta, f), 'utf8'), g, { filename: f }));
g.ss = { getSheetByName: n => abas[n] || null, getSpreadsheetTimeZone: () => 'UTC' };
g.gente = { ana: { nome: 'Ana', papel: 'Equipe' }, sup: { nome: 'Sup', papel: 'Supervisora' }, rod: { nome: 'Rodrigo Bartoli', papel: 'Gestão' } };
vm.runInContext('planilha_ = () => ss; pessoaDoToken_ = t => gente[t] || null; pessoas_ = () => Object.values(gente);', g);
const vai = (token, op, idPend, mais) => { g.d = { token, op, idPend, ...mais }; return vm.runInContext('pendenciaMudar_(d)', g); }, P = abas['Pendências'].l, X = abas['Excluídos'].l;

assert(vai('ninguem', 'excluir', 'a').sessao, 'sem PIN não muda');
assert(!vai('ana', 'urgente', 'a', { urgente: true }).ok && !vai('sup', 'urgente', 'a', { urgente: true }).ok && P[1][5] === 'Não', 'urgente é só da Gestão');
let r = vai('rod', 'urgente', 'b', { urgente: true }); assert(r.ok && P[2][5] === 'Sim' && r.abertas[0].id === 'b', 'urgente vai para o topo');
assert(vai('rod', 'urgente', 'b', { urgente: false }).ok && P[2][5] === 'Não');
for (const op of ['corrigir', 'excluir']) for (const t of ['ana', 'sup']) assert(!vai(t, op, 'b', { oque: 'xxxx', tipo: 'Outro' }).ok, 'a dos outros não');
assert(P[2][3] === 'Item b' && P.length === 4);
assert(vai('ana', 'corrigir', 'a', { oque: '=Torneira pia', tipo: 'Limpeza', urgente: true }).ok);
assert.deepStrictEqual([P[1][3], P[1][4], P[1][5]], ['Torneira pia', 'Limpeza', 'Não'], 'corrige texto e tipo, nunca o urgente');
assert(!vai('ana', 'corrigir', 'a', { oque: 'x', tipo: 'Outro' }).ok && !vai('ana', 'excluir', 'c').ok, 'texto curto e já resolvida');
r = vai('ana', 'excluir', 'a'); assert(r.ok && !r.abertas.some(p => p.id === 'a') && P.length === 3);
assert.deepStrictEqual([X[1][0], X[1][2], X[1][3]], ['2030-01-10', 'Ana', 'Pendência: Torneira pia']);
assert(!vai('ana', 'excluir', 'a').ok && X.length === 2, 'duas vezes não repete');
assert(vai('rod', 'excluir', 'b').ok && P.length === 2, 'Gestão exclui qualquer uma');
// A equipe vê as abertas da equipe (também as da Gestão), as resolvidas só dela, e não recebe aviso das pendências; a Gestão vê tudo.
P.splice(1, 9, linha('a', 'Ana'), linha('b', 'Bia'), linha('c', 'Bia', 'Resolvida'), linha('d', 'Rodrigo'));
abas['Lembretes'] = aba([['ID'], ['l1', 'Caixa de gordura', 'Todo mês', '2020-01-10', 'Sim', 'Rodrigo', '', 'Não'], ['l2', 'Segredo', 'Todo mês', '2020-01-10', 'Sim', 'Rodrigo', '', 'Sim']]);
const ve = t => { g.d = { token: t, que: 'pendencias' }; const j = vm.runInContext('lerComPin_(d)', g); return [j.abertas.map(p => p.oque).sort().join(), j.resolvidas.length]; };
assert.deepStrictEqual([ve('ana'), ve('sup'), ve('rod')], [['Caixa de gordura,Item a,Item b,Item d', 0], ['Caixa de gordura,Item a,Item b,Item d', 1], ['Caixa de gordura,Item a,Item b,Item d', 1]]);
const av = papel => { g.papel = papel; return vm.runInContext('avisos_ = () => avisoPendencias_(); avisosPara_({ papel })', g).map(a => a.titulo).join(); };
assert.deepStrictEqual([av('Equipe'), av('Gestão')], ['Lembrete: Caixa de gordura', '4 pendências abertas']);
console.log('Pendencias.gs OK');
