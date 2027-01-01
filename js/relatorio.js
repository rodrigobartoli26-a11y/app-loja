// Relatórios do Financeiro em imagem (Contas, Vendas, CMV e DRE). A imagem é feita do que está na tela, então os números são sempre os mesmos.
// O celular abre a lista de apps para mandar; nada fica guardado no app.
(function () {
  const limpo = e => e ? e.textContent.replace(/\s+/g, ' ').trim() : '';
  const cor = e => e.classList.contains('ruim') || e.querySelector('.ruim') ? '#A30D12' : e.classList.contains('bom') || e.querySelector('.bom') ? '#0B5D1E' : '#000';
  // Lê os blocos da tela, na ordem, e devolve as linhas do relatório: { t: tipo, a: texto, sub, v: valor, p: % }.
  function linhas(raiz) {
    const out = [];
    const ler = e => {
      const c = e.classList;
      if (e.hidden && !c.contains('cc-corpo') || c.contains('rs-barra')) return; // parte fechada na tela (dobra.js) sai aberta na imagem
      if (e.tagName === 'H2') { const b = e.querySelector('b'); return out.push({ t: 'sec', a: limpo(e.querySelector('span') || e).replace(/^[▶▾] /, ''), v: limpo(b) }); }
      if (c.contains('fi-conta')) { const b = e.querySelectorAll('.fi-linha > b'); return out.push({ t: 'lin', a: limpo(b[0]), v: limpo(b[1]), sub: [limpo(e.querySelector('.det')), limpo(e.querySelector('.qd'))].filter(Boolean).join(' · '), cor: c.contains('vencida') ? '#A30D12' : '#000' }); }
      if (c.contains('rs-topo')) return [...e.children].forEach(x => out.push({ t: 'lin', grande: true, a: limpo(x.querySelector('small')), v: limpo(x.querySelector('strong')), cor: cor(x) }));
      if (c.contains('rs-sub')) { const s = e.querySelectorAll('span'); return out.push({ t: 'sub', a: limpo(s[0]), v: limpo(s[1]), cor: s[1] ? cor(s[1]) : '#000' }); }
      if (c.contains('rs-dre')) {
        if (c.contains('cab')) return;
        return out.push({ t: 'lin', a: limpo(e.querySelector('span')).replace(/^[▶▾] /, ''), v: limpo(e.querySelector('b')), p: limpo(e.querySelector('em')), dentro: c.contains('dentro'), forte: c.contains('forte') || c.contains('fim'), grande: c.contains('fim'), caixa: c.contains('fim'), cor: cor(e) });
      }
      if (c.contains('linha')) { if (e.querySelector('b em')) return out.push({ t: 'lin', a: limpo(e.querySelector('span')), v: limpo(e.querySelector('b')).replace('% ', '% · '), cor: cor(e) }); const s = e.querySelector('span').cloneNode(true), n = s.querySelector('small'), sub = limpo(n); if (n) n.remove(); return out.push({ t: 'lin', a: limpo(s), v: limpo(e.querySelector('b')), sub, grande: c.contains('grande'), cor: cor(e) }); }
      if (c.contains('vd-item')) return out.push({ t: 'lin', a: limpo(e.querySelector('span')), v: limpo(e.querySelector('b')).replace(/ ▶$/, '') });
      if (c.contains('aviso')) return out.push({ t: 'aviso', a: '⚠ ' + limpo(e) });
      if (c.contains('rs-frase')) return out.push({ t: 'texto', forte: true, caixa: true, a: limpo(e), cor: cor(e) });
      if ((e.tagName === 'P' || e.tagName === 'SMALL') && !/^(Toque|O risco)/.test(limpo(e))) return out.push({ t: 'texto', a: limpo(e), forte: c.contains('forte'), cor: '#000' });
      if (e.tagName !== 'P' && e.tagName !== 'SMALL') [...e.children].forEach(ler);
    };
    [...raiz.children].forEach(ler);
    return out;
  }
  // Resultado final: caixa inteira amarela ou vermelha (passou, negativo), como no total do fechamento. As outras linhas só têm a letra colorida.
  function desenhar(titulo, sub, ls) {
    ls.filter(l => l.caixa).forEach(l => { l.fundo = l.cor === '#A30D12' ? '#C00000' : '#FFB62C'; l.cor = l.fundo === '#C00000' ? '#FFFFFF' : '#000'; });
    const W = 1080, X = 60, D = W - 60, cv = document.createElement('canvas'), F = (w, n) => w + ' ' + n + 'px "Baloo 2", system-ui, sans-serif';
    let c = cv.getContext('2d');
    const quebra = (s, f, larg) => { c.font = f; const r = []; let a = ''; s.split(' ').forEach(p => { const n = a ? a + ' ' + p : p; if (a && c.measureText(n).width > larg) { r.push(a); a = p; } else a = n; }); if (a) r.push(a); return r; };
    const t = (s, x, y, f, cor, al) => { c.font = f; c.fillStyle = cor || '#000'; c.textAlign = al || 'left'; c.fillText(s, x, y); };
    const temP = ls.some(l => l.p);
    // Passa duas vezes: a primeira só mede a altura, a segunda desenha.
    const passar = pinta => {
      let y = 184;
      ls.forEach((l, k) => {
        if (l.t === 'sec') { y += 14; if (pinta) { c.fillStyle = '#17181B'; c.fillRect(40, y, W - 80, 58); t(l.a, X, y + 40, F(700, 31), '#fff'); if (l.v) t(l.v, D, y + 40, F(700, 31), '#fff', 'right'); } y += 66; return; }
        if (l.t === 'lin') {
          const n = l.grande ? 38 : 32, fv = F(l.dentro ? 500 : 800, l.dentro ? 30 : n), x = X + (l.dentro ? 34 : 0), dv = temP ? D - 130 : D;
          c.font = fv; const larg = dv - x - c.measureText(l.v).width - 24;
          const nomes = quebra(l.a, F(l.dentro || !(l.forte || l.grande) ? 500 : 700, l.dentro ? 30 : n), larg), subs = l.sub ? quebra(l.sub, F(500, 25), larg) : [];
          const h = nomes.length * (n + 8) + subs.length * 32 + 20;
          if (pinta && l.fundo) { c.fillStyle = l.fundo; c.fillRect(40, y + 2, W - 80, h - 4); }
          if (pinta) {
            if (k && ls[k - 1].t === 'lin' && !l.dentro) { c.fillStyle = '#BDBDBD'; c.fillRect(40, y, W - 80, 2); }
            nomes.forEach((s, i) => t(s, x, y + 8 + n + i * (n + 8), F(l.dentro || !(l.forte || l.grande) ? 500 : 700, l.dentro ? 30 : n), l.cor));
            subs.forEach((s, i) => t(s, x, y + nomes.length * (n + 8) + 32 + i * 32, F(500, 25), l.cor === '#000' ? '#333' : l.cor));
            t(l.v, dv, y + 8 + n, fv, l.cor, 'right'); if (l.p) t(l.p, D, y + 8 + n, F(700, 27), l.cor, 'right');
          }
          y += h; return;
        }
        if (l.t === 'sub') { if (pinta) { t(l.a, X, y + 22, F(500, 25), '#333'); t(l.v, D, y + 22, F(700, 26), l.cor, 'right'); } y += 40; return; }
        const f = F(l.forte ? 700 : 500, l.forte ? 32 : 26), alt = l.forte ? 42 : 34, r = quebra(l.a, f, W - 2 * X - (l.t === 'aviso' ? 24 : 0));
        if (l.t === 'aviso') { if (pinta) { c.fillStyle = '#FFE7B8'; c.fillRect(40, y + 8, W - 80, r.length * alt + 24); c.fillStyle = '#000'; c.fillRect(40, y + 8, 8, r.length * alt + 24); } y += 14; }
        if (l.fundo) { if (pinta) { c.fillStyle = l.fundo; c.fillRect(40, y - 2, W - 80, r.length * alt + 8); } }
        if (pinta) r.forEach((s, i) => t(s, X + (l.t === 'aviso' ? 8 : 0), y + 28 + i * alt, f, l.cor));
        y += r.length * alt + (l.t === 'aviso' ? 30 : 14);
      });
      return y;
    };
    cv.width = W; const fimY = passar(false), H = fimY + Envio.RODAPE - 20; cv.height = H; c = cv.getContext('2d');
    c.fillStyle = '#fff'; c.fillRect(0, 0, W, H); Envio.cabecalho(c, W, titulo, sub); passar(true);
    Envio.rodape(c, W, fimY);
    return cv.toDataURL('image/jpeg', 0.9);
  }
  // raiz: elemento com o conteúdo; antes: linhas a mais no começo.
  function enviar(titulo, sub, raiz, antes) {
    const ls = (antes || []).concat(linhas(raiz));
    if (!ls.length) return App.toast('⚠ Nada para mostrar neste período.');
    return Envio.compartilhar(desenhar(titulo, sub, ls), titulo.charAt(0) + titulo.slice(1).toLowerCase().replace(/cmv|dre/g, x => x.toUpperCase()) + ' ' + sub.replace(/[\/\\:]/g, '-'));
  }
  window.Relatorio = { enviar };
})();
