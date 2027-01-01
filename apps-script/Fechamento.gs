/**
 * Fechamento de caixa (fim do dia).
 * Fotos lidas pelo OCR grátis do Google (igual à nota do Recebimento):
 *   Degust "Fechamento de caixa"  → SISTEMA (dinheiro, débito, crédito, pix, vale) + fundo inicial (abertura) + tickets (Total Cupom)
 *   Getnet "Fechamento final"     → REAL crédito e débito (soma dos SUB TOTAL de cada bandeira)
 *   C6 Pay "Relatório totais"     → REAL pix (Total VENDA)
 *   iFood Gestor de Pedidos       → DELIVERY (Total faturado)
 *   Envelope do dinheiro      → é mesmo o envelope? Qual é o número do lacre? Quanto somam as notas? (lerEnvelope_)
 * Só a contagem do dinheiro é manual. O app só PRÉ-PREENCHE: a pessoa confere.
 * Grava na aba "Fechamentos de caixa" e guarda fotos + imagem no Drive (02 - Entrada/Fechamentos de caixa).
 */
const FECH_ABA = 'Fechamentos de caixa';
const FECH_CAB = ['Data', 'Registrado por', 'Abertura (fundo)', 'Dinheiro contado', 'Acréscimos', 'Saídas', 'Justificativa',
  'Dinheiro ref. vendas', 'Sistema crédito', 'Sistema débito', 'Sistema dinheiro', 'Sistema pix', 'Sistema vale',
  'Real crédito', 'Real débito', 'Real dinheiro', 'Real pix', 'Real vale', 'Total balcão sistema', 'Total balcão real',
  'Diferença', 'Delivery iFood', 'Total vendas do dia', 'Envelope depósito', 'Caixa dia seguinte',
  'Cédulas do dia', 'Cédulas dia seguinte', 'Alertas', 'Obs', 'Fotos', 'Imagem', 'ID', 'Correções', 'Lacre do envelope', 'Conferência do envelope', 'Tickets'];
const FECH_ID = 31, FECH_LACRE = 33, FECH_CONF = 34, FECH_TICK = 35; // posição das colunas ID, Lacre, Conferência do envelope e Tickets (a partir de 0)

// Aba do fechamento já com as colunas criadas depois (Correções, Lacre, Tickets). criar = false: devolve null se a aba não existe.
function abaFech_(ss, criar) {
  const sh = criar ? aba_(ss, FECH_ABA, FECH_CAB) : ss.getSheetByName(FECH_ABA);
  if (!sh) return null;
  if (sh.getMaxColumns() < FECH_CAB.length) sh.insertColumnsAfter(sh.getMaxColumns(), FECH_CAB.length - sh.getMaxColumns());
  const cab = sh.getRange(1, FECH_CAB.length);
  if (cab.getValue() === '') sh.getRange(1, FECH_ID + 2, 1, FECH_CAB.length - FECH_ID - 1).setValues([FECH_CAB.slice(FECH_ID + 1)]).setFontWeight('bold').setBackground('#272B12').setFontColor('#FFFFFF');
  return sh;
}

// ---------- Leitura (OCR) ----------
// d = { tipo: 'degust'|'getnet'|'c6'|'ifood'|'envelope', dataUrl }
function lerFechamento_(d) {
  if (typeof Drive === 'undefined') return { ok: false, erro: 'Leitura de foto ainda não ligada no Apps Script.' };
  const partes = String(d.dataUrl || '').split(',');
  const mime = (partes[0].match(/data:([^;]+)/) || [])[1] || 'image/jpeg';
  const blob = Utilities.newBlob(Utilities.base64Decode(partes[1]), mime, 'leitura-fechamento');
  const doc = Drive.Files.create({ name: 'leitura temporária de fechamento', mimeType: 'application/vnd.google-apps.document',
    parents: [pastaFechamentos_().getId()] }, blob, { ocrLanguage: 'pt' });
  let texto = '';
  try { texto = DocumentApp.openById(doc.id).getBody().getText(); }
  finally { try { DriveApp.getFileById(doc.id).setTrashed(true); } catch (e) { /* fica na pasta */ } }
  if (d.tipo === 'envelope') return lerEnvelope_(texto, d.valor);
  // Primeiro confirma de onde é o relatório; só depois lê os valores.
  const de = fechOrigem_(d.tipo, texto);
  if (de !== d.tipo) return de ? { ok: true, tipo: d.tipo, lido: false, valores: {}, trocada: de } : { ok: true, tipo: d.tipo, lido: false, valores: {}, naoReconhecida: true };
  return Object.assign({ ok: true, tipo: d.tipo }, analisarFechamento_(d.tipo, texto));
}

