/**
 * Depósito bancário: a Gestão escolhe os envelopes e quem vai levar; a pessoa vê os lacres e o total na tela inicial dela e manda a foto dos comprovantes (Rodrigo, 26/12).
 * O depósito é pago em vários boletos do C6, na lotérica: um comprovante para cada um, e a mesma foto pode ter vários. Dois boletos podem ter o mesmo valor no mesmo dia (500 + 500): quem separa um do outro são os números do comprovante (lbIgual_).
 * O app lê o valor e a data. Ninguém digita: o que não conferir vira aviso e e-mail, e a Gestão olha a foto e marca "Conferido".
 * O comprovante NÃO dá baixa: quem confirma que o dinheiro entrou é a linha "Depósito" da aba Extratos, lançada pelo extrato do C6 (envelopes_, em Envelope.gs).
 * "Depósito" sozinho, no app, é o estoque (Deposito.gs). Este é sempre "Depósito bancário".
 */
const LB_ABA = 'Depósitos bancários', LB_CAB = ['ID', 'Criado em', 'Criado por', 'Quem leva (ID)', 'Quem leva', 'Envelopes (dia; lacre; valor)', 'Total', 'Situação', 'Comprovantes (valor; data; código; foto)', 'Depositado', 'Enviado em', 'A conferir', 'Conferência', 'Observação', 'Justificativa de quem depositou', 'Diferença (aprovação)'];
const LB_LEVAR = 'Aguardando comprovantes', LB_ESPERA = 'Aguardando extrato', LB_BAIXA = 'No extrato', LB_FORA = 'Cancelado';
const lbReais_ = v => 'R$ ' + (Number(v) || 0).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+,)/g, '.'), lbDm_ = d => d.slice(8, 10) + '/' + d.slice(5, 7);

// Todos menos os cancelados, do mais antigo para o mais novo. comps: v null = valor não lido; rep = repetido, não soma; duv = mesmo valor e dia de outro, sem dar para saber se é o mesmo: soma, e a Gestão confere.
function lbLotes_(ss, todos) {
  const sh = ss.getSheetByName(LB_ABA); if (!sh) return [];
  return linhas_(sh, LB_CAB.length).map((r, i) => ({ lin: i + 2, id: String(r[0]), d: r[1] instanceof Date ? hoje_(ss, r[1]) : String(r[1]).slice(0, 10), por: String(r[2]), quemId: String(r[3]), quem: String(r[4]),
    env: String(r[5]).split('\n').filter(Boolean).map(l => { const x = l.split('; '); return { d: x[0], lacre: x[1] === 'sem número' ? '' : x[1], v: Number(x[2]) }; }), total: Number(r[6]) || 0, sit: String(r[7]),
    comps: String(r[8]).split('\n').filter(Boolean).map(l => { const x = l.split('; '); return { v: x[0] === '?' ? null : Number(x[0]), d: x[1] === '?' ? '' : x[1], h: x[2], url: x[3], rep: x[4] === 'repetido', duv: x[4] === 'dúvida', ids: x[5] || '' }; }),
    dep: Number(r[9]) || 0, alerta: String(r[11]), conf: String(r[12]), obs: String(r[13]), just: String(r[14]), difTxt: String(r[15]) })).filter(l => l.id && (todos || l.sit !== LB_FORA));
}
// A pessoa ainda precisa mandar comprovante? Mandou menos que o total: continua, até completar ou a Gestão conferir.
const lbFalta_ = l => l.sit === LB_LEVAR || l.sit === LB_ESPERA && !l.conf && l.dep < l.total - 0.004 && !l.comps.some(c => c.v === null);
// Diferença (Rodrigo, 26/12): o que faltou em um depósito já conferido não tem como ser depositado, então sai do guardado e da lista na hora. Fica "a apurar" até a Gestão aprovar a falta ou o dinheiro ser achado; achado, volta para a lista.
const LB_DIF = 'Diferença de depósito', lbDif_ = l => l.sit !== LB_FORA && l.conf && l.comps.length ? rsCent_(Math.max(0, l.total - l.dep)) : 0;
const lbDifSit_ = l => /^Aprovada/.test(l.difTxt) ? 'aprovada' : /^Dinheiro achado/.test(l.difTxt) ? 'achada' : 'apurar', lbForaDaLista_ = l => lbDifSit_(l) === 'achada' ? 0 : lbDif_(l);
// Desde quando o extrato vale para este depósito: a entrega dos envelopes ou, se a Gestão conferiu comprovantes de antes dela, a data deles.
const lbDesde_ = l => l.conf ? l.comps.map(c => c.d).filter(Boolean).concat(l.d).sort()[0] : l.d;
// O que o extrato precisa mostrar para dar baixa: o que foi depositado; sem comprovante, ou com valor não lido, o total.
const lbAlvo_ = l => l.comps.length && (l.conf || !l.comps.some(c => c.v === null)) ? l.dep : l.total;
const lbPublico_ = l => ({ id: l.id, d: l.d, quem: l.quem, env: l.env, total: l.total, sit: l.sit, dep: l.dep, alerta: l.conf ? '' : l.alerta, conf: l.conf, obs: l.obs, just: l.just, dif: lbDif_(l), difSit: lbDif_(l) ? lbDifSit_(l) : '', difTxt: l.difTxt, baixa: l.baixa || '', comps: l.comps.map(c => ({ v: c.v, d: c.d, url: c.url, rep: c.rep, duv: c.duv })) });

