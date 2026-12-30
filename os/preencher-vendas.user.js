// ==UserScript==
// @name         Vendas do shopping
// @namespace    app-loja
// @version      1.0.1
// @description  Preenche vendas e tickets da semana com a aba Shopping da planilha. Nunca envia.
// @match        https://vendasweb.sacavalcante.com.br/*
// @grant        GM_xmlhttpRequest
// @grant        unsafeWindow
// @connect      docs.google.com
// @connect      googleusercontent.com
// @noframes
// @run-at       document-end
// @downloadURL  https://rodrigobartoli26-a11y.github.io/app-loja/os/preencher-vendas.user.js
// @updateURL    https://rodrigobartoli26-a11y.github.io/app-loja/os/preencher-vendas.user.js
// ==/UserScript==
// Lê a planilha com a conta Google já aberta no navegador: sem senha e sem chave aqui. A planilha só abre para quem tem acesso.
// Só escreve em campo vazio. Não toca no login, no código de segurança, no disquete nem em "Enviar".
(() => {
  'use strict';
  const W = unsafeWindow, D = document;
  const PLAN = 'https://docs.google.com/spreadsheets/d/1Ui7kbS8aNVQDwkAy8V61WlotzT_YbaBAKirG1Pg976o/';
  const CSV = PLAN + 'gviz/tq?tqx=out:csv&gid=777106&headers=1&range=A3:E1000', ABA = PLAN + 'edit#gid=777106';
  const MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const num = s => { s = String(s || '').trim(); if (!/^\d{1,3}(\.\d{3})*(,\d+)?$|^\d+(,\d+)?$/.test(s)) return null; return Number(s.replace(/\./g, '').replace(',', '.')); };
  const reais = v => v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  const cx = D.createElement('div'); cx.id = 'mc-vendas'; const R = cx.attachShadow({ mode: 'open' });
  R.innerHTML = `<style>:host{all:initial}[hidden]{display:none!important}
.b{position:fixed;right:20px;bottom:20px;width:380px;max-width:calc(100vw - 40px);max-height:70vh;overflow:auto;z-index:2147483647;background:#17181a;color:#fff;border:3px solid #ffb62c;border-radius:14px;padding:14px 16px;font:17px/1.45 system-ui,sans-serif}
b{display:block;font-size:19px}div div{margin-top:6px}a{color:#ffb62c}button{margin:12px 8px 0 0;min-height:42px;border-radius:10px;border:2px solid #ffb62c;background:#ffb62c;color:#17181a;font:700 16px system-ui,sans-serif;padding:6px 14px;cursor:pointer}</style><div class="b" role="status" hidden></div>`;
  const B = R.querySelector('.b'); D.documentElement.append(cx);
  const mostra = (titulo, linhas, link) => {
    B.hidden = false;
    B.innerHTML = `<b>${esc(titulo)}</b>${linhas.map(x => `<div>${esc(x)}</div>`).join('')}${link ? `<div><a href="${ABA}" target="_blank" rel="noopener">Abrir a planilha</a></div>` : ''}<button>Preencher vendas</button>`;
    B.querySelector('button').onclick = () => preenche();
  };

  // Lê a aba Shopping: { 'dd/mm/aaaa': { v, t } }
  function planilha() {
    return new Promise((ok, no) => GM_xmlhttpRequest({
      method: 'GET', url: CSV + '&_=' + Date.now(), timeout: 20000,
      onload: r => {
        const L = String(r.responseText || '').split(/\r?\n/).map(l => [...l.matchAll(/"((?:[^"]|"")*)"/g)].map(m => m[1]));
        if (r.status !== 200 || !/^Dia/.test(L[0]?.[0] || '')) return no(Error('Entre na sua conta Google neste navegador, abra a planilha e tente de novo.'));
        const M = {}; for (const c of L.slice(1)) if (/^\d\d\/\d\d\/\d{4}$/.test(c[0])) M[c[0]] = { v: num(c[4]), t: num(c[3]) };
        ok(M);
      },
      onerror: () => no(Error('Não consegui ler a planilha. Confira a internet.')), ontimeout: () => no(Error('A planilha demorou a responder. Tente de novo.')),
    }));
  }
  const campos = () => [...D.querySelectorAll('input[id^=vda01]')].filter(e => /^vda01\d\d$/.test(e.id));
  function mesAno() {
    const t = [...D.querySelectorAll('td,div,span,p,h1,h2,h3')].map(e => e.children.length ? '' : e.textContent.trim()).find(x => /^[A-Za-zç]{3}-\d{4}$/.test(x)) || (D.body.innerText.match(/\b[A-Z][a-z]{2}-\d{4}\b/) || [])[0];
    const i = t ? MES.indexOf(t.slice(0, 3).toLowerCase()) : -1; return i < 0 ? null : String(i + 1).padStart(2, '0') + '/' + t.slice(4);
  }
  const atual = id => { const h = D.getElementById('hidden_' + id), x = h ? h.value : ''; return x === '' ? null : Number(x); };
  function escreve(id, v) {
    const e = D.getElementById(id); e.focus(); e.value = id.startsWith('vda') ? v.toFixed(2).replace('.', ',') : String(v);
    for (const t of ['input', 'change']) e.dispatchEvent(new W.Event(t, { bubbles: true }));
    e.blur(); return atual(id) === v;
  }
  let ocupado = false;
  async function preenche() {
    if (ocupado) return; ocupado = true;
    try {
      const mm = mesAno(); if (!campos().length || !mm) return mostra('Abra Informar Vendas', ['Não achei os campos da semana nesta tela.']);
      mostra('Lendo a planilha...', []);
      const M = await planilha(), postos = [], falta = [], dif = [], erro = [];
      for (const c of campos()) {
        const dd = c.id.slice(-2), d = M[dd + '/' + mm] || {}, f = [], p = [];
        for (const [id, v, nome, txt] of [[c.id, d.v, 'vendas', x => 'R$ ' + reais(x)], ['tic01' + dd, d.t, 'tickets', x => x + ' tickets']]) {
          if (!D.getElementById(id)) continue; const a = atual(id);
          if (a !== null) { if (v != null && Math.abs(a - v) > 0.004) dif.push(`Dia ${dd}: no site está ${txt(a)}, na planilha ${txt(v)}. Não mexi.`); }
          else if (v == null) f.push(nome); else if (escreve(id, v)) p.push(txt(v)); else erro.push(`Dia ${dd}: digite ${nome} à mão.`);
        }
        if (p.length) postos.push(`✓ Dia ${dd}: ${p.join(', ')}`); if (f.length) falta.push(`Dia ${dd}: falta ${f.join(' e ')} na planilha.`);
      }
      const av = [...falta, ...dif, ...erro].map(x => '⚠ ' + x);
      mostra(av.length ? 'Atenção: falta conferir' : postos.length ? 'Semana preenchida' : 'Nada para preencher', [...postos, ...av, postos.length ? 'Nada foi enviado. Confira e clique em Enviar.' : ''].filter(Boolean), av.length);
    } catch (e) { mostra('Não preenchi', [e.message], true); } finally { ocupado = false; }
  }
  // Fora da tela de vendas o quadro também aparece, para dar para ver que está ligado.
  const logado = () => !D.querySelector('input[type=password]');
  function espera() {
    B.hidden = false;
    B.innerHTML = logado() ? '<b>Vendas do shopping</b><div>Para preencher a semana, abra Informar Vendas.</div><button>Abrir Informar Vendas</button>' : '<b>Vendas do shopping</b><div>Faça o login. Depois eu preencho a semana.</div>';
    const b = B.querySelector('button'); if (b) b.onclick = () => { location.href = location.origin + '/?FillGIS'; };
  }
  // O site troca de semana sem recarregar: preenche sozinho uma vez a cada tabela nova.
  let vista = null;
  const olha = () => {
    if (ocupado || D.readyState !== 'complete') return;
    const t = campos()[0] || null;
    if (t && t !== vista) { vista = t; preenche(); } else if (!t && vista !== 'fora') { vista = 'fora'; espera(); }
  };
  setInterval(olha, 1000);
})();
