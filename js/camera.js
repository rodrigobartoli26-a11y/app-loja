// Câmera dentro do app, com o botão Galeria ao lado do disparo (Rodrigo, 27/12). Vale para todo <input type="file" capture>, também os criados depois:
// a foto entra no próprio campo e o evento change segue igual, então a leitura, os ajustes e o envio não mudam em nada.
// No campo: data-varias = a galeria deixa escolher várias; data-sem-galeria = só foto tirada na hora.
// data-so-aqui (checklists, Rodrigo 01/01/2027) = só a câmera daqui: nunca oferece a do celular nem a galeria; a foto vale em qualquer tamanho.
// A foto daqui precisa ser tão grande quanto a da câmera do celular, senão a leitura piora: sem isso, sem permissão ou com erro, oferece a do celular.
(function () {
  const CAMPO = 'input[type=file][capture]', LEITURA = 2600; // o maior tamanho que o app usa para ler (2ª leitura da nota, recebimento.js)
  const cria = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; return e; };
  const botao = (cls, html, fn) => { const b = cria('button', cls, html); b.type = 'button'; b.onclick = fn; return b; };
  let campo = null, achar = null, fluxo = null, foto = null, url = '', vez = 0, nativa = false, fraca = false, naPilha = false;

  const cx = cria('div', 'camera'); cx.hidden = true; cx.setAttribute('role', 'dialog'); cx.setAttribute('aria-modal', 'true'); cx.setAttribute('aria-label', 'Tirar foto');
  const video = cria('video'); video.muted = video.playsInline = true; video.setAttribute('playsinline', '');
  const previa = cria('img'); previa.alt = 'A foto tirada';
  const recado = cria('p', 'cam-recado'); recado.setAttribute('role', 'status');
  const visor = cria('div', 'cam-visor'); visor.append(video, previa, recado);
  const topo = cria('div', 'cam-topo'); topo.append(botao('cam-lado', icone('fechar') + '<span>Fechar</span>', () => fechar()));
  const galeria = botao('cam-lado', icone('imagem') + '<span>Galeria</span>', () => arquivos.click());
  const disparo = botao('cam-tirar', '', tirar); disparo.setAttribute('aria-label', 'Tirar a foto');
  const luz = botao('cam-lado', icone('luz') + '<span>Luz</span>', acender);
  const vazio = cria('span'), pe = cria('div', 'cam-pe'); pe.append(galeria, disparo, luz, vazio);
  const conferir = cria('div', 'cam-conferir'); conferir.append(botao('btn-acao', 'Tirar outra', () => ligar()), botao('btn-acao forte', '✓ Usar esta foto', () => entregar([foto])));
  const outra = cria('div', 'cam-conferir'), galeria2 = botao('btn-acao', '🖼 Galeria', () => arquivos.click()); const celular = botao('btn-acao forte', '📷 Câmera do celular', doCelular), denovo = botao('btn-acao forte', '↻ Tentar de novo', () => ligar()); outra.append(galeria2, celular, denovo);
  const arquivos = cria('input'); arquivos.type = 'file'; arquivos.accept = 'image/*'; arquivos.hidden = true;
  arquivos.onchange = () => { const l = [...arquivos.files]; arquivos.value = ''; if (l.length) entregar(l); };
  cx.append(topo, visor, pe, conferir, outra, arquivos); document.body.appendChild(cx);

  // modo: abrindo, pronta, tirando, conferir (foto tirada) ou outra (a câmera daqui não serve)
  const soAqui = () => !!campo && 'soAqui' in campo.dataset;
  const NAO_ABRIU = 'Não consegui abrir a câmera. Libere a câmera para o app e tente de novo.';
  function mostrar(modo, txt) {
    if (modo === 'outra' && soAqui()) txt = NAO_ABRIU;
    celular.hidden = soAqui(); denovo.hidden = !soAqui();
    const podeGaleria = !!campo && !('semGaleria' in campo.dataset);
    recado.textContent = txt || ''; recado.hidden = !txt;
    video.hidden = !['pronta', 'tirando'].includes(modo); previa.hidden = modo !== 'conferir';
    pe.hidden = ['conferir', 'outra'].includes(modo); conferir.hidden = modo !== 'conferir'; outra.hidden = modo !== 'outra';
    disparo.disabled = modo !== 'pronta'; galeria.style.visibility = podeGaleria ? '' : 'hidden'; galeria2.hidden = !podeGaleria;
    const c = fluxo && fluxo.getVideoTracks()[0], temLuz = !!(c && c.getCapabilities && c.getCapabilities().torch); luz.hidden = !temLuz; vazio.hidden = temLuz;
  }
  function desligar() { vez++; if (fluxo) fluxo.getTracks().forEach(t => t.stop()); fluxo = null; video.srcObject = null; luz.setAttribute('aria-pressed', 'false'); }
  function soltarFoto() { if (url) URL.revokeObjectURL(url); url = ''; foto = null; previa.removeAttribute('src'); }

  const pedir = quem => navigator.mediaDevices.getUserMedia({ audio: false, video: Object.assign({ width: { ideal: 1920 }, height: { ideal: 1440 } }, quem) });
  async function ligar() {
    desligar(); soltarFoto(); if (fraca && !soAqui()) return mostrar('outra', 'Escolha de onde vem a foto.');
    const meu = vez; mostrar('abrindo', 'Abrindo a câmera…');
    const espera = setTimeout(() => { if (meu === vez) { desligar(); mostrar('outra', 'A câmera está demorando para abrir. Use a do celular.'); } }, 12000);
    let f = null;
    try {
      f = await pedir({ facingMode: { ideal: 'environment' } });
      // Celular com várias lentes: às vezes vem a grande-angular, que não foca de perto. A principal é a "camera2 0".
      const c = f.getVideoTracks()[0], boa = /^camera2? \d+, facing back/.test(c.label) && !/^camera2? 0,/.test(c.label) && (await navigator.mediaDevices.enumerateDevices()).find(d => d.kind === 'videoinput' && /^camera2? 0, facing back/.test(d.label));
      if (boa && meu === vez) { f.getTracks().forEach(t => t.stop()); f = await pedir({ deviceId: { exact: boa.deviceId } }); }
      if (meu !== vez) return f.getTracks().forEach(t => t.stop());
      fluxo = f; const t = f.getVideoTracks()[0], pode = t.getCapabilities ? t.getCapabilities() : {};
      const tam = window.ImageCapture && !soAqui() ? await new ImageCapture(t).getPhotoCapabilities().catch(() => null) : null;
      if (meu !== vez) return;
      if (!soAqui() && (!tam || !tam.imageWidth || Math.max(tam.imageWidth.max, tam.imageHeight.max) < LEITURA)) { fraca = true; desligar(); return mostrar('outra', 'Escolha de onde vem a foto.'); }
      if ((pode.focusMode || []).includes('continuous')) await t.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }).catch(() => {});
      if (meu !== vez) return;
      if (tam) t.tamanho = { imageWidth: tam.imageWidth.max, imageHeight: tam.imageHeight.max };
      t.onended = () => { if (fluxo === f) { desligar(); mostrar('outra', 'A câmera parou. Use a do celular.'); } };
      video.srcObject = f; await video.play().catch(() => {}); if (meu === vez) mostrar('pronta');
    } catch (e) {
      if (f) f.getTracks().forEach(t => t.stop()); if (meu !== vez) return;
      desligar(); mostrar('outra', e.name === 'NotAllowedError' ? 'O app está sem permissão para usar a câmera. Use a do celular.' : 'Não consegui abrir a câmera aqui. Use a do celular.');
    } finally { clearTimeout(espera); }
  }
  const medir = b => new Promise((ok, erro) => { const i = new Image(), u = URL.createObjectURL(b); i.onload = () => { ok(Math.max(i.width, i.height)); URL.revokeObjectURL(u); }; i.onerror = () => { erro(new Error('foto não abriu')); URL.revokeObjectURL(u); }; i.src = u; });
  async function tirar() {
    const t = fluxo && fluxo.getVideoTracks()[0], meu = vez; if (!t) return; mostrar('tirando', 'Tirando a foto. Segure firme.');
    try {
      if (soAqui()) { // o quadro que está na tela: funciona em qualquer celular
        const c = cria('canvas'); c.width = video.videoWidth; c.height = video.videoHeight; c.getContext('2d').drawImage(video, 0, 0);
        const q = await new Promise(ok => c.toBlob(ok, 'image/jpeg', 0.9)); if (meu !== vez) return; if (!q) throw new Error('sem foto');
        desligar(); foto = new File([q], 'foto-' + Date.now() + '.jpg', { type: 'image/jpeg' }); url = previa.src = URL.createObjectURL(foto); return mostrar('conferir');
      }
      const b = await Promise.race([new ImageCapture(t).takePhoto(t.tamanho), new Promise((ok, erro) => setTimeout(() => erro(new Error('demorou')), 10000))]), lado = await medir(b); if (meu !== vez) return;
      if (lado < LEITURA) { fraca = true; throw new Error('foto pequena'); }
      desligar(); foto = new File([b], 'foto-' + Date.now() + '.jpg', { type: b.type || 'image/jpeg' }); url = previa.src = URL.createObjectURL(foto); mostrar('conferir');
    } catch (e) { if (meu !== vez) return; desligar(); mostrar('outra', 'A foto não ficou boa para ler. Tire com a câmera do celular.'); }
  }
  async function acender() {
    const t = fluxo && fluxo.getVideoTracks()[0], v = luz.getAttribute('aria-pressed') !== 'true'; if (!t) return;
    try { await t.applyConstraints({ advanced: [{ torch: v }] }); luz.setAttribute('aria-pressed', String(v)); } catch (e) { /* sem luz: segue sem ela */ }
  }

  // A tela pode ser redesenhada por trás enquanto a câmera está aberta: guarda como achar o campo de novo.
  function caminho(c) {
    if (c.id) return () => document.getElementById(c.id);
    const p = c.closest('[data-comp],[data-lote],[data-rec]'); if (!p) return () => null;
    const k = ['comp', 'lote', 'rec'].find(x => x in p.dataset), v = p.dataset[k];
    return () => { const q = [...document.querySelectorAll('[data-' + k + ']')].find(x => x.dataset[k] === v && x.querySelector(CAMPO)); return q && q.querySelector(CAMPO); };
  }
  const vivo = () => campo.isConnected ? campo : achar();
  function entregar(l) {
    const c = vivo(), d = new DataTransfer(); (c && 'varias' in c.dataset ? l : l.slice(0, 1)).forEach(f => d.items.add(f)); fechar();
    if (!c) return App.toast('⚠ A tela mudou. Tire a foto de novo.');
    c.files = d.files; c.dispatchEvent(new Event('change', { bubbles: true }));
  }
  function doCelular() { const c = vivo(); if (c) { nativa = true; c.click(); nativa = false; } fechar(); }
  function abrir(c) {
    if (campo || c.disabled) return; campo = c; achar = caminho(c); arquivos.multiple = 'varias' in c.dataset;
    cx.hidden = false; document.documentElement.classList.add('com-camera'); history.pushState({ camera: 1 }, ''); naPilha = true; // o Voltar do celular fecha só a câmera
    ligar(); disparo.focus({ preventScroll: true });
  }
  function fechar() {
    if (!campo) return; campo = null; desligar(); soltarFoto(); cx.hidden = true; document.documentElement.classList.remove('com-camera');
    if (naPilha) { naPilha = false; if ((history.state || {}).camera) history.back(); }
  }
  document.addEventListener('click', e => { if (nativa || !e.target.matches || !e.target.matches(CAMPO)) return; e.preventDefault(); if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) return abrir(e.target); if ('soAqui' in e.target.dataset) return App.toast('⚠ Este celular não deixa o app usar a câmera.'); nativa = true; e.target.click(); nativa = false; }, true);
  window.addEventListener('popstate', () => { if (campo) { naPilha = false; fechar(); } });
  document.addEventListener('keydown', e => { if (campo && e.key === 'Escape') fechar(); });
  document.addEventListener('tela', () => { if (campo) { naPilha = false; fechar(); } });
  // Saiu do app ou foi à galeria: solta a câmera; voltou sem escolher: liga de novo.
  document.addEventListener('visibilitychange', () => { if (!campo) return; if (document.hidden) { if (fluxo) { desligar(); mostrar('abrindo'); cx.dataset.volta = '1'; } } else if (cx.dataset.volta) { delete cx.dataset.volta; ligar(); } });
  window.Camera = { aberta: () => !!campo };
})();
