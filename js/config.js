// Configuração PÚBLICA do app. NÃO colocar senha, token, Client ID/Secret nem dados bancários aqui:
// este arquivo fica visível para qualquer pessoa no GitHub Pages.
window.CONFIG = {
  // URL do App da Web do Apps Script (Implantar > Nova implantação > App da Web). Preencher após implantar.
  APPS_SCRIPT_URL: 'https://script.google.com/macros/s/AKfycbyHOTsVpwnB407xRNBbvOQob1DrZDnt0VKkJ5_3icWq4SAIfDkKiLAjpFwpDjKaXf-B/exec',
  // Lista provisória até o login com PIN (manual seção 4). Nomes das funcionárias: pendente.
  USUARIOS: ['Rodrigo', 'Supervisora', 'Funcionária 1', 'Funcionária 2', 'Funcionária 3', 'Funcionária 4', 'Funcionária 5'],
  // Quem vê a parte de Gestão (pedido, financeiro, equipe).
  GESTAO: ['Rodrigo', 'Supervisora'],
  MOTIVOS_DESCARTE: ['Vencido', 'Estragado', 'Queimou / errou o preparo', 'Caiu / contaminou', 'Devolvido pelo cliente', 'Outro'],
  TIPOS_PENDENCIA: ['Conserto / manutenção', 'Falta / compra', 'Limpeza', 'Equipe', 'Outro'],
  VERSAO: '0.3.6'
};
