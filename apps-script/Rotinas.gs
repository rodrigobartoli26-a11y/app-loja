/**
 * Rotinas do dia: o que a loja tem que lançar, até que hora e em que dias (Ajustes › Horários dos avisos).
 * Alimenta a linha "Rotinas da loja hoje", os avisos de atraso e, no Histórico do dia, o que ficou sem fazer nos últimos dias.
 * ate: hora com fração (20.5 = 20h30) ou null = não cobrar. antes: quantas horas antes já lembra. dias: 0 = domingo.
 * Fechamento e massas lançados de madrugada (antes das 5h) contam para o dia anterior.
 */
const ROTINAS = [
  { k: 'abertura', curto: 'Abertura', n: 'Checklist de abertura', ir: 'checklists', ate: 11, antes: 1, falta: 'Checklist de abertura não feito', pend: 'Checklist de abertura pendente' },
  { k: 'horti', curto: 'Hortifruti', n: 'Hortifruti', ir: 'hortifruti', ate: 20, antes: 4, falta: 'Hortifruti não contado hoje', pend: 'Contagem do hortifruti pendente' },
  { k: 'massas', curto: 'Massas', n: 'Massas', ir: 'hortifruti', ate: 20, antes: 4, falta: 'Massas não contadas hoje', pend: 'Contagem das massas pendente' },
  { k: 'fechamento', curto: 'Fechamento', n: 'Checklist de fechamento', ir: 'checklists', ate: 22.5, antes: 1, falta: 'Checklist de fechamento não feito', pend: 'Checklist de fechamento pendente' },
  { k: 'caixa', curto: 'Caixa', n: 'Fechamento de caixa', ir: 'fechamento', ate: 22.5, antes: 1, falta: 'Caixa de hoje não fechado', pend: 'Falta fechar o caixa de hoje' },
  // Limpeza do dia: só nos dias que têm limpeza na lista (Ajustes › Checklists › Limpeza). O amarelo é da equipe; a Gestão só vê quando atrasa.
  { k: 'limpeza', curto: 'Limpeza', n: 'Limpeza do dia', ir: 'checklists', ate: 20, antes: 10, falta: 'Limpeza do dia não feita', pend: 'Limpeza do dia pendente' },
  // Contagem semanal (v0.108.0): no domingo. Como a limpeza, a Gestão só vê quando atrasa. desde: primeiro dia em que é cobrada.
  { k: 'contagem', curto: 'Contagem', n: 'Contagem semanal', ir: 'contagem', ate: 20, antes: 10, dias: [0], desde: '2027-01-03', falta: 'Contagem semanal não feita', pend: 'Contagem semanal: fazer hoje' }
];
// Ordem na tela "Rotina da loja" e nos avisos: pela hora; na mesma hora, a que começa antes; empatou, nesta ordem.
const ROT_ORDEM = ['abertura', 'limpeza', 'contagem', 'horti', 'massas', 'caixa', 'fechamento'];
function rotOrdenar_(l) {
  const a = x => x.ate === undefined ? 99 : x.ate, o = x => { const i = ROT_ORDEM.indexOf(x.k); return i < 0 ? 99 : i; };
  return l.slice().sort((x, y) => a(x) - a(y) || (y.antes || 0) - (x.antes || 0) || o(x) - o(y));
}
// Listas de quem nunca salvou os checklists nos Ajustes. Iguais às de js/config.js (CHECKLISTS.limpezas).
const LIMPEZAS_PADRAO = { 0: [{ t: 'Limpeza e organização do depósito' }, { t: 'Limpeza externa do quiosque' }, { t: 'Montar as caixas de delivery' }], 1: [{ t: 'Limpeza dos armários (dentro e fora) e do freezer' }, { t: 'Limpeza do expositor' }], 2: [{ t: 'Limpeza da geladeira' }, { t: 'Higienização das lixeiras' }], 3: [{ t: 'Limpeza do expositor' }, { t: 'Montar as caixas de delivery' }], 4: [{ t: 'Limpeza dos armários (dentro e fora)' }, { t: 'Higienização das lixeiras' }], 5: [{ t: 'Limpeza do expositor' }], 6: [{ t: 'Higienização das lixeiras' }] };
// Dias que ganharam limpeza nesta lista: não contam como não feita antes dela.
const LIMPEZAS_PADRAO_DESDE = { 0: '2027-01-03', 2: '2027-01-01', 3: '2027-01-01', 4: '2027-01-01', 5: '2027-01-01', 6: '2027-01-02' };
// Primeiro dia em que a limpeza é cobrada (v0.100.0). Dia da semana que ganhou limpeza depois tem a própria data em limpezasDesde (Equipe.gs), para não contar como não feita antes de existir.
const LIMPEZA_DESDE = '2026-12-28';
function limpezas_(ja) { const c = ja || listasChecklist_(); return (c ? c.limpezas : LIMPEZAS_PADRAO) || {}; }
// sem = dia da semana; dia = 'yyyy-MM-dd' (opcional).
function temLimpeza_(sem, dia) { const c = listasChecklist_(); return !!(limpezas_(c)[sem] || []).length && (!dia || dia >= LIMPEZA_DESDE && dia >= ((c ? c.limpezasDesde || {} : LIMPEZAS_PADRAO_DESDE)[sem] || '')); }
// Desde quando cada dia da semana tem limpeza. Dia que acabou de ganhar: a partir de hoje, ou de amanhã se já passou da hora.
function limpezasDesde_(novas) {
  const ss = planilha_(), era = (listasChecklist_() || { limpezasDesde: LIMPEZAS_PADRAO_DESDE }).limpezasDesde || {}, r = ajustes_().rotinas.limpeza, hoje = hoje_(ss, new Date(Date.now() + (r.ate !== null && rotAgora_(ss) >= r.ate ? 864e5 : 0))), out = {};
  Object.keys(novas).forEach(k => { const d = temLimpeza_(k) ? era[k] : hoje; if (d) out[k] = d; });
  return out;
}
// 'freezer, geladeira', para o aviso.
function limpezasTxt_(sem) { return (limpezas_()[sem] || []).map(x => { const t = String(x.t).replace(/^limpeza d(o|a|os|as|e) /i, ''); return /^.[A-ZÀ-Ú]/.test(t) ? t : t.charAt(0).toLowerCase() + t.slice(1); }).join(', '); }
const ehLimpeza_ = r => (r.tar || r.k) === 'limpeza';
const soAtrasada_ = r => ehLimpeza_(r) || r.k === 'contagem'; // a Gestão só vê atrasada
const ROT_NOITE_H = 5, ROT_DIAS = 14;
// A loja abre todo dia, feriado também (Rodrigo, 01/01/2027); só o horário muda. Exceção: "Dias sem caixa", marcada à mão.
// Dia em que a loja começa a usar o app: ajustes.inicioUso, 'yyyy-MM-dd' ou '' = ainda sem data (Ajustes › Horários dos avisos).
// Antes dele, a lista do dia aparece, mas nenhuma rotina fica atrasada nem conta como não feita. Os alertas da Gestão têm a própria data (desde).
function emUso_(dia) { const i = ajustes_().inicioUso; return !!i && dia >= i; }

