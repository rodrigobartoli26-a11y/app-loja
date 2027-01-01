// Foto guardada no Drive abre aqui dentro, sem escolher conta do Google (só Gestão; o servidor busca: apps-script/Fotos.gs).
(function () {
  let cx = null, url = '';
  function fechar(doVoltar) {
    if (!cx) return; cx.remove(); cx = null; if (url) URL.revokeObjectURL(url); url = '';
    if (!doVoltar && (history.state || {}).foto) history.back();
  }
  function mostrar(j) {
    fechar(true);
    url = URL.createObjectURL(new Blob([Uint8Array.from(atob(j.dados), c => c.charCodeAt(0))], { type: j.mime }));
    cx = document.createElement('div'); cx.className = 'foto-cheia'; cx.setAttribute('role', 'dialog'); cx.setAttribute('aria-modal', 'true');
    cx.innerHTML = (j.mime === 'application/pdf' ? '<a class="btn-acao forte" href="' + url + '" download="documento.pdf">📄 Abrir o PDF</a>' : '<img src="' + url + '" alt="Foto">') +
      '<button type="button" class="btn-acao">Fechar</button>';
    cx.querySelector('button').onclick = () => fechar();
    document.body.appendChild(cx); history.pushState({ foto: 1 }, ''); // o Voltar do celular fecha só a foto
  }
  document.addEventListener('click', async e => {
    const a = e.target.closest && e.target.closest('a[href^="https://drive.google.com/"]'); if (!a || !App.ehDono()) return;
    const m = a.getAttribute('href').match(/\/d\/([\w-]{20,})/); if (!m) return;
    e.preventDefault();
    if (!navigator.onLine) return App.toast('⚠ Precisa de internet para ver a foto.');
    try { const j = await App.ler('foto', { id: m[1] }); if (j.ok) mostrar(j); else App.toast('⚠ ' + (j.erro || 'Não consegui abrir a foto.')); }
    catch (err) { App.toast('⚠ Sem conexão. Tente de novo.'); }
  });
  window.addEventListener('popstate', () => fechar(true));
  document.addEventListener('tela', () => fechar(true));
})();
