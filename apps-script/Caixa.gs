/**
 * Financeiro › Fluxo de caixa (só a Gestão, com PIN). Quem calcula é a planilha "Gestão do mês" (aba Caixa): o app só mostra, para os números serem os mesmos.
 * O que o app leva para ela:
 *  - Regras: o saldo (C6 + Santander) lido pelo robô ou, se ele parar, digitado, o dia dele e a reserva da Stone, que fica fora da conta.
 *  - Contas: as contas a pagar do app e as da aba "Contas fixas", com "app" na coluna Origem. Linha sem "app" foi escrita à mão e não é tocada.
 *    Em aberto e vencida (ou sem vencimento) = conta como se fosse paga no próximo dia da previsão. Paga depois do saldo = sai no dia do pagamento. Paga até o dia do saldo = já saiu dele.
 *  - Contas fixas: conta, dia, valor previsto e o nome dela na aba "Contas à Pagar" da franquia (mais de um: separar com ;). Sem esse nome (salários, vale-transporte), vale o dia previsto.
 * As linhas da aba Contas são trocadas no lugar, nunca apagadas: apagar encolheria as fórmulas da aba Caixa.
 */
const CX_DIAS = 30, CX_VELHO = 25, CX_COLS = 6; // CX_VELHO: com um saldo mais antigo que isso, não mostra a previsão

function cxSaldo_(g) {
  const R = gsRegras_(g), res = R('Reserva da Stone');
  return { v: rsCent_(Number(R('Saldo em conta').v) || 0), dia: gsIso_(g, R('Data do saldo').v), minimo: rsCent_(Number(R('Dinheiro mínimo').v) || 0), reserva: rsCent_(Number(res.v) || 0), reservaDia: gsIso_(g, R('Data da reserva').v) };
}

// [{ d, n, v, s }] do dia seguinte ao saldo até 30 dias à frente.
function cxContas_(g, hoje, saldoDia) {
  const lanc = SpreadsheetApp.openById(LANC_ID), base = saldoDia < hoje ? hoje : vdDia_(hoje, 1), fim = vdDia_(hoje, CX_DIAS), l = [];
  const aberta = (n, v, venc) => { const d = venc > base ? venc : base; if (v > 0 && d <= fim) l.push({ d: d, n: n, v: rsCent_(v), s: !venc ? 'Sem vencimento' : venc < hoje ? 'Vencida' : '' }); };
  const paga = (n, v, dia) => { if (v > 0 && dia > saldoDia) l.push({ d: dia, n: n, v: rsCent_(v), s: 'Paga' }); };
  contas_(lanc, lanc.getSheetByName('Contas à Pagar')).forEach(c => {
    const n = c.oque.split(/ \| |: /)[0].slice(0, 100); if (c.temPgto) paga(n, c.valor, c.pago); else aberta(n, c.valor, c.venc);
  });
  const doApp = fixas_(lanc, hoje, CX_DIAS).todas, usadas = {}, sh = g.getSheetByName('Contas fixas'), livre = gsLivre_(sh, 4);
  (livre > 4 ? sh.getRange(4, 1, livre - 4, 4).getValues() : []).forEach(r => {
    const n = String(r[0]).trim(), dia = Number(r[1]), v = Number(r[2]) || 0, nomes = String(r[3]).split(';').map(fxNome_).filter(Boolean); if (!n || !(dia >= 1 && dia <= 31)) return;
    nomes.forEach(k => { usadas[k] = true; });
    for (let m = FX_INICIO; m <= fim.slice(0, 7); m = fxMes_(m, 1)) {
      const venc = fxVenc_(m, dia);
      if (!nomes.length) { if (venc > saldoDia && venc <= fim) l.push({ d: venc, n: n, v: rsCent_(v), s: '' }); continue; }
      const pg = doApp.filter(c => c.pago && c.mes === m && nomes.indexOf(c.oque) >= 0); pg.forEach(c => paga(nomes.length > 1 ? c.oque : n, c.valor || v, c.pago));
      if (pg.length < nomes.length) aberta(n, v - pg.reduce((s, c) => s + c.valor, 0), venc);
    }
  });
  doApp.filter(c => !usadas[c.oque]).forEach(c => { if (c.pago) paga(c.oque, c.valor, c.pago); else aberta(c.oque, c.valor, c.venc); }); // fixa que ainda não está na aba Contas fixas
  return l.sort((a, b) => a.d.localeCompare(b.d) || b.v - a.v);
}

