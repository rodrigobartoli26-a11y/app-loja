// Tela Histórico do dia (Gestão): o que a equipe lançou num dia, num lugar só.
// Em cima o fechamento de caixa (resumo). Embaixo um grupo por tipo (checklists, depósito, recebimentos…),
// fechado, com a contagem; tocar no nome abre os lançamentos com hora, quem e fotos.
(function () {
  const $ = id => document.getElementById(id);
  const esc = t => String(t == null ? '' : t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const brl = v => 'R$ ' + (Number(v) || 0).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const isoLocal = d => new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
  let dados = null, abertos = {}, pedido = 0, excluindo = false;
  const botao = x => x.del && App.ehDono() ? `<button type="button" class="hi-exc" data-exc="${esc(JSON.stringify(x.del))}">🗑 Excluir</button>` : '';

  function desenharFech() {
    const f = dados.fechamento, hoje = dados.data === isoLocal(new Date());
    if (!f) { $('hiFech').innerHTML = `<div class="hi-fech hi-vazio">${hoje ? 'Ainda não lançado hoje.' : dados.feito && dados.feito.antes ? 'Não lançado. A loja ainda não usava o app.' : '<span class="hi-status aviso">Não lançado</span>'}</div>`; return; }
    const dif = Number(f.diferenca) || 0, tol = CONFIG.FECH_TOLERANCIA || 20, ok = Math.abs(dif) < tol;
    const linha = (a, b) => `<div class="linha"><span>${a}</span><b>${b}</b></div>`;
    $('hiFech').innerHTML = `<div class="hi-fech${ok && !f.alertas ? '' : ' alerta'}">
      <div class="linha grande"><span>Vendas do dia</span><b>${brl(f.totalDia)}</b></div>
      ${linha('Diferença no balcão', ok ? `<span class="hi-status ok">✓ OK ${brl(dif)}</span>` : `<span class="hi-status aviso">${brl(dif)}</span>`)}
      ${linha('iFood', brl(f.delivery))}
      ${f.tickets ? linha('Tickets', f.tickets) : ''}
      ${linha('Envelope', brl(f.envelope))}
      ${f.lacre ? linha('Lacre do envelope', esc(f.lacre)) : ''}
      ${linha('Fica para amanhã', brl(f.seguinte))}
      ${linha('Quem fechou', esc(f.quem))}
      ${f.alertas ? `<p class="aviso">${esc(f.alertas).replace(/ \| /g, '<br>')}</p>` : ''}
      ${f.obs ? `<p>Obs: ${esc(f.obs)}</p>` : ''}
      <div class="hi-links">${f.imagem ? `<a href="${esc(f.imagem)}" target="_blank" rel="noopener">🖼️ Ver imagem</a>` : ''}${(f.fotos || []).map(l => `<a href="${esc(l.url)}" target="_blank" rel="noopener">📷 ${esc(l.t)}</a>`).join('')}</div>${botao(f)}
    </div>`;
  }

  // Rotinas do dia: o que era para fazer e quem fez. Embaixo, os dias anteriores em que ficou algo sem fazer.
  const dm = iso => iso.slice(8, 10) + '/' + iso.slice(5, 7), SEM = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'], semana = iso => SEM[new Date(iso + 'T12:00:00Z').getUTCDay()];
  function desenharRotinas() {
    const r = dados && dados.feito; $('hiRotinas').hidden = $('hiRotTit').hidden = !r; if (!r) { $('hiRotinas').innerHTML = ''; return; }
    const hoje = dados.data === r.hoje, t = r.rotinas.length, n = r.rotinas.filter(x => x.ok).length, abR = t && abertos.rotinas, ab = abertos.semFazer, l = r.semFazer;
    const st = x => x.ok ? '<span class="' + (x.faltaram ? 'atraso">⚠ ' : 'ok">✓ ') + esc(x.quem.split(' ')[0]) + (x.hora ? ', ' + x.hora : '') + (x.faltaram ? ', faltou ' + x.faltaram : '') + '</span>' : hoje ? '<span>ainda não</span>' : '<span class="atraso">✕ não fez</span>';
    const cab = (qual, nome, aberto, info, vazio) => '<button type="button" class="grupo-cab' + (aberto ? ' aberto' : '') + '" data-abre="' + qual + '" aria-expanded="' + !!aberto + '"' + (vazio ? ' disabled' : '') + '><span class="seta" aria-hidden="true">' + (vazio ? '–' : aberto ? '▾' : '▸') + '</span><b>' + nome + '</b><small>' + info + '</small></button>';
    const resumo = r.fechada ? 'a loja não abriu' : r.antes ? (t ? '✓ ' + n : 'ainda sem uso') : !t ? 'nenhuma' : (n === t ? '✓ ' : hoje ? '' : '⚠ ') + n + ' de ' + t + (hoje && n < t ? ' até agora' : '');
    // Dias anteriores: conta tarefas, não dias. Checklist enviado com itens faltando não é "não feita", mas aparece.
    const nao = x => x.falta.filter(y => !y.faltaram).length, soma = l.reduce((s, x) => s + nao(x), 0), feitas = k => k === 1 ? ' não feita' : ' não feitas';
    const explica = !r.uso ? 'Ainda não conta: falta o dia em que a loja começa a usar o app. A Gestão marca em Ajustes › Horários dos avisos.' : r.uso >= r.hoje ? 'A conta começa em ' + dm(r.uso) + ', o primeiro dia de uso na loja.' : 'Últimos ' + r.dias + ' dias, sem contar hoje. ' + (l.length ? 'Toque no dia para abrir.' : 'Nada ficou sem fazer.');
    $('hiRotinas').innerHTML = cab('rotinas', 'Feitas no dia', abR && !r.fechada, resumo, r.fechada || !t) +
      (abR && !r.fechada ? '<ul class="hi-rot">' + r.rotinas.map(x => '<li><b>' + esc(x.n) + '</b>' + st(x) + '</li>').join('') + '</ul>' : '') +
      cab('semFazer', 'Dias anteriores', ab, !r.uso || r.uso >= r.hoje ? 'ainda não conta' : soma ? '⚠ ' + soma + feitas(soma) : l.length ? '⚠ itens faltando' : '✓ tudo feito') +
      (ab ? '<div class="hi-faltas"><p class="dica">' + explica + '</p>' + l.map(x => '<button type="button" data-dia="' + esc(x.d) + '"><b>' + semana(x.d) + ', ' + dm(x.d) + '</b><span>' +
        (nao(x) ? '<strong>✕ ' + nao(x) + ' de ' + x.total + feitas(nao(x)) + '</strong>' : '') + (nao(x) === x.total ? '' : [x.falta.filter(y => !y.faltaram).map(y => esc(y.n)).join(', ')].concat(x.falta.filter(y => y.faltaram).map(y => '⚠ ' + esc(y.n) + ' (faltou ' + y.faltaram + (y.faltaram === 1 ? ' item)' : ' itens)'))).filter(Boolean).map(y => '<small>' + y + '</small>').join('')) + '</span><span class="av-ir" aria-hidden="true">▶</span></button>').join('') + '</div>' : '');
  }
  $('hiRotinas').addEventListener('click', e => {
    const a = e.target.closest('[data-abre]'); if (a) { abertos[a.dataset.abre] = !abertos[a.dataset.abre]; return desenharRotinas(); }
    const d = e.target.closest('[data-dia]'); if (d) { abertos = { rotinas: true }; carregar(d.dataset.dia, true); window.scrollTo(0, 0); }
  });

  function item(x) {
    return `<div class="hi-item${x.alerta ? ' alerta' : ''}${x.desfeito ? ' desfeito' : ''}">${x.desfeito ? '<strong class="hi-desf">✕ PEDIDO DESFEITO: não vale mais</strong>' : ''}<div class="cab"><b class="h">${esc(x.hora)}</b><b>${esc(App.trocarNomes(x.txt))}</b><small>${esc(x.quem)}</small></div>
      ${x.st && !x.desfeito ? `<strong class="hi-st">${esc(x.st)}</strong>` : ''}
      ${x.espera ? '<strong class="hi-espera">⏳ Esperando a sua conferência em Entregas: ainda não entrou no estoque</strong>' : ''}
      ${x.sub ? `<pre>${esc(App.trocarNomes(x.sub, true))}</pre>` : ''}
      ${(x.links || []).length ? `<div class="hi-links">${x.links.map(l => `<a href="${esc(l.url)}" target="_blank" rel="noopener">📷 ${esc(l.t)}</a>`).join('')}</div>` : ''}${botao(x)}</div>`;
  }
  // Os desfeitos ficam recolhidos numa linha só; tocar abre.
  function desfeitos(g) {
    const l = g.itens.filter(x => x.desfeito), ab = abertos['desf-' + g.id]; if (!l.length) return '';
    return `<button type="button" class="hi-verdesf" data-desf="${esc(g.id)}" aria-expanded="${!!ab}"><span aria-hidden="true">${ab ? '▾' : '▸'} ✕</span> ${l.length} desfeito${l.length > 1 ? 's' : ''}</button>` + (ab ? l.map(item).join('') : '');
  }
  // Só uma linha por lançamento excluído, para a Gestão entender depois por que um número mudou.
  function excluidos() {
    const l = dados.excluidos || [], ab = abertos.excluidos; if (!l.length) return '';
    return `<button type="button" class="hi-verdesf" data-excluidos aria-expanded="${!!ab}"><span aria-hidden="true">${ab ? '▾' : '▸'} 🗑</span> ${l.length} excluído${l.length > 1 ? 's' : ''}</button>` +
      (ab ? `<ul class="hi-excl">${l.map(x => `<li><b>${esc(App.trocarNomes(x.txt))}</b><small>excluído por ${esc(x.quem)}, ${esc(x.quando)}</small></li>`).join('')}</ul>` : '');
  }

  /* ---------- Excluir (só Gestão) ---------- */
  const EFEITO = {
    caixa: 'As vendas deste dia saem do app e a data fica livre para fechar de novo.',
    checklist: 'O checklist volta a aparecer como não feito.',
    deposito: 'O que saiu volta para o estoque.',
    recebimento: 'O que entrou sai do estoque e o pedido volta a esperar a entrega.',
    descarte: 'Sai da lista de descartes.',
    horti: 'A contagem sai e o que ainda não foi enviado ao fornecedor também.',
    hortiPedido: 'Não vai ser enviado ao fornecedor. A contagem continua.',
    rodada: 'Sai da conta de discos por balde.',
    massas: 'Volta a valer a contagem de massas anterior.',
    pendencia: 'Sai das pendências, aberta ou resolvida.',
    pedido: 'Sai de Entregas. O fornecedor não é avisado pelo app.'
  };
  async function excluir(del) {
    if (excluindo) return; if (!navigator.onLine) return App.toast('⚠ Precisa de internet para excluir.');
    const [tipo, chave] = del, dia = dados.data, igual = x => x.del && x.del[0] === tipo && x.del[1] === chave;
    const x = tipo === 'caixa' ? { txt: 'de ' + dia.slice(8, 10) + '/' + dia.slice(5, 7) + ', vendas ' + brl(dados.fechamento.totalDia) } : dados.grupos.flatMap(g => g.itens).find(igual); if (!x) return;
    const nome = tipo === 'caixa' ? 'Fechamento de caixa ' + x.txt : (x.hora ? x.hora + ' ' : '') + App.trocarNomes(x.txt) + (x.quem ? ' (' + x.quem + ')' : '');
    if (!await App.confirmar('Tem certeza que quer excluir?\n\n' + nome + '\n\n' + (x.desfeito ? 'Já estava desfeito: só sai da lista.' : EFEITO[tipo] + (x.conta ? ' A conta a pagar desta nota também sai, se não foi paga.' : '')) + '\n\nNão dá para desfazer.', '🗑 Excluir', 'Voltar')) return;
    excluindo = true; $('hiInfo').textContent = '⏳ Excluindo…';
    let j; try { j = await App.comPin('excluir', { tipo, chave, dia, txt: x.txt }, Date.now() + '-exc' + Math.random().toString(36).slice(2, 8)); } catch (e) { j = { erro: App.motivo(e) + '. Abra o dia de novo para ver se saiu' }; }
    excluindo = false; $('hiInfo').textContent = '';
    if (!j.ok) return j.sessao ? null : App.toast('⚠ ' + (j.erro || 'Não consegui excluir.'));
    if (j.aviso) await App.confirmar('✓ Excluído.\n\n' + j.aviso, '✓ Entendi', 'Voltar'); else App.toast(j.repetido ? 'Esse lançamento já não estava na planilha.' : '✓ Excluído.');
    carregar(dia, true);
  }
  function desenharGrupos() {
    $('hiGrupos').innerHTML = dados.grupos.map(g => {
      const n = g.itens.filter(x => !x.desfeito).length, desf = g.itens.length - n, ab = g.itens.length && abertos[g.id], al = g.itens.filter(x => x.alerta).length;
      return `<button type="button" class="grupo-cab${ab ? ' aberto' : ''}${al ? ' tem' : ''}" data-g="${esc(g.id)}" aria-expanded="${!!ab}" ${g.itens.length ? '' : 'disabled'}>
          <span class="seta" aria-hidden="true">${g.itens.length ? (ab ? '▾' : '▸') : '–'}</span><b>${esc(g.titulo)}</b><small>${n || desf ? [n || '', al ? '⚠ ' + al : '', desf ? desf + ' desfeito' + (desf > 1 ? 's' : '') : ''].filter(Boolean).join(' • ') : 'nada'}</small></button>` +
        (ab ? `<div class="grupo-corpo">${g.itens.filter(x => !x.desfeito).map(item).join('')}${desfeitos(g)}<button type="button" class="btn-link grupo-fechar" data-g="${esc(g.id)}">▴ Fechar ${esc(g.titulo)}</button></div>` : '');
    }).join('') + excluidos();
  }
  $('tela-historico').addEventListener('click', e => { const b = e.target.closest('[data-exc]'); if (b) excluir(JSON.parse(b.dataset.exc)); });
  $('hiGrupos').addEventListener('click', e => {
    if (e.target.closest('[data-excluidos]')) { abertos.excluidos = !abertos.excluidos; return desenharGrupos(); }
    const d = e.target.closest('[data-desf]'); if (d) { const k = 'desf-' + d.dataset.desf; abertos[k] = !abertos[k]; return desenharGrupos(); }
    const b = e.target.closest('[data-g]'); if (!b) return;
    const k = b.dataset.g; abertos[k] = !abertos[k]; desenharGrupos();
    if (!abertos[k]) { const c = $('hiGrupos').querySelector(`.grupo-cab[data-g="${k}"]`); if (c) c.scrollIntoView({ block: 'start' }); }
  });

  async function carregar(dia, ficar) {
    $('hiData').value = dia; if (!ficar) abertos = { rotinas: abertos.rotinas, semFazer: abertos.semFazer }; // o que ele deixou aberto ou fechado em Rotinas vale para o outro dia
    const guard = JSON.parse(localStorage.getItem('historico') || '{}');
    dados = guard[dia] || null;
    desenharRotinas(); if (dados) { desenharFech(); desenharGrupos(); } else { $('hiFech').innerHTML = ''; $('hiGrupos').innerHTML = ''; }
    if (!navigator.onLine || !CONFIG.APPS_SCRIPT_URL) { $('hiInfo').textContent = dados ? '⚠ Sem internet: mostrando o que foi visto antes.' : '⚠ Sem internet.'; return; }
    $('hiInfo').textContent = 'Carregando…';
    const meu = ++pedido;
    try {
      const j = await App.ler('historico', { data: dia });
      if (meu !== pedido) return;
      if (!j.ok) throw new Error(j.erro);
      dados = j; localStorage.setItem('historico', JSON.stringify({ [dia]: j }));
      $('hiInfo').textContent = ''; desenharRotinas(); desenharFech(); desenharGrupos();
    } catch (e) { if (meu === pedido) $('hiInfo').textContent = '⚠ Não consegui carregar. Tente de novo.'; }
  }
  const mudar = n => { const d = new Date(($('hiData').value || isoLocal(new Date())) + 'T12:00:00'); d.setDate(d.getDate() + n); carregar(isoLocal(d)); };
  $('hiAntes').onclick = () => mudar(-1);
  $('hiDepois').onclick = () => mudar(1);
  $('hiData').addEventListener('change', () => { if ($('hiData').value) carregar($('hiData').value); });

  document.addEventListener('tela', e => { if (e.detail !== 'historico') return;
    // Veio de "Ver dias anteriores" na tela inicial: abre em ontem, já com a lista do que ficou sem fazer.
    if (App.irHistorico) { App.irHistorico = false; abertos = { semFazer: true }; const o = new Date(); o.setDate(o.getDate() - 1); return carregar(isoLocal(o), true); }
    carregar($('hiData').value || isoLocal(new Date())); });
  if (!$('tela-historico').hidden) carregar(isoLocal(new Date()));
})();
