/**
 * Pendências do quiosque (manual, botão "Pendências"): equipe registra conserto, falta ou aviso;
 * a equipe registra e vê todas as abertas, também as da Gestão, para não repetir (Rodrigo, 27/12); só a Gestão marca como resolvida e muda a prioridade; cada pessoa corrige ou exclui o que lançou. Aba "Pendências" na Planilha de Compras.
 * Colunas: ID | Aberta em | Quem | O quê | Tipo | Urgente | Foto | Status | Resolvida em | Resolvida por | Obs | Prioridade
 * Prioridade: vazia = automática pelo texto (Prioridade.gs); preenchida = escolhida por alguém. Urgente = Sim só quando a prioridade é Urgente (o widget lê essa coluna).
 */
const PEND_ABA = 'Pendências';
const PEND_CAB = ['ID', 'Aberta em', 'Quem', 'O quê', 'Tipo', 'Urgente', 'Foto', 'Status', 'Resolvida em', 'Resolvida por', 'Obs', 'Prioridade'];

// Escolheu a mesma que o app sugere: fica automática e acompanha o texto se ele for corrigido.
function pendPrio_(prio, oque) { return PRIO_NIVEIS.indexOf(prio) >= 0 && prio !== prioridadeDoTexto_(oque).p ? prio : ''; }
function pendCab_(sh) { if (!sh.getRange(1, 12).getValue()) sh.getRange(1, 12).setValue(PEND_CAB[11]); }

// dados = { quem, quando, oque, tipo, prio, foto (base64 opcional) }. urgente: celular que ainda não atualizou o app.
function gravarPendencia_(id, d) {
  const ss = planilha_();
  const sh = aba_(ss, PEND_ABA, PEND_CAB);
  if (linhas_(sh, 1).some(r => r[0] === id)) return { ok: true, repetido: true };
  const quando = d.quando ? new Date(d.quando) : new Date(), prio = pendPrio_(d.prio || (d.urgente ? 'Urgente' : ''), d.oque), urgente = prio === 'Urgente';
  pendCab_(sh);
  let link = '';
  if (d.foto) {
    const nome = Utilities.formatDate(quando, ss.getSpreadsheetTimeZone(), 'yyyy-MM-dd HHmm') + ' Pendência.jpg';
    const blob = Utilities.newBlob(Utilities.base64Decode(String(d.foto).split(',')[1]), 'image/jpeg', nome);
    link = pastaEntrada_('Pendências').createFile(blob).getUrl();
  }
  sh.appendRow([id, quando, d.quem, d.oque, d.tipo, urgente ? 'Sim' : 'Não', link, 'Aberta', '', '', '', prio]);
  if (urgente) {
    MailApp.sendEmail(Session.getEffectiveUser().getEmail(), 'URGENTE – pendência no quiosque: ' + String(d.oque).slice(0, 60),
      'Registrada por ' + d.quem + ' (' + d.tipo + '):\n\n' + d.oque + (link ? '\n\nFoto: ' + link : '') + '\n\nAbra o app (Pendências) para acompanhar.');
  }
  return { ok: true };
}

// dados = { idPend, quem, obs }
function resolverPendencia_(id, d) {
  const sh = planilha_().getSheetByName(PEND_ABA); if (!sh) return { ok: true };
  const vals = linhas_(sh, 8);
  vals.forEach((r, i) => {
    if (r[0] === d.idPend && r[7] === 'Aberta') sh.getRange(i + 2, 8, 1, 4).setValues([['Resolvida', new Date(), d.quem || '', d.obs || '']]);
  });
  return { ok: true };
}