function cxGravar_(g, l) {
  const sh = g.getSheetByName('Contas'), livre = gsLivre_(sh, 4), tem = livre > 4 ? sh.getRange(4, 1, livre - 4, CX_COLS).getValues() : [];
  const lugares = []; tem.forEach((r, i) => { if (r[4] === GS_APP || (r[0] === '' && !r[1])) lugares.push(i); });
  while (lugares.length < l.length) lugares.push(lugares.length && lugares[lugares.length - 1] >= tem.length ? lugares[lugares.length - 1] + 1 : tem.length);
  const novo = lugares.map((i, k) => ({ i: i, c: l[k] })), chave = c => c ? [c.d, c.n, Math.round(c.v * 100), c.s].join('|') : '';
  const muda = novo.filter(x => { const r = tem[x.i]; return chave(x.c) !== (r && r[1] ? chave({ d: gsIso_(g, r[0]), n: String(r[1]), v: Number(r[2]) || 0, s: String(r[5]) }) : ''); });
  // Linhas seguidas são gravadas de uma vez.
  for (let a = 0; a < muda.length;) {
    let b = a + 1; while (b < muda.length && muda[b].i === muda[b - 1].i + 1) b++;
    sh.getRange(muda[a].i + 4, 1, b - a, CX_COLS).setValues(muda.slice(a, b).map(x => x.c ? [dataLanc_(g, x.c.d), x.c.n, x.c.v, '', GS_APP, x.c.s] : ['', '', '', '', '', '']));
    a = b;
  }
}

function dadosCaixa_() {
  const hoje = hoje_(planilha_()), g = SpreadsheetApp.openById(GS_ID), s = cxSaldo_(g), r = { ok: true, hoje: hoje, saldo: s, dias: [], contas: [], contasErro: false };
  if (!s.dia || s.dia < vdDia_(hoje, -CX_VELHO)) return Object.assign(r, { velho: true }); // saldo antigo demais: só pede um novo
  try { cxGravar_(g, cxContas_(g, hoje, s.dia)); } catch (e) { console.error(e); r.contasErro = true; }
  SpreadsheetApp.flush();
  const num = n => { if (typeof n !== 'number') throw new Error('Gestão do mês com erro de cálculo'); return rsCent_(n); };
  r.dias = g.getSheetByName('Caixa').getRange('A5:F64').getValues().map(l => ({ l: l, d: gsIso_(g, l[0]) })).filter(x => x.d >= hoje).map(x => ({ d: x.d, entra: num(x.l[2]), contas: num(x.l[3]), compras: num(x.l[4]), saldo: num(x.l[5]) }));
  if (!r.dias.length) throw new Error('A aba Caixa da Gestão do mês está sem dias');
  const sh = g.getSheetByName('Contas'), n = gsLivre_(sh, 4) - 4;
  if (n > 0) r.contas = sh.getRange(4, 1, n, CX_COLS).getValues().map(l => ({ d: gsIso_(g, l[0]), n: String(l[1]), v: Number(l[2]) || 0, s: String(l[5]) })).filter(c => c.d >= hoje && c.v);
  const pn = g.getSheetByName('Painel').getRange('A4:B30').getValues(), painel = nome => num((pn.find(l => normal_(l[0]).indexOf(normal_(nome)) === 0) || [])[1]);
  r.menor = painel('Menor saldo'); r.prolabore = painel('Pró-labore'); r.resultado = painel('Resultado previsto');
  return r;
}

