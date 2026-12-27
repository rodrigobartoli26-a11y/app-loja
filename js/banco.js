// Depósito bancário (quem foi escolhido pela Gestão): envelopes para levar e a foto dos comprovantes. O app lê valor e data; ninguém digita.
// As fotos ficam só na memória até o envio, por depósito. Quem confere e dá baixa: DepositoBanco.gs e Envelope.gs.
(function () {
  const $ = id => document.getElementById(id);
  const esc = t => String(t == null ? '' : t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const reais = v => 'R$ ' + Number(v || 0).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+,)/g, '.'), dm = d => d.slice(8, 10) + '/' + d.slice(5, 7);
  const DE = { degust: 'do Degust', getnet: 'da Getnet', c6: 'do fechamento do C6', ifood: 'do iFood' };
  let lotes = null, dono = '', novos = {}, tent = {}, recusa = {}, just = {}, lendo = '', enviando = false, vez = 0; // novos: { id do depósito: [{ dataUrl, valor, data, ass }] }
  const soma = l => l.reduce((s, c) => s + Math.round((c.valor || 0) * 100), 0) / 100, det = c => c.data ? 'pago em ' + dm(c.data) : 'data não lida';

  // Dois boletos podem ter o mesmo valor no mesmo dia (500 + 500). Igual a lbIgual_ (DepositoBanco.gs): só é o mesmo papel se os números que dá para comparar forem iguais, ou pelo menos dois deles.
  const mesmo = (a, b) => { const p = t => Object.fromEntries(String(t || '').split(',').filter(Boolean).map(x => [x[0], x.slice(2)])), x = p(a), y = p(b), c = Object.keys(x).filter(k => y[k]); const ig = c.filter(k => x[k] === y[k]).length; return ig > 1 || ig > 0 && ig === c.length; };

  // Quanto não bate com os envelopes. 0 quando bate ou quando há valor não lido (aí a Gestão confere pela foto).
  function difere(l) { const n = novos[l.id] || []; return !n.length || n.some(c => !c.valor) || l.comps.some(c => c.v === null) ? 0 : Math.round((l.total - l.dep - soma(n)) * 100) / 100; }

  function cartao(l) {
    const n = novos[l.id] || [], total = Math.round((l.dep + soma(n)) * 100) / 100, falta = Math.round((l.total - total) * 100) / 100, sem = n.some(c => !c.valor);
    const linha = (a, b, v) => '<div><span>' + a + '<small>' + b + '</small></span><b>' + v + '</b></div>';
    return '<div class="cartao" data-lote="' + esc(l.id) + '"><div class="cartao-topo"><b>' + reais(l.total) + ' para depositar</b><small>' + (l.meu ? 'com você' : 'com ' + esc(l.quem)) + ' desde ' + dm(l.d) + '</small></div>' +
      '<h2 class="secao">1. Confira os lacres</h2><div class="av-contas">' + l.env.map(e => linha(e.lacre ? 'Lacre ' + esc(e.lacre) : 'Sem número', 'caixa de ' + dm(e.d), reais(e.v))).join('') + '</div>' +
      '<h2 class="secao">2. Deposite e fotografe os comprovantes</h2>' + Guardado.htmlBoletos(l.total, 'Boletos para pagar', l.comps.concat(n.map(c => ({ v: c.valor }))).map(c => c.v)) + '<p class="nota">Pode pôr até 3 comprovantes na mesma foto, um ao lado do outro, sem dobrar nem cobrir. Fotografe todos antes de enviar.</p><div class="av-contas">' +
      l.comps.map(c => linha('✓ Já enviado', c.v === null ? 'valor não lido' : c.rep ? 'repetido, não somado' : c.d ? 'pago em ' + dm(c.d) : 'data não lida', c.v === null ? '?' : reais(c.v))).join('') +
      n.map((c, i) => '<div class="bc-foto"><img src="' + c.dataUrl + '" alt="Comprovante ' + (i + 1) + '"><span>' + (c.valor ? reais(c.valor) : '⚠ Valor não lido') + '<small>' + (c.valor ? det(c) : 'a Gestão vai conferir') + '</small></span><button type="button" class="btn-acao" data-tira="' + i + '" aria-label="Tirar o comprovante ' + (i + 1) + '">✕ Tirar</button></div>').join('') + '</div>' +
      (recusa[l.id] ? '<p class="aviso" role="alert">⛔ ' + esc(recusa[l.id]) + '</p>' : '') +
      (lendo === l.id ? '<p class="nota forte" role="status">⏳ Lendo a foto…</p>' : '<div class="dois">' + [['📷 Tirar foto', 'capture="environment"'], ['🖼️ Galeria', 'multiple']].map(b => '<label class="btn-foto">' + b[0] + '<input type="file" accept="image/*" ' + b[1] + ' hidden data-arq' + (lendo ? ' disabled' : '') + '></label>').join('') + '</div>') +
      '<p class="gd-tot"><span>Comprovantes</span><b>' + reais(total) + '</b></p>' + (n.length || l.comps.length ? '<p class="nota forte">' + (sem ? '⚠ A Gestão vai conferir o valor que não foi lido.' : Math.abs(falta) < 0.005 ? '✓ Igual ao valor dos envelopes.' : falta > 0 ? '⚠ Faltam ' + reais(falta) + '.' : '⚠ ' + reais(-falta) + ' a mais que os envelopes.') + '</p>' : '') +
      (difere(l) ? '<label class="rot">Justificativa: por que ' + (difere(l) > 0 ? 'faltam ' + reais(difere(l)) : 'tem ' + reais(-difere(l)) + ' a mais') + '?<textarea class="campo" rows="2" maxlength="300" data-just>' + esc(just[l.id] || '') + '</textarea></label>' : '') +
      '<button type="button" class="btn-principal" data-envia' + (n.length && !lendo && !enviando ? '' : ' disabled') + '>' + (enviando ? '⏳ Enviando…' : 'Enviar comprovantes') + '</button></div>';
  }
  function desenhar() { $('bcCorpo').innerHTML = !lotes ? '' : lotes.map(cartao).join('') || '<p class="info">✓ Nenhum depósito esperando comprovante.</p>'; }
  const achar = el => lotes.find(l => l.id === el.closest('[data-lote]').dataset.lote);

  async function carregar() {
    const quem = (App.sessao() || {}).id, meu = ++vez; if (quem !== dono) { lotes = null; novos = {}; tent = {}; recusa = {}; just = {}; dono = quem; }
    desenhar();
    if (!navigator.onLine || !CONFIG.APPS_SCRIPT_URL) { $('bcInfo').textContent = '⚠ Precisa de internet para ver o depósito e enviar os comprovantes.'; return; }
    $('bcInfo').textContent = '';
    try { const j = await App.ler('banco', null, !!lotes); if (lotes) await App.semDigitar('banco'); if (meu !== vez) return; if (!j.ok) throw new Error(j.erro); lotes = j.lotes; $('bcInfo').textContent = ''; desenhar(); }
    catch (e) { if (meu === vez) $('bcInfo').textContent = '⚠ Não consegui carregar. Motivo: ' + App.motivo(e) + '. Volte e abra de novo.'; }
  }
  // Foto que não é comprovante é recusada. A que o app não consegue ler, só entra na segunda tentativa, para a Gestão conferir.
  async function fotos(l, arqs) {
    if (lendo) return; if (!navigator.onLine) return App.toast('⚠ Precisa de internet para ler o comprovante.');
    const quem = dono; lendo = l.id; delete recusa[l.id]; desenhar();
    for (const f of arqs) {
      const dataUrl = await App.lerFoto(f, 1800, 0.82); if (!dataUrl) continue;
      let j; try { j = await App.comPin('lerComprovante', { id: l.id, dataUrl }); } catch (e) { recusa[l.id] = 'Não consegui ler agora. Tente de novo.'; break; }
      if (quem !== dono || j.sessao) { lendo = ''; return; }
      if (!j.ok) { recusa[l.id] = j.erro || 'Não consegui ler agora. Tente de novo.'; break; }
      const n = novos[l.id] = novos[l.id] || [];
      if (j.trocada) { recusa[l.id] = 'Essa foto é ' + DE[j.trocada] + '. Aqui vai a foto do comprovante.'; continue; }
      if (n.some(c => c.dataUrl === dataUrl && !c.valor)) { recusa[l.id] = 'Essa foto já está na lista.'; continue; }
      const lidos = j.lista || [], tem = c => (v, d, ids) => c.data && v === c.valor && d === c.data && mesmo(ids, c.ids), rep = lidos.filter(c => n.some(x => x.dataUrl === dataUrl && x.valor === c.valor && x.ids === (c.ids || '') || tem(c)(x.valor, x.data, x.ids)) || l.comps.some(x => tem(c)(x.v, x.d, x.ids)));
      lidos.filter(c => !rep.includes(c)).forEach(c => n.push({ dataUrl, valor: c.valor, data: c.data || '', ids: c.ids || '', ass: c.ass || '' }));
      const msg = rep.length ? ['O comprovante de ' + rep.map(c => reais(c.valor)).join(' e de ') + ' já estava na lista.'] : [];
      if (lidos.length && j.faltou) msg.push('Não consegui ler ' + (j.faltou === 1 ? 'um comprovante' : j.faltou + ' comprovantes') + ' dessa foto. Fotografe de novo só o que faltou.');
      if (!lidos.length) { tent[l.id] = (tent[l.id] || 0) + 1; if (tent[l.id] < 2) msg.push('Não consegui ler ' + (j.reconhecida ? 'o valor' : 'o comprovante') + '. Tire outra foto, de perto e com luz.'); else n.push({ dataUrl, valor: null, data: '', ids: '', ass: '' }); }
      if (msg.length) recusa[l.id] = msg.join(' ');
    }
    lendo = ''; desenhar();
  }
  async function enviar(l) {
    const n = novos[l.id] || []; const fs = [...new Set(n.map(c => c.dataUrl))]; if (fs.length > 12) return App.toast('⚠ Envie até 12 fotos por vez.'); if (!n.length || lendo || enviando) return; if (!navigator.onLine) return App.toast('⚠ Precisa de internet para enviar.');
    const jt = difere(l) ? (just[l.id] || '').trim() : ''; if (difere(l) && jt.length < 5) { App.toast('⚠ Escreva a justificativa antes de enviar.'); const c = document.querySelector('[data-lote="' + CSS.escape(l.id) + '"] [data-just]'); return c && c.focus(); }
    const total = Math.round((l.dep + soma(n)) * 100) / 100, certo = Math.abs(total - l.total) < 0.005 && n.every(c => c.valor);
    if (!await App.confirmar('Tem certeza que quer enviar ' + (n.length === 1 ? 'este comprovante' : 'estes ' + n.length + ' comprovantes') + '?\n\nComprovantes: ' + reais(total) + '\nEnvelopes: ' + reais(l.total) + (jt ? '\nJustificativa: ' + jt : '') + (certo ? '' : '\n\nA Gestão vai ser avisada para conferir.'), '✓ Enviar', 'Voltar')) return;
    enviando = true; desenhar(); let j; try { j = await App.comPin('bancoEnviar', { id: l.id, just: jt, fotos: fs, comps: n.map(c => ({ foto: fs.indexOf(c.dataUrl), valor: c.valor, data: c.data, ids: c.ids, ass: c.ass })) }); } catch (e) { return App.toast('⚠ ' + App.motivo(e) + '. Tente de novo.'); } finally { enviando = false; desenhar(); }
    if (!j.ok) { if (j.sessao) return; App.toast('⚠ ' + (j.erro || 'Não consegui enviar.')); if (j.mudou) carregar(); return; }
    delete novos[l.id]; delete tent[l.id]; delete recusa[l.id]; delete just[l.id];
    App.toast(j.falta ? '✓ Enviado. A Gestão vai conferir.' : '✓ Comprovantes enviados.'); carregar();
  }
  $('bcCorpo').addEventListener('change', e => { if (e.target.matches('[data-arq]') && e.target.files.length) fotos(achar(e.target), [...e.target.files]); });
  $('bcCorpo').addEventListener('click', e => {
    const t = e.target.closest('[data-tira]'); if (t && !lendo && !enviando) { novos[achar(t).id].splice(+t.dataset.tira, 1); return desenhar(); }
    const v = e.target.closest('[data-envia]'); if (v) enviar(achar(v));
  });
  $('bcCorpo').addEventListener('input', e => { if (e.target.matches('[data-just]')) just[achar(e.target).id] = e.target.value; });
  document.addEventListener('tela', e => { if (e.detail === 'banco') carregar(); });
  if (!$('tela-banco').hidden) carregar(); // o celular pode reabrir o app direto aqui ao voltar da câmera
})();
