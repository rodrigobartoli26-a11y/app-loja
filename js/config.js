// Configuração PÚBLICA do app. NÃO colocar senha, token, Client ID/Secret nem dados bancários aqui:
// este arquivo fica visível para qualquer pessoa no GitHub Pages.
window.CONFIG = {
  // URL do App da Web do Apps Script (Implantar > Nova implantação > App da Web). Preencher após implantar.
  APPS_SCRIPT_URL: 'https://script.google.com/macros/s/AKfycbyHOTsVpwnB407xRNBbvOQob1DrZDnt0VKkJ5_3icWq4SAIfDkKiLAjpFwpDjKaXf-B/exec',
  // Nomes, PIN e ajustes: aba "Equipe" da planilha (tela Ajustes).
  // Dias até a entrega (sugestão no Feito do Pedido; o resto = 1 dia).
  PRAZO_ENTREGA: { 'Mateus': 1, 'Caixamix': 40, 'RR': 2 },
  // Quem só entrega em alguns dias da semana (0 = domingo). Muda em Ajustes › Fornecedores.
  ENTREGA_DIAS: { 'Mar Doce': [2, 5] },
  // Fechamento de caixa: diferença (sistema × real) a partir da qual a Gestão recebe aviso.
  FECH_TOLERANCIA: 20,
  // Passo do + / − na contagem (resto = 1).
  PASSOS: [
    { re: 'queijo|presunto|calabresa|bacon', passo: 2.5 },
    { re: 'farinha.*25|ovo|h2o|a[cç][uú]car kg|margarina|laranja|micra', passo: 0.5 }
  ],
  // Vêm em saco de 2,5 kg ou de 1 kg, conforme quem vende: no Buscar no depósito, toca no tamanho que pegou e o app soma em kg (Rodrigo, 01/01/2027).
  PACOTES: { re: '^(queijo|presunto|calabresa|bacon)', kg: [2.5, 1] },
  // Escala: a equipe B trabalha em 02/01/2027 e as duas se alternam dia sim, dia não. Uma pessoa por linha. C = 5x2 (escrever "folga: seg, ter").
  // A Gestão muda em Ajustes › Equipe, e lá também troca a equipe de um dia só.
  ESCALA: { A: 'Thalia (líder) 9h–21h\nGrazielly 10h30–22h30\nLetícia (diarista) 14h30–22h30', B: 'Yasmim 9h–21h\nNathalia (líder) 10h30–22h30\nHelen (diarista) 14h30–22h30', C: '', trocas: {} },
  // Quantas massas vêm em 1 pacote. A contagem é em pacotes; a planilha guarda em massas. Mudou aqui, mude em apps-script/ApiApp.gs (massaPacote_).
  MASSA_PACOTE: { trad: 30, integral: 10, mini: 10 },
  MOTIVOS_DESCARTE: ['Vencido', 'Estragado', 'Queimou / errou o preparo', 'Caiu / contaminou', 'Devolvido pelo cliente', 'Outro'],
  // Checklists (do Manual de Rotinas Operacionais da franquia). foto: true = precisa de foto.
  // Listas de partida. As mudadas em Ajustes › Checklists (guardadas na planilha) entram no lugar destas.
  TIPOS_PENDENCIA: ['Conserto / manutenção', 'Falta / compra', 'Limpeza', 'Equipe', 'Outro'],
  CHECKLISTS: {
    // Listas enxutas aprovadas por Rodrigo (01/01/2027). foto = só fica feito com foto tirada na hora.
    abertura: { nome: 'Abertura', itens: [
      { t: 'Ligar computador, maquininhas, iFood e WhatsApp, e abrir o caixa' },
      { t: 'Crepeiras ligadas e recheios abastecidos', foto: true },
      { t: 'Alface, rúcula, tomate e morango lavados e guardados na geladeira', foto: true },
      { t: 'Molhos, doces e bisnagas cheios' },
      { t: 'Fécula preparada e 1 jarra de laranja' },
      { t: 'Expositor de bebidas cheio' },
      { t: 'Embalagens, talheres e copos repostos' },
      { t: 'Balcão, mesas e piso limpos', foto: true }
    ] },
    fechamento: { nome: 'Fechamento', itens: [
      { t: 'Sobras e insumos fechados, com etiqueta, na geladeira', foto: true },
      { t: 'Massas do dia embaladas e etiquetadas' },
      { t: 'Crepeiras, balcão e vidros limpos', foto: true },
      { t: 'Cafeteira, micro-ondas e extrator limpos' },
      { t: 'Louças e cubas lavadas' },
      { t: 'Lixo retirado, mesas e piso limpos' },
      { t: 'Disjuntor das crepeiras desligado no painel', foto: true },
      { t: 'Quiosque arrumado e luzes apagadas, antes de guardar o celular', foto: true }
    ] },
    // Limpeza do dia (0 = domingo). Mudou aqui, mude também LIMPEZAS_PADRAO em apps-script/Rotinas.gs.
    limpezas: {
      0: [{ t: 'Limpeza do depósito e da parte externa', foto: true }],
      1: [{ t: 'Limpeza dos armários e freezer', foto: true }],
      2: [{ t: 'Limpeza da geladeira', foto: true }],
      3: [{ t: 'Limpeza do expositor e montar as caixas de delivery', foto: true }],
      4: [{ t: 'Limpeza das lixeiras', foto: true }],
      5: [{ t: 'Limpeza do expositor', foto: true }],
      6: [{ t: 'Limpeza das lixeiras', foto: true }]
    }
  },
  // Item comprado só em caixa fechada: pedido e entrega em caixas; estoque e contagem seguem na unidade do Cadastro.
  // cada = quantas unidades do Cadastro vêm na caixa. Mudou aqui, mude também em apps-script/ApiApp.gs (CAIXA_FECHADA).
  CAIXA_FECHADA: { 'Ovo': { cada: 12, detalhe: '12 cartelas, 360 ovos' } },
  TROCO_MINIMO: 350,    // meta: quanto deve ficar no caixa para o dia seguinte (R$)
  TROCO_PISO: 250,      // menos que isso o app não deixa fechar (a não ser que não tenha isso na gaveta)
  FECH_JUSTIFICA: 50,   // diferença no caixa a partir da qual a explicação é obrigatória (R$)
  VERSAO: '0.111.0'
};

// Quem trabalha no dia (data do celular): { equipe: 'A' ou 'B', trocada, pessoas: [linhas] }.
window.escalaDoDia = function (d) {
  const e = (window.CONFIG.AJUSTES || {}).escala || window.CONFIG.ESCALA, iso = d.toLocaleDateString('sv-SE');
  const n = Math.round((Date.parse(iso) - Date.parse('2027-01-02')) / 864e5), troca = (e.trocas || {})[iso], equipe = troca || (n % 2 ? 'A' : 'B');
  const linhas = t => String(t || '').split('\n').map(x => x.trim()).filter(Boolean), sem = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 's[aá]b'][d.getDay()];
  const cinco = linhas(e.C).filter(x => !new RegExp('folga.*\\b' + sem, 'i').test(x)).map(x => x.replace(/\s*\(?folga.*$/i, ''));
  return { equipe, trocada: !!troca, pessoas: linhas(e[equipe]).concat(cinco) };
};
