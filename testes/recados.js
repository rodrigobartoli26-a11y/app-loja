// Avisos para a equipe e horário especial de um dia (Recados.gs, Rotinas.gs) com uma planilha de mentira. Uso: node testes/recados.js
const fs = require('fs'), vm = require('vm'), path = require('path'), assert = require('assert');
let nAba = 0; const aba = l => ({ l, id: ++nAba, getName() { return 'aba' + this.id; }, getSheetId() { return this.id; }, getLastRow: () => l.length, appendRow: r => l.push(r), getRange(a, b, n = 1, m = 1) {
  const r = { getValues: () => [...Array(n)].map((_, i) => [...Array(m)].map((_, j) => { const v = (l[a - 1 + i] || [])[b - 1 + j]; return v === undefined ? '' : v; })), setNumberFormat: () => r,
    setValues: v => { v.forEach((x, i) => x.forEach((y, j) => { while (l.length < a + i) l.push([]); l[a - 1 + i][b - 1 + j] = y; })); return r; }, setValue: v => r.setValues([[v]]) };
  return r; } });
const abas = {}, props = {}, arquivos = {}, GENTE = [['p1', 'Rodrigo', 'Gestão'], ['p2', 'Ana', 'Equipe'], ['p3', 'Bia', 'Supervisora'], ['p4', 'Saiu', 'Equipe', false]].map(([id, nome, papel, ativo = true]) => ({ id, nome, papel, ativo, temPin: true }));
let agora = '2027-02-07T12:00:00Z';
class Dia extends Date { constructor(...a) { super(...(a.length ? a : [agora])); } static now() { return Date.parse(agora); } }
const iso = d => new Date(d).toISOString(); let n = 0;
const g = vm.createContext({ console, Date: Dia, PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k] || null, setProperty: (k, v) => { props[k] = v; } }) },
  DriveApp: { getFileById: id => ({ getBlob: () => arquivos[id] }) },
  Utilities: { formatDate: (d, tz, f) => f === 'yyyy-MM-dd' ? iso(d).slice(0, 10) : f === 'H:mm' || f === 'HH:mm' ? iso(d).slice(11, 16) : iso(d).slice(0, 16), getUuid: () => 'uuid000' + ++n, base64Decode: t => Buffer.from(t, 'base64'), base64Encode: b => Buffer.from(b).toString('base64'),
    newBlob: (b, mime) => ({ getBytes: () => b, getContentType: () => mime }) } });
const pasta = path.join(__dirname, '..', 'apps-script');
fs.readdirSync(pasta).filter(f => f.endsWith('.gs')).forEach(f => vm.runInContext(fs.readFileSync(path.join(pasta, f), 'utf8'), g, { filename: f }));
Object.assign(g, { ss: { getSheetByName: x => abas[x] || null, getSpreadsheetTimeZone: () => 'UTC' }, GENTE, cria: (x, cab) => abas[x] = abas[x] || aba([cab]), guarda: b => { const id = 'arquivo-de-teste-numero-00000' + ++n; arquivos[id] = b; return { getUrl: () => 'https://drive.google.com/file/d/' + id + '/view' }; } });
vm.runInContext(`planilha_ = () => ss; aba_ = (s, x, cab) => cria(x, cab); pessoas_ = () => GENTE; pessoaDoToken_ = t => GENTE.find(p => p.id === t) || null; pastaEntrada_ = () => ({ createFile: guarda }); abaFech_ = () => null; semCaixa_ = () => [];`, g);
const f = (c, d) => { g.d = d; return JSON.parse(JSON.stringify(vm.runInContext(c, g) || null)); };
const adm = d => f('recadoAdm_(d)', Object.assign({ token: 'p1' }, d)), li = (token, id, v) => f('recadoLi_(d)', { token, id, v }), ve = id => f('recadosPara_(ss, d)', GENTE.find(p => p.id === id));
const noite = dia => f('rotinasDoDia_(ss, d, {}, rotinasTodas_())', dia).filter(x => /fechamento|caixa|horti/.test(x.k) || x.incluido).map(x => x.k + ' ' + x.ate).join(', '), NORMAL = 'horti 20, fechamento 22.5, caixa 22.5';
if (require.main !== module) { module.exports = { g, abas, arquivos, hora: t => { agora = t; } }; return; }

// Formato do horário na planilha, ida e volta.
const H = [{ de: '2027-02-08', ate: '2027-02-08', h: 20 }, { de: '2027-02-09', ate: '2027-02-12', h: 21.5 }];
assert.strictEqual(f('reHorasTxt_(d)', H), '2027-02-08 = 20h; 2027-02-09 a 2027-02-12 = 21h30'); assert.deepStrictEqual(f('reHoras_(reHorasTxt_(d))', H), H);

// Preparado fora do app: só a Gestão vê, e o horário ainda não vale.
abas['Avisos da equipe'] = aba([[], ['aviso-c1', new Dia(), 'Claude', 'Carnaval', 'Ver a circular', '', '2027-02-12', f('reHorasTxt_(d)', H), 'Aguardando OK', '', '']]);
assert.deepStrictEqual([ve('p1').map(a => a.titulo), ve('p2'), ve('p3'), noite('2027-02-08')], [['Aviso para aprovar: Carnaval'], [], [], NORMAL]);
assert(f('recadoImagem_(GENTE[1], d)', 'aviso-c1').erro);
['p2', 'p3', 'x'].forEach(token => assert(adm({ token, op: 'publicar', id: 'aviso-c1' }).sessao, 'só a Gestão publica'));
let r = adm({ op: 'publicar', id: 'aviso-c1', v: 0 }); assert(r.ok && r.itens[0].onde === 'noar'); assert.deepStrictEqual(r.itens[0].leram.map(x => x.nome), ['Ana', 'Bia']);
assert.deepStrictEqual([ve('p1'), ve('p2')[0].sub, ve('p3').length], [[], 'toque para ler', 1]);

