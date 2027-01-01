// Carregando (Rodrigo, 27/12, igual ao app da Carnelo). Três jeitos:
//   logo:   tela cheia, SÓ ao abrir o app do zero, até os primeiros avisos. Depois disso (voltar, trocar de pessoa, saída automática)
//           o mesmo pedido vira uma janelinha "Carregando" por cima da tela (Rodrigo, 01/01/2027);
//   tela:   a tela abre na hora, com título e filtros, e os dados dão lugar a um círculo girando ("Buscando o histórico");
//   cartao: ao salvar, a tela escurece e um cartão no meio diz o que está acontecendo.
// Só aparece quando a pessoa precisa mesmo esperar para continuar. Tela que já tem os dados e registro que vai pela Fila não mostram nada.
// Quem espera chama solta = Carrega.abrir('Salvando') e, no fim, solta(). App.comPin já faz isso; busca por trás não abre nada.
// Ninguém fica preso: sem internet não aparece e, depois de 5 segundos, vem o botão "Usar assim mesmo".
(function () {
  const $ = id => document.getElementById(id), DEMORA = 5000, esperas = new Set(), ONDE = { logo: 'abrindo', cartao: 'salvando', tela: 'buscando' };
  const sumir = {}, demora = {}; let quieto = false;
  // Do zero = primeira carga desde que o app foi aberto (sessionStorage aguenta recarregar e voltar do Drive ou da câmera).
  let frio = !sessionStorage.getItem('abriu'); sessionStorage.setItem('abriu', '1');
  document.addEventListener('pointerdown', () => { frio = false; }, { once: true, capture: true });
  const salvandoJa = () => !$('salvando').hidden && !$('salvando').classList.contains('leve');
  function desenhar() {
    for (const modo in ONDE) {
      const el = $(ONDE[modo]), l = navigator.onLine ? [...esperas].filter(e => !e.pulou && e.modo === modo) : [];
      if (l.length) {
        clearTimeout(sumir[modo]); sumir[modo] = 0;
        if (modo !== 'logo') $(ONDE[modo] + 'Txt').textContent = l[l.length - 1].txt;
        if (modo === 'cartao') el.classList.toggle('leve', l.every(e => e.leve));
        if (el.hidden) {
          const d = el.querySelector('.demora'); d.hidden = true; el.hidden = false; clearTimeout(demora[modo]); demora[modo] = setTimeout(() => { d.hidden = false; }, DEMORA);
          if (modo === 'tela') { const t = document.querySelector('.tela:not([hidden])'); t.append(el); t.classList.add('buscando'); }
        }
      } else if (!el.hidden && !sumir[modo]) sumir[modo] = setTimeout(() => fechar(modo), modo === 'tela' ? 40 : 150); // salvou e já vai ler de novo: não pisca
    }
    document.dispatchEvent(new CustomEvent('esperas'));
  }
  function fechar(modo) {
    clearTimeout(sumir[modo]); clearTimeout(demora[modo]); sumir[modo] = 0; if (modo === 'logo' && !$(ONDE[modo]).hidden) frio = false; $(ONDE[modo]).hidden = true;
    if (modo === 'tela') document.querySelectorAll('.tela.buscando').forEach(t => t.classList.remove('buscando'));
  }
  const pular = () => { esperas.forEach(e => { e.pulou = true; }); Object.keys(ONDE).forEach(fechar); document.dispatchEvent(new CustomEvent('esperas')); };
  document.addEventListener('click', e => { if (e.target.closest('[data-pular]')) pular(); }); window.addEventListener('offline', pular);
  window.Carrega = {
    // op.modo: 'logo', 'tela' ou 'cartao' (o normal). op.fica: continua mesmo se a tela mudar. op.sempre: vale também dentro de porTras.
    // op.limite: solta sozinha depois desse tempo (o que já está guardado no celular).
    abrir(txt, op) {
      const e = Object.assign({ txt, modo: 'cartao' }, op), solta = () => { clearTimeout(e.t); if (esperas.delete(e)) desenhar(); };
      if ((quieto && !e.sempre) || !navigator.onLine) return () => {};
      if (e.modo === 'logo' && !frio) Object.assign(e, { modo: 'cartao', leve: true, txt: 'Carregando' });
      // Relendo depois de salvar, ou no meio de uma tela já rolada: fica no cartão, para a pessoa não perder o lugar.
      if (e.modo === 'tela' && (salvandoJa() || window.scrollY > 40)) e.modo = 'cartao';
      esperas.add(e); if (e.limite) e.t = setTimeout(solta, e.limite); desenhar(); return solta;
    },
    salvando: salvandoJa,
    pulou: () => [...esperas].some(e => e.pulou && e.modo !== 'logo'), // a pessoa preferiu usar antes de chegar: o topo avisa que ainda está vindo (na tela inicial, o círculo dos avisos já diz)
    porTras(fn) { quieto = true; try { return fn(); } finally { quieto = false; } } // o que fn pedir na hora não abre nada
  };
  // Mudou de tela: o que a anterior esperava não segura a nova. Este é o primeiro a ouvir "tela".
  document.addEventListener('tela', () => { esperas.forEach(e => { if (!e.fica) esperas.delete(e); }); fechar('tela'); desenhar(); });
  // Abrindo o app: a logo segura até os arquivos das telas estarem prontos; daí cada tela diz o que espera.
  if (localStorage.getItem('sessao')) { const solta = Carrega.abrir('', { modo: 'logo', fica: true }); document.addEventListener('DOMContentLoaded', solta); }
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
