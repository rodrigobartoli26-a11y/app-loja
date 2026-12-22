// Envio de pedido ao fornecedor (usado em Pedido a fornecedores e em Embalagens): imagem, texto e previsão de entrega.
// itens: [{ item, un, qtd }]
(function () {
  const $ = id => document.getElementById(id);
  const fmt = n => n == null ? '' : String(Math.round(n * 100) / 100).replace('.', ',');

  function texto(itens) {
    const hoje = new Date().toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
    return `Pedido meu Crepe – Shopping da Ilha (${hoje})\n` + itens.map(i => `• ${i.item}: ${fmt(i.qtd)} ${i.un || ''}`.trim()).join('\n');
  }
  // Mesmo estilo da imagem do fechamento de caixa: preto no branco, faixa amarela.
  function imagem(curto, itens) {
    const W = 1080, L = 64, H = 260 + itens.length * L + 90, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const c = cv.getContext('2d'), F = (w, n) => w + ' ' + n + 'px "Baloo 2", system-ui, sans-serif';
    const t = (s, x, y, f, cor, al) => { c.font = f; c.fillStyle = cor || '#000'; c.textAlign = al || 'left'; c.fillText(s, x, y); };
    c.fillStyle = '#fff'; c.fillRect(0, 0, W, H);
    c.fillStyle = '#FFB62C'; c.fillRect(0, 0, W, 150);
    t('PEDIDO – ' + curto.toUpperCase(), W / 2, 66, F(700, 46), '#000', 'center');
    t('meu Crepe – Shopping da Ilha · ' + new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' }), W / 2, 118, F(500, 30), '#000', 'center');
    c.fillStyle = '#272B12'; c.fillRect(40, 180, W - 80, 56);
    t('Item', 60, 219, F(700, 28), '#fff'); t('Qtd', 800, 219, F(700, 28), '#fff', 'right'); t('Unidade', 830, 219, F(700, 28), '#fff');
    let y = 236;
    itens.forEach((i, k) => {
      if (k % 2) { c.fillStyle = '#EFEFEF'; c.fillRect(40, y, W - 80, L); }
      let nome = i.item; c.font = F(500, 30); while (c.measureText(nome).width > 640 && nome.length > 4) nome = nome.slice(0, -2);
      t(nome === i.item ? nome : nome + '…', 60, y + 43, F(500, 30));
      t(fmt(i.qtd), 800, y + 44, F(800, 36), '#000', 'right'); t(String(i.un || '').slice(0, 14), 830, y + 43, F(500, 26));
      y += L;
    });
    c.strokeStyle = '#000'; c.lineWidth = 3; c.strokeRect(40, 180, W - 80, y - 180);
    t(itens.length + ' ite' + (itens.length === 1 ? 'm' : 'ns') + ' · Obrigado!', 60, y + 56, F(700, 28));
    return cv.toDataURL('image/jpeg', 0.9);
  }
  // Lista de apps do Android: dá para escolher o WhatsApp do 2º número (o link direto sempre abre o principal).
  async function enviarTexto(itens) {
    const txt = texto(itens);
    if (navigator.share) { try { await navigator.share({ text: txt }); } catch (x) { /* cancelou */ } }
    else copiar(itens);
  }
  async function copiar(itens) {
    try { await navigator.clipboard.writeText(texto(itens)); App.toast('Copiado ✓ (cole no WhatsApp)'); } catch (x) { App.toast('⚠ Não consegui copiar.'); }
  }
  async function enviarImagem(curto, itens) {
    const url = imagem(curto, itens), nome = 'Pedido ' + curto + ' ' + new Date().toLocaleDateString('sv-SE') + '.jpg';
    try {
      const arq = new File([await (await fetch(url)).blob()], nome, { type: 'image/jpeg' });
      if (navigator.canShare && navigator.canShare({ files: [arq] })) await navigator.share({ files: [arq] });
      else { const a = document.createElement('a'); a.href = url; a.download = nome; a.click(); App.toast('Imagem salva. Envie pela galeria.'); }
    } catch (x) { if (x.name !== 'AbortError') App.toast('⚠ Não deu para compartilhar a imagem. Use Enviar texto.'); }
  }
  // Pergunta a previsão de entrega. Devolve 'aaaa-mm-dd', ou null se cancelar.
  function previsao(forn, curto) {
    const dias = (CONFIG.PRAZO_ENTREGA || {})[forn] != null ? CONFIG.PRAZO_ENTREGA[forn] : 1;
    $('pdPrevForn').textContent = curto || forn;
    $('pdPrevData').value = new Date(Date.now() + dias * 864e5).toLocaleDateString('sv-SE');
    $('pdPrevisao').hidden = false;
    return new Promise(ok => {
      const fim = v => { $('pdPrevisao').hidden = true; ok(v); };
      $('pdPrevCancelar').onclick = () => fim(null);
      $('pdPrevOk').onclick = () => { if ($('pdPrevData').value) fim($('pdPrevData').value); };
    });
  }
  const botoes = chave => `<button type="button" class="btn-acao forte ped-img" data-imagem="${chave}">🖼️ Enviar como imagem…</button>
        <div class="dois"><button type="button" class="btn-acao" data-enviar="${chave}">📲 Enviar texto…</button><button type="button" class="btn-acao" data-copiar="${chave}">Copiar texto</button></div>
        <button type="button" class="btn-principal" data-feito="${chave}">✓ Feito</button>`;
  // Fornecedor já feito: reabre só enquanto nada chegou.
  const feito = (chave, curto, n, travado) => travado
    ? `<div class="ped-feito travado">🔒 ${curto} – já chegou <small>Não dá para reabrir. Para desfazer a chegada: Gestão → Entregas.</small></div>`
    : `<button type="button" class="ped-feito" data-desfazer="${chave}">✓ ${curto} – feito (${n} ite${n === 1 ? 'm' : 'ns'}) <small>tocar para reabrir</small></button>`;
  window.Envio = { texto, enviarTexto, copiar, enviarImagem, previsao, botoes, feito };
})();
