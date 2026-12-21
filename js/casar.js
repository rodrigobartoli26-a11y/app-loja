// Liga uma linha lida da nota a um item do Cadastro do fornecedor.
// Ordem: escolha feita na tela → aprendido (aba Preços / "Itens da nota") → palavras parecidas (abreviações: "ACUC" = açúcar).
// Fator = quantas unidades da nota formam 1 unidade do Cadastro (ex.: 36 latas → Coca Pack c/6 = 6).
(function (raiz) {
  const nrm = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const PARADAS = new Set(['pacote', 'pct', 'und', 'unid', 'com', 'para', 'caixa', 'tipo', 'sabor', 'pote', 'cartela', 'saco', 'balde', 'rolo', 'pack',
    'refrig', 'lata', 'frasco', 'galao', 'caixinha', 'bisnaga', 'vidro', 'sache', 'env', 'int']);
  const fichas = t => nrm(t).split(' ').filter(w => (w.length >= 3 || /^\d+(g|kg|ml|l)$/.test(w)) && !PARADAS.has(w));
  // Um erro de letra em palavras longas (ANTARCTICA x Antartica).
  function quase(a, b) {
    if (Math.abs(a.length - b.length) > 1 || Math.min(a.length, b.length) < 6) return false;
    let i = 0, j = 0, dif = 0;
    while (i < a.length && j < b.length) {
      if (a[i] === b[j]) { i++; j++; continue; }
      if (++dif > 1) return false;
      if (a.length > b.length) i++; else if (b.length > a.length) j++; else { i++; j++; }
    }
    return dif + (a.length - i) + (b.length - j) <= 1;
  }
  const bate = (a, b) => a === b || (Math.min(a.length, b.length) >= 3 &&
    ((b.length >= 5 && b.startsWith(a)) || (a.length >= 5 && a.startsWith(b)))) || quase(a, b);
  // Nota: o nome principal é o pedaço antes da primeira "/" (o resto são marcas alternativas, contam só como bônus).
  function pontos(linha, itemNome, un) {
    const fl = fichas(linha);
    const partes = String(itemNome).split('/');
    const nucleo = fichas(partes[0]).filter(w => !/^c\d+$/.test(w)), extra = fichas(partes.slice(1).join(' '));
    if (!nucleo.length) return 0;
    const ok = nucleo.filter(w => fl.some(v => bate(v, w)));
    if (!ok.some(w => /[a-z]{3,}/.test(w))) return 0;
    const bonus = extra.some(w => fl.some(v => bate(v, w))) ? 0.15 : 0;
    // número que não bate (350ml x 500ml) derruba
    const nums = nucleo.filter(w => /^\d+(g|kg|ml|l)$/.test(w)), numsL = fl.filter(w => /^\d+(g|kg|ml|l)$/.test(w));
    const penal = nums.some(w => numsL.length && !numsL.includes(w)) ? 0.3 : 0;
    // unidade parecida (nota "1KG" e item em kg) ajuda a desempatar; mais palavras batidas também
    const unid = un && /\d+kg\b/.test(nrm(linha)) && /\bkg\b/.test(nrm(un)) ? 0.05 : 0;
    return ok.length / nucleo.length + bonus - penal + unid + ok.length * 0.001;
  }
  function tamanhoPack(item) {
    const n = String(item.item).match(/c\/\s*(\d+)/i) || String(item.un || '').match(/(\d+)\s*un\b/i);
    return n ? Number(n[1]) : 1;
  }
  function casar(l, itens, mapa, escolhas) {
    const nomes = itens.map(i => i.item);
    const esc = escolhas && escolhas[l.t];
    if (esc === '-') return { fora: true };
    if (esc) return { item: esc, fator: 1, conhecido: true };
    let melhor = null;
    (mapa || []).forEach(m => {
      if (!nomes.includes(m.item)) return;
      const iguais = nrm(m.d) === nrm(l.t);
      const d = String(m.d).replace(/\([^)]*\)/g, ' '); // tira observações entre parênteses
      const p = iguais ? 9 : (fichas(d).length >= 2 ? pontos(l.t, d) : 0);
      if (p >= 0.75 && (!melhor || p > melhor.p)) melhor = { p, item: m.item, fator: m.f || 1 };
    });
    if (melhor) return { item: melhor.item, fator: melhor.fator, conhecido: true };
    let top = 0, seg = 0, achado = null;
    itens.forEach(i => {
      const p = pontos(l.t, i.item, i.un);
      if (p > top) { seg = top; top = p; achado = i; } else if (p > seg) seg = p;
    });
    if (!achado || top < 0.5 || top - seg < 0.0005) return {};
    const n = String(l.un || 'UN').toUpperCase() === 'UN' ? tamanhoPack(achado) : 1;
    return { item: achado.item, fator: n, conhecido: false };
  }
  raiz.Casar = { casar, nrm };
})(typeof window !== 'undefined' ? window : globalThis);
