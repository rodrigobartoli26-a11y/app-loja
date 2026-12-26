// Depósito bancário (DepositoBanco.gs e Envelope.gs) com planilhas de mentira e valores inventados. Uso: node testes/deposito-banco.js
const fs = require('fs'), vm = require('vm'), path = require('path'), assert = require('assert'), cripto = require('crypto');
const aba = l => ({ l, getName: () => 'x' + l.length, getSheetId: () => 1, getLastRow: () => l.length, getMaxColumns: () => 40, getMaxRows: () => 999, appendRow: r => l.push(r), deleteRow: n => l.splice(n - 1, 1), setFrozenRows() {}, insertColumnsAfter() {},
  getRange: (a, b, n = 1, m = 1) => { const cel = { getValue: () => (l[a - 1] || [])[b - 1] === undefined ? '' : l[a - 1][b - 1], getValues: () => [...Array(n)].map((_, i) => [...Array(m)].map((_, j) => (l[a - 1 + i] || [])[b - 1 + j] === undefined ? '' : l[a - 1 + i][b - 1 + j])),
    setValue: v => { l[a - 1][b - 1] = v; return cel; }, setValues: v => { v.forEach((r, i) => r.forEach((x, j) => { l[a - 1 + i][b - 1 + j] = x; })); return cel; }, setFontWeight: () => cel, setBackground: () => cel, setFontColor: () => cel, copyTo() {} }; while (l.length < a + n - 1) l.push([]); return cel; } });
let agora = '2026-12-26';
class Dia extends Date { constructor(...a) { super(...(a.length ? a : [agora + 'T12:00:00Z'])); } }
const g = vm.createContext({ console, Date: Dia, Utilities: { parseDate: t => new Dia(t.slice(0, 10) + 'T00:00:00Z'), formatDate: (d, f, m) => m === 'yyyy-MM-dd' ? d.toISOString().slice(0, 10) : d.toISOString(), base64Decode: t => t, base64EncodeWebSafe: t => String(t), computeDigest: (a, t) => cripto.createHash('sha256').update(t).digest('hex'), DigestAlgorithm: { SHA_256: 1 }, newBlob: () => ({ setName(n) { this.n = n; return this; } }) } }), pasta = path.join(__dirname, '..', 'apps-script');
fs.readdirSync(pasta).filter(f => f.endsWith('.gs')).forEach(f => vm.runInContext(fs.readFileSync(path.join(pasta, f), 'utf8'), g, { filename: f }));
const roda = c => vm.runInContext(c, g), js = c => JSON.parse(roda('JSON.stringify(' + c + ')')), abas = {}, dia = d => new Dia(d + 'T00:00:00Z');
const X = aba([[], [], [], [dia('2026-12-10'), 'Envelope', 'Lacre 0011', '', 300], [dia('2026-12-11'), 'Envelope', 'Lacre 0012', '', 500], [dia('2026-12-12'), 'Envelope', 'Lacre 0013', '', 400], [dia('2026-12-13'), 'Envelope', 'Lacre 0014', '', 250]]);
g.ss = { getSheetByName: n => abas[n] || null, insertSheet: n => (abas[n] = aba([])), getSpreadsheetTimeZone: () => 'UTC' }; g.gs = { getSheetByName: () => X, getSpreadsheetTimeZone: () => 'UTC' }; g.SpreadsheetApp = { openById: () => g.gs, flush() {}, CopyPasteType: {} }; g.LockService = { getUserLock: () => ({ tryLock: () => true, releaseLock() {} }) };
g.gente = { rod: { id: 'p1', nome: 'Rodrigo', papel: 'Gestão', ativo: true, temPin: true }, ana: { id: 'p3', nome: 'Ana', papel: 'Equipe', ativo: true, temPin: true }, bia: { id: 'p4', nome: 'Bia', papel: 'Equipe', ativo: true, temPin: true }, novata: { id: 'p5', nome: 'Nova', papel: 'Equipe', ativo: true, temPin: false } };
const mails = [], arquivos = []; g.MailApp = { sendEmail: (...a) => mails.push(a) }; g.Session = { getEffectiveUser: () => ({ getEmail: () => 'x' }) }; g.arq = b => { arquivos.push(b.n); return { getUrl: () => 'https://drive/' + arquivos.length }; };
roda("planilha_ = () => ss; pessoaDoToken_ = t => gente[t] && gente[t].temPin ? gente[t] : null; pessoas_ = () => Object.values(gente); assinar_ = t => 'A(' + t + ')'; pastaComprovantes_ = () => ({ createFile: arq });");
const vai = (fn, d, id) => { if (d.comps) { const fotos = [...new Set(d.comps.map(c => c.dataUrl))]; d = { ...d, fotos, comps: d.comps.map(({ dataUrl, ...c }) => ({ ...c, foto: fotos.indexOf(dataUrl) })) }; } g.d = d; g.id = id; return js(fn + (fn === 'bancoCriar_' ? '(id, d)' : '(d)')); }, env = () => js('envelopes_(ss)'), av = () => js('avisosEnvelope_(ss)'), D = ['2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13'];
const comp = (lote, valor, data, foto, ids = '') => { const dataUrl = 'data:image/jpeg;base64,' + foto; g.a = [lote, valor, data, dataUrl, ids]; return { dataUrl, valor, data, ids, ass: roda('lbAssina_(...a)') }; };
const soma = l => Math.round(l.reduce((s, x) => s + x.v, 0) * 100) / 100, meus = t => { g.t = t; return js('lbMeus_(ss, gente[t])'); }, confere = () => { const e = env(); assert.strictEqual(soma(e.abertos), e.guardado, 'a lista soma o guardado'); return e; };