// ---------- Envelope do dinheiro ----------
// Envelope transparente, fechado, com o lacre numerado e as notas à vista (Rodrigo, 25/12). A pessoa não digita nada: o que o app não conferir não trava o caixa: vira aviso e e-mail, e a Gestão confere no dia seguinte (Rodrigo, 26/12).
// trocada: é a foto de um relatório. reconhecida: aparece texto de nota de real. soma: null = não achou o valor de nenhuma nota; quem confere é a Gestão.
function lerEnvelope_(texto, valor) {
  const de = fechOrigem_('envelope', texto), r = { ok: true, tipo: 'envelope', reconhecida: false, lacre: '', soma: null };
  r.reconhecida = /\bREAIS\b|BANCO\s*CENTRAL|REPUBLICA\s*FEDERATIVA|DEUS\s*SEJA\s*LOUVADO|[VW]A\s+DO\s+BRASIL/.test(fechSem_(texto));
  // Com as notas em leque o texto sai em pedaços: um pedaço basta, junto com o valor de uma nota sozinho na linha.
  const notas = notasDoTexto_(texto); if (!de && notas.soma && /\bBRASIL\b|\bREPUBLICA\b|\bFEDERATIVA\b|DEUS\s*SEJA|\bLOUVADO\b/.test(fechSem_(texto))) r.reconhecida = true;
  if (de && !r.reconhecida) return Object.assign(r, { trocada: de }); // com texto de nota na foto, um sinal solto de relatório não recusa
  r.lacre = lacreDoTexto_(texto, valor);
  return Object.assign(r, notas);
}
// Soma as notas: o leitor devolve o número grande de cada nota sozinho na linha ("20" ou "10 20"). Por isso só pode aparecer um número de cada nota.
// Testado em 26/12 com foto real (10 + 20) e com montagem de 9 notas em leque. Linha com outra palavra ou número que não é valor de nota não conta.
function notasDoTexto_(texto) {
  const q = {}; let soma = 0;
  fechSem_(texto).split(/\n/).forEach(l => {
    const t = l.trim().split(/\s+/); if (!t.every(x => /^\d{1,3}$/.test(x))) return;
    t.map(Number).filter(n => [2, 5, 10, 20, 50, 100, 200].includes(n)).forEach(n => { q[n] = (q[n] || 0) + 1; soma += n; });
  });
  return soma ? { soma: soma, notas: Object.keys(q).map(Number).sort((a, b) => b - a).map(n => q[n] + ' de ' + n).join(', ') } : { soma: null };
}
const ENV_ESPERA = 'Esperando OK: ', envEspera_ = r => String(r[FECH_CONF]).indexOf(ENV_ESPERA) === 0 ? String(r[FECH_CONF]).slice(ENV_ESPERA.length) : '';
// Foto mais nova do envelope na coluna Fotos.
const envFoto_ = t => { const f = String(t).match(/dinheiro: (https:\/\/\S+)/g); return f ? f[f.length - 1].slice(10) : ''; };
function emailEnvelope_(d, r) {
  const dia = String(d.data).split('-').reverse().join('/'), v = 'R$ ' + (Number(r[23]) || 0).toFixed(2).replace('.', ',');
  try {
    MailApp.sendEmail(Session.getEffectiveUser().getEmail(), (d.teste ? '[TESTE] ' : '') + 'Conferência de envelope: caixa de ' + dia.slice(0, 5) + ' (' + v + ')', [
      'O envelope do caixa de ' + dia + ' precisa ser conferido pela Gestão.', '',
      'Valor esperado: ' + v, 'Lacre: ' + (lacreLimpo_(r[FECH_LACRE]) || 'não identificado'), 'Fechamento feito por: ' + r[1], 'Motivo da conferência: ' + envEspera_(r), 'Foto: ' + (envFoto_(r[29]) || 'não enviada'), '',
      'Procedimento:', '1. Comparar o número do lacre com o da foto.', '2. Verificar se a emenda do envelope está intacta.', '3. Contar o dinheiro.', '4. Registrar a conferência no app, no aviso da tela inicial, pelo botão "Conferido".', '',
      'O envelope entra na lista de depósito somente após esse registro.', '', 'Mensagem automática do app da loja Meu Crepe.'].join('\n'));
  } catch (e) { console.error(e); } // sem e-mail, o aviso no app continua
}
// Só Gestão: envelopes que o app não conferiu sozinho. Fica até marcar "Conferido"; não tem "Estou ciente".
function avisosEnvelopeOk_(ss) {
  const sh = abaFech_(ss); if (!sh) return [];
  return linhas_(sh, FECH_CAB.length).filter(envEspera_).map(r => {
    const d = diaFech_(ss, r);
    return { tipo: 'critico', icone: '$', titulo: 'Envelope de ' + d.slice(8, 10) + '/' + d.slice(5, 7) + ': conferência pendente', sub: envEspera_(r), gestao: true, dono: true,
      aprova: { id: String(r[FECH_ID]), d: d, v: Number(r[23]) || 0, lacre: lacreLimpo_(r[FECH_LACRE]), quem: String(r[1]), foto: envFoto_(r[29]) } };
  });
}
// d = { token, id, lacre }: lacre só quando o app não leu; quem digita é a Gestão, olhando a foto.
function envelopeOk_(d) {
  const p = ehDonoToken_(d.token); if (!p) return semPin_();
  const ss = planilha_(), sh = abaFech_(ss), l = sh ? linhas_(sh, FECH_CAB.length) : [], i = l.findIndex(r => String(r[FECH_ID]) === String(d.id));
  if (i < 0) return { ok: false, erro: 'Não achei esse fechamento na planilha.' };
  if (!envEspera_(l[i])) return { ok: true, repetido: true };
  const n = lacreLimpo_(l[i][FECH_LACRE]) || lacreLimpo_(d.lacre); if (n.length < 4) return { ok: false, erro: 'Digite o número do lacre que está na foto.' };
  const rep = !lacreLimpo_(l[i][FECH_LACRE]) && lacresUsados_(ss, l).find(x => lacreIgual_(x.n, n));
  if (rep) return { ok: false, erro: 'Esse lacre já está no caixa de ' + rep.d.slice(8, 10) + '/' + rep.d.slice(5, 7) + '.' };
  sh.getRange(i + 2, FECH_LACRE + 1, 1, 2).setValues([["'" + n, 'Conferido por ' + p.nome + ' em ' + Utilities.formatDate(new Date(), ss.getSpreadsheetTimeZone(), 'dd/MM/yyyy HH:mm') + ' (' + envEspera_(l[i]) + ')']]);
  return { ok: true };
}
// Igual a lacreLimpo e lacreIgual em js/fechamento.js. Os zeros da frente ficam guardados, mas não contam na comparação.
const lacreLimpo_ = t => String(t === undefined || t === null ? '' : t).toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 20);
const lacreIgual_ = (a, b) => !!a && lacreLimpo_(a).replace(/^0+/, '') === lacreLimpo_(b).replace(/^0+/, '');
// Número do lacre. Dois tipos: o selo que o Rodrigo vai comprar ("SELO DE SEGURANÇA / 0025 / Não Remover", 4 números sozinhos na linha) e o envelope já numerado (6 ou mais).
// Dois candidatos empatados = '' (a Gestão confere). valor: o do envelope; escrito à mão ("1350"), não pode virar lacre.
function lacreDoTexto_(texto, valor) {
  const u = fechSem_(texto).replace(/[º°]/g, 'O')
    .replace(/(?<![A-Z0-9])[A-Z]{1,2}\s?\d{9}(?!\d)/g, ' ') // série das notas de real (2 letras e 9 números)
    .replace(/\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}|\(\d{2}\)\s*9?\s?\d{4}[-\s]?\d{4}|\d{4,5}-\d{4}|\d{5}-\d{3}(?!\d)/g, ' ') // CNPJ, telefone e CEP
    .replace(/\b\d{1,2}\s*[\/.-]\s*\d{1,2}\s*[\/.-]\s*\d{2,4}\b|R\$\s*[\d.,]+|\d[\d.]*,\d{2}(?!\d)/g, ' '); // datas e valores
  const votos = {}, soma = (n, v) => { n = n.replace(/\s/g, ''); votos[n] = (votos[n] || 0) + v; };
  (u.match(/(?<![A-Z0-9])[A-Z]{0,3}\d{6,14}(?![A-Z0-9])/g) || []).filter(n => !/^\d{9}$/.test(n)).forEach(n => soma(n, 1)); // 9 números sem "lacre" escrito: pode ser a série da nota sem as letras
  (u.match(/(?:LACRE|NUMERO|SERIE|CONTROLE|\bN[O.])[\s:.O]*\d{6,14}(?!\d)/g) || []).forEach(m => soma(m.match(/\d+$/)[0], 2));
  (u.match(/LACRE[\s:.NO]*\d{4,5}(?!\d)/g) || []).forEach(m => soma(m.match(/\d+$/)[0], 2)); // na mesma linha: "LACRE 1920"
  const selo = /\bSELO\b|SEGURANCA|REMOVER|LACRE/.test(u); // com as palavras do selo na foto, o de 4 números ganha de qualquer outro
  [...new Set(u.split(/\n/).map(x => x.trim()).filter(x => /^\d{4}$/.test(x)))].filter(n => selo || Number(n) !== Number(valor)).forEach(n => soma(n, selo ? 5 : 1));
  const l = Object.keys(votos).sort((a, b) => votos[b] - votos[a]);
  return l.length && (l.length === 1 || votos[l[0]] > votos[l[1]]) ? l[0] : '';
}
// Lacres já usados: [{ d: dia, n: número }].
function lacresUsados_(ss, vals) { return vals.filter(r => lacreLimpo_(r[FECH_LACRE])).map(r => ({ d: diaFech_(ss, r), n: lacreLimpo_(r[FECH_LACRE]) })); }