// Uma vez só: quem ainda tinha os ajustes de antes da v0.66.5 (sem data de começo e três rotinas sem hora) passa a ter as rotinas completas.
// Depois do primeiro salvamento fica marcado em "completo" e vale o que a Gestão escolher, inclusive "sem data" e "não avisar".
function ligarRotinas_(a) {
  // v0.108.0: a abertura passa a lembrar 1 hora antes. Uma vez só, e só para quem estava no padrão antigo (11h, sem lembrar antes).
  if (!a.aberturaLembra) { const r = a.rotinas || {}, x = r.abertura; a = Object.assign({}, a, { aberturaLembra: true }, x && x.ate === 11 && x.antes === 0 ? { rotinas: Object.assign({}, r, { abertura: Object.assign({}, x, { antes: 1 }) }) } : {}); }
  if (a.completo) return a;
  const g = Object.assign({}, a.rotinas);
  ROTINAS.forEach(r => { if (g[r.k] && g[r.k].ate === null) g[r.k] = Object.assign({}, g[r.k], { ate: r.ate, antes: r.antes }); });
  return Object.assign({}, a, { completo: true, inicioUso: a.inicioUso || AJ_PADRAO.inicioUso, rotinas: g });
}

/* ---------- Alertas incluídos pela Gestão (Ajustes › Horários dos avisos) ----------
 * Ficam nos ajustes: alertas = [{ k: 'alerta-…', tar, n, ate, antes, dias, desde: 'yyyy-MM-dd' }].
 * tar = a tarefa do app a que o alerta está ligado (AL_TAREFAS): o toque abre a tarefa e o aviso sai sozinho quando ela é feita no dia. n = texto do aviso, ou vazio.
 * Os criados antes da v0.67.0 não têm tar: a equipe marca como feito no próprio aviso (aba "Alertas feitos"), até a Gestão escolher a tarefa. */
