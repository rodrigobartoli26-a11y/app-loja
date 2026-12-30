// ==UserScript==
// @name         Ordem de serviço do shopping
// @namespace    app-loja
// @version      1.0.0
// @description  Monta a ordem de serviço e preenche a tela Criar OS. Nunca envia e nunca guarda senha.
// @match        https://www.intranetmall.com/shoppingdailha4/*
// @match        https://intranetmall.com/shoppingdailha4/*
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_deleteValue
// @grant        unsafeWindow
// @noframes
// @run-at       document-end
// @downloadURL  https://rodrigobartoli26-a11y.github.io/app-loja/os/preencher-os.user.js
// @updateURL    https://rodrigobartoli26-a11y.github.io/app-loja/os/preencher-os.user.js
// ==/UserScript==
// Repositório público: nenhum nome, documento ou senha aqui. Os cadastros ficam só na memória da extensão, no celular do dono.
// O script não toca nos campos de login e não clica em "Processar solicitação".
(() => {
  'use strict';
  const W = unsafeWindow, D = document, RAIZ = '/shoppingdailha4/', VALE = 30 * 60e3;
  const le = (k, p) => { const v = GM_getValue(k); return v == null ? p : JSON.parse(v); };
  const poe = (k, v) => GM_setValue(k, JSON.stringify(v));
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const n = s => String(s || '').replace(/\s+/g, ' ').trim().toLowerCase();
  const S = t => new Promise(r => setTimeout(r, t));
  const naLogin = () => !!D.querySelector('input[type=password]');
  const naOS = () => /\/os0\.asp$/i.test(location.pathname);
  const urlOS = () => D.querySelector('a[href*="os0.asp" i]')?.href || location.origin + RAIZ + 'loja/os/os0.asp';

  // ---------- Tela por cima da intranet, isolada do estilo dela ----------
  const cx = D.createElement('div'); cx.id = 'mc-os';
  const R = cx.attachShadow({ mode: 'open' });
  R.innerHTML = `<style>
*{box-sizing:border-box;min-width:0}[hidden]{display:none!important}
:host{all:initial}
.t{position:fixed;inset:0;z-index:2147483647;background:#fff;color:#17181a;font:17px/1.45 system-ui,sans-serif;overflow:auto;overscroll-behavior:contain}
.t header{position:sticky;top:0;z-index:1;background:#ffb62c;display:flex;align-items:center;gap:8px;padding:8px 14px;font-size:21px;font-weight:700}
header span{flex:1}main{max-width:620px;margin:auto;padding:14px 16px 40px}
h2{font-size:19px;margin:22px 0 8px}h2:first-child{margin-top:0}p{margin:8px 0}
button,input,textarea{font:inherit;color:#17181a}
button{min-height:46px;border-radius:10px;border:2px solid #55575b;background:#fff;padding:6px 14px;font-weight:600}
button.g{width:100%;min-height:58px;background:#ffb62c;border-color:#17181a;font-size:20px;font-weight:700;margin-top:12px}
button.on{background:#17181a;color:#fff;border-color:#17181a}
.s button{display:block;width:100%;margin:8px 0;min-height:54px;text-align:left}
.r{display:flex;gap:8px;flex-wrap:wrap}.d{display:grid;grid-template-columns:1.5fr 1fr;gap:8px}
label.f{display:block;margin:10px 0;font-weight:600}label.f input,label.f textarea{display:block;width:100%;min-height:48px;margin-top:3px;border:2px solid #55575b;border-radius:10px;padding:8px 10px;font-size:17px;font-weight:400;background:#fff}
.p{display:flex;align-items:center;gap:12px;padding:9px 0;border-bottom:1px solid #c9c8c4;min-height:52px}.p input{width:26px;height:26px;flex:none;accent-color:#17181a}.p span{flex:1}.p small{display:block;font-size:15px;color:#4b4c4e}
summary{min-height:46px;padding:10px 0;font-weight:600}.av{background:#17181a;color:#ffb62c;border-radius:10px;padding:10px 12px;margin:10px 0;font-weight:600}
.b{position:fixed;left:10px;right:10px;bottom:10px;z-index:2147483647;background:#17181a;color:#fff;border:3px solid #ffb62c;border-radius:14px;padding:12px 14px;font:17px/1.4 system-ui,sans-serif;max-height:70vh;overflow:auto}
.b button{margin:8px 8px 0 0}.b.c{left:auto;padding:0;border:0;background:none}.b.c button{margin:0;background:#ffb62c;border-color:#17181a}
</style><div id="o"></div>`;
  const O = R.getElementById('o');
  D.documentElement.append(cx);
  // A página do shopping não recebe o que é digitado aqui.
  for (const t of ['keydown', 'keypress', 'keyup', 'input', 'change', 'focusin', 'paste']) cx.addEventListener(t, e => e.stopPropagation());

  let C = le('cadastros', null), d = le('rascunho', null) || novo(), form = false;
  function novo() { return { m: '', p: [], d1: '', h1: '', d2: '', h2: '', desc: '' }; }
  const mod = () => C?.models.find(x => x.id === d.m);
  const sel = () => C.people.filter(x => d.p.includes(x.id));
  const guarda = () => poe('rascunho', d);
  const iso = x => x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0');
  const dia = (s, k) => { const [a, b, c] = s.split('-').map(Number); return new Date(a, b - 1, c + k); };
  const br = s => s ? s.split('-').reverse().join('/') : '';
  const FER = ['01-01', '04-21', '05-01', '09-07', '10-12', '11-02', '11-15', '11-20', '12-25'];
  const fimAuto = () => { if (d.d1 && d.h1 && d.h2) d.d2 = d.h2 <= d.h1 ? iso(dia(d.d1, 1)) : d.d1; };
  function falta() {
    const f = [];
    if (!mod()) f.push('o serviço'); if (!sel().length) f.push('quem vai entrar'); if (!d.d1 || !d.h1) f.push('o início');
    if (!d.d2 || !d.h2) f.push('o término'); if (!d.desc.trim()) f.push('a descrição'); return f;
  }
  function avisos() {
    const a = [];
    if (d.d1) {
      let q = dia(d.d1, -1); while (q.getDay() % 6 === 0 || FER.includes(iso(q).slice(5))) q.setDate(q.getDate() - 1);
      q.setHours(17, 0, 0, 0);
      a.push(new Date() > q ? 'O prazo normal era ' + br(iso(q)) + ' às 17h. O shopping pode recusar.' : 'Envie até ' + br(iso(q)) + ' às 17h.');
    }
    if (d.d1 && d.d2 && d.d2 + d.h2 <= d.d1 + d.h1) a.push('O término está antes do início.');
    if (/dedetiza/i.test(mod()?.servico || '') && d.h1 && (d.h1 < '22:00' || d.h1 > '23:30')) a.push('Dedetização só pode começar entre 22:00 e 23:30.');
    return a;
  }

  // ---------- Telas ----------
  const tela = (titulo, h) => { O.innerHTML = `<div class="t"><header><span>${titulo}</span><button data-a="fecha">Fechar</button></header><main>${h}</main></div>`; };
  const barra = (h, c) => { O.innerHTML = `<div class="b ${c || ''}" role="status">${h}</div>`; };
  const botao = () => barra('<button data-a="abre">Ordem de serviço</button>', 'c');
  function importa(erro) {
    tela('Ordem de serviço', `<h2>Trazer os cadastros</h2>${erro ? `<div class="av">${esc(erro)}</div>` : ''}<p>Só uma vez. Na sua página Ordens de serviço, aba Loja, toque em <b>Copiar cadastros</b>. Depois cole aqui.</p>
<label class="f">Cole aqui<textarea id="cola" rows="4"></textarea></label><button class="g" data-a="importa">Guardar neste celular</button>`);
  }
  const pes = p => `<label class="p"><input type="checkbox" data-p="${esc(p.id)}" ${d.p.includes(p.id) ? 'checked' : ''}><span><b>${esc(p.nome)}</b><small>${esc(p.empresa)}</small></span></label>`;
  const inp = (id, l, t, v) => `<label class="f">${l}<input id="${id}" type="${t}" value="${esc(v)}" autocomplete="off"></label>`;
  function questionario() {
    if (!C) return importa();
    const m = mod(), a = m ? C.people.filter(p => (p.modelos || []).includes(m.id)) : [], b = C.people.filter(p => !a.includes(p));
    tela('Ordem de serviço', `<h2>Qual serviço?</h2><div class="s">${C.models.filter(x => !x.oculto && x.servico).map(x => `<button data-m="${esc(x.id)}" class="${x.id === d.m ? 'on' : ''}" aria-pressed="${x.id === d.m}">${x.id === d.m ? '✓ ' : ''}${esc(x.nome)}</button>`).join('')}</div>
<div ${m ? '' : 'hidden'}><h2>Quem vai entrar?</h2>${a.map(pes).join('')}
<details ${!a.length || b.some(p => d.p.includes(p.id)) ? 'open' : ''}><summary>Outras pessoas (${b.length})</summary>${b.map(pes).join('')}</details>
${form ? `${inp('n1', 'Nome completo', 'text', '')}${inp('n2', 'Documento (RG ou CPF)', 'text', '')}${inp('n3', 'Empresa', 'text', '')}<div class="r"><button data-a="salvaP">Salvar pessoa</button><button data-a="semP">Cancelar</button></div>` : '<p><button data-a="maisP">+ Pessoa nova</button></p>'}
<h2>Quando?</h2><div class="d">${inp('d1', 'Início', 'date', d.d1)}${inp('h1', 'Hora', 'time', d.h1)}${inp('d2', 'Término', 'date', d.d2)}${inp('h2', 'Hora', 'time', d.h2)}</div>
<label class="f">Descrição<textarea id="desc" rows="3" maxlength="400">${esc(d.desc)}</textarea></label>
<div id="fim"></div></div><p style="margin-top:28px"><button data-a="reimporta">Trazer cadastros de novo</button></p>`);
    fim();
  }
  function fim() {
    const o = R.getElementById('fim'); if (!o) return; const f = falta();
    o.innerHTML = avisos().map(x => `<div class="av">${esc(x)}</div>`).join('') + (f.length ? `<p><b>Falta:</b> ${esc(f.join(', '))}.</p>` : `<button class="g" data-a="vai">Preencher na intranet</button>`);
  }
  const pronta = () => barra('<b>OS pronta.</b> Agora faça o login. O resto eu preencho.<br><button data-a="abre">Mudar a OS</button><button data-a="desiste">Desistir</button>');

  async function vai() {
    const m = mod();
    poe('pendente', { t: Date.now(), s: m.servico, d1: br(d.d1), h1: d.h1, d2: br(d.d2), h2: d.h2, p: sel().map(p => [p.nome, p.doc, p.empresa]), d: d.desc.trim(), r: C.loja?.solicitante || '' });
    if (!naLogin()) { location.href = urlOS(); return; }
    // O login anterior ainda vale? Então pula direto para a tela.
    barra('Abrindo...');
    try { const r = await fetch(urlOS(), { credentials: 'same-origin' }); if (r.ok && (await r.text()).includes('formPessoas')) { location.href = urlOS(); return; } } catch { /* segue para o login */ }
    pronta();
  }

  // ---------- Preenchimento da tela Criar OS (mesma lógica do favorito "preencher") ----------
  const q = i => D.getElementById(i), A = 'datainicio', B = 'horainicio', F = 'datafim', E = 'horafim', X = 'A intranet não respondeu.';
  const ate = async (f, m) => { for (let i = 0; i < 80; i++) { if (f()) return; await S(250); } throw Error(m); };
  const op = (s, h) => [...s.options].find(o => o.value.trim() === h || o.text.trim() === h);
  async function faz(o) {
    const av = [];
    await ate(() => q('formPessoas') && q(A) && W.jQuery && W.tipoServico, 'A tela Criar OS não abriu por completo.');
    const J = W.jQuery;
    const r = [...D.querySelectorAll('input[name=idservicox]')].find(e => n(e.parentElement.innerText) === n(o.s));
    if (!r) throw Error('Não achei o serviço ' + o.s + ' na lista da intranet.');
    W.idservico = ''; q('dataminima').value = ''; r.click();
    await ate(() => q('idservico').value && q('dataminima').value, X);
    try {
      q(B).innerHTML = ''; J('#' + A).val(o.d1); W.f_dataInicioInput();
      await ate(() => q(B).options.length > 1, X);
      if (q(A).value !== o.d1) av.push('O início mudou para ' + q(A).value + '.');
      const a = op(q(B), o.h1); if (!a) throw Error('Início ' + o.h1 + ' não disponível.');
      q(B).value = a.value; W.f_horaInicioInput();
      await S(1100); await ate(() => q('divBlockDataFim').style.display === 'none' && !J.active, X);
      q(E).innerHTML = ''; J('#' + F).val(o.d2); W.v_datafim = ''; W.f_dataFimInput();
      await ate(() => q(E).options.length > 1 && !J.active, X);
      if (q(F).value !== o.d2) av.push('O término mudou para ' + q(F).value + '.');
      const b = op(q(E), o.h2); if (!b) throw Error('Término ' + o.h2 + ' não disponível.');
      q(E).value = b.value;
    } catch (e) { av.push(e.message + ' Ponha data e hora à mão.'); }
    const L = () => [...D.querySelectorAll('tr[id^=tdExibirPessoa]')].map(e => n(e.cells[0].textContent)), Q = () => +(q('qntd_os_pessoas')?.value || 0);
    for (const x of o.p) {
      if (L().includes(n(x[0]))) continue;
      const k = Q(); q('nome').value = x[0]; q('rg').value = x[1]; q('empresa').value = x[2];
      J('#formPessoas').submit();
      try { await ate(() => Q() > k, ''); } catch { av.push('Inclua à mão: ' + x[0]); }
    }
    if (L().some(y => !o.p.some(x => n(x[0]) === y))) av.push('Há outra pessoa na lista. Exclua quem não vai.');
    const v = (i, x) => { if (!q(i)) return av.push('Falta o campo ' + i + '.'); q(i).value = x; q(i).dispatchEvent(new Event('input', { bubbles: true })); J('#' + i).trigger('keyup'); };
    v('descricao', o.d.slice(0, 400)); if (o.r) v('solicitante', o.r);
    r.scrollIntoView({ block: 'center' });
    return av;
  }
  async function preenche(o) {
    GM_deleteValue('pendente');            // uma vez só: recarregar a tela não preenche de novo
    barra('<b>Preenchendo a OS...</b> Espere um pouco.');
    let a; try { a = await faz(o); } catch (e) { a = [e.message]; }
    barra(`<b>${a.length ? 'Atenção: falta conferir' : '✓ Preenchido. Nada foi enviado.'}</b>${a.map(x => `<div>⚠ ${esc(x)}</div>`).join('')}<div>Confira e toque em Processar solicitação.</div><button data-a="fecha">Ok</button><button data-a="abre">Refazer</button>`);
  }

  // ---------- Toques ----------
  const acoes = {
    fecha: botao, abre: questionario, vai,
    desiste() { GM_deleteValue('pendente'); botao(); },
    reimporta: () => importa(),
    importa() {
      let j; try { j = JSON.parse(R.getElementById('cola').value.trim().replace(/^MEUCREPE-OS1\s*/, '')); } catch { /* texto errado */ }
      if (!Array.isArray(j?.people) || !Array.isArray(j?.models) || !j.people.length || !j.models.length) return importa('Isso não são os cadastros. Copie de novo na sua página.');
      C = j; poe('cadastros', C); d = novo(); guarda(); questionario();
    },
    maisP() { form = true; questionario(); R.getElementById('n1').focus(); }, semP() { form = false; questionario(); },
    salvaP() {
      const [nome, doc, empresa] = ['n1', 'n2', 'n3'].map(i => R.getElementById(i).value.trim());
      if (!nome || !doc || !empresa) { R.getElementById(!nome ? 'n1' : !doc ? 'n2' : 'n3').focus(); return; }
      const p = { id: 'x' + Date.now().toString(36), nome, doc, empresa, modelos: [d.m] };
      C.people.push(p); poe('cadastros', C); d.p.push(p.id); form = false; guarda(); questionario();
    },
  };
  R.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.m) {
      const ant = mod(), m = C.models.find(x => x.id === b.dataset.m); d.m = m.id;
      if (!d.desc.trim() || d.desc === ant?.desc) d.desc = m.desc || ''; d.h1 = m.ini || ''; d.h2 = m.fim || '';
      if (!d.d1 || d.d1 < iso(new Date())) { d.d1 = d.d2 = ''; } fimAuto();
      const meus = C.people.filter(p => (p.modelos || []).includes(m.id)); d.p = meus.length === 1 ? [meus[0].id] : [];
      guarda(); questionario();
    } else acoes[b.dataset.a]?.();
  });
  R.addEventListener('input', e => {
    const i = e.target;
    if (i.dataset.p) d.p = i.checked ? [...d.p, i.dataset.p] : d.p.filter(x => x !== i.dataset.p);
    else if (i.id in d) { d[i.id] = i.value; if (/^(d1|h1|h2)$/.test(i.id)) { fimAuto(); R.getElementById('d2').value = d.d2; } }
    else return;
    guarda(); fim();
  });

  // ---------- Ao abrir cada página da intranet ----------
  let pend = le('pendente', null);
  if (pend && Date.now() - pend.t > VALE) { GM_deleteValue('pendente'); pend = null; }
  if (naLogin()) pend ? pronta() : questionario();
  else if (!pend) botao();
  else if (naOS()) preenche(pend);
  else if ((pend.ida = (pend.ida || 0) + 1) > 3) { barra('<b>Não consegui abrir Criar OS.</b> Abra pelo menu Ordem de Serviço que eu preencho.'); }
  else { poe('pendente', pend); location.href = urlOS(); }   // acabou de entrar: vai direto para Criar OS (no máximo 3 tentativas)
})();
