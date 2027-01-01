// Ícones em traço, na cor do texto. Os mesmos na tela inicial, nos menus de dentro (Loja, Estoque, Financeiro, Ajustes) e nos avisos.
// Os que ficam no meio de um texto (📷, 🗑, setas) vêm da letra fontes/icones.woff2, também em traço: ver css/app.css.
(function () {
  const DES = {
    dinheiro: '<rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="12" cy="12" r="2.6"/><path d="M6.5 12h.01M17.5 12h.01"/>',
    prancheta: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V3h6v1M8.500 13l2.400 2.400 4.600-5"/>',
    caminhao: '<path d="M2.500 6h11v10h-11zM13.500 9.500h4l3.500 3.500v3h-7.500z"/><circle cx="7" cy="17.500" r="1.900"/><circle cx="17" cy="17.500" r="1.900"/>',
    loja: '<path d="M4 10v10h16V10M3 10l2-6h14l2 6zM10 20v-6h4v6"/>',
    chave: '<path d="M14.500 6.500a4 4 0 0 1 5-2l-2.600 2.600 1.900 1.900 2.600-2.600a4 4 0 0 1-5.400 5L8 19.500a2 2 0 0 1-3-3l8.200-8a4 4 0 0 1 1.300-2z"/>',
    lista: '<path d="M9 6h11M9 12h11M9 18h11M4.500 6h.01M4.500 12h.01M4.500 18h.01"/>',
    caixa: '<path d="M12 3l8.500 4.500v9L12 21l-8.500-4.500v-9zM3.500 7.500L12 12l8.500-4.500M12 12v9"/>',
    folha: '<path d="M5 19C4 10 10 4 20 4c0 10-6 16-15 15zM5 19l8-8"/>',
    foto: '<path d="M4 7h3.500L9 5h6l1.500 2H20a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1z"/><circle cx="12" cy="13" r="3.500"/>',
    lixo: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"/>',
    relogio: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.500 2"/>',
    mais: '<circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/>',
    carrinho: '<path d="M3 4h2.500l2.500 11h10l2-8H6.500"/><circle cx="9.500" cy="19" r="1.500"/><circle cx="16.500" cy="19" r="1.500"/>',
    sacola: '<path d="M5 8h14l1 13H4zM9 8V6.500a3 3 0 0 1 6 0V8"/>',
    contar: '<path d="M4 6l1.500 1.500L8 5M4 12.500L5.500 14 8 11.500M4 19l1.500 1.500L8 18M12 6.500h8M12 13h8M12 19.500h8"/>',
    cadeado: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3M12 15.500v1.500"/>',
    pessoas: '<circle cx="9" cy="8" r="3.500"/><path d="M2.500 20c0-3.600 2.900-6 6.500-6s6.500 2.400 6.500 6M16 4.800a3.500 3.500 0 0 1 0 6.400M18 14.500c2.200.8 3.500 2.800 3.500 5.500"/>',
    alvo: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><path d="M12 12h.01"/>',
    porcento: '<path d="M19 5L5 19"/><circle cx="7" cy="7" r="2.500"/><circle cx="17" cy="17" r="2.500"/>',
    grafico: '<path d="M4 20h16M6.500 16v-4M12 16V6M17.500 16V9"/>',
    calendario: '<rect x="4" y="5" width="16" height="16" rx="2"/><path d="M4 10h16M8.500 3v4M15.500 3v4"/>',
    banco: '<path d="M3 9.500L12 4l9 5.500zM5 20h14M6.500 10v7M12 10v7M17.500 10v7"/>',
    fechar: '<path d="M6 6l12 12M18 6L6 18"/>',
    imagem: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.500" cy="9.500" r="1.600"/><path d="M4 18l5.500-5 3.500 3 3-2.500 4.500 4"/>',
    luz: '<path d="M13 3L5 13.500h6L10 21l9-11h-6.500z"/>',
    megafone: '<path d="M4 10v4h3l9 4.500v-13L7 10zM8 14.500L9.500 20h2.500l-1.200-4.300M19 9.500a3.500 3.500 0 0 1 0 5"/>',
    sino: '<path d="M6 16v-5a6 6 0 0 1 12 0v5l1.500 2h-15zM10 20.500h4"/>'
  };
  // Nome da tarefa ou do painel → desenho.
  const DE = { massas: 'folha', financeiro: 'dinheiro', fechamento: 'dinheiro', banco: 'dinheiro', rotina: 'prancheta', recados: 'megafone', dia: 'prancheta', checklists: 'prancheta', compras: 'carrinho', pedido: 'carrinho', entregas: 'caminhao', recebimento: 'foto', loja: 'loja', estoque: 'caixa', deposito: 'caixa', embalagens: 'sacola', contagem: 'contar', hortifruti: 'folha', descarte: 'lixo', pendencias: 'chave', historico: 'relogio',
    senhas: 'cadeado', equipe: 'pessoas', produtos: 'caixa', fornecedores: 'caminhao', metas: 'alvo', taxas: 'porcento', horarios: 'sino', teste: 'alvo', vendas: 'grafico', resultado: 'calendario', bancos: 'banco' };
  window.icone = k => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (DES[DE[k] || k] || DES.lista) + '</svg>';
  // Grade de botões igual à da tela inicial: três por linha, ou dois quando com três sobraria buraco.
  window.gradeDe = n => 'grade menu' + (n % 3 ? ' dois' : '');
})();
