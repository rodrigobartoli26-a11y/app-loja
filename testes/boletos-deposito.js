// Divisão do depósito em boletos (js/guardado.js). Uso: node testes/boletos-deposito.js
const fs = require('fs'), vm = require('vm'), path = require('path'), assert = require('assert');
const w = {}; vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'js', 'guardado.js'), 'utf8'), { window: w, document: { addEventListener() {} } });
const b = v => [...w.Guardado.boletos(v)];
assert.deepStrictEqual(b(2730), [500, 499, 498, 497, 496, 240]); assert.deepStrictEqual(b(999), [500, 499]); assert.deepStrictEqual(b(1000), [500, 300, 200]); assert.deepStrictEqual(b(30), [30]); assert.deepStrictEqual(b(0), []);
for (let c = 5; c <= 1500000; c += 5) { // de R$ 0,05 a R$ 15.000
  const l = b(c / 100).map(v => Math.round(v * 100));
  assert(l.reduce((s, v) => s + v, 0) === c && new Set(l).size === l.length && l.every(v => v > 0 && v <= 50000) && (l.length === 1 || Math.min(...l) >= 5000), String(c));
}
console.log('Boletos do depósito OK');
