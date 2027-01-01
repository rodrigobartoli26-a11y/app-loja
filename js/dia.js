// Rotina da loja (equipe): as tarefas que têm hora, na ordem do dia, com quem já fez. Vem junto com os checklists (rotinasTela_ em Rotinas.gs).
// Abre na hora com o que já se sabe; o que foi feito chega por trás. Sem internet, a lista sai dos ajustes guardados e dá para abrir tudo.
(function () {
  const $ = id => document.getElementById(id), esc = x => String(x == null ? '' : x).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const hoje = () => new Date().toLocaleDateString('sv-SE'), hora = v => { const m = Math.round(v * 60); return Math.floor(m / 60) + 'h' + (m % 60 ? String(m % 60).padStart(2, '0') : ''); };
  const BASE = [['abertura', 'Checklist de abertura', 'checklists'], ['limpeza', 'Limpeza do dia', 'checklists'], ['contagem', 'Contagem semanal', 'contagem'], ['horti', 'Hortifruti', 'hortifruti'], ['massas', 'Massas', 'hortifruti'], ['caixa', 'Fechamento de caixa', 'fechamento'], ['fechamento', 'Checklist de fechamento', 'checklists']];
  // O desenho do botão de cada tarefa (js/icones.js).
  const ICONE = { abertura: 'checklists', limpeza: 'checklists', fechamento: 'checklists', horti: 'hortifruti', massas: 'hortifruti', caixa: 'fechamento', contagem: 'contagem' };
  function guardada() {
    try { const g = JSON.parse(localStorage.getItem('rotinaDia') || 'null'); if (g && g.dia === hoje()) return g.l; } catch (e) { /* monta pelos ajustes */ }
    const s = new Date().getDay(), r = (CONFIG.AJUSTES || {}).rotinas || {};
    return BASE.filter(([k]) => (k !== 'limpeza' || ((CONFIG.CHECKLISTS.limpezas || {})[s] || []).length) && (r[k] && r[k].dias ? r[k].dias.includes(s) : k !== 'contagem' || s === 0))
      .map(([k, n, ir]) => ({ k, n, ir, ate: r[k] && r[k].ate != null ? r[k].ate : undefined, antes: r[k] ? r[k].antes : 0 }));
  }
  const linha = (x, i) => {
    const quando = x.ate === undefined ? '' : (x.lembra || !x.antes ? '' : 'das ' + hora(x.ate - x.antes) + ' ') + 'até as ' + hora(x.ate);
    const sub = x.ok ? 'Feito' + (x.quem ? ' por ' + x.quem : '') + (x.hora ? ' às ' + x.hora.replace(':', 'h') : '') + (x.faltaram ? ', faltou ' + x.faltaram : '') : (x.atrasado ? 'era até as ' + hora(x.ate) : quando) + (x.det ? (quando ? ': ' : '') + x.det : '');
    const abre = x.ir === 'checklists' ? ' data-checklist="' + esc(x.k) + '"' : x.ir === 'hortifruti' ? ' data-horti="' + (x.k === 'massas' ? 'M' : 'H') + '"' : '';
    return '<a class="av-cx di-linha' + (x.ok ? ' feita' : x.atrasado ? ' urgente' : x.lembra ? ' agora' : '') + '" href="#' + esc(x.ir) + '"' + abre + '><span class="di-num">' + (i + 1) + '</span><span class="di-n" aria-hidden="true">' + window.icone(ICONE[x.k] || x.ir) + '</span><span class="txt"><b>' + esc(x.n) + '</b><small>' + (x.atrasado && !x.ok ? '<em>⚠ Atrasada</em>' + (sub ? ', ' : '') : '') + (x.ok ? '✓ ' : '') + esc(sub) + '</small></span>' + (x.lembra && !x.ok ? '<span class="di-faz">Fazer</span>' : '') + '</a>';
  };
  function desenhar(l) {
    const e = escalaDoDia(new Date());
    $('diEquipe').innerHTML = '<b>Hoje, equipe ' + e.equipe + ':</b> ' + e.pessoas.map(esc).join(' • ');
    const d = new Date().toLocaleDateString('pt-BR', { weekday: 'long' }).split('-')[0], n = l.filter(x => x.ok).length;
    $('diConta').textContent = d.charAt(0).toUpperCase() + d.slice(1) + ': ' + n + ' de ' + l.length + ' feitas';
    $('diLista').innerHTML = l.map(linha).join('');
  }
  let vez = 0;
  async function abrir() {
    const minha = ++vez; desenhar(guardada());
    if (!navigator.onLine || !CONFIG.APPS_SCRIPT_URL) return;
    try {
      const j = await App.ler('checklists', null, true);
      if (!j.ok || !Array.isArray(j.rotinas)) return;
      localStorage.setItem('rotinaDia', JSON.stringify({ dia: hoje(), l: j.rotinas })); if (minha === vez) desenhar(j.rotinas);
    } catch (e) { /* fica a guardada */ }
  }
  document.addEventListener('tela', e => { if (e.detail === 'dia') abrir(); });
  document.addEventListener('filaEnviada', () => { if (!$('tela-dia').hidden) abrir(); });
  if (!$('tela-dia').hidden) abrir();
})();
