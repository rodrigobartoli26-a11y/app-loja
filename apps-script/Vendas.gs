/**
 * Financeiro › Vendas. Só a Gestão (Rodrigo), pelo mesmo POST 'ler' com PIN (Financeiro.gs).
 * Só lê: aba "Fechamentos de caixa" (valores reais), aba "Taxas" (taxas estimadas, editáveis) e, para os dias antigos, as Movimentações da cópia da franquia.
 */
const VD_FORMAS = { cred: 13, deb: 14, din: 15, pix: 16, vale: 17, ifood: 21 }; // colunas do FECH_CAB (a partir de 0)
const VD_TAXAS = { 'crédito': 'cred', 'débito': 'deb', 'vale': 'vale', 'pix': 'pix', 'ifood': 'ifood' };

const ISO_MES_ = /^20\d\d-(0[1-9]|1[0-2])$/;
const vdDia_ = (iso, n) => new Date(Date.parse(iso + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);

// Um mês por vez (o app pede outro quando a pessoa muda), com 6 dias de folga de cada lado para as semanas que cortam o mês.
function dadosVendas_(mes) {
  const ss = planilha_(), hoje = hoje_(ss); mes = mesPedido_(mes, hoje);
  const j = janela_(mes), v = vendasDias_(ss, hoje, j.antes, j.ate), n = v.dias.filter(x => x.d < j.ini && x.d >= j.antes);
  return { ok: true, hoje: hoje, mes: mes, inicio: v.inicio, ultimo: v.ultimo, franquia: v.franquia, dias: v.dias.filter(x => x.d >= vdDia_(j.ini, -6)), taxas: taxasVendas_(ss),
    ant: { n: n.length, v: rsCent_(n.reduce((s, x) => s + vdTotal_(x), 0)) } };
}
const vdTotal_ = v => Object.keys(v).reduce((s, k) => k === 'd' ? s : s + v[k], 0);
function mesPedido_(mes, hoje) { return ISO_MES_.test(String(mes || '')) && mes <= hoje.slice(0, 7) ? String(mes) : hoje.slice(0, 7); }
// ini = 1º dia do mês, antes = 1º dia do mês anterior, ate = último dia + 6.
function janela_(mes) {
  const ini = mes + '-01', antes = vdDia_(ini, -1).slice(0, 7) + '-01', fim = vdDia_(vdDia_(ini, 31).slice(0, 7) + '-01', -1);
  return { ini: ini, antes: antes, fim: fim, ate: vdDia_(fim, 6), meses: [antes.slice(0, 7), mes, vdDia_(fim, 1).slice(0, 7)] };
}
// Vendas por dia: o fechamento de caixa do app; no dia em que não houver, a cópia da franquia (tem desde 2025).
function vendasDias_(ss, hoje, de, ate, fr) {
  const porDia = {}, meses = [de.slice(0, 7), vdDia_(de.slice(0, 7) + '-01', 31).slice(0, 7), ate.slice(0, 7)];
  if (fr === undefined) try { fr = frLer_(hoje, meses); } catch (e) { console.error(e); fr = null; }
  let inicio = fr ? fr.inicio : '', ultimo = fr ? fr.ultimo : '';
  if (fr) meses.forEach(m => { const x = fr.mes[m]; if (x) Object.keys(x.vendas).forEach(d => { if (d >= de && d <= ate) porDia[d] = Object.assign({ d: d }, x.vendas[d]); }); });
  // Mais de um fechamento no mesmo dia: vale o último, igual ao Histórico.
  const sh = abaFech_(ss);
  if (sh) linhas_(sh, FECH_CAB.length).forEach(r => {
    const d = r[0] instanceof Date ? hoje_(ss, r[0]) : String(r[0]); if (!ISO_.test(d) || d > hoje) return;
    if (!inicio || d < inicio) inicio = d; if (d > ultimo) ultimo = d;
    if (d < de || d > ate) return;
    const v = { d: d }; Object.keys(VD_FORMAS).forEach(k => { v[k] = Math.round((Number(r[VD_FORMAS[k]]) || 0) * 100) / 100; });
    porDia[d] = v;
  });
  return { franquia: !!fr, inicio: inicio || hoje, ultimo: ultimo, dias: Object.keys(porDia).sort().map(d => porDia[d]) };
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