// De onde é o relatório, pelas palavras que só ele tem. Ganha quem tiver mais sinais; empate fica com o esperado. '' = não reconheceu.
// Dois papéis na mesma foto (Getnet ao lado do C6): vale o esperado se ele aparecer com pelo menos 2 sinais.
// O Degust também escreve "IFOOD" na lista de pagamentos, por isso só "iFood" não basta.
const FECH_SINAIS = {
  degust: [/NUMERARIO/, /FUNDO\s*INICIAL/, /RES(ULTADO|\.)?\s*OPERACIONAL/, /DATA\s*ABERTURA/, /FATURAMENTO\s*BRUTO/, /DEGUST|LINX/],
  getnet: [/GET\s?NET/, /SANTANDER/, /FECHAMENTO\s*FINAL/, /SUB\s*TOTAL/, /VIA\s*ESTABELECIMENTO/],
  c6: [/\bC6\s*PAY/, /\bC6\s*BANK/, /RELATORIO\s*TOTAIS/, /TOTAL\s*VENDA\b/, /\bC6\b/],
  ifood: [/TOTAL\s*FATURADO/, /RESUMO\s*DE\s*VENDAS/, /VIA\s*IFOOD/, /PEDIDOS\s*CONCLUIDOS/, /GESTOR\s*DE\s*PEDIDOS/]
};
function fechOrigem_(esperado, texto) {
  const u = fechSem_(texto).replace(/\s+/g, ' '), n = {};
  Object.keys(FECH_SINAIS).forEach(k => { n[k] = FECH_SINAIS[k].filter(re => re.test(u)).length; });
  const max = Math.max.apply(null, Object.keys(n).map(k => n[k]));
  if (!max) return '';
  return n[esperado] === max || n[esperado] >= 2 ? esperado : Object.keys(n).find(k => n[k] === max);
}

// O OCR às vezes troca ponto por vírgula ou põe espaço no meio do valor ("R$ 1,308, 20", "R$ 1 308,20").
// Espaço só é aceito depois de "R$": sem isso "12 571,31" (quantidade e valor) viraria 12571,31.
const FECH_DIN = /R\$\s*\d{1,3}(?:[.,\s]\s?\d{3})*\s?[.,]\s?\d{2}(?!\d)|(?<![\d.,])(?:\d{1,3}(?:[.,]\d{3})+|\d+)[.,]\d{2}(?![\d]|[.,]\d)/g;
function fechSem_(t) { return String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase(); }
function fechValores_(linha) { return (String(linha).match(FECH_DIN) || []).map(v => Number(v.replace(/\D/g, '')) / 100); }
// Primeiro valor na linha da palavra; se a linha não tiver valor, procura nas 2 seguintes.
function fechDepois_(L, i, ultimo) {
  for (let k = i; k < Math.min(L.length, i + 3); k++) {
    const v = fechValores_(L[k]);
    if (v.length) return ultimo ? v[v.length - 1] : v[0];
  }
  return null;
}
function fechData_(t) {
  const x = String(t).toUpperCase().match(/(\d{2})\s*\/\s*(JAN|FEV|MAR|ABR|MAI|JUN|JUL|AGO|SET|OUT|NOV|DEZ)\.?\s*\/\s*(\d{4})/); // C6: 20/DEZ./2026
  if (x) return x[3] + '-' + ('0' + ('JANFEVMARABRMAIJUNJULAGOSETOUTNOVDEZ'.indexOf(x[2]) / 3 + 1)).slice(-2) + '-' + x[1];
  const m = String(t).match(/(\d{2})\/(\d{2})\/(\d{2,4})/);
  if (!m) return '';
  const a = m[3].length === 2 ? '20' + m[3] : m[3];
  return a + '-' + m[2] + '-' + m[1];
}

