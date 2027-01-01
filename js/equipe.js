// Entrada com PIN ("Quem está usando?") e os painéis Senhas e Equipe dos Ajustes (só Gestão).
// O PIN é conferido na planilha. Depois do 1º acesso com internet, o celular guarda só um código embaralhado para conferir sem internet.
(function () {
  const $ = id => document.getElementById(id);
  const esc = t => String(t == null ? '' : t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  let eq = JSON.parse(localStorage.getItem('equipe') || 'null');
  let grupo = '', alvo = null, digitos = '', primeiro = '', criando = false, ocupado = false;
  const tamanho = p => p.papel === 'Equipe' ? 4 : 6;

  async function post(acao, dados, espera) { // espera: texto do cartão; sem ele, vai por trás
    const solta = espera ? Carrega.abrir(espera) : () => {};
    try {
      const r = await fetch(CONFIG.APPS_SCRIPT_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ acao, dados }) });
      return await r.json();
    } finally { solta(); }
  }
  function guardar(j) {
    // A lista aberta (tela do PIN) não traz quem é diarista: mantém o que a Gestão já tinha recebido.
    if (eq) j.pessoas.forEach(p => { const a = eq.pessoas.find(x => x.id === p.id); if (p.diarista === undefined && a && a.diarista !== undefined) p.diarista = a.diarista; });
    if (eq && j.ajustes && !j.ajustes.alertas && (eq.ajustes || {}).alertas) j.ajustes.alertas = eq.ajustes.alertas; // idem para os alertas incluídos
    eq = { pessoas: j.pessoas, ajustes: j.ajustes }; localStorage.setItem('equipe', JSON.stringify(eq)); App.usarEquipe();
    // PIN zerado, nome desativado ou papel trocado: o que este celular sabia não vale mais.
    const pins = lerPins(); let mudou = false;
    Object.keys(pins).forEach(id => { const p = eq.pessoas.find(x => x.id === id); if (!p || !p.ativo || !p.temPin) { delete pins[id]; mudou = true; } });
    if (mudou) localStorage.setItem('pins', JSON.stringify(pins));
    const s = App.sessao(), eu = s && eq.pessoas.find(x => x.id === s.id);
    if (s && (!eu || !eu.ativo || !eu.temPin || eu.papel !== s.papel)) App.sair();
    else if (s && eu.nome !== s.nome) App.entrar(Object.assign({}, s, { nome: eu.nome }));
  }
  // geracao: muda quando alguém entra, cria PIN ou mexe na equipe. Resposta pedida antes disso está velha e é jogada fora
  // (senão o celular "esquecia" o PIN recém-criado e pedia para criar de novo).
  let geracao = 0;
  async function atualizar(gestao) {
    if (!navigator.onLine || !CONFIG.APPS_SCRIPT_URL) return;
    const g = geracao;
    try { const j = gestao ? await App.ler('equipe', null, !!eq) : await (await fetch(CONFIG.APPS_SCRIPT_URL + '?acao=equipe')).json(); if (j.ok && Array.isArray(j.pessoas) && g === geracao) guardar(j); } catch (e) { /* usa a guardada */ }
  }

  // ---------- Conferência sem internet ----------
  const lerPins = () => JSON.parse(localStorage.getItem('pins') || '{}');
  const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
  async function codigo(pin, sal) {
    const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
    return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', iterations: 200000, salt: new TextEncoder().encode(sal) }, k, 256));
  }
  async function lembrar(id, pin) {
    try { const sal = hex(crypto.getRandomValues(new Uint8Array(16))), p = lerPins(); p[id] = { sal, cod: await codigo(pin, sal), erros: 0 }; localStorage.setItem('pins', JSON.stringify(p)); } catch (e) { /* só não entra sem internet */ }
  }
  async function conferirSemInternet(p, pin) {
    const pins = lerPins(), g = pins[p.id];
    if (!g) return { ok: false, erro: 'Sem internet. O 1º acesso neste celular precisa de internet.' };
    if (g.erros >= 5) return { ok: false, erro: 'Muitas tentativas. Conecte à internet para entrar.' };
    if (await codigo(pin, g.sal) !== g.cod) { g.erros++; localStorage.setItem('pins', JSON.stringify(pins)); return { ok: false, erro: 'PIN errado.' }; }
    g.erros = 0; localStorage.setItem('pins', JSON.stringify(pins));
    return { ok: true, pessoa: { id: p.id, nome: p.nome, papel: p.papel }, token: '' };
  }

  // ---------- Quem está usando? ----------
  function desenharQuem() {
    const ativos = eq ? eq.pessoas.filter(p => p.ativo && (p.papel === 'Equipe') === (grupo === 'equipe')) : [];
    // Primeiro Gestão ou Funcionários, depois o nome, depois o PIN.
    $('qGrupos').hidden = !!alvo || !!grupo; $('qNomes').hidden = $('qGrupoVoltar').hidden = !!alvo || !grupo; $('qPin').hidden = !alvo;
    $('qH1').textContent = !grupo ? 'Quem está usando?' : grupo === 'gestao' ? 'Gestão' : 'Funcionários'; $('qH1').hidden = !!alvo;
    if (!alvo) {
      $('qNomes').innerHTML = ativos.length ? ativos.map(p => `<button type="button" class="opcao q-nome" data-id="${esc(p.id)}"><b>${esc(p.nome)}</b><small>${p.papel === 'Equipe' ? '' : p.papel === 'Gestão' ? 'Sócio' : esc(p.papel)}${p.temPin ? '' : (p.papel === 'Equipe' ? '' : ' • ') + '1º acesso'}</small></button>`).join('')
        : eq ? '<p class="info">Nenhum nome ativo aqui. A Gestão inclui em Ajustes.</p>' : `<p class="info">${navigator.onLine ? '⏳ Carregando os nomes…' : '⚠ Sem internet. Abra o app com internet uma vez.'}</p>`;
      return;
    }
    const n = tamanho(alvo);
    $('qTit').textContent = 'Oi, ' + alvo.nome + '!';
    $('qTxt').textContent = criando ? (primeiro ? 'Digite o mesmo PIN de novo.' : 'Crie o seu PIN de ' + n + ' números. Só você sabe.') : 'Digite o seu PIN.';
    $('qPontos').innerHTML = Array.from({ length: n }, (_, i) => `<span class="${i < digitos.length ? 'cheio' : ''}"></span>`).join('');
    $('qPontos').setAttribute('aria-label', digitos.length + ' de ' + n + ' números');
  }
  function erroQ(m) { $('qErro').textContent = m || ''; $('qErro').hidden = !m; }
  function escolher(p) { alvo = p; criando = !!p && !p.temPin; digitos = primeiro = ''; erroQ(''); desenharQuem(); }
  $('qNomes').addEventListener('click', e => { const b = e.target.closest('[data-id]'); if (b) escolher(eq.pessoas.find(p => p.id === b.dataset.id)); });
  $('qGrupos').addEventListener('click', e => { const b = e.target.closest('[data-g]'); if (b) { grupo = b.dataset.g; desenharQuem(); } });
  $('qGrupoVoltar').onclick = () => { grupo = ''; desenharQuem(); };
  $('qVoltar').onclick = () => { if (!ocupado) escolher(null); };
  function tecla(t) {
    if (ocupado || !alvo) return;
    erroQ('');
    if (t === '<') digitos = digitos.slice(0, -1); else if (digitos.length < tamanho(alvo)) digitos += t;
    desenharQuem();
    if (digitos.length === tamanho(alvo)) completar();
  }
  $('qTeclas').innerHTML = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '<'].map(t => t ? `<button type="button" class="btn-passo" data-t="${t}"${t === '<' ? ' aria-label="Apagar"' : ''}>${t === '<' ? '⌫' : t}</button>` : '<span></span>').join('');
  // Conta no encostar do dedo, não no soltar: digitando rápido, um dedo encosta antes de o outro sair e o navegador não gera o "click".
  // preventDefault: o mesmo toque não vira click depois (contaria duas vezes ou tocaria na tela seguinte). O click fica para mouse, teclado e leitor de tela.
  $('qTeclas').addEventListener('touchstart', e => { e.preventDefault(); for (const t of e.changedTouches) { const b = t.target.closest('[data-t]'); if (b) tecla(b.dataset.t); } }, { passive: false });
  $('qTeclas').addEventListener('click', e => { const b = e.target.closest('[data-t]'); if (b) tecla(b.dataset.t); });
  document.addEventListener('keydown', e => { if ($('tela-quem').hidden || !alvo) return; if (/^\d$/.test(e.key)) tecla(e.key); else if (e.key === 'Backspace') tecla('<'); });
  async function completar() {
    const pin = digitos, p = alvo;
    if (criando && !primeiro) { primeiro = pin; digitos = ''; desenharQuem(); return; }
    if (criando && primeiro !== pin) { primeiro = digitos = ''; erroQ('Os dois não ficaram iguais. Comece de novo.'); desenharQuem(); return; }
    ocupado = true; geracao++; $('qTxt').textContent = '⏳ Conferindo…';
    let j;
    // Quem já entrou neste celular: confere aqui mesmo, sem esperar a internet. A planilha confirma por trás.
    // confirmarDepois vem antes de entrou: a tela que abre já espera essa confirmação para pedir os dados.
    if (!criando && lerPins()[p.id]) { const l = await conferirSemInternet(p, pin); if (l.ok) { ocupado = false; digitos = primeiro = ''; confirmarDepois(p, pin); entrou(l, p); return; } j = l; }
    if (j && !navigator.onLine) { /* fica a resposta do celular */ }
    else if (!navigator.onLine) j = criando ? { ok: false, erro: 'Sem internet. O 1º acesso precisa de internet.' } : await conferirSemInternet(p, pin);
    else {
      try { j = await post('entrar', { id: p.id, pin, novo: criando }, 'Conferindo o PIN'); }
      catch (e) { j = criando ? { ok: false, erro: 'Sem conexão. Tente de novo.' } : await conferirSemInternet(p, pin); } // wi-fi sem internet
    }
    if (j.ok && j.token) await lembrar(p.id, pin);
    ocupado = false; digitos = primeiro = ''; geracao++;
    if (j.ok) { falta = null; return entrou(j, p); }
    if (j.criar || j.temPin) { marcarPin(p.id, !!j.temPin); criando = !j.temPin; }
    erroQ(j.erro || 'Não deu certo. Tente de novo.'); desenharQuem();
  }
  function marcarPin(id, tem) { const x = eq.pessoas.find(q => q.id === id); if (x) x.temPin = tem; if (alvo) alvo.temPin = tem; localStorage.setItem('equipe', JSON.stringify(eq)); }
  function entrou(j, p) { marcarPin(p.id, true); alvo = null; App.entrar(Object.assign({}, j.pessoa, { token: j.token || '' })); App.voltar(j.pessoa.id); }
  let confirmando = Promise.resolve(), falta = null; // falta = { p, pin }: a internet falhou na hora de confirmar (só na memória)
  App.confirmado = () => { if (falta && navigator.onLine && (App.sessao() || {}).id === falta.p.id) confirmarDepois(falta.p, falta.pin); return confirmando; };
  function confirmarDepois(p, pin) {
    falta = { p, pin }; if (!navigator.onLine || !CONFIG.APPS_SCRIPT_URL) return;
    falta = null;
    confirmando = (async () => {
      let j; try { j = await post('entrar', { id: p.id, pin, avisos: true }); } catch (e) { const s = App.sessao(); if (s && s.id === p.id && !s.token) falta = { p, pin }; return; }
      const s = App.sessao(); if (!s || s.id !== p.id) return;
      if (j.ok) { geracao++; if (Array.isArray(j.avisos)) App.avisosJa = { quem: p.id, em: Date.now(), avisos: j.avisos }; App.entrar(Object.assign({}, s, j.pessoa, { token: j.token })); return; }
      if (j.errado || j.criar) { // PIN trocado ou zerado em outro lugar: o deste celular não vale mais
        const pins = lerPins(); delete pins[p.id]; localStorage.setItem('pins', JSON.stringify(pins)); marcarPin(p.id, !j.criar);
        App.sair(); App.toast('⚠ O seu PIN mudou. Entre de novo.');
      }
    })();
  }
  // Enquanto a pessoa digita o PIN, a planilha já vai montando os avisos (no máximo a cada 4 minutos).
  let preparouEm = 0;
  function preparar() {
    if (!navigator.onLine || !CONFIG.APPS_SCRIPT_URL || Date.now() - preparouEm < 24e4) return;
    preparouEm = Date.now(); fetch(CONFIG.APPS_SCRIPT_URL + '?acao=preparar').catch(() => {});
  }
  async function abrirQuem() { alvo = null; grupo = ''; digitos = primeiro = ''; erroQ(''); desenharQuem(); preparar(); const solta = eq ? () => {} : Carrega.abrir('', { modo: 'logo' }); await atualizar(); solta(); // 1º uso no celular: ainda não tem os nomes
    if (alvo && !digitos && !primeiro && !ocupado) { const x = eq.pessoas.find(p => p.id === alvo.id); if (x && x.ativo) { alvo = x; criando = !x.temPin; } } // a lista nova pode dizer que o PIN já existe
    desenharQuem(); }

  // ---------- Ajustes: Senhas e Equipe ----------
  let editando = null, tocado = '', senhaDe = ''; // editando = id, ou 'novo'; tocado = de quem são os botões à mostra; senhaDe = pessoa escolhida em Senhas
  const linhaEdita = p => `<div class="cartao destaque" data-ed="${p ? esc(p.id) : ''}">
      <label for="eqNome">Nome</label><input id="eqNome" class="campo" maxlength="30" autocomplete="off" value="${p ? esc(p.nome) : ''}">
      <label for="eqPapel">O que pode ver</label><select id="eqPapel" class="campo">${[['Equipe', 'Equipe: dia a dia e rotinas'], ['Supervisora', 'Supervisora: também Pedido, Entregas e Histórico'], ['Gestão', 'Gestão: tudo, inclusive esta tela']].map(([v, t]) => `<option value="${v}"${(p ? p.papel : 'Equipe') === v ? ' selected' : ''}>${t}</option>`).join('')}</select>
      <label for="eqVinc">Vínculo</label><select id="eqVinc" class="campo"><option value="fixa">Equipe fixa</option><option value="diarista"${p && p.diarista ? ' selected' : ''}>Diarista</option></select>
      <div class="dois"><button type="button" class="btn-acao" data-op="fechar">Voltar</button><button type="button" class="btn-acao forte" data-op="salvar">✓ Salvar</button></div></div>`;
  const escala = () => (eq.ajustes || {}).escala || CONFIG.ESCALA;
  function blocoEscala() {
    const e = escala(), h = escalaDoDia(new Date()), area = (id, t, v) => '<label for="' + id + '">' + t + '</label><textarea id="' + id + '" class="campo" rows="3" maxlength="300">' + esc(v) + '</textarea>';
    const trocas = Object.keys(e.trocas || {}).filter(k => k >= new Date().toLocaleDateString('sv-SE')).sort();
    return '<h2 class="secao">Escala</h2><div class="cartao"><p><b>Hoje, equipe ' + h.equipe + (h.trocada ? ' (trocada)' : '') + ':</b> ' + h.pessoas.map(esc).join(' • ') + '</p>' +
      (trocas.length ? '<p class="nota">Trocas marcadas: ' + trocas.map(k => k.slice(8) + '/' + k.slice(5, 7) + ' equipe ' + e.trocas[k]).join(', ') + '</p>' : '') +
      (editando !== 'escala' ? '<button type="button" class="btn-acao" data-op="escala">✏ Editar escala</button></div>' :
        '<p class="nota">Uma pessoa por linha, com o horário.</p>' + area('esA', 'Equipe A', e.A) + area('esB', 'Equipe B', e.B) + area('esC', '5x2 (escreva a folga: seg, ter)', e.C) +
        '<label for="esDia">Trocar a equipe de um dia só</label><input id="esDia" class="campo" type="date"><select id="esQuem" class="campo" aria-label="Equipe desse dia"><option value="A">Equipe A</option><option value="B">Equipe B</option><option value="">Voltar ao normal</option></select>' +
        '<div class="dois"><button type="button" class="btn-acao" data-op="fechar">Voltar</button><button type="button" class="btn-acao forte" data-op="salvarEscala">✓ Salvar</button></div></div>');
  }
  function desenhar() {
    if (!eq) { $('eqLista').innerHTML = ''; return; }
    const s = App.sessao() || {};
    // Os botões só aparecem depois de tocar no nome, para ninguém zerar um PIN sem querer.
    const linha = p => editando === p.id ? linhaEdita(p) : `<div class="cartao" data-id="${esc(p.id)}">
      <button type="button" class="eq-nome" data-op="abrir" aria-expanded="${tocado === p.id}"><span><b>${esc(p.nome)}</b><small>${p.diarista ? '<span class="eq-diaria">DIARISTA</span> ' : ''}${esc(p.papel)} • ${!p.ativo ? '✕ desativado' : p.temPin ? '✓ PIN criado' : '⏳ ainda não criou o PIN'}</small></span><span aria-hidden="true">${tocado === p.id ? '▾' : '▸'}</span></button>
      <div class="eq-acoes"${tocado === p.id ? '' : ' hidden'}>${p.ativo ? `<button type="button" class="btn-acao" data-op="editar">✏ Editar</button>${p.id === s.id ? '' : '<button type="button" class="btn-acao" data-op="desativar">✕ Desativar</button>'}`
        : '<button type="button" class="btn-acao" data-op="ativar">↩ Ativar de novo</button>'}</div></div>`;
    const at = eq.pessoas.filter(p => p.ativo), ina = eq.pessoas.filter(p => !p.ativo);
    const parte = (t, l) => l.length ? '<h2 class="secao">' + t + ' (' + l.length + ')</h2>' + l.map(linha).join('') : '';
    $('eqLista').innerHTML = parte('Gestão', at.filter(p => p.papel !== 'Equipe')) + parte('Equipe fixa', at.filter(p => p.papel === 'Equipe' && !p.diarista)) + parte('Diaristas', at.filter(p => p.papel === 'Equipe' && p.diarista)) + (editando === 'novo' ? linhaEdita(null) : '<button type="button" class="btn-principal" data-op="novo">+ Nova pessoa</button>') +
      (ina.length ? '<h2 class="secao">Desativados</h2>' + ina.map(linha).join('') : '');
    $('eqLista').innerHTML += blocoEscala();
    // Senhas: escolhe a pessoa e só então aparece o botão.
    const pv = p => '<button type="button" class="opcao q-nome" data-senha="' + esc(p.id) + '" aria-pressed="' + (senhaDe === p.id) + '"' + (p.temPin ? '' : ' disabled') + '><b>' + esc(p.nome) + '</b><small>' + (p.temPin ? '✓ tem PIN' : '⏳ ainda não criou') + '</small></button>';
    const alvoS = at.find(p => p.id === senhaDe && p.temPin);
    $('eqSenhas').innerHTML = '<div class="q-nomes">' + at.map(pv).join('') + '</div>' + (alvoS ? '<button type="button" class="btn-principal" id="eqZerar">Zerar o PIN de ' + esc(alvoS.nome) + '</button><p class="nota">Na próxima entrada, a pessoa cria outro PIN. Ninguém vê o PIN de ninguém.</p>' : at.some(p => p.temPin) ? '' : '<p class="nota">Ninguém criou o PIN ainda.</p>');
  }
  async function adm(d, msg) {
    if (!navigator.onLine) { App.toast('⚠ Precisa de internet para mudar a equipe.'); return false; }
    await confirmando; geracao++;
    let j; try { j = await post('equipeAdm', Object.assign({ token: (App.sessao() || {}).token }, d), 'Salvando'); } catch (e) { App.toast('⚠ Sem conexão. Tente de novo.'); return false; }
    if (j.sessao) { App.sair(); App.toast('⚠ ' + j.erro); return false; }
    if (!j.ok) { App.toast('⚠ ' + (j.erro || 'Não consegui salvar.')); return false; }
    App.mudou(); geracao++; editando = null; tocado = ''; guardar(j); desenhar(); App.toast('✓ ' + msg); return true;
  }
  $('eqLista').addEventListener('click', async e => {
    const b = e.target.closest('[data-op]'); if (!b) return;
    const cx = b.closest('[data-id]'), p = cx && eq.pessoas.find(x => x.id === cx.dataset.id), op = b.dataset.op;
    if (op === 'abrir') { tocado = tocado === p.id ? '' : p.id; editando = null; desenhar(); }
    if (op === 'novo') { editando = 'novo'; desenhar(); $('eqNome').focus(); }
    if (op === 'editar') { editando = p.id; desenhar(); }
    if (op === 'fechar') { editando = null; desenhar(); }
    if (op === 'escala') { editando = 'escala'; desenhar(); }
    if (op === 'salvarEscala') {
      const trocas = Object.assign({}, escala().trocas), dia = $('esDia').value; if (dia) { if ($('esQuem').value) trocas[dia] = $('esQuem').value; else delete trocas[dia]; }
      adm({ op: 'ajustes', ajustes: { escala: { A: $('esA').value, B: $('esB').value, C: $('esC').value, trocas } } }, 'Escala salva.');
    }
    if (op === 'salvar') { const id = b.closest('[data-ed]').dataset.ed; if (!$('eqNome').value.trim()) return App.toast('⚠ Escreva o nome.'); adm({ op, id, nome: $('eqNome').value, papel: $('eqPapel').value, diarista: $('eqVinc').value === 'diarista' }, 'Salvo.'); }
    if (op === 'desativar' && await App.confirmar('Tem certeza que quer desativar ' + p.nome + '? Não entra mais no app. O que já registrou continua na planilha.', '✕ Desativar')) adm({ op: 'ativo', id: p.id, ativo: false }, p.nome + ' desativado.');
    if (op === 'ativar') adm({ op: 'ativo', id: p.id, ativo: true }, p.nome + ' ativo. Cria o PIN na próxima entrada.');
  });
  $('eqSenhas').addEventListener('click', async e => {
    const b = e.target.closest('[data-senha]'); if (b) { senhaDe = senhaDe === b.dataset.senha ? '' : b.dataset.senha; return desenhar(); }
    if (e.target.id !== 'eqZerar') return;
    const p = eq.pessoas.find(x => x.id === senhaDe); if (!p) return;
    if (await App.confirmar('Tem certeza que quer zerar o PIN de ' + p.nome + '? Na próxima entrada, a pessoa cria outro.', '↩ Zerar PIN')) { if (await adm({ op: 'zerar', id: p.id }, 'PIN zerado.')) { senhaDe = ''; desenhar(); } }
  });
  // Usado pelos outros painéis dos Ajustes (ajustes.js).
  App.equipe = { adm, dados: () => eq, limpar: () => { editando = null; tocado = senhaDe = ''; desenhar(); }, ajustes: a => { eq.ajustes = Object.assign({}, eq.ajustes, a); localStorage.setItem('equipe', JSON.stringify(eq)); App.usarEquipe(); } };
  async function abrirEquipe() { editando = null; tocado = senhaDe = ''; desenhar(); await atualizar(true); if (!editando && !$('tela-equipe').hidden) desenhar(); }

  document.addEventListener('tela', e => { if (e.detail === 'quem') abrirQuem(); if (e.detail === 'equipe') abrirEquipe(); });
  if (!$('tela-quem').hidden) abrirQuem(); else { if (!$('tela-equipe').hidden) abrirEquipe(); else atualizar(); }
})();