// Avisos da Gestão: um por depósito que ainda não apareceu no extrato. lotes: de envelopes_.
function lbAvisos_(lotes) {
  const apura = l => l.dif > 0 && l.difSit === 'apurar';
  return lotes.filter(l => !l.baixa || apura(l)).map(l => {
    const n = l.env.length + (l.env.length === 1 ? ' envelope' : ' envelopes'), a = { icone: '$', gestao: true, dono: true, banco: l };
    if (l.alerta) return Object.assign(a, { tipo: 'critico', titulo: 'Depósito bancário de ' + lbReais_(l.total) + ': conferência pendente', sub: l.alerta });
    if (l.baixa) return Object.assign(a, { titulo: 'Diferença a apurar: ' + lbReais_(l.dif), sub: 'depósito com ' + l.quem + ', caixas até ' + lbDm_(l.env[l.env.length - 1].d) + '. Aprove a diferença ou informe o dinheiro achado', ciente: [ciChave_('envelope', ['diferença', l.id])] });
    if (l.sit === LB_LEVAR) return Object.assign(a, { titulo: 'Depósito bancário com ' + l.quem + ': ' + lbReais_(l.total), sub: n + ' desde ' + lbDm_(l.d) + ', aguardando os comprovantes' });
    return Object.assign(a, { titulo: 'Depósito bancário de ' + lbReais_(l.dep) + ' feito por ' + l.quem, sub: (l.dif > 0 ? 'diferença de ' + lbReais_(l.dif) + ({ aprovada: ' aprovada', achada: ' achada' }[l.difSit] || ' a apurar') + '; ' : '') + 'comprovantes recebidos, aguardando o extrato', ciente: [ciChave_('envelope', ['depósito', l.id])] });
  });
}
// Aviso só de quem vai levar. Fica fora do que é guardado para todos (avisosGerais_).
function lbMeus_(ss, p) {
  return lbLotes_(ss).filter(l => l.quemId === p.id && lbFalta_(l)).map(l => ({ tipo: 'critico', icone: '$', meu: true, ir: 'banco', titulo: 'Depósito bancário: ' + lbReais_(l.total),
    sub: l.comps.length ? 'faltam comprovantes de ' + lbReais_(l.total - l.dep) : l.env.length + (l.env.length === 1 ? ' envelope' : ' envelopes') + ' para levar; depois envie os comprovantes' }));
}
// Tela "Depósito bancário": cada pessoa só recebe os seus; a Gestão, todos os que esperam comprovante.
function dadosBanco_(p) {
  return { ok: true, lotes: lbLotes_(planilha_()).filter(l => lbFalta_(l) && (l.quemId === p.id || p.papel === 'Gestão')).map(l => ({ id: l.id, d: l.d, quem: l.quem, meu: l.quemId === p.id, env: l.env, total: l.total, dep: l.dep, comps: l.comps.map(c => ({ v: c.v, d: c.d, rep: c.rep, ids: c.ids })) })) };
}

