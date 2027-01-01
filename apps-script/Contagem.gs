/* ===================== CONTAGEM SEMANAL (tela do app) =====================
 * Itens: Cadastro (sem os do Rodrigo, os escondidos do pedido, hortifruti e massas), na ordem dos locais.
 * "Esperado" = última contagem (aba Contagem) − baixas + entradas (aba Baixas) desde a data da contagem (Consumo!B4).
 * Gravar: usa processarContagem_ do Código.gs (mesmo caminho do app antigo: Contagem, Histórico, Pedido, e-mail).
 */
// ate: conta as baixas e entradas só até essa hora (contagem guardada sem internet que chega depois).
function dadosContagem_(ate) {
  const ss = planilha_();
  const cad = ss.getSheetByName('Cadastro');
  const linhas = cad.getRange('A2:AA301').getValues().filter(r => r[0]);
  const fora = {};
  cad.getRange('K2:L61').getValues().forEach(r => { if (r[0] && r[1] === 'Não') fora[r[0]] = 1; });
  const LOC = Object.assign({}, typeof LOCAL !== 'undefined' ? LOCAL : {}), DIC = typeof DICA !== 'undefined' ? DICA : {};
  const ORD = (typeof LOCAIS_ORDEM !== 'undefined' ? LOCAIS_ORDEM : []).concat(['Outros']);
  linhas.forEach(r => { const l = String(r[26] || '').trim(); if (l) LOC[r[0]] = l; }); // coluna AA do Cadastro: escolhido em Ajustes › Produtos
  const naoHortiMassa = r => HORTI_FORN.indexOf(String(r[2])) < 0 && LOC[r[0]] !== 'Hortifruti' && !(String(r[2]) === 'Interno' && /^Massa/i.test(r[0]));
  const entraContagem = r => r[9] !== 'Rodrigo' && r[6] !== 'Não' && !fora[r[2]] && naoHortiMassa(r);
  const mapa = (r, i) => ({ item: String(r[0]), un: String(r[1] || ''), local: LOC[r[0]] || 'Outros', i: i,
      dica: DIC[r[0]] || (/c\/ ?\d+/i.test(r[0]) ? 'não conte unidades soltas' : '') });
  // Buscar no depósito: TODOS os itens (inclui embalagens e o que o Rodrigo conta), menos hortifruti e massas.
  // Se existir a aba "Lista do quiosque" (Local | Item | Mínimo no quiosque), o depósito mostra só esses itens,
  // na ordem da aba e agrupados pelo Local (como a lista de papel). Os outros itens do Cadastro só aparecem na busca.
  let itensDeposito, outrosDeposito = [];
  const lq = ss.getSheetByName('Lista do quiosque');
  if (lq && lq.getLastRow() > 1) {
    const un = {}; linhas.forEach(r => { un[String(r[0])] = String(r[1] || ''); });
    const vistos = {};
    itensDeposito = lq.getRange(2, 1, lq.getLastRow() - 1, 5).getValues().filter(r => String(r[1]).trim() && String(r[0]).trim())
      .map(r => { const it = String(r[1]).trim(); vistos[it] = 1;
        return { item: it, un: un[it] || '', local: String(r[0]).trim(), min: r[2] === '' ? null : Number(r[2]), ideal: idealQuiosque_(it, r[3], r[4]) }; });
    outrosDeposito = linhas.filter(r => !vistos[String(r[0])]).map(r => ({ item: String(r[0]), un: String(r[1] || ''), local: 'Outros itens' }));
  } else {
    itensDeposito = linhas.filter(naoHortiMassa).map(mapa)
      .sort((a, b) => (ORD.indexOf(a.local) - ORD.indexOf(b.local)) || (a.i - b.i)).map(x => { delete x.i; return x; });
  }
  const media = depMedia_(ss);
  (itensDeposito || []).forEach(x => { if (media[x.item] !== undefined) x.media = media[x.item]; });
  // A lista gerada para buscar segue os lugares do DEPÓSITO (os mesmos da contagem semanal), não os do quiosque.
  (itensDeposito || []).concat(outrosDeposito).forEach(x => { x.dep = LOC[x.item] || ''; });
  const itens = linhas.filter(entraContagem)
    .map((r, i) => ({ item: String(r[0]), un: String(r[1] || ''), local: LOC[r[0]] || 'Outros', i: i,
      dica: DIC[r[0]] || (/c\/ ?\d+/i.test(r[0]) ? 'não conte unidades soltas' : '') }))
    .sort((a, b) => (ORD.indexOf(a.local) - ORD.indexOf(b.local)) || (a.i - b.i));

  // Esperado
  const ult = {};
  const col = ss.getSheetByName('Contagem');
  if (col) col.getRange('A2:E400').getValues().forEach(r => { if (r[1] !== '' && r[3] !== '') ult[r[1]] = Number(r[3]) || 0; });
  const desde = ss.getSheetByName('Consumo').getRange('B4').getValue();
  const ent = {}, sai = {};
  if (desde instanceof Date) linhas_(ss.getSheetByName('Baixas'), 5).forEach(r => {
    if (!(r[0] instanceof Date) || r[0] < desde || (ate && r[0] > ate)) return;
    const q = Number(r[3]) || 0;
    if (r[4] === 'Entrada') ent[r[2]] = (ent[r[2]] || 0) + q;
    else if (r[4] === 'Baixa') sai[r[2]] = (sai[r[2]] || 0) + q;
  });
  itens.forEach(it => {
    if (ult[it.item] === undefined) { it.esperado = null; return; }
    it.antes = ult[it.item]; it.entrou = ent[it.item] || 0; it.saiu = sai[it.item] || 0;
    it.esperado = Math.max(0, Math.round((it.antes + it.entrou - it.saiu) * 100) / 100);
    delete it.i;
  });
  return { ok: true, itens: itens, itensDeposito: itensDeposito, outrosDeposito: outrosDeposito, locaisDep: ORD.slice(0, -1), desde: desde instanceof Date ? desde.toISOString() : '',
    locaisDica: typeof LOCAL_DICA !== 'undefined' ? LOCAL_DICA : {} };
}

