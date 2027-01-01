// Financeiro › Contas a pagar (só Gestão). Dados da planilha "Lançamentos pendentes", sempre com o PIN conferido lá.
// Nada fica gravado no celular: sem internet a tela não abre as contas. Enquanto a Gestão usa o app, a última lista fica na memória e a tela abre na hora.
(function () {
  const $ = id => document.getElementById(id);
  const esc = t => String(t == null ? '' : t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const reais = v => 'R$ ' + Number(v || 0).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+,)/g, '.');
  const num = v => { const t = String(v || '').replace(/[R$\s]/g, ''); const n = Number(t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t); return isNaN(n) ? 0 : n; };
  const dm = iso => iso.slice(8, 10) + '/' + iso.slice(5, 7), dma = iso => dm(iso) + '/' + iso.slice(0, 4);
  const dias = (a, b) => Math.round((new Date(b + 'T12:00:00Z') - new Date(a + 'T12:00:00Z')) / 864e5); // de a até b
  const plural = n => n + (n === 1 ? ' dia' : ' dias');
  let dados = null, aberta = '', grupos = {}, ocupado = false, pedido = 0, novaId = '', dono = '';

  function quando(c) {
    if (!c.venc) return ['Sem vencimento', false];
    const n = dias(dados.hoje, c.venc);
    return n < 0 ? ['⚠ ' + dm(c.venc) + ', há ' + plural(-n), true] : n === 0 ? ['⚠ Vence hoje', true] : n === 1 ? ['amanhã, ' + dm(c.venc), false] : [dm(c.venc) + ', em ' + plural(n), false];
  }
  const botao = (op, t, cls) => '<button type="button" class="btn-acao ' + (cls || '') + '" data-op="' + op + '">' + t + '</button>';
  // "Caixa Mix NF 3260 boleto A/D (embalagens)" → nome em destaque e o resto embaixo.
  const partes = t => { const m = String(t).match(/^(.{2,}?)\s+(?:[–-]\s+)?((?:NF|boleto|parcela|\(|[–-]\s).*)$/i); return m ? [m[1], m[2].replace(/^[–-]\s+/, '').replace(/^\((.*)\)$/, '$1')] : [t, '']; };
  // Conta fixa: "ALUGUEL - QUIOSQUE" vira "Aluguel - Quiosque", com o mês embaixo.
  const MES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const nomeFixa = t => t.toLowerCase().split(' ').map((p, i) => /^(icms|inss|fgts)$/.test(p) ? p.toUpperCase() : i && /^(de|da|do)$/.test(p) ? p : p.charAt(0).toUpperCase() + p.slice(1)).join(' ');
  const nomeDe = c => c.fixa ? [nomeFixa(c.oque), 'fixa, ' + MES[+c.venc.slice(5, 7) - 1]] : partes(c.oque);
  function cartao(c, tipo) {
    const ab = aberta === tipo + c.chave, [txt, alerta] = tipo === 'sv' ? ['dia ' + dm(c.venc), false] : tipo === 'ab' ? quando(c) : tipo === 'pg' ? ['✓ Pago em ' + dm(c.pago), false] : ['✕ Não autorizada' + (c.venc ? ', vencia ' + dm(c.venc) : ''), false];
    const link = ((c.como || '').match(/comprovante .*?(https:\/\/\S+)/) || [])[1];
    const acoes = tipo === 'ab' ? botao('pago', '✓ Pago', 'forte') + (c.fixa ? botao('valor', '✏ Mudar valor') : (c.venc ? botao('vencer', '📅 Mudar vencimento') : '') + botao('naoAutorizada', '✕ Não autorizada')) + (c.manual ? botao('apagar', '🗑 Apagar') : '')
      : tipo === 'sv' ? botao('valor', '✏ Colocar o valor', 'forte') : tipo === 'pg' ? (link ? '<a class="btn-acao" href="' + esc(link) + '" target="_blank" rel="noopener">📎 Ver comprovante</a>' : '') + botao('desfazer', '↩ Desfazer: não foi pago') : botao('voltar', '↩ Voltar para a lista');
    return '<div class="cartao fi-conta' + (alerta ? ' vencida' : '') + '" data-t="' + tipo + '" data-k="' + esc(c.chave) + '"><button type="button" class="fi-linha" aria-expanded="' + ab + '"><b>' + esc(nomeDe(c)[0]) + '</b><b class="v">' + (tipo === 'sv' ? 'sem valor' : reais(c.valor)) + '</b>' +
      '<small class="det">' + esc(nomeDe(c)[1]) + '</small><small class="qd' + (alerta ? ' alerta' : '') + '">' + txt + '</small></button>' + (ab ? '<div class="eq-acoes">' + acoes + '</div>' : '') + '</div>';
  }
  // ---------- Filtro pela data de vencimento (as pagas, pelo dia do pagamento) ----------
  const dia = (iso, n) => new Date(Date.parse(iso + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
  const fimMes = iso => new Date(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7), 0, 12)).toISOString().slice(0, 10);
  // Devolve [de, até, nome] ou null quando mostra tudo.
  function periodo() {
    const h = dados.hoje, prox = dia(fimMes(h), 1), p = $('fiPer').value, a = $('fiDe').value, b = $('fiAte').value;
    if (p === 'datas') return a || b ? [a, b, a && b ? (a === b ? dma(a) : dma(a) + ' a ' + dma(b)) : a ? 'a partir de ' + dma(a) : 'até ' + dma(b)] : null;
    const seg = dia(h, -((new Date(h + 'T12:00:00Z').getUTCDay() + 6) % 7)), sem = (a, t) => [a, dia(a, 6), t + ', ' + dm(a) + ' a ' + dm(dia(a, 6))]; // semana de segunda a domingo
    return { venc: ['', dia(h, -1), 'vencidas'], hoje: [h, h, 'vencem hoje'], sem: sem(seg, 'esta semana'), sem2: sem(dia(seg, 7), 'semana que vem'), mes: [h.slice(0, 8) + '01', fimMes(h), 'mês de ' + MES[+h.slice(5, 7) - 1]], prox: [prox, fimMes(prox), 'mês de ' + MES[+prox.slice(5, 7) - 1]] }[p] || null;
  }
  const dentro = (data, p) => !p || (!!data && (!p[0] || data >= p[0]) && (!p[1] || data <= p[1]));
  // ---------- As partes da tela: cada conta aparece em uma só ----------
  // 1) Pix a fornecedores: sempre os cinco, mesmo sem nada em aberto. 2) Boletos e outras contas. 3) Fixas sem valor.
  // O filtro do topo vale para a tela inteira, e o total é sempre a soma do que ele mostra. Nota sem data (hortifruti, Gabriel…) só entra em "Todas"; nos outros filtros continua à vista, marcada "sem data".
  const RR = 'RR', PIX = [
    ['Eco Frutas', 'Lance a nota em Recebimento, com o valor. Ela entra aqui e soma. Com 5 notas, vem o aviso para pagar.'],
    ['Irineu Citrus', 'Quando a entrega é lançada em Recebimento, ela aparece aqui para você colocar o valor.'],
    ['Gabriel', 'Quando a entrega é lançada em Recebimento, ela aparece aqui com o valor da produção já preenchido. Você só soma os temperos.'],
    [RR, 'Lance a nota em Recebimento, com o valor. Ela entra aqui para pagar em 7 dias.'],
    ['Mar Doce', 'Quando a entrega é lançada em Recebimento, ela aparece aqui para você colocar o valor.']];
  function fornecedores() {
    const h = dados.horti || [], vazio = f => ({ forn: f, notas: [], semValor: [], total: 0, livre: true });
    return PIX.map(([f, dica]) => Object.assign({ dica }, f === RR ? Object.assign(vazio(RR), { contas: dados.abertas.filter(c => !c.fixa && primeira(c) === 'rr') }) : h.find(x => x.forn === f) || vazio(f)))
      .concat(h.filter(x => !PIX.some(p => p[0] === x.forn)));
  }
  const totalDe = l => l.reduce((s, c) => s + c.valor, 0);
  // Contas que não são desses fornecedores.
  const outras = () => { const la = {}; fornecedores().forEach(x => (x.contas || x.notas).forEach(c => { la[c.chave] = 1; })); return dados.abertas.filter(c => !la[c.chave]); };
  const noFiltro = l => { const p = periodo(); return l.filter(c => dentro(c.venc, p)); }; // sem filtro, passa tudo
  const totalPix = () => totalDe(noFiltro(dados.abertas)) - totalDe(noFiltro(outras()));
  const nomeTotal = p => !p ? 'Todas as contas em aberto' : p[2].charAt(0).toUpperCase() + p[2].slice(1);
  const cab = (t, v) => '<h2 class="secao fi-cab"><span>' + t + '</span><b>' + v + '</b></h2>';
  const grupo = l => '<div class="fi-grupo">' + l.map(c => cartao(c, 'ab')).join('') + '</div>';
  const abre = (id, ab, t, dir, alerta) => '<button type="button" class="grupo-cab' + (ab ? ' aberto' : '') + '" data-g="' + esc(id) + '" aria-expanded="' + ab + '"><span class="seta">' + (ab ? '▾' : '▸') + '</span><b>' + t + '</b><small' + (alerta ? ' class="alerta"' : '') + '>' + dir + '</small></button>';
  // Resumo à direita do nome: o que falta fazer e o total.
  function resumoPix(x) {
    const per = periodo();
    if (x.contas) {
      const l = noFiltro(x.contas); if (!l.length) return [x.contas.length ? 'nada nessas datas' : 'nada em aberto', false];
      const v = l.filter(c => c.venc && c.venc < dados.hoje).length, p = l.map(c => c.venc).filter(Boolean).sort()[0];
      return [(v ? '⚠ ' + v + (v === 1 ? ' vencida' : ' vencidas') : p === dados.hoje ? '⚠ vence hoje' : p ? 'vence ' + dm(p) : l.length + ' em aberto') + '<br>' + reais(totalDe(l)), !!v || p === dados.hoje];
    }
    if (!x.notas.length && !x.semValor.length) return ['nada em aberto', false];
    const n = x.notas.length, s = x.semValor.length, pagar = !x.livre && !x.faltam;
    return [(s ? '⚠ ' + s + ' sem valor' : x.livre ? n + ' em aberto' : pagar ? '⚠ pagar, ' + n + ' notas' : n + ' de ' + (n + x.faltam) + ' notas') + (per && n ? ', sem data' : '') + (n ? '<br>' + reais(x.total) : ''), !!s || pagar];
  }
  function desenharPix() {
    return cab('Pix a fornecedores', reais(totalPix())) + fornecedores().map(x => {
      const id = 'px' + x.forn, r = resumoPix(x), l = x.contas && noFiltro(x.contas), tem = l ? l.length : x.notas.length || x.semValor.length;
      return abre(id, !!grupos[id], esc(x.forn) + (x.forn === 'Eco Frutas' ? ' (hortifruti)' : ''), r[0], r[1]) + (!grupos[id] ? '' : !tem ? '<p class="nota fi-dica">' + (l && x.contas.length ? 'Nenhuma conta do ' + x.forn + ' nessas datas. Escolha "Todas as datas" para ver as outras.' : x.dica) + '</p>' : l ? grupo(l) : HortiPix.html(x, dados.hoje));
    }).join('');
  }
  // Pagamentos que o robô viu sair do C6 e que parecem ser destas contas (PagamentosC6.gs). Um toque dá a baixa; "Não é" some com a sugestão.
  function desenharC6() {
    const l = (dados.c6 || []).map(p => Object.assign({}, p, { l: p.contas.map(k => dados.abertas.find(c => c.chave === k)).filter(Boolean) })).filter(p => p.l.length); if (!l.length) return '';
    const nome = c => esc(nomeDe(c)[0]) + '<small class="nota">' + esc([nomeDe(c)[1], c.venc ? 'vence ' + dm(c.venc) : ''].filter(Boolean).join(', ')) + '</small>';
    return '<h2 class="secao">Saiu do C6: confirme</h2>' + l.map(p => '<div class="cartao c6-pg" data-c6="' + esc(p.cod) + '"><div class="linha"><span>' + (p.escolher ? 'Qual destas foi paga?' : p.l.map(nome).join('')) + '</span><b>' + reais(p.v) + '</b></div><p class="nota">' + (p.tipo === 'BOLETO' ? 'Boleto pago' : 'Pago') + ' em ' + dm(p.d) + (p.tipo === 'BOLETO' ? '. Achei pelo valor e pela data.' : '') + '</p>' +
      (p.escolher ? p.l.map(c => '<button type="button" class="btn-acao c6-op" data-sim="' + esc(c.chave) + '"><span>' + nome(c) + '</span><b>✓ É esta</b></button>').join('') + '<button type="button" class="btn-acao" data-nao>✕ Nenhuma</button>' : '<div class="eq-acoes"><button type="button" class="btn-acao" data-nao>✕ Não é esta</button><button type="button" class="btn-acao forte" data-sim>✓ Confirmar</button></div>') + '</div>').join('');
  }
  $('fiC6').addEventListener('click', e => {
    const b = e.target.closest('[data-sim], [data-nao]'); if (!b || ocupado) return;
    const p = dados.c6.find(x => x.cod === b.closest('[data-c6]').dataset.c6), sim = b.dataset.sim; if (!p) return;
    if (sim === undefined) return gravar({ op: 'c6nao', cod: p.cod, chaves: p.contas }, 'Certo, não é essa. A conta continua em aberto.');
    gravar({ op: 'c6sim', cod: p.cod, chaves: p.escolher ? [sim] : p.contas }, 'Baixa feita em ' + dm(p.d) + '. Errou? Desfaça em "Pagas".');
  });
  // Faixas de vencimento: começam fechadas. Com filtro, abertas.
  const faixas = l => { const g = [['Vencidas', []], ['Hoje e próximos 7 dias', []], ['Depois', []], ['Sem vencimento', []]]; l.forEach(c => { const n = c.venc ? dias(dados.hoje, c.venc) : null; g[n === null ? 3 : n < 0 ? 0 : n <= 7 ? 1 : 2][1].push(c); }); return g.filter(x => x[1].length); };
  $('fiPer').addEventListener('change', () => { aberta = ''; document.querySelectorAll('.fiDatas').forEach(x => { x.hidden = $('fiPer').value !== 'datas'; }); if (dados) desenhar(); });
  ['fiDe', 'fiAte'].forEach(id => $(id).addEventListener('change', () => {
    const a = $('fiDe').value, b = $('fiAte').value;
    if (a && b && a > b) { $(id === 'fiDe' ? 'fiAte' : 'fiDe').value = $(id).value; App.toast('A data final não pode ser antes da inicial. Ajustei.'); }
    if (dados) desenhar();
  }));

  function desenhar() {
    const tem = !!dados; const vistas = tem ? noFiltro(outras()) : [], per = tem ? periodo() : null; $('fiFiltro').hidden = $('fiGeral').hidden = !tem; $('fiRel').hidden = !tem || !dados.abertas.length; $('fiNova').hidden = !tem || !$('fiForm').hidden;
    if (!tem) { $('fiLista').innerHTML = $('fiGuardadas').innerHTML = $('fiPix').innerHTML = $('fiOutras').innerHTML = $('fiC6').innerHTML = ''; return; }
    $('fiC6').innerHTML = desenharC6();
    const todas = noFiltro(dados.abertas), semData = per ? totalDe(dados.abertas.filter(c => !c.venc)) : 0;
    $('fiGeral').innerHTML = '<span>' + nomeTotal(per) + '</span><b>' + reais(totalDe(todas)) + '</b><small>' + (todas.length === 1 ? '1 conta' : todas.length + ' contas') + (per ? '' : ', vencidas e a vencer') + (semData ? '. Fora da soma: ' + reais(semData) + ' sem data de vencimento' : '') + '</small>';
    $('fiPix').innerHTML = desenharPix();
    $('fiOutras').innerHTML = cab('Boletos e outras contas', reais(totalDe(vistas)));
    $('fiAvisoFx').hidden = !(per && per[1] > dia(dados.hoje, 10) && per[1].slice(0, 7) > dados.hoje.slice(0, 7));
    const fx = faixas(vistas); // uma faixa só com filtro (ex.: Vencidas): vai direto, sem repetir o título e a soma
    $('fiLista').innerHTML = per && fx.length === 1 ? grupo(vistas) : fx.length ? fx.map(([t, l]) => { const id = 'fx' + t, ab = grupos[id] === undefined ? !!per : grupos[id]; return abre(id, ab, t + ' (' + l.length + ')', reais(totalDe(l)), t === 'Vencidas') + (ab ? grupo(l) : ''); }).join('')
      : '<p class="info">' + (per ? '✓ Nenhum boleto ou outra conta nessas datas.' : '✓ Nenhuma outra conta em aberto.') + '</p>';
    const pp = $('fiPer').value === 'venc' ? null : per; // "vencidas" não é um período de pagamento
    const sanfona = (id, t, l, tipo) => l.length ? '<button type="button" class="grupo-cab' + (grupos[id] ? ' aberto' : '') + '" data-g="' + id + '" aria-expanded="' + !!grupos[id] + '"><span class="seta">' + (grupos[id] ? '▾' : '▸') + '</span><b>' + t + '</b><small>' + l.length + '</small></button>' + (grupos[id] ? '<div style="margin-top:10px">' + l.map(c => cartao(c, tipo)).join('') + '</div>' : '') : '';
    $('fiGuardadas').innerHTML = (dados.fixasErro ? '<p class="aviso">Não consegui ler as contas fixas na cópia da franquia. As outras contas estão certas.</p>' : '') + sanfona('sv', 'Fixas sem valor neste mês', dados.semValor || [], 'sv') + sanfona('pg', 'Pagas (últimos 30 dias)' + (pp ? ', nesse período' : ''), dados.pagas.filter(c => dentro(c.pago, pp)), 'pg') + sanfona('na', 'Não autorizadas', dados.naoAut, 'na');
  }

  async function gravar(d, msg, id) {
    if (ocupado) return false;
    if (!navigator.onLine) { App.toast('⚠ Precisa de internet para mudar as contas.'); return false; }
    ocupado = true; pedido++;
    let j; try { j = await App.comPin('conta', d, id || ''); } catch (e) { ocupado = false; App.toast('⚠ Sem conexão. Confira a lista e tente de novo.'); return false; }
    ocupado = false;
    if (j.sessao) return false;
    if (!j.ok) { App.toast('⚠ ' + (j.erro || 'Não consegui salvar.')); if (j.mudou) carregar(); return false; }
    dados = j; aberta = ''; desenhar(); App.toast('✓ ' + msg); return true;
  }

  // Relatório em imagem: as mesmas partes da tela, com tudo aberto. Com o filtro de datas, só as contas dessas datas (as do RR também, porque têm vencimento).
  $('fiRel').onclick = () => {
    const per = periodo(), raiz = document.createElement('div'), l = per ? dados.abertas.filter(c => dentro(c.venc, per)) : outras(), lin = (a, v) => ({ t: 'lin', a, v, cor: '#000' });
    if (per && !l.length) return App.toast('⚠ Nenhuma conta nessas datas.');
    raiz.innerHTML = faixas(l).map(([t, x]) => cab(t + ' (' + x.length + ')', reais(totalDe(x))) + grupo(x)).join('');
    const antes = [Object.assign(lin(nomeTotal(per), reais(totalDe(per ? l : dados.abertas))), { grande: true, forte: true })];
    if (!per) antes.push({ t: 'sec', a: 'Pix a fornecedores', v: reais(totalPix()) }, ...fornecedores().map(x => { const r = resumoPix(x)[0].split('<br>'); return r[1] ? Object.assign(lin(x.forn, r[1]), { sub: r[0] }) : lin(x.forn, r[0]); }));
    Relatorio.enviar('RELATÓRIO – CONTAS A PAGAR', 'em aberto em ' + dma(dados.hoje) + (per ? ' · ' + per[2] : ''), raiz, antes);
  };

  // ---------- Pago: pede o dia ----------
  let pagando = null, comValor = false, vencendo = false, juntas = []; // comValor: a caixa está pedindo o valor, não o dia
  function fecharDlg() { $('fiDlg').hidden = true; pagando = null; juntas = []; $('fiJuntas').innerHTML = $('fiComp').innerHTML = ''; Comprovante.limpar('conta'); }
  $('fiVoltar').onclick = fecharDlg;
  function abrirDlg(c, valor, vence) {
    pagando = c; comValor = valor; vencendo = !!vence; $('fiDlgDia').querySelector('label').textContent = vence ? 'Novo vencimento' : 'Dia do pagamento'; $('fiDlgDia').hidden = valor; $('fiDlgValor').hidden = !valor; $('fiOk').textContent = valor ? '✓ Salvar valor' : vence ? '✓ Mudar vencimento' : '✓ Foi pago';
    $('fiDlgTxt').textContent = (valor ? 'Qual é o valor certo?\n\n' : vence ? 'Quando essa conta vence?\n\n' : 'Essa conta foi paga?\n\n') + textoDe(c) + (valor ? '\n\nMuda na cópia da franquia e vale também para os próximos meses, até você mudar de novo.' : '');
    if (valor) $('fiNovoValor').value = c.valor ? c.valor.toFixed(2).replace('.', ',') : ''; else if (vence) { $('fiData').max = ''; $('fiData').value = c.venc; } else { $('fiData').value = $('fiData').max = dados.hoje; juntas = []; desenharJuntas(); $('fiComp').innerHTML = Comprovante.html('conta', c.valor); }
    $('fiDlg').hidden = false;
  }
  // Outras contas em aberto do mesmo fornecedor (mesma primeira palavra), para quando um Pix só paga duas ou mais.
  const primeira = c => c.oque.trim().split(/\s+/)[0].toLowerCase(), irmas = c => c.fixa ? [] : dados.abertas.filter(x => !x.fixa && x.chave !== c.chave && primeira(x) === primeira(c));
  const pagas = () => [pagando].concat(irmas(pagando).filter(x => juntas.includes(x.chave))), somaPagas = () => Math.round(pagas().reduce((s, x) => s + x.valor * 100, 0)) / 100;
  function desenharJuntas() {
    const l = irmas(pagando); $('fiJuntas').innerHTML = !l.length ? '' : '<p class="rot">Pagou outra junto, no mesmo pagamento?</p><div class="fi-juntas">' + l.map(x => '<button type="button" class="btn-acao" data-junta="' + esc(x.chave) + '" aria-pressed="' + juntas.includes(x.chave) + '"><span>' + (juntas.includes(x.chave) ? '☑' : '☐') + ' ' + esc(x.oque.slice(0, 60)) + '</span><b>' + reais(x.valor) + '</b></button>').join('') + '</div>' + (juntas.length ? '<p class="nota forte">Total das ' + (juntas.length + 1) + ' contas: ' + reais(somaPagas()) + '</p>' : '');
  }
  $('fiJuntas').addEventListener('click', e => { const b = e.target.closest('[data-junta]'); if (!b) return; const k = b.dataset.junta; juntas = juntas.includes(k) ? juntas.filter(x => x !== k) : juntas.concat(k); desenharJuntas(); Comprovante.total('conta', somaPagas()); });
  document.addEventListener('comprovante', e => { if (e.detail.k === 'conta' && pagando && !vencendo && e.detail.data && e.detail.data <= dados.hoje) $('fiData').value = e.detail.data; });
  const textoDe = c => (c.fixa ? nomeDe(c)[0] + ' (' + nomeDe(c)[1].replace('fixa, ', '') + ')' : c.oque) + '\n' + reais(c.valor);
  $('fiOk').onclick = async () => {
    const c = pagando, data = $('fiData').value; if (!c) return;
    if (comValor) {
      const v = num($('fiNovoValor').value); if (!(v > 0)) return App.toast('⚠ Coloque o valor.');
      fecharDlg(); return gravar({ op: 'valor', chave: c.chave, valor: v }, 'Valor salvo: ' + reais(v) + '.');
    }
    if (vencendo) {
      if (!data) return App.toast('⚠ Escolha o novo vencimento.'); if (data === c.venc) return fecharDlg();
      if (!await App.confirmar('Tem certeza que quer mudar o vencimento?\n\n' + textoDe(c) + '\n\nDe ' + dma(c.venc) + ' para ' + dma(data), '✓ Mudar', 'Voltar')) return;
      if (await gravar({ op: 'vencer', chave: c.chave, venc: data }, 'Vence em ' + dm(data) + '.')) fecharDlg(); return;
    }
    if (!data || data > dados.hoje) return App.toast('⚠ Escolha o dia do pagamento (até hoje).');
    if (Comprovante.lendo()) return App.toast('⚠ Espere terminar de ler o comprovante.');
    const d = { op: 'pago', chave: c.chave, data, juntas, comp: Comprovante.dados('conta') }, n = juntas.length + 1, dif = Comprovante.aviso('conta', somaPagas(), data);
    if ((n > 1 || dif) && !await App.confirmar('Tem certeza que foi pago?\n\n' + pagas().map(textoDe).join('\n\n') + (n > 1 ? '\n\nTotal: ' + reais(somaPagas()) : '') + '\nPago em ' + dm(data) + (dif ? '\n\n' + dif : ''), '✓ Foi pago', 'Voltar')) return;
    if (await gravar(d, (n > 1 ? n + ' contas marcadas como pagas' : 'Marcada como paga') + ' em ' + dm(data) + '.')) fecharDlg();
  };
  async function clique(e) {
    const gr = e.target.closest('[data-g]'); if (gr) { grupos[gr.dataset.g] = gr.getAttribute('aria-expanded') !== 'true'; return desenhar(); }
    const cx = e.target.closest('[data-k]'); if (!cx || ocupado) return;
    const tipo = cx.dataset.t, c = { ab: dados.abertas, pg: dados.pagas, na: dados.naoAut, sv: dados.semValor }[tipo].find(x => x.chave === cx.dataset.k); if (!c) return;
    const b = e.target.closest('[data-op]');
    if (!b) { if (e.target.closest('.fi-linha')) { aberta = aberta === tipo + c.chave ? '' : tipo + c.chave; desenhar(); } return; }
    const op = b.dataset.op, txt = textoDe(c);
    if (op === 'pago' || op === 'valor' || op === 'vencer') abrirDlg(c, op === 'valor', op === 'vencer');
    if (op === 'naoAutorizada' && await App.confirmar('Tem certeza que essa cobrança NÃO é autorizada?\n\n' + txt + '\n\nEla sai da lista e fica em "Não autorizadas". Isso não cancela o boleto no banco.', '✕ Não autorizada', 'Voltar')) gravar({ op, chave: c.chave }, 'Saiu da lista.');
    if (op === 'desfazer' && await App.confirmar('Tem certeza que quer desfazer o pagamento? A conta volta para a lista em aberto.\n\n' + txt, '↩ Desfazer', 'Voltar')) gravar({ op, chave: c.chave }, 'Voltou para a lista.');
    if (op === 'voltar' && await App.confirmar('Tem certeza que quer voltar essa conta para a lista a pagar?\n\n' + txt, '↩ Pôr na lista', 'Voltar')) gravar({ op, chave: c.chave }, 'Voltou para a lista.');
    if (op === 'apagar' && await App.confirmar('Tem certeza que quer apagar essa conta? Ela foi incluída à mão no app.\n\n' + txt, '🗑 Apagar', 'Voltar')) gravar({ op, chave: c.chave }, 'Apagada.');
  }
  $('fiLista').addEventListener('click', clique); $('fiGuardadas').addEventListener('click', clique); $('fiPix').addEventListener('click', clique);

  // ---------- Incluir conta ----------
  function erro(m) { $('fiErro').textContent = m; $('fiErro').hidden = !m; }
  function fecharForm() { $('fiForm').reset(); $('fiForm').hidden = true; erro(''); desenhar(); }
  // novaId: o mesmo em todas as tentativas desta conta, para não duplicar se a resposta se perder.
  $('fiNova').onclick = () => { novaId = Date.now() + '-' + Math.random().toString(36).slice(2, 8); $('fiForm').hidden = false; desenhar(); $('fiOque').focus(); };
  $('fiCancelar').onclick = fecharForm;
  $('fiForm').addEventListener('submit', async e => {
    e.preventDefault();
    const oque = $('fiOque').value.trim(), valor = num($('fiValor').value), venc = $('fiVencto').value;
    if (oque.length < 3) return erro('Escreva o que é a conta.');
    if (!(valor > 0)) return erro('Coloque o valor.');
    erro('');
    if (!await App.confirmar('Tem certeza que quer incluir esta conta?\n\n' + oque + '\n' + reais(valor) + '\n' + (venc ? 'Vence em ' + dma(venc) : 'Sem vencimento'), '✓ Incluir', 'Voltar')) return;
    if (await gravar({ op: 'incluir', oque, valor, venc }, 'Conta incluída.', novaId)) fecharForm();
  });

  // ---------- Abrir ----------
  async function carregar() {
    if (!navigator.onLine || !CONFIG.APPS_SCRIPT_URL) { dados = null; desenhar(); $('fiInfo').textContent = '⚠ Sem internet. As contas não ficam guardadas no celular.'; return; }
    const meu = ++pedido, quem = (App.sessao() || {}).id; $('fiInfo').textContent = '';
    try {
      const j = await App.ler('financeiro', null, !!dados); if (meu !== pedido || $('tela-financeiro').hidden) return;
      if (!j.ok) throw new Error(j.erro);
      dados = j; dono = quem; $('fiInfo').textContent = ''; desenhar();
    } catch (e) { if (meu === pedido) $('fiInfo').textContent = '⚠ Não consegui ' + (dados ? 'atualizar' : 'carregar') + '. Motivo: ' + App.motivo(e) + '. Volte e abra de novo.'; }
  }
  // Saiu do app ou trocou de pessoa: apaga as contas da memória. Só saiu da tela: guarda na memória e limpa o que estava desenhado.
  document.addEventListener('contasMudou', () => carregar());
  document.addEventListener('tela', e => {
    if (!App.ehDono() || (App.sessao() || {}).id !== dono) dados = null;
    if (e.detail === 'financeiro') { if (dados) desenhar(); return carregar(); }
    const guarda = dados; pedido++; dados = null; aberta = ''; grupos = {}; $('fiPer').value = 'todas'; $('fiDe').value = $('fiAte').value = ''; document.querySelectorAll('.fiDatas').forEach(x => { x.hidden = true; }); fecharDlg(); $('fiInfo').textContent = ''; if (!$('fiForm').hidden) fecharForm(); else desenhar();
    dados = guarda;
  });
  App.contas = { gravar, nome: nomeDe }; // usado pela tela inicial e por hortipix.js
  if (!$('tela-financeiro').hidden) carregar();
})();