// d = { token, dia, c6, santander } quando o robô para, ou { token, reserva }. Os dois juntos também valem (versão antiga do app). Devolve a previsão já refeita.
function caixaSaldo_(d) {
  const eu = ehDonoToken_(d.token); if (!eu) return semPin_();
  const ss = planilha_(), hoje = hoje_(ss), certo = v => typeof v === 'number' && Math.abs(v) < 1e7;
  const temSaldo = d.dia !== undefined, temRes = d.reserva !== undefined;
  if (!temSaldo && !temRes || temSaldo && !(certo(d.c6) && certo(d.santander)) || temRes && !(certo(d.reserva) && d.reserva >= 0)) return { ok: false, erro: 'Confira os valores.' };
  if (temSaldo && (!ISO_.test(d.dia || '') || d.dia > hoje || d.dia < vdDia_(hoje, -CX_VELHO))) return { ok: false, erro: 'Confira o dia do saldo.' };
  const g = SpreadsheetApp.openById(GS_ID), R = gsRegras_(g), sh = g.getSheetByName('Regras'), por = (nome, v, nota) => { const c = R(nome); sh.getRange(c.lin, 2).setValue(v); if (nota) sh.getRange(c.lin, 3).setValue(nota); };
  const br = v => rsCent_(v).toFixed(2).replace('.', ','), quando = 'por ' + eu.nome + ' em ' + Utilities.formatDate(new Date(), ss.getSpreadsheetTimeZone(), 'dd/MM/yyyy HH:mm');
  if (temSaldo) {
    por('Saldo em conta', rsCent_(d.c6 + d.santander), 'C6 ' + br(d.c6) + ' + Santander ' + br(d.santander) + '. Digitado no app ' + quando + '. A reserva da Stone não entra.');
    por('Data do saldo', dataLanc_(g, d.dia));
  }
  // Só a reserva: a data muda mesmo com o valor igual, porque foi conferida hoje.
  if (temRes && (!temSaldo || Math.abs(rsCent_(d.reserva) - (Number(R('Reserva da Stone').v) || 0)) > 0.005)) { por('Reserva da Stone', rsCent_(d.reserva), 'Digitada no app ' + quando + '. Emergência: fica fora do saldo.'); por('Data da reserva', dataLanc_(g, temSaldo ? d.dia : hoje)); }
  SpreadsheetApp.flush();
  return dadosCaixa_();
}

// Saldo do fim de um dia lido pelo robô do computador do dono (Robo.gs, fonte 'saldos', em centavos). Só anda para a frente: o digitado no mesmo dia ou depois vale mais.
const cxCerto_ = d => !!d && typeof d.dia === 'string' && ISO_.test(d.dia) && [d.c6, d.santander].every(v => Number.isInteger(v) && Math.abs(v) < 1e9);
function cxRobo_(d, hoje, gravar) {
  if (d.dia >= hoje || d.dia < vdDia_(hoje, -5)) return { ok: false, motivo: 'dia' };
  const g = SpreadsheetApp.openById(GS_ID), R = gsRegras_(g), sh = g.getSheetByName('Regras'), s = R('Saldo em conta'), dia = R('Data do saldo'), antes = gsIso_(g, dia.v), novo = antes < d.dia;
  if (gravar && novo) {
    const br = v => (v / 100).toFixed(2).replace('.', ',');
    sh.getRange(s.lin, 2, 1, 2).setValues([[(d.c6 + d.santander) / 100, 'C6 ' + br(d.c6) + ' + Santander ' + br(d.santander) + '. Lido nos bancos pelo robô. A reserva da Stone não entra.']]);
    sh.getRange(dia.lin, 2).setValue(dataLanc_(g, d.dia));
  }
  return { ok: true, novo: novo, antes: antes };
}

// Valor de conta fixa mudado em Contas a pagar: vale também na previsão. Linha com fórmula (impostos pela venda) ou que junta duas contas fica como está.
function cxValorFixa_(nome, v) {
  const sh = SpreadsheetApp.openById(GS_ID).getSheetByName('Contas fixas'), livre = gsLivre_(sh, 4); if (livre <= 4) return;
  const i = sh.getRange(4, 4, livre - 4, 1).getValues().findIndex(r => fxNome_(r[0]) === nome); if (i < 0) return;
  const c = sh.getRange(i + 4, 3); if (!c.getFormula()) c.setValue(v);
}
