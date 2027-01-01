/**
 * Planilha "Gestão do mês – meu Crepe": a BASE da gestão (DRE por competência, CMV real pelas contagens e caixa). O app e o widget mostram o que ela calcula.
 * Aqui o app leva para ela, sozinho, o que já foi lançado em outro lugar. Nenhum valor do negócio fica no código (o repositório é público).
 *  - Vendas: um dia por linha, do 1º dia do mês da planilha em diante (fechamento de caixa do app ou Movimentações da cópia da franquia).
 *    Coluna M (Origem) = "app": linha que o app criou. Caixa excluído = a linha dele sai; as sem "app" nunca são apagadas.
 *  - Compras: uma linha por item, pela data da nota. Só mexe nas linhas com "app" na coluna Origem; as lançadas à mão ficam como estão.
 *    A categoria não é trocada depois: corrigiu na planilha, fica corrigido.
 *  - Estoque: cada contagem nova vira uma coluna no dia seguinte, e as datas da aba Regras andam junto.
 *  - Regras: metas e taxas iguais às de Ajustes. Comparação: o que foi pago no mês.
 *  - Contas e saldo do banco: Caixa.gs. Conciliação e Extratos: Conciliacao.gs.
 * Custos, Contas fixas e o mês (Regras) são acertados no fechamento.
 */
const GS_ID = '1Ui7kbS8aNVQDwkAy8V61WlotzT_YbaBAKirG1Pg976o', GS_APP = 'app', GS_V_ORIGEM = 13;
const GS_CONTAGEM_DESDE = '2026-12-21'; // as contagens de antes foram conferidas à mão
const GS_COMPARA = { 'IMPOSTOS': 'Simples Nacional', 'TAXA DE ROYALTIES': 'Royalties e publicidade', 'SALÁRIOS': 'Pessoal', 'DIÁRIAS': 'Pessoal', 'ENCARGOS TRABALHISTAS': 'Pessoal', 'INCENTIVOS EQUIPE': 'Pessoal', 'TRABALHISTA VARIÁVEL': 'Pessoal',
  'ALUGUEL': 'Ocupação', 'ENERGIA ELÉTRICA': 'Ocupação', 'TAXA DE PUBLICIDADE': 'Ocupação', 'CONTADOR': 'Administrativo e marketing', 'INTERNET E TELEFONE': 'Administrativo e marketing', 'SISTEMA PDV': 'Administrativo e marketing' };

const gsIso_ = (g, v) => v instanceof Date ? Utilities.formatDate(v, g.getSpreadsheetTimeZone(), 'yyyy-MM-dd') : '';
const gsFimMes_ = mes => vdDia_(vdDia_(mes + '-01', 31).slice(0, 7) + '-01', -1);
// Regras pelo nome da linha: { 'mes do dre primeiro dia': { lin, v } }
function gsRegras_(g) {
  const m = {}; g.getSheetByName('Regras').getRange('A4:B60').getValues().forEach((r, i) => { if (r[0]) m[normal_(r[0])] = { lin: i + 4, v: r[1] }; });
  return nome => { const k = Object.keys(m).find(x => x.indexOf(normal_(nome)) === 0); if (!k) throw new Error('Regra não encontrada: ' + nome); return m[k]; };
}
// Primeira linha livre, pela coluna A (as fórmulas e formatos podem ir além).
function gsLivre_(sh, desde) { const u = sh.getLastRow(); if (u < desde) return desde; const a = sh.getRange(desde, 1, u - desde + 1, 1).getValues(); let n = a.length; while (n && a[n - 1][0] === '') n--; return desde + n; }

// x = { ss, hoje, de (1º dia lido em vendas), cad, fr, vendas, compras, taxas, atualizar }. Devolve o que a planilha calcula, ou null se não der para ler.
function gestao_(x) {
  try {
    const g = SpreadsheetApp.openById(GS_ID), mes = gsIso_(g, gsRegras_(g)('Mês do DRE').v).slice(0, 7); if (!mes) throw new Error('Falta o mês na aba Regras');
    if (x.atualizar) {
      const lock = LockService.getUserLock(); // outra trava: a dos envios (getScriptLock) não pode esperar por isto
      if (lock.tryLock(3000)) try {
        [gsVendas_, gsCompras_, gsEstoque_, gsRegrasIguais_, gsPago_].forEach(f => { try { f(g, x, mes); } catch (e) { console.error(f.name + ': ' + e); } }); // uma parte com erro não impede as outras
        SpreadsheetApp.flush();
      } finally { lock.releaseLock(); }
    }
    return gsLer_(g, mes);
  } catch (e) { console.error(e); return null; }
}

