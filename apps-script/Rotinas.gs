/**
 * Rotinas do dia: o que a loja tem que lançar, até que hora e em que dias (Ajustes › Horários dos avisos).
 * Alimenta a linha "Feito hoje", os avisos de atraso e, no Histórico do dia, o que ficou sem fazer nos últimos dias.
 * ate: hora com fração (20.5 = 20h30) ou null = não cobrar. antes: quantas horas antes já lembra. dias: 0 = domingo.
 * Fechamento e massas lançados de madrugada (antes das 5h) contam para o dia anterior.
 */
const ROTINAS = [
  { k: 'abertura', n: 'Checklist de abertura', ir: 'checklists', ate: 11, antes: 0, falta: 'Checklist de abertura não feito', pend: 'Checklist de abertura pendente' },
  { k: 'horti', n: 'Hortifruti', ir: 'hortifruti', ate: null, antes: 0, falta: 'Hortifruti não contado hoje', pend: 'Contagem do hortifruti pendente' },
  { k: 'massas', n: 'Massas', ir: 'hortifruti', ate: 20, antes: 4, falta: 'Massas não contadas hoje', pend: 'Contagem das massas pendente' },
  { k: 'fechamento', n: 'Checklist de fechamento', ir: 'checklists', ate: null, antes: 0, falta: 'Checklist de fechamento não feito', pend: 'Checklist de fechamento pendente' },
  { k: 'caixa', n: 'Fechamento de caixa', ir: 'fechamento', ate: null, antes: 0, falta: 'Caixa de hoje não fechado', pend: 'Falta fechar o caixa de hoje' }
];
const ROT_NOITE_H = 5, ROT_DIAS = 14;

// Horários de todas as rotinas a partir dos ajustes guardados. Antes da v0.60.0 só existiam aberturaAte e massasAte.
function rotinasDe_(a) {
  const g = a.rotinas || {}, velho = { abertura: a.aberturaAte, massas: a.massasAte }, out = {};
  ROTINAS.forEach(r => { out[r.k] = Object.assign({ ate: velho[r.k] === undefined ? r.ate : velho[r.k], antes: r.antes, dias: [0, 1, 2, 3, 4, 5, 6] }, g[r.k]); });
  return out;
}
// Confere o que veio do app e junta com o que já estava. Devolve null se algum valor não serve.
function rotinasNovas_(veio, atuais) {
  const out = Object.assign({}, atuais);
  for (const r of ROTINAS) {
    const x = veio[r.k]; if (!x) continue;
    const ate = x.ate === null ? null : Number(x.ate), antes = Number(x.antes), dias = (Array.isArray(x.dias) ? x.dias : []).map(Number).filter((d, i, l) => d >= 0 && d <= 6 && d % 1 === 0 && l.indexOf(d) === i).sort();
    if ((ate !== null && !(ate >= ROT_NOITE_H && ate < 24)) || !(antes >= 0 && antes <= 12) || !dias.length) return null;
    out[r.k] = { ate: ate, antes: antes, dias: dias };
  }
  return out;
}
function rotHora_(v) { const m = Math.round(v * 60); return Math.floor(m / 60) + 'h' + (m % 60 ? ('0' + m % 60).slice(-2) : ''); }

// { 'yyyy-MM-dd': { abertura: { quem, quando, faltaram }, ... } }, do dia "desde" em diante. Vale o último lançamento de cada dia.
function rotinasFeitas_(ss, desde) {
  const out = {}, lim = Date.parse(desde + 'T00:00:00Z') - 864e5, serve = d => d instanceof Date && d.getTime() >= lim;
  const noite = d => hoje_(ss, new Date(d.getTime() - ROT_NOITE_H * 36e5));
  const por = (dia, k, quem, quando, faltaram) => { if (dia >= desde) (out[dia] = out[dia] || {})[k] = { quem: String(quem || ''), quando: quando, faltaram: faltaram || 0 }; };
  const aba = (nome, n) => { const sh = ss.getSheetByName(nome); return sh ? linhas_(sh, n) : []; };
  aba(CHECK_ABA, 7).forEach(r => {
    if (!serve(r[1])) return;
    const falta = Math.max(0, (Number(r[5]) || 0) - (Number(r[4]) || 0));
    if (r[3] === 'Abertura') por(hoje_(ss, r[1]), 'abertura', r[2], r[1], falta);
    if (r[3] === 'Fechamento') por(noite(r[1]), 'fechamento', r[2], r[1], falta);
  });
  aba('Baixas', 5).forEach(r => { if (r[4] === 'Hortifruti' && serve(r[0])) por(hoje_(ss, r[0]), 'horti', r[1], r[0]); });
  aba(MASSAS_ABA, 2).forEach(r => { if (serve(r[0])) por(noite(r[0]), 'massas', r[1], r[0]); });
  aba(FECH_ABA, FECH_CAB.length).forEach(r => { if (r[0]) por(diaFech_(ss, r), 'caixa', r[1], new Date(Number(String(r[FECH_ID]).split('-')[0]))); });
  return out;
}
// As rotinas de um dia: as que eram para fazer nele e as que foram feitas mesmo sem ser o dia.
function rotinasDoDia_(ss, dia, feitas, cfg) {
  const tz = ss.getSpreadsheetTimeZone(), sem = new Date(dia + 'T12:00:00Z').getUTCDay(), f = feitas[dia] || {};
  return ROTINAS.map(r => {
    const x = f[r.k], c = cfg[r.k], q = x && x.quando;
    return { k: r.k, n: r.n, ir: r.ir, ok: !!x, quem: x ? x.quem : '', hora: q instanceof Date && !isNaN(q) ? Utilities.formatDate(q, tz, 'HH:mm') : '', faltaram: x ? x.faltaram : 0,
      devida: c.dias.indexOf(sem) >= 0, ate: c.ate === null ? undefined : c.ate, antes: c.antes };
  }).filter(x => x.devida || x.ok);
}
function rotAgora_(ss) { const t = Utilities.formatDate(new Date(), ss.getSpreadsheetTimeZone(), 'H:mm').split(':'); return Number(t[0]) + Number(t[1]) / 60; }
function rotinasHoje_(ss) {
  const dia = hoje_(ss), h = rotAgora_(ss), l = rotinasDoDia_(ss, dia, rotinasFeitas_(ss, dia), ajustes_().rotinas);
  l.forEach(x => { x.atrasado = !x.ok && x.devida && x.ate !== undefined && h >= x.ate; x.lembra = !x.ok && x.devida && x.ate !== undefined && h >= x.ate - x.antes; });
  return l;
}

