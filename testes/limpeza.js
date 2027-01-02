// Limpeza do dia nos avisos (Rotinas.gs, Equipe.gs) com uma planilha de mentira. Uso: node testes/limpeza.js
const fs = require('fs'), vm = require('vm'), path = require('path'), assert = require('assert');
const aba = l => ({ l, getLastRow: () => l.reduce((n, r, i) => r.some(x => x !== '' && x !== undefined) ? i + 1 : n, 0), appendRow: r => l.push(r),
  getRange(a, b, n = 1, m = 1) {
    const poe = (i, j, v) => { while (l.length < a + i) l.push([]); l[a - 1 + i][b - 1 + j] = v; };
    const r = { getValues: () => [...Array(n)].map((_, i) => [...Array(m)].map((_, j) => { const v = (l[a - 1 + i] || [])[b - 1 + j]; return v === undefined ? '' : v; })), getValue: () => r.getValues()[0][0],
      setValues: v => { v.forEach((x, i) => x.forEach((y, j) => poe(i, j, y))); return r; }, setValue: v => { poe(0, 0, v); return r; }, setFormula: v => { poe(0, 0, v); return r; }, setNumberFormat: () => r };
    return r;
  } });
const abas = { Checklists: aba([['ID']]), 'Horários dos avisos': aba([['Código']]) }, props = {};
let agora = '2026-12-28T12:00:00Z'; // segunda
class Dia extends Date { constructor(...a) { super(...(a.length ? a : [agora])); } static now() { return Date.parse(agora); } }
const iso = d => new Date(d).toISOString(), g = vm.createContext({ console, Date: Dia, PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k] || null, setProperty: (k, v) => { props[k] = v; } }) },
  Utilities: { formatDate: (d, tz, f) => f === 'yyyy-MM-dd' ? iso(d).slice(0, 10) : f === 'H:mm' || f === 'HH:mm' ? iso(d).slice(11, 16) : iso(d), newBlob: t => ({ getBytes: () => Buffer.from(t) }) } });
const pasta = path.join(__dirname, '..', 'apps-script');
fs.readdirSync(pasta).filter(f => f.endsWith('.gs')).forEach(f => vm.runInContext(fs.readFileSync(path.join(pasta, f), 'utf8'), g, { filename: f }));
g.ss = { getSheetByName: n => abas[n] || null, getSpreadsheetTimeZone: () => 'UTC' };
vm.runInContext(`planilha_ = () => ss; aba_ = (s, n) => s.getSheetByName(n); abaFech_ = () => null; semCaixa_ = () => []; abaEquipe_ = () => null; pessoas_ = () => []; pessoaDoToken_ = () => ({ nome: 'Rodrigo', papel: 'Gestão' });`, g);
const f = (c, d) => { g.d = d; return JSON.parse(JSON.stringify(vm.runInContext(c, g) || null)); };
const ve = papel => { g.papel = papel; return f('avisos_ = () => avisosRotinas_(ss); avisosPara_({ papel })').filter(a => /impeza/.test(a.titulo)).map(a => [a.titulo, a.sub, a.tipo, a.aba]); };
const HOR = abas['Horários dos avisos'].l, feita = (quando, feitos, total) => abas.Checklists.l.push(['x', new Dia(quando), 'Ana', 'Limpeza do dia', feitos, total]);

// Listas de partida (nunca salvou): iguais às do app.
const conf = vm.createContext({ window: {} }); vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', 'config.js'), 'utf8'), conf);
const nomes = o => Object.keys(o).map(k => [k, o[k].map(x => x.t).join()]).join(';');
assert.strictEqual(nomes(f('LIMPEZAS_PADRAO')), nomes(conf.window.CONFIG.CHECKLISTS.limpezas));

// Lista de partida: dia que ganhou limpeza em 01/01 não conta os anteriores como não feitos.
assert.deepStrictEqual([f('temLimpeza_(2, "2026-12-29")'), f('temLimpeza_(2, "2027-01-05")'), f('temLimpeza_(1, "2026-12-28")')], [null, true, true]);
// O resto do teste usa uma lista própria, para não mudar quando a da loja mudar.
props.CHECKLISTS = JSON.stringify({ v: 2, abertura: [{ t: 'a' }], fechamento: [{ t: 'b' }], limpezas: { 0: [{ t: 'Limpeza do estoque' }], 1: [{ t: 'Limpeza do freezer' }, { t: 'Limpeza da geladeira' }] } });

