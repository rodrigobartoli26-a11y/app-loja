// Situação da conexão, no topo de todas as telas: ✓ Online, ⏳ Carregando, ✕ Offline ou ⚠ Sem resposta (tem internet, mas a planilha não respondeu).
// Acompanha todo pedido feito à planilha, de qualquer tela. Precisa carregar antes dos outros arquivos.
(function () {
  const chip = document.getElementById('conexao'), topo = document.querySelector('.topo'), original = window.fetch.bind(window);
  let abertos = 0, falhou = false, espera, tentar, vezes = 0;
  function mostrar() {
    const s = !navigator.onLine ? ['off', '✕ Offline'] : abertos ? ['carrega', '⏳ Carregando'] : falhou ? ['off', '⚠ Sem resposta'] : ['on', '✓ Online'];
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
    abertos++; agendar();
    try { const r = await original(url, op); falhou = !r.ok; return r; }
    catch (e) { falhou = true; throw e; }
    finally { abertos--; agendar(); if (falhou) perguntarDeNovo(); else vezes = 0; }
  };
  window.addEventListener('online', () => { falhou = false; mostrar(); }); window.addEventListener('offline', mostrar);
  mostrar();
})();