// junto: ID do depósito que a pessoa ainda não fez; os envelopes novos entram nele (não deu para depositar no dia e o dinheiro acumulou, Rodrigo, 26/12).
// d = { token, para: ID da pessoa, dias: ['2026-12-22'], junto }. O valor e o lacre vêm da planilha, não do celular.
function bancoCriar_(id, d) {
  const eu = ehDonoToken_(d.token); if (!eu) return semPin_();
  const ss = planilha_(); if (!id) return { ok: false, erro: 'Tente de novo.' };
  if (lbLotes_(ss, true).some(l => l.id === id)) return { ok: true, repetido: true, id: id };
  const p = pessoas_().find(x => x.id === String(d.para) && x.ativo); if (!p) return { ok: false, erro: 'Escolha quem vai depositar.' };
  if (!p.temPin) return { ok: false, erro: p.nome + ' ainda não criou o PIN e não veria o depósito no app.' };
  const ja = lbLotes_(ss).filter(x => x.quemId === p.id && x.sit === LB_LEVAR && !x.comps.length).pop();
  if (ja && d.junto === ja.id && Array.isArray(d.dias) && d.dias.length && d.dias.every(k => ja.env.some(x => x.d === k))) return { ok: true, repetido: true, id: ja.id };
  const e = envelopes_(ss), dias = (Array.isArray(d.dias) ? d.dias : []).map(String), l = e.abertos.filter(x => dias.indexOf(x.d) >= 0 && !x.espera && !x.lote);
  if (!l.length || l.length !== dias.length) return { ok: false, mudou: true, erro: 'A lista de envelopes mudou. Confira de novo.' };
  if (d.junto && (!ja || ja.id !== d.junto)) return { ok: false, mudou: true, erro: 'Esse depósito mudou. Confira de novo.' };
  if (ja && !d.junto) return { ok: false, junta: { id: ja.id, total: ja.total } }; // o app pergunta se é para somar
  const envTxt = l.map(x => [x.d, x.lacre || 'sem número', x.v.toFixed(2)].join('; ')).join('\n');
  const total = rsCent_(l.reduce((s, x) => s + x.v, 0)), linha = [id, new Date(), eu.nome, p.id, p.nome, envTxt, total, LB_LEVAR, '', '', '', '', ''];
  if (ja) { id = ja.id; const c = ss.getSheetByName(LB_ABA).getRange(ja.lin, 6, 1, 2), v = c.getValues()[0]; c.setValues([[v[0] + '\n' + envTxt, rsCent_(ja.total + total)]]); }
  else aba_(ss, LB_ABA, LB_CAB).appendRow(linha);
  // O widget não conhece os depósitos: marca este degrau como visto, para ele não continuar pedindo.
  const degrau = Math.floor(e.guardado / ENV_CADA + 1e-9);
  if (degrau) aba_(ss, CI_ABA, CI_CAB).appendRow([new Date(), eu.nome, 'Depósito bancário ' + id, ciChave_('envelope', [degrau, e.depositado.toFixed(2)]), eu.id]);
  return { ok: true, id: id };
}
// Volta tudo para a lista de envelopes. A linha e as fotos ficam.
function bancoCancelar_(d) {
  const eu = ehDonoToken_(d.token); if (!eu) return semPin_();
  const ss = planilha_(), l = lbLotes_(ss, true).find(x => x.id === String(d.id)); if (!l) return { ok: false, erro: 'Não achei esse depósito na planilha.' };
  if (l.sit === LB_FORA) return { ok: true, repetido: true };
  if (l.sit === LB_BAIXA) return { ok: false, erro: 'Esse depósito já apareceu no extrato.' };
  ss.getSheetByName(LB_ABA).getRange(l.lin, 8).setValue(LB_FORA); ss.getSheetByName(LB_ABA).getRange(l.lin, 13).setValue('Cancelado por ' + eu.nome + ' em ' + lbAgora_(ss));
  const sh = ss.getSheetByName(CI_ABA); if (sh) linhas_(sh, CI_CAB.length).map((r, i) => String(r[2]) === 'Depósito bancário ' + l.id ? i + 2 : 0).filter(Boolean).reverse().forEach(n => sh.deleteRow(n));
  lbExtratos_(ss); return { ok: true };
}
const lbAgora_ = ss => Utilities.formatDate(new Date(), ss.getSpreadsheetTimeZone(), 'dd/MM/yyyy HH:mm');

