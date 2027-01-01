/**
 * Avisos para a equipe (Rodrigo, 01/01/2027): circular do shopping, horário especial ou recado da Gestão, com imagem e mensagem.
 * Nada aparece para a equipe sem o OK da Gestão: o que é preparado fora do app entra como "Aguardando OK" e só ela publica.
 * Aba "Avisos da equipe". Situação: Aguardando OK, No ar ou Tirado. "Mostrar até" é 'yyyy-MM-dd'; passou do dia, sai sozinho.
 * "Horário especial" = a hora em que a loja fecha: '2027-02-08 = 20h; 2027-02-09 a 2027-02-12 = 21h30'. Se dois valem no mesmo dia, fica o de baixo.
 * Nesses dias, só enquanto o aviso está publicado, o checklist de fechamento e o caixa vencem RE_FOLGA hora depois de a loja fechar (rotHoraDoDia_, Rotinas.gs).
 * Mudou um aviso publicado: "Publicado em" muda e todos precisam ler de novo. Quem leu: aba "Avisos lidos".
 */
const RE_ABA = 'Avisos da equipe', RE_CAB = ['ID', 'Criado em', 'Criado por', 'Título', 'Mensagem', 'Imagem', 'Mostrar até', 'Horário especial', 'Situação', 'Publicado em', 'Publicado por'];
const RE_LABA = 'Avisos lidos', RE_LCAB = ['Data', 'Quem', 'Aviso', 'ID do aviso', 'ID da pessoa'];
const RE_ESPERA = 'Aguardando OK', RE_NOAR = 'No ar', RE_TIRADO = 'Tirado', RE_FOLGA = 0.5, RE_FOTO_MAX = 5e6, RE_ANTIGOS = 10;

// '2027-02-08 = 20h; 2027-02-09 a 2027-02-12 = 21h30' ↔ [{ de, ate, h }], h com fração (21.5).
function reHoras_(txt) {
  const re = /(\d{4}-\d{2}-\d{2})(?:\s*a\s*(\d{4}-\d{2}-\d{2}))?\s*=\s*(\d{1,2})h(\d{2})?/g, l = []; let m;
  while ((m = re.exec(String(txt || '')))) l.push({ de: m[1], ate: m[2] || m[1], h: Number(m[3]) + Number(m[4] || 0) / 60 });
  return l;
}
function reHorasTxt_(l) { return l.map(x => x.de + (x.ate !== x.de ? ' a ' + x.ate : '') + ' = ' + rotHora_(x.h)).join('; '); }

// v = quando foi publicado (ms): é a versão que a pessoa leu.
function recados_(ss) {
  const sh = ss.getSheetByName(RE_ABA); if (!sh) return [];
  const t = v => String(v == null ? '' : v).trim();
  return linhas_(sh, RE_CAB.length).map((r, k) => ({ lin: k + 2, id: t(r[0]), em: r[1], quem: t(r[2]), titulo: t(r[3]), msg: t(r[4]), img: t(r[5]), ate: r[6] instanceof Date ? hoje_(ss, r[6]) : t(r[6]),
    horas: reHoras_(r[7]), sit: t(r[8]), v: r[9] instanceof Date ? r[9].getTime() : 0, por: t(r[10]) })).filter(x => x.id);
}
// Hora em que a loja fecha nesse dia, ou null = horário de sempre.
function horaEspecial_(ss, dia) {
  let h = null; recados_(ss).forEach(x => { if (x.sit === RE_NOAR) x.horas.forEach(y => { if (dia >= y.de && dia <= y.ate) h = y.h; }); });
  return h;
}
// { idDoAviso: { idDaPessoa: última leitura (ms) } }
function reLidos_(ss) {
  const sh = ss.getSheetByName(RE_LABA), o = {}; if (!sh) return o;
  linhas_(sh, RE_LCAB.length).forEach(r => { if (r[0] instanceof Date) { const a = o[String(r[3])] = o[String(r[3])] || {}; a[String(r[4])] = Math.max(a[String(r[4])] || 0, r[0].getTime()); } });
  return o;
}

