// Situação da conexão, no topo de todas as telas: ✓ Online, ⏳ Carregando, ✕ Offline ou ⚠ Sem resposta (tem internet, mas a planilha não respondeu).
// Acompanha todo pedido feito à planilha, de qualquer tela. Precisa carregar antes dos outros arquivos.
(function () {
  const chip = document.getElementById('conexao'), topo = document.querySelector('.topo'), original = window.fetch.bind(window);
  let abertos = 0, falhou = false, espera;
  function mostrar() {
    const s = !navigator.onLine ? ['off', '✕ Offline'] : abertos ? ['carrega', '⏳ Carregando'] : falhou ? ['off', '⚠ Sem resposta'] : ['on', '✓ Online'];
    chip.className = 'conexao ' + s[0]; if (chip.textContent !== s[1]) chip.textContent = s[1];
    topo.classList.toggle('carregando', s[0] === 'carrega');
  }
  const agendar = () => { clearTimeout(espera); espera = setTimeout(mostrar, 150); }; // pedido rápido não faz o topo piscar
  window.fetch = async function (url, op) {
    const u = String((url && url.url) || url);
    if (!CONFIG.APPS_SCRIPT_URL || !u.startsWith(CONFIG.APPS_SCRIPT_URL) || u.endsWith('acao=preparar')) return original(url, op); // 'preparar' roda por trás
    abertos++; agendar();
    try { const r = await original(url, op); falhou = !r.ok; return r; }
    catch (e) { falhou = true; throw e; }
    finally { abertos--; agendar(); }
  };
  window.addEventListener('online', () => { falhou = false; mostrar(); }); window.addEventListener('offline', mostrar);
  mostrar();
})();