/* ---------- Leva os dados ---------- */
function gsVendas_(g, x, mes) {
  const sh = g.getSheetByName('Vendas'), ini = mes + '-01', livre = gsLivre_(sh, 4), por = {};
  const atual = livre > 4 ? sh.getRange(4, 1, livre - 4, GS_V_ORIGEM).getValues() : []; atual.forEach((r, i) => { const d = gsIso_(g, r[0]); if (d) por[d] = { lin: i + 4, r: r }; });
  let nova = livre;
  // Origem com "não trocar": o fechamento desse dia no app é teste e vale o que está na planilha. O verdadeiro entra depois, tirando a marca.
  x.vendas.filter(v => v.d >= ini && vdTotal_(v) > 0 && !(por[v.d] && /não trocar/i.test(String(por[v.d].r[GS_V_ORIGEM - 1])))).forEach(v => {
    const t = x.fr && x.fr.mes[v.d.slice(0, 7)] ? x.fr.mes[v.d.slice(0, 7)].tx[v.d] : null, q = k => rsCent_(v[k] || 0);
    const deb = rsCent_(q('deb') + q('vale')), cair = t || { t: 0, cred: q('cred'), deb: deb, ifood: q('ifood') };
    const b = [rsCent_(q('din') + q('outras')), q('pix'), q('cred'), deb, q('ifood')], c = [cair.t, cair.cred || 0, cair.deb || 0, cair.ifood || 0], ja = por[v.d];
    const igual = (l, de) => l.every((n, i) => Math.abs((Number(ja.r[de + i]) || 0) - n) < 0.005);
    const lin = ja ? ja.lin : nova++;
    if (!ja) {
      sh.getRange(lin - 1, 1, 1, 12).copyTo(sh.getRange(lin, 1, 1, 12), SpreadsheetApp.CopyPasteType.PASTE_FORMAT, false);
      sh.getRange(lin, 1).setValue(dataLanc_(g, v.d)); sh.getRange(lin, GS_V_ORIGEM).setValue(GS_APP);
      [7, 12].forEach(col => sh.getRange(lin, col).setFormulaR1C1(sh.getRange(4, col).getFormulaR1C1()));
    }
    if (!ja || !igual(b, 1)) sh.getRange(lin, 2, 1, 5).setValues([b]);
    if (!ja || !igual(c, 7)) sh.getRange(lin, 8, 1, 4).setValues([c]);
  });
  // Dia que o app criou e que não tem mais venda (caixa excluído): sai. Sem a cópia da franquia não dá para saber, então não apaga nada.
  if (!x.fr) return;
  const tem = {}; x.vendas.forEach(v => { if (vdTotal_(v) > 0) tem[v.d] = 1; });
  Object.keys(por).filter(d => por[d].r[GS_V_ORIGEM - 1] === GS_APP && d >= ini && d >= x.de && d <= x.hoje && !tem[d])
    .map(d => por[d].lin).sort((a, b) => b - a).forEach(l => sh.deleteRow(l)); // de baixo para cima
}