// ult: fórmula da última vez feita, para o widget (aba "Horários dos avisos"). Menos 5/24: o que é feito de madrugada conta para o dia anterior.
const AL_TAREFAS = {
  abertura: { ult: 'MAXIFS(Checklists!B2:B;Checklists!D2:D;"Abertura")' }, horti: { ult: 'MAXIFS(Baixas!A2:A;Baixas!E2:E;"Hortifruti")' },
  massas: { ult: 'MAX(Massas!A2:A)-5/24' }, fechamento: { ult: 'MAXIFS(Checklists!B2:B;Checklists!D2:D;"Fechamento")-5/24' }, caixa: { ult: "MAX('Fechamentos de caixa'!A2:A)" },
  limpeza: { ult: 'MAXIFS(Checklists!B2:B;Checklists!D2:D;"Limpeza do dia")' },
  deposito: { n: 'Buscar no depósito', ir: 'deposito', ult: "MAX(MAXIFS(Baixas!A2:A;Baixas!E2:E;\"Baixa\");'Depósito - não pegou'!A2:A)" },
  recebimento: { n: 'Recebimento', ir: 'recebimento', ult: 'MAXIFS(Recebimentos!B2:B;Recebimentos!I2:I;"<>Desfeito")' },
  descarte: { n: 'Descarte', ir: 'descarte', ult: 'MAX(Descartes!A2:A)' }, contagem: { n: 'Contagem semanal', ir: 'contagem', ult: 'Consumo!B4' }
};
ROTINAS.forEach(r => { Object.assign(AL_TAREFAS[r.k], { n: r.n, ir: r.ir, falta: r.falta, pend: r.pend }); });
const AL_ABA = 'Alertas feitos', AL_CAB = ['Data', 'Quem', 'Código', 'Alerta'], AL_MAX = 20;
// Tudo o que o dia cobra: as rotinas do app e os alertas da Gestão, cada um com o seu horário em c.
function rotinasTodas_() {
  const a = ajustes_();
  return ROTINAS.map(r => Object.assign({ c: a.rotinas[r.k] }, r)).concat(a.alertas.map(x => {
    const t = AL_TAREFAS[x.tar], o = { c: x, k: x.k, tar: x.tar || '', incluido: true, alerta: !t, ir: t ? t.ir : '', n: x.n || (t ? t.n : 'Alerta') }; // alerta: a equipe marca à mão
    return Object.assign(o, { tarefa: t && x.n ? t.n : '', falta: x.n || (t && t.falta) || o.n + ': ainda não feito', pend: x.n || (t && t.pend) || o.n + ': fazer hoje' });
  }));
}
// d = { alerta: { k (vazio = novo), tar, n, ate, antes, dias }, excluir }. Só pela equipeAdm_, que confere a Gestão.
function salvarAlerta_(d) {
  const x = d.alerta || {}, l = ajustes_().alertas.slice(), i = l.findIndex(y => y.k === String(x.k || ''));
  if (x.k && i < 0) return { ok: false, erro: 'Alerta não encontrado. Abra a tela de novo.' };
  if (d.excluir) { if (i < 0) return { ok: false, erro: 'Alerta não encontrado.' }; l.splice(i, 1); }
  else {
    const tar = String(x.tar || ''), n = String(x.n || '').replace(/^[=+\-@\s]+/, '').replace(/\s+/g, ' ').trim().slice(0, 40), ate = Number(x.ate), antes = Number(x.antes);
    const dias = (Array.isArray(x.dias) ? x.dias : []).map(Number).filter((v, j, t) => v >= 0 && v <= 6 && v % 1 === 0 && t.indexOf(v) === j).sort();
    if (!Object.prototype.hasOwnProperty.call(AL_TAREFAS, tar)) return { ok: false, erro: tar || x.tar === '' ? 'Escolha a tarefa.' : 'O app mudou. Feche, abra de novo e escolha a tarefa do alerta.' };
    if (!(ate >= ROT_NOITE_H && ate < 24) || !(antes >= 0 && antes <= 12) || !dias.length) return { ok: false, erro: 'Confira a hora e os dias.' };
    const g = ajustes_().rotinas[tar], junto = c => c.ate === ate && c.dias.some(v => dias.indexOf(v) >= 0);
    if (g && junto(g) || l.some(y => y.k !== x.k && y.tar === tar && junto(y))) return { ok: false, erro: AL_TAREFAS[tar].n + ' já tem aviso às ' + rotHora_(ate) + '. Escolha outra hora.' };
    if (i < 0 && l.length >= AL_MAX) return { ok: false, erro: 'Já são ' + AL_MAX + ' alertas. Exclua um antes.' };
    // Criado depois da hora: começa a valer amanhã, para não nascer atrasado.
    const ss = planilha_(), desde = i >= 0 ? l[i].desde : hoje_(ss, new Date(Date.now() + (rotAgora_(ss) >= ate ? 864e5 : 0)));
    const novo = { k: i >= 0 ? l[i].k : 'alerta-' + Utilities.getUuid().slice(0, 8), tar: tar, n: n, ate: ate, antes: antes, dias: dias, desde: desde };
    if (i >= 0) l[i] = novo; else l.push(novo);
  }
  salvarAjustes_({ alertas: l }); gravarHorarios_();
  return dadosEquipe_(true);
}
// Qualquer pessoa com PIN marca. d = { token, k }
function alertaFeito_(d) {
  const p = pessoaDoToken_(d.token); if (!p) return semPin_();
  const x = ajustes_().alertas.find(y => y.k === String(d.k)); if (!x) return { ok: false, erro: 'Esse alerta não existe mais.' };
  if (x.tar) return { ok: false, erro: 'Esse aviso sai sozinho quando a tarefa for feita no app.' };
  const ss = planilha_(), dia = hoje_(ss); if ((rotinasFeitas_(ss, dia)[dia] || {})[x.k]) return { ok: true, repetido: true };
  aba_(ss, AL_ABA, AL_CAB).appendRow([new Date(), p.nome, x.k, x.n]);
  return { ok: true };
}

