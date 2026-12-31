/**
 * Pagamentos que saíram do C6 (robô do computador do dono, integrations/santander, -De c6) comparados com Contas a pagar.
 * Fica na aba "Pagamentos C6" de "Lançamentos pendentes". NÃO dá baixa em nada: só mostra a conta que parece ser aquela.
 * Pessoa física (salário, diária, sócio) vem sem nome e não é procurada. Dinheiro para a própria empresa nem chega aqui.
 */
const PC_ABA = 'Pagamentos C6', PC_CAB = ['DIA', 'FAVORECIDO', 'VALOR', 'TIPO', 'SITUAÇÃO', 'CONTA', 'CÓDIGO'], PC_PERTO = 10; // dias entre o pagamento e o vencimento

function pcCerto_(d) {
  return !!d && Array.isArray(d.saidas) && d.saidas.length <= RB_MAX && d.saidas.every(x => x && typeof x.d === 'string' && ISO_.test(x.d) && Number.isInteger(x.v) && x.v > 0 && x.v < 1e8 &&
    /^[0-9a-f]{16}$/.test(x.id) && ['PIX', 'BOLETO', 'OUTRO'].indexOf(x.tipo) >= 0 && typeof x.pf === 'boolean' && typeof x.nome === 'string' && x.nome.length <= 120);
}

// Boleto: o extrato só traz o banco que emitiu, nunca o fornecedor; vale o valor e a data.
// Devolve [situação, conta]. contas = [{ oque, valor, venc, pago }]
function pcAchar_(s, contas) {
  if (s.pf) return ['Pessoa física', ''];
  const dist = c => { const r = c.pago || c.venc; return r ? Math.abs(Date.parse(r) - Date.parse(s.d)) / 864e5 : PC_PERTO; };
  const comuns = ['ltda', 'comercio', 'distribuidora', 'servicos', 'industria', 'alimentos', 'nota', 'boleto', 'para', 'enviado'];
  const pal = t => normal_(t).split(' ').filter(w => (w.length > 3 || w === 'rr') && comuns.indexOf(w) < 0), meu = pal(s.nome), nomeOk = c => s.tipo === 'BOLETO' || pal(c.oque).some(w => meu.indexOf(w) >= 0);
  const perto = contas.filter(c => dist(c) <= PC_PERTO).sort((a, b) => dist(a) - dist(b)), v = s.v / 100, igual = (a, b) => Math.abs(a - b) < 0.005;
  const l = perto.filter(c => igual(c.valor, v)), certas = l.filter(nomeOk), curto = c => c.oque.slice(0, 80);
  if (certas.length) { // a baixada no mesmo dia vale mais; várias em aberto: a pessoa escolhe
    const paga = certas.find(c => c.pago === s.d); if (paga) return ['Já baixada', curto(paga)];
    const abertas = certas.filter(c => !c.pago);
    if (abertas.length) return abertas.length > 1 ? ['Escolher', abertas.map(curto).join(' OU ')] : ['Dar baixa?', curto(abertas[0])];
    return ['Já baixada em outro dia', curto(certas[0])];
  }
  if (l.length) return ['Mesmo valor, outro nome', l.slice(0, 3).map(curto).join(' OU ')];
  const f = s.tipo === 'BOLETO' ? [] : perto.filter(nomeOk);
  for (let i = 0; i < f.length; i++) for (let j = i + 1; j < f.length; j++) if (igual(f[i].valor + f[j].valor, v)) return [f[i].pago === s.d && f[j].pago === s.d ? 'Já baixada (duas contas)' : 'Soma de duas contas?', curto(f[i]) + ' + ' + curto(f[j])];
  return ['Não achei a conta', ''];
}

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