// ---------- Comprovante ----------
// Só lê; não grava. Uma foto pode ter vários comprovantes. Cada valor volta assinado, preso a esta foto e a este depósito: no envio não dá para trocar.
function lerComprovante_(d) {
  const p = pessoaDoToken_(d.token), ss = planilha_(), l = p && lbLotes_(ss).find(x => x.id === String(d.id) && (x.quemId === p.id || p.papel === 'Gestão')); if (!p) return semPin_();
  if (!l) return { ok: false, erro: 'Esse depósito não está mais com você.' };
  if (typeof Drive === 'undefined') return { ok: false, erro: 'Leitura de foto ainda não ligada no Apps Script.' };
  const b = lbFoto_(d.dataUrl); if (!b) return { ok: false, erro: 'Escolha uma imagem.' };
  const r = analisarComprovantes_(lbOcr_(b), hoje_(ss)); r.lista.forEach(c => { c.ass = lbAssina_(l.id, c.valor, c.data, d.dataUrl, c.ids); });
  return Object.assign({ ok: true }, r);
}
// Texto da foto, pelo leitor do Google. O arquivo temporário é apagado.
function lbOcr_(b) {
  const doc = Drive.Files.create({ name: 'leitura temporária de comprovante', mimeType: 'application/vnd.google-apps.document', parents: [pastaFechamentos_().getId()] }, b, { ocrLanguage: 'pt' });
  let texto = '';
  try { texto = DocumentApp.openById(doc.id).getBody().getText(); }
  finally { try { DriveApp.getFileById(doc.id).setTrashed(true); } catch (e) { /* fica na pasta */ } }
  return texto;
}
function lbFoto_(dataUrl) {
  const x = String(dataUrl || '').split(','), mime = (x[0].match(/data:(image\/[\w.+-]+)/) || [])[1];
  return mime && x[1] ? Utilities.newBlob(Utilities.base64Decode(x[1]), mime, 'comprovante') : null;
}
const lbCodigo_ = dataUrl => Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(dataUrl))).slice(0, 20);
const lbAssina_ = (id, valor, data, dataUrl, ids) => assinar_(['comprovante', id, Number(valor).toFixed(2), data || '', lbCodigo_(dataUrl), ids || ''].join('|'));
// Números que só um comprovante tem: boleto, NSU (ou o número de controle da lotérica, 358-123456789-0), hora e autenticação. "b=123,n=456,h=10:32:11,a=A1B2"
function lbIds_(u) {
  const t = u.replace(/\n+/g, ' '), b = (t.match(LB_LINHA) || [''])[0].replace(/\D/g, ''), n = (t.match(/\bNSU\D{0,6}(\d{4,})/) || t.match(/(?<![\d.-])(\d{3}-\d{9}-\d)(?!\d)/) || [])[1], h = (t.match(/(?<!\d)\d{2}:\d{2}:\d{2}(?!\d)/) || [])[0], a = (t.match(/AUTENTICACAO\W{0,4}([A-Z0-9][A-Z0-9.\-]{6,40})/) || [])[1];
  return [['b', b], ['n', n], ['h', h], ['a', a && /\d/.test(a) ? a : '']].filter(x => x[1]).map(x => x.join('=')).join(',');
}
// Mesmo valor e mesmo dia: é o mesmo papel? Igual a mesmo() em js/banco.js. 'sim' = tudo que dá para comparar é igual, ou pelo menos dois números (o leitor pode errar um); 'nao' = pelo menos dois números, todos diferentes; '' = não dá para saber (ou o leitor errou um número).
function lbIgual_(a, b) {
  const p = t => String(t || '').split(',').filter(Boolean).reduce((o, x) => { o[x[0]] = x.slice(2); return o; }, {}), x = p(a), y = p(b), c = Object.keys(x).filter(k => y[k]), ig = c.filter(k => x[k] === y[k]).length;
  return c.length && ig === c.length || ig > 1 ? 'sim' : c.length > 1 && !ig ? 'nao' : '';
}