// Mudar uma pendência aberta. d = { token, idPend, op: 'prioridade'|'corrigir'|'excluir', prio, oque, tipo }
// Prioridade: só a Gestão. Corrigir e excluir: a Gestão em todas; os outros só no que eles mesmos lançaram.
function pendenciaMudar_(d) {
  const p = pessoaDoToken_(d.token); if (!p) return semPin_();
  const ss = planilha_(), sh = ss.getSheetByName(PEND_ABA), dono = p.papel === 'Gestão', id = String(d.idPend || '');
  const vals = sh && id ? linhas_(sh, 8) : [], i = vals.findIndex(r => String(r[0]) === id), r = vals[i];
  if (!r || r[7] !== 'Aberta') return Object.assign(listaPendencias_(p), { ok: false, erro: 'Esta pendência já foi resolvida ou excluída.' });
  if (!dono && (d.op === 'prioridade' || String(r[2]).trim() !== p.nome)) return { ok: false, erro: d.op === 'prioridade' ? 'Só a Gestão muda a prioridade.' : 'Só dá para mudar o que você lançou.' };
  if (d.op === 'prioridade') {
    if (PRIO_NIVEIS.indexOf(d.prio) < 0) return { ok: false, erro: 'Escolha a prioridade.' };
    pendCab_(sh); sh.getRange(i + 2, 6).setValue(d.prio === 'Urgente' ? 'Sim' : 'Não'); sh.getRange(i + 2, 12).setValue(pendPrio_(d.prio, r[3]));
  }
  else if (d.op === 'corrigir') {
    const oque = String(d.oque || '').replace(/^[=+\-@\s]+/, '').trim().slice(0, 500), tipo = String(d.tipo || '').replace(/^[=+\-@\s]+/, '').trim().slice(0, 40);
    if (oque.length < 3) return { ok: false, erro: 'Escreva o que aconteceu.' };
    if (!tipo) return { ok: false, erro: 'Escolha o tipo.' };
    sh.getRange(i + 2, 4, 1, 2).setValues([[oque, tipo]]);
  } else if (d.op === 'excluir') { // some da lista; fica uma linha em "Excluídos", como no Histórico do dia
    excPendencia_(ss, id);
    aba_(ss, EXC_ABA, EXC_CAB).appendRow([r[1] instanceof Date ? hoje_(ss, r[1]) : '', new Date(), p.nome, EXC_NOME.pendencia + ': ' + String(r[3]).replace(/\s+/g, ' ').slice(0, 120), 'exc-' + id]);
  } else return { ok: false, erro: 'Não sei o que mudar.' };
  return listaPendencias_(p);
}

// Lista para o app: abertas (por prioridade, ver Prioridade.gs) + 15 últimas resolvidas.
// p = pessoa do PIN. Equipe: todas as abertas, as resolvidas da própria pessoa e os lembretes de todos. Os lembretes "Só Gestão" ficam em Minha rotina (Rotina.gs), nunca aqui.
function listaPendencias_(p) {
  const vejo = r => !p || p.papel !== 'Equipe' || String(r[2]).trim() === p.nome || r[7] === 'Aberta';
  const sh = planilha_().getSheetByName(PEND_ABA);
  const lemb = lembretes_().filter(l => !l.soGestao), hoje = hoje_(planilha_());
  const vencidos = lemb.filter(l => l.proxima <= hoje).map(l => ({ id: l.id + '|' + l.proxima, lembrete: l.id, aberta: l.proxima + 'T12:00:00.000Z', quem: '', oque: l.oque,
    tipo: 'Lembrete', freq: l.freq, soGestao: l.soGestao, urgente: false, foto: '', status: 'Aberta' }));
  if (!sh) return { ok: true, abertas: vencidos, resolvidas: [], lembretes: lemb };
  const iso = v => v instanceof Date ? v.toISOString() : '';
  const todas = linhas_(sh, 12).filter(r => r[0] && vejo(r)).map(r => ({
    id: r[0], aberta: iso(r[1]), quem: r[2], oque: r[3], tipo: r[4], urgente: r[5] === 'Sim', foto: r[6],
    status: r[7], resolvida: iso(r[8]), por: r[9], obs: r[10], prio: String(r[11] || '') }));
  const abertas = todas.filter(p => p.status === 'Aberta').concat(vencidos)
    .sort(prioridadeOrdem_);
  const resolvidas = todas.filter(p => p.status !== 'Aberta').sort((a, b) => b.resolvida.localeCompare(a.resolvida)).slice(0, 15);
  return { ok: true, abertas: abertas, resolvidas: resolvidas, lembretes: lemb };
}