// ---------- Leitura ----------
const leTudo = t => { g.t = t; return js("analisarComprovante_(t, '2026-12-26')"); }, le = t => { const r = leTudo(t); delete r.ids; return r; };
const LOT = 'CAIXA ECONOMICA FEDERAL\nCORRESPONDENTE BANCARIO\nLOTERICA EXEMPLO\nCOMPROVANTE DE PAGAMENTO DE BOLETO\n33690.00009 00000.000000 00000.000000 1 12340000049800\nBENEFICIARIO: EMPRESA EXEMPLO\nDATA DE VENCIMENTO: 30/12/2026\nDATA DO PAGAMENTO: 26/12/2026 10:32\nVALOR DO DOCUMENTO: 498,00\nVALOR PAGO: 498,00\nVALOR RECEBIDO: 500,00\nTROCO: 2,00\nAUTENTICACAO 123';
assert.deepStrictEqual(le(LOT), { reconhecida: true, trocada: '', valor: 498, data: '2026-12-26' });
assert.deepStrictEqual(le(LOT.replace(/33690.*\n/, '')).valor, 498, 'sem o código, vale o valor pago, não o recebido');
assert.strictEqual(le('COMPROVANTE\nPAGAMENTO\n33690.00009 00000.000000 00000.000000 1 12340000049800').valor, 498, 'só o código');
assert.deepStrictEqual(le('RECIBO DE DEPOSITO\nVENCIMENTO\n20/12/2026\nDATA\n25/12/2026\nVALOR TOTAL\nR$ 1.250,00'), { reconhecida: true, trocada: '', valor: 1250, data: '2026-12-25' }, 'rótulo numa linha, valor na outra');
assert.strictEqual(le('COMPROVANTE DE PAGAMENTO\nVENCIMENTO 20/12/2026\nVALOR PAGO 10,00').data, '', 'vencimento não é a data');
assert.strictEqual(le('COMPROVANTE DE PAGAMENTO\nborrado').valor, null); assert.strictEqual(le('uma foto qualquer').reconhecida, false);
// Texto que o leitor do Google devolveu em 26/12 para um comprovante simulado: rótulo e valor em linhas separadas, com linhas vazias.
const REAL = 'LOTERICA EXEMPLO|CAIXA ECONOMICA FEDERAL CORRESPONDENTE BANCARIO|26/12/2026|10:32:11|TERM 012345 NSU 000123|COMPROVANTE DE PAGAMENTO DE BOLETO|BANCO 336 - BCO C6 S.A. 33690.00009 00000.000000|00000.000000 1 12340000049800|BENEFICIARIO: EMPRESA EXEMPLO|DATA VENCIMENTO|25/12/2026|DATA PAGAMENTO|26/12/2026|VALOR DOCUMENTO|498,00|VALOR PAGO|498,00|VALOR RECEBIDO|500,00|TROCO|2,00|AUTENTICACAO'.split('|').join('\n\n');
assert.deepStrictEqual(le(REAL), { reconhecida: true, trocada: '', valor: 498, data: '2026-12-26' }); assert.strictEqual(le(REAL.replace(/33690\S+ \S+\n\n.*49800/, '')).valor, 498, 'sem o código');
assert.strictEqual(leTudo(REAL).ids, 'b=33690000090000000000000000000000112340000049800,n=000123,h=10:32:11'); assert.strictEqual(leTudo('COMPROVANTE DE PAGAMENTO\nBOLETO\n33690.00009 00000.000000 00000.000000 1 12340000049800\nAUTENTICACAO\nA1B2.C3D4').ids, 'b=33690000090000000000000000000000112340000049800,a=A1B2.C3D4');
assert.strictEqual(le('GETNET\nFECHAMENTO FINAL\nSUB TOTAL 100,00').trocada, 'getnet');