// dados = { quem, quando, valores: { item: qtd } }
// d.lista: o app sabe montar a imagem da lista de compras. Aí o Código.gs não manda o e-mail com o link (o robô põe essa condição
// na hora de publicar, ver .github/workflows/apps-script.yml) e a resposta traz a lista, para o celular devolver como imagem.
var CONTAGEM_PELO_APP = false;
function gravarContagem_(id, d) {
  const props = PropertiesService.getScriptProperties();
  if (props.getProperty('CONT_' + id)) return { ok: true, repetido: true, lista: d.lista ? listaParaImagem_(id) : undefined };
  if (typeof processarContagem_ !== 'function') return { ok: false, erro: 'Falta o processarContagem_ no Código.gs' };
  const ss = planilha_(), nv = { 'Quem está contando?': [d.quem || ''] };
  Object.keys(d.valores || {}).forEach(k => { nv[k] = [String(d.valores[k])]; });
  CONTAGEM_PELO_APP = !!d.lista;
  const q = new Date(d.quando || Date.now()), quando = isNaN(q) ? new Date() : q; // guardada sem internet: vale a hora em que contou
  // Antes de gravar, porque o "esperado" sai da contagem anterior. Se falhar, a contagem segue sem o aviso.
  try { guardarDiferencas_(ss, id, d, quando); } catch (e) { console.error(e); }
  // A data da contagem (Consumo!B4) é a última coisa gravada. Se ela mudou, só o e-mail falhou: segue, senão o reenvio fecharia a semana duas vezes.
  const data = () => Number(ss.getSheetByName('Consumo').getRange('B4').getValue()), antes = data();
  try { processarContagem_(ss, nv); } catch (e) { if (data() === antes) throw e; console.error(e); }
  props.setProperty('CONT_' + id, '1');
  props.setProperty('CONT_ULTIMA', JSON.stringify({ id: String(id), quando: quando.getTime(), quem: String(d.quem || ''), n: Object.keys(d.valores || {}).length }));
  try { emailDiferencas_(ss, id, d.quem, quando); } catch (e) { console.error(e); }
  return { ok: true, lista: d.lista ? listaParaImagem_(id) : undefined };
}