// Assinatura da linha, sem a categoria: a correção feita na planilha continua valendo.
const gsChave_ = (d, forn, nota, item, v) => [d, normal_(forn), normal_(String(nota).replace(/\.0$/, '')), normal_(item), Math.round(v * 100)].join('|');
function gsCompras_(g, x, mes) {
  const sh = g.getSheetByName('Compras'), ini = mes + '-01', livre = gsLivre_(sh, 4), faltam = {}, sobram = [];
  x.compras.filter(c => c.d >= ini && !c.pago && c.item).forEach(c => { const k = gsChave_(c.d, c.forn, c.nf, c.item, c.v); (faltam[k] = faltam[k] || []).push(c); });
  if (livre > 4) sh.getRange(4, 1, livre - 4, 8).getValues().forEach((r, i) => {
    const d = gsIso_(g, r[0]); if (r[7] !== GS_APP || !d || d < ini) return;
    const l = faltam[gsChave_(d, r[1], r[2], r[3], Number(r[5]) || 0)]; if (l && l.length) l.shift(); else sobram.push(i + 4);
  });
  const novas = Object.keys(faltam).reduce((s, k) => s.concat(faltam[k]), []).sort((a, b) => a.d.localeCompare(b.d));
  if (novas.length) {
    if (livre + novas.length > sh.getMaxRows()) sh.insertRowsAfter(sh.getMaxRows(), novas.length + 200);
    if (livre > 4) sh.getRange(livre - 1, 1, 1, 8).copyTo(sh.getRange(livre, 1, novas.length, 8), SpreadsheetApp.CopyPasteType.PASTE_FORMAT, false);
    sh.getRange(livre, 3, novas.length, 1).setNumberFormat('@'); // "16/12" ou "0123" como texto
    sh.getRange(livre, 1, novas.length, 8).setValues(novas.map(c => [dataLanc_(g, c.d), c.forn, c.nf, c.item, /^frete\b/i.test(c.item) ? 'FRETE' : c.c, rsCent_(c.v), c.nota ? '' : 'Recebimento do app', GS_APP]));
  }
  sobram.reverse().forEach(l => sh.deleteRow(l)); // de baixo para cima, para os números das linhas não mudarem
}

// Contagem nova = coluna nova. Só no dia seguinte, para não pegar uma contagem pela metade. Por 7 dias, acompanha as correções.
function gsEstoque_(g, x, mes) {
  const sh = g.getSheetByName('Estoque'), R = gsRegras_(g), por = rsContadas_(x.ss), hort = gsHorti_(x.ss);
  const datas = sh.getRange(3, 4, 1, 23).getValues()[0].map(v => gsIso_(g, v));
  Object.keys(por).filter(d => d >= GS_CONTAGEM_DESDE && d < x.hoje && d >= vdDia_(x.hoje, -7)).sort().forEach(d => {
    const q = Object.assign(hort(d), por[d]), n = datas.filter(Boolean).length; let col = datas.indexOf(d) + 4; const nova = col < 4;
    if (nova) {
      if (n > 22 || datas[n - 1] > d) return;
      col = n + 4; const u = sh.getLastRow();
      sh.getRange(1, col - 1, u, 1).copyTo(sh.getRange(1, col, u, 1), SpreadsheetApp.CopyPasteType.PASTE_FORMAT, false);
      sh.getRange(3, col).setValue(dataLanc_(g, d)); datas[n] = d;
      sh.getRange(4, col).setFormulaR1C1(sh.getRange(4, col - 1).getFormulaR1C1());
      sh.getRange(5, col).setValue(gsGabriel_(x, d));
    }
    const livre = gsLivre_(sh, 6), itens = sh.getRange(6, 1, livre - 6, 1).getValues().map(r => String(r[0])), alvo = sh.getRange(6, col, itens.length, 1);
    const antes = alvo.getValues(), depois = antes.map((r, i) => [typeof q[itens[i]] === 'number' ? q[itens[i]] : nova ? 0 : r[0]]);
    if (nova || depois.some((r, i) => r[0] !== antes[i][0])) alvo.setValues(depois);
    const fora = Object.keys(q).filter(i => itens.indexOf(i) < 0 && typeof q[i] === 'number' && x.cad.item[i] && x.cad.item[i].custo && x.cad.item[i].cat !== 'EMBALAGENS');
    fora.forEach((i, k) => {
      const lin = livre + k; sh.getRange(lin - 1, 1, 1, col).copyTo(sh.getRange(lin, 1, 1, col), SpreadsheetApp.CopyPasteType.PASTE_FORMAT, false);
      sh.getRange(lin, 1, 1, 3).setValues([[i, x.cad.item[i].cat || 'SEM CATEGORIA', x.cad.item[i].custo]]); sh.getRange(lin, col).setValue(q[i]);
    });
    const rg = g.getSheetByName('Regras'), ult = R('Última contagem'), sem = R('Contagem da semana anterior');
    if (nova && d > gsIso_(g, ult.v)) { rg.getRange(sem.lin, 2).setValue(ult.v); rg.getRange(ult.lin, 2).setValue(dataLanc_(g, d)); sem.v = ult.v; ult.v = dataLanc_(g, d); }
  });
}
// Hortifruti é contado à parte (aba Baixas): vale o último registro de até 2 dias antes da contagem.
function gsHorti_(ss) {
  const l = linhas_(ss.getSheetByName('Baixas'), 5).filter(r => r[4] === 'Hortifruti' && r[0] instanceof Date).map(r => ({ d: hoje_(ss, r[0]), i: String(r[2]), q: r[3] }));
  return d => { const m = {}; l.filter(r => r.d <= d && r.d >= vdDia_(d, -2) && typeof r.q === 'number').forEach(r => { m[r.i] = r.q; }); return m; };
}
// Carne e frango crus no Gabriel no dia da contagem: o que foi comprado desde a última entrega dele (sem entrega há 10 dias: a última semana). Estimativa; dá para corrigir na planilha.
function gsGabriel_(x, d) {
  const sh = x.ss.getSheetByName(REC_ABA), ent = sh ? linhas_(sh, REC_CAB.length).filter(r => r[3] === GABRIEL && r[8] !== 'Desfeito' && r[1] instanceof Date).map(r => hoje_(x.ss, r[1])).filter(e => e <= d).sort() : [];
  const ult = ent[ent.length - 1] || '', corte = ult >= vdDia_(d, -10) ? ult : vdDia_(d, -7);
  return rsCent_(x.compras.filter(c => !c.pago && c.c === 'PROTEÍNAS' && /carne|frango/i.test(c.item || '') && c.d > corte && c.d <= d).reduce((s, c) => s + c.v, 0));
}

