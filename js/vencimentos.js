// Financeiro › Contas a pagar, no alto: vencimentos lidos das notas do Recebimento (só o Rodrigo). Só entra nas contas depois do ✓ Confirmar.
(function () {
  const $ = id => document.getElementById(id);
  const esc = t => String(t == null ? '' : t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const ddmm = iso => iso ? iso.slice(8, 10) + '/' + iso.slice(5, 7) : '?';
  let venc = null, memoria = null, aberto = false, vez = 0;
  const reais = v => 'R$ ' + Number(v || 0).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+,)/g, '.');
  const virg = v => v === '' || v == null ? '' : Number(v).toFixed(2).replace('.', ',');
  const num = v => { const t = String(v || '').trim(); const n = Number(t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t); return isNaN(n) ? 0 : n; };
  function desenharVenc() {
    if (!venc || !venc.itens.length) { $('fiVenc').innerHTML = ''; return; }
    const n = venc.itens.length;
    $('fiVenc').innerHTML = '<button type="button" class="grupo-cab' + (aberto ? ' aberto' : '') + '" data-venc aria-expanded="' + aberto + '"><span class="seta">' + (aberto ? '▲' : '▼') + '</span><b>Vencimentos para conferir</b><small class="alerta">⚠ ' + n + (n === 1 ? ' nota' : ' notas') + '</small></button>' + (!aberto ? '' : '<p class="dica">Lido das notas lançadas no Recebimento. Só entra em Contas a pagar depois do ✓ Confirmar.</p>' +
      venc.itens.map(v => {
        const parc = v.parc || (v.parc = v.venc.length ? v.venc.map(p => ({ data: p.data, valor: virg(p.valor !== '' ? p.valor : (v.venc.length === 1 ? v.valor : '')) })) : [{ data: '', valor: virg(v.valor) }]);
        return `<div class="cartao destaque" data-rec="${esc(v.id)}"><div class="cartao-topo"><b>${esc(v.forn)} – nota de ${ddmm(v.data)}</b>
          <small>${v.valor ? 'total ' + reais(v.valor) + ' · ' : ''}${v.prazo ? 'vencimento sugerido: ' + v.prazo + ' dias depois da nota' : v.venc.length ? '✓ vencimento lido da nota' : '⚠ a nota não trouxe vencimento: preencha'}${v.arquivos ? ` · <a href="${esc(v.arquivos)}" target="_blank" rel="noopener" class="btn-link">ver nota</a>` : ''}</small></div>
          ${parc.map((p, i) => `<div class="ven-linha"><input class="campo" type="date" data-vazio data-vd="${i}" value="${esc(p.data)}" aria-label="Vencimento ${i + 1}"><input class="campo num" inputmode="decimal" data-vv="${i}" value="${esc(p.valor)}" placeholder="0,00" aria-label="Valor ${i + 1}"></div>`).join('')}
          <button type="button" class="btn-link" data-vmais="1">+ parcela</button>
          <button type="button" class="btn-principal" data-vok="1">✓ Confirmar → Contas a pagar</button>
          <button type="button" class="btn-link btn-limpar" data-vsem="1">Sem boleto (pago na hora)</button></div>`;
      }).join(''));
  }
  $('fiVenc').addEventListener('input', e => {
    const c = e.target.closest('[data-rec]'); if (!c) return; const v = venc.itens.find(x => x.id === c.dataset.rec);
    if (e.target.dataset.vd != null) v.parc[e.target.dataset.vd].data = e.target.value;
    if (e.target.dataset.vv != null) v.parc[e.target.dataset.vv].valor = e.target.value;
  });
  $('fiVenc').addEventListener('click', async e => {
    if (e.target.closest('[data-venc]')) { aberto = !aberto; desenharVenc(); return $('fiVenc').querySelector('[data-venc]').focus({ preventScroll: true }); }
    const c = e.target.closest('[data-rec]'); if (!c) return; const v = venc.itens.find(x => x.id === c.dataset.rec);
    if (e.target.dataset.vmais) { v.parc.push({ data: '', valor: '' }); desenharVenc(); return; }
    if (e.target.dataset.vsem) {
      if (!await App.confirmar(v.forn + ': tem certeza que é nota sem boleto (pago na hora)?\n\nNão entra em Contas a pagar.', '✓ Sem boleto', 'Voltar')) return;
      if (!await gravarVenc({ rec: v.id, semBoleto: true })) return;
    } else if (e.target.dataset.vok) {
      const parc = v.parc.filter(p => p.data && num(p.valor) > 0);
      if (!parc.length) return App.toast('⚠ Coloque a data e o valor do vencimento.');
      if (!await App.confirmar('Tem certeza que quer lançar em Contas a pagar?\n\n' + parc.map(p => '• ' + ddmm(p.data) + '/' + p.data.slice(0, 4) + ' – ' + reais(num(p.valor))).join('\n') + '\n' + v.forn, '✓ Lançar', 'Voltar')) return;
      if (!await gravarVenc({ rec: v.id, parcelas: parc.map(p => ({ data: p.data, valor: num(p.valor) })) })) return;
    } else return;
    venc.itens = venc.itens.filter(x => x !== v); desenharVenc();
    App.toast('✓ Registrado.'); document.dispatchEvent(new CustomEvent('contasMudou')); // a conta nova entra na lista
  });
  // Contas a pagar só grava com internet e com o PIN conferido na planilha.
  async function gravarVenc(d) {
    if (!navigator.onLine) { App.toast('⚠ Precisa de internet para lançar em Contas a pagar.'); return false; }
    let j; try { j = await App.comPin('vencimento', d); } catch (e) { App.toast('⚠ Sem conexão. Tente de novo.'); return false; }
    if (!j.ok && !j.sessao) App.toast('⚠ ' + (j.erro || 'Não consegui salvar.'));
    return !!j.ok;
  }

  document.addEventListener('tela', () => { if (!App.ehDono()) memoria = null; vez++; venc = null; aberto = false; desenharVenc(); }); // nada fica na tela depois de sair
  document.addEventListener('abaContas', () => {
    if (!App.ehDono() || !navigator.onLine || !CONFIG.APPS_SCRIPT_URL) return;
    const minha = ++vez, quem = (App.sessao() || {}).id; if (memoria && memoria.quem === quem) { venc = memoria.venc; desenharVenc(); }
    App.ler('vencimentos', null, !!venc).then(async j => {
      if (venc) await App.semDigitar('financeiro');
      if (minha === vez && j.ok) { venc = j; memoria = { quem, venc }; desenharVenc(); }
    }).catch(() => {});
  });
})();