/* ---------- O que deu diferente do esperado (Rodrigo, 27/12: "tem que dar igual") ----------
 * Uma linha por item na aba "Diferenças da contagem". Vai um e-mail no fim da contagem e o aviso da tela inicial mostra a lista. */
const CDIF_ABA = 'Diferenças da contagem';
const CDIF_CAB = ['Data', 'Quem contou', 'Item', 'Esperado', 'Contado', 'Diferença', 'Contagem anterior', 'Entrou', 'Saiu', 'ID'];
function guardarDiferencas_(ss, id, d, quando) {
  const props = PropertiesService.getScriptProperties(), v = d.valores || {};
  if (props.getProperty('CONT_DIF') === String(id)) return; // reenvio: a contagem anterior pode já ter sido trocada por esta
  const novas = dadosContagem_(quando).itens.filter(i => i.esperado != null && v[i.item] !== undefined && Math.abs(Number(v[i.item]) - i.esperado) >= 0.01)
    .map(i => { const c = Number(v[i.item]); return [quando, d.quem || '', i.item, i.esperado, c, Math.round((c - i.esperado) * 100) / 100, i.antes, i.entrou, i.saiu, String(id)]; });
  props.setProperty('CONT_SEMBAIXA', JSON.stringify({ id: String(id), dias: semBaixa_(ss, quando) }));
  if (novas.length) { const sh = aba_(ss, CDIF_ABA, CDIF_CAB); sh.getRange(sh.getLastRow() + 1, 1, novas.length, CDIF_CAB.length).setValues(novas); }
  props.setProperty('CONT_DIF', String(id));
}
// Dias entre a contagem anterior e esta em que ninguém deu baixa de nada.
function semBaixa_(ss, quando) {
  const desde = ss.getSheetByName('Consumo').getRange('B4').getValue(), sh = ss.getSheetByName('Baixas');
  if (!(desde instanceof Date) || !sh) return [];
  const tz = ss.getSpreadsheetTimeZone(), iso = d => Utilities.formatDate(d, tz, 'yyyy-MM-dd'), teve = {};
  linhas_(sh, 5).forEach(r => { if (r[0] instanceof Date && r[4] === 'Baixa') teve[iso(r[0])] = 1; });
  const out = [], fim = iso(quando), SEM = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
  for (let t = desde.getTime() + 864e5; iso(new Date(t)) < fim && out.length < 14; t += 864e5) {
    const d = iso(new Date(t)); if (!teve[d]) out.push(SEM[new Date(d + 'T12:00:00Z').getUTCDay()] + ' ' + d.slice(8) + '/' + d.slice(5, 7));
  }
  return out;
}
// Diferenças de uma contagem que passam da margem (Ajustes: % do esperado ou unidades/kg, o que for maior), a maior em R$ primeiro.
function diferencas_(ss, id) {
  const sh = ss.getSheetByName(CDIF_ABA); if (!sh) return [];
  const a = ajustes_(), custo = {};
  ss.getSheetByName('Cadastro').getRange('A2:V301').getValues().forEach(r => { if (r[0]) custo[String(r[0])] = (Number(r[20]) || 0) * (Number(r[21]) || 0); });
  const peso = x => Math.abs(x.dif) / Math.max(x.esp, 1);
  return linhas_(sh, CDIF_CAB.length).filter(r => String(r[9]) === String(id))
    .map(r => ({ n: String(r[2]), esp: Number(r[3]) || 0, tem: Number(r[4]) || 0, dif: Number(r[5]) || 0, antes: Number(r[6]) || 0, entrou: Number(r[7]) || 0, saiu: Number(r[8]) || 0 }))
    .filter(x => Math.abs(x.dif) > Math.max(a.difMin, Math.abs(x.esp) * a.difPct / 100) + 1e-9)
    .map(x => Object.assign(x, { rs: Math.round(Math.abs(x.dif) * (custo[x.n] || 0) * 100) / 100 }))
    .sort((x, y) => y.rs - x.rs || peso(y) - peso(x));
}
function diasSemBaixa_(id) {
  const s = JSON.parse(PropertiesService.getScriptProperties().getProperty('CONT_SEMBAIXA') || 'null');
  return s && s.id === String(id) ? s.dias : [];
}
function emailDiferencas_(ss, id, quem, quando) {
  const l = diferencas_(ss, id); if (!l.length) return;
  const nome = nomesApp_(), num = n => String(Math.round(n * 100) / 100).replace('.', ','), seguro = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const sinal = x => (x.dif > 0 ? '▲ sobrou ' : '▼ faltou ') + num(Math.abs(x.dif)) + (x.rs ? ' (R$ ' + x.rs.toFixed(2).replace('.', ',') + ')' : ''), conta = x => 'tinha ' + num(x.antes) + ', entrou ' + num(x.entrou) + ', saiu ' + num(x.saiu);
  const titulo = 'Contagem semanal: ' + l.length + (l.length === 1 ? ' item diferente' : ' itens diferentes') + ' do esperado';
  const sem = diasSemBaixa_(id), texto = 'Contagem de ' + (quem || '?') + ', ' + Utilities.formatDate(quando, ss.getSpreadsheetTimeZone(), "dd/MM 'às' HH:mm") + '. ' + (sem.length ? 'Dias sem nenhuma baixa: ' + sem.join(', ') + '.' : 'Houve baixa em todos os dias.') +
    ' A diferença pode ser baixa esquecida, erro de contagem, perda ou receita maior.';
  const c = 'padding:8px;border-bottom:1px solid #888;', t = 'padding:8px;background:#222;color:#fff;';
  MailApp.sendEmail(Session.getEffectiveUser().getEmail(), titulo, texto + '\n\n' + l.map(x => '• ' + nome(x.n) + ': deveria ter ' + num(x.esp) + ', contou ' + num(x.tem) + ' (' + sinal(x) + '; ' + conta(x) + ')').join('\n'), {
    htmlBody: '<p style="font-size:16px">' + seguro(texto) + '</p><table style="border-collapse:collapse;font-size:16px;color:#000"><tr>' + ['Item', 'Deveria ter', 'Contou', 'Diferença'].map(h => '<th align="left" style="' + t + '">' + h + '</th>').join('') + '</tr>' +
      l.map(x => '<tr><td style="' + c + '"><b>' + seguro(nome(x.n)) + '</b><br><small>' + conta(x) + '</small></td><td style="' + c + '">' + num(x.esp) + '</td><td style="' + c + '"><b>' + num(x.tem) + '</b></td><td style="' + c + '"><b>' + sinal(x) + '</b></td></tr>').join('') + '</table>' });
}
// O que comprar depois da contagem, por fornecedor. Se a imagem desta contagem já foi, não manda de novo.
function listaParaImagem_(id) {
  try {
    const props = PropertiesService.getScriptProperties(), c = JSON.parse(props.getProperty('CONT_ULTIMA') || 'null');
    if (!c || c.id !== String(id) || c.email) return undefined;
    SpreadsheetApp.flush();
    const p = dadosPedido_(), out = [];
    p.forn.concat({ nome: '', curto: 'Sem fornecedor' }).forEach(f => p.itens.filter(i => i.forn === f.nome && i.fin > 0).forEach(i => out.push(i.cru // carne: kg cru, de 5 em 5, igual à tela Pedido
      ? { grupo: f.curto, item: i.cru.nome, un: 'kg', qtd: Math.ceil(Math.round(i.fin / i.cru.rend / 5 * 1000) / 1000) * 5 } : { grupo: f.curto, item: i.item, un: i.un, qtd: i.fin })));
    if (!out.length) emailLista_(id, c, 'Nada para comprar pela sugestão.', '');
    return out;
  } catch (e) { console.error(e); return undefined; } // a contagem já está gravada: a lista não pode atrapalhar
}
function emailLista_(id, c, texto, dataUrl) {
  enviarEmailLista_('Lista de compras – contagem de ' + (c.quem || 'estoque'), 'Contagem semanal feita por ' + (c.quem || '?') + ', ' + c.n + ' itens. ' + texto, dataUrl, 'Lista de compras');
  c.email = true; PropertiesService.getScriptProperties().setProperty('CONT_ULTIMA', JSON.stringify(c));
}
// d = { contagem: id da contagem, imagem }
function gravarImagemContagem_(d) {
  const c = JSON.parse(PropertiesService.getScriptProperties().getProperty('CONT_ULTIMA') || 'null');
  if (!c || c.id !== String(d.contagem) || c.email || !/^data:image\/jpeg;base64,/.test(String(d.imagem))) return { ok: true, ignorado: true };
  emailLista_(d.contagem, c, 'Para ajustar e enviar aos fornecedores, abra o Pedido no app.', d.imagem);
  return { ok: true };
}
// E-mail para a própria conta da loja, com a imagem dentro da mensagem e também anexada (para baixar ou encaminhar).
function enviarEmailLista_(assunto, texto, dataUrl, nome) {
  const op = {}, seguro = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/\n/g, '<br>');
  if (dataUrl) {
    const blob = Utilities.newBlob(Utilities.base64Decode(String(dataUrl).split(',')[1]), 'image/jpeg', nome + '.jpg');
    op.htmlBody = '<p style="font-size:16px">' + seguro(texto) + '</p><img src="cid:lista" style="width:100%;max-width:700px" alt="' + nome + '">';
    op.inlineImages = { lista: blob }; op.attachments = [blob];
  }
  MailApp.sendEmail(Session.getEffectiveUser().getEmail(), assunto, texto, op);
}
// Aviso da Gestão: a contagem semanal foi feita. Fica por 3 dias ou até tocar em "Estou ciente"; contagem nova traz outro aviso.
// Com diferença para conferir, fica 7 dias e abre com a lista dos itens.
const CONT_AVISO_DIAS = 3, CONT_DIF_DIAS = 7;
function avisosContagem_(ss) {
  const c = JSON.parse(PropertiesService.getScriptProperties().getProperty('CONT_ULTIMA') || 'null');
  if (!c || Date.now() - c.quando > CONT_DIF_DIAS * 864e5) return [];
  const dif = diferencas_(ss, c.id), n = dif.length, hora = Utilities.formatDate(new Date(c.quando), ss.getSpreadsheetTimeZone(), "dd/MM 'às' HH:mm");
  if (n) return [{ icone: 'C', titulo: 'Contagem semanal: ' + n + (n === 1 ? ' item diferente' : ' itens diferentes'), sub: hora + (c.quem ? ', por ' + c.quem : '') + '. ' + dif.map(x => x.n).join(', '), semBaixa: diasSemBaixa_(c.id),
    diferencas: dif, ir: 'pedido', gestao: true, ciente: [ciChave_('contagem', [c.id])] }];
  if (Date.now() - c.quando > CONT_AVISO_DIAS * 864e5) return [];
  return [{ icone: 'C', titulo: 'Contagem semanal feita' + (c.quem ? ' por ' + c.quem : ''), sub: hora + ', ' + c.n + (c.n === 1 ? ' item' : ' itens') + '. Nenhuma diferença fora da margem. Já dá para fazer o pedido.',
    ir: 'pedido', gestao: true, ciente: [ciChave_('contagem', [c.id])] }];
}

