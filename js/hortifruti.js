// Tela Hortifruti e Massas (contagem diária).
// Hortifruti: conta "Tem agora" → app sugere "Pedir" (≤ mín: sobe até o alvo, no múltiplo) → Enviar.
//   Funcionária: vai para o Rodrigo aprovar (e-mail). Gestão: vê "Aguardando envio" e manda por fornecedor no WhatsApp.
// Massas: "Rodei hoje" + "Tem agora" → consumo do dia = última + rodei − tem, com alerta se fugir da média.
(function () {
  const $ = id => document.getElementById(id);
  const esc = t => String(t == null ? '' : t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const num = v => { const n = Number(String(v).replace(',', '.')); return String(v).trim() === '' || isNaN(n) ? null : n; };
  const fmt = n => n == null ? '' : String(Math.round(n * 100) / 100).replace('.', ',');
  const dataCurta = iso => { if (!iso) return ''; const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }); };
  const passoTem = item => /ovo|laranja/i.test(item) ? 0.5 : 1;

  let dados = null, aba = 'H';
  let tem = {}, pedir = {}, ajustado = {};          // contagem do hortifruti em andamento
  let massa = {};
  let rodadas = [{}];                                 // [{ quem, baldes, discos }] Massa Tradicional                                    // { item: { rodei, tem } }

  // ---------- Abas ----------
  function trocarAba(a) {
    aba = a;
    $('abaH').setAttribute('aria-selected', a === 'H'); $('abaM').setAttribute('aria-selected', a === 'M');
    $('painelH').hidden = a !== 'H'; $('painelM').hidden = a !== 'M';
  }
  $('abaH').onclick = () => trocarAba('H');
  $('abaM').onclick = () => trocarAba('M');

  // ---------- Hortifruti ----------
  function sugerido(h) {
    const t = tem[h.item];
    if (t == null || !(h.alvo > 0) || t > h.min) return 0;
    const m = h.mult > 0 ? h.mult : 1;
    return Math.max(0, Math.ceil((h.alvo - t) / m - 1e-9) * m);
  }
  function nomeForn(f) { return (dados.fornecedores && dados.fornecedores[f] && dados.fornecedores[f].curto) || f; }

  function stepper(item, campo, valor, passo, rotulo) {
    return `<div class="stepper"><span class="rot">${rotulo}</span>
      <div class="linha-passo">
        <button type="button" class="btn-passo" data-item="${esc(item)}" data-campo="${campo}" data-d="${-passo}" aria-label="Menos ${esc(rotulo)}">−</button>
        <input class="campo num" inputmode="decimal" data-item="${esc(item)}" data-campo="${campo}" value="${fmt(valor)}" placeholder="?">
        <button type="button" class="btn-passo" data-item="${esc(item)}" data-campo="${campo}" data-d="${passo}" aria-label="Mais ${esc(rotulo)}">+</button>
      </div></div>`;
  }

  function linhaPedir(h) {
    const s = sugerido(h), p = pedir[h.item];
    if (tem[h.item] == null) return '<small class="nota">conte primeiro</small>';
    if (ajustado[h.item] && p !== s) return `<small class="nota forte">✎ ajustado (sugerido ${fmt(s)})</small>`;
    return `<small class="nota">${s > 0 ? '✓ sugerido pelo app' : 'não precisa pedir'}</small>`;
  }

  function desenharH() {
    if (!dados) return;
    const grupos = {};
    dados.horti.forEach(h => (grupos[h.forn] = grupos[h.forn] || []).push(h));
    $('hLista').innerHTML = Object.keys(grupos).map(f => `<h2 class="secao">${esc(nomeForn(f))}</h2>` + grupos[f].map(h => {
      if (!ajustado[h.item]) pedir[h.item] = sugerido(h);
      const ult = h.ultima == null ? 'sem contagem anterior' : `última: ${fmt(h.ultima)} ${esc(h.un)} (${dataCurta(h.ultimaData)})`;
      return `<div class="cartao" data-card="${esc(h.item)}">
        <div class="cartao-topo"><b>${esc(h.item)}</b><small>${ult} • mín ${fmt(h.min)} / alvo ${fmt(h.alvo)}</small></div>
        <div class="dois">
          ${stepper(h.item, 'tem', tem[h.item], passoTem(h.item), 'Tem agora')}
          <div>${stepper(h.item, 'pedir', tem[h.item] == null ? null : pedir[h.item], h.mult > 0 ? h.mult : 1, 'Pedir')}${linhaPedir(h)}</div>
        </div></div>`;
    }).join('')).join('');
    desenharPendentes();
  }

  function mudarH(item, campo, valor) {
    const h = dados.horti.find(x => x.item === item); if (!h) return;
    if (campo === 'tem') { tem[item] = valor == null ? null : Math.max(0, valor); if (!ajustado[item]) pedir[item] = sugerido(h); }
    else { pedir[item] = Math.max(0, valor || 0); ajustado[item] = pedir[item] !== sugerido(h); }
    desenharH();
  }

  $('hLista').addEventListener('click', e => {
    const b = e.target.closest('.btn-passo'); if (!b) return;
    const it = b.dataset.item, c = b.dataset.campo, d = Number(b.dataset.d);
    const atual = c === 'tem' ? tem[it] : pedir[it];
    if (c === 'pedir' && tem[it] == null) return erroH('Conte primeiro: coloque quanto tem agora.');
    mudarH(it, c, atual == null ? Math.max(0, d) : Math.round((atual + d) * 100) / 100);
  });
  $('hLista').addEventListener('change', e => {
    const i = e.target.closest('input[data-campo]'); if (!i) return;
    mudarH(i.dataset.item, i.dataset.campo, num(i.value));
  });

  function erroH(msg) { $('hErro').textContent = msg; $('hErro').hidden = !msg; if (msg) $('hErro').scrollIntoView({ block: 'center' }); }

  $('hEnviar').onclick = async () => {
    if (!dados) return erroH('Sem lista do hortifruti. Abra com internet uma vez.');
    const faltam = dados.horti.filter(h => tem[h.item] == null).map(h => h.item);
    if (faltam.length) return erroH('Falta contar: ' + faltam.join(', ') + '.');
    erroH('');
    const contagem = {}, ped = {};
    dados.horti.forEach(h => { contagem[h.item] = tem[h.item]; if (pedir[h.item] > 0) ped[h.item] = pedir[h.item]; });
    const gestao = App.ehGestao(), quando = new Date().toISOString();
    const id = await Fila.adicionar('horti', { quem: App.usuario(), quando, gestao, contagem, pedir: ped });
    if (gestao && Object.keys(ped).length) {
      // Pedido feito pela gestão: aparece na hora em "Aguardando envio" (mesmo sem internet).
      const locais = JSON.parse(localStorage.getItem('hortiLocal') || '[]');
      const porForn = {};
      dados.horti.filter(h => ped[h.item]).forEach(h => (porForn[h.forn] = porForn[h.forn] || []).push({ item: h.item, tem: tem[h.item], pedir: ped[h.item] }));
      Object.keys(porForn).forEach(f => locais.push({ id, data: quando, quem: App.usuario(), forn: f, itens: porForn[f] }));
      localStorage.setItem('hortiLocal', JSON.stringify(locais));
    }
    tem = {}; pedir = {}; ajustado = {};
    App.toast(!Object.keys(ped).length ? '✓ Contagem registrada. Nada para pedir hoje.'
      : gestao ? '✓ Contagem registrada. Agora envie aos fornecedores abaixo.'
      : '✓ Enviado para o Rodrigo aprovar.');
    desenharH();
    if (gestao) $('hPendentes').scrollIntoView({ block: 'start' }); else location.hash = '#inicio';
  };

  $('hLimpar').onclick = () => { if (confirm('Apagar a contagem do hortifruti que está na tela?')) { tem = {}; pedir = {}; ajustado = {}; erroH(''); desenharH(); window.scrollTo(0, 0); } };

  // ---------- Aguardando envio (só Gestão) ----------
  function pendentes() {
    const enviados = JSON.parse(localStorage.getItem('hortiEnviados') || '[]');
    const vistos = {}, out = [];
    [...JSON.parse(localStorage.getItem('hortiLocal') || '[]'), ...((dados && dados.pendentes) || [])].forEach(p => {
      const k = p.id + '|' + p.forn;
      if (vistos[k] || enviados.includes(k)) return;
      vistos[k] = true; out.push(p);
    });
    return out;
  }
  function mensagem(p) {
    const h = new Date().getHours(), oi = h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
    const un = it => { const x = dados && dados.horti.find(z => z.item === it); const u = x ? String(x.un).split(' ')[0] : ''; return u && !/^un$/i.test(u) ? ' ' + u : ''; };
    return `${oi}! Pedido meu Crepe (Shopping da Ilha) – ${new Date().toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}:\n` +
      p.itens.map(i => `• ${i.item}: ${fmt(i.pedir)}${un(i.item)}`).join('\n');
  }
  function desenharPendentes() {
    if (!App.ehGestao()) { $('hPendentes').innerHTML = ''; return; }
    const ps = pendentes();
    $('hPendentes').innerHTML = !ps.length ? '' : '<h2 class="secao">Aguardando envio</h2>' + ps.map((p, n) => `
      <div class="cartao destaque" data-pend="${n}">
        <div class="cartao-topo"><b>${esc(nomeForn(p.forn))}</b><small>contagem de ${esc(p.quem)} • ${dataCurta(p.data)}</small></div>
        ${p.itens.map((i, k) => `<div class="pend-linha"><span>${esc(i.item)} <small>(tem ${fmt(i.tem)})</small></span>
          <span class="linha-passo mini"><button type="button" class="btn-passo" data-p="${n}" data-k="${k}" data-d="-1" aria-label="Menos">−</button>
          <b class="qtd">${fmt(i.pedir)}</b>
          <button type="button" class="btn-passo" data-p="${n}" data-k="${k}" data-d="1" aria-label="Mais">+</button></span></div>`).join('')}
        <div class="acoes">
          <button type="button" class="btn-acao forte" data-whats="${n}">Enviar…</button>
          <button type="button" class="btn-acao" data-copiar="${n}">Copiar</button>
          <button type="button" class="btn-acao" data-feito="${n}">✓ Já enviei</button>
        </div></div>`).join('');
  }
  function marcarEnviado(p) {
    const enviados = JSON.parse(localStorage.getItem('hortiEnviados') || '[]');
    enviados.push(p.id + '|' + p.forn); localStorage.setItem('hortiEnviados', JSON.stringify(enviados.slice(-200)));
    localStorage.setItem('hortiLocal', JSON.stringify(JSON.parse(localStorage.getItem('hortiLocal') || '[]').filter(x => !(x.id === p.id && x.forn === p.forn))));
    const ped = {}; p.itens.forEach(i => ped[i.item] = i.pedir);
    Fila.adicionar('hortiEnviado', { idPedido: p.id, forn: p.forn, pedir: ped });
    desenharPendentes();
  }
  $('hPendentes').addEventListener('click', async e => {
    const ps = pendentes(), b = e.target.closest('button'); if (!b) return;
    if (b.dataset.p !== undefined) {
      const p = ps[b.dataset.p], i = p.itens[b.dataset.k];
      i.pedir = Math.max(0, (Number(i.pedir) || 0) + Number(b.dataset.d));
      guardarEdicao(p); return desenharPendentes();
    }
    if (b.dataset.whats !== undefined) {
      // Tela de compartilhar do Android: aparecem os dois WhatsApp (normal e o do 2º número) e a pessoa escolhe o contato.
      const p = ps[b.dataset.whats], txt = mensagem(p);
      if (navigator.share) {
        try { await navigator.share({ text: txt }); }
        catch (err) { return; } // cancelou: continua aguardando
        marcarEnviado(p); App.toast('✓ ' + nomeForn(p.forn) + ' marcado como enviado.');
        return;
      }
      const w = String((dados.fornecedores[p.forn] || {}).whats || '').split('/')[0].replace(/\D/g, '');
      if (!w) return App.toast('⚠ Fornecedor sem WhatsApp no Cadastro. Use Copiar.');
      location.href = 'whatsapp://send?phone=55' + w + '&text=' + encodeURIComponent(txt);
      marcarEnviado(p); App.toast('✓ ' + nomeForn(p.forn) + ' marcado como enviado.');
    } else if (b.dataset.copiar !== undefined) {
      try { await navigator.clipboard.writeText(mensagem(ps[b.dataset.copiar])); App.toast('Copiado ✓. Depois de mandar, toque em "✓ Já enviei".'); }
      catch (err) { App.toast('⚠ Não deu para copiar neste celular.'); }
    } else if (b.dataset.feito !== undefined) {
      const p = ps[b.dataset.feito]; marcarEnviado(p); App.toast('✓ ' + nomeForn(p.forn) + ' marcado como enviado.');
    }
  });
  // Ajuste de quantidade num pedido pendente fica guardado no celular até enviar.
  function guardarEdicao(p) {
    const locais = JSON.parse(localStorage.getItem('hortiLocal') || '[]').filter(x => !(x.id === p.id && x.forn === p.forn));
    locais.push(p); localStorage.setItem('hortiLocal', JSON.stringify(locais));
  }

  // ---------- Massas ----------
  const ehTrad = m => /tradicional/i.test(m.item);
  const rodOk = r => r.quem && r.baldes > 0 && r.discos > 0;
  const totalDiscos = () => rodadas.filter(rodOk).reduce((a, r) => a + r.discos, 0);
  function desenharRod() {
    const quem = CONFIG.USUARIOS || [];
    $('mRodLista').innerHTML = rodadas.map((r, i) => `<div class="rodada">
      <select class="campo" data-rod="${i}" data-campo="quem" aria-label="Quem rodou"><option value="">Quem rodou?</option>${quem.map(n => `<option${n === r.quem ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select>
      <div class="dois">
        <div class="stepper"><span class="rot">Baldes</span><input class="campo num" inputmode="decimal" data-rod="${i}" data-campo="baldes" value="${fmt(r.baldes)}" placeholder="0"></div>
        <div class="stepper"><span class="rot">Discos que saíram</span><input class="campo num" inputmode="numeric" data-rod="${i}" data-campo="discos" value="${fmt(r.discos)}" placeholder="0"></div>
      </div>
      <div class="rend" data-rend="${i}">${rendLinha(r)}</div>
      ${rodadas.length > 1 ? `<button type="button" class="btn-link" data-rod-tirar="${i}">Tirar esta linha</button>` : ''}</div>`).join('');
    $('mRendimento').innerHTML = rendTotal();
  }
  function rendLinha(r) {
    if (!(r.baldes > 0 && r.discos > 0)) return '';
    const v = r.discos / r.baldes, inf = (dados && dados.rodadas) || {};
    const ref = inf.media || CONFIG.DISCOS_POR_BALDE || 80; // compara com a média de todas: mostra quem foge do padrão
    let h = `<small class="nota">Rendimento: <b>${fmt(Math.round(v))}</b> discos por balde</small>`;
    if (v < ref * 0.9) h += `<small class="nota forte">⚠ Abaixo do normal (${fmt(Math.round(ref))} por balde): massa demais por disco?</small>`;
    return h;
  }
  function rendTotal() {
    const ok = rodadas.filter(rodOk), inf = (dados && dados.rodadas) || {};
    const media = inf.media ? `Média até hoje: ${fmt(Math.round(inf.media))} discos por balde` : `Referência: ${fmt(CONFIG.DISCOS_POR_BALDE || 80)} discos por balde`;
    const pessoas = Object.keys(inf.porPessoa || {}).map(n => `${esc(n)} ${fmt(Math.round(inf.porPessoa[n]))}`).join(' • ');
    return (ok.length ? `<small class="nota">Hoje: <b>${fmt(totalDiscos())}</b> discos de Tradicional em ${fmt(ok.reduce((a, r) => a + r.baldes, 0))} balde(s). Já entram no "Rodei hoje".</small>` : '') +
      `<small class="nota">${media}${pessoas ? ' (' + pessoas + ')' : ''}</small>`;
  }
  $('mRodLista').addEventListener('change', e => {
    const s = e.target.closest('select[data-rod]'); if (!s) return;
    rodadas[s.dataset.rod].quem = s.value; atualizarRod(Number(s.dataset.rod));
  });
  $('mRodLista').addEventListener('input', e => {
    const i = e.target.closest('input[data-rod]'); if (!i) return;
    rodadas[i.dataset.rod][i.dataset.campo] = num(i.value); atualizarRod(Number(i.dataset.rod));
  });
  $('mRodLista').addEventListener('click', e => {
    const b = e.target.closest('[data-rod-tirar]'); if (!b) return;
    rodadas.splice(Number(b.dataset.rodTirar), 1); desenharRod(); desenharM();
  });
  $('mRodMais').onclick = () => { rodadas.push({}); desenharRod(); };
  function atualizarRod(i) {
    const box = document.querySelector(`[data-rend="${i}"]`); if (box) box.innerHTML = rendLinha(rodadas[i]);
    $('mRendimento').innerHTML = rendTotal();
    // "Rodei hoje" da Tradicional = soma das rodadas
    const m = dados && dados.massas.find(ehTrad); if (!m) return;
    massa[m.item] = massa[m.item] || {}; massa[m.item].rodei = totalDiscos() || null;
    const campo = document.querySelector('[data-rodei-trad]'); if (campo) campo.textContent = fmt(totalDiscos() || 0);
    const al = [...document.querySelectorAll('.alerta-massa')].find(x => x.dataset.alerta === m.item);
    if (al) al.innerHTML = alertaMassa(m);
  }
  function consumoDe(m) {
    const v = massa[m.item] || {};
    if (v.tem == null || m.ultima == null || m.ultima === '') return null;
    return Number(m.ultima) + (v.rodei || 0) - v.tem;
  }
  function alertaMassa(m) {
    const v = massa[m.item] || {}, c = consumoDe(m), out = [];
    if (c != null) {
      out.push(`<small class="nota">Consumo do dia ≈ <b>${fmt(c)}</b> discos${m.consumoMedio != null ? ` (média ${fmt(m.consumoMedio)})` : ''}</small>`);
      if (c < 0) out.push('<small class="nota forte">⚠ Deu negativo: confira "rodei" e "tem agora".</small>');
      else if (m.consumoMedio != null && m.dias >= 5 && Math.abs(c - m.consumoMedio) > Math.max(10, m.consumoMedio * 0.5))
        out.push('<small class="nota forte">⚠ Bem diferente da média: confira a contagem.</small>');
    }
    if (v.tem != null && v.tem < m.min) out.push(`<small class="nota forte">⚠ Abaixo do mínimo (${fmt(m.min)}).</small>`);
    return out.join('');
  }
  function desenharM() {
    if (!dados) return;
    $('mLista').innerHTML = dados.massas.map(m => {
      const v = massa[m.item] || {};
      const ult = m.ultima == null || m.ultima === '' ? 'sem contagem anterior' : `última: ${fmt(m.ultima)} discos (${dataCurta(m.ultimaData)})`;
      return `<div class="cartao">
        <div class="cartao-topo"><b>${esc(m.item)}</b><small>${ult} • mín ${fmt(m.min)} / alvo ${fmt(m.alvo)}</small></div>
        <div class="dois">
          ${ehTrad(m) ? `<div class="stepper"><span class="rot">Rodei hoje</span><b class="qtd-grande" data-rodei-trad>${fmt(totalDiscos() || 0)}</b><small class="dica">soma dos baldes</small></div>`
            : `<div class="stepper"><span class="rot">Rodei hoje</span><input class="campo num" inputmode="numeric" data-massa="${esc(m.item)}" data-campo="rodei" value="${fmt(v.rodei)}" placeholder="0"></div>`}
          <div class="stepper"><span class="rot">Tem agora</span><input class="campo num" inputmode="numeric" data-massa="${esc(m.item)}" data-campo="tem" value="${fmt(v.tem)}" placeholder="?"></div>
        </div>
        <div class="alerta-massa" data-alerta="${esc(m.item)}">${alertaMassa(m)}</div></div>`;
    }).join('');
  }
  $('mLista').addEventListener('input', e => {
    const i = e.target.closest('input[data-massa]'); if (!i) return;
    const it = i.dataset.massa; massa[it] = massa[it] || {}; massa[it][i.dataset.campo] = num(i.value);
    const m = dados.massas.find(x => x.item === it);
    const box = [...document.querySelectorAll('.alerta-massa')].find(x => x.dataset.alerta === it);
    if (m && box) box.innerHTML = alertaMassa(m);
  });
  function erroM(msg) { $('mErro').textContent = msg; $('mErro').hidden = !msg; if (msg) $('mErro').scrollIntoView({ block: 'center' }); }
  $('mEnviar').onclick = async () => {
    if (!dados) return erroM('Sem lista das massas. Abra com internet uma vez.');
    const faltam = dados.massas.filter(m => !massa[m.item] || massa[m.item].tem == null).map(m => m.item);
    if (faltam.length) return erroM('Falta "Tem agora" de: ' + faltam.join(', ') + '.');
    const meia = rodadas.filter(r => (r.quem || r.baldes || r.discos) && !rodOk(r));
    if (meia.length) return erroM('Baldes rodados: preencha quem rodou, baldes e discos (ou tire a linha).');
    erroM('');
    const linhas = dados.massas.map(m => ({ item: m.item, rodei: massa[m.item].rodei || 0, tem: massa[m.item].tem }));
    await Fila.adicionar('massas', { quem: App.usuario(), quando: new Date().toISOString(), linhas,
      rodadas: rodadas.filter(rodOk).map(r => ({ quem: r.quem, massa: (dados.massas.find(ehTrad) || {}).item || 'Massa Tradicional', baldes: r.baldes, discos: r.discos })) });
    // Já mostra a nova contagem como "última" (mesmo sem internet).
    dados.massas.forEach(m => { m.ultima = massa[m.item].tem; m.ultimaData = new Date().toISOString(); });
    localStorage.setItem('dados', JSON.stringify(dados));
    massa = {}; rodadas = [{}]; desenharRod(); desenharM();
    App.toast(navigator.onLine ? '✓ Massas registradas.' : '✓ Guardado no celular. Vai sozinho quando voltar a internet.');
    location.hash = '#inicio';
  };

  $('mLimpar').onclick = () => { if (confirm('Apagar a contagem das massas que está na tela?')) { massa = {}; rodadas = [{}]; erroM(''); desenharRod(); desenharM(); } };

  // ---------- Abrir a tela ----------
  async function abrir() {
    dados = JSON.parse(localStorage.getItem('dados') || 'null');
    $('hInfo').textContent = dados ? '' : 'Carregando a lista…';
    desenharH(); desenharRod(); desenharM();
    const novo = await App.carregarDados();
    if (novo) dados = novo;
    $('hInfo').textContent = !dados ? '⚠ Sem internet e sem lista guardada. Abra com internet uma vez.'
      : navigator.onLine ? '' : '📴 Sem internet: usando a lista guardada. A contagem fica no celular e vai depois.';
    desenharH(); desenharRod(); desenharM();
  }
  document.addEventListener('tela', e => { if (e.detail === 'hortifruti') abrir(); });
  if (!$('tela-hortifruti').hidden) abrir();
})();
