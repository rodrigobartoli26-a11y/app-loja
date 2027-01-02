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

  // Data e hora escritas na própria foto: é o momento em que ela foi tirada (só existe a câmera do app).
  function carimbar(url) {
    return new Promise(ok => {
      const img = new Image();
      img.onload = () => {
        const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = img.width; c.height = img.height; g.drawImage(img, 0, 0);
        const d = new Date(), txt = d.toLocaleDateString('pt-BR') + '  ' + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
        const h = Math.max(14, Math.round(Math.max(c.width, c.height) / 24)); g.font = 'bold ' + h + 'px sans-serif'; g.textBaseline = 'middle';
        g.fillStyle = 'rgba(0,0,0,.65)'; g.fillRect(0, c.height - h * 1.7, g.measureText(txt).width + h, h * 1.7);
        g.fillStyle = '#fff'; g.fillText(txt, h / 2, c.height - h * 0.85); ok(c.toDataURL('image/jpeg', 0.7));
      };
      img.onerror = () => ok('');
      img.src = url;
    });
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
        <span class="caixa">${r.ok[i] ? '✓' : ''}</span><span class="num-item">${i + 1}.</span><span>${esc(it.t)}${it.foto ? ' 📷' : ''}</span></button>
      ${it.foto ? `<div class="check-foto">${r.fotos[i] ? `<img src="${r.fotos[i]}" alt="Foto">` : ''}
        <button type="button" class="btn-acao" data-foto="${i}">${r.fotos[i] ? '📷 Trocar' : '📷 Tirar foto'}</button></div>` : ''}
    </div>`).join('');
    $('cObsBloco').hidden = n === def.itens.length;
    semana();
    erro('');
  }
  // Na aba Limpeza, a semana toda só para olhar: marca e foto são só as de hoje, lá em cima.
  function semana() {
    const L = CONFIG.CHECKLISTS.limpezas || {}, hoje = new Date().getDay(), nomes = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
    $('cSemana').hidden = tipo !== 'limpeza';
    $('cSemana').innerHTML = '<h2 class="secao">A semana toda</h2>' + [1, 2, 3, 4, 5, 6, 0].filter(d => (L[d] || []).length).map(d =>
      `<div class="cartao${d === hoje ? ' destaque' : ''}"><b>${nomes[d]}${d === hoje ? ' • hoje' : ''}</b>${L[d].map(i => `<div>${esc(i.t)}</div>`).join('')}</div>`).join('');
  }
  $('cLista').addEventListener('click', e => {
    const f = e.target.closest('[data-foto]');
    if (f) return tirarFoto(Number(f.dataset.foto));
    const b = e.target.closest('.check-item'); if (!b) return;
    const r = rascunho(), i = b.dataset.i;
    if (definicao(tipo).itens[i].foto && !r.fotos[i]) return tirarFoto(Number(i)); // sem foto o item não fica feito
    r.ok[i] = !r.ok[i]; salvar(r); desenhar();
  });
  function tirarFoto(i) { fotoAlvo = i; $('cFotoInput').value = ''; $('cFotoInput').click(); }
  $('cFotoInput').addEventListener('change', async e => {
    const arq = e.target.files[0]; if (!arq || fotoAlvo < 0) return;
    const alvo = fotoAlvo, menor = await App.lerFoto(arq, 1024, 0.7), foto = menor && await carimbar(menor); if (!foto) return; // menor, para caber no celular e enviar rápido
    const r = rascunho(); r.fotos[alvo] = foto; r.ok[alvo] = true; salvar(r); desenhar();
  });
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
    App.toast(navigator.onLine ? '✓ ' + def.nome + (tipo === 'fechamento' ? ' concluído.' : ' concluída.') : '✓ Guardado no celular. Vai sozinho quando voltar a internet.');
    location.hash = '#inicio';
  };

  // Veio de um aviso da tela inicial: abre no checklist dele.
  let pedida = '';
  document.addEventListener('click', e => { const a = e.target.closest('[data-checklist]'); if (a) pedida = a.dataset.checklist; });
  async function abrir() {
    const h = new Date().getHours(), t = pedida; pedida = '';
    tipo = definicao(t) && definicao(t).itens.length ? t : App.voltando ? tipo : h >= 17 ? 'fechamento' : 'abertura';
    desenhar();
    if (navigator.onLine && CONFIG.APPS_SCRIPT_URL) {
      try {
        const j = await App.ler('checklists', null, true), era = JSON.stringify(feitosHoje); // só diz quem já fez hoje: dá para ir marcando
        if (j.ok) { feitosHoje = j.feitos || []; if (JSON.stringify(feitosHoje) !== era) desenhar(); }
      } catch (e) { /* sem status de hoje */ }
    }
  }
  document.addEventListener('tela', e => { if (e.detail === 'checklists') abrir(); });
  if (!$('tela-checklists').hidden) abrir();
})();