// Vários na mesma foto, como o leitor do Google devolveu os comprovantes de lotérica em 26/12 (números inventados): rótulos e valores separados, boleto do C6 aparecendo por baixo.
const LOTE = (n, h, b, v, cab = 'CAIXA ECONOMICA FEDERAL +Milionária: sorteios!') => [cab, '358-00000010' + n + '-1', '24/DEZ/2026', 'LOT. 09.000000-1 LOCALIDADE: SAO LUIS', 'HORA DF ' + h, 'COMPROVANTE PAGAMENTO DE', 'BOLETO BANCOS', 'INST. EMISSORA: BANCO C6 S.A.', 'BANCO RECEBEDOR: CAIXA ECONOMICA FEDERAL', 'LINHA DIGITÁVEL DO CÓDIGO DE BARRAS 3369000009', '00000010001', b + ' 5 1234' + ('000000000' + v * 100).slice(-10), 'BENEFICIARIO', 'CNPJ: 00.000.000/0001-00 DATA DE VENCIMENTO:', 'DATA DE PAGAMENTO:', 'VALOR NOMINAL:', 'JUROS:', 'VALOR CALCULADO: VALOR DO PAGAMENTO:"', 'VIA DO CLIENTE', '25/DEZ/2026 24/DEZ/2026', v + ',00', '0,00', '0.00', '0.00 ' + v + ',00', v + ',00', '#loterias CAIXA'].join('\n\n');
const varios = t => { g.t = t; return js("analisarComprovantes_(t, '2026-12-26')"); }, tres = ['000.010001 90000.602437 5 12340000049800\n\nValor do Documento 498.00\n\n' + LOTE(1, '15:05:08', '90000602437', 498), LOTE(2, '15:05:05', '90000502439', 499), LOTE(3, '15:05:02', '90000342438', 500)];
let v3 = varios(tres.join('\n\n')); assert.deepStrictEqual([v3.lista.map(c => c.valor), v3.lista.map(c => c.data), v3.faltou], [[498, 499, 500], ['2026-12-24', '2026-12-24', '2026-12-24'], 0]); assert.strictEqual(v3.lista[1].ids, 'b=33690000090000001000190000502439512340000049900,n=358-000000102-1,h=15:05:05');
assert.deepStrictEqual(varios([LOTE(1, '15:05:08', '90000602437', 500), LOTE(2, '15:05:05', '90000502439', 500)].join('\n')).lista.map(c => c.valor), [500, 500], 'dois de 500 na mesma foto');
assert.strictEqual(varios(tres[1] + '\n' + tres[1]).lista.length, 1, 'o mesmo comprovante duas vezes conta uma'); assert.deepStrictEqual(varios(tres[1].replace(/3369000009|90000502439.*/g, '')).lista.map(c => c.valor), [499], 'sem o código, vale o que se repete');
v3 = varios(tres[0] + '\n' + tres[1].replace(/499[.,]00/g, 'x').replace(/3369000009/, '')); assert.deepStrictEqual([v3.lista.map(c => c.valor), v3.faltou], [[498], 1], 'avisa o que não leu');
v3 = varios(tres[0] + '\n' + LOTE(2, '15:05:05', '90000502439', 499, 'x')); assert(v3.lista.length === 2 && v3.lista[1].data !== '2026-12-25', 'sem o alto do comprovante, nunca a data do vencimento');
assert.deepStrictEqual([varios('GETNET\nFECHAMENTO FINAL\nSUB TOTAL 100,00').trocada, varios('uma foto qualquer').reconhecida, varios(REAL).lista.map(c => c.valor)], ['getnet', false, [498]]);

