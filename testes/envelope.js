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
const mails = []; g.MailApp = { sendEmail: (...a) => mails.push(a) }; g.Session = { getEffectiveUser: () => ({ getEmail: () => 'x' }) };
const fecha = (id, data, envelope, lacre, mais) => { g.id = id; g.d = { data, quem: 'Ana', envelope, lacre, alertas: [], ...mais }; return roda('gravarFechamento_(id, d)'); };
assert(fecha('1-a', '2026-12-22', 200, '0012345').ok);
assert.deepStrictEqual([F.l[0][33], F.l[1][33]], ['Lacre do envelope', '0012345'], 'cria a coluna e guarda os zeros');
fecha('2-a', '2026-12-23', 150.5, '12345'); assert(/lacre 12345 já registrado no caixa de 22\/12/.test(F.l[2][34]) && /^Esperando OK/.test(F.l[2][34]), 'repetido espera o OK');
fecha('3-a', '2026-12-23', 150.5, '0012346', { corrige: '2-a', motivo: 'número errado', envFalta: [] });
assert(F.l[2][33] === '0012346' && /Lacre 12345 → 0012346/.test(F.l[2][32]) && !/já registrado/.test(F.l[2][34]));
fecha('4-a', '2026-12-23', 150.5, undefined, { corrige: '2-a', motivo: 'app antigo' }); assert.strictEqual(F.l[2][33], '0012346', 'versão antiga não apaga o lacre');
assert.strictEqual(F.l[0][35], 'Tickets'); fecha('4-b', '2026-12-23', 150.5, undefined, { corrige: '2-a', motivo: 'tickets', tickets: 40 }); fecha('4-c', '2026-12-23', 150.5, undefined, { corrige: '2-a', motivo: 'app antigo' });
assert(F.l[2][35] === 40 && /Tickets 0 → 40/.test(F.l[2][32]) && JSON.parse(roda('JSON.stringify(dadosFechamento_().ultimo.dados.tickets)')) === 40, 'guarda os tickets e a versão antiga não apaga');
fecha('5-a', '2026-12-24', 0, '');
assert.deepStrictEqual(JSON.parse(roda('JSON.stringify(dadosFechamento_().lacres)')), [{ d: '2026-12-22', n: '0012345' }, { d: '2026-12-23', n: '0012346' }]);

// Modo teste: ligado de fábrica; fica esperando a conferência (não entra no depósito) e o e-mail diz TESTE
assert.strictEqual(roda('AJ_PADRAO.modoTeste'), true); { const n = mails.length; fecha('t-a', '2026-12-25', 80, '', { teste: true, envFalta: ['teste, sem foto do envelope'] });
  assert(/^Esperando OK: teste/.test(F.l[F.l.length - 1][34]) && mails.length === n + 1 && /^\[TESTE\] /.test(mails[n][1])); F.l.pop(); mails.pop(); }

