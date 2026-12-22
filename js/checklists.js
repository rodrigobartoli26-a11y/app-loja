// Tela Checklists: Abertura, Fechamento e Limpeza do dia (lista em CONFIG.CHECKLISTS).
// Marcações e fotos ficam guardadas no celular até concluir (pode fechar o app no meio).
(function () {
  const $ = id => document.getElementById(id);
  const esc = t => String(t == null ? '' : t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const hojeTxt = () => new Date().toLocaleDateString('sv-SE'); // AAAA-MM-DD no fuso do celular
  let tipo = 'abertura', feitosHoje = [], fotoAlvo = -1;

  function definicao(t) {
    const C = CONFIG.CHECKLISTS;
    if (t === 'limpeza') return { nome: 'Limpeza do dia', itens: (C.limpezas || {})[new Date().getDay()] || [] };
    return C[t];
  }
  const chave = () => 'check_' + tipo + '_' + hojeTxt();
  function rascunho() {
    const r = JSON.parse(localStorage.getItem(chave()) || 'null');
    const nomes = definicao(tipo).itens.map(i => i.t);
    if (!r) return { inicio: new Date().toISOString(), ok: {}, fotos: {}, nomes };
    // A lista mudou nos Ajustes no meio do dia: as marcações seguem o item, não a posição.
    if (r.nomes && JSON.stringify(r.nomes) !== JSON.stringify(nomes)) ['ok', 'fotos'].forEach(k => { const v = {}; nomes.forEach((t, i) => { const a = r.nomes.indexOf(t); if (a >= 0 && r[k][a] !== undefined) v[i] = r[k][a]; }); r[k] = v; });
    r.nomes = nomes; return r;
  }
  function salvar(r) {
    try { localStorage.setItem(chave(), JSON.stringify(r)); }
    catch (e) { App.toast('⚠ Memória do celular cheia: conclua o checklist logo.'); }
  }

  // ---------- Abas ----------
  function abas() {
    const lista = [['abertura', 'Abertura'], ['fechamento', 'Fechamento']];
    if (definicao('limpeza').itens.length) lista.push(['limpeza', 'Limpeza']);
    $('cAbas').className = 'abas' + (lista.length === 3 ? ' tres' : '');
    $('cAbas').innerHTML = lista.map(([k, n]) => `<button type="button" class="aba" role="tab" data-t="${k}" aria-selected="${k === tipo}">${n}</button>`).join('');
  }
  $('cAbas').addEventListener('click', e => { const b = e.target.closest('.aba'); if (b) { tipo = b.dataset.t; desenhar(); } });

  // ---------- Lista ----------
  function desenhar() {
    abas();
    const def = definicao(tipo), r = rascunho();
    const feito = feitosHoje.filter(f => f.nome === def.nome).pop();
    $('cStatus').textContent = feito ? `✓ Feito hoje por ${feito.quem} às ${feito.hora} (${feito.feitos} de ${feito.total}).` : '';
    const n = def.itens.filter((_, i) => r.ok[i]).length;
    $('cProgresso').textContent = `${def.nome}: ${n} de ${def.itens.length}`;
    $('cLista').innerHTML = def.itens.map((it, i) => `<div class="check-linha">
      <button type="button" class="check-item" data-i="${i}" aria-pressed="${!!r.ok[i]}">
        <span class="caixa">${r.ok[i] ? '✓' : ''}</span><span>${esc(it.t)}${it.foto ? ' 📷' : ''}</span></button>
      ${it.foto ? `<div class="check-foto">${r.fotos[i] ? `<img src="${r.fotos[i]}" alt="Foto">` : ''}
        <button type="button" class="btn-acao" data-foto="${i}">${r.fotos[i] ? '📷 Trocar' : '📷 Tirar foto'}</button></div>` : ''}
    </div>`).join('');
    $('cObsBloco').hidden = n === def.itens.length;
    erro('');
  }
  $('cLista').addEventListener('click', e => {
    const f = e.target.closest('[data-foto]');
    if (f) { fotoAlvo = Number(f.dataset.foto); $('cFotoInput').value = ''; $('cFotoInput').click(); return; }
    const b = e.target.closest('.check-item'); if (!b) return;
    const r = rascunho(), i = b.dataset.i;
    r.ok[i] = !r.ok[i]; salvar(r); desenhar();
  });
  ['cFotoInput'].forEach(id => $(id).addEventListener('change', async e => {
    const arq = e.target.files[0]; if (!arq || fotoAlvo < 0) return;
    const r = rascunho(); r.fotos[fotoAlvo] = await reduzir(arq); r.ok[fotoAlvo] = true; salvar(r); desenhar();
  }));
  // Foto menor (lado maior 1024 px) para caber no celular e enviar rápido.
  function reduzir(arq) {
    return new Promise(ok => {
      const img = new Image();
      img.onload = () => {
        const k = Math.min(1, 1024 / Math.max(img.width, img.height));
        const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(img.src); ok(c.toDataURL('image/jpeg', 0.7));
      };
      img.src = URL.createObjectURL(arq);
    });
  }

  // ---------- Concluir ----------
  function erro(m) { $('cErro').textContent = m; $('cErro').hidden = !m; if (m) $('cErro').scrollIntoView({ block: 'center' }); }
  $('cEnviar').onclick = async () => {
    const def = definicao(tipo), r = rascunho();
    const semFoto = def.itens.map((it, i) => it.foto && r.ok[i] && !r.fotos[i] ? it.t : null).filter(Boolean);
    if (semFoto.length) return erro('Falta a foto de: ' + semFoto.join(', ') + '.');
    const faltam = def.itens.filter((_, i) => !r.ok[i]);
    const obs = $('cObs').value.trim();
    if (faltam.length && obs.length < 3) { $('cObsBloco').hidden = false; return erro(`Faltam ${faltam.length} itens. Escreva o motivo para concluir assim.`); }
    erro('');
    if (!await App.confirmar('Tem certeza que quer enviar o checklist de ' + def.nome + '?' + (faltam.length ? '\n\nFicou sem fazer:\n' + faltam.slice(0, 5).map(i => '• ' + i.t).join('\n') + (faltam.length > 5 ? '\n…e mais ' + (faltam.length - 5) : '') : '\n\nTudo marcado.'), '✓ Enviar', 'Voltar')) return;
    await Fila.adicionar('checklist', {
      quem: App.usuario(), tipo, nome: def.nome, inicio: r.inicio, fim: new Date().toISOString(), obs,
      itens: def.itens.map((it, i) => ({ t: it.t, ok: !!r.ok[i], foto: r.fotos[i] || '' }))
    });
    localStorage.removeItem(chave());
    const hora = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    feitosHoje.push({ nome: def.nome, quem: App.usuario(), hora, feitos: def.itens.length - faltam.length, total: def.itens.length });
    $('cObs').value = '';
    App.toast(navigator.onLine ? '✓ ' + def.nome + ' concluído.' : '✓ Guardado no celular. Vai sozinho quando voltar a internet.');
    location.hash = '#inicio';
  };

  async function abrir() {
    const h = new Date().getHours();
    tipo = h >= 17 ? 'fechamento' : 'abertura';
    desenhar();
    if (navigator.onLine && CONFIG.APPS_SCRIPT_URL) {
      try {
        const j = await (await fetch(CONFIG.APPS_SCRIPT_URL + '?acao=checklists')).json();
        if (j.ok) { feitosHoje = j.feitos || []; desenhar(); }
      } catch (e) { /* sem status de hoje */ }
    }
  }
  document.addEventListener('tela', e => { if (e.detail === 'checklists') abrir(); });
  if (!$('tela-checklists').hidden) abrir();
})();
