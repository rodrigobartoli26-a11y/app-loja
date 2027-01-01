// Saldo digitado (quando o robô para) e reserva da Stone, cada um por si (Caixa.gs). Uso: node testes/caixa-saldo.js
const fs = require('fs'), vm = require('vm'), path = require('path'), assert = require('assert');
const g = vm.createContext({ console, Date, LINHAS: { 'Saldo em conta': 1, 'Data do saldo': 2, 'Reserva da Stone': 3, 'Data da reserva': 4 }, cel: {}, SpreadsheetApp: { openById: () => ({ getSheetByName: () => ({ getRange: (l, c) => ({ setValue: v => { g.cel[l + ',' + c] = v; } }) }) }), flush() {} }, Utilities: { formatDate: () => '01/01/2030 10:00' } });
const pasta = path.join(__dirname, '..', 'apps-script');
fs.readdirSync(pasta).filter(f => f.endsWith('.gs')).forEach(f => vm.runInContext(fs.readFileSync(path.join(pasta, f), 'utf8'), g, { filename: f }));
vm.runInContext("ehDonoToken_=()=>({nome:'Dono'}); planilha_=()=>({getSpreadsheetTimeZone:()=>'UTC'}); hoje_=()=>'2030-01-20'; dataLanc_=(x,d)=>d; dadosCaixa_=()=>({ok:true}); gsRegras_=()=>n=>({lin:LINHAS[n],v:n==='Reserva da Stone'?50:0});", g);
const vai = d => { g.cel = {}; g.d = d; return [vm.runInContext('caixaSaldo_(d)', g).ok, g.cel['1,2'], g.cel['2,2'], g.cel['3,2'], g.cel['4,2']]; }, N = undefined;
assert.deepStrictEqual(vai({ dia: '2030-01-19', c6: 10, santander: 5.5 }), [true, 15.5, '2030-01-19', N, N], 'só o saldo não mexe na reserva');
assert.deepStrictEqual(vai({ reserva: 50 }), [true, N, N, 50, '2030-01-20'], 'só a reserva não mexe no saldo e renova a data');
assert.deepStrictEqual(vai({ dia: '2030-01-19', c6: 1, santander: 2, reserva: 60 }), [true, 3, '2030-01-19', 60, '2030-01-19'], 'versão antiga do app');
for (const d of [{}, { dia: '2030-01-19' }, { reserva: -1 }, { reserva: 'x' }, { reserva: null }, { dia: '2030-01-21', c6: 1, santander: 1 }, { dia: '', c6: 1, santander: 1 }, { dia: '2029-12-01', c6: 1, santander: 1 }]) assert.deepStrictEqual(vai(d), [false, N, N, N, N], JSON.stringify(d));
console.log('Saldo e reserva OK.');