// ---------- Criar ----------
let a = av(); assert(a.length === 1 && a[0].abertos.length === 4 && /R\$ 1\.450,00 guardados em 4 envelopes/.test(a[0].sub));
assert(vai('bancoCriar_', { token: 'ana', para: 'p3', dias: D }, 'L1').sessao, 'só a Gestão'); assert(!vai('bancoCriar_', { token: 'rod', para: 'p5', dias: D }, 'L1').ok, 'sem PIN'); assert(!vai('bancoCriar_', { token: 'rod', para: 'p3', dias: ['2026-12-01'] }, 'L1').ok);
const L1 = ['2026-12-11', '2026-12-12']; assert(vai('bancoCriar_', { token: 'rod', para: 'p3', dias: L1 }, 'L1').ok); assert(vai('bancoCriar_', { token: 'rod', para: 'p3', dias: L1 }, 'L1').repetido);
assert(vai('bancoCriar_', { token: 'rod', para: 'p4', dias: ['2026-12-11'] }, 'L2').mudou, 'envelope já entregue não vai de novo');
const T = abas['Depósitos bancários'].l; assert(T.length === 2 && T[1][6] === 900);
let e = confere(); assert.strictEqual(e.guardado, 1450, 'continua guardado até o extrato'); assert.deepStrictEqual(e.abertos.map(x => !!x.lote), [false, true, true, false]);
a = av(); assert(a.length === 1 && a[0].banco.id === 'L1' && /com Ana/.test(a[0].titulo), 'sem os que saíram, falta para R$ 1.000');
assert(meus('ana').length === 1 && !meus('bia').length && !meus('rod').length, 'só quem leva vê'); assert.strictEqual(abas['Avisos vistos'].l[1][3], 'envelope|1|0.00', 'o widget para de pedir');
g.p = { id: 'p4', papel: 'Equipe' }; assert.strictEqual(js('dadosBanco_(p)').lotes.length, 0); g.p = { id: 'p3', papel: 'Equipe' }; assert.strictEqual(js('dadosBanco_(p)').lotes[0].total, 900);

// ---------- Comprovantes ----------
assert(!vai('bancoEnviar_', { token: 'bia', id: 'L1', comps: [comp('L1', 500, '2026-12-26', 'a')] }).ok, 'outra pessoa não envia');
const c1 = comp('L1', 500, '2026-12-26', 'a'); let r = vai('bancoEnviar_', { token: 'ana', id: 'L1', comps: [c1] });
assert(r.ok && /somam R\$ 500,00 e o valor esperado é R\$ 900,00/.test(r.falta) && mails.length === 1); assert(/faltam comprovantes de R\$ 400,00/.test(meus('ana')[0].sub)); assert(av()[0].tipo === 'critico');
assert(vai('bancoEnviar_', { token: 'ana', id: 'L1', comps: [c1] }).repetido && arquivos.length === 1, 'o mesmo envio não grava de novo');
r = vai('bancoEnviar_', { token: 'ana', id: 'L1', comps: [comp('L1', 400, '2026-12-26', 'b')] }); assert(r.ok && r.falta === '' && r.dep === 900 && mails.length === 1); assert(!meus('ana').length); assert(/aguardando o extrato/.test(av()[0].sub) && av()[0].ciente);
confere(); assert(!env().lotes[0].baixa, 'comprovante sozinho não dá baixa');
// Extrato: cobre os envelopes levados, não os mais antigos.
X.l.push([dia('2026-12-26'), 'Depósito', '', '', 500]); e = confere(); assert(!e.lotes[0].baixa); X.l.push([dia('2026-12-27'), 'Depósito', '', '', 400]); assert(!confere().lotes[0].baixa, 'ainda não chegou o dia');
agora = '2026-12-27'; roda("hoje_ = (s, d) => (d || new Date()).toISOString().slice(0, 10)"); e = confere(); assert.strictEqual(e.lotes[0].baixa, '2026-12-27'); assert.deepStrictEqual(e.abertos.map(x => x.d), ['2026-12-10', '2026-12-13']);
g.lo = env().lotes; roda('lbGravarBaixas_(ss, lo)'); assert.strictEqual(T[1][7], 'No extrato'); assert(!av().length); assert(!vai('bancoCancelar_', { token: 'rod', id: 'L1' }).ok);