// Tela inicial. Equipe e Supervisora: os que estão no ar. Gestão: só o que espera o OK. meu: muda por pessoa, não fica guardado no celular.
function recadosPara_(ss, p) {
  const hoje = hoje_(ss), l = recados_(ss);
  if (p.papel === 'Gestão') return l.filter(x => x.sit === RE_ESPERA && (!x.ate || x.ate >= hoje)).map(x => ({ icone: '!', dono: true, aprovar: true, titulo: 'Aviso para aprovar: ' + x.titulo, sub: 'a equipe só vê depois do seu OK', ir: 'recados' }));
  const no = l.filter(x => x.sit === RE_NOAR && x.ate >= hoje); if (!no.length) return [];
  const li = reLidos_(ss);
  return no.map(x => {
    const lido = ((li[x.id] || {})[p.id] || 0) >= x.v, h = x.horas.reduce((a, y) => hoje >= y.de && hoje <= y.ate ? y.h : a, null), fecha = h === null ? '' : 'Hoje fecha às ' + rotHora_(h);
    return { icone: '!', semDono: true, meu: true, titulo: x.titulo, sub: [fecha, lido ? '✓ Lido' : 'toque para ler'].filter(String).join(', '), recado: { id: x.id, v: x.v, msg: x.msg, img: !!x.img, horas: x.horas, ate: x.ate, fecha: fecha, lido: lido } };
  });
}

// d = { token, id, v }. Qualquer pessoa com PIN. v: a versão que estava na tela; se mudou, precisa ler a nova.
function recadoLi_(d) {
  const p = pessoaDoToken_(d.token); if (!p) return semPin_();
  const ss = planilha_(), x = recados_(ss).find(y => y.id === String(d.id) && y.sit === RE_NOAR); if (!x) return { ok: false, erro: 'Este aviso já saiu.' };
  if (x.v !== Number(d.v)) return { ok: false, erro: 'Este aviso mudou. Leia de novo.' };
  if (((reLidos_(ss)[x.id] || {})[p.id] || 0) >= x.v) return { ok: true, repetido: true };
  aba_(ss, RE_LABA, RE_LCAB).appendRow([new Date(), p.nome, x.titulo, x.id, p.id]);
  return { ok: true };
}

// A imagem fica no Drive da loja; a equipe não tem conta nele, então ela vem por aqui. Aviso que não está no ar: só a Gestão abre.
function recadoImagem_(p, id) {
  const ss = planilha_(), x = recados_(ss).find(y => y.id === String(id)), f = x && x.img.match(/[-\w]{25,}/);
  if (!f || (p.papel !== 'Gestão' && !(x.sit === RE_NOAR && x.ate >= hoje_(ss)))) return { ok: false, erro: 'Este aviso já saiu.' };
  const b = DriveApp.getFileById(f[0]).getBlob(), mime = String(b.getContentType()), bytes = b.getBytes();
  if (!/^image\/(jpeg|png|webp)$/.test(mime) || bytes.length > RE_FOTO_MAX) return { ok: false, erro: 'O arquivo não é uma imagem que o app abre.' };
  return { ok: true, img: 'data:' + mime + ';base64,' + Utilities.base64Encode(bytes) };
}

// Tela "Avisos para a equipe" (só Gestão): o que espera OK, o que está no ar com quem já leu e os últimos encerrados.
function dadosRecados_() {
  const ss = planilha_(), tz = ss.getSpreadsheetTimeZone(), hoje = hoje_(ss), li = reLidos_(ss), gente = pessoas_().filter(p => p.ativo && p.papel !== 'Gestão'), todos = recados_(ss).reverse();
  const onde = x => x.sit === RE_ESPERA ? 'espera' : x.sit === RE_NOAR && x.ate >= hoje ? 'noar' : 'fim';
  let fim = 0;
  return { ok: true, hoje: hoje, itens: todos.map(x => ({ id: x.id, onde: onde(x), titulo: x.titulo, msg: x.msg, img: !!x.img, ate: x.ate, horas: x.horas, v: x.v, quem: x.quem, tirado: x.sit === RE_TIRADO,
    leram: x.sit === RE_ESPERA ? [] : gente.map(p => { const q = (li[x.id] || {})[p.id] || 0; return { nome: p.nome, em: q && q >= x.v ? Utilities.formatDate(new Date(q), tz, 'dd/MM HH:mm') : '' }; }) })).filter(x => x.onde !== 'fim' || ++fim <= RE_ANTIGOS) };
}

