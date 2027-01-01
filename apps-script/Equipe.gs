/**
 * Equipe, PIN e ajustes.
 * Aba "Equipe": Nome | Papel (Equipe / Supervisora / Gestão) | Ativo (Sim/Não) | PIN ("criado" ou vazio) | ID | Vínculo (Fixa / Diarista)
 * O vínculo é só para a Gestão se organizar: não muda o que a pessoa vê e só vai para o app com o PIN da Gestão.
 * O PIN nunca fica na planilha nem no GitHub: só uma assinatura (HMAC) nas propriedades do script.
 * Esqueceu o PIN da Gestão? Apague o "criado" da coluna PIN dessa pessoa: o app pede para criar outro.
 */
const EQ_ABA = 'Equipe';
const EQ_CAB = ['Nome', 'Papel', 'Ativo', 'PIN', 'ID', 'Vínculo'];
const EQ_PAPEIS = ['Equipe', 'Supervisora', 'Gestão'];
const EQ_TENTATIVAS = 5, EQ_ESPERA_MIN = 10, EQ_SESSAO_H = 12, EQ_SESSAO_EQUIPE_H = 30 * 24; // a equipe não sai sozinha do app
// modoTeste: ligado até a loja começar a usar de verdade (Rodrigo, 28/12). Fecha o caixa sem o envelope em mãos; desliga em Ajustes › Modo teste.
const AJ_PADRAO = { modoTeste: true, inicioUso: '2026-12-24', aberturaAte: 11, massasAte: 20, tolerancia: 20, difPct: 10, difMin: 1, supHorti: false, supEmbalagens: false, trocoMinimo: 350, trocoPiso: 250, justifica: 50, prazos: { 'Mateus': 1, 'Caixamix': 40, 'RR': 2 }, entregaDias: { 'Mar Doce': [2, 5] } }; // entregaDias: 0 = domingo; quem só entrega nesses dias

function abaEquipe_() {
  const ss = planilha_();
  let sh = ss.getSheetByName(EQ_ABA);
  if (sh) return sh;
  sh = aba_(ss, EQ_ABA, EQ_CAB);
  // A Supervisora começa desativada: conta de gestão sem dono não pode ficar aberta para alguém criar o PIN.
  const ini = [['Rodrigo', 'Gestão', 'Sim'], ['Supervisora', 'Supervisora', 'Não']];
  for (let i = 1; i <= 5; i++) ini.push(['Funcionária ' + i, 'Equipe', 'Sim']);
  sh.getRange(2, 1, ini.length, 5).setValues(ini.map((r, i) => r.concat(['', 'p' + (i + 1)])));
  return sh;
}
function pessoas_() {
  return linhas_(abaEquipe_(), 6).map((r, k) => ({ lin: k + 2, nome: String(r[0]).trim(), papel: EQ_PAPEIS.indexOf(String(r[1])) >= 0 ? String(r[1]) : 'Equipe',
    ativo: String(r[2]).trim() !== 'Não', temPin: String(r[3]).trim() !== '', id: String(r[4]), diarista: /^diarista$/i.test(String(r[5]).trim()) })).filter(p => p.nome && p.id);
}
function ajustes_() {
  let a = {};
  try { a = JSON.parse(PropertiesService.getScriptProperties().getProperty('AJUSTES') || '{}'); } catch (e) {}
  a = Object.assign({}, AJ_PADRAO, ligarRotinas_(a), { prazos: Object.assign({}, AJ_PADRAO.prazos, a.prazos), entregaDias: Object.assign({}, AJ_PADRAO.entregaDias, a.entregaDias) }); a.rotinas = rotinasDe_(a); a.alertas = Array.isArray(a.alertas) ? a.alertas : []; // Rotinas.gs
  return a;
}
// Muda só o que veio; o resto continua como estava.
function salvarAjustes_(novo) { PropertiesService.getScriptProperties().setProperty('AJUSTES', JSON.stringify(Object.assign(ajustes_(), novo))); }
// Listas dos checklists mudadas no app. Sem mudança, valem as do config.js do app.
function listasChecklist_() {
  let c = null; try { c = JSON.parse(PropertiesService.getScriptProperties().getProperty('CHECKLISTS') || 'null'); } catch (e) { return null; }
  // Listas salvas antes das novas (01/01/2027, sem v: 2) não valem mais; as que a Gestão salvar daqui em diante valem.
  return c && c.v === 2 ? c : null;
}
// completo: com o vínculo e os alertas incluídos (só para a Gestão). A tela do PIN, que é aberta, não recebe.
function dadosEquipe_(completo) {
  return { ok: true, ajustes: Object.assign(ajustes_(), { checklists: listasChecklist_() }, completo ? {} : { alertas: undefined }), pessoas: pessoas_().map(p => Object.assign({ id: p.id, nome: p.nome, papel: p.papel, ativo: p.ativo, temPin: p.temPin }, completo ? { diarista: p.diarista } : {})) };
}