const pend = [['Limpeza do dia pendente', 'até as 20h: freezer, geladeira', '', 'limpeza']];
assert.deepStrictEqual([ve('Equipe'), ve('Supervisora'), ve('Gestão')], [pend, pend, []], 'no prazo: só a equipe e a supervisora');
agora = '2026-12-28T09:00:00Z'; assert.deepStrictEqual(ve('Equipe'), [], 'antes das 10h ainda não lembra');
agora = '2026-12-28T20:10:00Z'; const atr = [['Limpeza do dia não feita', 'passou das 20h: freezer, geladeira', 'critico', 'limpeza']];
assert.deepStrictEqual([ve('Equipe'), ve('Gestão')], [atr, atr], 'atrasada: todos');
feita('2026-12-28T20:15:00Z', 1, 2); assert.deepStrictEqual(ve('Gestão'), [], 'enviada: sai');

// Terça não tem limpeza: nem aviso, nem rotina do dia.
agora = '2026-12-29T21:00:00Z'; assert.deepStrictEqual(ve('Equipe'), []); assert(!f('rotinasHoje_(ss)').some(x => x.k === 'limpeza'));
let h = f('rotinasHistorico_(ss, "2026-12-29")').semFazer; const da = d => (h.find(x => x.d === d) || { falta: [] }).falta.filter(x => x.n === 'Limpeza do dia');
assert.deepStrictEqual([da('2026-12-28'), da('2026-12-27')], [[{ n: 'Limpeza do dia', faltaram: 1 }], []], 'domingo 27/12 é de antes: não conta');

// Aba do widget: linha 7, só os dias com limpeza, sem mexer nas cinco primeiras.
f('gravarHorarios_()'); assert.deepStrictEqual(HOR.slice(1, 7).map(r => r[0]), ['abertura', 'horti', 'massas', 'fechamento', 'caixa', 'limpeza']);
assert.deepStrictEqual([HOR[6].slice(0, 5), HOR[6][8], HOR[5][8]], [['limpeza', 'Checklist de limpeza', 20, 0, '0,1'], 'limpeza', '']); assert(/"Limpeza do dia"/.test(HOR[6][5]));

// Terça ganha limpeza depois das 20h: começa amanhã, e as terças de antes não contam. Domingo fica vazio.
const it = t => [{ t }], salva = limpezas => f('equipeAdm_(d)', { op: 'checklists', checklists: { abertura: it('a'), fechamento: it('b'), limpezas } });
assert(salva({ 1: it('Limpeza do freezer'), 2: it('Coifa') }).ok);
assert.deepStrictEqual(JSON.parse(props.CHECKLISTS).limpezasDesde, { 2: '2026-12-30' }); assert.strictEqual(HOR[6][4], '1,2'); assert.deepStrictEqual(ve('Equipe'), []);
agora = '2027-01-05T15:00:00Z'; assert.deepStrictEqual(ve('Equipe'), [['Limpeza do dia pendente', 'até as 20h: coifa', '', 'limpeza']]);
assert(salva({ 1: it('Limpeza do freezer'), 2: it('Coifa nova') }).ok); assert.deepStrictEqual(JSON.parse(props.CHECKLISTS).limpezasDesde, { 2: '2026-12-30' }, 'mudar o texto não reinicia');
h = f('rotinasHistorico_(ss, "2027-01-05")').semFazer; assert.deepStrictEqual([da('2026-12-29').length, da('2027-01-04').length], [0, 1]);