// Degust: o OCR costuma separar a tabela (nomes numa parte, números em outra). As linhas são refeitas pela conta do
// próprio relatório: Sistema, % do total, Manual, % do total. Devolve { total, valores: { chave: valor do sistema } } conferido, ou null.
// Em alguns dias a tabela traz também as bandeiras (VISA CREDI, MASTER DEB, TICKET RES, VR…), quase sempre zeradas; cada uma soma na sua forma.
const FECH_FORMAS = [['dinheiro', /^\s*DINHEIRO\b/], ['debito', /^\s*DEBITO\b/], ['credito', /^\s*CREDITO\b/], ['pix', /^\s*PIX\b/],
  ['ifood', /^\s*IFOOD/], ['vale', /^\s*(VALE|VOUCHER|TICKET|REFEI|VR\b|VA\b|ALIMENT|SODEXO|PLUXEE|ALELO)/],
  ['debito', /^\s*(VISA|MASTER\w*|ELO|CABAL|VERO|BANRI\w*)\s+DEB/], ['credito', /^\s*((VISA|MASTER\w*|ELO|CABAL|VERO|BANRI\w*)\s+CRE|AMEX|HIPER|DINERS)/], ['pix', /^\s*QR\s?LINX/]];
const FECH_FIXAS = ['dinheiro', 'debito', 'credito', 'pix', 'ifood']; // as cinco primeiras linhas do relatório, sempre nesta ordem
function fechTabelaDegust_(L, U, ini, total) {
  let fim = U.length;
  for (let i = ini; i < U.length; i++) if (/^\s*(EXPLIC|TROCO)/.test(U[i])) { fim = i; break; }
  let nomes = [], v = [];
  for (let i = ini; i < fim; i++) {
    U[i].split(/\d\s+(?=[A-Z])/).forEach(p => { const f = FECH_FORMAS.find(x => x[1].test(p)); if (f) nomes.push(f); }); // o nome pode vir depois dos números da linha de cima
    fechValores_(L[i]).forEach(x => v.push(x));
  }
  if (!nomes.length) return null;
  // O leitor às vezes troca a ordem dos nomes (DINHEIRO depois do PIX). No papel as cinco fixas vêm sempre primeiro, nesta ordem: é ela que vale para os números.
  const posFixa = f => FECH_FORMAS.indexOf(f), fixa = f => posFixa(f) < FECH_FIXAS.length, cinco = FECH_FIXAS.every((k, i) => nomes.indexOf(FECH_FORMAS[i]) >= 0);
  nomes = nomes.filter(fixa).sort((a, b) => posFixa(a) - posFixa(b)).concat(nomes.filter(f => !fixa(f))).map(f => f[0]);
  const tentar = T => {
    const linhas = [], bate = (a, p) => Math.abs(a / T * 100 - p) < 0.02; let pulou = false, limpas = 0;
    for (let i = 0; i + 3 < v.length;) {
      if (v[i] <= T + 0.005 && bate(v[i], v[i + 1]) && bate(v[i + 2], v[i + 3])) { linhas.push({ s: v[i], m: v[i + 2] }); if (!pulou) limpas++; i += 4; } else { pulou = true; i++; }
    }
    if (Math.abs(linhas.reduce((s, x) => s + x.s, 0) - T) >= 0.05) return null;
    if (!linhas.length || !(linhas[0].s || linhas[0].m)) return null; // dinheiro zerado: quase sempre é uma linha de zeros que o leitor pôs antes das outras e empurrou tudo. A pessoa confere.
    if (linhas.length === nomes.length) return linhas;
    // O leitor perdeu alguma linha zerada ou algum nome das bandeiras. Só vale se os cinco nomes fixos saíram e as primeiras linhas estão inteiras: dinheiro, débito, crédito
    // e pix com venda, somando sozinhos o total (todo o resto é zero). O iFood pode estar zerado ou só no Manual.
    return cinco && limpas >= 4 && linhas.slice(0, 4).every(x => x.s > 0) && !linhas.slice(4).some(x => x.s) ? linhas.slice(0, 4) : null;
  };
  const totais = (typeof total === 'number' ? [total] : []).concat(v.filter(x => x > 0));
  for (let k = 0; k < totais.length; k++) {
    const linhas = tentar(totais[k]);
    if (linhas) { const r = { total: totais[k], valores: {} }; linhas.forEach((x, i) => { r.valores[nomes[i]] = Math.round(((r.valores[nomes[i]] || 0) + x.s) * 100) / 100; }); return r; }
  }
  return null;
}
// Tickets do dia (vão para o site de vendas do shopping): "TC-Total Cupom". A conta do próprio relatório confere: faturamento bruto ÷ ticket médio.
// Se o leitor não achou um dos números, vale o outro; se os dois discordam, null (a pessoa digita).
function fechTickets_(L, U) {
  const linha = re => U.findIndex(u => re.test(u)), iC = linha(/TOTAL\s*CUPO[MN]/), iM = linha(/TICKET\s*MEDIO/), iB = linha(/FATURAMENTO\s*BRUTO/), iV = linha(/VENDA\s*BALCAO/);
  let lido = null;
  for (let k = iC; iC >= 0 && k < Math.min(L.length, iC + 3) && lido === null; k++) {
    if (k > iC && /[A-Z]{3}/.test(U[k])) break; // já é a linha de outro item
    const m = U[k].replace(/^.*CUPO[MN]/, '').match(/(?<![\d.,])\d{1,4}(?![\d]|[.,]\d)/); if (m) lido = Number(m[0]);
  }
  const medio = iM >= 0 ? fechDepois_(L, iM) : null, bruto = [iB, iV].map(i => i >= 0 ? fechDepois_(L, i) : null).find(x => x > 0);
  const conta = medio > 0 && bruto ? bruto / medio : 0, n = Math.round(conta), certa = n > 0 && Math.abs(conta - n) <= n * 0.006 / medio + 0.001;
  if (lido !== null) return !certa || lido === n ? lido : null;
  return certa ? n : null;
}

