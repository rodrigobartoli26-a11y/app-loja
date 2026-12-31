// Robo.gs com uma planilha de mentira. Uso: node testes/robo.js
const fs = require('fs'), vm = require('vm'), path = require('path'), crypto = require('crypto'), assert = require('assert');
const CHAVE = 'x'.repeat(40), iso = d => new Date(d + 'T00:00:00Z');
function aba(linhas) { // linhas a partir da 4; guarda valores e notas
  const c = {}, k = (l, x) => l + ',' + x, sh = { notas: {}, copias: 0 };
  linhas.forEach((r, i) => r.forEach((v, j) => { c[k(i + 4, j + 1)] = v; }));
  sh.v = (l, x) => { const v = c[k(l, x)]; return v === undefined ? '' : v; };
  sh.getLastRow = () => Math.max(3, ...Object.keys(c).filter(q => c[q] !== '').map(q => +q.split(',')[0]));
  sh.getMaxRows = () => 100;
  sh.getRange = (l, x, n = 1, m = 1) => { const cel = {
    getValues: () => [...Array(n)].map((_, i) => [...Array(m)].map((_, j) => sh.v(l + i, x + j))), getNotes: () => [...Array(n)].map((_, i) => [sh.notas[k(l + i, x)] || '']),
    setValue: v => { c[k(l, x)] = v; return cel; }, setValues: v => { v.forEach((r, i) => r.forEach((q, j) => { c[k(l + i, x + j)] = q; })); return cel; },
    setNote: t => { sh.notas[k(l, x)] = t; return cel; }, copyTo: () => { sh.copias++; } }; return cel; };
  return sh;
}
function mundo(conc, ext, fech = {}) {
  const abas = { 'Conciliação': aba(conc), Extratos: aba(ext || [[iso('2030-01-02'), 'Envelope', '', '', 10]]) }, trava = { tryLock: () => true, releaseLock() {} };
  const g = vm.createContext({ console, Date, abas,
    SpreadsheetApp: { openById: () => ({ getSheetByName: n => abas[n], getSpreadsheetTimeZone: () => 'UTC' }), flush() {}, CopyPasteType: {} }, LockService: { getUserLock: () => trava },
    Utilities: { formatDate: d => d.toISOString().slice(0, 10), parseDate: iso, computeDigest: (a, t) => [...crypto.createHash('sha256').update(t).digest()].map(b => b > 127 ? b - 256 : b), DigestAlgorithm: {}, Charset: {} } });
  const pasta = path.join(__dirname, '..', 'apps-script');
  fs.readdirSync(pasta).filter(f => f.endsWith('.gs')).forEach(f => vm.runInContext(fs.readFileSync(path.join(pasta, f), 'utf8'), g, { filename: f }));
  vm.runInContext("const ROBO_CHAVE_SHA256='" + crypto.createHash('sha256').update(CHAVE).digest('hex') + "'; planilha_=()=>({}); hoje_=()=>'2030-01-20'; gsRegras_=()=>()=>({v:new Date('2030-01-01T00:00:00Z')}); ccGravar_=()=>{};", g);
  g.fechados = fech; vm.runInContext('ccFechamentos_=()=>fechados', g);
  g.vai = (fonte, dias, mais) => { g.r = { chave: CHAVE, dados: { fonte, dias, gravar: true, ...mais } }; return JSON.parse(vm.runInContext('JSON.stringify(robo_(r))', g)); };
  return g;
}
const L = (d, f, e, o = 'app') => [iso(d), f, '', '', e, '', '', '', '', '', '', '', '', o], D = '2030-01-10';
const dia = (credito, debito, vale = 0) => [{ d: D, credito, debito, vale }];

