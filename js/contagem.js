// Tela Contagem semanal (domingo). Não vem preenchida: cada item mostra o "esperado" e um botão "✓ igual".
// O rascunho fica no celular (se o app fechar, nada se perde). Envio pela fila offline.
(function () {
  const $ = id => document.getElementById(id);
  const esc = t => String(t == null ? '' : t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const num = v => { const n = Number(String(v).replace(',', '.')); return String(v).trim() === '' || isNaN(n) ? null : n; };
  const fmt = n => n == null ? '' : String(Math.round(n * 100) / 100).replace('.', ',');
  let dados = null, cont = JSON.parse(localStorage.getItem('contagemRascunho') || '{}');
  const guardar = () => localStorage.setItem('contagemRascunho', JSON.stringify(cont));
  const passo = it => { const p = (CONFIG.PASSOS || []).find(x => new RegExp(x.re, 'i').test(it)); return p ? p.passo : 1; };
  const kAttr = it => esc(it);

  function linha(i) {
    const v = cont[i.item], feito = v != null;
    return `<div class="item-cont${feito ? ' feito' : ''}" data-linha="${kAttr(i.item)}">
      <div class="nome"><b>${esc(App.nome(i.item))}</b><small>${esc(App.detalhe(i.item, i.un))}${i.dica ? ' • ' + esc(i.dica) : ''}</small></div>
      <div class="cont-acoes">
        ${i.esperado != null ? `<span class="esperado">Esperado <b>${fmt(i.esperado)}</b></span>` : ''}
        ${i.esperado != null ? `<button type="button" class="btn-acao igual" data-igual="${kAttr(i.item)}" aria-label="Igual ao esperado, ${esc(App.nome(i.item))}">✓ igual</button>` : ''}
        <div class="linha-passo mini">
          <button type="button" class="btn-passo" data-item="${kAttr(i.item)}" data-d="-1" aria-label="Menos">−</button>
          <input class="campo num" inputmode="decimal" data-item="${kAttr(i.item)}" value="${fmt(v)}" placeholder="?" aria-label="Quantidade de ${esc(App.nome(i.item))}">
          <button type="button" class="btn-passo" data-item="${kAttr(i.item)}" data-d="1" aria-label="Mais">+</button>
        </div></div></div>`;
  }
  // Lugares que abrem e fecham (como no depósito). O nome mostra quantos itens ainda faltam contar.
  let abertos = {};
  function cabecalho(l) {
    const its = dados.itens.filter(i => i.local === l), falta = its.filter(i => cont[i.item] == null).length, ab = !!abertos[l];
    return `<button type="button" class="grupo-cab${ab ? ' aberto' : ''}${falta ? '' : ' tem'}" data-grupo="${esc(l)}" aria-expanded="${ab}">
      <span class="seta" aria-hidden="true">${ab ? '▾' : '▸'}</span><b>${esc(l)}</b><small>${!falta ? '✓ tudo contado' : falta === 1 ? 'falta 1' : 'faltam ' + falta}</small></button>`;
  }
  const caixaDe = l => [...$('ctLista').children].find(x => x.dataset.local === l);
  function desenhar() {
    if (!dados) return;
    const locais = [];
    dados.itens.forEach(i => { if (!locais.includes(i.local)) locais.push(i.local); });
    $('ctLista').innerHTML = locais.map(l => `<div data-local="${esc(l)}">${cabecalho(l)}${abertos[l] ? `<div class="grupo-corpo">${dados.locaisDica && dados.locaisDica[l] ? `<p class="dica">${esc(dados.locaisDica[l])}</p>` : ''}
      ${dados.itens.filter(i => i.local === l).map(linha).join('')}<button type="button" class="btn-link grupo-fechar" data-grupo="${esc(l)}">▴ Fechar ${esc(l)}</button></div>` : ''}</div>`).join('');
    progresso();
  }
  function progresso() {
    if (!dados) return;
    const n = dados.itens.filter(i => cont[i.item] != null).length;
    $('ctProg').textContent = `Contados: ${n} de ${dados.itens.length}`;
    $('ctProxima').hidden = !buscando || n === dados.itens.length;
    $('ctProxima').textContent = `Próximo que falta ▸ (${dados.itens.length - n})`;
    if (buscando) { const f = dados.itens.filter(i => cont[i.item] == null).map(i => i.item); $('ctErro').textContent = App.textoFalta(f); $('ctErro').hidden = !f.length; }
  }
  // Depois de tentar enviar com falta: leva ao primeiro item sem contar e segue para o próximo.
  let buscando = false;
  function irFalta(depois) {
    const faltam = dados.itens.filter(i => cont[i.item] == null);
    buscando = faltam.length > 0; progresso();
    if (!faltam.length) { erro(''); $('ctEnviar').scrollIntoView({ block: 'center', behavior: 'smooth' }); return; }
    const ordem = dados.itens.map(i => i.item), i0 = depois ? ordem.indexOf(depois) : -1;
    const alvo = faltam.find(i => ordem.indexOf(i.item) > i0) || faltam[0];
    if (!abertos[alvo.local]) { abertos[alvo.local] = true; desenhar(); }
    const box = [...document.querySelectorAll('.item-cont')].find(x => x.dataset.linha === alvo.item); if (!box) return;
    document.querySelectorAll('.item-cont.falta').forEach(x => x.classList.remove('falta'));
    box.classList.add('falta'); box.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }
  function marcar(it) {
    const box = [...document.querySelectorAll('.item-cont')].find(x => x.dataset.linha === it); if (!box) return;
    box.classList.toggle('feito', cont[it] != null);
    const i = box.querySelector('input'); if (i && document.activeElement !== i) i.value = fmt(cont[it]);
    const l = dados.itens.find(x => x.item === it).local, cab = caixaDe(l).querySelector('.grupo-cab'); cab.outerHTML = cabecalho(l);
    progresso();
  }
  $('ctLista').addEventListener('click', e => {
    const g = e.target.closest('[data-grupo]');
    if (g) { const l = g.dataset.grupo; abertos[l] = !abertos[l]; desenhar(); if (!abertos[l]) caixaDe(l).querySelector('.grupo-cab').scrollIntoView({ block: 'start' }); return; }
    const ig = e.target.closest('[data-igual]');
    if (ig) { const it = ig.dataset.igual, d = dados.itens.find(x => x.item === it); cont[it] = d.esperado; guardar(); marcar(it); if (buscando) setTimeout(() => irFalta(it), 300); return; }
    const b = e.target.closest('.btn-passo'); if (!b) return;
    const it = b.dataset.item, p = passo(it);
    cont[it] = Math.max(0, Math.round(((cont[it] || 0) + Number(b.dataset.d) * p) * 100) / 100); guardar(); marcar(it);
    const i = [...document.querySelectorAll('#ctLista input')].find(x => x.dataset.item === it); if (i) i.value = fmt(cont[it]);
  });
  $('ctLista').addEventListener('input', e => {
    const i = e.target.closest('input[data-item]'); if (!i) return;
    const v = num(i.value); if (v == null) delete cont[i.dataset.item]; else cont[i.dataset.item] = v;
    guardar(); marcar(i.dataset.item);
  });
  function erro(m) { $('ctErro').textContent = m; $('ctErro').hidden = !m; }
  $('ctEnviar').onclick = async () => {
    if (!dados) return erro('Sem a lista de itens. Abra com internet uma vez.');
    const valores = {};
    dados.itens.forEach(i => { if (cont[i.item] != null) valores[i.item] = cont[i.item]; });
    const n = Object.keys(valores).length, faltam = dados.itens.length - n;
    if (faltam) return irFalta();
    erro('');
    if (!(await App.confirmar('Tem certeza que quer enviar a contagem?\n\n' + resumoContagem(valores) + '\n\nO pedido vai ser atualizado com ela.', '✓ Enviar', 'Voltar'))) return;
    await Fila.adicionar('contagem', { quem: App.usuario(), quando: new Date().toISOString(), valores, lista: true });
    cont = {}; abertos = {}; buscando = false; guardar(); desenhar(); window.scrollTo(0, 0);
    App.toast(navigator.onLine ? '✓ Contagem enviada. O pedido já vai ser atualizado.' : '✓ Guardada no celular. Vai sozinha quando voltar a internet.');
    location.hash = '#inicio';
  };
  const resumoContagem = v => { const n = Object.keys(v).length, z = Object.keys(v).filter(i => !Number(v[i])); return '• ' + n + (n === 1 ? ' item contado' : ' itens contados') + (z.length ? '\n• Zerados (' + z.length + '): ' + z.slice(0, 4).map(App.nome).join(', ') + (z.length > 4 ? ' e mais ' + (z.length - 4) : '') : '\n• Nenhum zerado') + diferentes(v); };
  // Para contar de novo antes de enviar. A lista completa vai para a Gestão.
  function diferentes(v) {
    const d = dados.itens.filter(i => i.esperado != null && v[i.item] != null && Math.abs(v[i.item] - i.esperado) >= 0.01); if (!d.length) return '\n• Tudo que tinha esperado deu igual';
    return '\n\n⚠ Diferente do esperado (' + d.length + '). Confira antes de enviar:\n' + d.slice(0, 8).map(i => '• ' + App.nome(i.item) + ': esperado ' + fmt(i.esperado) + ', contado ' + fmt(v[i.item])).join('\n') + (d.length > 8 ? '\n• e mais ' + (d.length - 8) : '');
  }
  // A planilha recebeu a contagem e devolveu o que comprar: vira imagem e vai por e-mail para a Gestão.
  document.addEventListener('respondido', e => {
    const x = e.detail; if (x.acao !== 'contagem' || !x.j.lista || !x.j.lista.length) return;
    Fila.adicionar('contagemImagem', { contagem: x.id, imagem: Envio.imagem('', x.j.lista, { titulo: 'LISTA DE COMPRAS', fim: ' · contagem de ' + (x.dados.quem || '') }) });
  });
  $('ctLimpar').onclick = async () => { if (await App.confirmar('Tem certeza que quer apagar a contagem que está na tela?')) { cont = {}; buscando = false; guardar(); erro(''); desenhar(); } };

  $('ctProxima').onclick = () => {
    const atual = document.querySelector('.item-cont.falta');
    irFalta(atual ? atual.dataset.linha : null);
  };
  async function abrir() {
    dados = JSON.parse(localStorage.getItem('contagemDados') || 'null');
    $('ctInfo').textContent = '';
    desenhar();
    if (navigator.onLine && CONFIG.APPS_SCRIPT_URL) {
      try {
        const j = await App.ler('contagem');
        if (j.ok) { dados = j; localStorage.setItem('contagemDados', JSON.stringify(j)); }
      } catch (e) { /* usa a guardada */ }
    }
    $('ctInfo').textContent = !dados ? '⚠ Sem internet e sem lista guardada. Abra com internet uma vez.'
      : navigator.onLine ? '' : '📴 Sem internet: usando a lista guardada. A contagem fica no celular e vai depois.';
    desenhar();
  }
  document.addEventListener('tela', e => { if (e.detail === 'contagem') abrir(); });
  if (!$('tela-contagem').hidden) abrir();
})();
