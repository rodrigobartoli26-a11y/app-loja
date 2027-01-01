// Leitura do relatório do Degust. Os textos têm o formato que o leitor do Google devolveu de fotos reais, com valores inventados. Uso: node testes/degust.js
const fs = require('fs'), vm = require('vm'), path = require('path'), assert = require('assert');
const g = vm.createContext({ console }), pasta = path.join(__dirname, '..', 'apps-script');
vm.runInContext(fs.readFileSync(path.join(pasta, 'Fechamento.gs'), 'utf8'), g);
const le = t => { g.t = t; return JSON.parse(vm.runInContext("JSON.stringify(Object.assign({ de: fechOrigem_('degust', t) }, analisarFechamento_('degust', t)))", g)); };
const topo = (dia, fundo, bruto, res) => 'FECHAMENTO DE\nCAIXA\nData Abertura....: ' + dia + ' 08:37 No. Abertura.....: 01\nFundo Inicial.\n' + fundo + '\n001 GERENTE\n*** RESULTADO OPERACIONAL ***\nVenda Balcao.....: ' + bruto +
  '\nVenda Delivery...:\n0,00\nFaturamento Bruto: (+) Tx. Entrega..: (+) Tx. Serv Mesa:\n' + bruto + '\n0,00\n0,00\n(-) Desconto......\n18,00\nRES. OPERACIONAL.:\n' + res + '\n* Canc. Adminis:\n0.00\n*** CONTAGEM DE NUMERARIOS ***\n';
const Z = '0,00 0,00\n0,00 0,00\n', z = n => n + '\n' + Z;

// Tabela com 18 linhas a mais (bandeiras), nomes separados dos números
const t24 = topo('24/12/2026', '400,00', '1.018.00', '1.000,00') + 'Tipo Pagto Sistema % Manual\nDINHEIRO\nDEBITO\nCREDITO\nPIX\nIFOOD ONLI\n10,00\n% 1,00 15,00 1,50\n500,00 50,00 505,00 50,50 290,50 29,05 250,00 25,00 199.50 19,95 220,00 22,00\n' +
  '0,00 0,00 150,00 15,00 VISA CREDI 0,00 0,00 0,00 0,00\nVISA DEBIT\n0.00 0,00 0,00 0,00\n' + ['MASTER CRE', 'MASTER DEB', 'ELO CREDIT', 'ELO DEBITO', 'AMEX', 'HIPERCARD', 'CABAL DEBI', 'CABAL CRED', 'VR', 'SODEXO', 'ALELO', 'QRLINX', 'TICKET', 'TICKET RES', 'TICKET ALI'].map(z).join('') +
  'VERO DEBIT 0,00 0,00\n0,00 0,00\nVERO CREDI 0,00 0,00\n0,00 0,00\n1140,00 114,00\nTOTAL 1000,00\nDIFERENCA\n140,00\nExplic: IFOOD\nTroco.....\n3.00\nNumero de Entrega.\n0\nTC-Total Cupom...\n40\nTM-Ticket Medio por Cupom.\n25,45\nTotal de cliente Vd. Mesa\n0\n';
const v24 = { abertura: 400, totalSistema: 1000, tickets: 40, dinheiro: 10, debito: 500, credito: 290.5, pix: 199.5 };
const semVale = r => { const v = Object.assign({}, r.valores); if (!v.vale) delete v.vale; return v; };
let r = le(t24); assert.deepStrictEqual([r.de, r.lido, r.confere, r.data], ['degust', true, true, '2026-12-24']); assert.deepStrictEqual(semVale(r), v24);
r = le(t24.replace(z('SODEXO'), 'SODEXO\n0,00 0,00\n0,00\n').replace(z('ALELO'), 'ALELO\n')); assert.deepStrictEqual([r.confere, semVale(r)], [true, v24], 'número zerado que o leitor perdeu não atrapalha');
r = le(t24.replace('10,00\n% 1,00 15,00 1,50\n', '')); assert(!r.lido, 'faltou uma linha com valor: não inventa');
// Bandeira com valor soma na sua forma
r = le(t24.replace('500,00 50,00', '400,00 40,00').replace('VISA DEBIT\n0.00 0,00', 'VISA DEBIT\n100,00 10,00')); assert.deepStrictEqual([r.confere, r.valores.debito, r.valores.credito], [true, 500, 290.5]);
r = le(t24.replace('500,00 50,00', '400,00 40,00').replace('TICKET RES\n0,00 0,00', 'TICKET RES\n100,00 10,00')); assert.deepStrictEqual([r.valores.debito, r.valores.vale], [400, 100]);

