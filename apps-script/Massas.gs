/**
 * Baldes de massa do dia: quanto rodar hoje e quanto bater à tarde para amanhã (Rodrigo, 01/01/2027).
 * Parte da última contagem (aba Massas) e da venda esperada em cada dia da semana. Tradicional e Mini saem do mesmo balde; o Mini vale meia massa.
 * Roda de domingo a quinta. Na quinta a massa pronta tem de chegar até o sábado à noite; sexta e sábado só rodam se faltar (com aviso).
 * Os números mudam em Ajustes › Massas (ajustes "massaPlano"). A venda por dia é fixa: ainda não se atualiza sozinha.
 */
// venda: massas por dia, domingo a sábado (balcão + iFood, dezembro/2026). folga: sobra desejada. max: baldes por dia.
const MASSA_PLANO_PADRAO = { venda: [110, 115, 115, 105, 115, 110, 115], balde: 75, folga: 60, max: 3 };

function planoCfg_(a) { return Object.assign({}, MASSA_PLANO_PADRAO, (a || {}).massaPlano); }
// Baldes a rodar no dia da semana "dow" (0 = domingo), começando o dia com "tem" massas prontas.
function baldesDia_(p, dow, tem) {
  const venda = (a, b) => p.venda.slice(a, b + 1).reduce((s, x) => s + x, 0);
  let falta;
  if (dow >= 5) falta = venda(dow, 6) - tem; // sexta e sábado: só se não chegar até domingo
  else {
    falta = -Infinity;
    // Olha hoje e os próximos dias de rodar: adianta o que não couber neles (no máximo p.max baldes por dia).
    for (let k = dow; k <= 4; k++) falta = Math.max(falta, venda(dow, k === 4 ? 6 : k) + p.folga - tem - p.max * p.balde * (k - dow));
  }
  return Math.max(0, Math.ceil(falta / p.balde - 0.2)); // falta pequena não pede um balde a mais
}
// hoje: 'yyyy-MM-dd'. linhas: [{ dia, item, rodei, tem }] na ordem da aba Massas.
function planoCalculo_(p, hoje, linhas) {
  const dow = d => new Date(d + 'T12:00:00Z').getUTCDay(), ontem = new Date(Date.parse(hoje + 'T12:00:00Z') - 864e5).toISOString().slice(0, 10);
  const trad = linhas.filter(l => !/integral/i.test(l.item)), ultimo = trad.length ? trad[trad.length - 1].dia : '';
  if (ultimo !== hoje && ultimo !== ontem) return { dia: hoje, semContagem: true };
  const peso = i => /mini/i.test(i) ? 0.5 : 1, doDia = trad.filter(l => l.dia === ultimo), tem = {};
  doDia.forEach(l => { tem[l.item] = l.tem; });
  const total = Object.keys(tem).reduce((s, i) => s + tem[i] * peso(i), 0);
  const feito = ultimo === hoje ? doDia.reduce((s, l) => s + l.rodei * peso(l.item), 0) : 0;
  const d = dow(hoje), inicio = Math.max(0, ultimo === hoje ? total - feito : total - p.venda[dow(ontem)]); // massa pronta no começo de hoje
  let rodar = baldesDia_(p, d, inicio);
  if (d === 4) rodar = Math.min(rodar, Math.max(p.max, 0)); // o que passar fica para sexta
  const falta = feito ? Math.max(0, Math.ceil((rodar * p.balde - feito) / p.balde - 0.2)) : rodar;
  const amanha = Math.max(0, inicio + Math.max(feito, rodar * p.balde) - p.venda[d]);
  const bater = baldesDia_(p, (d + 1) % 7, amanha);
  const ultimoDe = re => { const l = linhas.filter(x => re.test(x.item) && x.dia === ultimo); return l.length ? l[l.length - 1].tem : null; };
  const mini = ultimoDe(/mini/i), integral = ultimoDe(/integral/i);
  const out = { dia: hoje, rodar: falta, feito: Math.round(feito), bater: bater, extra: [] };
  if (falta && (d === 5 || d === 6)) out.alerta = 'A massa pronta não chega até domingo.';
  else if (bater && (d === 4 || d === 5)) out.alerta = 'Rodar também ' + (d === 4 ? 'na sexta' : 'no sábado') + ': a massa não chega até domingo.';
  if (d <= 4 && mini !== null && mini < 10 && falta) out.extra.push('Fazer 1 pacote de Mini.');
  if (d <= 4 && integral !== null && integral < 10) out.extra.push('Integral: rodar 1 receita.');
  const bd = n => n + (n === 1 ? ' balde' : ' baldes');
  out.hojeTxt = falta ? 'Hoje: rodar ' + (feito ? 'mais ' : '') + bd(falta) : feito ? 'Hoje: massa rodada ✓' : 'Hoje: não precisa rodar massa';
  // Só aparece quando há o que preparar: uma linha dizendo "não precisa" embaixo de "rodar" confundia (Rodrigo, 01/01).
  out.tardeTxt = bater ? 'À tarde: deixar ' + bd(bater) + (bater === 1 ? ' pronto' : ' prontos') + ' para amanhã' : '';
  return out;
}
// Massas por balde de verdade: média das últimas 30 rodadas reais (Mini vale meia), a partir de 5. Antes disso, o número de Ajustes › Massas.
// Rodada de teste não conta: com o Modo teste ligado, nenhuma; depois, só as dos dias seguintes ao dia em que foi desligado.
function rendReal_(ss, a) {
  if (a.modoTeste !== false) return null;
  const sh = ss.getSheetByName(RODADAS_ABA); if (!sh) return null;
  const desde = a.testeFim || a.inicioUso || '';
  const l = sh.getLastRow() < 2 ? [] : sh.getRange(2, 1, sh.getLastRow() - 1, 9).getValues()
    .filter(r => r[0] instanceof Date && !/integral/i.test(r[3]) && Number(r[4]) > 0 && hoje_(ss, r[0]) > desde).slice(-30);
  if (l.length < 5) return null;
  const baldes = l.reduce((s, r) => s + Number(r[4]), 0);
  return Math.round(l.reduce((s, r) => s + (Number(r[5]) || 0) + (Number(r[8]) || 0) / 2, 0) / baldes);
}
function planoMassas_(ss) {
  const sh = ss.getSheetByName(MASSAS_ABA), dia = d => hoje_(ss, new Date(d.getTime() - 5 * 36e5)); // antes das 5h conta para o dia anterior
  const linhas = (sh ? linhas_(sh, 5) : []).filter(r => r[0] instanceof Date && r[2]).map(r => ({ dia: dia(r[0]), item: String(r[2]), rodei: Number(r[3]) || 0, tem: Number(r[4]) || 0 }));
  const a = ajustes_(), p = planoCfg_(a);
  p.balde = rendReal_(ss, a) || p.balde;
  return planoCalculo_(p, dia(new Date()), linhas);
}
function avisosMassas_(ss) {
  const p = planoMassas_(ss); if (p.semContagem) return []; // sem contagem, a rotina das massas já cobra
  return [{ icone: 'M', titulo: 'Massas, ' + p.hojeTxt.replace('Hoje', 'hoje'), sub: [p.tardeTxt].concat(p.alerta ? '⚠ ' + p.alerta : [], p.extra).filter(Boolean).join(' · '), ir: 'hortifruti', horti: 'M' }];
}
// Ajustes › Massas. Devolve null se algum número não servir.
function planoNovo_(x) {
  const n = (v, a, b) => v !== '' && v !== null && Number(v) >= a && Number(v) <= b;
  if (!x || !Array.isArray(x.venda) || x.venda.length !== 7 || !x.venda.every(v => n(v, 0, 2000)) || !n(x.balde, 10, 500) || !n(x.folga, 0, 1000) || !n(x.max, 1, 20)) return null;
  return { venda: x.venda.map(Number), balde: Number(x.balde), folga: Number(x.folga), max: Math.floor(Number(x.max)) };
}