// Horários de todas as rotinas a partir dos ajustes guardados. Antes da v0.60.0 só existiam aberturaAte e massasAte.
function rotinasDe_(a) {
  const g = a.rotinas || {}, velho = { abertura: a.aberturaAte, massas: a.massasAte }, out = {};
  ROTINAS.forEach(r => { out[r.k] = Object.assign({ ate: velho[r.k] === undefined ? r.ate : velho[r.k], antes: r.antes, dias: r.dias || [0, 1, 2, 3, 4, 5, 6] }, g[r.k]); });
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
    if (r[3] === 'Limpeza do dia') por(hoje_(ss, r[1]), 'limpeza', r[2], r[1], falta); // sem a regra da madrugada: a lista do app é a do dia do calendário
    if (r[3] === 'Fechamento') por(noite(r[1]), 'fechamento', r[2], r[1], falta);
  });
  aba('Baixas', 5).forEach(r => { if (r[4] === 'Hortifruti' && serve(r[0])) por(hoje_(ss, r[0]), 'horti', r[1], r[0]); });
  aba(MASSAS_ABA, 2).forEach(r => { if (serve(r[0])) por(noite(r[0]), 'massas', r[1], r[0]); });
  aba(AL_ABA, 3).forEach(r => { if (serve(r[0])) por(hoje_(ss, r[0]), String(r[2]), r[1], r[0]); });
  // Só quando algum alerta usa, para não ler abas à toa.
  const usa = t => ajustes_().alertas.some(x => x.tar === t);
  if (usa('deposito')) { aba('Baixas', 5).forEach(r => { if (r[4] === 'Baixa' && serve(r[0])) por(hoje_(ss, r[0]), 'deposito', r[1], r[0]); }); aba(DEPF_ABA, 6).forEach(r => { if (serve(r[0])) por(hoje_(ss, r[0]), 'deposito', r[1], r[0]); }); }
  if (usa('recebimento')) aba(REC_ABA, REC_CAB.length).forEach(r => { if (serve(r[1]) && r[8] !== 'Desfeito') por(hoje_(ss, r[1]), 'recebimento', r[2], r[1]); });
  if (usa('descarte')) aba('Descartes', 7).forEach(r => { if (serve(r[0])) por(hoje_(ss, r[0]), 'descarte', r[1], r[0]); });
  if (usa('contagem') || contagemConta_(ss, desde)) {
    const c = JSON.parse(PropertiesService.getScriptProperties().getProperty('CONT_ULTIMA') || 'null'), co = ss.getSheetByName('Consumo'), b4 = co && co.getRange('B4').getValue();
    aba('Histórico', 1).concat([[b4]]).forEach(r => { if (serve(r[0])) por(hoje_(ss, r[0]), 'contagem', '', ''); });
    if (c && c.quando) por(hoje_(ss, new Date(c.quando)), 'contagem', c.quem, new Date(c.quando));
  }
  const shF = abaFech_(ss); if (shF) linhas_(shF, FECH_CAB.length).forEach(r => { if (r[0]) por(diaFech_(ss, r), 'caixa', r[1], new Date(Number(String(r[FECH_ID]).split('-')[0]))); });
  return out;
}
// Algum dia de "desde" até hoje tem contagem semanal?
function contagemConta_(ss, desde) {
  const c = ajustes_().rotinas.contagem; if (c.ate === null) return false;
  for (let d = desde, h = hoje_(ss), n = 0; d <= h && n < 7; n++, d = new Date(Date.parse(d + 'T12:00:00Z') + 864e5).toISOString().slice(0, 10)) if (c.dias.indexOf(new Date(d + 'T12:00:00Z').getUTCDay()) >= 0) return true;
  return false;
}
// Horário especial do dia (Recados.gs): o checklist de fechamento e o caixa acompanham a hora em que a loja fecha; os alertas ligados a eles andam o mesmo tanto.
function rotHoraDoDia_(r, esp, todas) {
  const k = r.tar || r.k; if (esp === null || (k !== 'fechamento' && k !== 'caixa') || r.c.ate === null) return r.c;
  const base = todas.find(x => x.k === k).c.ate, novo = r.k === k ? esp + RE_FOLGA : base === null ? r.c.ate : r.c.ate + esp + RE_FOLGA - base;
  return Object.assign({}, r.c, { ate: Math.min(Math.max(novo, ROT_NOITE_H), 23.98), especial: true });
}
// As rotinas de um dia: as que eram para fazer nele e as que foram feitas mesmo sem ser o dia.
function rotinasDoDia_(ss, dia, feitas, todas) {
  const tz = ss.getSpreadsheetTimeZone(), sem = new Date(dia + 'T12:00:00Z').getUTCDay(), f = feitas[dia] || {}, esp = horaEspecial_(ss, dia);
  return todas.map(r => {
    const x = f[r.tar || r.k], c = rotHoraDoDia_(r, esp, todas), q = x && x.quando;
    return { k: r.k, n: r.n, curto: r.curto, ir: r.ir, alerta: r.alerta, incluido: r.incluido, tarefa: r.tarefa || undefined, ok: !!x, quem: x ? x.quem : '', hora: q instanceof Date && !isNaN(q) ? Utilities.formatDate(q, tz, 'HH:mm') : '', faltaram: x ? x.faltaram : 0,
      devida: c.dias.indexOf(sem) >= 0 && (!c.desde || dia >= c.desde) && (!r.desde || dia >= r.desde) && (!ehLimpeza_(r) || temLimpeza_(sem, dia)), ate: c.ate === null ? undefined : c.ate, antes: c.antes, especial: c.especial };
  }).filter(x => x.devida || (x.ok && !x.incluido) || (x.ok && x.alerta));
}
function rotAgora_(ss) { const t = Utilities.formatDate(new Date(), ss.getSpreadsheetTimeZone(), 'H:mm').split(':'); return Number(t[0]) + Number(t[1]) / 60; }
function rotinasHoje_(ss) {
  const dia = hoje_(ss), h = rotAgora_(ss), uso = emUso_(dia), l = rotinasDoDia_(ss, dia, rotinasFeitas_(ss, dia), rotinasTodas_());
  // Antes do começo do uso na loja, a lista do dia aparece, mas sem atraso nem lembrete.
  l.forEach(x => { const cobra = !x.ok && x.devida && x.ate !== undefined && (uso || x.incluido); x.atrasado = cobra && h >= x.ate; x.lembra = cobra && h >= x.ate - x.antes; });
  return l;
}

