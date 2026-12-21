// Tela Descarte (manual 6.5): item → peso → motivo → foto → Enviar. Grava quem fez.
(function () {
  const $ = id => document.getElementById(id);
  let motivo = '', fotoBase64 = '';

  $('dMotivos').innerHTML = CONFIG.MOTIVOS_DESCARTE
    .map(m => '<button type="button" class="opcao" aria-pressed="false">' + m + '</button>').join('');
  $('dMotivos').addEventListener('click', e => {
    const b = e.target.closest('.opcao'); if (!b) return;
    $('dMotivos').querySelectorAll('.opcao').forEach(x => x.setAttribute('aria-pressed', 'false'));
    b.setAttribute('aria-pressed', 'true'); motivo = b.textContent;
    $('dMotivoOutro').hidden = motivo !== 'Outro';
  });

  const lerPeso = () => Number(String($('dPeso').value).replace(',', '.'));
  const mostrarPeso = n => $('dPeso').value = n.toFixed(3).replace('.', ',');
  document.querySelectorAll('.btn-passo').forEach(b => b.onclick = () => {
    mostrarPeso(Math.max(0, (lerPeso() || 0) + Number(b.dataset.passo)));
  });

  // Foto reduzida (lado maior 1280 px, JPEG) para caber na fila do celular e enviar rápido.
  $('dFoto').addEventListener('change', () => {
    const f = $('dFoto').files[0]; if (!f) return;
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, 1280 / Math.max(img.width, img.height));
      const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      fotoBase64 = c.toDataURL('image/jpeg', 0.72);
      $('dPrevia').src = fotoBase64; $('dPrevia').hidden = false;
      URL.revokeObjectURL(img.src);
    };
    img.src = URL.createObjectURL(f);
  });

  function erro(msg) { $('dErro').textContent = msg; $('dErro').hidden = !msg; if (msg) $('dErro').scrollIntoView({ block: 'center' }); }

  $('formDescarte').addEventListener('submit', async e => {
    e.preventDefault();
    const item = $('dItem').value.trim(), peso = lerPeso();
    const motivoFinal = motivo === 'Outro' ? 'Outro: ' + $('dMotivoOutro').value.trim() : motivo;
    if (!item) return erro('Falta o item.');
    if (!(peso > 0)) return erro('Falta o peso (em kg, ex.: 0,350).');
    if (!motivo || (motivo === 'Outro' && !$('dMotivoOutro').value.trim())) return erro('Falta o motivo.');
    if (!fotoBase64) return erro('Falta a foto.');
    erro('');
    await Fila.adicionar('descarte', {
      quem: App.usuario(), item, pesoKg: peso, motivo: motivoFinal, foto: fotoBase64, quando: new Date().toISOString()
    });
    App.toast(navigator.onLine ? '✓ Descarte registrado.' : '✓ Guardado no celular. Vai sozinho quando voltar a internet.');
    limpar(); location.hash = '#inicio';
  });

  function limpar() {
    $('formDescarte').reset(); motivo = ''; fotoBase64 = '';
    $('dPrevia').hidden = true; $('dMotivoOutro').hidden = true; erro('');
    $('dMotivos').querySelectorAll('.opcao').forEach(x => x.setAttribute('aria-pressed', 'false'));
  }

  document.addEventListener('tela', async ev => {
    if (ev.detail !== 'descarte') return;
    const itens = await App.carregarItens();
    $('listaItens').innerHTML = itens.map(i => '<option value="' + String(i).replace(/"/g, '&quot;') + '">').join('');
  });
})();
