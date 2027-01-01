/**
 * Pagamentos que saíram do C6 (robô do computador do dono, integrations/santander, -De c6) comparados com Contas a pagar.
 * Fica na aba "Pagamentos C6" de "Lançamentos pendentes". NÃO dá baixa em nada sozinho: o app mostra a conta que parece ser aquela e a Gestão confirma com um toque.
 * Pessoa física (salário, diária, sócio) vem sem nome e não é procurada. Dinheiro para a própria empresa nem chega aqui.
 */
const PC_ABA = 'Pagamentos C6', PC_CAB = ['DIA', 'FAVORECIDO', 'VALOR', 'TIPO', 'SITUAÇÃO', 'CONTA', 'CÓDIGO'], PC_PERTO = 10; // dias entre o pagamento e o vencimento

function pcCerto_(d) {
  return !!d && Array.isArray(d.saidas) && d.saidas.length <= RB_MAX && d.saidas.every(x => x && typeof x.d === 'string' && ISO_.test(x.d) && Number.isInteger(x.v) && x.v > 0 && x.v < 1e8 &&
    /^[0-9a-f]{16}$/.test(x.id) && ['PIX', 'BOLETO', 'OUTRO'].indexOf(x.tipo) >= 0 && typeof x.pf === 'boolean' && typeof x.nome === 'string' && x.nome.length <= 120);
}

// Boleto: o extrato só traz o banco que emitiu, nunca o fornecedor; vale o valor e a data.
// Devolve [situação, contas achadas]. contas = [{ oque, valor, venc, pago }]
function pcLigar_(s, contas) {
  if (s.pf) return ['Pessoa física', []];
  const dist = c => { const r = c.pago || c.venc; return r ? Math.abs(Date.parse(r) - Date.parse(s.d)) / 864e5 : PC_PERTO; };
  const comuns = ['ltda', 'comercio', 'distribuidora', 'servicos', 'industria', 'alimentos', 'nota', 'boleto', 'para', 'enviado'];
  const pal = t => normal_(t).split(' ').filter(w => (w.length > 3 || w === 'rr') && comuns.indexOf(w) < 0), meu = pal(s.nome), nomeOk = c => s.tipo === 'BOLETO' || pal(c.oque).some(w => meu.indexOf(w) >= 0);
  const perto = contas.filter(c => dist(c) <= PC_PERTO).sort((a, b) => dist(a) - dist(b)), v = s.v / 100, igual = (a, b) => Math.abs(a - b) < 0.005;
  const l = perto.filter(c => igual(c.valor, v)), certas = l.filter(nomeOk);
  if (certas.length) { // a baixada no mesmo dia vale mais; várias em aberto: a pessoa escolhe
    const paga = certas.find(c => c.pago === s.d); if (paga) return ['Já baixada', [paga]];
    const abertas = certas.filter(c => !c.pago);
    if (abertas.length) return [abertas.length > 1 ? 'Escolher' : 'Dar baixa?', abertas];
    return ['Já baixada em outro dia', [certas[0]]];
  }
  if (l.length) return ['Mesmo valor, outro nome', l.slice(0, 3)];
  const f = s.tipo === 'BOLETO' ? [] : perto.filter(nomeOk);
  for (let i = 0; i < f.length; i++) for (let j = i + 1; j < f.length; j++) if (igual(f[i].valor + f[j].valor, v)) return [f[i].pago === s.d && f[j].pago === s.d ? 'Já baixada (duas contas)' : 'Soma de duas contas?', [f[i], f[j]]];
  return ['Não achei a conta', []];
}
// Para a planilha: a situação e o nome das contas.
function pcAchar_(s, contas) { const a = pcLigar_(s, contas); return [a[0], a[1].map(c => c.oque.slice(0, 80)).join(/duas contas/.test(a[0]) ? ' + ' : ' OU ')]; }

function pcReceber_(lista, hoje, gravar) {
  const x = abaContas_(), fx = fixas_(x.lanc, hoje), contas = contas_(x.lanc, x.cp).map(c => ({ oque: c.oque, valor: c.valor, venc: c.venc, pago: c.pago })).concat(fx.abertas, fx.pagas);
  const sh = gravar ? aba_(x.lanc, PC_ABA, PC_CAB) : x.lanc.getSheetByName(PC_ABA), ja = {}; if (sh) linhas_(sh, PC_CAB.length).forEach((r, i) => { ja[r[6]] = i + 2; });
  const out = { ok: true, novos: 0, repetidos: 0, linhas: [] }, novas = [];
  lista.slice().sort((a, b) => a.d.localeCompare(b.d)).forEach(s => {
    if (ja[s.id] === -1) return; // o mesmo pagamento duas vezes no envio
    const a = pcAchar_(s, contas); out.linhas.push({ d: s.d, v: s.v / 100, situacao: a[0], conta: a[1] });
    if (ja[s.id]) { out.repetidos++; if (gravar) sh.getRange(ja[s.id], 5, 1, 2).setValues([a]); return; }
    ja[s.id] = -1; out.novos++;
    novas.push([dataLanc_(x.lanc, s.d), s.pf ? 'Pessoa física' : s.nome.replace(/^[=+\-@\s]+/, ''), s.v / 100, s.tipo, a[0], a[1], s.id]);
  });
  if (gravar && novas.length) {
    const l = sh.getLastRow() + 1; if (l + novas.length - 1 > sh.getMaxRows()) sh.insertRowsAfter(sh.getMaxRows(), novas.length + 100);
    sh.getRange(l, 7, novas.length, 1).setNumberFormat('@'); sh.getRange(l, 1, novas.length, PC_CAB.length).setValues(novas);
    sh.getRange(l, 1, novas.length, 1).setNumberFormat('dd/MM/yyyy'); sh.getRange(l, 3, novas.length, 1).setNumberFormat('#,##0.00');
  }
  return out;
}