// Linha "Rotinas da loja hoje" da tela inicial (todos veem): o que já foi lançado hoje, por quem e a que horas. Embaixo do título, o que falta.
function feitoHoje_(ss) {
  const l = rotinasHoje_(ss), falta = l.filter(x => !x.ok), i = ajustes_().inicioUso, av = [];
  if (!emUso_(hoje_(ss))) av.push({ gestao: true, dono: true, icone: '✓', titulo: i ? 'A loja começa a usar o app em ' + i.slice(8, 10) + '/' + i.slice(5, 7) : 'Rotinas da loja: falta o dia de começar', sub: 'até lá, nada fica atrasado', ir: 'equipe' });
  return !l.length ? av : av.concat([{ feito: l, icone: '✓', titulo: (l.some(x => !x.alerta) ? 'Rotinas da loja hoje: ' : 'Alertas de hoje: ') + (l.length - falta.length) + ' de ' + l.length + (l.some(x => !x.alerta) ? ' feitas' : ' feitos'), sub: falta.length ? 'Falta: ' + falta.map(x => x.curto || x.n).join(', ') : 'Tudo feito' }]);
}
// aba: qual checklist o toque abre. semDono: a Gestão não vê.
// Avisos na hora de lembrar ou atrasado. naLinha: para a Gestão basta a linha "Rotinas da loja hoje"; a equipe vê os dois.
function avisosRotinas_(ss) {
  const todas = rotinasTodas_(), sem = new Date(hoje_(ss) + 'T12:00:00Z').getUTCDay();
  const hoje = rotOrdenar_(rotinasHoje_(ss)), uso = emUso_(hoje_(ss));
  const l = hoje.filter(x => x.lembra).map(x => { const r = todas.find(y => y.k === x.k), limpa = ehLimpeza_(r);
    return { tipo: x.atrasado ? 'critico' : '', icone: '✓', titulo: x.atrasado ? r.falta : r.pend, sub: (r.tarefa ? r.tarefa + ', ' : '') + (x.atrasado ? 'passou das ' : 'até as ') + rotHora_(x.ate) + (x.especial ? ', horário especial' : '') + (limpa ? ': ' + limpezasTxt_(sem) : ''), ir: r.ir, aba: r.ir === 'checklists' ? r.tar || r.k : undefined, semDono: soAtrasada_(r) && !x.atrasado || undefined, naLinha: true, marca: r.alerta ? r.k : undefined }; });
  // "A seguir", só para a equipe: a próxima rotina que ainda não está na hora.
  const prox = hoje.filter(x => uso && !x.ok && x.devida && !x.incluido && x.ate !== undefined && !x.lembra).sort((a, b) => (a.ate - a.antes) - (b.ate - b.antes))[0];
  if (prox) l.push({ soEquipe: true, seguir: true, naLinha: true, icone: '✓', titulo: 'A seguir: ' + prox.n, sub: prox.antes ? 'começa às ' + rotHora_(prox.ate - prox.antes) : 'até as ' + rotHora_(prox.ate), ir: prox.ir, aba: prox.ir === 'checklists' ? prox.k : undefined });
  return l;
}
// Tela "Rotina da loja" da equipe (js/dia.js). Alerta ligado a uma rotina que já está na lista não repete.
function rotinasTela_(ss) {
  const sem = new Date(hoje_(ss) + 'T12:00:00Z').getUTCDay(), todas = rotinasTodas_(), l = rotinasHoje_(ss), tem = k => l.some(x => !x.incluido && x.k === k);
  return rotOrdenar_(l.filter(x => !x.alerta && !(x.incluido && tem(todas.find(y => y.k === x.k).tar)))).map(x => { const r = todas.find(y => y.k === x.k), k = r.tar || r.k;
    return { k: k, n: x.n, ir: x.ir, ok: x.ok, quem: x.quem, hora: x.hora, faltaram: x.faltaram, ate: x.ate, antes: x.antes, atrasado: x.atrasado, lembra: x.lembra, det: k === 'limpeza' ? limpezasTxt_(sem) : '' }; });
}