/* ---------- Lembretes automáticos (só a Gestão cria e muda) ----------
 * Aba "Lembretes": ID | O quê | Frequência | Próxima | Ativo | Criado por | Última vez | Só Gestão | Abrir | Detalhe
 * Só Gestão = Sim: é um item da tela Minha rotina (Rotina.gs). Abrir: '#tela' do app ou endereço https. Próxima "sem data": aparece na rotina, sem cobrar.
 * Na data, o lembrete entra sozinho na lista de abertas. Ao marcar como feito, vira uma pendência resolvida
 * (histórico) e a próxima data é calculada pela frequência. */
const LEMB_ABA = 'Lembretes';
const LEMB_CAB = ['ID', 'O quê', 'Frequência', 'Próxima', 'Ativo', 'Criado por', 'Última vez', 'Só Gestão', 'Abrir', 'Detalhe'];
const LEMB_FREQ = { 'Uma vez só': null, 'Toda semana': { d: 7 }, 'A cada 15 dias': { d: 15 }, 'Todo mês': { m: 1 }, 'A cada 2 meses': { m: 2 }, 'A cada 3 meses': { m: 3 }, 'A cada 5 meses': { m: 5 }, 'A cada 6 meses': { m: 6 }, 'Todo ano': { m: 12 } };

function lembData_(v) { return v instanceof Date ? hoje_(planilha_(), v) : String(v).slice(0, 10); }
// semData: também os que ainda não têm data (proxima ''), que só a Minha rotina mostra.
function lembretes_(semData) {
  const sh = planilha_().getSheetByName(LEMB_ABA); if (!sh) return [];
  return linhas_(sh, LEMB_CAB.length).map((r, i) => ({ id: String(r[0]), oque: String(r[1]), freq: String(r[2]), proxima: lembData_(r[3]), ativo: r[4] === 'Sim', ultima: r[6] ? lembData_(r[6]) : '', soGestao: r[7] === 'Sim', abrir: String(r[8] || ''), nota: String(r[9] || ''), lin: i + 2 }))
    .map(l => ISO_.test(l.proxima) ? l : Object.assign(l, { proxima: '' })).filter(l => l.id && l.oque && l.ativo && (l.proxima || semData && l.soGestao)).sort((a, b) => a.proxima.localeCompare(b.proxima));
}
// 'aaaa-mm-dd' + período. Mês mais curto: fica no último dia (31/01 + 1 mês = 28/02).
function lembSoma_(iso, f) {
  const p = iso.split('-').map(Number);
  if (f.d) return new Date(Date.UTC(p[0], p[1] - 1, p[2] + f.d)).toISOString().slice(0, 10);
  const fim = new Date(Date.UTC(p[0], p[1] - 1 + f.m + 1, 0)).getUTCDate();
  return new Date(Date.UTC(p[0], p[1] - 1 + f.m, Math.min(p[2], fim))).toISOString().slice(0, 10);
}
// Toda semana e todo mês: sempre o mesmo dia da semana ou do mês, mesmo feito com atraso.
// Os outros (limpeza, dedetização): feito perto da data (até 3 dias de atraso) mantém o calendário; mais atrasado, conta a partir do dia em que foi feito. Sem data prevista, também.
function lembProxima_(prevista, feito, freq) {
  const f = LEMB_FREQ[freq]; if (!f) return '';
  if (!prevista) return lembSoma_(feito, f);
  if (f.d === 7 || f.m === 1) { let k = 1, p; do { p = lembSoma_(prevista, f.d ? { d: f.d * k } : { m: k }); k++; } while (p <= feito && k < 600); return p; }
  const atraso = Math.round((Date.parse(feito) - Date.parse(prevista)) / 864e5);
  return lembSoma_(atraso > 3 ? feito : prevista, f);
}

