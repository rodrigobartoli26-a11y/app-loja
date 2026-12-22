// Confere se os arquivos do Apps Script carregam em qualquer ordem, como no Google (cada arquivo separado, no mesmo global).
// Um const que usa outro const de um arquivo carregado depois derruba a API inteira. Uso: node testes/carga.js <pasta>
const fs = require('fs'), vm = require('vm'), path = require('path');
const pasta = process.argv[2] || path.join(__dirname, '..', 'apps-script');
const arqs = fs.readdirSync(pasta).filter(f => /\.(gs|js)$/.test(f)).sort();
let erros = 0;
for (const lista of [arqs, [...arqs].reverse()]) {
  const g = vm.createContext({ console });
  for (const f of lista) try { vm.runInContext(fs.readFileSync(path.join(pasta, f), 'utf8'), g, { filename: f }); } catch (e) { erros++; console.log('ERRO ao carregar ' + f + ': ' + e.name + ' ' + String(e.message).slice(0, 120)); }
}
console.log(erros ? 'NÃO publicar.' : 'Carga OK: ' + arqs.length + ' arquivos.');
process.exit(erros ? 1 : 0);