// Vários comprovantes na mesma foto (Rodrigo, 26/12): cada um começa no "CAIXA ECONOMICA FEDERAL" do alto ou, sem ele, no título "COMPROVANTE PAGAMENTO".
// { reconhecida, trocada, lista: [{ valor, data, ids }], faltou: quantos aparecem na foto mas ficaram sem valor }.
function analisarComprovantes_(texto, hoje) {
  const L = String(texto || '').split(/\r?\n/).filter(l => l.trim()), U = L.map(fechSem_), tit = U.map((l, i) => /COMPROVANTE\s+(DE\s+)?PAGAMENTO/.test(l) ? i : -1).filter(i => i >= 0);
  const topo = i => /CAIXA\s+ECONOMICA\s+FEDERAL/.test(U[i]) && !/RECEBEDOR/.test(U[i] + ' ' + (U[i - 1] || ''));
  const ini = tit.map((t, k) => { if (!k) return 0; for (let i = t - 1; i > tit[k - 1]; i--) if (topo(i)) return i; return t; });
  const partes = (ini.length ? ini : [0]).map((i, k) => analisarComprovante_(L.slice(i, ini[k + 1]).join('\n'), hoje)), boas = partes.filter(p => p.reconhecida), lista = [];
  boas.filter(p => p.valor).forEach(p => { if (!lista.some(x => x.valor === p.valor && x.data === p.data && lbIgual_(x.ids, p.ids) === 'sim')) lista.push({ valor: p.valor, data: p.data, ids: p.ids }); });
  return { reconhecida: boas.length > 0, trocada: boas.length ? '' : fechOrigem_('envelope', texto), lista: lista, faltou: boas.filter(p => !p.valor).length };
}
// Um comprovante só. { reconhecida, trocada, valor: null = não achou, data: '' = não achou }. Separado para poder testar sem o Google.
function analisarComprovante_(texto, hoje) {
  const L = String(texto || '').split(/\r?\n/).filter(l => l.trim()), U = L.map(fechSem_), u = U.join('\n');
  const sinais = [/COMPROVANTE|RECIBO/, /BOLETO|CODIGO\s+DE\s+BARRAS|LINHA\s+DIGITAVEL|COBRANCA/, /PAGAMENTO|\bPAGO\b|PAGTO/, /BENEFICIARIO|CEDENTE|FAVORECIDO|PAGADOR|SACADO/, /AUTENTICACAO|\bNSU\b/, /LOTERI|CAIXA\s+ECONOMICA|CORRESPONDENTE/, /DEPOSITO/].filter(x => x.test(u)).length;
  const linha = lbBoleto_(u), r = { reconhecida: sinais >= 2 || linha > 0, trocada: '', valor: null, data: '', ids: lbIds_(u) };
  if (!r.reconhecida) { r.trocada = fechOrigem_('envelope', texto); return r; }
  // Valor: o código do boleto já traz o valor nos 10 últimos números; vale quando aparece também escrito. Senão, o que está ao lado de "valor pago" e parecidos.
  const todos = U.reduce((s, l) => s.concat(fechValores_(l)), []).filter(v => v > 0);
  const achar = re => { for (let i = 0; i < U.length; i++) { const m = U[i].match(re); if (!m) continue; for (let k = i; k < Math.min(U.length, i + 3); k++) { const v = fechValores_(k === i ? U[k].slice(m.index) : U[k]).find(x => x > 0); if (v) return v; if (k > i && /[A-Z]{4}/.test(U[k])) break; } } return null; };
  const escrito = [/VALOR\s*(TOTAL\s*)?(PAGO|COBRADO|RECOLHIDO|DEPOSITADO|(D[OE]\s*)?(PAGAMENTO|DEPOSITO)\b)/, /TOTAL\s*PAGO|VALOR\s*TOTAL/, /VALOR\s*(NOMINAL|(D[OE]\s*)?(DOCUMENTO|BOLETO|TITULO))/, /VALOR/].reduce((v, re) => v || achar(re), null);
  const vezes = v => todos.filter(x => x === v).length, mais = todos.filter((v, i) => todos.indexOf(v) === i && vezes(v) > 1); // rótulos numa coluna e valores na outra: vale o que se repete (nominal, calculado e pago)
  r.valor = linha && todos.indexOf(linha) >= 0 ? linha : escrito || linha || (mais.length === 1 ? mais[0] : todos.length && todos.every(v => v === todos[0]) ? todos[0] : null);
  // Data: a do pagamento; nunca a do vencimento nem uma que ainda não chegou. O comprovante da lotérica traz no alto, antes do título, a data em que foi impresso: é a que vale.
  const tit = U.findIndex(l => /COMPROVANTE/.test(l)), alto = U.slice(0, Math.max(0, tit)).filter(l => !/VENC/.test(l)).map(fechData_).find(d => ISO_.test(d) && d <= hoje); if (alto && /LOTERI|CAIXA\s+ECONOMICA/.test(u)) { r.data = alto; return r; }
  const datas = U.map((l, i) => ({ d: fechData_(l), pg: /PAGAMENTO|PAGTO|\bPAGO\b|DEPOSITO|REALIZAD|EFETUAD/.test(l + ' ' + (i && !fechData_(U[i - 1]) ? U[i - 1] : '')), ve: /VENC/.test(l) || i > 0 && /VENC/.test(U[i - 1]) && !fechData_(U[i - 1]) })).filter(x => ISO_.test(x.d) && x.d <= hoje);
  if (/DATA\s+(DE\s+)?VENC/.test(u) && !U.some((l, i) => /VENC/.test(l) && fechData_(l + ' ' + (U[i + 1] || ''))) && new Set((u.match(/\d{2}\s*\/\s*(\d{2}|[A-Z]{3})\.?\s*\/\s*\d{2,4}/g) || []).map(fechData_)).size > 1) return r; // vencimento longe do rótulo: não dá para saber qual é qual
  const boas = datas.filter(x => !x.ve), pg = boas.filter(x => x.pg); r.data = (pg.length ? pg : boas).map(x => x.d).sort().pop() || '';
  return r;
}
// Linha digitável de boleto (47 números, com pontos e espaços): valor em centavos no fim. 0 = não achou.
const LB_LINHA = /(?<!\d)\d{5}[.\s]{0,2}\d{5}[.\s]{0,2}\d{5}[.\s]{0,2}\d{6}[.\s]{0,2}\d{5}[.\s]{0,2}\d{6}[.\s]{0,2}\d[.\s]{0,2}\d{4}\s?(\d{10})(?!\d)/;
function lbBoleto_(u) {
  const m = u.replace(/\n/g, ' ').match(LB_LINHA);
  return m ? Number(m[1]) / 100 : 0;
}