// Hora mudada nos Ajustes, "não avisar" e nenhuma limpeza na lista.
assert(f('equipeAdm_(d)', { op: 'ajustes', ajustes: { rotinas: { limpeza: { ate: 14, antes: 2, dias: [0, 1, 2, 3, 4, 5, 6] } } } }).ok); assert.strictEqual(ve('Gestão')[0][1], 'passou das 14h: coifa nova');
assert(f('equipeAdm_(d)', { op: 'ajustes', ajustes: { rotinas: { limpeza: { ate: null, antes: 2, dias: [1] } } } }).ok); assert.deepStrictEqual(ve('Equipe'), []);
assert(salva({}).ok); assert.deepStrictEqual([HOR[6].slice(0, 6).join(''), HOR[6][8]], ['', ''], 'linha vazia para o widget');
// 25/12 e 01/01: a loja abre (Rodrigo, 01/01/2027); rotinas e caixa são cobrados como nos outros dias.
agora = '2027-01-01T23:30:00Z'; assert(f('rotinasHoje_(ss)').filter(x => x.k !== 'limpeza').every(x => x.devida && x.atrasado));
h = f('rotinasHistorico_(ss, "2027-01-01")'); assert(!h.fechada && h.semFazer.some(x => x.d === '2026-12-25'));
g.sf = aba([['Data'], [new Dia('2026-12-24T12:00:00Z')], [new Dia('2026-12-26T12:00:00Z')]]);
assert.deepStrictEqual(f('(abaFech_ = () => sf, caixasAbertos_(ss))'), ['2026-12-25', '2026-12-27', '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31']);
// Rotina da loja (v0.108.0): ordem do dia, "A seguir" só para a equipe e contagem no domingo.
f('(abaFech_ = () => null, 0)'); delete props.AJUSTES; delete props.CHECKLISTS;
const av = papel => { g.papel = papel; return f('avisos_ = () => avisosRotinas_(ss); avisosPara_({ papel })').map(a => a.titulo); }, tela = () => f('rotinasTela_(ss)');
agora = '2027-01-04T16:30:00Z'; abas.Checklists.l.push(['y', new Dia('2027-01-04T10:42:00Z'), 'Ana', 'Abertura', 15, 15]);
assert.deepStrictEqual(tela().map(x => x.k), ['abertura', 'limpeza', 'horti', 'massas', 'caixa', 'fechamento']); assert(tela()[0].ok && tela()[0].quem === 'Ana' && tela()[1].det === 'armários (dentro e fora) e do freezer, expositor');
assert.deepStrictEqual(av('Equipe'), ['Limpeza do dia pendente', 'Contagem do hortifruti pendente', 'Contagem das massas pendente', 'A seguir: Fechamento de caixa']);
assert.deepStrictEqual(av('Gestão'), ['Contagem do hortifruti pendente', 'Contagem das massas pendente']);
agora = '2027-01-05T10:15:00Z'; assert.deepStrictEqual(av('Equipe'), ['Checklist de abertura pendente', 'Limpeza do dia pendente', 'A seguir: Hortifruti']);
agora = '2027-01-03T15:00:00Z'; assert(tela().some(x => x.k === 'contagem' && x.lembra) && av('Equipe').includes('Contagem semanal: fazer hoje') && !av('Gestão').some(x => /semanal/.test(x)));
agora = '2027-01-03T21:00:00Z'; assert(av('Gestão').includes('Contagem semanal não feita'));
props.CONT_ULTIMA = JSON.stringify({ quando: Date.parse('2027-01-03T21:05:00Z'), quem: 'Ana' }); assert(tela().find(x => x.k === 'contagem').ok && !av('Gestão').some(x => /semanal/.test(x)));
agora = '2027-01-05T12:00:00Z'; assert(!f('rotinasHistorico_(ss, "2027-01-05")').semFazer.find(x => x.d === '2026-12-27').falta.some(x => x.n === 'Contagem semanal'), 'domingo antes de 03/01 não conta');
// Abertura: quem estava no padrão antigo passa a lembrar 1 hora antes; depois disso vale o que a Gestão escolher.
const ab = (antes, mais) => { props.AJUSTES = JSON.stringify(Object.assign({ completo: true, rotinas: { abertura: { ate: 11, antes, dias: [1] } } }, mais)); return f('ajustes_().rotinas.abertura').antes; };
assert.deepStrictEqual([ab(0), ab(0, { aberturaLembra: true })], [1, 0]);
// Listas salvas antes das novas (sem v: 2) não valem mais; as salvas depois valem.
const velha = { abertura: [{ t: 'a' }], fechamento: [{ t: 'b' }], limpezas: { 1: [{ t: 'Limpeza do freezer' }] } };
props.CHECKLISTS = JSON.stringify(velha); assert.strictEqual(f('listasChecklist_()'), null);
props.CHECKLISTS = JSON.stringify(Object.assign(velha, { v: 2 })); assert.deepStrictEqual(Object.keys(f('listasChecklist_().limpezas')), ['1']);
// Escala: a Gestão salva as equipes e a troca de um dia; equipe vazia não vale.
g.papel = 'Gestão'; const esc = x => f('equipeAdm_(d)', { op: 'ajustes', ajustes: { escala: x } });
assert(!esc({ A: 'Ana', B: '' }).ok); assert(esc({ A: 'Ana 9h', B: 'Bia 9h', trocas: { '2027-01-05': 'B', 'x': 'C' } }).ok);
assert.deepStrictEqual(JSON.parse(props.AJUSTES).escala, { A: 'Ana 9h', B: 'Bia 9h', C: '', trocas: { '2027-01-05': 'B' } });
const w = vm.createContext({ window: {} }); vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', 'config.js'), 'utf8'), w);
const eq = d => w.window.escalaDoDia(new Date(d + 'T12:00:00'));
assert.deepStrictEqual(['2027-01-02', '2027-01-03', '2027-01-04', '2027-01-01'].map(d => eq(d).equipe), ['B', 'A', 'B', 'A']);
w.window.CONFIG.AJUSTES = { escala: { A: 'a', B: 'b', C: 'Su 14h (folga: seg, ter)', trocas: { '2027-01-03': 'B' } } };
assert.deepStrictEqual([eq('2027-01-03').pessoas.join(), eq('2027-01-04').pessoas.join()], ['b,Su 14h', 'b']);
console.log('Limpeza OK');