// Média do que a equipe buscou neste dia da semana nas últimas 4 semanas. Só vale com as 4 semanas e nunca com lançamento de teste
// (modo teste ligado ou antes do começo do uso na loja).
function depMedia_(ss) {
  const a = ajustes_(), out = {}; if (a.modoTeste || !a.inicioUso) return out;
  const tz = ss.getSpreadsheetTimeZone(), iso = d => Utilities.formatDate(d, tz, 'yyyy-MM-dd'), hoje = new Date(), sem = Utilities.formatDate(hoje, tz, 'EEE'), dias = {}, soma = {};
  const sh = ss.getSheetByName('Baixas'); if (!sh) return out;
  linhas_(sh, 5).forEach(r => {
    if (r[4] !== 'Baixa' || !(r[0] instanceof Date) || Utilities.formatDate(r[0], tz, 'EEE') !== sem) return;
    const d = iso(r[0]); if (d < a.inicioUso || d >= iso(hoje) || hoje - r[0] > 29 * 864e5) return;
    dias[d] = 1; soma[r[2]] = (soma[r[2]] || 0) + (Number(r[3]) || 0);
  });
  const n = Object.keys(dias).length; if (n < 4) return out;
  Object.keys(soma).forEach(k => { out[k] = Math.round(soma[k] / n * 2) / 2; });
  return out;
}