// Tabela curta
const t20 = topo('20/12/2026', '300,00', '3.060,00', '3.000,00') + 'Tipo Pagto Sistema X Manual\nDINHEIRO\nDEBITO\nCREDITO\nPIX\n% 300,00 10,00 100,00 3,33 900,00 30,00 950,00 31,67 800,50 26,68 850,00 28,33 999,50 33,32 1000.00 33,33\nIFOOD ONLI 0,00 0,00 700,00 23,33\nTOTAL 3000,00\nDIFERENCA 600,00\n3600,00 120,00\nExplic: IFOOD\nTroco......\n50,00\n' +
  'Numero de Entrega..\n0\nTC-Total Cupom....\n102\nTM-Ticket Medio por Cupon...:\n30.00\n';
r = le(t20); assert.deepStrictEqual([r.confere, r.valores], [true, { abertura: 300, totalSistema: 3000, tickets: 102, dinheiro: 300, debito: 900, credito: 800.5, pix: 999.5 }]);

// Foto de 31/12: nomes fora de ordem, números das quatro primeiras numa linha só, iFood sem nada no Manual e linhas zeradas perdidas
const t31 = topo('31/12/2026', '200,00', '2.011,00', '2.000,00') + 'DEBITO\nCREDITO\nPIX\nDINHEIRO 400,00 20,00 410,00 20,50 1.100,00 55,00 1.100,00 55,00 300,00 15,00 300,00 15,00 200,00 10,00 200,00 10,00 0.00000118,00 0,00 0,00 0,00 0,00\nIFOOD ONLI\nVISA CREDI VISA DEBIT\n' +
  'MASTER CRE 0,00 0,00 0,00 0,00 0,00\nMASTER DEB 0,00 0,00\nELO CREDIT\nAMEX\n0,00 0,00\n0,00\nTOTAL 2000,00\n2010,00 100,50\nDIFERENCA\n10,00\nExplic: IFOOD\nTroco.\n5,00\n';
const v31 = { abertura: 200, totalSistema: 2000, dinheiro: 400, debito: 1100, credito: 300, pix: 200 };
r = le(t31); assert.deepStrictEqual([r.confere, r.valores], [true, v31]);
r = le(t31.replace('IFOOD ONLI\n', '')); assert.notStrictEqual(r.confere, true, 'faltou um nome fixo: não adivinha'); assert.strictEqual(r.valores.debito, undefined, 'MASTER DEB zerado não vira débito zero');
r = le(t31.replace('400,00 20,00 410,00 20,50 ', '')); assert.notStrictEqual(r.confere, true, 'faltou a linha do dinheiro');
r = le(t20.replace('% 300,00', '% 0,00 0,00 0,00 0,00 300,00').replace('IFOOD ONLI 0,00 0,00 700,00 23,33', 'IFOOD ONLI')); assert.notStrictEqual(r.confere, true, 'zeros antes do dinheiro empurram as linhas: não confirma');
r = le(t20.replace('DINHEIRO\nDEBITO\nCREDITO\nPIX\n', 'DEBITO\nCREDITO\nPIX\nDINHEIRO\n')); assert.deepStrictEqual([r.confere, r.valores.dinheiro, r.valores.debito, r.valores.pix], [true, 300, 900, 999.5], 'tabela inteira com nomes trocados');

