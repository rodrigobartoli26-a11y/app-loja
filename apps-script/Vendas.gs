/**
 * Financeiro › Vendas. Só a Gestão (Rodrigo), pelo mesmo POST 'ler' com PIN (Financeiro.gs).
 * Só lê: aba "Fechamentos de caixa" (valores reais), aba "Taxas" (taxas estimadas, editáveis) e o faturamento mensal da aba Consumo.
 */
const VD_FORMAS = { cred: 13, deb: 14, din: 15, pix: 16, vale: 17, ifood: 21 }; // colunas do FECH_CAB (a partir de 0)
const VD_TAXAS = { 'crédito': 'cred', 'débito': 'deb', 'vale': 'vale', 'pix': 'pix', 'ifood': 'ifood' };
const VD_MESES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

function dadosVendas_() {
  const ss = planilha_(), hoje = hoje_(ss), lim = hoje_(ss, new Date(Date.now() - 400 * 864e5));
  const sh = abaFech_(ss), porDia = {};
  // Mais de um fechamento no mesmo dia: vale o último, igual ao Histórico.
  if (sh) linhas_(sh, FECH_CAB.length).forEach(r => {
    const d = r[0] instanceof Date ? hoje_(ss, r[0]) : String(r[0]);
    if (!ISO_.test(d) || d < lim || d > hoje) return;
    const v = { d: d };
    Object.keys(VD_FORMAS).forEach(k => { v[k] = Math.round((Number(r[VD_FORMAS[k]]) || 0) * 100) / 100; });
    porDia[d] = v;
  });
  return { ok: true, hoje: hoje, dias: Object.keys(porDia).sort().map(d => porDia[d]), taxas: taxasVendas_(ss), meses: faturamentoMeses_(ss) };
}

// { cred: 0.0197, ... }. Forma sem taxa na aba não entra: a tela mostra que falta.
function taxasVendas_(ss) {
  const sh = ss.getSheetByName('Taxas'), t = {};
  if (sh) linhas_(sh, 2).forEach(r => {
    const k = VD_TAXAS[String(r[0]).trim().toLowerCase()], v = r[1];
    if (k && typeof v === 'number' && v >= 0 && v < 1) t[k] = v;
  });
  return t;
}

// { '2026-11': 80893, ... } da aba Consumo (D4:E15; o ano está no texto da D16). O mês marcado ali como "estimativa" fica fora.
function faturamentoMeses_(ss) {
  const sh = ss.getSheetByName('Consumo'), out = {}; if (!sh) return out;
  const nota = String(sh.getRange(16, 4).getValue()), ano = (nota.match(/20\d\d/) || [])[0]; if (!ano) return out;
  sh.getRange(4, 4, 12, 2).getValues().forEach(r => {
    const i = VD_MESES.indexOf(String(r[0]).trim()), v = Number(r[1]);
    if (i >= 0 && v > 0 && !new RegExp(VD_MESES[i] + '\\s*=\\s*estimativa', 'i').test(nota)) out[ano + '-' + String(i + 1).padStart(2, '0')] = v;
  });
  return out;
}