// Separado para poder testar sem o Google.
function analisarFechamento_(tipo, texto) {
  // Getnet e C6 na mesma foto: o leitor intercala as linhas dos dois papéis. No C6 todo valor tem "R$"; na Getnet nenhum tem. É isso que separa um do outro.
  const junto = (tipo === 'getnet' || tipo === 'c6') && fechOrigem_('getnet', texto) === 'getnet' && fechOrigem_('c6', texto) === 'c6';
  const L = String(texto || '').split(/\r?\n/).map(l => !junto ? l : tipo === 'getnet' ? l.replace(/R\$.*$/, '') : /R\$/.test(l) ? l : l.replace(FECH_DIN, '')), U = L.map(fechSem_);
  const achar = (re, de) => { for (let i = de || 0; i < U.length; i++) if (re.test(U[i])) return i; return -1; };
  const r = { valores: {}, lido: false };
  if (tipo === 'degust') {
    const iF = achar(/FUNDO\s*INICIAL/); if (iF >= 0) r.valores.abertura = fechDepois_(L, iF);
    const iD = achar(/DATA\s*ABERTURA/); if (iD >= 0) r.data = fechData_(L[iD]);
    const iR = achar(/RES\.?\s*OPERACIONAL/); if (iR >= 0) r.valores.totalSistema = fechDepois_(L, iR);
    const tk = fechTickets_(L, U); if (tk !== null) r.valores.tickets = tk;
    // O título "CONTAGEM DE NUMERARIOS" às vezes sai depois dos nomes: a tabela começa no que vier primeiro, sempre depois do resultado operacional.
    const ini = Math.max(0, Math.min.apply(null, [/NUMERARIO/, /TIPO\s*PAGTO/, /^\s*DINHEIRO\b/].map(re => achar(re, Math.max(0, iR))).filter(i => i >= 0).concat(U.length)));
    const tab = fechTabelaDegust_(L, U, ini, r.valores.totalSistema);
    if (tab) {
      r.valores.totalSistema = tab.total;
      Object.keys(tab.valores).forEach(k => { if (k !== 'ifood') r.valores[k] = tab.valores[k]; });
      if (tab.valores.ifood) r.ifoodSistema = tab.valores.ifood;
    } else FECH_FORMAS.slice(0, 6).forEach(f => { // só o nome da própria forma: "MASTER DEB 0,00" não é o débito do dia
      if (f[0] === 'ifood' || typeof r.valores[f[0]] === 'number') return;
      const i = achar(f[1], ini);
      if (i >= 0) { const v = fechValores_(L[i]); if (v.length) r.valores[f[0]] = v[0]; }
    });
    r.lido = ['dinheiro', 'debito', 'credito', 'pix'].some(k => typeof r.valores[k] === 'number');
    if (r.lido && typeof r.valores.totalSistema === 'number') {
      const soma = ['dinheiro', 'debito', 'credito', 'pix', 'vale'].reduce((s, k) => s + (Number(r.valores[k]) || 0), 0) + (r.ifoodSistema || 0);
      r.confere = Math.abs(soma - r.valores.totalSistema) < 0.05;
    }
  } else if (tipo === 'getnet') {
    let modo = '', achou = false, titulo = false, dobrou = false; const tot = { credito: 0, debito: 0, vale: 0, pix: 0 };
    for (let i = 0; i < U.length; i++) {
      const u = U[i];
      if (/VOUCHER|REFEICAO|ALIMENTACAO|ALELO|SODEXO|PLUXEE|TICKET(?!\s*MEDIO)/.test(u) && !/SUB\s*TOTAL/.test(u)) modo = 'vale';
      else if (/^[^A-Z]*CREDITO\b/.test(u)) modo = 'credito'; // risco de caneta do lado vira "/CREDITO"
      else if (/^[^A-Z]*DEBITO\b/.test(u)) modo = 'debito';
      else if (/^\s*PIX\b/.test(u)) modo = 'pix';
      if (/VOUCHER|REFEICAO|ALIMENTACAO|SODEXO|PLUXEE|TICKET(?!\s*MEDIO)|^[^A-Z]*(CREDITO|DEBITO)\b|^\s*PIX\b/.test(u)) titulo = true;
      if (/SUB\s*TOTAL/.test(u) && modo) {
        let v = fechDepois_(L, i, true);
        // Sujeira ou linhas do outro papel no meio: segue até o próximo título.
        for (let k = i + 3; v === null && k < U.length && !U.slice(i + 1, k + 1).some(x => /^[^A-Z]*(CREDITO|DEBITO|SUB\s*TOTAL|TOTAL)\b|^\s*PIX\b/.test(x)); k++) { const x = fechValores_(L[k]); if (x.length) v = x[x.length - 1]; }
        if (v !== null) { tot[modo] += v; achou = true; if (!titulo) dobrou = true; titulo = false; }
      }
    }
    Object.keys(tot).forEach(k => tot[k] = Math.round(tot[k] * 100) / 100);
    r.valores = tot; r.lido = achou;
    const iG = achar(/TOTAL\s*GERAL/);
    if (iG >= 0) {
      r.valores.totalGeral = fechDepois_(L, iG, true);
      // Papel torto: o valor do total geral sai nas linhas de cima do nome.
      for (let k = iG - 1; r.valores.totalGeral === null && k >= Math.max(0, iG - 3); k--) { const x = fechValores_(L[k]); if (x.length) r.valores.totalGeral = x[x.length - 1]; }
      r.confere = Math.abs(tot.credito + tot.debito + tot.vale + tot.pix - r.valores.totalGeral) < 0.05;
    }
    if (dobrou) r.confere = false; // dois subtotais sem um título entre eles: o total geral fecha, mas crédito e débito podem estar trocados
    const iDe = achar(/\bDE\s*:/); r.data = fechData_(iDe >= 0 ? L[iDe] : L.join(' '));
  } else if (tipo === 'c6') {
    // O mesmo total sai em até 3 linhas ("Total", "Total:", "Total VENDA:"): vale o que mais se repete, e avisa se não baterem.
    const votos = {};
    for (let k = 0; k < U.length; k++) if (/^\s*TOTAL/.test(U[k])) { const v = fechDepois_(L, k, true); if (v !== null) votos[v] = (votos[v] || 0) + (/VENDA/.test(U[k]) ? 1.5 : 1); }
    const op = Object.keys(votos).sort((a, b) => votos[b] - votos[a]);
    if (op.length) { r.valores.pix = Number(op[0]); r.lido = true; r.confere = op.length === 1; }
    r.data = fechData_(L.join(' '));
    r.cartao = !junto && /CREDITO|DEBITO/.test(U.join(' ')); // C6 com venda de cartão: avisa para conferir
  } else if (tipo === 'ifood') {
    let i = -1; for (let k = U.length - 1; k >= 0; k--) if (/TOTAL\s*FATURADO/.test(U[k])) { i = k; break; }
    if (i >= 0) {
      let v = fechDepois_(L, i, true);
      if (v === null && i > 0) { const a = fechValores_(L[i - 1]); if (a.length) v = a[a.length - 1]; }
      r.valores.delivery = v; r.lido = v !== null;
    }
  }
  return r;
}