// Metas e taxas mudadas em Ajustes valem aqui também.
function gsRegrasIguais_(g, x) {
  const sh = g.getSheetByName('Regras'), R = gsRegras_(g), por = (nome, v) => { let r; try { r = R(nome); } catch (e) { return console.error(e); } if (typeof v === 'number' && Math.abs(Number(r.v) - v) > 1e-6) sh.getRange(r.lin, 2).setValue(v); };
  if (x.fr && x.fr.metas.length) {
    const m = x.fr.metas.filter(k => k.c !== 'EMBALAGENS'); m.forEach(k => por('Meta de compra: ' + k.c, k.p));
    por('Meta de CMV', Math.round(m.reduce((s, k) => s + k.p, 0) * 1e6) / 1e6);
  }
  por('Taxa estimada do crédito', x.taxas.cred); por('Taxa estimada do débito', x.taxas.deb); por('Taxa estimada do iFood', x.taxas.ifood);
}

// Aba Comparação, coluna B: o que foi pago no mês, com as mesmas divisões do DRE.
function gsPago_(g, x, mes) {
  const m = x.fr && x.fr.mes[mes]; if (!m) return;
  const p = { 'Venda bruta': 0, 'Taxas de cartão e iFood': 0, 'CMV sem embalagens': 0, 'Embalagens': 0, 'Outros': 0 }, mais = (k, v) => { p[k] = (p[k] || 0) + v; }, d = m.dre;
  x.vendas.filter(v => v.d.slice(0, 7) === mes).forEach(v => {
    mais('Venda bruta', vdTotal_(v)); const t = m.tx[v.d];
    if (!t) ['cred', 'deb', 'ifood', 'pix', 'vale'].forEach(k => mais('Taxas de cartão e iFood', (v[k] || 0) * (x.taxas[k] || 0))); // dia que ainda não está na cópia
  });
  mais('Taxas de cartão e iFood', (d.taxaReal || 0) + Object.keys(d.semLiq || {}).reduce((s, k) => s + d.semLiq[k] * (x.taxas[k] || 0), 0));
  Object.keys(d.cmv).forEach(k => mais(k === 'EMBALAGENS' ? 'Embalagens' : 'CMV sem embalagens', d.cmv[k]));
  [d.fixo, d.variavel].forEach(b => Object.keys(b).forEach(k => mais(GS_COMPARA[k] || 'Outros', b[k])));
  const sh = g.getSheetByName('Comparação'), l = sh.getRange('A4:B13').getValues();
  const novo = l.map(r => [rsCent_(p[r[0]] || 0)]); if (novo.some((r, i) => Math.abs(r[0] - Number(l[i][1])) > 0.005)) sh.getRange('B4:B13').setValues(novo);
}

