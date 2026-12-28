// Tela Pendências: equipe registra (o quê, tipo, urgente, foto opcional); a Gestão vê todas as abertas (urgentes primeiro, dias aberta); a equipe vê as que as colegas lançaram, para não repetir (as da Gestão não);
// só a Gestão marca como resolvida (com observação) e muda o urgente; cada pessoa corrige ou exclui o que lançou.
// Registrar e resolver passam pela fila offline; mudar uma que já existe precisa de internet.
(function () {
  const $ = id => document.getElementById(id);
  const esc = t => String(t == null ? '' : t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  let corrigindo = '', ocupado = false, tipo = '', urgente = null, foto = '', lista = { abertas: [], resolvidas: [], lembretes: [] };
  const FREQ = ['Toda semana', 'A cada 15 dias', 'Todo mês', 'A cada 2 meses', 'A cada 3 meses', 'A cada 5 meses', 'A cada 6 meses', 'Todo ano', 'Uma vez só'];
  const dm = iso => String(iso).slice(0, 10).split('-').reverse().join('/');

  // ---------- Formulário ----------
  $('pTipos').innerHTML = CONFIG.TIPOS_PENDENCIA.map(t => `<button type="button" class="opcao" aria-pressed="false">${esc(t)}</button>`).join('');
  function marcar(grupo, botao) { $(grupo).querySelectorAll('.opcao').forEach(x => x.setAttribute('aria-pressed', String(x === botao))); }
  $('pTipos').addEventListener('click', e => { const b = e.target.closest('.opcao'); if (b) { marcar('pTipos', b); tipo = b.textContent; } });
  $('pUrg').addEventListener('click', e => { const b = e.target.closest('.opcao'); if (b) { marcar('pUrg', b); urgente = b.dataset.v === '1'; } });
  ['pFoto'].forEach(id => $(id).addEventListener('change', async e => {
    const f = e.target.files[0]; if (!f) return;
    const nova = await App.lerFoto(f); if (!nova) { e.target.value = ''; return; }
    foto = nova; $('pPrevia').src = foto; $('pPrevia').hidden = false;
  }));
  function abrirCorrigir(p) { // o mesmo formulário, só com o texto e o tipo
    limpar(); corrigindo = p.id; tipo = p.tipo; $('pOque').value = p.oque;
    $('pTipos').querySelectorAll('.opcao').forEach(x => x.setAttribute('aria-pressed', String(x.textContent === tipo)));
    document.querySelectorAll('.pSoNova').forEach(x => { x.hidden = true; }); $('pSalvar').textContent = 'Salvar correção';
    $('formPend').hidden = false; $('pNovaBtn').hidden = true; $('formPend').scrollIntoView({ block: 'start' });
  }
  $('pNovaBtn').onclick = () => { $('formPend').hidden = false; $('pNovaBtn').hidden = true; $('pOque').focus(); };
  $('pCancelar').onclick = limpar;
  function erro(m) { $('pErro').textContent = m; $('pErro').hidden = !m; if (m) $('pErro').scrollIntoView({ block: 'center' }); }
  function limpar() {
    $('formPend').reset(); tipo = ''; urgente = null; foto = ''; corrigindo = ''; erro('');
    document.querySelectorAll('.pSoNova').forEach(x => { x.hidden = false; }); $('pSalvar').textContent = 'Registrar';
    $('pPrevia').hidden = true; $('formPend').hidden = true; $('pNovaBtn').hidden = false;
    document.querySelectorAll('#formPend .opcao').forEach(x => x.setAttribute('aria-pressed', 'false'));
  }
  $('formPend').addEventListener('submit', async e => {
    e.preventDefault();
    const oque = $('pOque').value.trim();
    if (oque.length < 3) return erro('Escreva o que aconteceu.');
    if (!tipo) return erro('Escolha o tipo.');
    if (corrigindo) {
      const id = corrigindo; erro('');
      if (await App.confirmar('Tem certeza que quer corrigir esta pendência?\n\n' + oque + '\n' + tipo, '✓ Salvar', 'Voltar') && await mudar({ op: 'corrigir', idPend: id, oque, tipo }, 'Corrigida.') && corrigindo === id) limpar();
      return;
    }
    if (urgente === null) return erro('Diga se é urgente.');
    erro('');
    if (!await App.confirmar('Tem certeza que quer registrar esta pendência?\n\n' + (urgente ? 'URGENTE: ' : '') + oque, '✓ Registrar', 'Voltar')) return;
    const dados = { quem: App.usuario(), quando: new Date().toISOString(), oque, tipo, urgente, foto };
    const id = await Fila.adicionar('pendencia', dados);
    // Aparece na lista na hora (mesmo sem internet), até a planilha devolver.
    const locais = JSON.parse(localStorage.getItem('pendLocal') || '[]');
    locais.push({ id, aberta: dados.quando, quem: dados.quem, oque, tipo, urgente, status: 'Aberta', local: true, daGestao: App.ehDono() });
    localStorage.setItem('pendLocal', JSON.stringify(locais.slice(-50)));
    App.toast(urgente ? '✓ Registrada. Urgente: a Gestão recebe e-mail agora.' : '✓ Pendência registrada.');
    limpar(); desenhar();
  });

  // ---------- Lista ----------
  const dias = iso => { const d = Math.floor((Date.now() - new Date(iso)) / 864e5); return d <= 0 ? 'hoje' : d === 1 ? 'há 1 dia' : `há ${d} dias`; };
  function abertas() {
    const resolvidasAqui = JSON.parse(localStorage.getItem('pendResolvidasAqui') || '[]');
    const ids = new Set(lista.abertas.map(p => p.id).concat(lista.resolvidas.map(p => p.id)));
    const locais = JSON.parse(localStorage.getItem('pendLocal') || '[]').filter(p => !ids.has(p.id));
    localStorage.setItem('pendLocal', JSON.stringify(locais));
    return [...locais, ...lista.abertas].filter(p => !resolvidasAqui.includes(p.id) && (App.ehGestao() || p.lembrete || p.quem === App.usuario() || p.daGestao === false)) // celular da loja: a lista guardada pode ser da Gestão
      .sort((a, b) => (b.urgente - a.urgente) || String(a.aberta).localeCompare(String(b.aberta)));
  }
  const verFoto = p => p.foto && /^https:\/\/(drive|docs)\.google\.com\//.test(p.foto) ? `<a class="btn-link" href="${esc(p.foto)}" target="_blank" rel="noopener">📷 ver foto</a>` : '';
  function cartao(p) { // resolvida
    return `<div class="cartao" data-id="${esc(p.id)}">${p.lembrete ? '<b class="selo">🔔 LEMBRETE</b>' : ''}
      <div class="cartao-topo"><b>${esc(p.oque)}</b>
        <small>${p.lembrete ? esc(p.freq) + ' • era para ' + dm(p.aberta) : esc(p.tipo) + ' • ' + esc(p.quem)} • resolvida ${dias(p.resolvida)}${p.por ? ' por ' + esc(p.por) : ''}</small>
        ${p.obs ? `<small>Obs.: ${esc(p.obs)}</small>` : ''}${verFoto(p)}</div>
    </div>`;
  }
  // Aberta: uma linha só (nome e ✓ ao lado). Tocar no nome abre detalhes, observação e o botão de concluir.
  let expandida = '';
  function linha(p) {
    const id = esc(p.id), sim = p.id === expandida, marca = App.ehGestao() && !p.local, d = p.lembrete ? '' : dias(p.aberta);
    const minha = !p.lembrete && !p.local && (App.ehDono() || p.quem === App.usuario()); // a planilha confere de novo
    return `<div class="pd-item" data-id="${id}">
      <div class="pd-linha"><button type="button" class="pd-nome" data-abrir="${id}" aria-expanded="${sim}">
        <span>${p.urgente ? '<b class="pd-urg">⚠ URGENTE</b> ' : ''}${p.lembrete ? '🔔 ' : ''}${esc(p.oque)}${d && d !== 'hoje' ? ` <small>${d}</small>` : ''}${p.local ? ' <small>⏳ enviando</small>' : ''}</span></button>
        ${marca ? `<button type="button" class="pd-ok" data-resolver="${id}" aria-label="${p.lembrete ? 'Já foi feito' : 'Marcar resolvida'}: ${esc(p.oque)}">✓</button>` : ''}</div>
      <div class="pd-det" ${sim ? '' : 'hidden'}>
        <small>${p.lembrete ? 'Lembrete • ' + esc(p.freq) + ' • era para ' + dm(p.aberta) : esc(p.tipo) + ' • ' + esc(p.quem) + ' • ' + d}</small>
        ${p.obs ? `<small>Obs.: ${esc(p.obs)}</small>` : ''}${verFoto(p)}
        ${marca ? `<div class="resolver"><input class="campo" placeholder="Obs. (opcional), depois toque no ✓" data-obs="${id}"></div>` : ''}
        ${App.ehDono() && minha ? `<div class="pd-op"><span>É urgente?</span>${[[1, 'Sim'], [0, 'Não']].map(o => `<button type="button" class="opcao" data-urg="${o[0]}" aria-pressed="${!!p.urgente === !!o[0]}">${o[1]}</button>`).join('')}</div>` : ''}
        ${minha ? '<div class="dois pd-mais"><button type="button" class="btn-acao" data-mudar="corrigir">✏ Corrigir</button><button type="button" class="btn-acao" data-mudar="excluir">🗑 Excluir</button></div>' : ''}</div>
    </div>`;
  }
  function desenhar() {
    const ab = abertas(), obs = {}, foco = (document.activeElement || {}).dataset;
    $('pAbertas').querySelectorAll('[data-obs]').forEach(x => { if (x.value) obs[x.dataset.obs] = x.value; }); // a lista se atualiza sozinha: não perder o que está sendo escrito
    const focoObs = foco && foco.obs;
    const gestao = App.ehGestao(), lemb = gestao ? [] : ab.filter(p => p.lembrete), todas = gestao ? [] : ab.filter(p => !p.lembrete), bloco = (t, l) => l.length ? `<h2 class="secao">${t}</h2><div class="cartao pd-lista">${l.map(linha).join('')}</div>` : '';
    $('pVeja').hidden = gestao || !todas.length; $('pTitAbertas').hidden = !gestao; document.querySelector('#tela-pendencias .resolvidas').hidden = !gestao;
    $('pTitAbertas').textContent = `Abertas (${ab.length})`;
    $('pAbertas').innerHTML = !gestao ? bloco('Lembretes', lemb) + (bloco('Já registradas (' + todas.length + ')', todas) || '<p class="info">Nenhuma registrada ainda.</p>') : ab.length ? `<div class="cartao pd-lista">${ab.map(linha).join('')}</div>` : '<p class="info">✓ Nada pendente agora.</p>';
    $('pAbertas').querySelectorAll('[data-obs]').forEach(x => { x.value = obs[x.dataset.obs] || ''; if (x.dataset.obs === focoObs) x.focus(); });
    lembretes();
    $('pResolvidas').innerHTML = lista.resolvidas.length ? lista.resolvidas.map(cartao).join('') : '<p class="info">Nenhuma ainda.</p>';
  }
  // Muda uma pendência que já está na planilha: só com internet. A resposta já traz a lista nova.
  async function mudar(d, msg) {
    if (ocupado) return false;
    if (!navigator.onLine) { App.toast('⚠ Precisa de internet para mudar a pendência.'); return false; }
    ocupado = true;
    let j; try { j = await App.comPin('pendenciaMudar', d); } catch (e) { App.toast('⚠ ' + App.motivo(e) + '. Tente de novo.'); return false; } finally { ocupado = false; }
    if (j.abertas) { receber(j); desenhar(); }
    if (!j.ok) { if (!j.sessao) App.toast('⚠ ' + (j.erro || 'Não consegui salvar.')); return false; }
    App.toast('✓ ' + msg); return true;
  }
  $('pAbertas').addEventListener('click', async e => {
    const m = e.target.closest('[data-urg], [data-mudar]');
    if (m) {
      const p = lista.abertas.find(x => x.id === m.closest('.pd-item').dataset.id); if (!p) return;
      if (m.dataset.urg) { const u = m.dataset.urg === '1'; if (u !== !!p.urgente) mudar({ op: 'urgente', idPend: p.id, urgente: u }, u ? 'Agora é urgente.' : 'Não é mais urgente.'); return; }
      if (m.dataset.mudar === 'corrigir') return abrirCorrigir(p);
      if (await App.confirmar('Tem certeza que quer excluir esta pendência? Não dá para desfazer.\n\n' + p.oque, '🗑 Excluir', 'Voltar') && await mudar({ op: 'excluir', idPend: p.id }, 'Excluída.') && corrigindo === p.id) limpar();
      return;
    }
    const n = e.target.closest('[data-abrir]');
    if (n) { // abre uma por vez
      expandida = expandida === n.dataset.abrir ? '' : n.dataset.abrir;
      $('pAbertas').querySelectorAll('.pd-item').forEach(x => {
        const sim = x.dataset.id === expandida; x.querySelector('.pd-det').hidden = !sim; x.querySelector('.pd-nome').setAttribute('aria-expanded', String(sim));
      });
      return;
    }
    const b = e.target.closest('[data-resolver]'); if (!b) return;
    const id = b.dataset.resolver;
    const obs = (document.querySelector(`[data-obs="${CSS.escape(id)}"]`) || {}).value || '';
    const lb = lista.abertas.find(p => p.id === id && p.lembrete), pend = lista.abertas.find(p => p.id === id) || {};
    if (!await App.confirmar(lb ? 'Tem certeza que já foi feito?\n\n' + lb.oque + (lb.freq === 'Uma vez só' ? '' : '\n\nO app marca a próxima data sozinho (' + lb.freq.toLowerCase() + ').') : 'Tem certeza que esta pendência foi resolvida?\n\n' + (pend.oque || ''), lb ? '✓ Já foi feito' : '✓ Resolvida', 'Voltar')) return;
    if (lb) await Fila.adicionar('lembreteFeito', { lembrete: lb.lembrete, prevista: lb.aberta.slice(0, 10), quem: App.usuario(), quando: new Date().toISOString(), obs: obs.trim() });
    else await Fila.adicionar('pendenciaResolvida', { idPend: id, quem: App.usuario(), obs: obs.trim() });
    const r = JSON.parse(localStorage.getItem('pendResolvidasAqui') || '[]'); r.push(id);
    localStorage.setItem('pendResolvidasAqui', JSON.stringify(r.slice(-100)));
    App.toast(lb ? '✓ Feito.' : '✓ Marcada como resolvida.'); desenhar();
  });

  // ---------- Lembretes automáticos (só o Rodrigo) ----------
  let freq = '', editandoL = '';
  $('lFreq').innerHTML = FREQ.map(t => `<button type="button" class="opcao" aria-pressed="false">${t}</button>`).join('');
  $('lFreq').addEventListener('click', e => { const b = e.target.closest('.opcao'); if (b) { marcar('lFreq', b); freq = b.textContent; } });
  function erroL(m) { $('lErro').textContent = m; $('lErro').hidden = !m; }
  function abrirL(l) {
    editandoL = l ? l.id : ''; freq = l ? l.freq : ''; erroL('');
    $('lOque').value = l ? l.oque : ''; $('lProxima').value = l ? l.proxima : '';
    $('lFreq').querySelectorAll('.opcao').forEach(x => x.setAttribute('aria-pressed', String(x.textContent === freq)));
    $('formLemb').hidden = false; $('pLembNovo').hidden = true; $('formLemb').scrollIntoView({ block: 'start' });
  }
  function fecharL() { $('formLemb').hidden = true; $('pLembNovo').hidden = false; editandoL = ''; }
  $('pLembNovo').onclick = () => abrirL(null);
  $('lCancelar').onclick = fecharL;
  function lembretes() {
    $('pLembretes').hidden = !App.ehDono();
    const l = lista.lembretes || [];
    $('pLembLista').innerHTML = l.length ? l.map(x => `<div class="cartao" data-lemb="${esc(x.id)}"><div class="cartao-topo"><b>${esc(x.oque)}</b><small>${esc(x.freq)} • próxima: ${dm(x.proxima)}${x.ultima ? ' • última: ' + dm(x.ultima) : ''}</small></div>
      <div class="dois"><button type="button" class="btn-acao" data-l="editar">✏ Mudar</button><button type="button" class="btn-acao" data-l="apagar">🗑 Apagar</button></div></div>`).join('') : '<p class="info">Nenhum lembrete ainda.</p>';
  }
  async function admL(d, msg) {
    if (!navigator.onLine) { App.toast('⚠ Precisa de internet para mudar os lembretes.'); return false; }
    let j; const solta = Carrega.abrir('Salvando');
    try { j = await (await fetch(CONFIG.APPS_SCRIPT_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ acao: 'lembreteAdm', dados: Object.assign({ token: (App.sessao() || {}).token }, d) }) })).json(); }
    catch (e) { App.toast('⚠ Sem conexão. Tente de novo.'); return false; } finally { solta(); }
    if (j.sessao) { App.sair(); App.toast('⚠ ' + j.erro); return false; }
    if (!j.ok) { App.toast('⚠ ' + (j.erro || 'Não consegui salvar.')); return false; }
    App.mudou(); receber(j); desenhar(); App.toast('✓ ' + msg); return true;
  }
  $('formLemb').addEventListener('submit', async e => {
    e.preventDefault();
    const oque = $('lOque').value.trim(), proxima = $('lProxima').value;
    if (oque.length < 3) return erroL('Escreva o que é para fazer.');
    if (!freq) return erroL('Escolha de quanto em quanto tempo.');
    if (!proxima) return erroL('Escolha a próxima data.');
    erroL('');
    if (!await App.confirmar('Tem certeza que quer salvar este lembrete?\n\n' + oque + '\n' + freq + ', próxima em ' + dm(proxima) + '\n' + 'Toda a equipe vê', '✓ Salvar', 'Voltar')) return;
    if (await admL({ op: 'salvar', id: editandoL, oque, freq, proxima, soGestao: false }, 'Lembrete salvo.')) fecharL();
  });
  $('pLembLista').addEventListener('click', async e => {
    const b = e.target.closest('[data-l]'); if (!b) return;
    const l = lista.lembretes.find(x => x.id === b.closest('[data-lemb]').dataset.lemb); if (!l) return;
    if (b.dataset.l === 'editar') return abrirL(l);
    if (await App.confirmar('Tem certeza que quer apagar o lembrete "' + l.oque + '"? O que já foi feito continua no histórico.', '🗑 Apagar', 'Voltar')) admL({ op: 'apagar', id: l.id }, 'Lembrete apagado.');
  });
  function receber(j) { lista = { abertas: j.abertas || [], resolvidas: j.resolvidas || [], lembretes: j.lembretes || [] }; // O que é só da Gestão não fica guardado no celular.
    const pub = l => l.filter(x => !x.soGestao); localStorage.setItem('pendencias', JSON.stringify({ abertas: pub(lista.abertas), resolvidas: lista.resolvidas, lembretes: pub(lista.lembretes) })); }

  async function carregar() {
    lista = JSON.parse(localStorage.getItem('pendencias') || '{"abertas":[],"resolvidas":[]}');
    desenhar();
    if (navigator.onLine && CONFIG.APPS_SCRIPT_URL) {
      try {
        const era = localStorage.getItem('pendencias'), j = await App.ler('pendencias', null, !!era);
        if (era) await App.semDigitar('pendencias');
        if (j.ok && localStorage.getItem('pendencias') === era) receber(j); // mudou uma enquanto isso: essa lista já ficou velha
      } catch (e) { /* usa a lista guardada */ }
    }
    $('pInfo').textContent = navigator.onLine ? '' : '📴 Sem internet: lista guardada no celular. O que registrar vai depois.';
    desenhar();
  }
  document.addEventListener('tela', e => { if (e.detail === 'pendencias') carregar(); });
  if (!$('tela-pendencias').hidden) carregar();
})();