let g = mundo([L(D, 'Crédito', ''), L(D, 'Débito', 50, ''), L(D, 'iFood', '')]), s = g.abas['Conciliação'];
let r = g.vai('getnet', dia(12345, 6000), { gravar: false });
assert.deepStrictEqual([r.gravados, r.manuais, s.v(4, 5)], [1, 1, ''], 'simular não grava');
r = g.vai('getnet', dia(12345, 6000));
assert.deepStrictEqual([r.gravados, r.manuais, s.v(4, 5), s.v(5, 5)], [1, 1, 123.45, 50], 'preenche vazio e respeita o que foi escrito à mão');
assert.strictEqual(s.notas['5,5'], 'Conferir: Getnet diz 60.00', 'a nota mostra o valor do arquivo');
r = g.vai('getnet', dia(12345, 5000)); assert.deepStrictEqual([r.gravados, r.iguais], [0, 2], 'rodar de novo não muda nada'); assert.strictEqual(s.notas['5,5'], '', 'bateu: a nota sai');
r = g.vai('getnet', dia(20000, 5000)); assert.strictEqual(s.v(4, 5), 200, 'atualiza o que é do robô');
s.getRange(4, 5).setValue(199); r = g.vai('getnet', dia(20000, 5000)); assert.deepStrictEqual([r.manuais, s.v(4, 5)], [1, 199], 'corrigido à mão depois do robô fica');
assert.strictEqual(g.vai('getnet', [{ d: '2030-01-11', credito: 1, debito: 1, vale: 0 }]).semLinha, 2);

const f = Array(33).fill(''); f[17] = 36; g = mundo([L(D, 'Crédito', ''), L(D, 'Débito', '')], null, { [D]: f });
r = g.vai('getnet', dia(100, 200)); assert.deepStrictEqual([r.faltaVale, g.abas['Conciliação'].v(5, 5)], [1, ''], 'vale no caixa e não no arquivo: espera');
g.vai('getnet', dia(100, 200, 3600)); assert.strictEqual(g.abas['Conciliação'].v(5, 5), 38, 'débito junta o vale');

g = mundo([L(D, 'iFood', '')], [[iso('2030-01-02'), 'Envelope', '', '', 10], [iso('2030-02-06'), 'Repasse iFood', 'à mão', 99, '']]);
const rep = (d, esperado) => ({ d, ini: '2030-01-28', fim: '2030-02-03', esperado }), rs = { repasses: [rep('2030-02-06', 100), rep('2030-03-06', 5050)] };
r = g.vai('ifood', [{ d: D, ifood: 4000 }], rs); s = g.abas.Extratos;
assert.deepStrictEqual([r.gravados, r.repasses, r.repassesManuais, s.v(5, 4)], [1, 1, 1, 99]);
assert.deepStrictEqual([s.v(6, 2), s.v(6, 3), s.v(6, 4), s.v(6, 5), s.v(6, 9), s.copias], ['Repasse iFood', 'Vendas de 28/01 a 03/02', 50.5, '', 'app', 1]);
r = g.vai('ifood', [{ d: D, ifood: 4000 }], rs); assert.deepStrictEqual([r.iguais, r.repasses, s.getLastRow()], [1, 0, 6], 'não duplica o repasse');

for (const d of [[{ d: '10/01/2030', ifood: 1 }], [{ d: D, ifood: 1.5 }], [{ d: D, ifood: -1 }], [{ d: D, ifood: '=1' }], [null]]) assert.strictEqual(g.vai('ifood', d).motivo, 'dados');
// Cópias dos arquivos da Getnet no Drive.
const drive = {}, lista = l => ({ i: 0, hasNext() { return this.i < l.length; }, next() { return l[this.i++]; } }), arq = n => ({ getName: () => n, getBlob: () => ({ getBytes: () => drive[n] }) });
g.pasta = { getFiles: () => lista(Object.keys(drive).map(arq)), getFilesByName: n => lista(drive[n] ? [arq(n)] : []), createFile: b => { drive[b.n] = b.c; } };
vm.runInContext("pastaEntrada_=()=>pasta; Utilities.base64Decode=x=>x; Utilities.base64Encode=x=>x; Utilities.newBlob=(c,t,n)=>({c,n});", g);
const cop = (a, chave = CHAVE) => { g.r = { chave, arquivos: a }; return JSON.parse(vm.runInContext('JSON.stringify(robo_(r))', g)); }, NOME = '20300110-0123456789abcdef.txt.gz';
assert.strictEqual(cop({ fazer: 'guardar', nome: NOME, conteudo: 'QQ==' }).ok, true); cop({ fazer: 'guardar', nome: NOME, conteudo: 'outro' });
assert.deepStrictEqual(cop({ fazer: 'listar' }).nomes, [NOME]); assert.deepStrictEqual(cop({ fazer: 'ler', nomes: [NOME] }).conteudos, ['QQ=='], 'não troca o que já está guardado');
for (const a of [{ fazer: 'guardar', nome: '../x', conteudo: 'a' }, { fazer: 'ler', nomes: ['senhas.txt'] }, { fazer: 'apagar', nome: NOME }]) assert.strictEqual(cop(a).motivo, 'dados');
assert.strictEqual(cop({ fazer: 'listar' }, 'z'.repeat(40)).motivo, 'chave');