/* ---------- Lê o que a planilha calcula ---------- */
function gsLer_(g, mes) {
  const v = (aba, a1) => g.getSheetByName(aba).getRange(a1).getValues(), num = n => { if (typeof n !== 'number') throw new Error('Gestão do mês com erro de cálculo'); return n; }, c2 = n => rsCent_(num(n));
  const R = gsRegras_(g), dre = v('DRE', 'A5:E17'), cmv = v('CMV', 'B4:C12'), lim = v('CMV', 'A17:C26'), cp = v('Comparação', 'A4:E15'), pn = v('Painel', 'A4:C23');
  const ate = gsIso_(g, R('Último dia com venda').v), dias = num(R('Dias do mês').v), corr = num(R('Dias do mês já').v), painel = nome => pn.find(r => normal_(r[0]).indexOf(normal_(nome)) === 0) || [];
  const custos = v('Custos', 'A4:E' + Math.max(4, gsLivre_(g.getSheetByName('Custos'), 4) - 1)).filter(r => gsIso_(g, r[0]).slice(0, 7) === mes && typeof r[3] === 'number').map(r => {
    const f = r[4] === 'Por dia' ? [corr / dias, 1] : r[4] === 'Pelo ritmo' ? [1, dias / corr] : [1, 1]; return { g: String(r[1]), n: String(r[2]), v: rsCent_(r[3] * f[0]), p: rsCent_(r[3] * f[1]) };
  });
  const cs = g.getSheetByName('Compras'), nc = gsLivre_(cs, 4) - 4, es = v('Estoque', 'D3:Z5'); let ant = null;
  return { mes: mes, ate: ate, dre: dre.map(r => ({ n: String(r[0]), v: c2(r[1]), p: c2(r[3]) })), minimo: c2(v('DRE', 'D19')[0][0]), equilibrio: v('DRE', 'D20:D21').map(r => c2(r[0])), // por dia aberto: o mínimo e a média até agora
   
    cmv: [0, 1].map(k => ({ de: gsIso_(g, cmv[0][k]), ate: gsIso_(g, cmv[1][k]), p: num(cmv[7][k]), meta: num(cmv[8][k]) })), base: num(dre[0][3]) * (1 - num(R('Folga no limite').v)),
    limite: lim.map(r => [String(r[0]), c2(r[1]), c2(r[2])]), comp: cp.slice(0, 11).map(r => ({ n: String(r[0]), a: c2(r[1]), b: c2(r[2]), por: String(r[4]) })), semDividir: c2(cp[11][2]), custos: custos,
    caixa: { menor: c2(painel('Menor saldo')[1]), dia: String(painel('Menor saldo')[2]), minimo: c2(R('Dinheiro mínimo').v), prolabore: c2(painel('Pró-labore')[1]) },
    compras: nc < 1 ? [] : cs.getRange(4, 1, nc, 6).getValues().map(r => ({ d: gsIso_(g, r[0]), c: rsMaiu_(r[4]) || 'SEM CATEGORIA', v: Number(r[5]) || 0 })).filter(r => r.d && r.v),
    contagens: es[0].map((d, i) => ({ d: gsIso_(g, d), v: rsCent_((Number(es[1][i]) || 0) + (Number(es[2][i]) || 0)) })).filter(c => c.d).sort((a, b) => a.d.localeCompare(b.d)).map(c => { const r = { d: c.d, v: c.v, dif: ant === null ? 0 : rsCent_(c.v - ant) }; ant = c.v; return r; }) };
}
