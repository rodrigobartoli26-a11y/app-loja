// Avisos para a equipe (Recados.gs): circular do shopping, horário especial ou recado, com imagem e mensagem.
// Em cima: o que aparece nos avisos da tela inicial da equipe (window.Recados, usado por js/inicio.js). Embaixo: a tela da Gestão, que publica, tira do ar e vê quem leu.
(function () {
  const $ = id => document.getElementById(id);
  const esc = t => String(t == null ? '' : t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const SEM = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
  const dm = iso => iso.slice(8, 10) + '/' + iso.slice(5, 7), sem = iso => SEM[new Date(iso + 'T12:00:00Z').getUTCDay()], ordem = iso => iso.split('-').reverse().join('/');
  const horaTxt = v => { const m = Math.round(v * 60); return Math.floor(m / 60) + 'h' + (m % 60 ? String(m % 60).padStart(2, '0') : ''); };
  const diaTxt = h => h.ate && h.ate !== h.de ? dm(h.de) + ' a ' + dm(h.ate) : dm(h.de) + ', ' + sem(h.de);
  const listaHoras = l => l.length ? '<div class="av-contas">' + l.map(h => '<div><span>' + diaTxt(h) + '</span><b>fecha às ' + horaTxt(h.h) + '</b></div>').join('') + '</div>' : '';
  const mudou = k => document.dispatchEvent(new CustomEvent('recadoMudou', { detail: k || '' }));

  // ---------- Imagem: vem da planilha só quando a pessoa abre o aviso; fica na memória até fechar o app ----------
  const imgs = {}, chave = r => r.id + '|' + r.v; // imgs[chave] = { url } | { erro } | { vem: true }
  function buscarImg(r, pronto) {
    const k = chave(r); if (imgs[k] && !imgs[k].erro) return;
    if (!navigator.onLine) { imgs[k] = { erro: 'Sem internet' }; return; }
    imgs[k] = { vem: true };
    App.ler('recadoImagem', { id: r.id }).then(j => { imgs[k] = j.ok && /^data:image\//.test(j.img) ? { url: j.img } : { erro: j.erro || 'Não abriu' }; }, e => { imgs[k] = { erro: App.motivo(e) }; }).then(pronto);
  }
  function figura(r, pronto) {
    if (!r.img) return ''; buscarImg(r, pronto); const i = imgs[chave(r)];
    return i.url ? '<img class="re-img" src="' + i.url + '" alt="Imagem do aviso">' : i.erro ? '<p class="nota">⚠ A imagem não abriu: ' + esc(i.erro) + '.</p><button type="button" class="btn-acao btn-largo" data-reimg="' + esc(chave(r)) + '">↻ Tentar de novo</button>' : '<p class="av-busca"><i class="roda" aria-hidden="true"></i>Abrindo a imagem</p>';
  }
  document.addEventListener('click', e => { const b = e.target.closest('[data-reimg]'); if (!b) return; delete imgs[b.dataset.reimg]; if ($('tela-recados').hidden) mudou(); else desenhar(); });
  const corpo = (r, pronto) => listaHoras(r.horas) + (r.msg ? '<p class="re-msg">' + esc(r.msg) + '</p>' : '') + figura(r, pronto);

  // ---------- Na tela inicial da equipe ----------
  const lidos = new Set(); // marcados agora, até a planilha responder
  const lido = r => r.lido || lidos.has(chave(r));
  window.Recados = {
    lido,
    sub: r => [r.fecha, lido(r) ? '✓ Lido' : 'toque para ler'].filter(Boolean).join(', '),
    // ✓ Li só depois que a imagem abriu: sem ver, não dá para dizer que leu.
    html: r => { const c = corpo(r, () => mudou()); return '<div class="re-corpo">' + c + '</div>' + (!lido(r) && (!r.img || imgs[chave(r)].url) ? '<div class="av-acoes"><button type="button" class="btn-acao forte" data-recado="' + esc(r.id) + '">✓ Li</button></div>' : ''); },
    li(r) {
      if (!navigator.onLine) return App.toast('⚠ Precisa de internet para marcar.');
      const k = chave(r); if (lidos.has(k)) return; lidos.add(k); mudou('recado' + r.id);
      const voltar = m => { lidos.delete(k); App.toast('⚠ ' + m); mudou(); };
      App.comPin('recadoLi', { id: r.id, v: r.v }).then(j => { if (!j.ok && !j.sessao) voltar(j.erro || 'Não consegui marcar.'); }, e => voltar(App.motivo(e) + '. Marque de novo.'));
    }
  };

  // ---------- Tela da Gestão ----------
  let dados = null, dono = '', aberta = '', editando = null, foto, ocupado = false, vez = 0; // foto: undefined = não mexeu; '' = tirou; data URL = nova
  const PARTES = [['espera', 'Esperando o seu OK'], ['noar', 'No ar'], ['fim', 'Encerrados']];
  function item(x) {
    const ab = aberta === x.id, n = x.leram.filter(p => p.em).length, bot = (k, t, f) => '<button type="button" class="btn-acao' + (f ? ' forte' : '') + '" data-re="' + k + '">' + t + '</button>';
    const sub = x.onde === 'espera' ? 'a equipe ainda não vê' : x.onde === 'noar' ? 'até ' + dm(x.ate) + ' · leram ' + n + ' de ' + x.leram.length : x.tirado ? 'tirado do ar' : 'foi até ' + dm(x.ate);
    return '<div class="cartao" data-id="' + esc(x.id) + '"><button type="button" class="eq-nome" data-re="abrir" aria-expanded="' + ab + '"><span><b>' + esc(x.titulo) + '</b><small>' + sub + '</small></span><span aria-hidden="true">' + (ab ? '▾' : '▸') + '</span></button>' +
      (!ab ? '' : '<div class="re-corpo">' + corpo(x, desenhar) + (x.onde === 'espera' ? '<p class="nota">' + (x.ate ? 'Fica na tela até ' + ordem(x.ate) + '.' : '⚠ Falta dizer até que dia mostrar: toque em Mudar.') + '</p>' : '') + '</div>' +
        (x.onde === 'noar' ? '<div class="av-contas">' + x.leram.map(p => '<div><span>' + esc(p.nome) + '</span><b>' + (p.em ? '✓ ' + esc(p.em) : '<small>ainda não leu</small>') + '</b></div>').join('') + '</div>' : '') +
        (x.onde === 'espera' ? '<div class="dois">' + bot('mudar', '✏ Mudar') + bot('publicar', '✓ Aprovar', 1) + '</div><div class="eq-acoes">' + bot('tirar', '🗑 Descartar') + '</div>' : x.onde === 'noar' ? '<div class="dois">' + bot('mudar', '✏ Mudar') + bot('tirar', '✕ Tirar do ar') + '</div>' : '')) + '</div>';
  }
  function desenhar() {
    $('reNovo').hidden = !dados || !$('reForm').hidden; $('reCorpo').hidden = !$('reForm').hidden;
    $('reCorpo').innerHTML = !dados ? '' : PARTES.map(([k, t]) => { const l = dados.itens.filter(x => x.onde === k); return l.length ? '<h2 class="secao">' + t + '</h2>' + l.map(item).join('') : ''; }).join('') || '<p class="info">Nenhum aviso ainda.</p>';
  }

  // ---------- Novo aviso e mudar ----------
  const HORAS = Array.from({ length: 28 }, (_, i) => 10 + i / 2); // 10h às 23h30
  const linhaHora = h => '<div class="re-hora cartao"><div class="dois"><label>Dia<input class="campo" type="date" data-h="de" value="' + esc(h.de || '') + '"></label><label>Até (opcional)<input class="campo" type="date" data-vazio data-h="ate" value="' + esc(h.ate && h.ate !== h.de ? h.ate : '') + '"></label></div>' +
    '<div class="dois"><label>A loja fecha às<select class="campo" data-h="h"><option value="">Escolha a hora</option>' + (h.h && !HORAS.includes(h.h) ? HORAS.concat(h.h).sort((a, b) => a - b) : HORAS).map(v => '<option value="' + v + '"' + (v === h.h ? ' selected' : '') + '>' + horaTxt(v) + '</option>').join('') + '</select></label><button type="button" class="btn-acao" data-tirahora>🗑 Tirar</button></div></div>';
  const lerHoras = () => [...$('reHoras').querySelectorAll('.re-hora')].map(l => { const v = k => l.querySelector('[data-h="' + k + '"]').value; return { de: v('de'), ate: v('ate') || v('de'), h: Number(v('h')) }; });
  const erro = m => { $('reErro').textContent = m; $('reErro').hidden = !m; if (m) $('reErro').scrollIntoView({ block: 'center' }); };
  function previa(url) { $('rePrevia').hidden = $('reSemFoto').hidden = !url; if (url) $('rePrevia').src = url; else $('rePrevia').removeAttribute('src'); $('reFotoBt').textContent = url ? '📷 Trocar a imagem' : '📷 Escolher a imagem'; }
  function form(x) {
    editando = x || null; foto = undefined; erro(''); $('reForm').reset(); $('reFoto').value = '';
    $('reTit').value = x ? x.titulo : ''; $('reMsg').value = x ? x.msg : ''; $('reAte').value = x ? x.ate : ''; $('reHoras').innerHTML = x ? x.horas.map(linhaHora).join('') : '';
    previa(x && x.img ? (imgs[chave(x)] || {}).url || '' : ''); if (x && x.img && !(imgs[chave(x)] || {}).url) $('reSemFoto').hidden = false; // tem imagem, mas ela ainda não abriu
    $('reForm').hidden = false; desenhar(); window.scrollTo(0, 0);
  }
  function fechar() { $('reForm').hidden = true; editando = null; foto = undefined; desenhar(); }
  $('reNovo').onclick = () => form(null); $('reCancelar').onclick = () => { fechar(); window.scrollTo(0, 0); };
  $('reMaisHora').onclick = () => $('reHoras').insertAdjacentHTML('beforeend', linhaHora({}));
  $('reHoras').addEventListener('click', e => { const b = e.target.closest('[data-tirahora]'); if (b) b.closest('.re-hora').remove(); });
  $('reSemFoto').onclick = () => { foto = ''; previa(''); $('reFoto').value = ''; };
  $('reFoto').addEventListener('change', async e => { const f = e.target.files[0]; if (!f) return; const nova = await App.lerFoto(f, 1800, .82); e.target.value = ''; if (nova) { foto = nova; previa(nova); } });

  async function gravar(d, msg) {
    if (ocupado) return false; if (!navigator.onLine) { App.toast('⚠ Precisa de internet para mudar os avisos.'); return false; }
    ocupado = true; const quem = dono;
    let j; try { j = await App.comPin('recadoAdm', d); } catch (e) { App.toast('⚠ ' + App.motivo(e) + '. Confira se entrou antes de tentar de novo.'); return false; } finally { ocupado = false; }
    if (!j.ok) { if (!j.sessao) App.toast('⚠ ' + (j.erro || 'Não consegui salvar.')); return false; }
    if (quem === dono) { vez++; dados = j; desenhar(); } App.toast('✓ ' + msg); return true;
  }
  const resumo = (x, comImg) => x.titulo + '\n' + (x.msg ? '\n' + x.msg + '\n' : '') + '\n• ' + [comImg ? 'Com imagem' : 'Sem imagem'].concat(x.horas.map(h => diaTxt(h) + ': fecha às ' + horaTxt(h.h)), x.horas.length ? 'Nesses dias, checklist de fechamento e caixa até 30 minutos depois' : [], 'Na tela até ' + ordem(x.ate)).join('\n• ');
  const PERGUNTA = 'Tem certeza que quer publicar este aviso?\n\n';
  $('reForm').addEventListener('submit', async e => {
    e.preventDefault(); const x = editando, d = { titulo: $('reTit').value.replace(/\s+/g, ' ').trim(), msg: $('reMsg').value.trim(), horas: lerHoras(), ate: $('reAte').value }, hoje = dados.hoje;
    if (d.titulo.length < 3) return erro('Escreva o título.');
    if (d.horas.some(h => !h.de || !h.h)) return erro('No horário especial, escolha o dia e a hora em que a loja fecha.'); if (d.horas.some(h => h.ate < h.de)) return erro('No horário especial, o último dia vem antes do primeiro.');
    d.ate = d.horas.reduce((a, h) => h.ate > a ? h.ate : a, d.ate); // vai pelo menos até o último dia de horário especial
    if (!d.ate) return erro('Escolha até que dia mostrar.'); if (d.ate < hoje) return erro('Esse dia já passou.'); erro('');
    const comImg = foto === undefined ? !!(x && x.img) : !!foto;
    if (!await App.confirmar(PERGUNTA + resumo(d, comImg) + '\n\n' + (x && x.onde === 'noar' ? 'Toda a equipe vai precisar ler de novo.' : 'Toda a equipe vai ver.'), '✓ Publicar', 'Voltar')) return;
    if (await gravar(Object.assign({ op: 'salvar', id: x ? x.id : undefined, v: x ? x.v : undefined, imagem: foto }, d), 'Publicado para a equipe.')) { fechar(); window.scrollTo(0, 0); }
  });
  $('reCorpo').addEventListener('click', async e => {
    const b = e.target.closest('[data-re]'), c = e.target.closest('[data-id]'); if (!b || !c || !dados) return;
    const x = dados.itens.find(y => y.id === c.dataset.id), k = b.dataset.re; if (!x) return;
    if (k === 'abrir') { aberta = aberta === x.id ? '' : x.id; return desenhar(); }
    if (k === 'mudar') return form(x);
    if (k === 'publicar') { if (!x.ate) return form(x); if (await App.confirmar(PERGUNTA + resumo(x, x.img) + '\n\nToda a equipe vai ver.', '✓ Publicar', 'Voltar')) gravar({ op: 'publicar', id: x.id, v: x.v }, 'Publicado para a equipe.'); return; }
    if (k === 'tirar' && await App.confirmar(x.onde === 'espera' ? 'Tem certeza que quer descartar este aviso?\n\n' + x.titulo + '\n\nA equipe não vai ver.' : 'Tem certeza que quer tirar este aviso do ar?\n\n' + x.titulo + (x.horas.length ? '\n\nO horário especial dele também deixa de valer.' : ''), x.onde === 'espera' ? '🗑 Descartar' : '✕ Tirar do ar', 'Voltar')) gravar({ op: 'tirar', id: x.id, v: x.v }, x.onde === 'espera' ? 'Descartado.' : 'Saiu do ar.');
  });

  async function carregar() {
    const minha = ++vez, eu = (App.sessao() || {}).id; if (dono !== eu) { dados = null; aberta = ''; dono = eu; }
    fechar(); $('reInfo').textContent = navigator.onLine ? '' : '📴 Sem internet: esta tela precisa de internet.'; if (!navigator.onLine) return;
    let j; try { j = await App.ler('recados'); } catch (e) { j = { erro: App.motivo(e) }; }
    if (minha !== vez || dono !== (App.sessao() || {}).id) return;
    if (!j.ok) { if (!j.sessao) $('reInfo').textContent = '⚠ Não atualizou: ' + (j.erro || 'erro na planilha') + '.'; return; }
    dados = j; const um = j.itens.filter(x => x.onde === 'espera'); if (um.length === 1) aberta = um[0].id; // veio pelo aviso "para aprovar": já abre
    desenhar();
  }
  document.addEventListener('tela', e => { if (e.detail === 'recados') carregar(); else if (e.detail === 'quem') { dados = null; dono = ''; lidos.clear(); fechar(); } });
  if (!$('tela-recados').hidden) carregar();
})();