/* ---------- Contas a pagar: "Saiu do C6, confirme" (escolha de 01/01: um toque, nunca sozinho) ---------- */
// A conta é procurada de novo a cada leitura, porque pode ter sido lançada depois do pagamento. Coluna H da aba: contas que a pessoa disse que não são daquele pagamento.
const PC_DIAS = 35, PC_COLS = 8;
function pcLinhas_(lanc) {
  const sh = lanc.getSheetByName(PC_ABA), tz = lanc.getSpreadsheetTimeZone(); if (!sh) return [];
  return linhas_(sh, PC_COLS).map((r, i) => ({ lin: i + 2, d: r[0] instanceof Date ? Utilities.formatDate(r[0], tz, 'yyyy-MM-dd') : '', nome: String(r[1]), v: Math.round((Number(r[2]) || 0) * 100), tipo: String(r[3]), pf: r[1] === 'Pessoa física', cod: String(r[6]), nao: String(r[7] || '').split('\n').filter(Boolean) })).filter(p => p.d && p.v > 0 && p.cod);
}
// contas = [{ chave, oque, valor, venc, pago }]. Devolve [{ cod, d, v, tipo, escolher, contas: [chave] }]. Conta já ligada a um pagamento não serve para outro.
function pcSugestoes_(lanc, hoje, contas) {
  const usadas = {}, out = [], achar = p => pcLigar_(p, contas.filter(c => !usadas[c.chave] && p.nao.indexOf(c.chave) < 0));
  const l = pcLinhas_(lanc).filter(p => !p.pf && p.d <= hoje && p.d >= vdDia_(hoje, -PC_DIAS)).sort((a, b) => a.d.localeCompare(b.d)), usa = a => a[1].forEach(c => { usadas[c.chave] = true; });
  const resto = l.filter(p => { const a = achar(p), ja = a[0].indexOf('Já baixada') === 0; if (ja) usa(a); return !ja; }); // primeiro as que já têm baixa
  resto.forEach(p => {
    const a = achar(p), escolher = a[0] === 'Escolher'; if (!escolher && a[0] !== 'Dar baixa?' && a[0] !== 'Soma de duas contas?' || a[1].some(c => c.pago)) return;
    if (!escolher) usa(a);
    out.push({ cod: p.cod, d: p.d, v: p.v / 100, tipo: p.tipo, escolher: escolher, contas: a[1].map(c => c.chave) });
  });
  return out;
}
// d = { op: 'c6sim' | 'c6nao', cod, chaves }. Devolve null quando deu certo. Quem pode já foi conferido em contaPagar_.
function pcResposta_(x, d, eu, hoje, agora) {
  const sumiu = { ok: false, mudou: true, erro: 'Essa conta mudou na planilha. Atualizei a lista: tente de novo.' }, p = pcLinhas_(x.lanc).find(k => k.cod === d.cod), chaves = Array.isArray(d.chaves) ? d.chaves.map(String) : [];
  if (!p || !chaves.length) return sumiu;
  if (d.op === 'c6nao') { x.lanc.getSheetByName(PC_ABA).getRange(p.lin, PC_COLS).setValue(p.nao.concat(chaves.filter(k => p.nao.indexOf(k) < 0)).join('\n')); return null; }
  const todas = contas_(x.lanc, x.cp), fixas = chaves.filter(k => k.indexOf('fixa|') === 0), l = chaves.filter(k => k.indexOf('fixa|') !== 0).map(k => todas.find(c => c.chave === k));
  const abertas = fixas.length ? fixas_(x.lanc, hoje).abertas : [];
  if (l.some(c => !c || c.temPgto) || fixas.some(k => !abertas.some(c => c.chave === k))) return sumiu;
  for (const k of fixas) { const r = fixaAcao_({ op: 'pago', chave: k, data: p.d }, eu, x.lanc, hoje, agora); if (r) return r; }
  return l.length ? pagarContas_(x, l, { data: p.d }, l[0].oque, 'Saiu do C6, confirmado no app por ' + eu.nome + ' em ' + agora) : null;
}
