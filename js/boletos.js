// Financeiro › Importar boletos do C6: lê os prints, mostra o que já está na lista e inclui só o que a pessoa escolher.
(function () {
  const $ = id => document.getElementById(id);
  const esc = t => String(t == null ? '' : t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const reais = v => 'R$ ' + Number(v || 0).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+,)/g, '.');
  const dma = iso => iso.split('-').reverse().join('/');
  let itens = [], cortados = [], falhas = 0, ocupado = false, vez = 0, id = '';

  function fechar() { vez++; itens = []; cortados = []; falhas = 0; ocupado = false; $('boPrints').value = ''; $('boLista').innerHTML = ''; $('boInfo').textContent = ''; $('fiBol').hidden = true; $('boIncluir').hidden = true; $('fiBolBtn').hidden = false; }
  $('fiBolBtn').onclick = () => { $('fiBol').hidden = false; $('fiBolBtn').hidden = true; $('fiBol').scrollIntoView({ block: 'start' }); };
  $('boCancelar').onclick = fechar;

  // Prints rolados repetem boletos. Vale a maior quantidade que aparece em UM print: assim dois boletos iguais de verdade continuam dois.
  function juntar(prints) {
    const n = {}, ex = {};
    prints.forEach(p => { const c = {}; p.itens.forEach(b => { const k = [b.nome, b.valor, b.venc].join('|'); c[k] = (c[k] || 0) + 1; ex[k] = b; }); Object.keys(c).forEach(k => { n[k] = Math.max(n[k] || 0, c[k]); }); });
    const l = []; Object.keys(n).forEach(k => { for (let i = 0; i < n[k]; i++) l.push(ex[k]); });
    return l.sort((a, b) => a.venc.localeCompare(b.venc));
  }

  const ROTULO = { ja: '✓ Já está na lista', paga: '✓ Já está marcada como paga', naoAut: '✕ Parece uma cobrança não autorizada', parecida: '⚠ Parecida com uma conta da lista', fixa: '⚠ Parece conta fixa da franquia', nova: '+ Nova' };
  function desenhar() {
    const esc2 = itens.filter(b => b.sim), novas = itens.filter(b => b.sit !== 'ja' && b.sit !== 'paga'), tem = itens.filter(b => b.sit === 'ja' || b.sit === 'paga');
    const linha = b => '<button type="button" class="check-item bo-item" data-i="' + itens.indexOf(b) + '" aria-pressed="' + b.sim + '"><span class="caixa">' + (b.sim ? '✓' : '') + '</span><span><b>' + esc(b.nome) + '</b><b>' + reais(b.valor) + ' • vence ' + dma(b.venc) + '</b><small>' +
      (b.vencido && b.sit === 'nova' ? '⚠ Vencido no C6: só marque se for conta sua' : ROTULO[b.sit]) + (b.com && b.sit !== 'nova' ? ': ' + esc(b.com) + (b.sit === 'parecida' ? (b.comVenc ? ', vence ' + dma(b.comVenc) : ', sem vencimento') : '') : '') + '</small></span></button>';
    $('boLista').innerHTML = (falhas ? '<p class="aviso">Não consegui ler ' + falhas + (falhas === 1 ? ' print' : ' prints') + '. Tire de novo na Central de Boletos, aba "A pagar".</p>' : '') +
      (cortados.length ? '<p class="aviso">Cortado no print, sem o vencimento: ' + cortados.map(c => esc(c.nome) + ' ' + reais(c.valor)).join('; ') + '. Mande outro print que mostre a data.</p>' : '') +
      (novas.length ? '<h2 class="secao">Escolha o que incluir</h2>' + novas.map(linha).join('') : itens.length ? '<p class="info">✓ Tudo o que está nos prints já está na lista.</p>' : '') +
      (tem.length ? '<details class="resolvidas"><summary class="secao">Já estão na lista (' + tem.length + ')</summary>' + tem.map(b => '<div class="cartao"><b>' + esc(b.nome) + '</b><small class="nota">' + reais(b.valor) + ' • vence ' + dma(b.venc) + '</small><small class="nota">' + ROTULO[b.sit] + ': ' + esc(b.com) + '</small></div>').join('') + '</details>' : '');
    $('boIncluir').hidden = !esc2.length; $('boIncluir').textContent = '✓ Incluir ' + esc2.length + (esc2.length === 1 ? ' conta' : ' contas');
  }
  $('boLista').addEventListener('click', e => { const b = e.target.closest('.bo-item'); if (!b || ocupado) return; const x = itens[+b.dataset.i]; x.sim = !x.sim; desenhar(); });

  $('boPrints').addEventListener('change', async e => {
    const fs = [...e.target.files].slice(0, 15); e.target.value = ''; if (!fs.length || ocupado) return;
    if (!navigator.onLine) return App.toast('⚠ Precisa de internet para ler os prints.');
    const meu = ++vez, prints = []; ocupado = true; itens = []; cortados = []; falhas = 0; desenhar();
    try {
      for (let i = 0; i < fs.length; i++) {
        $('boInfo').textContent = '⏳ Lendo print ' + (i + 1) + ' de ' + fs.length + '…';
        let j; try { j = await App.comPin('lerBoletos', { dataUrl: await App.reduzirFoto(fs[i], 2000, 0.85) }); } catch (er) { j = { ok: false }; }
        if (meu !== vez || j.sessao) return;
        if (j.ok && j.reconheceu) prints.push(j); else falhas++;
      }
      itens = juntar(prints);
      // O último do print pode aparecer inteiro em outro. A lista do C6 é por vencimento: só conta se não houver outro boleto lido entre os dois.
      cortados = prints.flatMap(p => { const ult = p.itens.length ? p.itens[p.itens.length - 1].venc : ''; return p.cortados.filter(c => !itens.some(b => b.nome === c.nome && b.valor === c.valor && b.venc >= ult && !itens.some(o => o.venc > ult && o.venc < b.venc))); });
      if (itens.length) {
        $('boInfo').textContent = '⏳ Conferindo com a sua lista…';
        const j = await App.ler('boletos', { itens }); if (meu !== vez) return;
        if (!j.ok) throw new Error(j.erro);
        itens = j.itens.map(b => Object.assign(b, { sim: b.sit === 'nova' && !b.vencido }));
      }
      id = Date.now() + '-' + Math.random().toString(36).slice(2, 8); // o mesmo em todas as tentativas, para não duplicar
      $('boInfo').textContent = itens.length ? itens.length + (itens.length === 1 ? ' boleto lido.' : ' boletos lidos.') + ' Confira com o C6 antes de incluir.' : '';
      desenhar();
    } catch (er) { if (meu === vez) { itens = []; desenhar(); $('boInfo').textContent = '⚠ Não consegui conferir. Tente de novo.'; } }
    finally { if (meu === vez) ocupado = false; }
  });

  $('boIncluir').onclick = async () => {
    const l = itens.filter(b => b.sim); if (!l.length || ocupado) return;
    const total = reais(l.reduce((s, b) => s + b.valor, 0));
    if (!await App.confirmar('Tem certeza que quer incluir ' + (l.length === 1 ? 'esta conta' : 'estas ' + l.length + ' contas') + '?\n\n' + l.slice(0, 6).map(b => b.nome + ', ' + reais(b.valor)).join('\n') + (l.length > 6 ? '\ne mais ' + (l.length - 6) : '') + '\n\nTotal ' + total, '✓ Incluir', 'Voltar')) return;
    ocupado = true;
    const ok = await App.contas.gravar({ op: 'boletos', itens: l.map(b => ({ nome: b.nome, valor: b.valor, venc: b.venc })) }, 'Contas incluídas.', id);
    ocupado = false; if (ok) fechar();
  };
  document.addEventListener('tela', fechar);
})();