// A foto é mesmo do envelope?
const foto = t => { g.t = t; return JSON.parse(roda('JSON.stringify(lerEnvelope_(t))')); };
assert.deepStrictEqual(foto('LACRE 0012345\nBANCO CENTRAL DO BRASIL\n50 REAIS'), { ok: true, tipo: 'envelope', reconhecida: true, lacre: '0012345', soma: null });
// Textos que o leitor do Google devolveu em 26/12: foto real (10 e 20) com lacre simulado e montagem de 9 notas em leque
const r1 = foto('WA DO BRASIL\n\nWA DO BRASIL\n\nPUBLICA\n\n10\n\n20\n\nDEUS SEJA LOUVADO\n\nE02282\n\n0012345'); assert.deepStrictEqual([r1.reconhecida, r1.lacre, r1.soma], [true, '0012345', 30]);
const r9 = foto('0012345\nVA DO BR\nVA DO BRASIL\nDASIL\n20\n10\n10 20\n20\n10 20\n10\n40\n20'); assert.deepStrictEqual([r9.reconhecida, r9.lacre, r9.soma, r9.notas], [true, '0012345', 140, '5 de 20, 4 de 10']);
assert.strictEqual(le('AB 123456789\nJA987654321\n10\n20'), '', 'série da nota não é lacre'); assert.strictEqual(le('123456789'), ''); assert.strictEqual(le('LACRE 123456789'), '123456789');
assert.strictEqual(foto('uma foto qualquer 10477375').reconhecida, false);
// Fotos do Rodrigo de 26/12 (0h54 a 1h00): texto das notas em pedaços e "1920" impresso no lugar do lacre
for (const t of ['DO BRASIL\nBRASIL\n10\n20\nREPUBLICA\n1920', '10\n20\nDEUS SEJA LOUMAbo\nE02282\n1920\nX RX C']) { const x = foto(t); assert.deepStrictEqual([x.reconhecida, x.soma, x.lacre], [true, 30, '1920']); }
assert.strictEqual(foto('10\n20\nLACRE 1920\nDO BRASIL').lacre, '1920'); assert.strictEqual(le('LACRE Nº 1920'), '1920');
// Selo do anúncio colado na foto real (o leitor devolveu assim, deitado e em pé)
for (const t of ['WA DO BRASIL\n10\n20\nDEUS SEJA LOUVADO\nE02282\nSELO DE SEGURANÇA\nNão Remover\n0017\nRIGINAL', 'WA DO BRASIL\nPUBLICA\nDEUS SEJA LOUVADO\nE02282\n10\n20\nSELO DE SEGURANÇA\n11911\nEN\n0017\nNão Remover']) { const x = foto(t); assert.deepStrictEqual([x.reconhecida, x.soma, x.lacre], [true, 30, '0017']); }
assert.strictEqual(le('SELO DE SEGURANÇA\n0017\nNão Remover\n1234567'), '0017', 'pedaço de série não ganha do selo');
assert.strictEqual(le('SELO DE SEGURANÇA\n0017\nSELO DE SEGURANÇA\n0018'), '', 'dois selos: dúvida'); assert.strictEqual(le('0017\n1920'), '', 'dois números soltos: dúvida');
assert.strictEqual(roda("lacreDoTexto_('1350', 1350)"), '', 'valor escrito à mão não é lacre'); assert.strictEqual(le('Caixa 1920 22/12/2026'), '', 'no meio de outro texto não conta');
assert.strictEqual(foto('BRASIL\n1920').reconhecida, false, 'sem valor de nota não reconhece'); assert.strictEqual(foto('10\n20\n1920').reconhecida, false);
assert(foto('GETNET\nBRASIL\nFECHAMENTO FINAL\n10').trocada, 'relatório continua recusado');
g.t = 'GETNET\nRESUMO DE VENDAS\nCREDITO 100,00\nDEBITO 50,00'; assert.strictEqual(foto(g.t).trocada, roda("fechOrigem_('envelope', t)"));
assert(foto(g.t).trocada, 'relatório da Getnet é recusado');
assert(!foto('BANCO CENTRAL DO BRASIL\nC6 10477375').trocada, 'nota com um sinal solto não é recusada');

// O que o app não conferiu espera o OK da Gestão
const avisos = () => JSON.parse(roda('JSON.stringify(avisosEnvelopeOk_(ss))')), ok = d => { g.d = d; return roda('envelopeOk_(d)'); };
roda("ehDonoToken_ = t => t === 'dono' ? { nome: 'Rodrigo' } : null; semPin_ = () => ({ ok: false, sessao: true });");
const n0 = F.l.length; mails.length = 0; fecha('6-a', '2026-12-25', 80, '', { envFalta: ['o app não achou o número do lacre'] });
assert(mails.length === 1 && /^Conferência de envelope: caixa de 25\/12 \(R\$ 80,00\)$/.test(mails[0][1]) && /não achou o número do lacre/.test(mails[0][2]) && /emenda/.test(mails[0][2]), 'e-mail na dúvida');
assert(JSON.parse(roda('JSON.stringify(envelopes_(ss))')).abertos.find(x => x.d === '2026-12-25').espera, 'em dúvida não vai para a lista');
let av = avisos(); assert(av.length === 1 && av[0].tipo === 'critico' && av[0].gestao && av[0].aprova.id === '6-a' && av[0].aprova.v === 80, JSON.stringify(av));
fecha('7-a', '2026-12-25', 80, undefined, { corrige: '6-a', motivo: 'obs' }); assert.strictEqual(avisos().length, 1, 'corrigir outra coisa não tira a espera'); assert.strictEqual(mails.length, 1, 'nem manda outro e-mail');
const id = avisos()[0].aprova.id;
assert.strictEqual(ok({ token: 'x', id, lacre: '0099' }).ok, false, 'só a Gestão');
assert(/Digite o número/.test(ok({ token: 'dono', id, lacre: '' }).erro)); assert(/já está no caixa de 22\/12/.test(ok({ token: 'dono', id, lacre: '12345' }).erro));
assert(ok({ token: 'dono', id, lacre: '0099887' }).ok); assert(F.l[n0][33] === '0099887' && /^Conferido por Rodrigo/.test(F.l[n0][34]) && !JSON.parse(roda('JSON.stringify(envelopes_(ss))')).abertos.find(x => x.d === '2026-12-25').espera && !avisos().length);
assert(ok({ token: 'dono', id, lacre: '0099887' }).repetido); F.l.splice(n0);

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