// Linha "Feito hoje" da tela inicial (só Gestão): o que já foi lançado hoje, por quem e a que horas.
function feitoHoje_(ss) {
  const l = rotinasHoje_(ss), falta = l.filter(x => !x.ok); if (!l.length) return [];
  return [{ feito: l, gestao: true, icone: '✓', titulo: 'Feito hoje: ' + (l.length - falta.length) + ' de ' + l.length, sub: falta.length ? 'Falta: ' + falta.map(x => x.n).join(', ') : 'Tudo feito' }];
}
// Avisos para a equipe. naLinha: a Gestão já vê em "Feito hoje".
function avisosRotinas_(ss) {
  return rotinasHoje_(ss).filter(x => x.lembra).map(x => { const r = ROTINAS.find(y => y.k === x.k);
    return { tipo: x.atrasado ? 'critico' : '', icone: '✓', titulo: x.atrasado ? r.falta : r.pend, sub: (x.atrasado ? 'passou das ' : 'até as ') + rotHora_(x.ate), ir: r.ir, naLinha: true }; });
}

// Para o Histórico: { rotinas: as do dia aberto, semFazer: dias anteriores com algo sem fazer, do mais novo para o mais antigo }.
// Começa no primeiro dia com algum lançamento e pula os dias em que a loja não abriu.
function rotinasHistorico_(ss, dia) {
  const hoje = hoje_(ss), atras = n => new Date(Date.parse(hoje + 'T12:00:00Z') - n * 864e5).toISOString().slice(0, 10);
  const ini = atras(ROT_DIAS), cfg = ajustes_().rotinas, feitas = rotinasFeitas_(ss, dia < ini ? dia : ini), fechada = {}, semFazer = [];
  semCaixa_(ss).forEach(x => { fechada[x.d] = true; });
  const primeiro = Object.keys(feitas).filter(d => d >= ini).sort()[0] || hoje;
  for (let n = 1; n <= ROT_DIAS; n++) {
    const d = atras(n); if (d < primeiro) break; if (fechada[d]) continue;
    const l = rotinasDoDia_(ss, d, feitas, cfg), falta = l.filter(x => !x.ok || x.faltaram);
    if (falta.length) semFazer.push({ d: d, total: l.length, falta: falta.map(x => ({ n: x.n, faltaram: x.faltaram })) });
  }
  return { rotinas: dia > hoje ? [] : rotinasDoDia_(ss, dia, feitas, cfg), fechada: !!fechada[dia], hoje: hoje, dias: ROT_DIAS, semFazer: semFazer };
}

/* ---------- Aba "Horários dos avisos" (Planilha de Compras): o widget do celular do Rodrigo lê A2:F6 daqui ---------- */
// Cópia dos ajustes, só para leitura: mudar na aba não muda o app. Hora vazia = não cobrar. Dias: 0 = domingo.
// F só tem valor no hortifruti (última contagem), para o widget não precisar ler a aba Baixas inteira. Não mudar a ordem das colunas.
const ROT_ABA = 'Horários dos avisos', ROT_CAB = ['Código', 'Rotina', 'Até (hora)', 'Lembrar antes (horas)', 'Dias (0 = domingo)', 'Última vez feita', 'Só leitura: mude no app, em Ajustes › Horários'];
function gravarHorarios_() {
  try {
    const ss = planilha_(), cfg = ajustes_().rotinas, n = ROTINAS.length;
    const l = ROTINAS.map(r => { const c = cfg[r.k]; return [r.k, r.n, c.ate === null ? '' : c.ate, c.antes, c.dias.join(',')]; }), ja = ss.getSheetByName(ROT_ABA);
    if (ja && JSON.stringify(ja.getRange(2, 1, n, 5).getValues()) === JSON.stringify(l)) return;
    const sh = aba_(ss, ROT_ABA, ROT_CAB);
    sh.getRange(2, 5, n, 1).setNumberFormat('@'); // "1,2" como texto; sem isso vira número
    sh.getRange(2, 1, n, 5).setValues(l);
    sh.getRange(2 + ROTINAS.findIndex(r => r.k === 'horti'), 6).setFormula('=MAXIFS(Baixas!A2:A;Baixas!E2:E;"Hortifruti")').setNumberFormat('dd/MM/yyyy HH:mm');
  } catch (e) { console.error(e); } // o widget fica com os horários anteriores; o app não depende disto
}
