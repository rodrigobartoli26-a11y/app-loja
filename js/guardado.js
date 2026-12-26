// Envelopes de dinheiro ainda guardados (só Gestão): escolhe quais vão e quem leva, com a imagem da lista. Depois, cada depósito tem o seu quadro, até aparecer no extrato.
// Aparece nos avisos da tela inicial e em Financeiro › Conferência. Os dados vêm prontos de Envelope.gs e DepositoBanco.gs.
(function () {
  const esc = t => String(t == null ? '' : t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const reais = v => 'R$ ' + v.toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+,)/g, '.');
  const dm = d => d.slice(8, 10) + '/' + d.slice(5, 7), total = l => l.reduce((s, x) => s + Math.round(x.v * 100), 0) / 100;
  const n = q => q + (q === 1 ? ' envelope' : ' envelopes');
  // Boletos para criar no C6: até R$ 500 cada, sem repetir valor, somando exatamente o total (regra do Rodrigo, 24/12): 2.730 = 500, 499, 498, 497, 496 e 240. Último abaixo de R$ 50: divide com o anterior.
  const MAX = 50000, MIN = 5000;
  function boletos(valor, evita) {
    let r = Math.round(valor * 100), teto = MAX; const l = [], nao = (evita || []).map(v => Math.round(v * 100));
    while (r > 0) { while (nao.includes(teto)) teto -= 100; const v = Math.min(r, teto); l.push(v); r -= v; teto -= 100; }
    if (l.length > 1 && l[l.length - 1] < MIN) { const s = l.pop() + l.pop(), a = Math.ceil(s * 0.6 / 1000) * 1000; l.push(a, s - a); }
    return l.map(v => v / 100);
  }
  // pagos: valores dos comprovantes que já chegaram. Pagou valor fora da divisão: mostra os pagos e refaz a conta só do que falta.
  function htmlBoletos(valor, titulo, pagos) {
    const p = (pagos || []).filter(v => v > 0), q = p.slice(); let l = boletos(valor); if (!l.length) return '';
    if (p.some(v => { const i = l.indexOf(v), ja = p.filter(x => x === v).length; return i < 0 || ja > 1; })) l = p.concat(boletos(Math.max(0, valor - p.reduce((s, v) => s + v, 0)), p));
    return '<div class="bol"><p class="nota forte">' + titulo + ': ' + l.length + '</p><ol>' + l.map(v => { const i = q.indexOf(v); if (i >= 0) q.splice(i, 1); return '<li>' + (i >= 0 ? '✓ ' : '') + reais(v) + '</li>'; }).join('') + '</ol></div>';
  }
  let rasc = {}; // observação digitada e ainda não salva, por depósito
  let lista = [], lotes = {}, para = '', ocupado = false, fora = {}; // fora: dias que a pessoa tirou desta vez
  const vai = () => lista.filter(x => !fora[x.d] && !x.espera); // em dúvida: só depois de "Conferido" (aviso da tela inicial)
  const parte = x => x.de ? 'falta depositar, de ' + reais(x.de) : '';

  function html(abertos) {
    lista = (abertos || []).filter(x => !x.lote); const l = vai(); if (!lista.length) return '';
    return '<div class="gd"><p class="nota">Os marcados vão na lista. Toque em um para tirar.</p>' + lista.map(x => x.espera ? '<div class="gd-lin"><i aria-hidden="true">⚠</i><span>' + (x.lacre ? 'Lacre ' + esc(x.lacre) : 'Sem número') + '<small>caixa de ' + dm(x.d) + ', confira antes: está nos avisos da tela inicial</small></span><b>' + reais(x.v) + '</b></div>' : '<button type="button" class="gd-lin" role="checkbox" aria-checked="' + !fora[x.d] + '" data-gd="' + x.d + '"><i aria-hidden="true">' + (fora[x.d] ? '' : '✓') + '</i><span>' +
      (x.lacre ? 'Lacre ' + esc(x.lacre) : 'Sem número') + '<small>caixa de ' + dm(x.d) + (x.de ? ', ' + parte(x) : '') + '</small></span><b>' + reais(x.v) + '</b></button>').join('') +
      '<p class="gd-tot"><span>' + n(l.length) + '</span><b>' + reais(total(l)) + '</b></p>' + htmlBoletos(total(l), 'Boletos para criar no C6') + '<label class="rot">Quem vai depositar?<select class="campo" data-gd-para><option value="">Escolha a pessoa</option>' + pessoas().map(p => '<option value="' + esc(p.id) + '"' + (p.id === para ? ' selected' : '') + '>' + esc(p.nome) + '</option>').join('') + '</select></label>' +
      '<button type="button" class="btn-acao forte" data-gd-criar' + (l.length ? '' : ' disabled') + '>▶ Enviar para depósito</button></div>';
  }
  function pessoas() { try { return JSON.parse(localStorage.getItem('equipe')).pessoas.filter(p => p.ativo); } catch (e) { return []; } }
  // Quadro de um depósito já entregue a alguém. titulo: na Conferência; no aviso, o próprio aviso já diz.
  function lote(l, titulo) {
    lotes[l.id] = l; const sem = l.comps.some(c => c.v === null || c.duv), falta = l.comps.length ? Math.round((l.total - l.dep) * 100) / 100 : 0, lin = (a, b, v) => '<div><span>' + a + '<small>' + b + '</small></span><b>' + v + '</b></div>';
    const st = l.baixa ? '✓ No extrato de ' + dm(l.baixa) : l.alerta ? '⚠ Conferir: ' + l.alerta : l.comps.length ? '⏳ Comprovantes recebidos, aguardando o extrato' : '⏳ Aguardando os comprovantes';
    return '<div class="gd" data-gd-lote="' + esc(l.id) + '">' + (titulo ? '<p class="gd-tot"><span>' + esc(l.quem) + ', ' + dm(l.d) + '</span><b>' + reais(l.total) + '</b></p><p class="nota forte">' + esc(st) + '</p>' : '') +
      '<div class="av-contas">' + l.env.map(e => lin(e.lacre ? 'Lacre ' + esc(e.lacre) : 'Sem número', 'caixa de ' + dm(e.d), reais(e.v))).join('') +
      l.comps.map((c, i) => lin('<a href="' + esc(c.url) + '" target="_blank" rel="noopener">📷 Comprovante ' + (i + 1) + '</a>', (c.d ? 'pago em ' + dm(c.d) : 'data não lida') + (c.rep ? ', repetido: não somado' : c.duv ? ', veja se não é igual a outro' : ''), c.v === null ? '⚠ não lido' : reais(c.v))).join('') +
      (l.comps.length ? lin('Soma dos comprovantes', 'esperado ' + reais(l.total), reais(l.dep)) : '') + (falta > 0 ? lin(...(!l.conf ? ['⚠ Faltou', 'envelopes menos comprovantes'] : { aprovada: ['✓ Diferença aprovada', esc(l.difTxt)], achada: ['✓ Dinheiro achado', esc(l.difTxt) + '. Voltou para a lista de depositar'] }[l.difSit] || ['⚠ Diferença a apurar', 'fora da lista de depositar']), reais(falta)) : '') + '</div>' + (l.baixa || l.comps.length ? '' : htmlBoletos(l.total, 'Boletos deste depósito')) +
      (l.alerta && !l.baixa && sem ? '<label class="rot">Valor total dos comprovantes, como está nas fotos<input class="campo" inputmode="decimal" autocomplete="off" data-gd-valor' + (l.comps.some(c => c.v === null) ? '' : ' value="' + l.dep.toFixed(2).replace('.', ',') + '"') + '></label>' : '') +
      (l.dif > 0 ? '<div class="av-acoes">' + (l.difSit === 'apurar' ? '<button type="button" class="btn-acao" data-gd-dif="achado">$ Dinheiro achado</button><button type="button" class="btn-acao forte" data-gd-dif="aprovar">✓ Aprovar a diferença</button>' : '<button type="button" class="btn-acao" data-gd-dif="desfazer">↩ Desfazer</button>') + '</div>' : '') +
      (l.just ? '<p class="nota forte gd-just">Justificativa de ' + esc(l.just) + '</p>' : '') +
      (l.comps.length ? '<label class="rot">' + 'Observação da Gestão' + '<textarea class="campo" rows="2" maxlength="300" data-gd-obs>' + esc(rasc[l.id] === undefined ? l.obs : rasc[l.id]) + '</textarea></label><div class="av-acoes"><button type="button" class="btn-acao" data-gd-obs-ok>✓ Salvar observação</button></div>' : '') +
      (l.baixa ? '' : '<div class="av-acoes"><button type="button" class="btn-acao" data-gd-cancela>✕ Cancelar depósito</button>' + (l.comps.length ? '' : '<button type="button" class="btn-acao forte" data-gd-img>📲 Enviar imagem…</button>') + (l.alerta ? falta > 0 && !sem ? '<button type="button" class="btn-acao" data-gd-ok>✓ Conferir e deixar a apurar</button><button type="button" class="btn-acao forte" data-gd-ok="aprovar">✓ Conferir e aprovar a diferença</button>' : '<button type="button" class="btn-acao forte" data-gd-ok>✓ Conferido</button>' : '') + '</div>') + '</div>';
  }
  // Grava e avisa as telas. id: o mesmo em todas as tentativas, para não criar dois.
  async function gravar(acao, dados, id, certo) {
    if (ocupado) return; if (!navigator.onLine) return App.toast('⚠ Precisa de internet.');
    ocupado = true; let j; try { j = await App.comPin(acao, dados, id); } catch (e) { return App.toast('⚠ ' + App.motivo(e) + '. Tente de novo.'); } finally { ocupado = false; }
    if (j.junta) return j;
    if (!j.ok && !j.mudou) return j.sessao ? null : App.toast('⚠ ' + (j.erro || 'Não consegui gravar.'));
    App.toast(j.ok ? certo : '⚠ ' + j.erro); document.dispatchEvent(new CustomEvent('depositoMudou', { detail: j.ok && acao === 'bancoCriar' ? j.id || id : '' })); return j.ok;
  }
  let novoId = '', novoPara = '';
  async function criar() {
    const l = vai(), p = pessoas().find(x => x.id === para); if (!l.length) return; if (!p) return App.toast('⚠ Escolha quem vai depositar.');
    if (!await App.confirmar('Tem certeza que quer enviar para depósito?\n\n' + n(l.length) + ', ' + reais(total(l)) + '\nQuem vai levar: ' + p.nome + '\n\nO depósito aparece na tela inicial dessa pessoa.', '✓ Enviar', 'Voltar')) return;
    const k = p.id + l.map(x => x.d); if (novoPara !== k) { novoId = ''; novoPara = k; } // mudou a escolha: é outro depósito
    novoId = novoId || 'dep-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8);
    const d = { para: p.id, dias: l.map(x => x.d) }; let r = await gravar('bancoCriar', d, novoId, '✓ Depósito com ' + p.nome + '.');
    if (r && r.junta) { // a pessoa ainda não fez o anterior: vira um depósito só
      if (!await App.confirmar(p.nome + ' já está com um depósito que ainda não foi feito. Tem certeza que quer somar estes envelopes a ele?\n\nJá está com ' + p.nome + ': ' + reais(r.junta.total) + '\nEnvelopes novos: ' + reais(total(l)) + '\nNovo total: ' + reais(r.junta.total + total(l)), '✓ Somar', 'Voltar')) return;
      r = await gravar('bancoCriar', Object.assign(d, { junto: r.junta.id }), novoId, '✓ Depósito com ' + p.nome + ' atualizado.');
    }
    if (r === true) { novoId = ''; para = ''; fora = {}; }
  }
  async function noLote(l, b, caixa) {
    if (b.matches('[data-gd-img]')) return Envio.compartilhar(imagem(l.env, l.quem), 'Dinheiro para depositar ' + new Date().toLocaleDateString('sv-SE'));
    if (b.matches('[data-gd-cancela]')) { if (await App.confirmar('Tem certeza que quer cancelar este depósito?\n\n' + reais(l.total) + ', com ' + l.quem + '.\n\nOs envelopes voltam para a lista' + (l.comps.length ? ' e os comprovantes deixam de contar' : '') + '.', '✕ Cancelar depósito', 'Voltar')) gravar('bancoCancelar', { id: l.id }, '', '✓ Depósito cancelado.'); return; }
    const ob = caixa.querySelector('[data-gd-obs]'), obs = ob ? ob.value.trim() : '';
    if (b.matches('[data-gd-obs-ok]')) {
      if (obs === (l.obs || '')) return App.toast(obs ? '✓ Essa observação já está salva.' : '⚠ Escreva a observação.');
      if (await App.confirmar(obs ? 'Tem certeza que quer salvar a observação?\n\n' + obs : 'Tem certeza que quer apagar a observação?', obs ? '✓ Salvar' : '✕ Apagar', 'Voltar') && await gravar('bancoObs', { id: l.id, obs }, '', obs ? '✓ Observação salva.' : '✓ Observação apagada.')) delete rasc[l.id]; return;
    }
    if (b.matches('[data-gd-dif]')) {
      const op = b.dataset.gdDif, v = reais(l.dif), T = { aprovar: ['aprovar a diferença de ' + v + '?\n\nEla fica registrada como falta, com o seu nome e a data.' + (l.obs ? '' : '\n⚠ Sem observação da Gestão.'), '✓ Aprovar', '✓ Diferença aprovada.'],
        achado: ['registrar que os ' + v + ' foram achados?\n\nO valor volta para a lista de envelopes para depositar.', '✓ Foi achado', '✓ Voltou para a lista de depositar.'], desfazer: ['desfazer?\n\nOs ' + v + ' voltam a ficar como diferença a apurar.', '↩ Desfazer', '✓ Desfeito.'] }[op];
      if (await App.confirmar('Tem certeza que quer ' + T[0], T[1], 'Voltar')) gravar('bancoDif', { id: l.id, op }, '', T[2]); return;
    }
    const aprovar = b.dataset.gdOk === 'aprovar', c = caixa.querySelector('[data-gd-valor]'), v = c ? Number(c.value.replace(/[^\d.,]/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.')) : l.dep; if (!(v > 0)) { App.toast('⚠ Digite o valor total dos comprovantes.'); return c && c.focus(); }
    if (await App.confirmar('Tem certeza que conferiu os comprovantes?\n\nComprovantes: ' + reais(v) + '\nEnvelopes: ' + reais(l.total) + (l.total - v > 0.004 ? '\n\nA diferença de ' + reais(l.total - v) + (aprovar ? ' fica registrada como falta, aprovada por você.\n' : ' sai da lista de depositar e fica a apurar.\n') + (obs ? 'Observação: ' + obs : '⚠ Sem observação. Dá para escrever depois.') : ''), aprovar ? '✓ Conferir e aprovar' : '✓ Conferido', 'Voltar') && await gravar('bancoOk', { id: l.id, valor: v, obs, aprovar }, '', '✓ Depósito conferido.')) delete rasc[l.id];
  }
  function imagem(l, quem) {
    const bol = boletos(total(l)), BL = Math.ceil(bol.length / 4), W = 1080, A = 76, H = 236 + l.length * A + 104 + 74 + BL * 54 + Envio.RODAPE, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const c = cv.getContext('2d'), t = (s, x, y, f, cor, al, larg) => { c.font = f + 'px "Baloo 2", system-ui, sans-serif'; c.fillStyle = cor || '#000'; c.textAlign = al || 'left'; c.fillText(s, x, y, larg); };
    c.fillStyle = '#fff'; c.fillRect(0, 0, W, H);
    Envio.cabecalho(c, W, 'DINHEIRO PARA DEPOSITAR', Envio.diaLongo());
    c.fillStyle = '#17181B'; c.fillRect(40, 180, W - 80, 56);
    t('Caixa do dia', 60, 219, '700 28', '#fff'); t('Número do lacre', 290, 219, '700 28', '#fff'); t('Valor', W - 60, 219, '700 28', '#fff', 'right');
    let y = 236;
    l.forEach((x, k) => {
      if (k % 2) { c.fillStyle = '#EFEFEF'; c.fillRect(40, y, W - 80, A); }
      t(dm(x.d), 60, y + 51, '600 32'); t(x.lacre || 'sem número', 290, y + (x.de ? 38 : 51), x.lacre ? '800 38' : '500 30', '#000', 'left', 480);
      if (x.de) t(parte(x), 290, y + 67, '500 22', '#333', 'left', 480);
      t(reais(x.v), W - 60, y + 51, '700 34', '#000', 'right'); y += A;
    });
    c.fillStyle = '#000'; c.fillRect(40, y, W - 80, 92); t('VALOR TOTAL', 60, y + 60, '700 38', '#fff'); t(reais(total(l)), W - 60, y + 62, '800 50', '#FFB62C', 'right'); y += 92;
    c.strokeStyle = '#000'; c.lineWidth = 3; c.strokeRect(40, 180, W - 80, y - 180);
    t('Boletos para pagar: ' + bol.length, 60, y + 50, '700 32'); bol.forEach((v, k) => t(reais(v), 60 + (k % 4) * 245, y + 102 + Math.floor(k / 4) * 54, '800 34')); y += 74 + BL * 54;
    Envio.rodape(c, W, y, (quem ? 'Quem leva: ' + quem + ' · ' : '') + n(l.length) + (l.some(x => x.lacre) ? ' · Confira o número de cada lacre antes de abrir.' : ''));
    return cv.toDataURL('image/jpeg', 0.9);
  }
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-gd]'), caixa = e.target.closest('.gd');
    const x = e.target.closest('[data-gd-lote] button'); if (x) return noLote(lotes[caixa.dataset.gdLote], x, caixa); if (e.target.closest('[data-gd-criar]')) return criar();
    if (b) { const d = b.dataset.gd; if (fora[d]) delete fora[d]; else fora[d] = true; caixa.outerHTML = html(lista); const x = document.querySelector('[data-gd="' + d + '"]'); if (x) x.focus({ preventScroll: true }); }
  });
  document.addEventListener('input', e => { if (e.target.matches('[data-gd-obs]')) rasc[e.target.closest('[data-gd-lote]').dataset.gdLote] = e.target.value; });
  document.addEventListener('change', e => { if (e.target.matches('[data-gd-para]')) para = e.target.value; });
  document.addEventListener('tela', () => { fora = {}; para = ''; });
  window.Guardado = { html, lote, imagem, boletos, htmlBoletos };
})();