// ---------- Valor não lido, assinatura falsa, repetido e conferência ----------
assert(vai('bancoCriar_', { token: 'rod', para: 'p4', dias: ['2026-12-10', '2026-12-13'] }, 'L3').ok);
r = vai('bancoEnviar_', { token: 'bia', id: 'L3', comps: [Object.assign(comp('L3', 100, '2026-12-27', 'c'), { valor: 550 })] }); assert(/não identificado/.test(r.falta) && r.dep === 0, 'valor trocado no celular não vale');
assert(!meus('bia').length, 'não lido: quem confere é a Gestão'); assert(!vai('bancoOk_', { token: 'rod', id: 'L3' }).ok, 'precisa do valor'); assert(vai('bancoOk_', { token: 'bia', id: 'L3', valor: 550 }).sessao);
assert(vai('bancoOk_', { token: 'rod', id: 'L3', valor: 550 }).ok && T[2][9] === 550 && !av().some(x => x.tipo === 'critico')); confere();
assert(vai('bancoCancelar_', { token: 'rod', id: 'L3' }).ok); assert.deepStrictEqual(confere().abertos.map(x => x.lote), ['', '']); assert(!vai('bancoEnviar_', { token: 'bia', id: 'L3', comps: [c1] }).ok);
assert(vai('bancoCriar_', { token: 'rod', para: 'p4', dias: ['2026-12-10', '2026-12-13'] }, 'L4').ok);
r = vai('bancoEnviar_', { token: 'bia', id: 'L4', comps: [comp('L4', 500, '2026-12-26', 'z'), comp('L4', 300, '2026-12-27', 'y')] }); assert(/mesmo valor e a mesma data/.test(r.falta) && /data de 26\/12/.test(r.falta) && r.dep === 800, 'sem números para comparar: soma e a Gestão confere');
// Depositou a menos e a Gestão aceitou: a diferença continua guardada.
assert(vai('bancoOk_', { token: 'rod', id: 'L4', valor: 300 }).ok, 'a Gestão viu que era o mesmo e corrigiu'); X.l.push([dia('2026-12-27'), 'Depósito', '', '', 300]); e = confere(); assert(e.lotes[0].baixa || e.lotes.find(l => l.id === 'L4').baixa); // Já conferido com falta (Rodrigo, 26/12): não há o que depositar; sai do guardado e da lista, e fica a apurar até aprovar ou achar.
const naAba = () => X.l.filter(r => r[1] === 'Diferença de depósito').map(r => [r[4], r[7], r[8]]), dif = (id, op, t = 'rod') => vai('bancoDif_', { token: t, id, op }), qual = id => env().lotes.find(l => l.id === id);
assert.deepStrictEqual([e.guardado, e.abertos.length, e.apurar, e.aprovada], [0, 0, 250, 0]); assert(naAba().length === 1 && naAba()[0][0] === 250 && /A apurar.*\[L4\]/.test(naAba()[0][1]) && naAba()[0][2] === 'app'); assert(av().some(x => /Diferença a apurar: R\$ 250,00/.test(x.titulo)));
assert(dif('L4', 'aprovar', 'bia').sessao); assert(dif('L4', 'aprovar').ok && dif('L4', 'aprovar').repetido); e = confere(); assert.deepStrictEqual([e.guardado, e.apurar, e.aprovada, naAba()[0][0]], [0, 0, 250, 250]); assert(/Aprovada por Rodrigo/.test(naAba()[0][1]) && /^Aprovada por Rodrigo/.test(qual('L4').difTxt)); assert(!av().some(x => /apurar/.test(x.titulo)));
assert(!dif('L4', 'achado').ok, 'desfaz antes de mudar'); assert(dif('L4', 'desfazer').ok); assert.strictEqual(env().apurar, 250); assert(dif('L4', 'achado').ok); e = confere(); assert.deepStrictEqual([e.guardado, e.apurar, naAba().length, naAba()[0][0]], [250, 0, 1, 0]); assert(!e.abertos[0].lote, 'achado volta para a lista');