// ---------- Último fechamento (para conferir a abertura de hoje) ----------
// ultimo: o do dia mais novo, ou o do dia pedido (dia). fechados: dias que já têm caixa fechado (só pode um por dia).
function dadosFechamento_(dia) {
  const ss = planilha_(), sh = abaFech_(ss), semCaixa = semCaixa_(ss).map(x => x.d);
  if (!sh || sh.getLastRow() < 2) return { ok: true, ultimo: null, fechados: [], lacres: [], semCaixa: semCaixa };
  const vals = linhas_(sh, FECH_CAB.length), n = v => Number(v) || 0, de = x => diaFech_(ss, x);
  const quem = {}; vals.forEach(x => { quem[de(x)] = String(x[1]); });
  const fechados = Object.keys(quem).sort().slice(-90).map(d => ({ d: d, q: quem[d] }));
  const lacres = lacresUsados_(ss, vals).slice(-400);
  const maisNovo = antesDe => vals.reduce((a, x) => (!antesDe || de(x) < antesDe) && (!a || de(x) >= de(a)) ? x : a, null);
  const r = dia ? vals.filter(x => de(x) === dia).pop() : maisNovo();
  if (!r) return { ok: true, ultimo: null, fechados: fechados, lacres: lacres, semCaixa: semCaixa };
  const data = de(r), ant = maisNovo(data);
  // dados: tudo o que a tela precisa para corrigir o último fechamento (menos as fotos).
  return { ok: true, fechados: fechados, lacres: lacres, semCaixa: semCaixa, ultimo: { data: data, seguinte: n(r[24]), quem: r[1], id: String(r[FECH_ID]), antes: ant ? n(ant[24]) : 0,
    dados: { abertura: n(r[2]), contado: n(r[3]), acrescimos: n(r[4]), saidas: n(r[5]), justificativa: String(r[6]),
      sistema: { credito: n(r[8]), debito: n(r[9]), dinheiro: n(r[10]), pix: n(r[11]), vale: n(r[12]) },
      real: { credito: n(r[13]), debito: n(r[14]), dinheiro: n(r[15]), pix: n(r[16]), vale: n(r[17]) },
      delivery: n(r[21]), totalDia: n(r[22]), cedulasHoje: lerCedulas_(r[25]), cedulasAmanha: lerCedulas_(r[26]), obs: String(r[28]), lacre: lacreLimpo_(r[FECH_LACRE]), tickets: n(r[FECH_TICK]) } } };
}
const diaFech_ = (ss, r) => r[0] instanceof Date ? hoje_(ss, r[0]) : String(r[0]);
// "3× R$50, moedas R$ 4,50" → { 50: 3, moedas: '4,50' }
function lerCedulas_(t) {
  const o = {};
  String(t || '').replace(/(\d+)×\s*R\$(\d+)/g, (m, q, v) => { o[v] = Number(q); return m; });
  const mo = String(t || '').match(/moedas R\$ ([\d.,]+)/); if (mo) o.moedas = mo[1];
  return o;
}

