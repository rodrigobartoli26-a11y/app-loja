// Financeiro › Vendas (só Gestão). Soma os fechamentos de caixa por dia, semana (segunda a domingo) e mês. Só leitura; nada fica gravado no celular.
// Lê ao abrir o Financeiro, antes de tocar na aba. Enquanto a Gestão usa o app, fica na memória para abrir na hora (igual a Contas e Resultado).
(function () {
  const $ = id => document.getElementById(id);
  const reais = v => 'R$ ' + Number(v || 0).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+,)/g, '.');
  const FORMAS = [['cred', 'Crédito'], ['deb', 'Débito'], ['pix', 'Pix'], ['din', 'Dinheiro'], ['vale', 'Vale'], ['ifood', 'iFood']];
  const SEM = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
  const MES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const dt = iso => new Date(iso + 'T12:00:00Z'), iso = d => d.toISOString().slice(0, 10);
  const mais = (s, n) => { const d = dt(s); d.setUTCDate(d.getUTCDate() + n); return iso(d); };
  const dm = s => s.slice(8, 10) + '/' + s.slice(5, 7), diaSem = s => SEM[dt(s).getUTCDay()];
  const segunda = s => mais(s, -((dt(s).getUTCDay() + 6) % 7));
  const fimMes = s => { const d = dt(s.slice(0, 7) + '-01'); d.setUTCMonth(d.getUTCMonth() + 1); d.setUTCDate(0); return iso(d); };
  const total = v => FORMAS.reduce((s, [k]) => s + v[k], 0);
  let dados = null, modo = 'D', ref = '', pedido = 0, dono = '';
  const ultimo = () => dados.dias.length ? dados.dias[dados.dias.length - 1].d : dados.hoje; // abre no último dia fechado

  function periodo() {
    if (modo === 'D') return [ref, ref];
    if (modo === 'S') return [segunda(ref), mais(segunda(ref), 6)];
    return [ref.slice(0, 7) + '-01', fimMes(ref)];
  }
  function nome([a, b]) {
    if (modo === 'D') return diaSem(a) + ', ' + dm(a) + (a === dados.hoje ? ' (hoje)' : '');
    if (modo === 'S') return dm(a) + ' a ' + dm(b);
    return MES[+a.slice(5, 7) - 1] + ' de ' + a.slice(0, 4);
  }
  const lin = (t, v, sub) => '<div class="linha"><span>' + t + (sub ? '<small class="nota">' + sub + '</small>' : '') + '</span><b>' + v + '</b></div>';

  // Média por dia do mês contra o mês anterior: não engana quando o mês ainda está no meio.
  function comparar(ini, media) {
    const ant = mais(ini, -1), m = ant.slice(0, 7), nd = +ant.slice(8, 10), l = dados.dias.filter(v => v.d.slice(0, 7) === m);
    const fat = l.length === nd ? l.reduce((s, v) => s + total(v), 0) : dados.meses[m]; if (!fat) return '';
    const p = Math.round((media / (fat / nd) - 1) * 100);
    return lin('Média por dia em ' + MES[+m.slice(5) - 1], reais(fat / nd)) + '<p class="nota forte">' + (p > 0 ? '▲ ' + p + '% acima' : p < 0 ? '▼ ' + -p + '% abaixo' : '= igual') + ' do mês passado</p>';
  }

  // Quanto deve cair: vendas menos a taxa da aba "Taxas".
  function aCair(soma, ini) {
    const t = dados.taxas, liq = k => soma[k] * (1 - t[k]), falta = k => soma[k] > 0 && t[k] === undefined;
    const get = ['cred', 'deb', 'vale'].filter(k => soma[k] > 0), bruto = get.reduce((s, k) => s + soma[k], 0);
    const faltam = FORMAS.filter(([k]) => k !== 'din' && falta(k)).map(x => x[1]);
    if (faltam.length) return '<p class="aviso">Falta a taxa de ' + faltam.join(', ') + ' na aba "Taxas" da Planilha de Compras.</p>';
    let h = '';
    if (bruto) { const l = get.reduce((s, k) => s + liq(k), 0); h += lin('Getnet', reais(l), 'taxa de ' + reais(bruto - l) + (soma.cred ? '; crédito sem contar antecipação' : '')); }
    if (soma.pix) h += lin('Pix (C6)', reais(liq('pix')), t.pix ? 'taxa de ' + reais(soma.pix - liq('pix')) : 'sem taxa');
    // O iFood paga a semana de segunda a domingo na quarta-feira, 30 dias depois da segunda (repasses de set a nov/2026).
    if (soma.ifood) h += lin('iFood', reais(liq('ifood')), 'taxas de ' + reais(soma.ifood - liq('ifood')) + (modo === 'M' ? '' : '; previsto para ' + dm(mais(segunda(ini), 30))));
    return h ? '<h2 class="secao">Quanto deve cair (estimado)</h2><div class="hi-fech">' + h + '</div>' : '';
  }

  function lista(l) {
    if (modo === 'D') return '';
    let itens;
    if (modo === 'S') itens = l.map(v => ['D', v.d, diaSem(v.d) + ', ' + dm(v.d), total(v)]);
    else {
      const s = {}; l.forEach(v => { const k = segunda(v.d); s[k] = (s[k] || 0) + total(v); });
      itens = Object.keys(s).sort().map(k => { const fim = mais(k, 6), m = l[0].d.slice(0, 7); return ['S', k < m + '-01' ? m + '-01' : k, dm(k < m + '-01' ? m + '-01' : k) + ' a ' + dm(fim > fimMes(l[0].d) ? fimMes(l[0].d) : fim), s[k]]; });
    }
    return '<h2 class="secao">' + (modo === 'S' ? 'Dia a dia' : 'Por semana') + '</h2>' + itens.map(([m, d, t, v]) => '<button type="button" class="vd-item" data-m="' + m + '" data-d="' + d + '"><span>' + t + '</span><b>' + reais(v) + ' ▶</b></button>').join('');
  }

  function desenhar() {
    $('vdNav').hidden = !dados; $('vdRel').hidden = true;
    if (!dados) { $('vdCorpo').innerHTML = ''; return; }
    const p = periodo(), [ini, fim] = p, l = dados.dias.filter(v => v.d >= ini && v.d <= fim);
    ['D', 'S', 'M'].forEach(m => $('vd' + m).setAttribute('aria-selected', m === modo));
    $('vdNome').textContent = nome(p); $('vdDepois').disabled = fim >= dados.hoje;
    $('vdAntes').disabled = !dados.dias.length || ini <= dados.dias[0].d;
    if (!l.length) { $('vdCorpo').innerHTML = '<p class="info">Nenhum fechamento de caixa ' + (modo === 'D' ? 'neste dia' : 'neste período') + '.</p>'; return; }
    $('vdRel').hidden = false;
    const soma = {}; FORMAS.forEach(([k]) => { soma[k] = l.reduce((s, v) => s + v[k], 0); });
    const tot = total(soma), media = tot / l.length;
    // Dias que já passaram e não têm fechamento (hoje ainda pode não ter). Só conta depois do primeiro fechamento feito no app.
    let faltam = 0; const de = ini > dados.dias[0].d ? ini : dados.dias[0].d; for (let d = de; d <= fim && d < dados.hoje; d = mais(d, 1)) if (!l.some(v => v.d === d)) faltam++;
    const formas = FORMAS.filter(([k]) => soma[k]).map(([k, n]) => lin(n, reais(soma[k]), tot ? Math.round(soma[k] / tot * 100) + '% das vendas' : '')).join('');
    $('vdCorpo').innerHTML = '<div class="hi-fech"><div class="linha grande"><span>Total</span><b>' + reais(tot) + '</b></div>' +
      (modo === 'D' ? '' : lin('Média por dia', reais(media), l.length + (l.length === 1 ? ' dia fechado' : ' dias fechados'))) + (modo === 'M' ? comparar(ini, media) : '') + '</div>' +
      (faltam ? '<p class="aviso">' + faltam + (faltam === 1 ? ' dia' : ' dias') + ' sem fechamento de caixa. O total está incompleto.</p>' : '') +
      '<h2 class="secao">Por forma de pagamento</h2><div class="hi-fech">' + formas + '</div>' + aCair(soma, ini) + lista(l);
  }

  $('vdNav').addEventListener('click', e => {
    const a = e.target.closest('.aba'); if (a) { modo = a.id.slice(2); return desenhar(); }
  });
  $('vdRel').onclick = () => Relatorio.enviar('RELATÓRIO DE VENDAS', $('vdNome').textContent, $('vdCorpo'));
  const andar = n => { const [a, b] = periodo(); ref = n < 0 ? mais(a, -1) : mais(b, 1); if (ref > dados.hoje) ref = dados.hoje; desenhar(); };
  $('vdAntes').onclick = () => andar(-1); $('vdDepois').onclick = () => andar(1);
  $('vdCorpo').addEventListener('click', e => { const b = e.target.closest('.vd-item'); if (!b) return; modo = b.dataset.m; ref = b.dataset.d; desenhar(); window.scrollTo(0, 0); });

  async function carregar() {
    if (!navigator.onLine || !CONFIG.APPS_SCRIPT_URL) { $('vdInfo').textContent = '⚠ Sem internet. As vendas não ficam guardadas no celular.'; return; }
    const meu = ++pedido, quem = (App.sessao() || {}).id; if (!dados) $('vdInfo').textContent = '⏳ Carregando da planilha…';
    try {
      const j = await App.ler('vendas'); if (meu !== pedido) return;
      if (!j.ok) throw new Error(j.erro);
      const igual = dados && JSON.stringify(dados) === JSON.stringify(j), noFim = !dados || (modo === 'D' && ref === ultimo());
      dados = j; dono = quem; $('vdInfo').textContent = ''; if (noFim) ref = ultimo();
      if (!igual) desenhar();
    } catch (e) { if (meu === pedido) $('vdInfo').textContent = '⚠ Não consegui ' + (dados ? 'atualizar' : 'carregar') + '. Motivo: ' + App.motivo(e) + '. Volte e abra de novo.'; }
  }
  function aba(k) { // '' = nenhuma aberta, C = contas, V = vendas, R = CMV e D = DRE (resultado.js)
    ['C', 'V', 'R', 'D'].forEach(x => $('fiAba' + x).setAttribute('aria-selected', x === k));
    $('fiEscolha').hidden = !!k; $('fiContas').hidden = k !== 'C'; $('fiVendas').hidden = k !== 'V'; $('fiResultado').hidden = k !== 'R' && k !== 'D';
    if (k === 'R' || k === 'D') document.dispatchEvent(new CustomEvent('abaResultado', { detail: k }));
  }
  ['C', 'V', 'R', 'D'].forEach(k => { $('fiAba' + k).onclick = () => aba(k); });
  document.addEventListener('tela', e => {
    pedido++; modo = 'D'; $('vdInfo').textContent = '';
    if (!App.ehDono() || (App.sessao() || {}).id !== dono) dados = null; // saiu ou trocou de pessoa: apaga da memória
    else if (dados) ref = ultimo();
    aba(''); // tudo já vai carregando, mas os valores só aparecem depois de escolher (pedido do Rodrigo, 22/12)
    if (e.detail !== 'financeiro') { $('vdCorpo').innerHTML = ''; return; }
    desenhar(); if (App.ehDono()) carregar();
  });
  desenhar();
})();
