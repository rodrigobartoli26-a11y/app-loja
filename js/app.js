// Navegação, usuário no topo, ajuda ❓ e instalação offline.
(function () {
  const $ = id => document.getElementById(id);

  // ---------- Ajuda ❓ (3 a 5 passos por tela, funciona sem internet) ----------
  const AJUDA = {
    inicio: { t: 'Tela inicial', p: ['Toque no botão da tarefa que vai fazer.', 'Seu nome aparece no topo. Se não for você, toque em "Trocar".', 'Faixa preta no topo = registros guardados esperando internet. Eles vão sozinhos.'] },
    quem: { t: 'Quem está usando?', p: ['Escolha seu nome na lista.', 'Toque em Entrar.', 'Tudo o que você registrar fica com o seu nome.'] },
    hortifruti: { t: 'Hortifruti e Massas', p: ['Escolha Hortifruti ou Massas no alto.', 'Hortifruti: conte e coloque em "Tem agora". O app sugere quanto pedir; dá para mudar com − e +.', 'Massas: coloque quantos discos rodou hoje e quantos tem na geladeira.', 'Toque em Enviar. O pedido do hortifruti vai para o Rodrigo conferir antes do fornecedor.', 'Gestão: em "Aguardando envio", toque em Enviar…, escolha o WhatsApp (pode ser o do 2º número) e o contato do fornecedor.'] },
    recebimento: { t: 'Recebimento', p: ['Primeiro diga se veio com nota ou sem nota.', 'Com nota: tire a foto da frente da nota (ou escolha da galeria). Com internet, o app lê e já preenche fornecedor, valor e vencimento. Confira.', 'Sem nota: escolha o fornecedor e coloque quanto chegou de cada item. Foto da mercadoria só se ajudar (avaria, item diferente).', 'Toque em Registrar. Vira entrada no estoque.'] },
    checklists: { t: 'Checklists', p: ['Escolha no alto: Abertura, Fechamento ou Limpeza do dia.', 'Toque em cada item quando terminar (fica ✓ amarelo).', 'Itens com 📷 precisam de foto.', 'Pode fechar o app no meio: o que marcou fica guardado.', 'No fim, toque em Concluir. Se faltou algo, escreva o motivo.'] },
    deposito: { t: 'Buscar no depósito', p: ['Toque em "+ Nova lista". Os itens ficam separados por lugar (Caixa, Geladeira, Armários…): toque no nome para abrir, escolha os itens e toque de novo para fechar.', 'Item que não está na lista? Use a busca.', 'Toque em "Pronto: ir ao depósito".', 'No depósito, toque no quadrado de cada item que pegou. Pegou menos? Ajuste no − / +.', 'Quer mandar a lista para alguém? 🖼️ Enviar imagem.', 'No fim, toque em Concluir: só o que marcou sai do estoque.', 'Pode ter várias listas no dia; elas ficam guardadas no celular.'] },
    pedido: { t: 'Pedido a fornecedores', p: ['Cada fornecedor mostra só o que vai no pedido (o resto em "Ver os outros").', 'O sugerido fica ao lado; ajuste no − / + ou digite.', 'Frango e carne: o pedido é em kg de carne CRUA, já com a perda no preparo. O app mostra quantos pacotes prontos isso rende.', 'Para pedir um item de outro fornecedor só desta vez, use "⇄ Trocar fornecedor".', 'Monte todas as listas primeiro. ⇄ pede um item de outro fornecedor só desta vez.', 'No fim, em "Conferir e enviar": Enviar… (escolha o WhatsApp e o contato) ou Copiar.', 'Depois de enviar, toque em ✓ Feito e diga a previsão de entrega.', '🔒 = já chegou, não dá para reabrir. Para desfazer a chegada, use Entregas.'] },
    contagem: { t: 'Contagem semanal', p: ['Todo domingo. Toque no nome do lugar para abrir; ele mostra quantos itens faltam. Toque de novo para fechar.', 'Conte o que tem. Se for igual ao "esperado", toque em ✓ igual.', 'Use + e − ou digite. Pacote fechado conta 1; conte pacotes, não unidades soltas.', 'Pode fechar o app: o que já contou fica guardado no celular.', 'No fim toque em Enviar contagem. Se faltar item, o app avisa.'] },
    pendencias: { t: 'Pendências', p: ['Viu algo quebrado, faltando ou que precisa de aviso? Toque em "+ Nova pendência".', 'Escreva o que aconteceu, escolha o tipo e diga se é urgente.', 'Foto ajuda (opcional).', 'Urgente vai na hora para o Rodrigo por e-mail.', 'A lista mostra o que está aberto e há quantos dias. Só a Gestão marca como resolvida.'] },
    historico: { t: 'Histórico do dia', p: ['Mostra tudo o que a equipe lançou no dia escolhido.', 'Em cima: o fechamento de caixa (vendas, diferença, envelope e a imagem).', 'Embaixo: um grupo para cada tipo. Toque no nome para abrir e ver hora, quem fez e as fotos. Toque de novo para fechar.', 'Use ◀ ▶ ou a data para ver outro dia. ⚠ = algo para olhar (diferença, item faltando, descarte, urgente).'] },
    entregas: { t: 'Entregas', p: ['Mostra cada pedido feito que ainda não chegou, com a previsão de entrega.', 'Quando a loja lança a nota no Recebimento, o app confere item a item com o pedido.', 'Se veio faltando, o item aparece com ⚠: toque em "Vai chegar depois" (nova data) ou "Encerrar".', '✓ Chegou = veio sem a nota lançada (a loja recebe aviso para mandar). 📅 Atrasou = nova data. ✕ Cancelado = não vem mais.', 'O estoque sobe quando a nota é lançada no Recebimento. Confirmou por engano? ↩ Desfazer chegada tira do estoque o que essa nota deu de entrada.'] },
    embalagens: { t: 'Embalagens', p: ['Conte cada embalagem em PACOTES (pacote aberto: 0,5). O app mostra quantas unidades tem 1 pacote.', '"Chegou desde" vem sozinho das notas (só para informar; não precisa mexer).', 'Toque em Enviar contagem. O app abre a aba "2. Pedir" com a sugestão (mesma conta da planilha).', 'Ajuste quanto quer pedir no − / +, envie por imagem ou texto e toque em ✓ Feito. O pedido vai para Entregas.'] },
    fechamento: { t: 'Fechamento de caixa', p: ['Tire uma foto de cada relatório: Degust, Getnet, C6 e iFood (sem iFood no dia? toque em "Sem iFood hoje").', 'Com internet, o app lê e preenche sistema e real. Confira; se algo estiver errado, toque em ✏️ Corrigir valores.', 'Conte todo o dinheiro da gaveta, nota por nota, e diga se teve saída ou entrada de dinheiro.', 'Conte o dinheiro que fica para amanhã. O app mostra o valor do envelope.', 'Toque em Fechar caixa: o app gera a imagem. Toque em Enviar imagem… e mande no grupo Financeiro.'] },
    descarte: { t: 'Descarte', p: ['Digite as primeiras letras e TOQUE no item da lista.', 'Peso ou quantidade: o app mostra o campo certo para o item (kg para o que se pesa; unidade para lata, garrafa, pacote).', 'Toque no motivo.', 'Tire a foto do que vai ser descartado.', 'Toque em Enviar. Sem internet, ele fica guardado e vai sozinho depois.'] }
  };
  function abrirAjuda() {
    const tela = (location.hash || '#inicio').slice(1);
    const a = AJUDA[usuario() ? tela : 'quem'] || AJUDA.inicio;
    $('ajudaTitulo').textContent = '❓ ' + a.t;
    $('ajudaPassos').innerHTML = a.p.map(x => '<li>' + x + '</li>').join('');
    $('dlgAjuda').showModal();
  }

  // ---------- Usuário (provisório até login com PIN) ----------
  function usuario() { return localStorage.getItem('usuario') || ''; }
  // Gestão (Rodrigo e supervisora) vê a seção Gestão e os avisos de gestão. Senha/PIN: próxima etapa.
  function ehGestao() { return (CONFIG.GESTAO || []).includes(usuario()); }
  function mostrarUsuario() { $('nomeUsuario').textContent = usuario() ? usuario() + (ehGestao() ? ' (Gestão)' : '') : ''; $('btnTrocar').hidden = !usuario(); }
  $('selQuem').innerHTML = '<option value="">Escolha seu nome…</option>' + CONFIG.USUARIOS.map(n => '<option>' + n + '</option>').join('');
  $('btnEntrar').onclick = () => {
    if (!$('selQuem').value) return toast('⚠ Escolha seu nome.');
    localStorage.setItem('usuario', $('selQuem').value); mostrarUsuario(); location.hash = '#inicio'; rota();
  };
  $('btnTrocar').onclick = () => { localStorage.removeItem('usuario'); mostrarUsuario(); rota(); };
  $('btnAjuda').onclick = abrirAjuda;

  // ---------- Rotas simples por # ----------
  function rota() {
    document.querySelectorAll('.tela').forEach(s => s.hidden = true);
    const tela = usuario() ? ((location.hash || '#inicio').slice(1)) : 'quem';
    const el = $('tela-' + tela) || $('tela-inicio');
    el.hidden = false;
    document.dispatchEvent(new CustomEvent('tela', { detail: tela }));
    window.scrollTo(0, 0);
  }
  window.addEventListener('hashchange', rota);

  // ---------- Aviso curto ----------
  let tt;
  function toast(msg) { const t = $('toast'); t.textContent = msg; t.hidden = false; clearTimeout(tt); tt = setTimeout(() => t.hidden = true, 3500); }

  // ---------- Lista de itens (guardada no celular para funcionar offline) ----------
  async function carregarItens() {
    let itens = JSON.parse(localStorage.getItem('itens') || '[]');
    if (navigator.onLine && CONFIG.APPS_SCRIPT_URL) {
      try {
        const r = await fetch(CONFIG.APPS_SCRIPT_URL + '?acao=itens');
        const j = await r.json();
        if (j.ok && Array.isArray(j.itens)) { itens = j.itens; localStorage.setItem('itens', JSON.stringify(itens)); if (Array.isArray(j.det)) localStorage.setItem('itensDet', JSON.stringify(j.det)); }
      } catch (e) { /* usa a lista guardada */ }
    }
    return itens;
  }

  // ---------- Dados do hortifruti/massas/fornecedores (guardados no celular) ----------
  async function carregarDados() {
    let d = JSON.parse(localStorage.getItem('dados') || 'null');
    if (navigator.onLine && CONFIG.APPS_SCRIPT_URL) {
      try {
        const r = await fetch(CONFIG.APPS_SCRIPT_URL + '?acao=dados');
        const j = await r.json();
        if (j.ok) { d = j; localStorage.setItem('dados', JSON.stringify(d)); }
      } catch (e) { /* usa os guardados */ }
    }
    return d;
  }

  // Foto reduzida (lado maior 1280 px, JPEG): usada por Descarte, Pendências etc.
  function reduzirFoto(arquivo) {
    return new Promise(ok => {
      const img = new Image();
      img.onload = () => {
        const k = Math.min(1, 1280 / Math.max(img.width, img.height));
        const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(img.src); ok(c.toDataURL('image/jpeg', 0.72));
      };
      img.src = URL.createObjectURL(arquivo);
    });
  }

  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
  // Pergunta do próprio app (a do navegador mostra o endereço do site).
  function confirmar(txt, sim, nao) {
    return new Promise(ok => {
      $('confirmaTxt').textContent = txt; $('confirmaSim').textContent = sim || 'Apagar'; $('confirmaNao').textContent = nao || 'Cancelar'; $('confirma').hidden = false;
      const fim = v => { $('confirma').hidden = true; $('confirmaSim').onclick = $('confirmaNao').onclick = null; ok(v); };
      $('confirmaSim').onclick = () => fim(true); $('confirmaNao').onclick = () => fim(false);
    });
  }
  window.App = { toast, confirmar, usuario, ehGestao, carregarItens, carregarDados, reduzirFoto };
  mostrarUsuario(); rota(); Fila.atualizarBarra(); Fila.enviar();
})();