// d = { token, op: 'salvar'|'apagar', id, oque, freq, proxima, soGestao, rotina: true = veio da Minha rotina, que recebe a lista dela de volta }
function lembreteAdm_(d) {
  const eu = pessoaDoToken_(d.token);
  if (!eu || eu.papel !== 'Gestão') return { ok: false, sessao: true, erro: 'Entre de novo com o PIN da Gestão.' };
  const sh = aba_(planilha_(), LEMB_ABA, LEMB_CAB), l = d.id ? lembretes_(true).find(x => x.id === String(d.id)) : null;
  const pronto = () => { if (!d.rotina) return listaPendencias_(eu); SpreadsheetApp.flush(); return dadosRotina_(); };
  if (d.id && !l) return { ok: false, erro: 'Lembrete não encontrado.' };
  if (d.op === 'apagar') { if (l) sh.getRange(l.lin, 5).setValue('Não'); return pronto(); }
  const oque = String(d.oque || '').replace(/^[=+\-@\s]+/, '').trim().slice(0, 120);
  if (oque.length < 3) return { ok: false, erro: 'Escreva o que é para fazer.' };
  if (!(d.freq in LEMB_FREQ)) return { ok: false, erro: 'Escolha de quanto em quanto tempo.' };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(d.proxima))) return { ok: false, erro: 'Escolha a data.' };
  const so = d.soGestao ? 'Sim' : 'Não';
  if (l) { sh.getRange(l.lin, 2, 1, 3).setValues([[oque, d.freq, d.proxima]]); sh.getRange(l.lin, 8).setValue(so); }
  else sh.appendRow(['l' + Date.now(), oque, d.freq, d.proxima, 'Sim', eu.nome, '', so, '', '']);
  return pronto();
}

// d = { lembrete, prevista, quem, quando, obs }
function lembreteFeito_(id, d) {
  const ss = planilha_(), pend = aba_(ss, PEND_ABA, PEND_CAB);
  if (linhas_(pend, 1).some(r => r[0] === id)) return { ok: true, repetido: true };
  const l = lembretes_(true).find(x => x.id === String(d.lembrete));
  if (!l || l.proxima !== String(d.prevista || '')) return { ok: true, repetido: true }; // já marcado em outro celular
  const quando = d.quando ? new Date(d.quando) : new Date(), feito = hoje_(ss, quando), prox = lembProxima_(l.proxima, feito, l.freq), sh = ss.getSheetByName(LEMB_ABA);
  if (prox) sh.getRange(l.lin, 4).setValue(prox); else sh.getRange(l.lin, 5).setValue('Não');
  sh.getRange(l.lin, 7).setValue(feito);
  // "Só Gestão" não vira pendência resolvida, porque essa lista a equipe vê. Fica a data em "Última vez".
  if (!l.soGestao) pend.appendRow([id, new Date(l.proxima + 'T12:00:00Z'), 'Lembrete automático', l.oque, 'Lembrete', 'Não', '', 'Resolvida', quando, d.quem || '', d.obs || '']);
  return { ok: true, proxima: prox };
}

// Avisos da tela inicial: as pendências, só para a Gestão; a equipe recebe só os lembretes que são dela também.
function avisoPendencias_() {
  try {
    const l = listaPendencias_().abertas;
    if (!l.length) return [];
    const urg = l.filter(p => p.urgente).length, lem = l.filter(p => p.lembrete);
    return [{ gestao: true, tipo: urg ? 'critico' : '', icone: '!', titulo: l.length + (l.length === 1 ? ' pendência aberta' : ' pendências abertas'),
      sub: urg ? urg + ' urgente' + (urg > 1 ? 's' : '') + ': ' + l[0].oque : 'primeiro: ' + l[0].oque, ir: 'pendencias' }]
      .concat(lem.length ? { soEquipe: true, icone: '!', titulo: lem.length === 1 ? 'Lembrete: ' + lem[0].oque : lem.length + ' lembretes', sub: lem.length === 1 ? 'era para ' + lem[0].aberta.slice(8, 10) + '/' + lem[0].aberta.slice(5, 7) : lem.map(p => p.oque).join(', '), ir: 'pendencias' } : []);
  } catch (e) { return []; }
}

// Subpasta em "02 - Entrada" (cria se não existir).
function pastaEntrada_(nome) {
  const ps = DriveApp.getFoldersByName('02 - Entrada');
  const entrada = ps.hasNext() ? ps.next() : DriveApp.getRootFolder();
  const sub = entrada.getFoldersByName(nome);
  return sub.hasNext() ? sub.next() : entrada.createFolder(nome);
}