function segredo_() {
  const props = PropertiesService.getScriptProperties();
  let s = props.getProperty('EQ_SEGREDO');
  if (!s) { s = Utilities.getUuid() + Utilities.getUuid(); props.setProperty('EQ_SEGREDO', s); }
  return s;
}
function assinar_(txt) { return Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(txt, segredo_())); }
function tokenDe_(p) {
  const corpo = p.id + '.' + (Date.now() + (p.papel === 'Equipe' ? EQ_SESSAO_EQUIPE_H : EQ_SESSAO_H) * 36e5);
  return corpo + '.' + assinar_('sessao|' + corpo);
}
// Devolve a pessoa (ativa) do token, ou null.
function pessoaDoToken_(t) {
  const x = String(t || '').split('.');
  if (x.length !== 3 || Number(x[1]) < Date.now() || assinar_('sessao|' + x[0] + '.' + x[1]) !== x[2]) return null;
  return pessoas_().find(p => p.id === x[0] && p.ativo && p.temPin) || null;
}

// d = { id, pin, novo: true quando é o primeiro acesso }
function entrar_(d) {
  const p = pessoas_().find(x => x.id === String(d.id) && x.ativo);
  if (!p) return { ok: false, erro: 'Esse nome não está mais ativo.' };
  const pin = String(d.pin || ''), n = p.papel === 'Equipe' ? 4 : 6;
  if (!new RegExp('^\\d{' + n + '}$').test(pin)) return { ok: false, erro: 'O PIN tem ' + n + ' números.' };
  const props = PropertiesService.getScriptProperties(), chave = 'EQ_PIN_' + p.id, ass = assinar_('pin|' + p.id + '|' + pin);
  if (!p.temPin) {
    if (!d.novo) return { ok: false, criar: true, erro: 'Crie o seu PIN.' };
    if (/^(\d)\1+$/.test(pin) || '0123456789'.indexOf(pin) >= 0 || '9876543210'.indexOf(pin) >= 0) return { ok: false, erro: 'Esse PIN é muito fácil. Escolha outro.' };
    props.setProperty(chave, ass);
    abaEquipe_().getRange(p.lin, 4).setValue('criado');
    if (p.papel !== 'Equipe') try {
      MailApp.sendEmail(Session.getEffectiveUser().getEmail(), 'App da loja: PIN de gestão criado para ' + p.nome,
        'Alguém acabou de criar o PIN de gestão de ' + p.nome + ' no app da loja.\n\nSe não foi você: abra a Planilha de Compras, aba Equipe, e apague a palavra "criado" na coluna PIN dessa pessoa.');
    } catch (e) {}
  } else {
    const cache = CacheService.getScriptCache(), ct = 'EQ_TENT_' + p.id, tent = Number(cache.get(ct)) || 0;
    if (tent >= EQ_TENTATIVAS) return { ok: false, erro: 'Muitas tentativas. Espere ' + EQ_ESPERA_MIN + ' minutos.' };
    if (props.getProperty(chave) !== ass) {
      cache.put(ct, String(tent + 1), EQ_ESPERA_MIN * 60);
      // "novo" com PIN já criado: a resposta da 1ª vez se perdeu ou o celular estava desatualizado. Com o mesmo PIN, entra (não chega aqui).
      if (d.novo) return { ok: false, temPin: true, erro: 'Seu PIN já foi criado antes. Digite aquele PIN.' };
      return { ok: false, errado: true, erro: 'PIN errado.' };
    }
    cache.remove(ct);
  }
  return { ok: true, pessoa: { id: p.id, nome: p.nome, papel: p.papel }, token: tokenDe_(p) };
}

