// Tela Buscar no depósito: 1) monta a lista (itens + quantidade); 2) manda a imagem (ou segue sem imagem);
// 3) depois de buscar, marca o que pegou; 4) diz por que não pegou o resto; 5) Dar baixa → só o que foi marcado vira Baixa. Várias listas por dia; tudo fica no celular até concluir.
(function () {
  const $ = id => document.getElementById(id);
  const esc = t => String(t == null ? '' : t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const num = v => { const n = Number(String(v).replace(',', '.')); return String(v).trim() === '' || isNaN(n) ? null : n; };
  const fmt = n => n == null ? '' : String(Math.round(n * 100) / 100).replace('.', ',');
  const nrm = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const passo = it => { const p = (CONFIG.PASSOS || []).find(x => new RegExp(x.re, 'i').test(it)); return p ? p.passo : 1; };
  let dados = null, listas = JSON.parse(localStorage.getItem('depListas') || '[]'), atual = null, busca = '';
  const guardar = () => localStorage.setItem('depListas', JSON.stringify(listas));
  const lista = () => dados ? (dados.itensDeposito || dados.itens) : [];
  const outros = () => dados ? (dados.outrosDeposito || []) : [];
  const info = it => (dados && (lista().find(x => x.item === it) || outros().find(x => x.item === it))) || { item: it, un: '', local: 'Outros itens' };
  // Lugar no depósito (para a lista de buscar); a tela de montar continua pelos lugares do quiosque.
  const SEM_LOCAL = 'Sem local definido';
  const lugar = it => dados && dados.locaisDep ? info(it).dep || SEM_LOCAL : info(it).local;
  let abertos = {}; // grupos (locais) abertos na tela de montar
  const hora = iso => new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

  let modoAtual = ''; // só volta ao topo quando troca de etapa, não a cada toque num item
  function mostrar(modo) { ['dInicio', 'dMontar', 'dPegar', 'dFalta'].forEach(id => { $(id).hidden = id !== modo; }); if (modo !== modoAtual) window.scrollTo(0, 0); modoAtual = modo; }

  // ---------- Início: listas abertas ----------
  function desenharInicio() {
    mostrar('dInicio');
    $('dAbertas').innerHTML = listas.length ? listas.map((l, i) => {
      const n = Object.keys(l.itens).length, ok = Object.keys(l.peguei || {}).length;
      return `<button type="button" class="botao-lista" data-abrir="${i}"><b>Lista das ${hora(l.criada)} • ${esc(l.quem)}</b><small>${n} ite${n > 1 ? 'ns' : 'm'} • ${l.enviada ? 'pegou ' + ok : 'falta enviar a imagem'}</small></button>`;
    }).join('') : '<p class="dica">Nenhuma lista aberta.</p>';
  }
  $('dNova').onclick = () => { const s = sugestao(); atual = { criada: new Date().toISOString(), quem: App.usuario(), itens: s, peguei: {}, sugeridos: Object.keys(s) }; montar(); };
  $('dAbertas').addEventListener('click', e => { const b = e.target.closest('[data-abrir]'); if (b) { atual = listas[Number(b.dataset.abrir)]; desenharPegar(); } });

  // ---------- Sugestão do dia ----------
  // O gasto de um dia (média do que foi buscado, quando houver; senão a base de dezembro), no máximo a ideal de hoje.
  // Se ontem ela buscou bem mais que o normal, o excesso sai da sugestão de hoje.
  const diaTxt = d => d.toLocaleDateString('sv-SE');
  function sugestao() {
    const hoje = new Date(), ontem = new Date(hoje - 864e5), d1 = ontem.getDay(), d2 = new Date(hoje - 2 * 864e5).getDay(), out = {};
    let u = null; try { u = JSON.parse(localStorage.getItem('depUltima') || 'null'); } catch (e) { /* sem a de ontem */ }
    // Uma sugestão por dia: depois da primeira baixa ou com lista aberta de hoje, a nova lista começa vazia.
    if ((u && u.dia === diaTxt(hoje)) || listas.some(l => diaTxt(new Date(l.criada)) === diaTxt(hoje))) return out;
    lista().forEach(i => {
      const base = CONFIG.SUGESTAO[i.item], teto = metaDe(i);
      if (base === undefined && i.media === undefined) return;
      let q = i.media !== undefined ? i.media : base ? base[d1] : teto;
      if (u && u.dia === diaTxt(ontem) && base) q -= Math.max(0, (u.itens[i.item] || 0) - base[d2]);
      if (teto != null) q = Math.min(q, teto);
      if (q > 0) out[i.item] = emPacote(i.item) ? paraPacotes(q, teto) : Math.round(q * 100) / 100;
    });
    return out;
  }

  // Frios vêm em pacotes de 2,5 ou 1 kg: a sugestão vira a combinação mais perto (no empate, a maior), sem passar do ideal.
  function paraPacotes(q, teto) {
    const [g, p] = CONFIG.PACOTES.kg, tem = [p, 2 * p];
    for (let a = 1; a <= Math.ceil(q / g) + 1; a++) tem.push(a * g, a * g + p);
    const cabem = tem.filter(v => teto == null || v <= teto);
    return (cabem.length ? cabem : [p]).reduce((m, v) => Math.abs(v - q) < Math.abs(m - q) || (Math.abs(v - q) === Math.abs(m - q) && v > m) ? v : m);
  }
  // "1 de 2,5 kg + 1 de 1 kg"
  function emTexto(kg) {
    const [g, p] = CONFIG.PACOTES.kg;
    for (let a = Math.floor(kg / g + 1e-9); a >= 0; a--) {
      const b = Math.round((kg - a * g) / p * 100) / 100;
      if (Number.isInteger(b)) return [a && a + ' de ' + fmt(g) + ' kg', b && b + ' de ' + fmt(p) + ' kg'].filter(Boolean).join(' + ');
    }
    return fmt(kg) + ' kg';
  }

  // ---------- 1. Montar ----------
  let original = '{}'; // como a lista estava ao abrir: "Limpar" e "Voltar sem salvar" voltam para ela
  function montar() { original = JSON.stringify(atual.itens); busca = ''; abertos = {}; $('dBusca').value = ''; desenharMontar(); }
  // Quanto deixar no quiosque hoje (sexta a domingo é mais). Item sem ideal definido mostra o mínimo antigo.
  const emPacote = it => new RegExp(CONFIG.PACOTES.re, 'i').test(it), metaDe = i => i.ideal ? i.ideal[[0, 5, 6].includes(new Date().getDay()) ? 1 : 0] : null;
  const botoesPacote = (it, attr, v) => '<div class="pacotes">' + CONFIG.PACOTES.kg.map(k => '<button type="button" class="btn-acao" data-' + attr + '="' + esc(it) + '" data-kg="' + k + '">+ ' + fmt(k) + ' kg</button>').join('') +
    (v ? '<button type="button" class="btn-link" data-' + attr + '="' + esc(it) + '" data-kg="0">Zerar</button>' : '') + '</div>';
  const soma = (atualKg, kg) => kg ? Math.round(((atualKg || 0) + kg) * 100) / 100 : 0;
  function doDia(i) {
    if (!i.ideal) return i.min != null && !isNaN(i.min) ? ' • mínimo no quiosque: ' + fmt(i.min) : '';
    const v = metaDe(i);
    return ' • <strong>' + (v == null ? 'só se precisar' : 'ideal hoje: ' + (!emPacote(i.item) ? fmt(v) : v === 1 ? '1 pacote' : fmt(v) + ' kg')) + '</strong>';
  }
  function linhaItem(i) {
    const v = atual.itens[i.item];
    if (emPacote(i.item)) {
      const meta = metaDe(i);
      return `<div class="item-cont em-pacote${v ? ' feito' : ''}"><div class="nome"><b>${esc(App.nome(i.item))}</b><small>${esc(App.detalhe(i.item, i.un))}${doDia(i)}</small></div>
        <b class="qtd-grande">${fmt(v || 0)} kg${meta != null && v >= meta ? ' ✓ meta' : ''}</b>${botoesPacote(i.item, 'pac', v)}</div>`;
    }
    return `<div class="item-cont${v ? ' feito' : ''}"><div class="nome"><b>${esc(App.nome(i.item))}</b><small>${esc(App.detalhe(i.item, i.un))}${doDia(i)}</small></div>
        <div class="cont-acoes"><div class="linha-passo mini">
          <button type="button" class="btn-passo" data-item="${esc(i.item)}" data-d="-1" aria-label="Menos">−</button>
          <input class="campo num" inputmode="decimal" data-item="${esc(i.item)}" value="${fmt(v)}" placeholder="0" aria-label="Quantidade de ${esc(App.nome(i.item))}">
          <button type="button" class="btn-passo" data-item="${esc(i.item)}" data-d="1" aria-label="Mais">+</button></div></div></div>`;
  }
  // Sem busca: grupos por local (Caixa, Geladeira…) que abrem e fecham ao tocar no nome. Com busca: lista corrida (inclui itens fora da lista).
  function desenharMontar() {
    mostrar('dMontar');
    const q = nrm(busca).trim();
    const escolhidos = Object.keys(atual.itens);
    $('dIr').disabled = !escolhidos.length;
    $('dLimparMontar').hidden = JSON.stringify(atual.itens) === original;
    $('dLimparMontar').textContent = original === '{}' ? '🗑 Limpar' : '↩ Voltar para a lista original';
    $('dResumo').textContent = escolhidos.length ? `Na lista: ${escolhidos.length} ite${escolhidos.length > 1 ? 'ns' : 'm'}` : 'Toque no nome do lugar para abrir. Depois toque em + nos itens.';
    if (q) {
      const achou = lista().concat(outros()).filter(i => nrm(i.item + ' ' + App.nome(i.item)).includes(q));
      $('dItens').innerHTML = achou.map(linhaItem).join('') || '<p class="dica">Nenhum item com esse nome.</p>';
      return;
    }
    const grupos = [], sug = atual.sugeridos || [], doTopo = lista().filter(i => sug.includes(i.item));
    lista().filter(i => !sug.includes(i.item)).forEach(i => { let g = grupos.find(x => x.local === i.local); if (!g) grupos.push(g = { local: i.local, itens: [] }); g.itens.push(i); });
    $('dItens').innerHTML = (doTopo.length ? '<h2 class="secao">Sugerido para hoje: confira e mude se precisar</h2>' + doTopo.map(linhaItem).join('') + '<h2 class="secao">Conferir se falta</h2>' : '') + grupos.map(g => {
      const n = g.itens.filter(i => atual.itens[i.item]).length, ab = !!abertos[g.local];
      return `<button type="button" class="grupo-cab${ab ? ' aberto' : ''}${n ? ' tem' : ''}" data-grupo="${esc(g.local)}" aria-expanded="${ab}">
          <span class="seta" aria-hidden="true">${ab ? '▾' : '▸'}</span><b>${esc(g.local)}</b><small>${n ? '✓ ' + n + ' na lista' : g.itens.length + (g.itens.length > 1 ? ' itens' : ' item')}</small></button>` +
        (ab ? `<div class="grupo-corpo">${g.itens.map(linhaItem).join('')}<button type="button" class="btn-link grupo-fechar" data-grupo="${esc(g.local)}">▴ Fechar ${esc(g.local)}</button></div>` : '');
    }).join('');
  }
  $('dItens').addEventListener('click', e => {
    const g = e.target.closest('[data-grupo]'); if (!g) return;
    const k = g.dataset.grupo; abertos[k] = !abertos[k]; desenharMontar();
    if (!abertos[k]) { const c = [...$('dItens').querySelectorAll('.grupo-cab')].find(b => b.dataset.grupo === k); if (c) c.scrollIntoView({ block: 'start' }); }
  });
  $('dBusca').addEventListener('input', () => { busca = $('dBusca').value; desenharMontar(); $('dBusca').focus(); });
  function por(it, v) { if (v > 0) atual.itens[it] = v; else delete atual.itens[it]; }
  $('dItens').addEventListener('click', e => {
    const b = e.target.closest('.btn-passo'); if (!b) return;
    const it = b.dataset.item; por(it, Math.max(0, Math.round(((atual.itens[it] || 0) + Number(b.dataset.d) * passo(it)) * 100) / 100));
    desenharMontar();
  });
  $('dItens').addEventListener('click', e => {
    const b = e.target.closest('[data-pac]'); if (!b) return;
    por(b.dataset.pac, soma(atual.itens[b.dataset.pac], Number(b.dataset.kg))); desenharMontar();
  });
  $('dItens').addEventListener('change', e => { const i = e.target.closest('input[data-item]'); if (i) { por(i.dataset.item, num(i.value) || 0); desenharMontar(); } });
  $('dIr').onclick = () => {
    if (!Object.keys(atual.itens).length) return App.toast('⚠ Coloque pelo menos 1 item.');
    if (!listas.includes(atual)) listas.push(atual);
    if (JSON.stringify(atual.itens) !== original) atual.enviada = false; // mudou a lista: a imagem antiga não vale mais
    Object.keys(atual.peguei).forEach(it => { if (!atual.itens[it]) delete atual.peguei[it]; });
    guardar(); desenharPegar();
  };
  $('dLimparMontar').onclick = async () => {
    if (original === '{}' && !await App.confirmar('Tem certeza que quer tirar todos os itens escolhidos?', '🗑 Limpar', 'Voltar')) return;
    atual.itens = JSON.parse(original); desenharMontar();
  };
  $('dCancelarMontar').onclick = () => {
    atual.itens = JSON.parse(original);
    if (listas.includes(atual)) desenharPegar(); else { atual = null; desenharInicio(); }
  };

  // ---------- 2. No depósito: marcar o que pegou ----------
  function emOrdem(itens) {
    const ord = it => { const i = dados ? lista().findIndex(x => x.item === it) : -1; return i < 0 ? 9999 : i; };
    const andar = (dados && dados.locaisDep) || [];
    const pos = it => { if (!andar.length) return 0; const l = lugar(it), i = andar.indexOf(l); return l === SEM_LOCAL ? 999 : i < 0 ? 998 : i; };
    return itens.sort((a, b) => pos(a) - pos(b) || (andar.length ? lugar(a).localeCompare(lugar(b)) : 0) || ord(a) - ord(b));
  }
  function desenharPegar() {
    mostrar('dPegar');
    const itens = emOrdem(Object.keys(atual.itens)), env = !!atual.enviada;
    let local = '';
    $('dLista').innerHTML = itens.map(it => {
      const inf = info(it), pegou = atual.peguei[it] != null;
      const cab = lugar(it) !== local ? `<h2 class="secao">${esc(local = lugar(it))}</h2>` : '';
      return cab + `<div class="pegar${pegou ? ' feito' : ''}${env ? '' : ' so-ver'}">
        ${!env ? '' : `<button type="button" class="check-grande" data-pegar="${esc(it)}" aria-pressed="${pegou}" aria-label="${pegou ? 'Peguei' : 'Ainda não peguei'}, ${esc(App.nome(it))}">${pegou ? '✓' : ''}</button>`}
        <span><b>${esc(App.nome(it))}</b><small>${esc(emPacote(it) ? emTexto(atual.itens[it]) : App.detalhe(it, inf.un))}</small></span>
        ${env && emPacote(it) ? `<b class="qtd-grande">${pegou ? 'peguei ' + fmt(atual.peguei[it]) : fmt(atual.itens[it])} kg</b>${botoesPacote(it, 'pg', pegou)}</div>` : pegou && env ? `<div class="linha-passo mini"><button type="button" class="btn-passo" data-p="${esc(it)}" data-d="-1" aria-label="Pegou menos">−</button><b class="qtd-grande">${fmt(atual.peguei[it])}</b><button type="button" class="btn-passo" data-p="${esc(it)}" data-d="1" aria-label="Pegou mais">+</button></div>`
          : `<b class="qtd-grande">${fmt(atual.itens[it])}${emPacote(it) ? ' kg' : ''}</b>`}${env && emPacote(it) ? '' : '</div>'}`;
    }).join('');
    const n = Object.keys(atual.peguei).length;
    // Uma coisa de cada vez: primeiro a imagem; o "Dar baixa" só aparece depois.
    $('dAntes').hidden = env; $('dDepois').hidden = !env; $('dReenviar').hidden = !env;
    $('dPasso').hidden = env; $('dAviso').hidden = !env;
    $('dProg').hidden = !env; $('dProg').textContent = `Pegou ${n} de ${itens.length}`;
    $('dConcluir').disabled = !n; $('dConcluir').textContent = n ? '✓ Já busquei e conferi: dar baixa' : 'Marque o que pegou para dar baixa';
    $('dDesmarcar').hidden = !n;
    $('dTudo').hidden = n === itens.length;
  }
  $('dLista').addEventListener('click', e => {
    const c = e.target.closest('[data-pegar]'), m = e.target.closest('[data-p]'), g = e.target.closest('[data-pg]');
    if (g) { const it = g.dataset.pg, v = soma(atual.peguei[it], Number(g.dataset.kg)); if (v > 0) atual.peguei[it] = v; else delete atual.peguei[it]; guardar(); desenharPegar(); }
    if (c) { const it = c.dataset.pegar; if (atual.peguei[it] != null) delete atual.peguei[it]; else atual.peguei[it] = atual.itens[it]; guardar(); desenharPegar(); }
    if (m) {
      const it = m.dataset.p, v = Math.round(((atual.peguei[it] || 0) + Number(m.dataset.d) * passo(it)) * 100) / 100;
      if (v > 0) atual.peguei[it] = v; else delete atual.peguei[it]; guardar(); desenharPegar();
    }
  });
  $('dTudo').onclick = () => { Object.keys(atual.itens).forEach(it => { if (atual.peguei[it] == null) atual.peguei[it] = atual.itens[it]; }); guardar(); desenharPegar(); };
  $('dEditar').onclick = montar;
  $('dDesmarcar').onclick = async () => { if (await App.confirmar('Tem certeza que quer desmarcar tudo e voltar para a lista original?', '↩ Desmarcar', 'Voltar')) { atual.peguei = {}; guardar(); desenharPegar(); } };
  // Manda a lista como imagem, separada por lugar (mesmo visual das outras imagens do app).
  async function enviarImg() {
    const itens = emOrdem(Object.keys(atual.itens)).map(it => { const i = info(it); return { item: it, un: i.un, qtd: atual.itens[it], grupo: lugar(it), det: emPacote(it) ? emTexto(atual.itens[it]) : '' }; });
    const l = atual;
    if (!await Envio.enviarImagem('', itens, { titulo: 'BUSCAR NO DEPÓSITO', fim: ' · lista de ' + (l.quem || App.usuario()), nome: 'Buscar no deposito' })) return;
    if (!l.enviada) liberar(l);
  }
  function liberar(l) { l.enviada = true; guardar(); if (atual === l && !$('dPegar').hidden) { desenharPegar(); window.scrollTo(0, 0); } }
  $('dEnviarImg').onclick = $('dReenviar').onclick = enviarImg;
  $('dSemImagem').onclick = () => liberar(atual);
  $('dConcluir').onclick = () => {
    if (!Object.keys(atual.peguei).length) return;
    if (naoPegou().length) desenharFalta(); else darBaixa();
  };

  // ---------- 3. O que não pegou: por quê? ----------
  const MOTIVOS = ['Não tem no depósito', 'Não precisa mais', 'Outro motivo'];
  const naoPegou = () => emOrdem(Object.keys(atual.itens).filter(it => atual.peguei[it] == null));
  const motivoDe = it => { const m = (atual.motivos || {})[it]; return !m ? '' : m.op === 'Outro motivo' ? (m.txt || '').trim() : m.op; };
  function desenharFalta() {
    mostrar('dFalta');
    const f = naoPegou(), m = atual.motivos = atual.motivos || {};
    $('dFaltaTit').textContent = f.length === 1 ? 'Você não pegou 1 item. Por quê?' : `Você não pegou ${f.length} itens. Por quê?`;
    $('dFaltaLista').innerHTML = f.map(it => { const x = m[it] || {};
      return `<div class="cartao" data-falta="${esc(it)}"><b>${esc(App.nome(it))}</b> <small>pediu ${fmt(atual.itens[it])} • ${esc(App.detalhe(it, info(it).un))}</small>
        <div class="opcoes">${MOTIVOS.map((o, k) => `<button type="button" class="opcao${k ? '' : ' larga-1'}" data-motivo="${o}" aria-pressed="${x.op === o}">${o}</button>`).join('')}</div>
        ${x.op === 'Outro motivo' ? `<input class="campo" data-txt value="${esc(x.txt || '')}" placeholder="Escreva o motivo" aria-label="Motivo de ${esc(App.nome(it))}">` : ''}</div>`; }).join('');
    $('dFaltaErro').hidden = true;
  }
  $('dFaltaLista').addEventListener('click', e => {
    const b = e.target.closest('[data-motivo]'); if (!b) return;
    const it = b.closest('[data-falta]').dataset.falta;
    atual.motivos[it] = { op: b.dataset.motivo, txt: (atual.motivos[it] || {}).txt || '' }; guardar(); desenharFalta();
    if (b.dataset.motivo === 'Outro motivo') { const c = [...$('dFaltaLista').children].find(x => x.dataset.falta === it); c.querySelector('[data-txt]').focus(); }
  });
  $('dFaltaLista').addEventListener('input', e => { if (e.target.dataset.txt !== undefined) { atual.motivos[e.target.closest('[data-falta]').dataset.falta].txt = e.target.value; guardar(); } });
  $('dFaltaVoltar').onclick = desenharPegar;
  $('dFaltaOk').onclick = () => {
    const sem = naoPegou().filter(it => !motivoDe(it));
    if (sem.length) { $('dFaltaErro').textContent = 'Falta o motivo de: ' + sem.map(App.nome).join(', ') + '.'; $('dFaltaErro').hidden = false; $('dFaltaErro').scrollIntoView({ block: 'center' }); return; }
    darBaixa();
  };

  // ---------- 4. Conferência final e baixa ----------
  async function darBaixa() {
    const pegou = emOrdem(Object.keys(atual.peguei)), falta = naoPegou();
    const txt = 'Vai sair do estoque:\n' + pegou.map(it => '• ' + App.comDetalhe(it) + ' – ' + fmt(atual.peguei[it])).join('\n') +
      (falta.length ? '\n\nNão pegou (fica no estoque):\n' + falta.map(it => '• ' + App.nome(it) + ': ' + motivoDe(it)).join('\n') : '') + '\n\nTem certeza?';
    if (!(await App.confirmar(txt, '✓ Dar baixa', 'Voltar'))) return desenharPegar();
    await Fila.adicionar('deposito', { quem: App.usuario(), quando: new Date().toISOString(), itens: pegou.map(it => ({ item: it, qtd: atual.peguei[it] })),
      faltaram: falta.map(it => ({ item: it, qtd: atual.itens[it], motivo: motivoDe(it) })) });
    // o que saiu hoje, para a sugestão de amanhã
    let u = null; try { u = JSON.parse(localStorage.getItem('depUltima') || 'null'); } catch (e) { /* começa de novo */ }
    if (!u || u.dia !== diaTxt(new Date())) u = { dia: diaTxt(new Date()), itens: {} };
    pegou.forEach(it => { u.itens[it] = (u.itens[it] || 0) + atual.peguei[it]; });
    localStorage.setItem('depUltima', JSON.stringify(u));
    listas = listas.filter(l => l !== atual); guardar(); atual = null;
    App.toast(navigator.onLine ? '✓ Baixa registrada.' : '✓ Guardado no celular. Vai sozinho quando voltar a internet.');
    desenharInicio();
  }
  $('dApagar').onclick = async () => {
    if (await App.confirmar('Tem certeza que quer apagar esta lista? Nada sai do estoque.')) { listas = listas.filter(l => l !== atual); guardar(); atual = null; desenharInicio(); }
  };

  async function abrir() {
    dados = JSON.parse(localStorage.getItem('contagemDados') || 'null');
    desenharInicio();
    if (navigator.onLine && CONFIG.APPS_SCRIPT_URL) {
      try {
        const era = JSON.stringify(dados), j = await App.ler('contagem', null, !!dados), novo = JSON.stringify(j);
        if (j.ok) { if (dados) await App.semDigitar('deposito'); localStorage.setItem('contagemDados', novo); if (novo === era) return; dados = j; }
      } catch (e) { /* guardada */ }
    }
    $('dInfo').textContent = !dados ? '⚠ Sem internet e sem lista de itens guardada. Abra com internet uma vez.' : '';
    if (!$('dMontar').hidden) desenharMontar();
  }
  document.addEventListener('tela', e => { if (e.detail === 'deposito') abrir(); });
  if (!$('tela-deposito').hidden) abrir();
})();