// just: por que o valor não bateu, escrito por quem depositou (Rodrigo, 26/12). O app exige; sem ela, a Gestão fica sabendo.
// d = { token, id: do depósito, just, fotos: [dataUrl], comps: [{ foto: posição em fotos, valor, data, ids, ass }] }. A mesma foto pode ter vários comprovantes. Sem assinatura válida, o valor fica para a Gestão conferir.
function bancoEnviar_(d) {
  const p = pessoaDoToken_(d.token); if (!p) return semPin_();
  const ss = planilha_(), todos = lbLotes_(ss, true), l = todos.find(x => x.id === String(d.id) && (x.quemId === p.id || p.papel === 'Gestão'));
  if (!l || l.sit === LB_FORA) return { ok: false, mudou: true, erro: 'Esse depósito foi cancelado. Fale com a Gestão.' };
  const fs = Array.isArray(d.fotos) ? d.fotos : [], hs = fs.map(lbCodigo_), mesmo = (a, b) => a.h === b.h && a.v === b.v && a.ids === b.ids;
  const vindos = (Array.isArray(d.comps) ? d.comps : []).filter(c => hs[c.foto]).map(c => { const v = Number(c.valor), certo = v > 0 && c.ass === lbAssina_(l.id, v, c.data, fs[c.foto], c.ids); return { v: certo ? v : null, d: certo && ISO_.test(String(c.data)) ? c.data : '', h: hs[c.foto], ids: certo ? String(c.ids || '') : '', foto: c.foto }; });
  const novos = vindos.filter((x, i) => !l.comps.some(k => mesmo(k, x)) && vindos.findIndex(k => mesmo(k, x)) === i);
  if (fs.length > 12 || vindos.length > 40) return { ok: false, erro: 'Envie até 12 fotos por vez.' };
  if (!vindos.length) return { ok: false, erro: 'Falta a foto do comprovante.' };
  if (!novos.length) return { ok: true, repetido: true }; // o mesmo envio chegando duas vezes
  if (l.sit === LB_BAIXA) return { ok: false, mudou: true, erro: 'Esse depósito já apareceu no extrato.' };
  const blobs = {}; novos.forEach(k => { blobs[k.h] = blobs[k.h] || lbFoto_(fs[k.foto]); }); if (Object.keys(blobs).some(h => !blobs[h])) return { ok: false, erro: 'Uma das fotos não abriu. Tire de novo.' };
  const usados = todos.filter(x => x.sit !== LB_FORA).reduce((s, x) => s.concat(x.comps), []), pasta = pastaComprovantes_(), url = {}; l.comps.forEach(k => { url[k.h] = k.url; });
  novos.forEach(k => {
    const par = usados.filter(y => k.v !== null && k.d && y.v === k.v && y.d === k.d).map(y => lbIgual_(y.ids, k.ids));
    k.rep = usados.some(y => mesmo(y, k)) || par.indexOf('sim') >= 0; k.duv = !k.rep && par.indexOf('') >= 0;
    const vs = novos.filter(x => x.h === k.h).map(x => x.v === null ? 'valor não lido' : lbReais_(x.v)).join(' + ');
    k.url = url[k.h] = url[k.h] || pasta.createFile(blobs[k.h].setName(hoje_(ss) + ' Comprovante ' + vs + ' - ' + p.nome + '.jpg')).getUrl();
    usados.push(k); l.comps.push(k);
  });
  l.dep = rsCent_(l.comps.reduce((s, c) => s + (c.rep ? 0 : c.v || 0), 0));
  const q = f => l.comps.filter(f).length, txt = (n, um, mais) => n ? [n === 1 ? um : n + mais] : [], dataRuim = l.comps.filter(c => c.d && c.d < l.d);
  const falta = [].concat(txt(q(c => c.v === null), 'um comprovante com valor não identificado', ' comprovantes com valor não identificado'), txt(q(c => c.rep), 'um comprovante repetido, que não foi somado', ' comprovantes repetidos, que não foram somados'),
    txt(q(c => c.duv), 'um comprovante com o mesmo valor e a mesma data de outro', ' comprovantes com o mesmo valor e a mesma data de outro'), txt(q(c => c.v !== null && !c.d), 'um comprovante sem data identificada', ' comprovantes sem data identificada'), dataRuim.length ? ['comprovante com data de ' + lbDm_(dataRuim[0].d) + ', anterior à entrega dos envelopes'] : [],
    Math.abs(l.dep - l.total) > 0.004 ? ['os comprovantes somam ' + lbReais_(l.dep) + ' e o valor esperado é ' + lbReais_(l.total)].concat(lbTexto_(d.just) ? [] : ['sem justificativa']) : []).join('; ');
  const just = Math.abs(l.dep - l.total) > 0.004 && lbTexto_(d.just); if (just) { l.just = (l.just ? l.just + '\n' : '') + p.nome + ': ' + just; lbColuna_(ss.getSheetByName(LB_ABA), l.lin, 15, l.just); }
  ss.getSheetByName(LB_ABA).getRange(l.lin, 8, 1, 6).setValues([[LB_ESPERA, l.comps.map(c => [c.v === null ? '?' : c.v.toFixed(2), c.d || '?', c.h, c.url, c.rep ? 'repetido' : c.duv ? 'dúvida' : '', c.ids].join('; ')).join('\n'), l.dep, new Date(), falta, '']]);
  if (falta) lbEmail_(l, p, falta);
  return { ok: true, dep: l.dep, total: l.total, falta: falta };
}
function lbEmail_(l, p, falta) {
  try {
    MailApp.sendEmail(Session.getEffectiveUser().getEmail(), 'Conferência de depósito bancário: ' + lbReais_(l.total), [
      'O depósito bancário entregue em ' + l.d.split('-').reverse().join('/') + ' precisa ser conferido pela Gestão.', '',
      'Valor esperado: ' + lbReais_(l.total), 'Valor dos comprovantes: ' + lbReais_(l.dep), 'Responsável pelo depósito: ' + l.quem, 'Comprovantes enviados por: ' + p.nome, 'Motivo da conferência: ' + falta].concat(l.just ? ['Justificativa: ' + l.just.replace(/\n/g, '; ')] : [], '',
      'Envelopes:', l.env.map(e => '- caixa de ' + lbDm_(e.d) + ', lacre ' + (e.lacre || 'sem número') + ': ' + lbReais_(e.v)), '', 'Comprovantes:', l.comps.map((c, i) => (i + 1) + '. ' + (c.v === null ? 'valor não identificado' : lbReais_(c.v)) + (c.d ? ', ' + lbDm_(c.d) : '') + ': ' + c.url), '',
      'Procedimento:', '1. Comparar o valor de cada comprovante com a foto.', '2. Em caso de diferença, falar com o responsável pelo depósito.', '3. Registrar a conferência no app, no aviso da tela inicial, pelo botão "Conferido".', '',
      'A baixa ocorre somente quando o depósito aparece no extrato do banco.', '', 'Mensagem automática do app da loja Meu Crepe.').join('\n'));
  } catch (e) { console.error(e); } // sem e-mail, o aviso no app continua
}
// Observação da Gestão, como o motivo da falta de dinheiro (Rodrigo, 26/12). Pode ser salva antes ou depois de conferir, e mudada.
const lbTexto_ = t => String(t || '').replace(/^[=+\-@\s]+/, '').trim().slice(0, 300);
function lbObs_(sh, l, t) { const o = lbTexto_(t); if (o !== l.obs) lbColuna_(sh, l.lin, 14, o); }
function lbColuna_(sh, lin, c, v) {
  if (!sh.getRange(1, c).getValue()) sh.getRange(1, c).setValue(LB_CAB[c - 1]).setFontWeight('bold').setBackground('#272B12').setFontColor('#FFFFFF'); // aba criada antes desta coluna
  sh.getRange(lin, c).setValue(v);
}
function bancoObs_(d) {
  const eu = ehDonoToken_(d.token); if (!eu) return semPin_();
  const ss = planilha_(), l = lbLotes_(ss).find(x => x.id === String(d.id)); if (!l) return { ok: false, erro: 'Não achei esse depósito na planilha.' };
  lbObs_(ss.getSheetByName(LB_ABA), l, d.obs); return { ok: true };
}
// d = { token, id, valor, obs, aprovar }: aprovar = já aceita a diferença. valor só quando algum comprovante não foi lido ou pode ser o mesmo que outro; quem digita é a Gestão, olhando as fotos.
function bancoOk_(d) {
  const eu = ehDonoToken_(d.token); if (!eu) return semPin_();
  const ss = planilha_(), l = lbLotes_(ss).find(x => x.id === String(d.id)); if (!l) return { ok: false, erro: 'Não achei esse depósito na planilha.' };
  if (!l.alerta || l.conf) return { ok: true, repetido: true };
  const v = l.comps.some(c => c.v === null || c.duv && d.valor) ? Math.round(Number(d.valor) * 100) / 100 : l.dep; if (!(v > 0)) return { ok: false, erro: 'Digite o valor total dos comprovantes.' };
  const sh = ss.getSheetByName(LB_ABA); if (d.obs !== undefined) lbObs_(sh, l, d.obs); sh.getRange(l.lin, 10).setValue(v); sh.getRange(l.lin, 13).setValue('Conferido por ' + eu.nome + ' em ' + lbAgora_(ss));
  if (d.aprovar && l.total - v > 0.004) lbColuna_(sh, l.lin, 16, 'Aprovada por ' + eu.nome + ' em ' + lbAgora_(ss));
  lbExtratos_(ss); return { ok: true };
}
// d = { token, id, op: 'aprovar' | 'achado' | 'desfazer' }: o que fazer com a diferença de um depósito já conferido.
function bancoDif_(d) {
  const eu = ehDonoToken_(d.token); if (!eu) return semPin_();
  const ss = planilha_(), l = lbLotes_(ss).find(x => x.id === String(d.id)); if (!l || !lbDif_(l)) return { ok: false, mudou: true, erro: 'Esse depósito não tem diferença para resolver.' };
  const era = lbDifSit_(l), vai = { aprovar: 'aprovada', achado: 'achada', desfazer: 'apurar' }[d.op]; if (!vai) return { ok: false, erro: 'Tente de novo.' };
  if (era === vai) return { ok: true, repetido: true };
  if (era !== 'apurar' && vai !== 'apurar') return { ok: false, mudou: true, erro: 'Essa diferença já foi resolvida. Desfaça antes de mudar.' };
  if (era === 'achada' && envelopes_(ss).abertos.filter(x => !x.lote && l.env.some(e => e.d === x.d)).reduce((s, x) => s + x.v, 0) < lbDif_(l) - 0.004) return { ok: false, mudou: true, erro: 'Esse dinheiro já foi para outro depósito.' };
  lbColuna_(ss.getSheetByName(LB_ABA), l.lin, 16, { aprovada: 'Aprovada por ', achada: 'Dinheiro achado, por ', apurar: 'A apurar, desfeito por ' }[vai] + eu.nome + ' em ' + lbAgora_(ss));
  lbExtratos_(ss); return { ok: true };
}
// Copia as diferenças para a aba Extratos (Gestão do mês), de onde "Dinheiro guardado", que o widget lê, faz a mesma conta. Uma linha por depósito, achada pelo ID na observação; achada ou cancelada fica com valor 0.
function lbExtratos_(ss) {
  const lock = LockService.getUserLock();
  try {
    if (LIDAS) LIDAS = {}; // acabou de gravar: lê de novo
    const todos = lbLotes_(ss, true).filter(l => l.difTxt || lbDif_(l)); if (!todos.length || !lock.tryLock(8000)) return;
    const g = SpreadsheetApp.openById(GS_ID), ex = g.getSheetByName('Extratos'), le = gsLivre_(ex, 4), tem = le > 4 ? ex.getRange(4, 1, le - 4, CC_E_N).getValues() : []; let prox = le;
    todos.forEach(l => {
      const v = lbForaDaLista_(l), i = tem.findIndex(r => r[1] === LB_DIF && String(r[7]).indexOf(l.id) >= 0); if (i < 0 && !v) return;
      const obs = (l.sit === LB_FORA ? 'Depósito cancelado' : l.difTxt || 'A apurar') + '. ' + (l.just ? 'Justificativa de ' + l.just.replace(/\n/g, '; ').replace(/\.$/, '') + '. ' : '') + '[' + l.id + ']', lin = i < 0 ? prox++ : i + 4;
      if (i < 0) {
        if (lin > ex.getMaxRows()) ex.insertRowsAfter(ex.getMaxRows(), 200);
        ex.getRange(lin, 1, 1, 5).setValues([[dataLanc_(g, l.d), LB_DIF, 'Depósito com ' + l.quem, '', v]]); ex.getRange(lin, 8, 1, 2).setValues([[obs, GS_APP]]);
        ex.getRange(4, 6, 1, 2).copyTo(ex.getRange(lin, 6, 1, 2), SpreadsheetApp.CopyPasteType.PASTE_FORMULA, false);
      } else { if (ccMuda_(tem[i][4], v)) ex.getRange(lin, 5).setValue(v); if (tem[i][7] !== obs) ex.getRange(lin, 8).setValue(obs); }
    });
    SpreadsheetApp.flush();
  } catch (e) { console.error(e); } finally { try { lock.releaseLock(); } catch (e) { /* não estava presa */ } } // falhou: a Conferência acerta quando for aberta
}
// Drive "02 - Entrada/Comprovantes de depósito" (cria a subpasta se não existir).
function pastaComprovantes_() { return pastaEntrada_('Comprovantes de depósito'); }
function pastaEntrada_(nome) {
  const ps = DriveApp.getFoldersByName('02 - Entrada'), entrada = ps.hasNext() ? ps.next() : DriveApp.getRootFolder(), sub = entrada.getFoldersByName(nome);
  return sub.hasNext() ? sub.next() : entrada.createFolder(nome);
}
// Escreve na planilha a baixa que envelopes_ calculou. Só na Conferência, que já grava.
function lbGravarBaixas_(ss, lotes) {
  const sh = ss.getSheetByName(LB_ABA); if (!sh) return;
  const l = lbLotes_(ss); lotes.filter(x => x.baixa).forEach(x => { const y = l.find(k => k.id === x.id); if (y && y.sit !== LB_BAIXA) sh.getRange(y.lin, 8).setValue(LB_BAIXA); });
}