// Só Gestão (Rodrigo). d = { token, op: 'salvar'|'vinculo'|'ativo'|'zerar'|'ajustes'|'alerta'|'checklists', id, nome, papel, ativo, ajustes }
function equipeAdm_(d) {
  const eu = pessoaDoToken_(d.token);
  if (!eu || eu.papel !== 'Gestão') return { ok: false, sessao: true, erro: 'Entre de novo com o PIN da Gestão.' };
  const props = PropertiesService.getScriptProperties(), sh = abaEquipe_(), todos = pessoas_();
  if (d.op === 'ajustes') {
    const a = d.ajustes || {}, novo = {}, lim = { difPct: [0, 100], difMin: [0, 100], tolerancia: [0, 1000], trocoMinimo: [0, 5000], trocoPiso: [0, 5000], justifica: [0, 5000] };
    for (const k in lim) if (a[k] !== undefined) {
      const v = Number(a[k]); if (a[k] === '' || a[k] === null || !(v >= lim[k][0] && v <= lim[k][1])) return { ok: false, erro: 'Confira os números.' };
      novo[k] = v;
    }
    const f = Object.assign(ajustes_(), novo); if (f.trocoPiso > f.trocoMinimo) return { ok: false, erro: 'O mínimo no caixa não pode ser maior que a meta.' };
    // Versão antiga do app manda só a hora da abertura e a das massas.
    const hr = a.rotinas || {}, atuais = ajustes_().rotinas; if (!a.rotinas) [['abertura', a.aberturaAte], ['massas', a.massasAte]].forEach(x => { if (x[1] !== undefined) hr[x[0]] = Object.assign({}, atuais[x[0]], { ate: Number(x[1]) }); });
    if (Object.keys(hr).length) { novo.rotinas = rotinasNovas_(hr, atuais); if (!novo.rotinas) return { ok: false, erro: 'Confira a hora e os dias.' }; }
    if (a.inicioUso !== undefined) { novo.inicioUso = String(a.inicioUso || ''); if (novo.inicioUso && (!ISO_.test(novo.inicioUso) || isNaN(Date.parse(novo.inicioUso)))) return { ok: false, erro: 'Confira o dia.' }; }
    if (a.supHorti !== undefined) novo.supHorti = a.supHorti === true;
    if (a.supEmbalagens !== undefined) novo.supEmbalagens = a.supEmbalagens === true;
    if (a.modoTeste !== undefined) {
      novo.modoTeste = a.modoTeste === true;
      if (!novo.modoTeste && ajustes_().modoTeste) novo.testeFim = hoje_(planilha_()); // as rodadas até hoje são teste (Massas.gs)
    }
    if (a.massaPlano !== undefined) { novo.massaPlano = planoNovo_(a.massaPlano); if (!novo.massaPlano) return { ok: false, erro: 'Confira os números das massas.' }; }
    if (a.escala !== undefined) {
      const x = a.escala || {}, t = v => String(v || '').replace(/[<>]/g, '').slice(0, 300).trim(), trocas = {};
      // só as trocas dos últimos dias e as que vêm: o ajuste não cresce para sempre
      Object.keys(x.trocas || {}).filter(k => ISO_.test(k) && /^[AB]$/.test(x.trocas[k])).sort().slice(-30).forEach(k => { trocas[k] = x.trocas[k]; });
      if (!t(x.A) || !t(x.B)) return { ok: false, erro: 'As equipes A e B não podem ficar vazias.' };
      novo.escala = { A: t(x.A), B: t(x.B), C: t(x.C), trocas: trocas };
    }
    salvarAjustes_(novo);
    if (novo.rotinas || novo.inicioUso !== undefined) gravarHorarios_(); // Rotinas.gs
    return dadosEquipe_(true);
  }
  if (d.op === 'alerta') return salvarAlerta_(d); // Rotinas.gs
  if (d.op === 'checklists') {
    const lista = (l, vazia) => { const o = (Array.isArray(l) ? l : []).map(x => { const i = { t: String(x.t || '').replace(/\s+/g, ' ').trim().slice(0, 140) }; if (x.foto) i.foto = true; return i; }).filter(x => x.t); return o.length || vazia ? o : null; };
    const c = d.checklists || {}, novo = { v: 2, abertura: lista(c.abertura), fechamento: lista(c.fechamento), limpezas: {} };
    if (!novo.abertura || !novo.fechamento) return { ok: false, erro: 'A lista não pode ficar vazia.' };
    for (let k = 0; k < 7; k++) { const l = lista((c.limpezas || {})[k], true); if (l.length) novo.limpezas[k] = l; }
    novo.limpezasDesde = limpezasDesde_(novo.limpezas); // Rotinas.gs
    const txt = JSON.stringify(novo); if (Utilities.newBlob(txt).getBytes().length > 8500) return { ok: false, erro: 'As listas ficaram grandes demais. Encurte alguns textos.' };
    props.setProperty('CHECKLISTS', txt); gravarHorarios_(); // o widget precisa saber os dias que têm limpeza
    return dadosEquipe_(true);
  }
  const p = d.id ? todos.find(x => x.id === String(d.id)) : null;
  if (d.id && !p) return { ok: false, erro: 'Pessoa não encontrada.' };
  const vinculo = (lin, sim) => { if (!sh.getRange(1, 6).getValue()) sh.getRange(1, 6).setValue(EQ_CAB[5]).setFontWeight('bold').setBackground('#272B12').setFontColor('#FFFFFF'); sh.getRange(lin, 6).setValue(sim ? 'Diarista' : 'Fixa'); };
  const semPin = q => { props.deleteProperty('EQ_PIN_' + q.id); sh.getRange(q.lin, 4).setValue(''); };
  if (d.op === 'salvar') {
    const nome = String(d.nome || '').replace(/^[=+\-@\s]+/, '').replace(/\s+/g, ' ').trim().slice(0, 30), papel = EQ_PAPEIS.indexOf(d.papel) >= 0 ? d.papel : 'Equipe';
    if (!nome) return { ok: false, erro: 'Escreva o nome.' };
    if (todos.some(x => x.nome.toLowerCase() === nome.toLowerCase() && (!p || x.id !== p.id))) return { ok: false, erro: 'Já existe alguém com esse nome.' };
    if (!p) { sh.appendRow([nome, papel, 'Sim', '', 'p' + Date.now()]); vinculo(sh.getLastRow(), d.diarista === true); return dadosEquipe_(true); }
    if (p.id === eu.id && papel !== 'Gestão') return { ok: false, erro: 'Você não pode tirar a sua própria Gestão.' };
    sh.getRange(p.lin, 1, 1, 2).setValues([[nome, papel]]);
    if (d.diarista !== undefined && d.diarista !== p.diarista) vinculo(p.lin, d.diarista === true);
    if ((papel === 'Equipe') !== (p.papel === 'Equipe')) semPin(p); // o tamanho do PIN muda: cria outro
    return dadosEquipe_(true);
  }
  if (!p) return { ok: false, erro: 'Pessoa não encontrada.' };
  if (d.op === 'vinculo') { vinculo(p.lin, d.diarista === true); return dadosEquipe_(true); }
  if (d.op === 'ativo') {
    if (p.id === eu.id) return { ok: false, erro: 'Você não pode desativar o seu próprio nome.' };
    sh.getRange(p.lin, 3).setValue(d.ativo ? 'Sim' : 'Não');
    semPin(p); // ao voltar, cria um PIN novo
    return dadosEquipe_(true);
  }
  if (d.op === 'zerar') { semPin(p); CacheService.getScriptCache().remove('EQ_TENT_' + p.id); return dadosEquipe_(true); }
  return { ok: false, erro: 'acao desconhecida' };
}
