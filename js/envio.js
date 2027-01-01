// Envio de pedido ao fornecedor (usado em Pedido a fornecedores e em Embalagens): imagem, texto e previsão de entrega.
// itens: [{ item, un, qtd }]
(function () {
  const $ = id => document.getElementById(id);
  const fmt = n => n == null ? '' : String(Math.round(n * 100) / 100).replace('.', ',');

  // Como o produto vem ("pacote com 12"): do Cadastro, ou i.det quando o pedido usa outra medida (ovos em caixa). Carne crua não tem: vai em kg.
  const detDe = i => i.det != null ? i.det : App.detalhe(i.item);
  // Unidade ao lado do número: a primeira palavra do detalhe; se o pedido já trouxe outra (caixa, kg, pacotes), fica a do pedido.
  function unDe(i) { const u = String(i.un || '').split(' ')[0], d = App.detalhe(i.item).split(' ')[0]; return u && !/^un$/i.test(u) ? (u.split('/')[0]) : d; }
  function texto(itens) {
    const hoje = new Date().toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
    return `Pedido meu Crepe – Shopping da Ilha (${hoje})\n` + itens.map(i => { const d = [detDe(i), App.marcas(i.item)].filter(Boolean).join(', '); return `• ${App.nome(i.item)}${d ? ' (' + d + ')' : ''}: ${fmt(i.qtd)} ${unDe(i)}`.trim(); }).join('\n');
  }
  // PADRÃO DE TODAS AS IMAGENS do app (pedidos, listas, fechamento de caixa e relatórios): 1080 de largura, margem de 40, preto no branco,
  // o mesmo cabeçalho (logo, título, loja e cidade, data ou período) e o mesmo rodapé (frase da imagem e quando foi gerada). Imagem nova usa os dois.
  const LOJA = 'Shopping da Ilha · São Luís', RODAPE = 104;
  const diaLongo = d => (d || new Date()).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const logo = new Image(); logo.src = 'icons/logo.png';
  // quando: a data ou o período do conteúdo. Altura: 160.
  function cabecalho(c, W, titulo, quando) {
    c.fillStyle = '#FFB62C'; c.fillRect(0, 0, W, 160);
    if (logo.complete && logo.naturalWidth) { const h = Math.round(180 * logo.naturalHeight / logo.naturalWidth); c.drawImage(logo, 36, (160 - h) / 2, 180, h); };
    const x = (W + 216) / 2, larg = W - 216 - 60;
    c.fillStyle = '#000'; c.textAlign = 'center';
    const l = (s, y, f) => { c.font = f + 'px "Baloo 2", system-ui, sans-serif'; c.fillText(s, x, y, larg); };
    l(titulo, 60, '700 44'); l(LOJA, 101, '500 29'); l(quando.charAt(0).toUpperCase() + quando.slice(1), 140, '700 29');
  }
  // y: onde o conteúdo terminou. Ocupa RODAPE de altura.
  function rodape(c, W, y, frase) {
    const l = (s, yy, f, cor) => { c.font = f + 'px "Baloo 2", system-ui, sans-serif'; c.fillStyle = cor; c.fillText(s, 60, yy, W - 120); };
    c.fillStyle = '#000'; c.fillRect(40, y + 12, W - 80, 2); c.textAlign = 'left';
    if (frase) l(frase, y + 48, '700 28', '#000');
    l('Gerado pelo app em ' + new Date().toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }).replace(',', ' às'), y + (frase ? 84 : 52), '500 24', '#333');
  }
  // Mesmo estilo da imagem do fechamento de caixa: preto no branco, faixa amarela.
  // op: { titulo, fim } troca os textos; item com "grupo" ganha uma faixa a cada grupo novo (os itens já vêm em ordem).
  function imagem(curto, itens, op) {
    op = op || {};
    const nGrupos = itens.filter((i, k) => i.grupo && (!k || itens[k - 1].grupo !== i.grupo)).length;
    const W = 1080, L = 64, A = 84, H = 260 + itens.length * A + nGrupos * L - 24 + RODAPE, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const c = cv.getContext('2d'), F = (w, n) => w + ' ' + n + 'px "Baloo 2", system-ui, sans-serif';
    const t = (s, x, y, f, cor, al) => { c.font = f; c.fillStyle = cor || '#000'; c.textAlign = al || 'left'; c.fillText(s, x, y); };
    c.fillStyle = '#fff'; c.fillRect(0, 0, W, H);
    cabecalho(c, W, op.titulo || 'PEDIDO – ' + curto.toUpperCase(), diaLongo());
    c.fillStyle = '#17181B'; c.fillRect(40, 180, W - 80, 56);
    t('Item', 60, 219, F(700, 28), '#fff'); t('Qtd', 800, 219, F(700, 28), '#fff', 'right'); t('Unidade', 830, 219, F(700, 28), '#fff');
    let y = 236;
    itens.forEach((i, k) => {
      if (i.grupo && (!k || itens[k - 1].grupo !== i.grupo)) { c.fillStyle = '#FFB62C'; c.fillRect(40, y, W - 80, L); t(i.grupo.toUpperCase(), 60, y + 43, F(700, 30)); y += L; }
      if (k % 2) { c.fillStyle = '#EFEFEF'; c.fillRect(40, y, W - 80, A); }
      const cabe = (s, f) => { c.font = f; let r = s; while (c.measureText(r).width > 640 && r.length > 4) r = r.slice(0, -2); return r === s ? r : r + '…'; };
      const det = i.det || [detDe(i), App.marcas(i.item)].filter(Boolean).join(' · ');
      t(cabe(App.nome(i.item), F(600, 30)), 60, y + (det ? 38 : 52), F(600, 30)); if (det) t(cabe(det, F(500, 24)), 60, y + 70, F(500, 24), '#333');
      t(fmt(i.qtd), 800, y + 54, F(800, 36), '#000', 'right'); t(unDe(i).slice(0, 14), 830, y + 53, F(500, 26));
      y += A;
    });
    c.strokeStyle = '#000'; c.lineWidth = 3; c.strokeRect(40, 180, W - 80, y - 180);
    rodape(c, W, y, itens.length + ' ite' + (itens.length === 1 ? 'm' : 'ns') + (op.fim || ' · Obrigado!'));
    return cv.toDataURL('image/jpeg', 0.9);
  }
  // Contagem de embalagens para o e-mail: quanto tem, para quantos dias dá e quanto pedir. itens: { grupo, item, cada, tem, dias, pedir }
  // (tem e pedir já com a unidade: "300 pacotes")
  function imagemContagem(itens, op) {
    const nGrupos = itens.filter((i, k) => !k || itens[k - 1].grupo !== i.grupo).length;
    const W = 1080, L = 64, A = 84, H = 260 + itens.length * A + nGrupos * L - 24 + RODAPE, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const c = cv.getContext('2d'), F = (w, n) => w + ' ' + n + 'px "Baloo 2", system-ui, sans-serif', X = [690, 820, 1020];
    const t = (s, x, y, f, cor, al) => { c.font = f; c.fillStyle = cor || '#000'; c.textAlign = al || 'left'; c.fillText(s, x, y); };
    c.fillStyle = '#fff'; c.fillRect(0, 0, W, H);
    cabecalho(c, W, op.titulo, diaLongo());
    c.fillStyle = '#17181B'; c.fillRect(40, 180, W - 80, 56);
    t('Item', 60, 219, F(700, 28), '#fff'); ['Tem', 'Dias', 'Pedir'].forEach((s, k) => t(s, X[k], 219, F(700, 28), '#fff', 'right'));
    let y = 236;
    itens.forEach((i, k) => {
      if (!k || itens[k - 1].grupo !== i.grupo) { c.fillStyle = '#FFB62C'; c.fillRect(40, y, W - 80, L); t(i.grupo.toUpperCase(), 60, y + 43, F(700, 30)); y += L; }
      if (k % 2) { c.fillStyle = '#EFEFEF'; c.fillRect(40, y, W - 80, A); }
      t(i.item, 60, y + 38, F(600, 30)); t(i.cada, 60, y + 70, F(500, 24), '#333'); t(i.tem, X[0], y + 52, F(800, 31), '#000', 'right');
      t(i.dias == null ? '–' : (i.dias < 60 ? '⚠ ' : '') + i.dias, X[1], y + 52, F(i.dias != null && i.dias < 60 ? 800 : 500, 30), '#000', 'right');
      t(i.pedir || '–', X[2], y + 52, F(800, 31), '#000', 'right'); y += A;
    });
    c.strokeStyle = '#000'; c.lineWidth = 3; c.strokeRect(40, 180, W - 80, y - 180);
    rodape(c, W, y, op.fim);
    return cv.toDataURL('image/jpeg', 0.9);
  }
  async function copiar(itens) {
    try { await navigator.clipboard.writeText(texto(itens)); App.toast('Copiado ✓ (cole no WhatsApp)'); } catch (x) { App.toast('⚠ Não consegui copiar.'); }
  }
  // Lista de apps do Android: dá para escolher o WhatsApp do 2º número (o link direto sempre abre o principal).
  // Devolve true se a imagem foi para a lista de apps (ou salva), false se a pessoa cancelou ou deu erro.
  const enviarImagem = (curto, itens, op) => compartilhar(imagem(curto, itens, op), ((op && op.nome) || 'Pedido ' + curto) + ' ' + new Date().toLocaleDateString('sv-SE'));
  async function compartilhar(url, nome, pdf) {
    nome += pdf ? '.pdf' : '.jpg';
    try {
      const arq = new File([await (await fetch(url)).blob()], nome, { type: pdf ? 'application/pdf' : 'image/jpeg' });
      if (navigator.canShare && navigator.canShare({ files: [arq] })) await navigator.share({ files: [arq] });
      else { const a = document.createElement('a'); a.href = url; a.download = nome; a.click(); App.toast(pdf ? 'PDF salvo. Ele está nos Downloads.' : 'Imagem salva. Envie pela galeria.'); }
      return true;
    } catch (x) { if (x.name !== 'AbortError') App.toast('⚠ Não deu para compartilhar ' + (pdf ? 'o PDF' : 'a imagem') + '. Tente de novo.'); return false; }
  }
  // Pergunta a previsão de entrega. Devolve 'aaaa-mm-dd', ou null se cancelar.
  function previsao(forn, curto) {
    const dias = (CONFIG.PRAZO_ENTREGA || {})[forn] != null ? CONFIG.PRAZO_ENTREGA[forn] : 1;
    // Pedido de madrugada (antes das 5h) conta como o da noite anterior; quem só entrega em alguns dias: o primeiro deles. Mesma conta em Pedido.gs (previsaoEntrega_).
    const so = (CONFIG.ENTREGA_DIAS || {})[forn] || [], d = new Date(Date.now() - 5 * 36e5); d.setHours(12); d.setDate(d.getDate() + dias);
    for (let i = 0; i < 6 && so.length && !so.includes(d.getDay()); i++) d.setDate(d.getDate() + 1);
    $('pdPrevForn').textContent = curto || forn;
    $('pdPrevData').value = d.toLocaleDateString('sv-SE');
    $('pdPrevisao').hidden = false;
    return new Promise(ok => {
      const fim = v => { $('pdPrevisao').hidden = true; ok(v); };
      $('pdPrevCancelar').onclick = () => fim(null);
      $('pdPrevOk').onclick = () => { if ($('pdPrevData').value) fim($('pdPrevData').value); };
    });
  }
  const botoes = chave => `<button type="button" class="btn-acao forte ped-img" data-imagem="${chave}">📲 Enviar imagem…</button>
        <button type="button" class="btn-principal" data-feito="${chave}">✓ Feito</button>
        <button type="button" class="btn-link" data-copiar="${chave}">Copiar como texto</button>`;
  // Fornecedor já feito: reabre só enquanto nada chegou.
  const feito = (chave, curto, n, travado) => travado
    ? `<div class="ped-feito travado">🔒 ${curto} – já chegou <small>Não dá para reabrir. Para desfazer a chegada: Gestão → Entregas.</small></div>`
    : `<button type="button" class="ped-feito" data-desfazer="${chave}">✓ ${curto} – feito (${n} ite${n === 1 ? 'm' : 'ns'}) <small>tocar para reabrir</small></button>`;
  window.Envio = { cabecalho, rodape, RODAPE, diaLongo, imagem, imagemContagem, texto, copiar, enviarImagem, compartilhar, previsao, botoes, feito };
})();
