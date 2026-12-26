// Minha rotina (só Gestão): tudo o que a Gestão precisa fazer, separado em Hoje, Semana, Mês e De vez em quando. Uma linha por item, com ✓ ao lado.
// Os itens são os lembretes "Só Gestão"; as linhas com ▶ vêm dos avisos do app e somem sozinhas quando resolvidas (Rotina.gs). Nada fica guardado no celular.
(function () {
  const $ = id => document.getElementById(id);
  const esc = t => String(t == null ? '' : t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const FREQ = ['Uma vez só', 'Toda semana', 'A cada 15 dias', 'Todo mês', 'A cada 2 meses', 'A cada 3 meses', 'A cada 5 meses', 'A cada 6 meses', 'Todo ano'];
  const SEM = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'], BLOCOS = ['Hoje', 'Semana', 'Mês', 'De vez em quando'];
  const TELA = { pedido: 'Pedido', financeiro: 'Financeiro', entregas: 'Entregas', pendencias: 'Pendências', embalagens: 'Embalagens', historico: 'Histórico do dia' };
  let dados = null, dono = '', aberta = '', editando = null, ocupado = false, vez = 0, feitos = {}; // feitos: marcados agora, até a planilha responder
  const dias = iso => Math.round((Date.parse(iso + 'T12:00:00Z') - Date.parse(dados.hoje + 'T12:00:00Z')) / 864e5);
  const dm = iso => iso.slice(8, 10) + '/' + iso.slice(5, 7) + (iso.slice(0, 4) === dados.hoje.slice(0, 4) || dias(iso) < 60 ? '' : '/' + iso.slice(0, 4));

  // Pela data; o que é de toda semana ou todo mês não sai do seu bloco por estar longe. Sem data: pela frequência.
  function bloco(x) {
    const n = x.proxima ? dias(x.proxima) : 999, ritmo = x.freq === 'Toda semana' ? 1 : /^(A cada 15 dias|Todo mês)$/.test(x.freq) ? 2 : 3;
    return n <= 0 ? 0 : Math.min(ritmo, n <= 7 ? 1 : n <= 31 ? 2 : 3);
  }
  function quando(x) {
    if (!x.proxima) return 'sem data';
    const n = dias(x.proxima);
    return n < 0 ? '⚠ era ' + dm(x.proxima) : n === 0 ? 'hoje' : n === 1 ? 'amanhã' : (n <= 7 ? SEM[new Date(x.proxima + 'T12:00:00Z').getUTCDay()] + ' ' : '') + dm(x.proxima);
  }
  function linha(x) {
    const id = esc(x.id), ab = aberta === x.id, fora = x.abrir[0] !== '#';
    return `<div class="pd-item" data-id="${id}"><div class="pd-linha"><button type="button" class="pd-nome" data-abre aria-expanded="${ab}"><span>${esc(x.oque)}</span></button><small class="rt-data${x.proxima && dias(x.proxima) < 0 ? ' atraso' : ''}">${quando(x)}</small>
      <button type="button" class="pd-ok" data-feito aria-label="Já foi feito: ${esc(x.oque)}">✓</button></div>` + (ab ? `<div class="pd-det"><small>${esc(x.freq)}${x.ultima ? ' • última vez: ' + dm(x.ultima) : ''}</small>${x.nota ? `<small>${esc(x.nota)}</small>` : ''}
      ${x.abrir ? `<a class="btn-acao rt-ir" href="${esc(x.abrir)}"${fora ? ' target="_blank" rel="noopener"' : ''}>▶ Abrir${fora ? '' : ' ' + (TELA[x.abrir.slice(1)] || 'no app')}</a>` : ''}
      <div class="dois pd-mais"><button type="button" class="btn-acao" data-mudar>${x.proxima ? '✏️ Mudar' : '📅 Pôr a data'}</button><button type="button" class="btn-acao" data-apagar>🗑 Apagar</button></div></div>` : '') + '</div>';
  }
  const auto = a => `<a class="pd-item rt-auto" href="#${esc(a.ir)}"><span>${a.urgente ? '<b class="rt-al">⚠</b> ' : ''}${esc(App.trocarNomes(a.t))}${a.sub ? `<small>${esc(App.trocarNomes(a.sub))}</small>` : ''}</span><span class="av-ir" aria-hidden="true">▶</span></a>`;
  function desenhar() {
    if (!dados) { $('rtCorpo').innerHTML = ''; return; }
    const g = BLOCOS.map(() => []);
    (dados.auto || []).forEach(a => g[a.hoje ? 0 : 1].push(auto(a)));
    dados.itens.filter(x => feitos[x.id] !== x.proxima).sort((a, b) => (a.proxima || '9').localeCompare(b.proxima || '9')).forEach(x => g[bloco(x)].push(linha(x)));
    $('rtCorpo').innerHTML = BLOCOS.map((t, i) => `<h2 class="secao">${t}${g[i].length ? ` (${g[i].length})` : ''}</h2>` + (g[i].length ? `<div class="cartao pd-lista">${g[i].join('')}</div>` : `<p class="info">${i ? 'Nada aqui.' : '✓ Nada para hoje.'}</p>`)).join('');
  }

  // ---------- Novo item e mudar ----------
  $('rtFreq').innerHTML = '<option value="">Escolha…</option>' + FREQ.map(f => `<option>${f}</option>`).join('');
  const erro = m => { $('rtErro').textContent = m; $('rtErro').hidden = !m; };
  function form(x) {
    editando = x || null; erro(''); $('rtOque').value = x ? x.oque : ''; $('rtFreq').value = x ? x.freq : ''; $('rtProxima').value = x ? x.proxima : '';
    $('rtForm').hidden = false; $('rtNovo').hidden = true; $('rtForm').scrollIntoView({ block: 'center' });
  }
  function fechar() { $('rtForm').hidden = true; $('rtNovo').hidden = !dados; editando = null; }
  $('rtNovo').onclick = () => form(null); $('rtCancelar').onclick = fechar;
  async function gravar(d, msg) {
    if (ocupado) return false; if (!navigator.onLine) { App.toast('⚠ Precisa de internet para mudar a rotina.'); return false; }
    ocupado = true; App.toast('⏳ Salvando…'); const quem = dono;
    let j; try { j = await App.comPin('lembreteAdm', Object.assign({ rotina: true, soGestao: true }, d)); } catch (e) { App.toast('⚠ ' + App.motivo(e) + '. Tente de novo.'); return false; } finally { ocupado = false; }
    if (!j.ok) { if (!j.sessao) App.toast('⚠ ' + (j.erro || 'Não consegui salvar.')); return false; }
    if (quem !== dono || !dados) return true;
    vez++; dados = Object.assign(j, { auto: j.auto || dados.auto }); desenhar(); App.toast('✓ ' + msg); return true;
  }
  $('rtForm').addEventListener('submit', async e => {
    e.preventDefault(); const oque = $('rtOque').value.trim(), freq = $('rtFreq').value, proxima = $('rtProxima').value, id = editando ? editando.id : '';
    if (oque.length < 3) return erro('Escreva o que é para fazer.'); if (!freq) return erro('Escolha de quanto em quanto tempo.'); if (!proxima) return erro('Escolha a data.'); erro('');
    if (!await App.confirmar('Tem certeza que quer salvar?\n\n' + oque + '\n' + freq + (freq === 'Uma vez só' ? ', em ' : ', próxima em ') + proxima.split('-').reverse().join('/'), '✓ Salvar', 'Voltar')) return;
    if (await gravar({ op: 'salvar', id, oque, freq, proxima }, 'Salvo na sua rotina.')) fechar();
  });
  $('rtCorpo').addEventListener('click', async e => {
    const b = e.target.closest('button'), i = e.target.closest('[data-id]'); if (!b || !i || !dados) return;
    const x = dados.itens.find(y => y.id === i.dataset.id); if (!x) return;
    if (b.matches('[data-abre]')) { aberta = aberta === x.id ? '' : x.id; desenhar(); const f = $('rtCorpo').querySelector(`[data-id="${CSS.escape(x.id)}"] [data-abre]`); if (f) f.focus({ preventScroll: true }); return; }
    if (b.matches('[data-mudar]')) return form(x);
    if (b.matches('[data-apagar]')) { if (await App.confirmar('Tem certeza que quer tirar da sua rotina?\n\n' + x.oque, '🗑 Apagar', 'Voltar')) gravar({ op: 'apagar', id: x.id }, 'Apagado.'); return; }
    if (!await App.confirmar('Tem certeza que já foi feito?\n\n' + x.oque + (x.freq === 'Uma vez só' ? '' : '\n\nO app marca a próxima data sozinho (' + x.freq.toLowerCase() + ').'), '✓ Já foi feito', 'Voltar')) return;
    feitos[x.id] = x.proxima; desenhar(); App.toast('✓ Feito.');
    await Fila.adicionar('lembreteFeito', { lembrete: x.id, prevista: x.proxima, quem: App.usuario(), quando: new Date().toISOString(), obs: '' });
  });

  async function carregar() {
    const minha = ++vez, eu = (App.sessao() || {}).id; if (dono !== eu) { dados = null; feitos = {}; aberta = ''; dono = eu; fechar(); }
    desenhar(); $('rtInfo').textContent = navigator.onLine ? dados ? '' : '⏳ Carregando…' : '📴 Sem internet: a rotina precisa de internet para abrir.'; if (!navigator.onLine) return;
    let j; try { j = await App.ler('rotina'); } catch (e) { j = { erro: App.motivo(e) }; }
    if (minha !== vez || dono !== (App.sessao() || {}).id) return;
    if (!j.ok) { if (!j.sessao) $('rtInfo').textContent = '⚠ Não atualizou: ' + (j.erro || 'erro na planilha') + '.'; return; }
    dados = j; const fila = await Fila.pendente(['lembreteFeito']).catch(() => false); if (!fila) feitos = {}; // o que foi marcado já está na planilha
    $('rtInfo').textContent = j.falhou ? '⚠ Não consegui ler as contas dos próximos dias.' : ''; $('rtNovo').hidden = !$('rtForm').hidden; desenhar();
  }
  document.addEventListener('tela', e => { if (e.detail === 'rotina') carregar(); else if (e.detail === 'quem') { dados = null; dono = ''; desenhar(); } });
  document.addEventListener('filaEnviada', () => { if (!$('tela-rotina').hidden) carregar(); });
  if (!$('tela-rotina').hidden) carregar();
})();
