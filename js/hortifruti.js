// Tela Hortifruti e Massas (contagem diária).
// Hortifruti: conta "Tem agora" → app sugere "Pedir" (≤ mín: sobe até o alvo, no múltiplo) → Enviar.
//   Funcionária: vai para a Gestão aprovar (e-mail). Gestão: vê "Aguardando envio" e manda por fornecedor no WhatsApp.
// Massas: "Rodei hoje" + "Tem agora" → consumo do dia = última + rodei − tem, com alerta se fugir da média.
(function () {
  const $ = id => document.getElementById(id);
  const esc = t => String(t == null ? '' : t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const num = v => { const n = Number(String(v).replace(',', '.')); return String(v).trim() === '' || isNaN(n) ? null : n; };
  const fmt = n => n == null ? '' : String(Math.round(n * 100) / 100).replace('.', ',');
  const dataCurta = iso => { if (!iso) return ''; const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }); };
  const passoTem = item => /ovo|laranja/i.test(item) ? 0.5 : 1;

  // Compra em caixa fechada (ovos): na tela e na mensagem vai em caixas; por dentro continua na unidade do Cadastro.
  const caixa = item => (CONFIG.CAIXA_FECHADA || {})[item] || null;
  const passoPedir = h => caixa(h.item) ? caixa(h.item).cada : h.mult > 0 ? h.mult : 1;
  function qtdTxt(item, q) { const c = caixa(item); if (!c || !(q > 0)) return fmt(q); const n = q / c.cada; return fmt(n) + (n === 1 ? ' caixa' : ' caixas') + (n === 1 ? ' (' + c.detalhe + ')' : ' (' + fmt(q) + ' cartelas)'); }

  let dados = null, aba = 'H', vez = 0;
  let tem = {}, pedir = {}, ajustado = {};          // contagem do hortifruti em andamento
  let massa = {};
  let rodadas = [{}];                                 // [{ quem, baldes, trad, mini }]                                    // { item: { rodei, tem } }

  // ---------- Abas ----------
  function trocarAba(a) {
    aba = a;
    $('abaH').setAttribute('aria-selected', a === 'H'); $('abaM').setAttribute('aria-selected', a === 'M');
    $('painelH').hidden = a !== 'H'; $('painelM').hidden = a !== 'M';
  }
  $('abaH').onclick = () => trocarAba('H');
  $('abaM').onclick = () => trocarAba('M');

  // ---------- Item que falta contar (igual às outras contagens) ----------
  // Ao enviar com falta: leva ao item, mostra em cima o que falta e deixa o botão "Próximo que falta".
  const guias = { H: { on: false, alvo: '', lista: 'hLista', erro: 'hErro', prox: 'hProxima', faltam: () => dados.horti.filter(h => tem[h.item] == null).map(h => h.item) },
    M: { on: false, alvo: '', lista: 'mLista', erro: 'mErro', prox: 'mProxima', faltam: () => dados.massas.filter(m => !massa[m.item] || massa[m.item].tem == null).map(m => m.item) } };
  function mostrarFalta(g) {
    const f = dados ? g.faltam() : [], antes = g.on;
    if (!f.length) g.on = false;
    $(g.prox).hidden = !g.on; $(g.prox).textContent = `Próximo que falta ▸ (${f.length})`;
    if (g.on || antes) { $(g.erro).textContent = g.on ? App.textoFalta(f) : ''; $(g.erro).hidden = !g.on; }
    [...$(g.lista).querySelectorAll('[data-card]')].forEach(x => x.classList.toggle('falta', g.on && x.dataset.card === g.alvo && f.includes(g.alvo)));
  }
  function irFalta(g) {
    const cards = [...$(g.lista).querySelectorAll('[data-card]')], f = g.faltam(), ordem = cards.map(x => x.dataset.card).filter(i => f.includes(i));
    if (!ordem.length) return mostrarFalta(g);
    const i0 = g.on ? cards.findIndex(x => x.dataset.card === g.alvo) : -1;
    g.on = true; g.alvo = ordem.find(i => cards.findIndex(x => x.dataset.card === i) > i0) || ordem[0];
    mostrarFalta(g);
    cards.find(x => x.dataset.card === g.alvo).scrollIntoView({ block: 'center', behavior: 'smooth' });
  }
  $('hProxima').onclick = () => irFalta(guias.H);
  $('mProxima').onclick = () => irFalta(guias.M);

  // ---------- Hortifruti ----------
  function sugerido(h) {
    const t = tem[h.item];
    if (t == null || !(h.alvo > 0) || t > h.min) return 0;
    if (caixa(h.item)) return caixa(h.item).cada; // sempre 1 caixa fechada
    const m = h.mult > 0 ? h.mult : 1;
    return Math.max(0, Math.ceil((h.alvo - t) / m - 1e-9) * m);
  }
  function nomeForn(f) { return (dados.fornecedores && dados.fornecedores[f] && dados.fornecedores[f].curto) || f; }

  function stepper(item, campo, valor, passo, rotulo) {
    return `<div class="stepper"><span class="rot">${rotulo}</span>
      <div class="linha-passo">
        <button type="button" class="btn-passo" data-item="${esc(item)}" data-campo="${campo}" data-d="${-passo}" aria-label="Menos ${esc(rotulo)}">−</button>
        <input class="campo num" inputmode="decimal" data-item="${esc(item)}" data-campo="${campo}" value="${fmt(valor)}" placeholder="?">
        <button type="button" class="btn-passo" data-item="${esc(item)}" data-campo="${campo}" data-d="${passo}" aria-label="Mais ${esc(rotulo)}">+</button>
      </div></div>`;
  }

  function linhaPedir(h) {
    const s = sugerido(h), p = pedir[h.item];
    if (tem[h.item] == null) return '<small class="nota">conte primeiro</small>';
    if (ajustado[h.item] && p !== s) return `<small class="nota forte">✎ ajustado (sugerido ${caixa(h.item) ? fmt(s / caixa(h.item).cada) : fmt(s)})</small>`;
    return `<small class="nota">${s > 0 ? '✓ sugerido pelo app' : 'não precisa pedir'}</small>`;
  }

  function desenharH() {
    if (!dados) return;
    const grupos = {};
    dados.horti.forEach(h => (grupos[h.forn] = grupos[h.forn] || []).push(h));
    $('hLista').innerHTML = Object.keys(grupos).map(f => `<h2 class="secao">${esc(nomeForn(f))}</h2>` + grupos[f].map(h => {
      if (!ajustado[h.item]) pedir[h.item] = sugerido(h);
      const ult = h.ultima == null ? 'sem contagem anterior' : `última: ${fmt(h.ultima)} ${esc(h.un)} (${dataCurta(h.ultimaData)})`;
      return `<div class="cartao" data-card="${esc(h.item)}">
        <div class="cartao-topo"><b>${esc(App.nome(h.item))}</b><small>${esc(App.detalhe(h.item, h.un))} • ${ult} • mín ${fmt(h.min)} / alvo ${fmt(h.alvo)}</small></div>
        <div class="dois">
          ${stepper(h.item, 'tem', tem[h.item], passoTem(h.item), 'Tem agora')}
          <div>${stepper(h.item, 'pedir', tem[h.item] == null ? null : caixa(h.item) ? pedir[h.item] / caixa(h.item).cada : pedir[h.item], caixa(h.item) ? 1 : passoPedir(h), caixa(h.item) ? 'Pedir (caixas)' : 'Pedir')}${caixa(h.item) ? `<small class="nota">1 caixa = ${esc(caixa(h.item).detalhe)}</small>` : ''}${linhaPedir(h)}</div>
        </div></div>`;
    }).join('')).join('');
    mostrarFalta(guias.H);
    desenharPendentes();
  }

  function mudarH(item, campo, valor) {
    const h = dados.horti.find(x => x.item === item); if (!h) return;
    if (!guias.H.on) erroH('');
    if (campo === 'tem') { tem[item] = valor == null ? null : Math.max(0, valor); if (!ajustado[item]) pedir[item] = sugerido(h); }
    else { pedir[item] = Math.max(0, valor || 0); ajustado[item] = pedir[item] !== sugerido(h); }
    desenharH();
  }

  $('hLista').addEventListener('click', e => {
    const b = e.target.closest('.btn-passo'); if (!b) return;
    const it = b.dataset.item, c = b.dataset.campo, d = Number(b.dataset.d);
    const cx = c === 'pedir' && caixa(it), atual = c === 'tem' ? tem[it] : pedir[it];
    if (c === 'pedir' && tem[it] == null) return erroH('Conte primeiro: coloque quanto tem agora.');
    mudarH(it, c, atual == null ? Math.max(0, d) : Math.round((atual + (cx ? d * cx.cada : d)) * 100) / 100);
  });
  $('hLista').addEventListener('change', e => {
    const i = e.target.closest('input[data-campo]'); if (!i) return;
    const cx = i.dataset.campo === 'pedir' && caixa(i.dataset.item), v = num(i.value);
    mudarH(i.dataset.item, i.dataset.campo, cx && v != null ? Math.ceil(v) * cx.cada : v); // caixa fechada: não existe meia caixa
  });

  function erroH(msg) { $('hErro').textContent = msg; $('hErro').hidden = !msg; }

  $('hEnviar').onclick = async () => {
    if (!dados) return erroH('Sem lista do hortifruti. Abra com internet uma vez.');
    if (guias.H.faltam().length) { guias.H.on = false; return irFalta(guias.H); }
    erroH('');
    const contagem = {}, ped = {};
    dados.horti.forEach(h => { contagem[h.item] = tem[h.item]; if (pedir[h.item] > 0) ped[h.item] = pedir[h.item]; });
    const lista = Object.keys(ped).map(k => '• ' + k + ': ' + qtdTxt(k, ped[k])).join('\n');
    if (!await App.confirmar('Tem certeza que quer enviar a contagem do hortifruti?\n\n' + (lista ? 'Vai pedir:\n' + lista : 'Não vai pedir nada.'), '✓ Enviar', 'Voltar')) return;
    const gestao = App.hortiDireto(), quando = new Date().toISOString();
    // Quem não envia direto manda a lista por e-mail ao Rodrigo, em imagem.
    const pede = gestao ? [] : dados.horti.filter(h => ped[h.item]).sort((a, b) => a.forn.localeCompare(b.forn)).map(h => { const cx = caixa(h.item); return { grupo: h.forn, item: h.item, un: cx ? 'caixa' : h.un, det: cx ? cx.detalhe : undefined, qtd: cx ? ped[h.item] / cx.cada : ped[h.item] }; });
    const imagem = pede.length ? Envio.imagem('', pede, { titulo: 'PEDIDO DE HORTIFRUTI', fim: ' · contagem de ' + App.usuario() }) : undefined;
    const id = await Fila.adicionar('horti', { quem: App.usuario(), quando, gestao, contagem, pedir: ped, imagem });
    if (gestao && Object.keys(ped).length) {
      // Pedido feito pela gestão: aparece na hora em "Aguardando envio" (mesmo sem internet).
      const locais = JSON.parse(localStorage.getItem('hortiLocal') || '[]');
      const porForn = {};
      dados.horti.filter(h => ped[h.item]).forEach(h => (porForn[h.forn] = porForn[h.forn] || []).push({ item: h.item, tem: tem[h.item], pedir: ped[h.item] }));
      Object.keys(porForn).forEach(f => locais.push({ id, data: quando, quem: App.usuario(), forn: f, itens: porForn[f] }));
      localStorage.setItem('hortiLocal', JSON.stringify(locais));
    }
    tem = {}; pedir = {}; ajustado = {};
    App.toast(!Object.keys(ped).length ? '✓ Contagem registrada. Nada para pedir hoje.'
      : gestao ? '✓ Contagem registrada. Agora envie aos fornecedores abaixo.'
      : '✓ Enviado para a Gestão aprovar.');
    desenharH();
    if (gestao) $('hPendentes').scrollIntoView({ block: 'start' }); else location.hash = '#inicio';
  };

  $('hLimpar').onclick = async () => { if (await App.confirmar('Tem certeza que quer apagar a contagem do hortifruti que está na tela?')) { tem = {}; pedir = {}; ajustado = {}; guias.H.on = false; erroH(''); desenharH(); window.scrollTo(0, 0); } };

  // ---------- Aguardando envio (só Gestão) ----------
  function pendentes() {
    const enviados = JSON.parse(localStorage.getItem('hortiEnviados') || '[]');
    const vistos = {}, out = [];
    [...JSON.parse(localStorage.getItem('hortiLocal') || '[]'), ...((dados && dados.pendentes) || [])].forEach(p => {
      const k = p.id + '|' + p.forn;
      if (vistos[k] || enviados.includes(k)) return;
      vistos[k] = true; out.push(p);
    });
    return out;
  }
  // Itens para a imagem do pedido (caixa fechada em caixas; o resto na unidade do Cadastro).
  const paraImagem = p => p.itens.filter(i => i.pedir > 0).map(i => { const cx = caixa(i.item), x = dados && dados.horti.find(z => z.item === i.item); return cx ? { item: i.item, un: 'caixa', det: cx.detalhe, qtd: i.pedir / cx.cada } : { item: i.item, un: x ? x.un : '', qtd: i.pedir }; });
  function mensagem(p) {
    const h = new Date().getHours(), oi = h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
    return `${oi}! Pedido meu Crepe (Shopping da Ilha) – ${new Date().toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}:\n` +
      p.itens.map(i => `• ${caixa(i.item) ? App.nome(i.item) + ': ' + qtdTxt(i.item, i.pedir) : App.comDetalhe(i.item) + ': ' + fmt(i.pedir)}`).join('\n');
  }
  function desenharPendentes() {
    if (!App.hortiDireto()) { $('hPendentes').innerHTML = ''; return; }
    const ps = pendentes();
    $('hPendentes').innerHTML = !ps.length ? '' : '<h2 class="secao">Aguardando envio</h2>' + ps.map((p, n) => `
      <div class="cartao destaque" data-pend="${n}">
        <div class="cartao-topo"><b>${esc(nomeForn(p.forn))}</b><small>contagem de ${esc(p.quem)} • ${dataCurta(p.data)}</small></div>
        ${p.itens.map((i, k) => `<div class="pend-linha"><span>${esc(App.nome(i.item))} <small>${esc(App.detalhe(i.item))} (tem ${fmt(i.tem)})</small></span>
          <span class="linha-passo mini"><button type="button" class="btn-passo" data-p="${n}" data-k="${k}" data-d="-1" aria-label="Menos">−</button>
          <b class="qtd">${caixa(i.item) ? fmt(i.pedir / caixa(i.item).cada) + ' cx' : fmt(i.pedir)}</b>
          <button type="button" class="btn-passo" data-p="${n}" data-k="${k}" data-d="1" aria-label="Mais">+</button></span></div>`).join('')}
        <div class="acoes dupla">
          <button type="button" class="btn-acao forte" data-whats="${n}">📲 Enviar imagem…</button>
          <button type="button" class="btn-acao" data-feito="${n}">✓ Feito</button>
          <button type="button" class="btn-acao" data-copiar="${n}">Copiar</button>
          <button type="button" class="btn-acao" data-cancelar="${n}">✕ Cancelar</button>
        </div></div>`).join('');
  }
  // cancelar: sai da lista sem virar pedido (a contagem continua valendo).
  function marcarEnviado(p, cancelar) {
    const enviados = JSON.parse(localStorage.getItem('hortiEnviados') || '[]');
    enviados.push(p.id + '|' + p.forn); localStorage.setItem('hortiEnviados', JSON.stringify(enviados.slice(-200)));
    localStorage.setItem('hortiLocal', JSON.stringify(JSON.parse(localStorage.getItem('hortiLocal') || '[]').filter(x => !(x.id === p.id && x.forn === p.forn))));
    const ped = {}; p.itens.forEach(i => ped[i.item] = i.pedir);
    Fila.adicionar(cancelar ? 'hortiCancelar' : 'hortiEnviado', { idPedido: p.id, forn: p.forn, pedir: ped, quem: App.usuario(), quando: new Date().toISOString() });
    desenharPendentes();
  }
  $('hPendentes').addEventListener('click', async e => {
    const ps = pendentes(), b = e.target.closest('button'); if (!b) return;
    if (b.dataset.p !== undefined) {
      const p = ps[b.dataset.p], i = p.itens[b.dataset.k];
      i.pedir = Math.max(0, (Number(i.pedir) || 0) + Number(b.dataset.d) * (caixa(i.item) ? caixa(i.item).cada : 1));
      guardarEdicao(p); return desenharPendentes();
    }
    if (b.dataset.whats !== undefined) {
      // Tela de compartilhar do Android: aparecem os dois WhatsApp (normal e o do 2º número) e a pessoa escolhe o contato.
      const p = ps[b.dataset.whats], itens = paraImagem(p);
      if (!itens.length) return App.toast('⚠ Nenhum item com quantidade.');
      if (!await Envio.enviarImagem(nomeForn(p.forn), itens)) return; // cancelou: continua aguardando
      marcarEnviado(p); App.toast('✓ ' + nomeForn(p.forn) + ' marcado como enviado.');
    } else if (b.dataset.copiar !== undefined) {
      try { await navigator.clipboard.writeText(mensagem(ps[b.dataset.copiar])); App.toast('Copiado ✓. Depois de mandar, toque em "✓ Feito".'); }
      catch (err) { App.toast('⚠ Não deu para copiar neste celular.'); }
    } else if (b.dataset.cancelar !== undefined) {
      const p = ps[b.dataset.cancelar];
      if (!await App.confirmar('Tem certeza que quer cancelar o pedido de ' + nomeForn(p.forn) + '?\n\n' + p.itens.map(i => '• ' + App.nome(i.item) + ': ' + qtdTxt(i.item, i.pedir)).join('\n') + '\n\nEle sai desta lista e não vai para o fornecedor. A contagem continua valendo.', '✕ Cancelar pedido', 'Voltar')) return;
      marcarEnviado(p, true); App.toast('✓ Pedido de ' + nomeForn(p.forn) + ' cancelado.');
    } else if (b.dataset.feito !== undefined) {
      const p = ps[b.dataset.feito];
      if (!await App.confirmar('Tem certeza que o pedido já foi enviado para ' + nomeForn(p.forn) + '?', '✓ Feito', 'Voltar')) return;
      marcarEnviado(p); App.toast('✓ ' + nomeForn(p.forn) + ' marcado como enviado.');
    }
  });
  // Ajuste de quantidade num pedido pendente fica guardado no celular até enviar.
  function guardarEdicao(p) {
    const locais = JSON.parse(localStorage.getItem('hortiLocal') || '[]').filter(x => !(x.id === p.id && x.forn === p.forn));
    locais.push(p); localStorage.setItem('hortiLocal', JSON.stringify(locais));
  }

  // ---------- Massas ----------
  // Passo 1: alguém rodou hoje? Tradicional e Mini saem do MESMO balde (total de baldes por pessoa);
  //          Integral é contada em RECEITAS, sem fração de balde (Rodrigo, 31/12).
  // Passo 2: conte a geladeira agora (tudo, já com o que rodou hoje).
  // Rendimento e média não aparecem para a equipe: ficam na aba "Rodadas de massa" e no aviso da Gestão.
  const tipoM = m => /integral/i.test(m.item) ? 'integral' : /mini/i.test(m.item) ? 'mini' : /tradicional/i.test(m.item) ? 'trad' : 'outra';
  // A contagem é por pacote (CONFIG.MASSA_PACOTE); para a planilha vai em massas.
  const cada = m => (CONFIG.MASSA_PACOTE || {})[tipoM(m)] || 1;
  const pac = t => (CONFIG.MASSA_PACOTE || {})[t] || 1, emMassas = (v, t) => v == null || v < 0 ? null : Math.round(v * pac(t)); // o que se digita em pacotes, em massas
  const emPacotes = (n, c) => fmt(n / c) + (n / c === 1 ? ' pacote' : ' pacotes');
  const conta = n => n > 0 ? '= ' + fmt(n) + ' massas' : '';
  const txtTem = (n, m) => emPacotes(n, cada(m)) + ' (' + fmt(n) + ' massas)';
  // Ordem na tela: Tradicional, Mini e Integral.
  const ORDEM_M = ['trad', 'mini', 'integral', 'outra'];
  const ordenar = d => { if (d && d.massas) d.massas.sort((a, b) => ORDEM_M.indexOf(tipoM(a)) - ORDEM_M.indexOf(tipoM(b))); return d; };
  let rodou = null, integral = {};                     // integral: { quem, balde (receitas), discos }. Tudo que rodou fica aqui em massas (discos = massas)
  const rodOk = r => r.quem && r.baldes > 0 && (r.trad > 0 || r.mini > 0);
  const rodMeia = r => (r.baldes || r.trad || r.mini) && !rodOk(r);
  const intOk = () => integral.balde > 0 && integral.discos > 0 && integral.quem;
  const soma = c => rodadas.filter(rodOk).reduce((a, r) => a + (r[c] || 0), 0);
  const opQuem = sel => '<option value="">Quem rodou?</option>' + (CONFIG.USUARIOS || []).map(n => `<option${n === sel ? ' selected' : ''}>${esc(n)}</option>`).join('');
  // − número +: os botões mudam o campo do meio e avisam como se a pessoa tivesse digitado.
  const passos = (attrs, v, rot, vazio) => `<div class="linha-passo"><button type="button" class="btn-passo" data-mais="-1" aria-label="Menos, ${esc(rot)}">−</button><input class="campo num" inputmode="decimal" ${attrs} value="${fmt(v)}" placeholder="${vazio}" aria-label="${esc(rot)}"><button type="button" class="btn-passo" data-mais="1" aria-label="Mais, ${esc(rot)}">+</button></div>`;
  $('painelM').addEventListener('click', e => {
    const b = e.target.closest('[data-mais]'); if (!b) return;
    const i = b.parentNode.querySelector('input'); i.value = fmt(Math.max(0, (num(i.value) || 0) + Number(b.dataset.mais)));
    i.dispatchEvent(new Event('input', { bubbles: true }));
  });
  const campo = (rot, attrs, v) => `<div class="stepper"><span class="rot">${rot}</span>${passos(attrs, v, rot, '0')}</div>`;
  function desenharRod() {
    $('mRodou').querySelectorAll('.opcao').forEach(b => b.setAttribute('aria-pressed', String(rodou === (b.dataset.v === 'sim'))));
    $('mRodouSim').hidden = rodou !== true;
    if (rodou !== true) return;
    $('mRodLista').innerHTML = rodadas.map((r, i) => `<div class="rodada">
      <select class="campo" data-rod="${i}" data-campo="quem" aria-label="Quem rodou">${opQuem(r.quem)}</select>
      ${campo('Baldes (Tradicional e Mini juntas)', `data-rod="${i}" data-campo="baldes"`, r.baldes)}
      <div class="dois">${['trad', 'mini'].map(t => '<div>' + campo(t === 'trad' ? `Tradicional, pacotes de ${pac(t)}` : `Mini, pacotes de ${pac(t)}`, `data-rod="${i}" data-campo="${t}"`, r[t] == null ? null : r[t] / pac(t)) + `<small class="nota" data-conta="${t}">${conta(r[t])}</small></div>`).join('')}</div>
      ${rodadas.length > 1 ? `<button type="button" class="btn-link" data-rod-tirar="${i}">Tirar esta pessoa</button>` : ''}</div>`).join('');
    const tem = !!(dados && dados.massas.some(m => tipoM(m) === 'integral'));
    $('mIntegral').hidden = !tem;
    if (!tem) return;
    $('mIntReceitas').value = fmt(integral.balde);
    $('mIntResto').hidden = !(integral.balde > 0);
    $('mIntQuem').innerHTML = opQuem(integral.quem);
    $('mIntRot').textContent = 'Integral, pacotes de ' + pac('integral'); $('mIntDiscos').value = integral.discos == null ? '' : fmt(integral.discos / pac('integral')); $('mIntConta').textContent = conta(integral.discos);
  }
  $('mRodou').addEventListener('click', e => {
    const b = e.target.closest('.opcao'); if (!b) return;
    rodou = b.dataset.v === 'sim'; erroM('');
    if (rodou && !rodadas.some(r => r.quem)) rodadas = [{ quem: App.usuario() }];   // já vem com quem está usando
    if (rodou && !integral.quem) integral.quem = App.usuario();
    desenharRod();
  });
  $('mRodLista').addEventListener('change', e => { const s = e.target.closest('select[data-rod]'); if (s) rodadas[s.dataset.rod].quem = s.value; });
  $('mRodLista').addEventListener('input', e => { const i = e.target.closest('input[data-rod]'); if (!i) return; const c = i.dataset.campo, v = c === 'baldes' ? num(i.value) : emMassas(num(i.value), c); rodadas[i.dataset.rod][c] = v;
    const n = c !== 'baldes' && i.closest('.stepper').parentNode.querySelector('[data-conta]'); if (n) n.textContent = conta(v); });
  $('mRodLista').addEventListener('click', e => { const b = e.target.closest('[data-rod-tirar]'); if (b) { rodadas.splice(Number(b.dataset.rodTirar), 1); desenharRod(); } });
  $('mRodMais').onclick = () => { rodadas.push({}); desenharRod(); };
  $('mIntReceitas').oninput = () => { integral.balde = num($('mIntReceitas').value); $('mIntResto').hidden = !(integral.balde > 0); };
  $('mIntQuem').onchange = () => { integral.quem = $('mIntQuem').value; };
  $('mIntDiscos').oninput = () => { integral.discos = emMassas(num($('mIntDiscos').value), 'integral'); $('mIntConta').textContent = conta(integral.discos); };

  function rodeiDe(m) {
    if (!rodou) return 0;
    const t = tipoM(m);
    return t === 'trad' ? soma('trad') : t === 'mini' ? soma('mini') : t === 'integral' ? (intOk() ? integral.discos : 0) : 0;
  }
  function alertaMassa(m) {
    const v = massa[m.item] || {};
    if (v.tem == null) return '';
    const c = m.ultima == null || m.ultima === '' ? null : Number(m.ultima) + rodeiDe(m) - v.tem;
    if (c != null && c <= -cada(m)) return '<small class="nota forte">⚠ Tem mais do que ontem + o que rodou hoje. Confira a contagem.</small>';
    if (v.tem < m.min) return `<small class="nota forte">⚠ Abaixo do mínimo (${emPacotes(m.min, cada(m))}).</small>`;
    return '';
  }
  // Quanto rodar hoje e bater para amanhã: conta feita na planilha (Massas.gs). Só vale a do dia.
  function desenharPlano() {
    const p = dados && dados.plano, dia = new Date(Date.now() - 5 * 36e5).toLocaleDateString('sv-SE'), vale = p && p.dia === dia;
    $('mPlano').hidden = !dados;
    if (!dados) return;
    $('mPlano').innerHTML = !vale || p.semContagem ? '<b class="passo">Baldes de hoje</b><small class="nota">Envie a contagem das massas para o app calcular.</small>'
      : '<b class="passo">' + esc(p.hojeTxt) + '</b>' + (p.tardeTxt ? '<b class="passo">' + esc(p.tardeTxt) + '</b>' : '') + (p.alerta ? '<small class="nota forte">⚠ ' + esc(p.alerta) + '</small>' : '') + p.extra.map(t => '<small class="nota">' + esc(t) + '</small>').join('');
  }
  function desenharM() {
    if (!dados) return;
    desenharPlano();
    $('mLista').innerHTML = dados.massas.map(m => {
      const v = massa[m.item] || {};
      return `<div class="cartao" data-card="${esc(m.item)}">
        <div class="cartao-topo"><b>${esc(App.nome(m.item))}</b><small>pacote com ${cada(m)}</small></div>
        <div class="stepper"><span class="rot">Pacotes na geladeira agora</span>${passos(`data-massa="${esc(m.item)}"`, v.tem == null ? null : v.tem / cada(m), 'Pacotes de ' + App.nome(m.item), '?')}</div>
        <small class="nota" data-total="${esc(m.item)}">${v.tem == null ? '' : '= ' + fmt(v.tem) + ' massas'}</small>
        <div class="alerta-massa" data-alerta="${esc(m.item)}">${alertaMassa(m)}</div></div>`;
    }).join('');
    totalM(); mostrarFalta(guias.M);
  }
  // No fim: quantos pacotes e quantas massas isso dá.
  function totalM() {
    const l = dados.massas.filter(m => (massa[m.item] || {}).tem != null);
    $('mTotal').hidden = !l.length;
    $('mTotal').innerHTML = '<div class="cartao-topo"><b>Total na geladeira</b></div>' + l.map(m => `<div class="pend-linha"><span>${esc(App.nome(m.item))} <small>${emPacotes(massa[m.item].tem, cada(m))}</small></span><b>${fmt(massa[m.item].tem)} massas</b></div>`).join('') +
      `<div class="pend-linha total"><span>Todas</span><b>${fmt(l.reduce((s, m) => s + massa[m.item].tem, 0))} massas</b></div>`;
  }
  $('mLista').addEventListener('input', e => {
    const i = e.target.closest('input[data-massa]'); if (!i) return;
    const it = i.dataset.massa, m = dados.massas.find(x => x.item === it), p = num(i.value); massa[it] = { tem: p == null || p < 0 ? null : Math.round(p * cada(m)) };
    const tot = i.closest('.cartao').querySelector('[data-total]'); tot.textContent = massa[it].tem == null ? '' : '= ' + fmt(massa[it].tem) + ' massas';
    const box = [...document.querySelectorAll('.alerta-massa')].find(x => x.dataset.alerta === it);
    if (m && box) box.innerHTML = alertaMassa(m);
    totalM();
    mostrarFalta(guias.M);
  });
  function erroM(msg) { $('mErro').textContent = msg; $('mErro').hidden = !msg; if (msg) $('mRodadas').scrollIntoView({ block: 'center' }); }
  function zerarM() { guias.M.on = false; massa = {}; rodou = null; rodadas = [{}]; integral = {}; erroM(''); desenharRod(); desenharM(); }
  $('mEnviar').onclick = async () => {
    if (!dados) return erroM('Sem lista das massas. Abra com internet uma vez.');
    if (rodou === null) return erroM('Responda o passo 1: alguém rodou massa hoje?');
    if (rodou) {
      if (rodadas.some(r => rodMeia(r) || (r.quem === '' && (r.baldes || r.trad || r.mini))))
        return erroM('Passo 1: preencha quem rodou, os baldes e os pacotes (ou tire a pessoa).');
      if (integral.balde > 0 && !intOk()) return erroM('Passo 1: preencha quem rodou e os pacotes da Integral.');
      if (!rodadas.some(rodOk) && !intOk()) return erroM('Passo 1: preencha o que foi rodado, ou marque "Não".');
    }
    if (guias.M.faltam().length) { guias.M.on = false; return irFalta(guias.M); }
    erroM('');
    if (!await App.confirmar('Tem certeza que quer enviar a contagem das massas?\n\nNa geladeira agora:\n' + dados.massas.map(m => '• ' + App.nome(m.item) + ': ' + txtTem(massa[m.item].tem, m)).join('\n'), '✓ Enviar', 'Voltar')) return;
    const nomeDe = t => (dados.massas.find(m => tipoM(m) === t) || {}).item || '';
    const linhas = dados.massas.map(m => ({ item: m.item, rodei: rodeiDe(m), tem: massa[m.item].tem }));
    const rod = !rodou ? [] : rodadas.filter(rodOk).map(r => ({ quem: r.quem, massa: nomeDe('trad') || 'Massa Tradicional', baldes: r.baldes, discos: r.trad || 0, mini: r.mini || 0 }));
    if (rodou && intOk()) rod.push({ quem: integral.quem, massa: nomeDe('integral') || 'Massa Integral', baldes: integral.balde, discos: integral.discos, mini: 0 });
    await Fila.adicionar('massas', { quem: App.usuario(), quando: new Date().toISOString(), linhas, rodadas: rod });
    // Já mostra a nova contagem como "última" (mesmo sem internet).
    dados.massas.forEach(m => { m.ultima = massa[m.item].tem; m.ultimaData = new Date().toISOString(); });
    dados.plano = null; // a conta nova vem da planilha
    localStorage.setItem('dados', JSON.stringify(dados));
    zerarM();
    App.toast(navigator.onLine ? '✓ Massas registradas.' : '✓ Guardado no celular. Vai sozinho quando voltar a internet.');
    location.hash = '#inicio';
  };

  $('mLimpar').onclick = async () => { if (await App.confirmar('Tem certeza que quer apagar a contagem das massas que está na tela?')) zerarM(); };

  // ---------- Abrir a tela ----------
  async function abrir() {
    dados = ordenar(JSON.parse(localStorage.getItem('dados') || 'null'));
    $('hInfo').textContent = '';
    desenharH(); desenharRod(); desenharM();
    // Já tem a lista: dá para contar, e a nova entra por trás. Contagem ainda na fila: a do celular é mais nova que a da planilha.
    const minha = ++vez, era = localStorage.getItem('dados');
    if (navigator.onLine && CONFIG.APPS_SCRIPT_URL && !(dados && await Fila.pendente(['massas', 'horti']))) {
      try {
        const j = await App.ler('dados', null, !!dados), novo = JSON.stringify(j);
        if (dados) await App.semDigitar('hortifruti');
        if (minha !== vez || localStorage.getItem('dados') !== era) return; // saiu e voltou, ou enviou enquanto isso
        if (j.ok) { localStorage.setItem('dados', novo); if (novo === era) return; dados = ordenar(j); }
      } catch (e) { /* usa a guardada */ }
    }
    if (minha !== vez) return;
    $('hInfo').textContent = !dados ? '⚠ Sem internet e sem lista guardada. Abra com internet uma vez.'
      : navigator.onLine ? '' : '📴 Sem internet: usando a lista guardada. A contagem fica no celular e vai depois.';
    desenharH(); desenharRod(); desenharM();
  }
  // Veio da Rotina da loja: abre direto em Hortifruti ou Massas.
  document.addEventListener('click', e => { const a = e.target.closest('[data-horti]'); if (a) trocarAba(a.dataset.horti); });
  document.addEventListener('tela', e => { if (e.detail === 'hortifruti') abrir(); });
  if (!$('tela-hortifruti').hidden) abrir();
})();