// ---------- Dois boletos de R$ 500 no mesmo dia, e envelopes que se acumulam antes do depósito ----------
agora = '2026-12-28'; X.l.push([dia('2026-12-27'), 'Envelope', 'Lacre 0020', '', 650], [dia('2026-12-28'), 'Envelope', 'Lacre 0021', '', 100]); const resto = env().abertos.map(x => x.d).filter(d => d < '2026-12-28');
assert(vai('bancoCriar_', { token: 'rod', para: 'p3', dias: resto }, 'L5').ok); assert(!dif('L4', 'desfazer').ok, 'já foi para outro depósito'); r = vai('bancoCriar_', { token: 'rod', para: 'p3', dias: ['2026-12-28'] }, 'L6'); assert(!r.ok && r.junta.id === 'L5' && r.junta.total === 900, 'pergunta antes de somar');
for (const vez of [1, 2]) { r = vai('bancoCriar_', { token: 'rod', para: 'p3', dias: ['2026-12-28'], junto: 'L5' }, 'L6'); assert(r.ok && r.id === 'L5' && !!r.repetido === (vez === 2)); }
let l5 = env().lotes.find(l => l.id === 'L5'); assert(l5.total === 1000 && l5.env.length === 3 && env().abertos.every(x => x.lote === 'L5')); confere();
const nA = 'n=000101,h=10:01:01', nB = 'n=000102,h=10:02:02', A5 = comp('L5', 500, '2026-12-28', 'm', nA);
r = vai('bancoEnviar_', { token: 'ana', id: 'L5', comps: [A5, comp('L5', 500, '2026-12-28', 'n', nA)] }); assert(/repetido/.test(r.falta) && r.dep === 500, 'o mesmo papel fotografado duas vezes não soma');
assert(!vai('bancoCriar_', { token: 'rod', para: 'p3', dias: ['2026-12-28'], junto: 'L5' }, 'L7').ok, 'já mandou comprovante: não junta');
assert(vai('bancoCancelar_', { token: 'rod', id: 'L5' }).ok); assert(vai('bancoCriar_', { token: 'rod', para: 'p3', dias: resto.concat('2026-12-28') }, 'L8').ok);
r = vai('bancoEnviar_', { token: 'ana', id: 'L8', comps: [comp('L8', 500, '2026-12-28', 'm', nA), comp('L8', 500, '2026-12-28', 'o', nB)] }); assert(r.ok && r.falta === '' && r.dep === 1000, r.falta); // cancelado não conta como já usado
assert(!vai('bancoEnviar_', { token: 'ana', id: 'L8', comps: [Object.assign(comp('L8', 500, '2026-12-28', 'p', nA), { ids: 'n=9,h=9' })] }).falta.includes('mesmo valor'), 'números trocados no celular: valor não vale');
assert(!vai('bancoEnviar_', { token: 'ana', id: 'L8', comps: [...Array(13)].map((_, i) => comp('L8', 10 + i, '2026-12-28', 'q' + i)) }).ok, 'mais de 12 avisa, não some');
// Vários na mesma foto: uma foto só no Drive, todos somados; reenviar não duplica. Comprovante de antes da entrega: a Gestão confere e o extrato daquela data dá baixa.
X.l.push([dia('2026-12-28'), 'Depósito', '', '', 1000], [dia('2026-12-26'), 'Envelope', 'Lacre 0030', '', 700]); assert(vai('bancoCriar_', { token: 'rod', para: 'p4', dias: ['2026-12-26'] }, 'L9').ok);
const F9 = [comp('L9', 410, '2026-12-26', 'jj', 'n=000201,h=11:01:01'), comp('L9', 290, '2026-12-26', 'jj', 'n=000202,h=11:01:09')], antes = arquivos.length; r = vai('bancoEnviar_', { token: 'bia', id: 'L9', comps: F9 }); assert(r.dep === 700 && arquivos.length === antes + 1 && /R\$ 410,00 \+ R\$ 290,00/.test(arquivos[antes]) && r.falta === 'comprovante com data de 26/12, anterior à entrega dos envelopes', r.falta);
assert(vai('bancoEnviar_', { token: 'bia', id: 'L9', comps: F9 }).repetido); X.l.push([dia('2026-12-26'), 'Depósito', '', '', 700]); assert(!env().lotes.find(l => l.id === 'L9').baixa); assert(vai('bancoOk_', { token: 'rod', id: 'L9' }).ok); assert(env().lotes.find(l => l.id === 'L9').baixa); confere();
const ig = (a, b) => { g.a = [a, b]; return js('lbIgual_(...a)'); }; assert.deepStrictEqual([ig(nA, nA), ig(nA, nB), ig(nA, 'n=000101,h=10:01:07'), ig(nA, ''), ig('h=10:01:01', 'h=10:02:02'), ig('b=1,' + nA, 'b=7,' + nA)], ['sim', 'nao', '', '', '', 'sim']);
// Observação da falta de dinheiro: só a Gestão, antes ou depois de conferir; o cabeçalho novo entra na aba antiga.
abas['Depósitos bancários'].l[0] = abas['Depósitos bancários'].l[0].slice(0, 13); assert(vai('bancoObs_', { token: 'bia', id: 'L9', obs: 'x' }).sessao); assert(vai('bancoObs_', { token: 'rod', id: 'L9', obs: '=nota de 100 em apuração' }).ok); assert.strictEqual(abas['Depósitos bancários'].l[0][13], 'Observação'); assert.strictEqual(js('lbLotes_(ss)').find(l => l.id === 'L9').obs, 'nota de 100 em apuração'); assert.strictEqual(env().lotes.find(l => l.id === 'L9').obs, 'nota de 100 em apuração');
// Justificativa de quem depositou: fica com o nome, vai no e-mail; sem ela, o aviso diz.
assert(vai('bancoOk_', { token: 'rod', id: 'L8', valor: 1000 }).ok); X.l.push([dia('2026-12-28'), 'Envelope', 'Lacre 0031', '', 300]); X.l.push([dia('2026-12-27'), 'Envelope', 'Lacre 0032', '', 900]); const livres = env().abertos.filter(x => !x.lote).map(x => x.d); assert(vai('bancoCriar_', { token: 'rod', para: 'p4', dias: livres }, 'L10').ok);
r = vai('bancoEnviar_', { token: 'bia', id: 'L10', just: '', comps: [comp('L10', 11, '2026-12-28', 'k1', 'n=000301,h=12:01:01')] }); assert(/sem justificativa/.test(r.falta));
r = vai('bancoEnviar_', { token: 'bia', id: 'L10', just: '=faltou nota no envelope', comps: [comp('L10', 12, '2026-12-28', 'k2', 'n=000302,h=12:01:09')] }); assert(!/sem justificativa/.test(r.falta)); assert.strictEqual(env().lotes.find(l => l.id === 'L10').just, 'Bia: faltou nota no envelope'); assert(/Justificativa: Bia: faltou nota/.test(mails[mails.length - 1].join('')) && /Envelopes:\n- caixa/.test(mails[mails.length - 1].join('')));
// Extrato antes da conferência: a falta não volta para a lista; aprovar junto com o "Conferido".
X.l.push([dia('2026-12-28'), 'Depósito', '', '', 23]); let l10 = qual('L10'); assert(!l10.baixa && env().abertos.every(x => x.lote), 'espera a Gestão conferir'); confere(); assert(vai('bancoOk_', { token: 'rod', id: 'L10', aprovar: true }).ok); l10 = qual('L10'); assert(l10.baixa && l10.difSit === 'aprovada' && !env().abertos.some(x => l10.env.some(k => k.d === x.d))); confere();
console.log('DepositoBanco.gs OK'); if (process.argv[2]) console.log(mails[0].join('\n'));