g.r = { chave: 'y'.repeat(40), dados: {} }; assert.strictEqual(vm.runInContext('robo_(r).motivo', g), 'chave');
g.r = { dados: {} }; assert.strictEqual(vm.runInContext('robo_(r).motivo', g), 'chave');

// Santander: chave própria e o que caiu no banco.
const B = (d, f, i, caiu = '') => { const l = L(d, f, ''); l[5] = caiu; l[8] = i; return l; }, CH2 = 'b'.repeat(64), sha = crypto.createHash('sha256').update(CH2).digest('hex');
const fonteGs = fs.readFileSync(path.join(__dirname, '..', 'apps-script', 'Robo.gs'), 'utf8'), lerDepois = fs.readFileSync;
fs.readFileSync = (a, e) => String(a).endsWith('Robo.gs') ? fonteGs.replace(/RB_SANTANDER_SHA256 = '[0-9a-f]*'/, "RB_SANTANDER_SHA256 = '" + sha + "'") : lerDepois(a, e);
const banco = (g, dias, mais, chave = CH2) => { g.r = { chave, dados: { fonte: 'santander', dias, gravar: true, ...mais } }; return JSON.parse(vm.runInContext('lgRobo_=()=>{}; JSON.stringify(robo_(r))', g)); };
// 10/01/2030 é quinta. Sexta 11 paga a quinta; segunda 14 paga sexta a domingo.
const pgs = [{ d: '2030-01-10', credito: 1, debito: 1 }, { d: '2030-01-11', credito: 9000, debito: 5000 }, { d: '2030-01-14', credito: 30010, debito: 9000 }];
g = mundo([B('2030-01-10', 'Crédito', 95), B('2030-01-11', 'Crédito', 100), B('2030-01-12', 'Crédito', 100), B('2030-01-13', 'Crédito', 100), B('2030-01-10', 'Débito', 50, 48), B('2030-01-11', 'Débito', 50), B('2030-01-12', 'Débito', 50), B('2030-01-13', 'Débito', 50)]);
s = g.abas['Conciliação'];
r = banco(g, pgs, { gravar: false }); assert.deepStrictEqual([r.gravados, s.v(4, 6)], [4, ''], 'simular não grava');
r = banco(g, pgs); assert.deepStrictEqual([4, 5, 6, 7].map(l => s.v(l, 6)), [90, 100, 100, 100.1], 'um dia: o que caiu; vários: o esperado e os centavos no último');
assert.deepStrictEqual([r.gravados, r.manuais, r.naoFecha, s.v(8, 6), s.v(9, 6)], [4, 1, 1, 48, ''], 'manual fica; soma que não fecha não é escrita');
assert.deepStrictEqual(r.avisos, [{ d: '2030-01-14', forma: 'Débito', de: '2030-01-11', ate: '2030-01-13', caiu: 90, esperado: 150 }]);
r = banco(g, pgs); assert.deepStrictEqual([r.gravados, r.iguais], [0, 4], 'rodar de novo não muda nada');
assert.strictEqual(banco(g, pgs, {}, CHAVE).motivo, 'chave', 'a chave do GitHub não serve para o banco');
g.r = { chave: CH2, dados: { fonte: 'getnet', dias: [] } }; assert.strictEqual(vm.runInContext('robo_(r).motivo', g), 'chave', 'a chave do banco não serve para a Getnet');
g.r = { chave: CH2, arquivos: { fazer: 'listar' }, dados: { fonte: 'santander' } }; assert.strictEqual(vm.runInContext('robo_(r).motivo', g), 'chave', 'nem para os arquivos');
// Pagamentos do C6: só sugere, não dá baixa.
const cta = (oque, valor, venc, pago = '') => ({ oque, valor, venc, pago, chave: 'x' });
g.lista = [cta('RR NF 1', 100, '2030-01-09'), cta('RR NF 2', 50.5, '2030-01-12'), cta('Mateus NF 9', 70, '2030-01-10', '2030-01-10'), cta('Caixa Mix NF 3', 80, '2030-01-15'), cta('Mateus NF 8', 30, '2030-03-01')];
const novaAba = aba([]); novaAba.getLastRow = () => { let n = 1; while (novaAba.v(n + 1, 1) !== '') n++; return n; };
const rg = novaAba.getRange; novaAba.getRange = (...a) => { const q = rg(...a); q.setNumberFormat = () => q; return q; }; g.pc = null; g.novaAba = novaAba;
vm.runInContext("abaContas_=()=>({ lanc: { getSheetByName: () => pc, getSpreadsheetTimeZone: () => 'UTC' }, cp: {} }); contas_=()=>lista; fixas_=()=>({ abertas: [], pagas: [] }); aba_=()=>{ pc = novaAba; return pc; };", g);
const sd = (n, v, nome, pf = false) => ({ id: ('' + n).repeat(16), d: '2030-01-10', v, tipo: 'PIX', pf, nome }), pagou = (saidas, gravar = true, chave = CH2) => { g.r = { chave, dados: { fonte: 'c6', saidas, gravar } }; return JSON.parse(vm.runInContext('JSON.stringify(robo_(r))', g)); };
const ss6 = [sd(1, 15050, 'DISTRIBUIDORA RR'), sd(2, 7000, 'ARMAZEM MATEUS SA'), sd(3, 8000, 'C A DE QUEIROZ'), sd(4, 3000, 'ARMAZEM MATEUS SA'), sd(5, 10000, '', true), sd(6, 10000, 'DISTRIBUIDORA RR')];
r = pagou(ss6, false); assert.deepStrictEqual([r.novos, novaAba.getLastRow()], [6, 1], 'simular não grava');
assert.deepStrictEqual(r.linhas.map(x => x.situacao), ['Soma de duas contas?', 'Já baixada', 'Mesmo valor, outro nome', 'Não achei a conta', 'Pessoa física', 'Dar baixa?']);
r = pagou([...ss6, ss6[0]]); assert.deepStrictEqual([r.novos, novaAba.getLastRow(), novaAba.v(2, 3), novaAba.v(6, 2)], [6, 7, 150.5, 'Pessoa física']);
r = pagou(ss6); assert.deepStrictEqual([r.novos, r.repetidos, novaAba.getLastRow()], [0, 6, 7], 'não duplica');
r = pagou([{ ...sd(7, 8000, 'Pagamento Boleto BANCO SICOOB S.A.'), tipo: 'BOLETO' }], false); assert.deepStrictEqual([r.linhas[0].situacao, r.linhas[0].conta], ['Dar baixa?', 'Caixa Mix NF 3'], 'boleto: só valor e data');
assert.strictEqual(pagou([{ ...ss6[0], id: '=1' }]).motivo, 'dados'); assert.strictEqual(pagou(ss6, true, CHAVE).motivo, 'chave');
// Saldo dos bancos no fim do dia.
const reg = aba([]); g.abas.Regras = reg; g.diaSaldo = iso('2030-01-17'); vm.runInContext("gsRegras_=()=>n=>n==='Saldo em conta'?{lin:5}:{lin:6,v:diaSaldo}", g);
const saldo = (dia, gravar = true, c6 = 12345) => { g.r = { chave: CH2, dados: { fonte: 'saldos', dia, c6, santander: -2000, gravar } }; return JSON.parse(vm.runInContext('JSON.stringify(robo_(r))', g)); };
assert.deepStrictEqual([saldo('2030-01-19', false).novo, reg.v(5, 2)], [true, '']);
saldo('2030-01-19'); assert.deepStrictEqual([reg.v(5, 2), reg.v(6, 2).toISOString().slice(0, 10)], [103.45, '2030-01-19']); assert(/^C6 123,45 \+ Santander -20,00\. Lido/.test(reg.v(5, 3)));
g.diaSaldo = iso('2030-01-19'); assert.strictEqual(saldo('2030-01-19', true, 1).novo, false); assert.strictEqual(reg.v(5, 2), 103.45, 'o mesmo dia não muda');
assert.deepStrictEqual([saldo('2030-01-20').motivo, saldo('2030-01-01').motivo, saldo('2030-01-19', true, 1.5).motivo], ['dia', 'dia', 'dados']);
fs.readFileSync = lerDepois;
console.log('Robo.gs OK');