// ---------- Caixa de dia anterior aberto ----------
// Dia sem caixa: exceção marcada pela Gestão ou Supervisora no fim da tela do fechamento, com motivo. O Rodrigo recebe e-mail e aviso no app.
const SC_ABA = 'Dias sem caixa', SC_CAB = ['Data', 'Quem marcou', 'Motivo', 'Quando'];
function semCaixa_(ss) {
  const sh = ss.getSheetByName(SC_ABA); if (!sh) return [];
  return linhas_(sh, SC_CAB.length).filter(r => r[0]).map(r => ({ d: diaFech_(ss, r), q: String(r[1]), m: String(r[2]), em: r[3] }));
}
// d = { token, data, motivo }
function lojaNaoAbriu_(d) {
  const p = pessoaDoToken_(d.token); if (!p || p.papel === 'Equipe') return semPin_();
  const ss = planilha_(), dia = String(d.data || ''), motivo = String(d.motivo || '').replace(/^[=+\-@\s]+/, '').replace(/\s+/g, ' ').trim().slice(0, 200);
  if (!ISO_.test(dia) || dia >= hoje_(ss)) return { ok: false, erro: 'Só dá para marcar um dia que já passou.' };
  if (motivo.length < 3) return { ok: false, erro: 'Escreva o motivo.' };
  if (semCaixa_(ss).some(x => x.d === dia)) return { ok: true, repetido: true };
  const sh = abaFech_(ss);
  if (sh && linhas_(sh, FECH_CAB.length).some(r => diaFech_(ss, r) === dia)) return { ok: false, erro: 'O caixa desse dia já foi fechado.' };
  aba_(ss, SC_ABA, SC_CAB).appendRow([dia, p.nome, motivo, new Date()]);
  const br = dia.split('-').reverse().join('/');
  try {
    MailApp.sendEmail(Session.getEffectiveUser().getEmail(), 'Loja não abriu em ' + br + ' (marcado por ' + p.nome + ')',
      p.nome + ' marcou no app que a loja não abriu em ' + br + '. Esse dia fica sem fechamento de caixa.\n\nMotivo: ' + motivo + '\n\nFoi engano? Abra o app em Fechamento de caixa, escolha a data ' + br + ' e feche o caixa normalmente.');
  } catch (e) { console.error(e); } // sem e-mail, o aviso no app continua
  return { ok: true };
}
// Dias que passaram sem caixa, a partir do primeiro fechado no app (dos últimos 90). Mesma conta de abertos() em js/fechamento.js.
function caixasAbertos_(ss) {
  const sh = abaFech_(ss); if (!sh || sh.getLastRow() < 2) return [];
  const fech = {}, r = [], hoje = hoje_(ss); linhas_(sh, FECH_CAB.length).forEach(x => { fech[diaFech_(ss, x)] = true; });
  const ini = Object.keys(fech).sort().slice(-90)[0]; semCaixa_(ss).forEach(x => { fech[x.d] = true; });
  for (const d = new Date(ini + 'T12:00:00Z'); d.toISOString().slice(0, 10) < hoje; d.setUTCDate(d.getUTCDate() + 1)) {
    const i = d.toISOString().slice(0, 10); if (!fech[i] && !naoAbre_(i)) r.push(i); // naoAbre_: Rotinas.gs
  }
  return r;
}
// Para todos: caixa que ficou aberto. O widget usa a mesma regra.
function avisosCaixaAberto_(ss) {
  const a = caixasAbertos_(ss).map(d => d.slice(8, 10) + '/' + d.slice(5, 7)); if (!a.length) return [];
  return [{ tipo: 'critico', icone: '$', titulo: a.length === 1 ? 'Caixa de ' + a[0] + ' aberto' : a.length + ' caixas abertos: ' + a.slice(0, 4).join(', ') + (a.length > 4 ? '…' : ''), sub: 'feche antes do caixa de hoje', ir: 'fechamento' }];
}
// Só Gestão: dia marcado como "não abriu", por 7 dias ou até "Estou ciente".
function avisosSemCaixa_(ss) {
  const lim = Date.now() - 7 * 864e5;
  return semCaixa_(ss).filter(x => x.em instanceof Date && x.em.getTime() >= lim).map(x => ({ icone: '$', titulo: 'A loja não abriu em ' + x.d.slice(8, 10) + '/' + x.d.slice(5, 7), sub: 'marcado por ' + x.q + ': ' + x.m, gestao: true, ciente: [ciChave_('caixa', ['não abriu', x.d])] }));
}

