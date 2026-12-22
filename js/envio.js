// Envio de pedido ao fornecedor (usado em Pedido a fornecedores e em Embalagens): imagem, texto e previsão de entrega.
// itens: [{ item, un, qtd }]
(function () {
  const $ = id => document.getElementById(id);
  const fmt = n => n == null ? '' : String(Math.round(n * 100) / 100).replace('.', ',');

  function texto(itens) {
    const hoje = new Date().toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
    return `Pedido meu Crepe – Shopping da Ilha (${hoje})\n` + itens.map(i => `• ${i.item}: ${fmt(i.qtd)} ${i.un || ''}`.trim()).join('\n');
  }
  // Faixa amarela com o logo, igual em todas as imagens do app (pedido, depósito, fechamento de caixa). Altura: 160.
  const logo = new Image(); logo.src = 'icons/logo.png';
  function cabecalho(c, W, titulo, sub) {
    c.fillStyle = '#FFB62C'; c.fillRect(0, 0, W, 160);
    if (logo.complete && logo.naturalWidth) { const h = Math.round(180 * logo.naturalHeight / logo.naturalWidth); c.drawImage(logo, 36, (160 - h) / 2, 180, h); };
    const x = (W + 216) / 2, larg = W - 216 - 60;
    c.fillStyle = '#000'; c.textAlign = 'center';
    c.font = '700 46px "Baloo 2", system-ui, sans-serif'; c.fillText(titulo, x, 76, larg);
    c.font = '500 30px "Baloo 2", system-ui, sans-serif'; c.fillText(sub, x, 126, larg);
  }
  // Mesmo estilo da imagem do fechamento de caixa: preto no branco, faixa amarela.
  // op: { titulo, fim } troca os textos; item com "grupo" ganha uma faixa a cada grupo novo (os itens já vêm em ordem).
  function imagem(curto, itens, op) {
    op = op || {};
    const nGrupos = itens.filter((i, k) => i.grupo && (!k || itens[k - 1].grupo !== i.grupo)).length;
    const W = 1080, L = 64, H = 260 + (itens.length + nGrupos) * L + 90, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const c = cv.getContext('2d'), F = (w, n) => w + ' ' + n + 'px "Baloo 2", system-ui, sans-serif';
    const t = (s, x, y, f, cor, al) => { c.font = f; c.fillStyle = cor || '#000'; c.textAlign = al || 'left'; c.fillText(s, x, y); };
    c.fillStyle = '#fff'; c.fillRect(0, 0, W, H);
    cabecalho(c, W, op.titulo || 'PEDIDO – ' + curto.toUpperCase(), 'Shopping da Ilha · ' + new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' }));
    c.fillStyle = '#17181B'; c.fillRect(40, 180, W - 80, 56);
    t('Item', 60, 219, F(700, 28), '#fff'); t('Qtd', 800, 219, F(700, 28), '#fff', 'right'); t('Unidade', 830, 219, F(700, 28), '#fff');
    let y = 236;
    itens.forEach((i, k) => {
      if (i.grupo && (!k || itens[k - 1].grupo !== i.grupo)) { c.fillStyle = '#FFB62C'; c.fillRect(40, y, W - 80, L); t(i.grupo.toUpperCase(), 60, y + 43, F(700, 30)); y += L; }
      if (k % 2) { c.fillStyle = '#EFEFEF'; c.fillRect(40, y, W - 80, L); }
      let nome = i.item; c.font = F(500, 30); while (c.measureText(nome).width > 640 && nome.length > 4) nome = nome.slice(0, -2);
      t(nome === i.item ? nome : nome + '…', 60, y + 43, F(500, 30));
      t(fmt(i.qtd), 800, y + 44, F(800, 36), '#000', 'right'); t(String(i.un || '').slice(0, 14), 830, y + 43, F(500, 26));
      y += L;
    });
    c.strokeStyle = '#000'; c.lineWidth = 3; c.strokeRect(40, 180, W - 80, y - 180);
    t(itens.length + ' ite' + (itens.length === 1 ? 'm' : 'ns') + (op.fim || ' · Obrigado!'), 60, y + 56, F(700, 28));
    return cv.toDataURL('image/jpeg', 0.9);
  }
  // Contagem de embalagens para o e-mail: quanto tem, para quantos dias dá e quanto pedir. itens: { grupo, item, tem, dias, pedir }
  function imagemContagem(itens, op) {
    const nGrupos = itens.filter((i, k) => !k || itens[k - 1].grupo !== i.grupo).length;
    const W = 1080, L = 64, H = 260 + (itens.length + nGrupos) * L + 90, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const c = cv.getContext('2d'), F = (w, n) => w + ' ' + n + 'px "Baloo 2", system-ui, sans-serif', X = [680, 840, 1010];
    const t = (s, x, y, f, cor, al) => { c.font = f; c.fillStyle = cor || '#000'; c.textAlign = al || 'left'; c.fillText(s, x, y); };
    c.fillStyle = '#fff'; c.fillRect(0, 0, W, H);
    cabecalho(c, W, op.titulo, 'Shopping da Ilha · ' + new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' }));
    c.fillStyle = '#17181B'; c.fillRect(40, 180, W - 80, 56);
    t('Em pacotes', 60, 219, F(700, 28), '#fff'); ['Tem', 'Dias', 'Pedir'].forEach((s, k) => t(s, X[k], 219, F(700, 28), '#fff', 'right'));
    let y = 236;
    itens.forEach((i, k) => {
      if (!k || itens[k - 1].grupo !== i.grupo) { c.fillStyle = '#FFB62C'; c.fillRect(40, y, W - 80, L); t(i.grupo.toUpperCase(), 60, y + 43, F(700, 30)); y += L; }
      if (k % 2) { c.fillStyle = '#EFEFEF'; c.fillRect(40, y, W - 80, L); }
      t(i.item, 60, y + 43, F(500, 30)); t(fmt(i.tem), X[0], y + 44, F(800, 36), '#000', 'right');
      t(i.dias == null ? '–' : (i.dias < 60 ? '⚠ ' : '') + i.dias, X[1], y + 43, F(i.dias != null && i.dias < 60 ? 800 : 500, 30), '#000', 'right');
      t(i.pedir > 0 ? fmt(i.pedir) : '–', X[2], y + 44, F(800, 36), '#000', 'right'); y += L;
    });
    c.strokeStyle = '#000'; c.lineWidth = 3; c.strokeRect(40, 180, W - 80, y - 180);
    t(op.fim, 60, y + 56, F(700, 28));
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
  // Devolve true se a imagem foi para a lista de apps (ou salva), false se a pessoa cancelou ou deu erro.
  async function enviarImagem(curto, itens, op) {
    const url = imagem(curto, itens, op), nome = ((op && op.nome) || 'Pedido ' + curto) + ' ' + new Date().toLocaleDateString('sv-SE') + '.jpg';
    try {
      const arq = new File([await (await fetch(url)).blob()], nome, { type: 'image/jpeg' });
      if (navigator.canShare && navigator.canShare({ files: [arq] })) await navigator.share({ files: [arq] });
      else { const a = document.createElement('a'); a.href = url; a.download = nome; a.click(); App.toast('Imagem salva. Envie pela galeria.'); }
      return true;
    } catch (x) { if (x.name !== 'AbortError') App.toast('⚠ Não deu para compartilhar a imagem. Tente de novo.'); return false; }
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
  window.Envio = { cabecalho, imagem, imagemContagem, texto, enviarTexto, copiar, enviarImagem, previsao, botoes, feito };
})();