// Para o Histórico: { rotinas: as do dia aberto, semFazer: dias anteriores com algo sem fazer, do mais novo para o mais antigo }.
// Só conta do começo do uso na loja em diante (antes: o dia aberto é anterior a ele) e pula os dias em que a loja não abriu.
function rotinasHistorico_(ss, dia) {
  const hoje = hoje_(ss), atras = n => new Date(Date.parse(hoje + 'T12:00:00Z') - n * 864e5).toISOString().slice(0, 10);
  const ini = atras(ROT_DIAS), todas = rotinasTodas_(), feitas = rotinasFeitas_(ss, dia < ini ? dia : ini), fechada = {}, semFazer = [];
  semCaixa_(ss).forEach(x => { fechada[x.d] = true; });
  const uso = ajustes_().inicioUso, antes = !emUso_(dia);
  for (let n = 1; n <= ROT_DIAS; n++) {
    const d = atras(n); if (!emUso_(d)) break; if (fechada[d]) continue;
    const l = rotinasDoDia_(ss, d, feitas, todas), falta = l.filter(x => !x.ok || x.faltaram);
    if (falta.length) semFazer.push({ d: d, total: l.length, falta: falta.map(x => ({ n: x.n, faltaram: x.faltaram })) });
  }
  return { rotinas: dia > hoje ? [] : rotinasDoDia_(ss, dia, feitas, todas).filter(x => !antes || x.ok), antes: antes, uso: uso, fechada: !!fechada[dia], hoje: hoje, dias: ROT_DIAS, semFazer: semFazer };
}