// Só Gestão. d = { token, op: 'salvar'|'publicar'|'tirar', id, v, titulo, msg, imagem (não veio = fica a que está; '' = tira; data URL = nova), ate, horas: [{ de, ate, h }] }
// Salvar já publica: quem salva é quem aprova. Publicar: o que foi preparado fora do app, do jeito que está.
function recadoAdm_(d) {
  const p = ehDonoToken_(d.token); if (!p) return semPin_();
  const ss = planilha_(), hoje = hoje_(ss), erro = t => ({ ok: false, erro: t }), x = d.id ? recados_(ss).find(y => y.id === String(d.id)) : null;
  if (d.id && (!x || x.sit === RE_TIRADO)) return erro('Este aviso não existe mais. Abra a tela de novo.');
  if (x && d.v !== undefined && x.v !== Number(d.v)) return erro('Este aviso mudou. Abra a tela de novo.');
  if (d.op === 'tirar') { if (!x) return erro('Aviso não encontrado.'); ss.getSheetByName(RE_ABA).getRange(x.lin, 9).setValue(RE_TIRADO); return dadosRecados_(); }
  if (d.op !== 'salvar' && !(d.op === 'publicar' && x)) return erro('acao desconhecida');
  const n = d.op === 'publicar' ? x : d, limpo = (t, m) => String(t || '').replace(/^[=+\-@\s]+/, '').trim().slice(0, m), titulo = limpo(String(n.titulo || '').replace(/\s+/g, ' '), 60), msg = limpo(n.msg, 1000);
  const dia = t => ISO_.test(t) && !isNaN(Date.parse(t)), horas = (Array.isArray(n.horas) ? n.horas : []).map(y => ({ de: String(y.de || ''), ate: String(y.ate || y.de || ''), h: Number(y.h) }));
  if (titulo.length < 3) return erro('Escreva o título.');
  if (horas.length > 31 || horas.some(y => !dia(y.de) || !dia(y.ate) || y.ate < y.de || !(y.h >= 10 && y.h < 24))) return erro('Confira os dias e a hora do horário especial.');
  const ate = horas.reduce((a, y) => y.ate > a ? y.ate : a, String(n.ate || '')); // nunca sai antes do último dia de horário especial
  if (!dia(ate)) return erro('Escolha até que dia mostrar.'); if (ate < hoje) return erro('Esse dia já passou.');
  let img = x ? x.img : '';
  if (d.op === 'salvar' && d.imagem !== undefined) {
    const f = String(d.imagem).match(/^data:(image\/(?:jpeg|png|webp));base64,(.+)$/); if (d.imagem && !f) return erro('A imagem não abriu. Escolha outra.');
    img = f ? pastaEntrada_('Avisos da equipe').createFile(Utilities.newBlob(Utilities.base64Decode(f[2]), f[1], hoje + ' ' + titulo.replace(/[\/\\:*?"<>|]+/g, ' ') + '.jpg')).getUrl() : '';
  }
  const sh = aba_(ss, RE_ABA, RE_CAB), lin = x ? x.lin : sh.getLastRow() + 1, agora = new Date();
  sh.getRange(lin, 4, 1, 6).setNumberFormat('@'); // data e horário ficam como texto
  sh.getRange(lin, 1, 1, RE_CAB.length).setValues([[x ? x.id : 'aviso-' + Utilities.getUuid().slice(0, 8), x ? x.em : agora, x ? x.quem : p.nome, titulo, msg, img, ate, reHorasTxt_(horas), RE_NOAR, agora, p.nome]]);
  return dadosRecados_();
}
