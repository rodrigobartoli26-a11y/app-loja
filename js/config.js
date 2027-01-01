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
  // Quantas massas vêm em 1 pacote. A contagem é em pacotes; a planilha guarda em massas. Mudou aqui, mude em apps-script/ApiApp.gs (massaPacote_).
  MASSA_PACOTE: { trad: 30, integral: 10, mini: 10 },
  MOTIVOS_DESCARTE: ['Vencido', 'Estragado', 'Queimou / errou o preparo', 'Caiu / contaminou', 'Devolvido pelo cliente', 'Outro'],
  // Checklists (do Manual de Rotinas Operacionais da franquia). foto: true = precisa de foto.
  // Listas de partida. As mudadas em Ajustes › Checklists (guardadas na planilha) entram no lugar destas.
  TIPOS_PENDENCIA: ['Conserto / manutenção', 'Falta / compra', 'Limpeza', 'Equipe', 'Outro'],
  CHECKLISTS: {
    abertura: { nome: 'Abertura', itens: [
      { t: 'Abrir a unidade (cadeado, lona, porta)' },
      { t: 'Organizar mesas e cadeiras' },
      { t: 'Ligar energia, luzes, LEDs, computador, maquininhas, celular, TVs e ar' },
      { t: 'Conferir o troco de ontem (dinheiro para o dia seguinte)' },
      { t: 'Sacos de lixo nas lixeiras' },
      { t: 'Conferir insumos da produção e buscar o que falta' },
      { t: 'Esquentar insumos (carne, frango, linguiça, bacon)' },
      { t: 'Limpar o mobiliário' },
      { t: 'Abastecer copos, canudos, guardanapos, palitos, sachês, pirâmide de Nutella' },
      { t: 'Utensílios, molhos e massas embaixo das crepeiras' },
      { t: 'Cubas com insumos no suporte e abastecidas', foto: true },
      { t: 'PC: caixa aberto no sistema, WhatsApp Web, Promokit e iFood' },
      { t: 'Produtos pausados/ativos nos apps conforme o estoque' },
      { t: 'Espremer laranjas' },
      { t: 'Ligar crepeiras e placa "aberto"', foto: true }
    ] },
    fechamento: { nome: 'Fechamento', itens: [
      { t: 'Fechamento de caixa feito (botão Fechamento de caixa)' },
      { t: 'Placa "fechado"' },
      { t: 'Retirar cubas e guardar insumos na geladeira' },
      { t: 'Limpar balcão, crepeiras e armários', foto: true },
      { t: 'Limpar máquina de laranja, micro-ondas, cafeteira e geladeira' },
      { t: 'Lavar louças e cubas' },
      { t: 'Embalar as massas' },
      { t: 'Guardar os frios na geladeira (requeijão, cheddar, palmito, milho, ricota, tomate seco, peito de peru)' },
      { t: 'Retirar o lixo, limpar lixeira, vidros, mesas e cadeiras' },
      { t: 'Envelope com dinheiro conferido e assinado (com a colega)' },
      { t: 'Abastecer bebidas no freezer e expositor' },
      { t: 'Contagem das massas feita (Hortifruti e Massas)' },
      { t: 'Varrer e limpar o chão da loja e comodato' },
      { t: 'Desligar computador, maquininhas, celular, TVs, ar, LED e equipamentos' },
      { t: 'Mesas e cadeiras guardadas dentro do quiosque' },
      { t: 'Unidade fechada (cadeado, lona, porta)', foto: true }
    ] },
    // Limpeza do dia (0 = domingo). Mudou aqui, mude também LIMPEZAS_PADRAO em apps-script/Rotinas.gs. Da planilha "Escala equipe" da loja, provisória (Rodrigo, 01/01): troca em Ajustes › Checklists › Limpeza.
    limpezas: {
      1: [{ t: 'Limpeza do freezer', foto: true }],
      2: [{ t: 'Limpeza do depósito', foto: true }],
      3: [{ t: 'Limpeza interna', foto: true }],
      4: [{ t: 'Limpeza das mesas e cadeiras', foto: true }],
      5: [{ t: 'Limpeza da geladeira e do micro-ondas', foto: true }]
    }
  },
  // Item comprado só em caixa fechada: pedido e entrega em caixas; estoque e contagem seguem na unidade do Cadastro.
  // cada = quantas unidades do Cadastro vêm na caixa. Mudou aqui, mude também em apps-script/ApiApp.gs (CAIXA_FECHADA).
  CAIXA_FECHADA: { 'Ovo': { cada: 12, detalhe: '12 cartelas, 360 ovos' } },
  TROCO_MINIMO: 350,    // meta: quanto deve ficar no caixa para o dia seguinte (R$)
  TROCO_PISO: 250,      // menos que isso o app não deixa fechar (a não ser que não tenha isso na gaveta)
  FECH_JUSTIFICA: 50,   // diferença no caixa a partir da qual a explicação é obrigatória (R$)
  VERSAO: '0.108.3'
};