/* ---------- Aba "Horários dos avisos" (Planilha de Compras): o widget do celular do Rodrigo lê A2:F6 daqui ---------- */
// Cópia dos ajustes, só para leitura: mudar na aba não muda o app. Hora vazia = não cobrar. Dias: 0 = domingo.
// Linhas 2 a 6: as cinco rotinas, sempre nesta ordem. Linha 7: a limpeza, com o nome no masculino porque o widget escreve "Não feito", só com os dias que têm limpeza (sem nenhum, linha vazia). Depois: os alertas da Gestão. Não mudar a ordem das colunas.
// I (alertas e limpeza) = tarefa a que o alerta está ligado; vazio = a equipe marca à mão.
// H1:H2 = começo do uso na loja, 'yyyy-MM-dd' ou 'sem data': antes desse dia, as cinco rotinas não são cobradas (os alertas são).
// F (última vez) só no hortifruti e nos alertas, para o widget não precisar ler as abas inteiras; 0 = nunca.
const ROT_ABA = 'Horários dos avisos', ROT_CAB = ['Código', 'Rotina', 'Até (hora)', 'Lembrar antes (horas)', 'Dias (0 = domingo)', 'Última vez feita', 'Só leitura: mude no app, em Ajustes › Horários'];
function gravarHorarios_() {
  try {
    const ss = planilha_(), todas = rotinasTodas_(), ja = ss.getSheetByName(ROT_ABA), velhas = ja ? Math.max(0, ja.getLastRow() - 1 - todas.length) : 0;
    // Limpeza: o widget não conhece as listas, então vão só os dias que têm alguma, sem lembrete antes (a Gestão só vê atrasada). Linha vazia ele ignora.
    const l = todas.map(r => { const dias = ehLimpeza_(r) ? r.c.dias.filter(s => temLimpeza_(s)) : r.c.dias; return !dias.length ? ['', '', '', '', ''] : [r.k, r.k === 'limpeza' ? 'Checklist de limpeza' : r.n, r.c.ate === null ? '' : r.c.ate, soAtrasada_(r) ? 0 : r.c.antes, dias.join(',')]; }); for (let i = 0; i < velhas; i++) l.push(['', '', '', '', '']);
    const uso = [['Começo do uso na loja'], [ajustes_().inicioUso || 'sem data']], tar = [['Tarefa do alerta']].concat(l.map((x, i) => [x[0] ? todas[i].tar || (x[0] === 'limpeza' || x[0] === 'contagem' ? x[0] : '') : '']));
    if (ja && !velhas && JSON.stringify(ja.getRange(1, 8, 2, 1).getValues()) === JSON.stringify(uso) && JSON.stringify(ja.getRange(2, 1, l.length, 5).getValues()) === JSON.stringify(l) && JSON.stringify(ja.getRange(1, 9, tar.length, 1).getValues()) === JSON.stringify(tar)) return;
    const sh = aba_(ss, ROT_ABA, ROT_CAB); if (todas.some(r => r.alerta)) aba_(ss, AL_ABA, AL_CAB); // a fórmula precisa da aba
    sh.getRange(2, 5, l.length, 1).setNumberFormat('@'); // "1,2" como texto; sem isso vira número
    sh.getRange(2, 1, l.length, 5).setValues(l);
    sh.getRange(1, 8, 2, 1).setNumberFormat('@').setValues(uso);
    sh.getRange(1, 9, tar.length, 1).setValues(tar);
    l.forEach((x, i) => {
      const f = x[0] === 'horti' ? '=MAXIFS(Baixas!A2:A;Baixas!E2:E;"Hortifruti")' : tar[i + 1][0] ? '=IFERROR(MAX(0;' + AL_TAREFAS[tar[i + 1][0]].ult + ');0)' : todas[i] && todas[i].alerta ? '=MAXIFS(\'' + AL_ABA + '\'!A2:A;\'' + AL_ABA + '\'!C2:C;"' + x[0] + '")' : '', c = sh.getRange(2 + i, 6);
      if (f) c.setFormula(f).setNumberFormat('dd/MM/yyyy HH:mm'); else c.setValue('');
    });
  } catch (e) { console.error(e); } // o widget fica com os horários anteriores; o app não depende disto
}