// ---------- Gravar ----------
function gravarFechamento_(id, d) {
  const ss = planilha_();
  const sh = abaFech_(ss, true), linhas = linhas_(sh, FECH_CAB.length);
  if (linhas.some(r => r[FECH_ID] === id || String(r[FECH_ID + 1]).indexOf('[' + id + ']') >= 0)) return { ok: true, repetido: true };
  // Correção: acha a linha pelo ID, ou pelo ID de um envio repetido que ficou anotado nela.
  const pos = d.corrige ? linhas.findIndex(r => r[FECH_ID] === d.corrige || String(r[FECH_ID + 1]).indexOf('[' + d.corrige + ']') >= 0) : -1;
  const mesmoDia = pos < 0 ? linhas.findIndex(r => diaFech_(ss, r) === String(d.data)) : -1;
  const pasta = pastaFechamentos_();
  const salvar = (dataUrl, nome) => {
    const partes = String(dataUrl || '').split(',');
    if (partes.length < 2) return '';
    const mime = (partes[0].match(/data:([^;]+)/) || [])[1] || 'image/jpeg';
    return pasta.createFile(Utilities.newBlob(Utilities.base64Decode(partes[1]), mime, nome)).getUrl();
  };
  // Um caixa por dia. O app já avisa antes; aqui chega só o que foi fechado sem internet ou em dois celulares. Não vira outra linha:
  // fica anotado na linha do dia, com a imagem, e a Gestão recebe o aviso.
  if (mesmoDia >= 0) {
    const v = linhas[mesmoDia], img = d.imagem ? salvar(d.imagem, d.data + ' Fechamento de caixa REPETIDO - ' + d.totalTexto + '.jpg') : '';
    const txt = 'fechado de novo por ' + d.quem + ' (total ' + (d.totalTexto || '') + '), não entrou';
    v[27] = [v[27], txt].filter(Boolean).join(' | ');
    v[FECH_ID + 1] = [v[FECH_ID + 1], Utilities.formatDate(new Date(), ss.getSpreadsheetTimeZone(), 'dd/MM/yyyy HH:mm') + ' ' + txt + (img ? '. Imagem: ' + img : '') + ' [' + id + ']'].filter(Boolean).join('\n');
    sh.getRange(mesmoDia + 2, 28).setValue(v[27]); sh.getRange(mesmoDia + 2, FECH_ID + 2).setValue(v[FECH_ID + 1]);
    return { ok: true, jaFechado: true };
  }
  const fotos = (d.fotos || []).map(f => f.tipo + ': ' + salvar(f.dataUrl, d.data + ' Fechamento ' + f.tipo + (d.corrige ? ' corrigido' : '') + '.jpg')).join('\n');
  const imagem = d.imagem ? salvar(d.imagem, d.data + ' Fechamento de caixa - ' + d.totalTexto + (d.corrige ? ' (corrigido)' : '') + '.jpg') : '';
  const s = d.sistema || {}, re = d.real || {}, n = v => Number(v) || 0;
  const ced = c => Object.keys(c || {}).filter(k => k === 'moedas' || n(c[k])).map(k => (k === 'moedas' ? 'moedas R$ ' + c[k] : c[k] + '× R$' + k)).join(', ');
  // O app já barra o lacre repetido; aqui chega o que foi fechado sem internet. Entra, com aviso para a Gestão. Correção de versão antiga do app não manda o lacre: fica o que estava.
  const lacre = d.lacre === undefined && pos >= 0 ? lacreLimpo_(linhas[pos][FECH_LACRE]) : lacreLimpo_(d.lacre);
  const rep = lacresUsados_(ss, linhas.filter((r, i) => i !== pos)).find(x => lacreIgual_(x.n, lacre));
  // O que o app não conferiu (envFalta) espera a conferência da Gestão, sem travar o caixa. Correção sem mexer no envelope não manda envFalta: fica como estava.
  const falta = (d.envFalta || []).concat(rep ? 'lacre ' + lacre + ' já registrado no caixa de ' + rep.d.slice(8, 10) + '/' + rep.d.slice(5, 7) : []).map(x => String(x).slice(0, 160));
  const conf = !(Number(d.envelope) > 0) ? '' : falta.length ? ENV_ESPERA + falta.join('; ') : d.envFalta || pos < 0 ? '' : String(linhas[pos][FECH_CONF]);
  const tickets = d.tickets === undefined && pos >= 0 ? linhas[pos][FECH_TICK] : Math.round(n(d.tickets)) || ''; // correção de versão antiga do app não manda
  const nova = [d.data, d.quem, n(d.abertura), n(d.contado), n(d.acrescimos), n(d.saidas), d.justificativa || '',
    n(d.refVendas), n(s.credito), n(s.debito), n(s.dinheiro), n(s.pix), n(s.vale),
    n(re.credito), n(re.debito), n(re.dinheiro), n(re.pix), n(re.vale), n(d.totalSistema), n(d.totalReal),
    n(d.diferenca), n(d.delivery), n(d.totalDia), n(d.envelope), n(d.seguinte),
    ced(d.cedulasHoje), ced(d.cedulasAmanha), (d.alertas || []).join(' | '), d.obs || '', fotos, imagem, id, '', lacre && "'" + lacre, conf, tickets]; // o ' guarda como texto: não perde os zeros da frente
  // Correção: atualiza a mesma linha e deixa escrito quem corrigiu, o motivo e o que mudou (antes → depois).
  if (pos >= 0) {
    const v = linhas[pos], br = x => n(x).toFixed(2).replace('.', ','), mudou = [];
    for (let k = 2; k <= 24; k++) if (k !== 6 && Math.abs(n(v[k]) - n(nova[k])) > 0.004) mudou.push(FECH_CAB[k] + ' ' + br(v[k]) + ' → ' + br(nova[k]));
    if (lacreLimpo_(v[FECH_LACRE]) !== lacre) mudou.push('Lacre ' + (lacreLimpo_(v[FECH_LACRE]) || 'sem número') + ' → ' + (lacre || 'sem número'));
    if (n(v[FECH_TICK]) !== n(tickets)) mudou.push('Tickets ' + n(v[FECH_TICK]) + ' → ' + n(tickets));
    nova[1] = v[1]; nova[FECH_ID] = v[FECH_ID];
    // Os alertas são refeitos com os valores corrigidos. Correção do próprio Rodrigo não vira aviso para ele (fica na coluna Correções).
    // A abertura diferente do primeiro envio continua registrada, mesmo se a correção for feita em outro celular.
    const abAntes = (d.alertas || []).some(a => /^abertura no Degust/.test(a)) ? [] : String(v[27]).split(' | ').filter(a => /^abertura no Degust/.test(a));
    nova[27] = (d.alertas || []).concat(abAntes, d.dono ? [] : ['corrigido por ' + d.quem + ': ' + (d.motivo || '')]).join(' | ');
    nova[29] = [v[29], fotos].filter(Boolean).join('\n');
    nova[30] = imagem || v[30];
    nova[FECH_ID + 1] = [v[FECH_ID + 1], Utilities.formatDate(new Date(), ss.getSpreadsheetTimeZone(), 'dd/MM/yyyy HH:mm') + ' ' + d.quem + ' – ' + (d.motivo || '') +
      '. Mudou: ' + (mudou.join('; ') || 'nenhum valor') + (v[30] ? '. Imagem antiga: ' + v[30] : '') + ' [' + id + ']'].filter(Boolean).join('\n');
    sh.getRange(pos + 2, 1, 1, nova.length).setValues([nova]);
  } else sh.appendRow(nova);
  if (falta.length) emailEnvelope_(d, nova);
  return { ok: true, imagem: imagem };
}

function pastaFechamentos_() {
  const ps = DriveApp.getFoldersByName('02 - Entrada');
  const entrada = ps.hasNext() ? ps.next() : DriveApp.getRootFolder();
  const sub = entrada.getFoldersByName('Fechamentos de caixa');
  return sub.hasNext() ? sub.next() : entrada.createFolder('Fechamentos de caixa');
}

// ---------- Aviso para a Gestão: fechamento com diferença ou alerta (últimos 2 dias) ----------
function avisosFechamento_(ss) {
  const sh = abaFech_(ss);
  if (!sh || sh.getLastRow() < 2) return [];
  const ini = Math.max(2, sh.getLastRow() - 3);
  const linhas = sh.getRange(ini, 1, sh.getLastRow() - ini + 1, FECH_CAB.length).getValues();
  const limite = hoje_(ss, new Date(Date.now() - 2 * 864e5));
  return linhas.filter(r => {
    const data = r[0] instanceof Date ? hoje_(ss, r[0]) : String(r[0]);
    return data >= limite && String(r[27]).trim();
  }).map(r => {
    const data = r[0] instanceof Date ? hoje_(ss, r[0]) : String(r[0]);
    const al = String(r[27]).split(' | '), corr = al.find(a => /^corrigido por/.test(a)), outros = al.filter(a => a !== corr);
    return { icone: '$', titulo: 'Caixa ' + data.slice(8, 10) + '/' + data.slice(5, 7) + (String(r[FECH_ID + 1]) && outros.length ? ' (já corrigido)' : '') + ': ' + (outros[0] || corr), sub: 'fechado por ' + r[1] + (corr && outros.length ? ' • ' + corr : ''), ir: 'historico', gestao: true, ciente: [ciChave_('caixa', [data, r[27]])] };
  });
}
