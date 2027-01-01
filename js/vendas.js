// Financeiro › Vendas (só Gestão). Soma os fechamentos de caixa por dia, semana (segunda a domingo) e mês. Só leitura; nada fica gravado no celular.
// Lê um mês por vez: o atual ao abrir o Financeiro, antes de tocar na aba; outro mês só quando a pessoa muda.
// Enquanto a Gestão usa o app, fica na memória para abrir na hora (igual a Contas e Resultado).
(function () {
  const $ = id => document.getElementById(id);
  const reais = v => 'R$ ' + Number(v || 0).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+,)/g, '.');
  const FORMAS = [['cred', 'Crédito'], ['deb', 'Débito'], ['pix', 'Pix'], ['din', 'Dinheiro'], ['vale', 'Vale'], ['ifood', 'iFood'], ['outras', 'Outras']];
  const SEM = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
  const MES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const dt = iso => new Date(iso + 'T12:00:00Z'), iso = d => d.toISOString().slice(0, 10);
  const mais = (s, n) => { const d = dt(s); d.setUTCDate(d.getUTCDate() + n); return iso(d); };
  const dm = s => s.slice(8, 10) + '/' + s.slice(5, 7), diaSem = s => SEM[dt(s).getUTCDay()];
  const segunda = s => mais(s, -((dt(s).getUTCDay() + 6) % 7));
  const fimMes = s => { const d = dt(s.slice(0, 7) + '-01'); d.setUTCMonth(d.getUTCMonth() + 1); d.setUTCDate(0); return iso(d); };
  const total = v => FORMAS.reduce((s, [k]) => s + (v[k] || 0), 0);
  let dados = null, meses = {}, modo = 'D', ref = '', pedido = 0, dono = '', buscando = '', faltando = false; // faltando: o mês pedido ainda não está na memória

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
    const a = dados.ant, m = mais(ini, -1).slice(0, 7); if (!a || a.n < 20) return ''; // mês pela metade não serve de comparação
    const p = Math.round((media / (a.v / a.n) - 1) * 100);
    return lin('Média por dia em ' + MES[+m.slice(5) - 1], reais(a.v / a.n)) + '<p class="nota forte">' + (p > 0 ? '▲ ' + p + '% acima' : p < 0 ? '▼ ' + -p + '% abaixo' : '= igual') + ' do mês passado</p>';
  }

  // Quanto deve cair: vendas menos a taxa da aba "Taxas".
  function aCair(soma, ini) {
    const t = dados.taxas, liq = k => soma[k] * (1 - t[k]), falta = k => soma[k] > 0 && t[k] === undefined;
    const get = ['cred', 'deb', 'vale'].filter(k => soma[k] > 0), bruto = get.reduce((s, k) => s + soma[k], 0);
    const faltam = FORMAS.filter(([k]) => k !== 'din' && k !== 'outras' && falta(k)).map(x => x[1]);
    if (faltam.length) return '<p class="aviso">Falta a taxa de ' + faltam.join(', ') + ' na aba "Taxas" da Planilha de Compras.</p>';
    let h = '', cai = 0;
    if (bruto) { const l = get.reduce((s, k) => s + liq(k), 0); cai += l; h += lin('Getnet', reais(l), 'taxa de ' + reais(bruto - l) + (soma.cred ? '; crédito sem contar antecipação' : '')); }
    if (soma.pix) cai += liq('pix'), h += lin('Pix (C6)', reais(liq('pix')), t.pix ? 'taxa de ' + reais(soma.pix - liq('pix')) : 'sem taxa');
    // O iFood paga a semana de segunda a domingo na quarta-feira, 30 dias depois da segunda (repasses de set a nov/2026).
    if (soma.ifood) cai += liq('ifood'), h += lin('iFood', reais(liq('ifood')), 'taxas de ' + reais(soma.ifood - liq('ifood')) + (modo === 'M' ? '' : '; previsto para ' + dm(mais(segunda(ini), 30))));
    return Dobra.html('vdCair', 'Quanto deve cair', '≈ ' + reais(cai), h && h + '<p class="nota">Estimativa pelas taxas. O que caiu de verdade está em Banco, Conferência.</p>');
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
    const doMes = meses[ref.slice(0, 7)]; if (doMes) dados = doMes;
    const p = periodo(), [ini, fim] = p, l = dados.dias.filter(v => v.d >= ini && v.d <= fim);
    ['D', 'S', 'M'].forEach(m => $('vd' + m).setAttribute('aria-selected', m === modo));
    $('vdNome').textContent = nome(p); $('vdDepois').disabled = fim >= dados.hoje;
    $('vdAntes').disabled = ini <= dados.inicio;
    if (!doMes) { $('vdCorpo').innerHTML = ''; return carregar(ref.slice(0, 7)); } // outro mês: busca e desenha quando chegar
    if (faltando) { pedido++; faltando = false; App.largar('vendas'); } // voltou para um mês que já tem
    if (!l.length) {
      const u = dados.ultimo; // ainda sem vendas hoje: atalho para o último dia que tem
      $('vdCorpo').innerHTML = '<p class="info">' + (modo === 'D' && ini === dados.hoje ? 'O caixa de hoje ainda não foi fechado.' : 'Nenhuma venda ' + (modo === 'D' ? 'neste dia' : 'neste período') + '.') + '</p>' +
        (u && u < ini ? '<button type="button" class="vd-item" data-m="D" data-d="' + u + '"><span>Último dia com vendas</span><b>' + diaSem(u) + ', ' + dm(u) + ' ▶</b></button>' : '');
      return;
    }
    $('vdRel').hidden = false;
    const soma = {}; FORMAS.forEach(([k]) => { soma[k] = l.reduce((s, v) => s + (v[k] || 0), 0); });
    const tot = total(soma), media = tot / l.length;
    // Dias que já passaram e não têm fechamento (hoje ainda pode não ter). Só conta depois do primeiro fechamento feito no app.
    let faltam = 0; const de = ini > dados.inicio ? ini : dados.inicio; for (let d = de; d <= fim && d < dados.hoje; d = mais(d, 1)) if (!l.some(v => v.d === d)) faltam++;
    const formas = FORMAS.filter(([k]) => soma[k]).map(([k, n]) => lin(n, reais(soma[k]), tot ? Math.round(soma[k] / tot * 100) + '% das vendas' : '')).join('');
    $('vdCorpo').innerHTML = '<div class="hi-fech"><div class="linha grande"><span>Total</span><b>' + reais(tot) + '</b></div>' +
      (modo === 'D' ? '' : lin('Média por dia', reais(media), l.length + (l.length === 1 ? ' dia fechado' : ' dias fechados'))) + (modo === 'M' ? comparar(ini, media) : '') + '</div>' +
      (dados.franquia ? '' : '<p class="aviso">Não consegui abrir a cópia da franquia: faltam as vendas antigas.</p>') +
      (faltam ? '<p class="aviso">' + faltam + (faltam === 1 ? ' dia' : ' dias') + ' sem vendas lançadas. O total está incompleto.</p>' : '') +
      '<h2 class="secao">Por forma de pagamento</h2><div class="hi-fech">' + formas + '</div>' + aCair(soma, ini) + lista(l);
  }

  $('vdNav').addEventListener('click', e => {
    const a = e.target.closest('.aba'); if (a) { modo = a.id.slice(2); return desenhar(); }
  });
  $('vdRel').onclick = () => { const [ini, fim] = periodo(); Relatorio.enviar('RELATÓRIO – VENDAS', modo === 'D' ? Envio.diaLongo(new Date(ini + 'T12:00:00')) : $('vdNome').textContent + (modo === 'S' ? ' de ' + fim.slice(0, 4) : ''), $('vdCorpo')); };
  const andar = n => { const [a, b] = periodo(); ref = n < 0 ? mais(a, -1) : mais(b, 1); if (ref > dados.hoje) ref = dados.hoje; desenhar(); };
  $('vdAntes').onclick = () => andar(-1); $('vdDepois').onclick = () => andar(1);
  $('vdCorpo').addEventListener('click', e => { const b = e.target.closest('.vd-item'); if (!b) return; modo = b.dataset.m; ref = b.dataset.d; desenhar(); window.scrollTo(0, 0); });

  // mes = '2026-11'. O que chega de um mês que a pessoa já deixou fica guardado, mas não muda a tela.
  async function carregar(mes) {
    if (!navigator.onLine || !CONFIG.APPS_SCRIPT_URL) { $('vdInfo').textContent = '⚠ Sem internet. As vendas não ficam guardadas no celular.'; return; }
    if (mes && buscando === mes + pedido) return; // já está vindo
    const meu = ++pedido, quem = (App.sessao() || {}).id; buscando = mes + meu; faltando = !mes || !meses[mes]; $('vdInfo').textContent = '';
    try {
      const j = await App.ler('vendas', mes ? { mes } : {}, !faltando); if (meu !== pedido) return; buscando = '';
      if (!j.ok) throw new Error(j.erro);
      const igual = JSON.stringify(meses[j.mes]) === JSON.stringify(j);
      if (!dados) ref = j.hoje; // abre no dia de hoje
      faltando = false; meses[j.mes] = j; dono = quem; $('vdInfo').textContent = '';
      if (!dados) dados = j;
      if (!igual) desenhar();
    } catch (e) { if (meu !== pedido) return; buscando = ''; $('vdInfo').textContent = '⚠ Não consegui ' + (mes && meses[mes] ? 'atualizar' : 'carregar') + '. Motivo: ' + App.motivo(e) + '. Volte e abra de novo.'; }
  }
  // Financeiro abre numa lista de quatro, sem valores. CMV e DRE ficam juntos, Fluxo e Conferência também: aí aparecem as duas abas.
  // k: '' = a lista, C = contas, V = vendas, R = CMV e D = DRE (resultado.js), F = Fluxo de caixa (caixa.js), X = Conferência (conferencia.js), M = Relatório do mês (relatorio-mes.js)
  const MENU = [['C', 'dinheiro', 'Contas a pagar', 'Pix a fornecedores, boletos e fixas'], ['V', 'vendas', 'Vendas', 'por dia, semana e mês'], ['R', 'resultado', 'Resultado do mês', 'CMV, DRE e relatório'], ['F', 'bancos', 'Banco', 'fluxo de caixa e conferência']];
  const PAR = { R: 'RDM', D: 'RDM', M: 'RDM', F: 'FX', X: 'FX' };
  $('fiMenu').className = gradeDe(MENU.length); $('fiMenu').innerHTML = MENU.map(([k, i, t, d]) => '<button type="button" class="botao" data-fi="' + k + '">' + icone(i) + '<b>' + t + '</b><small>' + d + '</small></button>').join('');
  function aba(k) {
    const par = PAR[k] || '', m = MENU.find(x => x[0] === (par || k)[0]);
    $('fiMenu').hidden = !!k; $('fiSair').hidden = !!k; $('fiVoltarMenu').hidden = !k; $('fiTit').textContent = m ? m[2] : 'Financeiro'; $('fiAbas').hidden = !par; $('fiAbas').classList.toggle('tres', par.length === 3);
    ['R', 'D', 'M', 'F', 'X'].forEach(x => { $('fiAba' + x).hidden = !par.includes(x); $('fiAba' + x).setAttribute('aria-selected', x === k); });
    $('fiContas').hidden = k !== 'C'; $('fiVendas').hidden = k !== 'V'; $('fiResultado').hidden = k !== 'R' && k !== 'D'; $('fiCaixa').hidden = k !== 'F'; $('fiConf').hidden = k !== 'X'; $('fiRelMes').hidden = k !== 'M';
    if (k) App.esperar({ C: 'financeiro', V: 'vendas', R: 'resultado', D: 'resultado' }[k]);
    if (k === 'C') document.dispatchEvent(new CustomEvent('abaContas'));
    if (k === 'R' || k === 'D') document.dispatchEvent(new CustomEvent('abaResultado', { detail: k }));
    if (k === 'F') document.dispatchEvent(new CustomEvent('abaCaixa'));
    if (k === 'M') document.dispatchEvent(new CustomEvent('abaRelatorio'));
    if (k === 'X') document.dispatchEvent(new CustomEvent('abaConferencia'));
  }
  ['R', 'D', 'M', 'F', 'X'].forEach(k => { $('fiAba' + k).onclick = () => aba(k); });
  $('fiMenu').onclick = e => { const b = e.target.closest('[data-fi]'); if (b) { aba(b.dataset.fi); window.scrollTo(0, 0); } };
  $('fiVoltarMenu').onclick = () => { aba(''); window.scrollTo(0, 0); };
  document.addEventListener('tela', e => {
    pedido++; modo = 'D'; $('vdInfo').textContent = '';
    if (!App.ehDono() || (App.sessao() || {}).id !== dono) { dados = null; meses = {}; } // saiu ou trocou de pessoa: apaga da memória
    else if (dados) { const h = new Date().toLocaleDateString('sv-SE'), m = meses[h.slice(0, 7)]; meses = m && m.hoje === h ? { [m.mes]: m } : {}; dados = m && m.hoje === h ? m : null; ref = h; } // volta para hoje; os outros meses são lidos de novo
    aba(e.detail === 'financeiro' && App.irConta && App.ehDono() ? 'C' : ''); if (e.detail === 'financeiro') App.irConta = false; // veio do aviso de contas: abre direto nelas
    // tudo já vai carregando, mas os valores só aparecem depois de escolher (pedido do Rodrigo, 22/12)
    if (e.detail !== 'financeiro') { $('vdCorpo').innerHTML = ''; return; }
    desenhar(); if (App.ehDono()) carregar(dados ? dados.mes : '');
  });
  desenhar();
})();
