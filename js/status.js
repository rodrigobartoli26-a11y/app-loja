// Tela "Carregando" (Rodrigo, 27/12): cobre o app ao abrir, ao entrar numa tela e ao salvar, até a planilha responder. Só depois a pessoa usa.
// Quem espera chama solta = Carrega.abrir('Salvando…') e, no fim, solta(). App.comPin e Fila.adicionar já fazem isso; busca por trás não abre nada.
// Ninguém fica preso: sem internet não aparece e, depois de 5 segundos, vem o botão "Usar assim mesmo".
(function () {
  const $ = id => document.getElementById(id), DEMORA = 5000, esperas = new Set();
  let sumir, demora, quieto = false;
  const naFrente = () => [...esperas].filter(e => !e.pulou);
  function desenhar() {
    const l = naFrente();
    if (l.length && navigator.onLine) {
      clearTimeout(sumir); sumir = 0; $('abrindoTxt').textContent = l[l.length - 1].txt;
      if ($('abrindo').hidden) { $('abrindo').hidden = false; $('abrindoDemora').hidden = true; clearTimeout(demora); demora = setTimeout(() => { $('abrindoDemora').hidden = false; }, DEMORA); }
    } else if (!$('abrindo').hidden && !sumir) sumir = setTimeout(fechar, 150); // salvou e já vai ler de novo: não pisca
    document.dispatchEvent(new CustomEvent('esperas'));
  }
  function fechar() { clearTimeout(sumir); clearTimeout(demora); sumir = 0; $('abrindo').hidden = true; }
  const pular = () => { esperas.forEach(e => { e.pulou = true; }); fechar(); document.dispatchEvent(new CustomEvent('esperas')); };
  $('abrindoSair').onclick = pular; window.addEventListener('offline', pular);
  window.Carrega = {
    // op.fica: continua mesmo se a tela mudar. op.sempre: vale também dentro de porTras. op.limite: solta sozinha depois desse tempo (o que já está guardado no celular).
    abrir(txt, op) {
      const e = Object.assign({ txt: txt || 'Carregando…' }, op), solta = () => { clearTimeout(e.t); if (esperas.delete(e)) desenhar(); };
      if ((quieto && !e.sempre) || !navigator.onLine) return () => {};
      esperas.add(e); if (e.limite) e.t = setTimeout(solta, e.limite); desenhar(); return solta;
    },
    aberta: () => !$('abrindo').hidden,
    pulou: () => [...esperas].some(e => e.pulou), // a pessoa preferiu usar antes de chegar: o topo avisa que ainda está vindo
    porTras(fn) { quieto = true; try { return fn(); } finally { quieto = false; } } // o que fn pedir na hora não abre a tela
  };
  // Mudou de tela: o que a anterior esperava não segura a nova. Este é o primeiro a ouvir "tela".
  document.addEventListener('tela', () => { esperas.forEach(e => { if (!e.fica) esperas.delete(e); }); desenhar(); });
  // Abrindo o app: segura até os arquivos das telas estarem prontos; daí cada tela diz o que espera.
  if (localStorage.getItem('sessao')) { const solta = Carrega.abrir('', { fica: true }); document.addEventListener('DOMContentLoaded', solta); }
})();

// Situação da conexão, no topo de todas as telas: ✓ Online, ✕ Offline ou ⚠ Sem resposta (tem internet, mas a planilha não respondeu). ⏳ Carregando só para quem tocou em "Usar assim mesmo".
// Acompanha todo pedido feito à planilha, de qualquer tela. Precisa carregar antes dos outros arquivos.
(function () {
  const chip = document.getElementById('conexao'), topo = document.querySelector('.topo'), original = window.fetch.bind(window);
  let falhou = false, espera, tentar, vezes = 0;
  function mostrar() {
    const s = !navigator.onLine ? ['off', '✕ Offline'] : Carrega.pulou() ? ['carrega', '⏳ Carregando'] : falhou ? ['off', '⚠ Sem resposta'] : ['on', '✓ Online'];
    chip.className = 'conexao ' + s[0]; if (chip.textContent !== s[1]) chip.textContent = s[1];
    topo.classList.toggle('carregando', s[0] === 'carrega');
  }
  const agendar = () => { clearTimeout(espera); espera = setTimeout(mostrar, 150); }; // pedido rápido não faz o topo piscar
  // Uma falha só (o Google demorou, a rede piscou) não deixa o aviso preso no topo: pergunta de novo por trás, até 3 vezes, e o aviso some quando a planilha responde.
  function perguntarDeNovo() {
    clearTimeout(tentar); if (!falhou || vezes >= 3) return;
    tentar = setTimeout(async () => {
      if (!falhou || !navigator.onLine) return; vezes++;
      try { if ((await original(CONFIG.APPS_SCRIPT_URL + '?acao=equipe')).ok) { falhou = false; vezes = 0; mostrar(); } } catch (e) { /* tenta outra vez */ }
      perguntarDeNovo();
    }, [6000, 20000, 60000][vezes]);
  }
  window.fetch = async function (url, op) {
    const u = String((url && url.url) || url);
    if (!CONFIG.APPS_SCRIPT_URL || !u.startsWith(CONFIG.APPS_SCRIPT_URL) || u.endsWith('acao=preparar')) return original(url, op); // 'preparar' roda por trás
    try { const r = await original(url, op); falhou = !r.ok; return r; }
    catch (e) { falhou = true; throw e; }
    finally { agendar(); if (falhou) perguntarDeNovo(); else vezes = 0; }
  };
  window.addEventListener('online', () => { falhou = false; mostrar(); }); window.addEventListener('offline', mostrar);
  document.addEventListener('esperas', agendar); mostrar();
})();
