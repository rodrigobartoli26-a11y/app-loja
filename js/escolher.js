// Listas de escolha e datas no layout do app, no lugar das telas do sistema. Vale para todo <select> e <input type="date">, também os criados
// depois: as telas continuam usando os campos normais (value e eventos input/change), só muda o que abre no toque.
(function () {
  const CAMPO = 'select, input[type=date]', MES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const MUITAS = 10; // a partir daqui aparece a busca
  const cria = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt !== undefined) e.textContent = txt; return e; };
  const botao = (cls, txt, fn) => { const b = cria('button', cls, txt); b.type = 'button'; b.onclick = fn; return b; };
  const semAcento = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const fundo = cria('div', 'confirma escolher'); fundo.hidden = true; fundo.setAttribute('role', 'dialog'); fundo.setAttribute('aria-modal', 'true');
  document.body.appendChild(fundo);
  document.documentElement.classList.add('escolhe'); // liga o CSS que tira o toque do campo do sistema
  let campo = null;

  function titulo(c) {
    const vazia = c.options && c.options[0] && !c.options[0].value ? c.options[0].textContent : '';
    return (vazia || (c.labels && c.labels[0] ? c.labels[0].textContent : '') || c.getAttribute('aria-label') || (c.options ? 'Escolha' : 'Escolha a data')).trim().replace(/^\d+\. /, '').replace(/…$/, '');
  }
  function fechar() { if (!campo) return; const c = campo; campo = null; fundo.hidden = true; fundo.innerHTML = ''; if (c.isConnected) c.focus({ preventScroll: true }); }
  function escolher(v) {
    const c = campo, mudou = c.value !== v; fechar(); if (!mudou) return;
    c.value = v; ['input', 'change'].forEach(n => c.dispatchEvent(new Event(n, { bubbles: true })));
  }
  function abrir(c) {
    if (campo || c.disabled || c.readOnly) return;
    campo = c; fundo.innerHTML = ''; fundo.classList.remove('busca');
    const cx = cria('div', 'confirma-caixa'), h = cria('h2', '', titulo(c)); fundo.setAttribute('aria-label', h.textContent); cx.append(h);
    if (c.tagName === 'SELECT') lista(c, cx); else calendario(c, cx);
    fundo.append(cx); fundo.hidden = false;
    const marcado = fundo.querySelector('[aria-pressed=true]') || fundo.querySelector('.es-op, .es-dia:not(:disabled)');
    if (marcado) { marcado.focus({ preventScroll: true }); marcado.scrollIntoView({ block: 'center' }); }
  }

  function lista(c, cx) {
    const l = cria('div', 'es-lista'), ops = [...c.options].filter(o => o.value && !o.disabled && !o.hidden); let grupo = null;
    ops.forEach(o => {
      const g = o.parentElement.tagName === 'OPTGROUP' ? o.parentElement.label : '';
      if (g && g !== grupo) l.append(cria('div', 'es-grupo', g)); grupo = g;
      const b = botao('es-op', o.textContent.trim(), () => escolher(o.value)); b.dataset.busca = o.dataset.busca || ''; b.setAttribute('aria-pressed', String(o.selected)); l.append(b);
    });
    if (ops.length > MUITAS) {
      const q = cria('input', 'campo'), nada = cria('p', 'es-nada', 'Nada encontrado.'); nada.hidden = true;
      q.type = 'search'; q.placeholder = 'Buscar'; q.autocomplete = 'off'; q.setAttribute('aria-label', 'Buscar');
      q.oninput = () => { const t = semAcento(q.value.trim()); let n = 0; l.querySelectorAll('.es-op').forEach(b => { b.hidden = !semAcento(b.textContent + ' ' + b.dataset.busca).includes(t); if (!b.hidden) n++; }); l.querySelectorAll('.es-grupo').forEach(g => { g.hidden = !!t; }); nada.hidden = n > 0; };
      l.append(nada); cx.append(q); fundo.classList.add('busca');
    }
    cx.append(l, botao('btn-acao', 'Voltar', fechar));
  }

  function calendario(c, cx) {
    const hoje = new Date().toLocaleDateString('sv-SE'), min = c.min || '0000', max = c.max || '9999';
    let mes = (c.value || (hoje > max ? max : hoje)).slice(0, 7);
    const nav = cria('div', 'hi-data'), nome = cria('b', 'vd-nome'), dias = cria('div', 'es-dias'); nome.setAttribute('aria-live', 'polite');
    const andar = n => { const d = new Date(mes + '-15T12:00:00Z'); d.setUTCMonth(d.getUTCMonth() + n); mes = d.toISOString().slice(0, 7); desenhar(); };
    const antes = botao('btn-acao', '◀', () => andar(-1)), depois = botao('btn-acao', '▶', () => andar(1));
    antes.setAttribute('aria-label', 'Mês anterior'); depois.setAttribute('aria-label', 'Próximo mês'); nav.append(antes, nome, depois);
    function desenhar() {
      const a = +mes.slice(0, 4), m = +mes.slice(5), n = new Date(Date.UTC(a, m, 0)).getUTCDate(), vago = new Date(Date.UTC(a, m - 1, 1)).getUTCDay();
      nome.textContent = MES[m - 1] + ' de ' + a; antes.disabled = mes <= min.slice(0, 7); depois.disabled = mes >= max.slice(0, 7);
      dias.innerHTML = ''; ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'].forEach(s => dias.append(cria('span', 'es-sem', s)));
      for (let i = 0; i < vago; i++) dias.append(cria('span'));
      for (let d = 1; d <= n; d++) {
        const iso = mes + '-' + String(d).padStart(2, '0'), b = botao('es-dia' + (iso === hoje ? ' hoje' : ''), d, () => escolher(iso));
        b.disabled = iso < min || iso > max; b.setAttribute('aria-pressed', String(iso === c.value)); b.setAttribute('aria-label', d + ' de ' + MES[m - 1] + (iso === hoje ? ', hoje' : '')); dias.append(b);
      }
    }
    desenhar();
    const pe = cria('div', 'dois'); pe.append(botao('btn-acao', 'Voltar', fechar));
    if (hoje >= min && hoje <= max) pe.append(botao('btn-acao forte', 'Hoje', () => escolher(hoje)));
    cx.append(nav, dias, pe);
    if (c.value && c.hasAttribute('data-vazio')) cx.append(botao('btn-link', 'Deixar sem data', () => escolher('')));
  }

  // O campo não recebe o toque (CSS): quem recebe é o elemento em volta dele. Acha o campo pelo lugar tocado.
  const noPonto = e => [...(e.target.querySelectorAll ? e.target.querySelectorAll(CAMPO) : [])].find(c => { const r = c.getBoundingClientRect(); return r.width && e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom; });
  document.addEventListener('click', e => {
    if (e.target === fundo) return fechar();
    if (fundo.contains(e.target)) return;
    const c = e.target.matches && e.target.matches(CAMPO) ? e.target : noPonto(e);
    if (!c) return;
    e.preventDefault(); e.stopPropagation(); abrir(c);
  }, true);
  document.addEventListener('mousedown', e => { if (e.target.matches && e.target.matches(CAMPO)) e.preventDefault(); }, true);
  document.addEventListener('keydown', e => {
    if (campo && e.key === 'Escape') return fechar();
    if (!campo && e.target.matches && e.target.matches('select') && [' ', 'Enter', 'ArrowDown', 'ArrowUp'].includes(e.key)) { e.preventDefault(); abrir(e.target); }
  }, true);
  window.Escolher = { abrir };
  document.addEventListener('tela', fechar); // trocou de tela com a lista aberta
})();
