// Baldes do dia (Massas.gs). Uso: node testes/massas.js
const fs = require('fs'), vm = require('vm'), path = require('path'), assert = require('assert');
const g = vm.createContext({ console });
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'apps-script', 'Massas.gs'), 'utf8'), g);
const f = c => JSON.parse(JSON.stringify(vm.runInContext(c, g)));
const P = f('MASSA_PLANO_PADRAO'), N = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sab'];
const plano = (hoje, linhas) => { g.a = hoje; g.l = linhas; g.p = P; return f('planoCalculo_(p, a, l)'); };
const L = (dia, tem, rodei = 0) => [{ dia, item: 'Massa Tradicional', rodei, tem }];

// Semana seguindo a sugestão: duas semanas, começando no domingo com 60 massas.
const dia = i => new Date(Date.UTC(2027, 0, 3 + i, 12)).toISOString().slice(0, 10);
let tem = 60; // contagem de sábado à noite
for (let i = 0; i < 14; i++) {
  const p = plano(dia(i), L(dia(i - 1), tem + P.venda[(i + 6) % 7])); // a contagem de ontem ainda tinha a venda de ontem
  const antes = tem;
  tem = antes + p.rodar * P.balde - P.venda[i % 7];
  console.log(N[i % 7], 'começa', antes, 'rodar', p.rodar, 'bater', p.bater, p.alerta || '', 'sobra', tem);
  assert(tem >= 0, 'faltou massa');
  assert(p.rodar <= P.max);
  if (i % 7 >= 5) assert.strictEqual(p.rodar, 0, 'sexta e sábado não roda');
}
assert(plano('2027-01-08', L('2027-01-05', 300)).semContagem, 'contagem velha');
assert(plano('2027-01-08', []).semContagem);
// Já rodou e contou hoje: não pede de novo.
const r = plano('2027-01-04', L('2027-01-04', 60 + 140, 140));
assert.deepStrictEqual([r.rodar, r.hojeTxt], [0, 'Hoje: massa rodada ✓']);
// Quinta sem massa: roda o máximo e avisa a sexta.
const q = plano('2027-01-07', L('2027-01-07', 0));
assert.deepStrictEqual([q.rodar, q.bater > 0, /sexta/.test(q.alerta)], [3, true, true], JSON.stringify(q));
// Sexta com pouca massa: avisa.
assert(plano('2027-01-08', L('2027-01-08', 40)).alerta);
assert.strictEqual(plano('2027-01-04', L('2027-01-04', 60).concat({ dia: '2027-01-04', item: 'Massa Tradicional Mini', rodei: 0, tem: 0 }, { dia: '2027-01-04', item: 'Massa Integral', rodei: 0, tem: 0 })).extra.length, 2);
assert.strictEqual(g.planoNovo_({ venda: [1, 2], balde: 70, folga: 0, max: 3 }), null);
console.log('ok');
// Lendo a aba "Massas" de mentira, como a planilha manda.
vm.runInContext(`var MASSAS_ABA = 'Massas', linhas_ = s => s.l, hoje_ = (ss, d) => d.toISOString().slice(0, 10), ajustes_ = () => ({ massaPlano: { balde: 70 } });`, g);
g.ss = { getSheetByName: () => ({ l: vm.runInContext('[[new Date(), "Ana", "Massa Tradicional", 0, 60, ""]]', g) }) };
const av = f('avisosMassas_(ss)'); assert(av.length === 1 && /^Massas, hoje:/.test(av[0].titulo), JSON.stringify(av));
console.log('planilha ok', av[0].titulo, '|', av[0].sub);
