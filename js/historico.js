// Tela Histórico do dia (Gestão): o que a equipe lançou num dia, num lugar só.
// Em cima o fechamento de caixa (resumo). Embaixo um grupo por tipo (checklists, depósito, recebimentos…),
// fechado, com a contagem; tocar no nome abre os lançamentos com hora, quem e fotos.
(function () {
  const $ = id => document.getElementById(id);
  const esc = t => String(t == null ? '' : t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const brl = v => 'R$ ' + (Number(v) || 0).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const isoLocal = d => new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
  let dados = null, abertos = {}, pedido = 0;

  function desenharFech() {
    const f = dados.fechamento, hoje = dados.data === isoLocal(new Date());
    if (!f) { $('hiFech').innerHTML = `<div class="hi-fech hi-vazio">${hoje ? 'Ainda não lançado hoje.' : '<span class="hi-status aviso">Não lançado</span>'}</div>`; return; }
    const dif = Number(f.diferenca) || 0, tol = CONFIG.FECH_TOLERANCIA || 20, ok = Math.abs(dif) < tol;
    const linha = (a, b) => `<div class="linha"><span>${a}</span><b>${b}</b></div>`;
    $('hiFech').innerHTML = `<div class="hi-fech${ok && !f.alertas ? '' : ' alerta'}">
      <div class="linha grande"><span>Vendas do dia</span><b>${brl(f.totalDia)}</b></div>
      ${linha('Diferença no balcão', ok ? `<span class="hi-status ok">✓ OK ${brl(dif)}</span>` : `<span class="hi-status aviso">${brl(dif)}</span>`)}
      ${linha('iFood', brl(f.delivery))}
      ${linha('Envelope', brl(f.envelope))}
      ${linha('Fica para amanhã', brl(f.seguinte))}
      ${linha('Quem fechou', esc(f.quem))}
      ${f.alertas ? `<p class="aviso">${esc(f.alertas).replace(/ \| /g, '<br>')}</p>` : ''}
      ${f.obs ? `<p>Obs: ${esc(f.obs)}</p>` : ''}
      <div class="hi-links">${f.imagem ? `<a href="${esc(f.imagem)}" target="_blank" rel="noopener">🖼️ Ver imagem</a>` : ''}${(f.fotos || []).map(l => `<a href="${esc(l.url)}" target="_blank" rel="noopener">📷 ${esc(l.t)}</a>`).join('')}</div>
    </div>`;
  }

  function item(x) {
    return `<div class="hi-item${x.alerta ? ' alerta' : ''}${x.desfeito ? ' desfeito' : ''}">${x.desfeito ? '<strong class="hi-desf">✕ PEDIDO DESFEITO: não vale mais</strong>' : ''}<div class="cab"><b class="h">${esc(x.hora)}</b><b>${esc(x.txt)}</b><small>${esc(x.quem)}</small></div>
      ${x.st && !x.desfeito ? `<strong class="hi-st">${esc(x.st)}</strong>` : ''}
      ${x.espera ? '<strong class="hi-espera">⏳ Esperando a sua conferência em Entregas: ainda não entrou no estoque</strong>' : ''}
      ${x.sub ? `<pre>${esc(x.sub)}</pre>` : ''}
      ${(x.links || []).length ? `<div class="hi-links">${x.links.map(l => `<a href="${esc(l.url)}" target="_blank" rel="noopener">📷 ${esc(l.t)}</a>`).join('')}</div>` : ''}</div>`;
  }
  // Os desfeitos ficam recolhidos numa linha só; tocar abre.
  function desfeitos(g) {
    const l = g.itens.filter(x => x.desfeito), ab = abertos['desf-' + g.id]; if (!l.length) return '';
    return `<button type="button" class="hi-verdesf" data-desf="${esc(g.id)}" aria-expanded="${!!ab}"><span aria-hidden="true">${ab ? '▾' : '▸'} ✕</span> ${l.length} desfeito${l.length > 1 ? 's' : ''}</button>` + (ab ? l.map(item).join('') : '');
  }
  function desenharGrupos() {
    $('hiGrupos').innerHTML = dados.grupos.map(g => {
      const n = g.itens.filter(x => !x.desfeito).length, desf = g.itens.length - n, ab = g.itens.length && abertos[g.id], al = g.itens.filter(x => x.alerta).length;
      return `<button type="button" class="grupo-cab${ab ? ' aberto' : ''}${al ? ' tem' : ''}" data-g="${esc(g.id)}" aria-expanded="${!!ab}" ${g.itens.length ? '' : 'disabled'}>
          <span class="seta" aria-hidden="true">${g.itens.length ? (ab ? '▾' : '▸') : '–'}</span><b>${esc(g.titulo)}</b><small>${n || desf ? [n || '', al ? '⚠ ' + al : '', desf ? desf + ' desfeito' + (desf > 1 ? 's' : '') : ''].filter(Boolean).join(' • ') : 'nada'}</small></button>` +
        (ab ? `<div class="grupo-corpo">${g.itens.filter(x => !x.desfeito).map(item).join('')}${desfeitos(g)}<button type="button" class="btn-link grupo-fechar" data-g="${esc(g.id)}">▴ Fechar ${esc(g.titulo)}</button></div>` : '');
    }).join('');
  }
  $('hiGrupos').addEventListener('click', e => {
    const d = e.target.closest('[data-desf]'); if (d) { const k = 'desf-' + d.dataset.desf; abertos[k] = !abertos[k]; return desenharGrupos(); }
    const b = e.target.closest('[data-g]'); if (!b) return;
    const k = b.dataset.g; abertos[k] = !abertos[k]; desenharGrupos();
    if (!abertos[k]) { const c = $('hiGrupos').querySelector(`.grupo-cab[data-g="${k}"]`); if (c) c.scrollIntoView({ block: 'start' }); }
  });

  async function carregar(dia) {
    $('hiData').value = dia; abertos = {};
    const guard = JSON.parse(localStorage.getItem('historico') || '{}');
    dados = guard[dia] || null;
    if (dados) { desenharFech(); desenharGrupos(); } else { $('hiFech').innerHTML = ''; $('hiGrupos').innerHTML = ''; }
    if (!navigator.onLine || !CONFIG.APPS_SCRIPT_URL) { $('hiInfo').textContent = dados ? '⚠ Sem internet: mostrando o que foi visto antes.' : '⚠ Sem internet.'; return; }
    $('hiInfo').textContent = 'Carregando…';
    const meu = ++pedido;
    try {
      const j = await App.ler('historico', { data: dia });
      if (meu !== pedido) return;
      if (!j.ok) throw new Error(j.erro);
      dados = j; localStorage.setItem('historico', JSON.stringify({ [dia]: j }));
      $('hiInfo').textContent = ''; desenharFech(); desenharGrupos();
    } catch (e) { if (meu === pedido) $('hiInfo').textContent = '⚠ Não consegui carregar. Tente de novo.'; }
  }
  const mudar = n => { const d = new Date(($('hiData').value || isoLocal(new Date())) + 'T12:00:00'); d.setDate(d.getDate() + n); carregar(isoLocal(d)); };
  $('hiAntes').onclick = () => mudar(-1);
  $('hiDepois').onclick = () => mudar(1);
  $('hiData').addEventListener('change', () => { if ($('hiData').value) carregar($('hiData').value); });

  document.addEventListener('tela', e => { if (e.detail === 'historico') carregar($('hiData').value || isoLocal(new Date())); });
  if (!$('tela-historico').hidden) carregar(isoLocal(new Date()));
})();
