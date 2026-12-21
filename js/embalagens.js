// Tela Embalagens (Gestão): conta as embalagens da franquia em PACOTES.
// "Chegou desde a última contagem" já vem das notas lançadas no Recebimento; só conferir.
// Grava na aba Embalagens (mesmo cálculo da planilha "Pedido de Embalagens" da franquia).
(function () {
  const $ = id => document.getElementById(id);
  const esc = t => String(t == null ? '' : t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const num = v => { const n = Number(String(v).replace(',', '.')); return String(v).trim() === '' || isNaN(n) ? null : n; };
  const fmt = n => n == null ? '' : String(Math.round(n * 100) / 100).replace('.', ',');
  const ddmm = iso => iso ? iso.slice(8, 10) + '/' + iso.slice(5, 7) : '';
  let dados = null, r = JSON.parse(localStorage.getItem('embRascunho') || '{"atual":{},"chegou":{}}');
  const guardar = () => localStorage.setItem('embRascunho', JSON.stringify(r));
  const k = t => esc(t);

  function stepper(tipo, it, v) {
    return `<div class="linha-passo mini"><button type="button" class="btn-passo" data-t="${tipo}" data-item="${k(it)}" data-d="-1" aria-label="Menos">−</button>
      <input class="campo num" inputmode="decimal" data-t="${tipo}" data-item="${k(it)}" value="${fmt(v)}" placeholder="?" aria-label="${tipo === 'atual' ? 'Tem agora' : 'Chegou'}, ${esc(it)}">
      <button type="button" class="btn-passo" data-t="${tipo}" data-item="${k(it)}" data-d="1" aria-label="Mais">+</button></div>`;
  }
  function desenhar() {
    if (!dados) return;
    const desde = ddmm(dados.desde);
    $('emInfo').textContent = desde ? 'Última contagem: ' + desde + '. Conte em PACOTES (pacote aberto: 0,5).' : 'Conte em PACOTES (pacote aberto: 0,5).';
    let forn = '';
    $('emLista').innerHTML = dados.itens.map(i => {
      const cab = i.forn !== forn ? `<h2 class="secao">${esc(forn = i.forn)}</h2>` : '';
      const ch = r.chegou[i.item] != null ? r.chegou[i.item] : i.chegou, feito = r.atual[i.item] != null;
      return cab + `<div class="item-cont${feito ? ' feito' : ''}" data-linha="${k(i.item)}">
        <div class="nome"><b>${esc(i.item)}</b><small>${esc(i.medida)}${i.porPct > 1 ? ' · 1 pacote = ' + i.porPct + ' un' : ''}</small>
          <small class="esperado">última: <b>${fmt(i.ultima)}</b> pct${i.dias != null ? ' · ' + (i.dias < 60 ? '⚠ ' : '') + i.dias + ' dias em estoque' : ''}</small></div>
        <div class="cont-acoes"><span>Chegou desde ${desde || 'a última'}${i.chegou ? ' <small class="nota">(pelas notas: ' + fmt(i.chegou) + ')</small>' : ''}</span>${stepper('chegou', i.item, ch)}</div>
        <div class="cont-acoes"><span><b>Tem agora</b></span>${stepper('atual', i.item, r.atual[i.item])}</div></div>`;
    }).join('');
    progresso();
  }
  function progresso() {
    const n = dados.itens.filter(i => r.atual[i.item] != null).length;
    $('emProg').textContent = `Contados: ${n} de ${dados.itens.length}`;
    if (n === dados.itens.length) $('emErro').hidden = true;
  }
  function mudar(tipo, it, v) {
    r[tipo][it] = v; guardar();
    const box = [...document.querySelectorAll('#emLista .item-cont')].find(x => x.dataset.linha === it);
    if (box) { box.classList.toggle('feito', r.atual[it] != null); const i = box.querySelector(`input[data-t="${tipo}"]`); if (i && document.activeElement !== i) i.value = fmt(v); }
    progresso();
  }
  $('emLista').addEventListener('click', e => {
    const b = e.target.closest('.btn-passo'); if (!b) return;
    const it = b.dataset.item, t = b.dataset.t, base = t === 'chegou' ? (r.chegou[it] != null ? r.chegou[it] : (dados.itens.find(x => x.item === it) || {}).chegou || 0) : (r.atual[it] || 0);
    mudar(t, it, Math.max(0, base + Number(b.dataset.d)));
  });
  $('emLista').addEventListener('input', e => { const i = e.target; if (i.dataset.item) mudar(i.dataset.t, i.dataset.item, num(i.value)); });

  function erro(m) { $('emErro').textContent = m; $('emErro').hidden = !m; }
  $('emEnviar').onclick = async () => {
    if (!dados) return;
    const faltam = dados.itens.filter(i => r.atual[i.item] == null);
    if (faltam.length) {
      erro('Falta contar: ' + faltam.map(i => i.item).join(', ') + '.');
      const box = [...document.querySelectorAll('#emLista .item-cont')].find(x => x.dataset.linha === faltam[0].item);
      if (box) box.scrollIntoView({ block: 'center', behavior: 'smooth' });
      return;
    }
    erro('');
    if (!await App.confirmar('Enviar a contagem de embalagens? A aba Embalagens é atualizada e chega o e-mail com o que comprar.', 'Enviar')) return;
    const chegou = {};
    dados.itens.forEach(i => { const v = r.chegou[i.item] != null ? r.chegou[i.item] : i.chegou; if (v) chegou[i.item] = v; });
    await Fila.adicionar('embalagens', { quem: App.usuario(), atual: r.atual, chegou });
    r = { atual: {}, chegou: {} }; guardar();
    App.toast(navigator.onLine ? '✓ Contagem enviada. O e-mail com o que comprar chega em seguida.' : '✓ Guardada no celular. Vai sozinha quando voltar a internet.');
    location.hash = '#inicio';
  };
  $('emLimpar').onclick = async () => { if (await App.confirmar('Apagar a contagem de embalagens?')) { r = { atual: {}, chegou: {} }; guardar(); desenhar(); } };

  document.addEventListener('tela', async e => {
    if (e.detail !== 'embalagens') return;
    if (!App.ehGestao()) { location.hash = '#inicio'; return; }
    dados = JSON.parse(localStorage.getItem('embDados') || 'null'); desenhar();
    if (!dados) $('emInfo').textContent = 'Carregando…';
    if (navigator.onLine && CONFIG.APPS_SCRIPT_URL) {
      try { const j = await (await fetch(CONFIG.APPS_SCRIPT_URL + '?acao=embalagens')).json(); if (j.ok) { dados = j; localStorage.setItem('embDados', JSON.stringify(j)); desenhar(); } else $('emInfo').textContent = '⚠ ' + (j.erro || 'erro'); }
      catch (err) { if (!dados) $('emInfo').textContent = '⚠ Sem internet e sem lista guardada.'; }
    }
  });
})();