// Fechamento e caixa acompanham só nesses dias; no seguinte voltam.
assert.deepStrictEqual(['2027-02-07', '2027-02-08', '2027-02-12', '2027-02-13'].map(noite), [NORMAL, 'horti 20, fechamento 20.5, caixa 20.5', 'horti 20, fechamento 22, caixa 22', NORMAL]);
agora = '2027-02-08T19:40:00Z'; let av = f('avisosRotinas_(ss)').filter(a => a.ir === 'fechamento'); assert.deepStrictEqual(av.map(a => [a.tipo, a.sub]), [['', 'até as 20h30, horário especial']]);
agora = '2027-02-08T20:40:00Z'; av = f('avisosRotinas_(ss)').filter(a => a.ir === 'fechamento'); assert.deepStrictEqual(av.map(a => [a.tipo, a.sub]), [['critico', 'passou das 20h30, horário especial']]);
assert.strictEqual(ve('p2')[0].sub, 'Hoje fecha às 20h, toque para ler');
// Alerta da Gestão ligado ao caixa anda junto; "não avisar" continua sem avisar.
props.AJUSTES = JSON.stringify({ completo: true, rotinas: { fechamento: { ate: null, antes: 1, dias: [0, 1, 2, 3, 4, 5, 6] } }, alertas: [{ k: 'alerta-1', tar: 'caixa', n: '', ate: 22, antes: 0, dias: [0, 1, 2, 3, 4, 5, 6], desde: '2027-01-01' }] });
assert.deepStrictEqual([noite('2027-02-08'), noite('2027-02-13')], ['horti 20, fechamento undefined, caixa 20.5, alerta-1 20', 'horti 20, fechamento undefined, caixa 22.5, alerta-1 22']); delete props.AJUSTES;

// Li: vale para a versão lida. Mudou o aviso: todos leem de novo.
let v = ve('p2')[0].recado.v; assert(li('p2', 'aviso-c1', v).ok && li('p2', 'aviso-c1', v).repetido); assert.strictEqual(abas['Avisos lidos'].l.length, 2);
assert.deepStrictEqual([ve('p2')[0].recado.lido, ve('p3')[0].recado.lido], [true, false]); assert(f('dadosRecados_()').itens[0].leram[0].em);
agora = '2027-02-08T21:00:00Z'; const foto = 'data:image/jpeg;base64,' + Buffer.from('foto').toString('base64');
r = adm({ op: 'salvar', id: 'aviso-c1', v, titulo: '=Carnaval 2', msg: '', imagem: foto, ate: '2027-02-08', horas: H }); assert(r.ok, r.erro);
assert.deepStrictEqual([r.itens[0].titulo, r.itens[0].ate, r.itens.length], ['Carnaval 2', '2027-02-12', 1], 'mostra pelo menos até o último dia do horário');
assert.strictEqual(ve('p2')[0].recado.lido, false); assert(/mudou/.test(li('p2', 'aviso-c1', v).erro)); assert(/mudou/.test(adm({ op: 'tirar', id: 'aviso-c1', v }).erro));
assert.strictEqual(f('recadoImagem_(GENTE[1], d)', 'aviso-c1').img, foto);
v = r.itens[0].v; adm({ op: 'salvar', id: 'aviso-c1', v, titulo: 'Carnaval', ate: '2027-02-12', horas: H }); assert(ve('p2')[0].recado.img, 'sem mandar imagem, fica a que está');

// Conferências e fim.
const ruim = x => adm(Object.assign({ op: 'salvar', titulo: 'Teste', ate: '2027-02-20', horas: [] }, x)).erro;
assert(ruim({ titulo: '' }) && ruim({ ate: '' }) && ruim({ ate: '2027-02-01' }) && ruim({ imagem: 'data:text/html;base64,AA' }) && ruim({ horas: [{ de: '2027-02-10', ate: '2027-02-09', h: 20 }] }) && ruim({ horas: [{ de: '2027-02-10', h: 0 }] }));
r = adm({ op: 'tirar', id: 'aviso-c1' }); assert.deepStrictEqual([r.itens[0].onde, ve('p2'), noite('2027-02-09')], ['fim', [], NORMAL], 'tirou: o horário também volta');
r = adm({ op: 'salvar', titulo: 'Recado', msg: 'Oi', ate: '2027-02-09', horas: [] }); assert(ve('p2').length === 1); agora = '2027-02-10T12:00:00Z'; assert.deepStrictEqual([ve('p2'), f('dadosRecados_()').itens[0].onde], [[], 'fim'], 'passou do dia: sai sozinho');
// Rotas: quem pode pedir o quê.
g.LockService = { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) }; g.CacheService = { getScriptCache: () => ({ get: () => null, put() {} }) }; g.ContentService = { MimeType: {}, createTextOutput: t => ({ setMimeType: () => JSON.parse(t) }) };
const post = (acao, dados) => f('doPost(d)', { postData: { contents: JSON.stringify({ acao, dados }) } });
assert(post('ler', { que: 'recados', token: 'p1' }).ok && post('ler', { que: 'recados', token: 'p3' }).sessao && post('recadoAdm', { token: 'p2', op: 'salvar' }).sessao && post('recadoLi', {}).sessao);
console.log('Avisos da equipe OK');