// Tickets
const tk = t => le(t).valores.tickets;
assert.strictEqual(tk(t20.replace('Cupom....\n102', 'Cupom....: 102')), 102);
assert.strictEqual(tk(t20.replace('Cupom....\n102', 'Cupom....')), 102, 'não leu o número: vale a conta');
assert.strictEqual(tk(t20.replace('30.00', '')), 102, 'não leu o ticket médio: vale o número');
assert.strictEqual(tk(t20.replace('\n102\n', '\n162\n')), undefined, 'os dois não batem: a pessoa digita');
assert.strictEqual(tk(t20.replace(/TC-[\s\S]*/, '')), undefined, 'foto cortada');
// O título da tabela saiu depois dos nomes, e a foto cortou os tickets
r = le(t24.replace('*** CONTAGEM DE NUMERARIOS ***\nTipo Pagto Sistema % Manual\nDINHEIRO\nDEBITO\nCREDITO\nPIX\nIFOOD ONLI\n10,00\n% ', 'Tipo Pagto Sistema\nDINHEIRO\nDEBITO\nCREDITO\nPIX\n*** CONTAGEM DE NUMERARIOS ***\n% Manual % 10,00 ')
  .replace('22,00\n0,00 0,00 150,00', '22,00\nIFOOD ONLI\n0,00 0,00 150,00').replace(/TC-[\s\S]*/, ''));
const sem = Object.assign({}, v24); delete sem.tickets; assert.deepStrictEqual([r.confere, semVale(r)], [true, sem]);

// Getnet e C6 na mesma foto: linhas intercaladas, risco de caneta ("/CREDITO") e sujeira ("==")
const gc = 'Getnet\nVia Estabelecimento\nFECHAMENTO FINAL\nDE: 27/12/26 00:00:00\nELO / ALELO\nQTDE\nVALOR\nCREDITO\nCR A VISTA\n2\n40,00\nSUB TOTAL\n2\n40,00\nDEBITO\nDB ELO\n7\n200,00\nSUB TOTAL\n7\n200,00\nTOTAL\n9\n240,00\nGoPay\nRelatorio Totais\n27/DEZ./2026 22:00\n' +
  'MASTERCARD\nQTDE\nVALOR\n* PIX C6 BANK *\n/CREDITO\nA VISTA\n11\nSUB TOTAL\n11\n==\n250,00\nVENDA\nQtd\nValor\n250,00\nOUTROS\n17\nDEBITO\nHASTERCARD\n16\n400,00\nTotal\n17\nR$ 500,50 R$ 500,50\nSUB TOTAL\n16\n400,00\nTotal:\n17\nR$ 500,50\n27\nTOTAL\n650,00\nTotal VENDA:\n77\nR$ 500,50\n54\nTOTAL GERAL\n890,00';
const le2 = (k, t) => { g.k = k; g.t = t; return JSON.parse(vm.runInContext('JSON.stringify(Object.assign({ de: fechOrigem_(k, t) }, analisarFechamento_(k, t)))', g)); };
r = le2('getnet', gc); assert.deepStrictEqual([r.de, r.confere, r.data, r.valores], ['getnet', true, '2026-12-27', { credito: 290, debito: 600, vale: 0, pix: 0, totalGeral: 890 }]);
r = le2('c6', gc); assert.deepStrictEqual([r.de, r.confere, r.data, r.cartao, r.valores], ['c6', true, '2026-12-27', false, { pix: 500.5 }]);
r = le2('getnet', gc.replace('54\nTOTAL GERAL\n890,00', '54\n890,00\nTOTAL GERAL')); assert.deepStrictEqual([r.confere, r.valores.totalGeral], [true, 890], 'total geral acima do nome');
r = le2('getnet', gc.replace('/CREDITO\n', '')); assert.strictEqual(r.confere, false, 'sem o título, crédito e débito podem estar trocados');
assert.strictEqual(le2('c6', gc.replace(/GoPay[\s\S]*/, '')).de, 'getnet', 'só a Getnet no lugar do C6 continua recusada');
assert.strictEqual(le2('getnet', t24).de, 'degust');
console.log('Degust OK');
