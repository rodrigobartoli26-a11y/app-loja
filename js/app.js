// Navegação, usuário no topo, ajuda ❓ e instalação offline.
(function () {
  const $ = id => document.getElementById(id);

  // ---------- Ajuda ❓ (3 a 5 passos por tela, funciona sem internet) ----------
  const AJUDA = {
    inicio: { t: 'Tela inicial', p: ['Toque no botão da tarefa que vai fazer. Equipe: o que tem hora está em Rotina da loja. Gestão e Supervisora: não achou? Olhe dentro de Compras e entregas e Loja (Gestão) ou Estoque (Supervisora).', 'Os avisos ficam embaixo dos botões. Com faixa vermelha e ⚠ Urgente: resolver logo. Com faixa amarela: pode esperar um pouco. Se houver mais, toque em "Ver todos".', 'Gestão: Ajustes fica no alto, no botão ao lado do "?".', 'Seu nome aparece no topo. Se não for você, toque em "Trocar".', 'Círculo girando: espere os dados chegarem. Se não aparece nada, pode seguir: o app confere e envia por trás. Demorou mais de 5 segundos? Toque em "Usar assim mesmo".', 'No alto: ✓ Online ou ✕ Offline. Sem internet dá para usar: tudo fica guardado no celular.', 'Estoque crítico: toque no aviso para ver quanto tem de cada item.', 'Gestão: os avisos ficam juntos por assunto (Pagar, Compras e entregas, Loja). Toque no assunto para ver cada um. Muitos avisos abrem ali mesmo, no toque. O que só informa (caixa, preço) tem o botão ✓ Estou ciente. Os outros somem quando forem resolvidos.', 'Gestão e Supervisora: quem fez cada rotina e o que ficou sem fazer nos dias anteriores estão em Histórico do dia.', 'Aviso da Gestão ou do shopping: toque para ver a imagem e a mensagem e depois em ✓ Li. Ele continua na tela, no fim da lista, até o dia passar.', 'Faixa preta no topo = registros guardados esperando internet. Eles vão sozinhos.'] },
    estoque: { t: 'Estoque', p: ['Aqui ficam as contagens, a busca no depósito e o descarte.', 'Toque no que vai fazer. O ◀ Voltar da tarefa volta para esta lista.'] },
    compras: { t: 'Compras e entregas', p: ['Aqui ficam o pedido aos fornecedores, as embalagens (contar e pedir) e o que vai chegar.', 'Toque no que vai fazer. O ◀ Voltar da tarefa volta para esta lista.'] },
    loja: { t: 'Loja', p: ['Aqui ficam as contagens, a busca no depósito, o descarte, os checklists, o fechamento de caixa e o histórico do dia.', 'Toque no que vai fazer. O ◀ Voltar da tarefa volta para esta lista.'] },
    dia: { t: 'Rotina da loja', p: ['As tarefas de hoje, na ordem. Toque em uma para fazer.', 'Fazer = já está na hora. ⚠ Atrasada = passou da hora, faça primeiro. Cinza = ainda vai chegar a hora, mas já dá para abrir.', '✓ mostra quem fez e a que horas.', 'A contagem semanal aparece aqui no domingo.'] },
    quem: { t: 'Quem está usando?', p: ['Toque em Gestão ou Funcionários e depois no seu nome.', 'No 1º acesso, crie o seu PIN: 4 números (Gestão: 6). Não conte para ninguém.', 'Depois é só digitar o PIN. Tudo o que você registrar fica com o seu nome.', 'Esqueceu? Peça para a Gestão zerar o seu PIN.', 'Terminou? Toque em "Trocar" no alto.', 'Sem tocar na tela, o app sai sozinho (equipe: 5 minutos). Entre de novo com o PIN: ele volta onde você parou.'] },
    equipe: { t: 'Ajustes', p: ['Toque no que quer mudar. Nada é gravado antes de você confirmar.', 'Senhas: escolha a pessoa e zere o PIN dela. Ela cria outro na próxima entrada.', 'Equipe: troque "Funcionária 1" pelo nome certo, inclua ou desative alguém. Toque no nome para ver os botões; em Editar você marca quem é diarista.', 'Fornecedores: contato, dias e pedido mínimo aparecem na tela Pedido.', 'Horários: marque o começo do uso na loja; antes desse dia, nenhuma rotina é cobrada. Para cada rotina, até que hora, em que dias e se lembra a equipe antes. Em "+ Novo alerta" você escolhe uma tarefa e a hora: o aviso aparece para a equipe e sai sozinho quando a tarefa é feita.', 'Produtos e Fornecedores mudam o Cadastro da Planilha de Compras. A sugestão do pedido já usa os números novos.', 'Metas do CMV: mude só a "Meta total sem embalagens" e o app divide entre as categorias, pelo peso que cada uma tem hoje.', 'Metas do CMV e taxas valem na hora para o Financeiro.', 'Esqueceu o PIN da Gestão? Na Planilha de Compras, aba Equipe, apague a palavra "criado" do seu nome.'] },
    hortifruti: { t: 'Hortifruti e Massas', p: ['Escolha Hortifruti ou Massas no alto.', 'Hortifruti: conte e coloque em "Tem agora". O app sugere quanto pedir; dá para mudar com − e +. Ovos: conte em cartelas; o pedido é em caixa fechada (12 cartelas).', 'Massas: tudo em PACOTES, o que rodou hoje e o que tem na geladeira. Pacote: Tradicional 30, Integral 10, Mini 10. Pacote aberto: 0,5. Use − e + ou digite. A Integral que rodou vai em receitas (1, 2, 3). No fim aparece o total em massas.', 'Toque em Enviar. Se faltar item, o app leva até ele; toque em "Próximo que falta". O pedido do hortifruti vai para a Gestão conferir antes do fornecedor.', 'Gestão: em "Aguardando envio", toque em Enviar imagem…, escolha o WhatsApp (pode ser o do 2º número) e o contato do fornecedor. Depois toque em ✓ Feito.', 'Desistiu do pedido? Toque em ✕ Cancelar: ele sai da lista e a contagem continua valendo.'] },
    recebimento: { t: 'Recebimento', p: ['Toque em 📷 Lançar nota e fotografe a nota. Com internet, o app lê e preenche. Confira fornecedor, data, total e itens.', 'Perdeu a nota? Toque em "Não tenho a nota", escreva o motivo e coloque quanto chegou de cada item.', 'Gabriel e Irineu têm botão próprio: é só colocar quanto entregaram. Ovos: coloque quantas caixas fechadas chegaram.', 'Toque em Registrar. O app procura o pedido. Se achar, entra no estoque. Se não achar, a Gestão confere antes de entrar.', 'Errou? Embaixo, em "Já lançados", toque em ↩ Desfazer: o estoque volta e a nota precisa ser lançada de novo.'] },
    checklists: { t: 'Checklists', p: ['Escolha no alto: Abertura, Fechamento ou Limpeza do dia.', 'Siga os números. Toque em cada item quando terminar (fica ✓ amarelo).', 'Itens com 📷 precisam de foto.', 'Pode fechar o app no meio: o que marcou fica guardado.', 'No fim, toque em Concluir. Se faltou algo, escreva o motivo.', 'Limpeza do dia: enquanto não for enviada, fica nos avisos da tela inicial. Depois da hora, fica atrasada.'] },
    deposito: { t: 'Buscar no depósito', p: ['Toque em "+ Nova lista". Os itens ficam separados por lugar (Caixa, Geladeira, Armários…): toque no nome para abrir, escolha os itens e toque de novo para fechar.', 'Item que não está na lista? Use a busca.', 'Toque em "Pronto: ver a lista" e mande a imagem para quem vai buscar. Se você mesma vai buscar, pode seguir sem imagem.', 'Depois de buscar e conferir, toque no quadrado de cada item que pegou. Pegou menos? Ajuste no − / +.', 'Toque em dar baixa: só o que marcou sai do estoque. Se faltou algum item, diga o motivo.', 'Pode ter várias listas no dia; elas ficam guardadas no celular.'] },
    pedido: { t: 'Pedido a fornecedores', p: ['Cada fornecedor mostra só o que vai no pedido (o resto em "Ver os outros").', 'O sugerido fica ao lado; ajuste no − / + ou digite.', 'Frango e carne: o pedido é em kg de carne CRUA, já com a perda no preparo. O app mostra quantos pacotes prontos isso rende.', 'Para pedir um item de outro fornecedor só desta vez, use "⇄ Trocar fornecedor".', 'Ajustou tudo? Toque em ✓ Concluído. Só então abre a parte "2. Pedir", com o pedido pronto de cada fornecedor. Para mudar algo depois, volte em "1. Ajustar".', 'Em "2. Pedir", toque em Enviar imagem… (escolha o WhatsApp e o contato).', 'Depois de enviar, toque em ✓ Feito e diga a previsão de entrega.', '🔒 = já chegou, não dá para reabrir. Para desfazer a chegada, use Entregas.'] },
    contagem: { t: 'Contagem semanal', p: ['Todo domingo. Toque no nome do lugar para abrir; ele mostra quantos itens faltam. Toque de novo para fechar.', 'Conte o que tem. Se for igual ao "esperado", toque em ✓ igual.', 'Use + e − ou digite. Pacote fechado conta 1; conte pacotes, não unidades soltas.', 'Pode fechar o app: o que já contou fica guardado no celular.', 'No fim toque em Enviar contagem. Se faltar item, o app avisa.', 'O app mostra o que deu diferente do esperado: conte esses de novo antes de enviar. A Gestão recebe a lista das diferenças.'] },
    pendencias: { t: 'Pendências', p: ['Toque em "+ Nova pendência" para registrar algo quebrado, faltando ou que precisa de aviso.', 'A lista vem numerada por prioridade: Urgente, Alta, Média e Baixa. Alta é o que atrapalha a produção, o funcionamento da loja ou o atendimento; o app sugere pelo texto. A equipe também vê todas, para não repetir.', 'Resolveu? Toque no ✓ ao lado, ou toque no nome para escrever o que foi feito antes.', 'Toque no nome para mudar a prioridade, corrigir ou excluir.', '🔔 é lembrete automático: aparece sozinho no dia certo (ex.: limpar a caixa de gordura). Toda a equipe vê; o que é só da Gestão fica em Minha rotina.'] },
    pendenciasEquipe: { t: 'Pendências', p: ['Viu algo quebrado, faltando ou que precisa de aviso? Veja primeiro se já está em "Já registradas". Se não estiver, toque em "+ Nova pendência".', 'Escreva o que aconteceu, escolha o tipo e confira a prioridade: o app já sugere uma, e dá para mudar.', 'Foto ajuda (opcional).', 'A Gestão recebe e cuida de resolver. Urgente vai na hora por e-mail.', 'Lançou errado? Toque no nome da que você lançou e use Corrigir ou Excluir.'] },
    rotina: { t: 'Minha rotina', p: ['O que você precisa fazer: hoje, na semana, no mês e de vez em quando. Só a Gestão vê.', 'Toque em Semana, Mês ou De vez em quando para abrir ou recolher. O número é a quantidade de itens.', 'Fez? Toque no ✓. O app marca a próxima data sozinho.', 'Toque no nome para ver os detalhes, abrir o lugar certo, mudar ou apagar.', 'Pendências, rotinas do quiosque, contas e notas não ficam aqui: estão nos avisos da tela inicial.', '"Sem data": toque no nome e em Pôr a data. Quando o dia chegar, aparece em Hoje e nos avisos.', 'Os itens de hoje também aparecem no widget do celular, no quadro Minha rotina.'] },
    recados: { t: 'Avisos para a equipe', p: ['Para mandar à equipe a circular do shopping, um horário especial ou um recado. Só a Gestão vê esta tela.', 'Toque em + Novo aviso. Ponha o título e, se quiser, a imagem e uma mensagem. A equipe só vê depois que você confirma.', 'Horário especial: diga o dia, ou de que dia a que dia, e a que horas a loja fecha. Nesses dias, os lembretes do checklist de fechamento e do caixa passam para 30 minutos depois. No dia seguinte voltam ao normal sozinhos.', 'O aviso sai sozinho depois do dia escolhido. Antes disso, use ✕ Tirar do ar: o horário especial dele também deixa de valer.', 'Toque num aviso para ver quem já leu. Mudou um aviso que está no ar? Todos precisam ler de novo.'] },
    historico: { t: 'Histórico do dia', p: ['Mostra tudo o que a equipe lançou no dia escolhido.', 'Rotinas do dia: toque em "Feitas no dia" para ver quem fez cada uma. Em "Dias anteriores" está o que não foi feito nos últimos 14 dias; toque no dia para abrir.', 'Depois: o fechamento de caixa (vendas, diferença, envelope e a imagem).', 'Embaixo: um grupo para cada tipo. Toque no nome para abrir e ver hora, quem fez e as fotos. Toque de novo para fechar.', 'Pedidos: o que foi pedido no dia aos fornecedores (com embalagens e hortifruti) e a situação de cada um: ⏳ aguardando, ✓ chegou, ⚠ faltou ou atrasou, ✕ cancelado.', 'Use ◀ ▶ ou a data para ver outro dia. ⚠ = algo para olhar (diferença, item faltando, descarte, urgente).'] },
    entregas: { t: 'Entregas', p: ['Em cima: o que chegou e o app não achou no pedido. Escolha Somar no estoque, Só guardar a nota (já estava na contagem) ou Desfazer.', 'Embaixo: cada pedido feito que ainda não chegou, com a previsão de entrega. Gestão: toque no pedido para ver os itens e os botões.', 'Quando a loja lança a nota no Recebimento, o app confere item a item com o pedido.', 'Se veio faltando, o item aparece com ⚠: toque em "Vai chegar depois" (nova data) ou "Encerrar".', '✓ Chegou = veio sem a nota lançada (a loja recebe aviso para mandar). 📅 Atrasou = nova data. ✕ Cancelado = não vem mais.', 'O estoque sobe quando a nota é lançada no Recebimento. Confirmou por engano? ↩ Desfazer chegada tira do estoque o que essa nota deu de entrada.'] },
    entregasEquipe: { t: 'Entregas', p: ['Mostra o que a loja pediu e ainda vai chegar, com o dia previsto. É só para olhar.', '⏳ = está para chegar. ⚠ = atrasou ou veio faltando item.', 'Chegou? Volte à tela inicial e abra Recebimento para lançar a nota.'] },
    embalagens: { t: 'Embalagens', p: ['Conte cada embalagem em PACOTES (pacote aberto: 0,5). O app mostra quantas unidades tem 1 pacote.', '"Chegou desde" vem sozinho das notas (só para informar; não precisa mexer).', 'Toque em Enviar contagem. O app abre a aba "2. Pedir" com a sugestão (mesma conta da planilha).', 'Ajuste quanto quer pedir no − / +, envie por imagem ou texto e toque em ✓ Feito. O pedido vai para Entregas.'] },
    financeiro: { t: 'Financeiro', p: ['Só abre com o PIN da Gestão e com internet. Toque no que quer ver: Contas a pagar, Vendas, Resultado do mês (CMV e DRE) ou Banco (fluxo de caixa e conferência). Os valores só aparecem depois do toque.', 'Vencimentos para conferir: no alto de Contas a pagar. É o que o app leu das notas do Recebimento; só entra nas contas depois do ✓ Confirmar.', 'Escolha as datas no alto: todas, vencidas, hoje, semana ou mês. O total, a lista e o relatório em imagem mostram só o que você escolheu.', 'Saiu do C6: confirme. São pagamentos que o robô viu sair do banco. Toque em ✓ Confirmar para dar a baixa com a data certa, ou em ✕ Não é esta. Nada é baixado sozinho.', 'Pix a fornecedores fica sempre à vista. Nota sem data de vencimento só entra na soma de "Todas as datas". Toque numa conta para abrir os botões.', '✓ Pago: diga o dia do pagamento. Pagou por Pix? Dá para guardar o comprovante ali mesmo (não é obrigatório) e marcar junto outras contas do mesmo fornecedor. Serviço (manutenção, caixa d\'água): toque em + Incluir conta e depois em ✓ Pago. Marcou errado? Em "Pagas", toque na conta e em ↩ Desfazer.', 'Hortifruti por Pix: as notas recebidas somam sozinhas. Com 5 em aberto chega o aviso para pagar. Toque no fornecedor para ver os dias, enviar a imagem e marcar ✓ Já paguei.', 'Comprovante do Pix: no mesmo lugar, antes de ✓ Já paguei, toque em Tirar foto (dentro da câmera tem o botão Galeria). O app lê o valor e a data e compara com a soma. Não é obrigatório. Depois ele fica em "Pagas", na conta. O Irineu entrega sem nota: coloque o valor da entrega e ela entra na soma.', '✕ Não autorizada: cobrança indevida. Sai da lista e fica guardada; dá para voltar.', 'Vendas: soma os fechamentos de caixa por dia, semana ou mês. Use ◀ ▶ para mudar o período.', '"Quanto deve cair" é estimativa. As taxas ficam na aba "Taxas" da Planilha de Compras; mude lá se precisar.', 'CMV do mês atual: "CMV real" é o que foi usado de mercadoria, pelas contagens de estoque, sobre as vendas. Embaixo, quanto ainda dá para comprar em cada categoria. O risco branco na barra é a meta.', 'Fluxo (de caixa): saldo do banco e previsão dos próximos 30 dias. O saldo do C6 e do Santander chega sozinho todo dia de manhã, com o computador ligado antes das 10h. Ficou mais de 2 dias sem chegar? Aparece o botão Digitar o saldo. Só a reserva da Stone é atualizada à mão. A previsão usa as contas em aberto: marque como paga a que já pagou.', 'Ponto de equilíbrio, no DRE: quanto vender por dia para pagar os custos do mês.', 'DRE do mês atual: conta cada venda e cada custo no mês em que aconteceu. Toque em ▶ para abrir a previsão do mês e a comparação com o que foi pago. Tudo vem da planilha Gestão do mês, que o app atualiza sozinho com vendas, notas e contagens.', 'Meses anteriores: contam o que foi pago, como na planilha da franquia.', 'DRE, Semana: vendas menos taxas, mercadoria e contas. Na semana aberta aparece só o que foi comprado; o CMV real sai depois da contagem de domingo. "Parcial" quer dizer que ainda falta nota ou contagem. A carne que está no Gabriel no dia da contagem conta como usada naquela semana.', 'Contas fixas (aluguel, royalties, impostos) aparecem todo mês sozinhas. Mudou o valor? Toque na conta e em ✏ Mudar valor. As que estão sem valor ficam no fim da lista.', 'As contas ficam na planilha "Lançamentos pendentes" e as fixas na cópia da franquia. A planilha oficial da franquia não é mexida por aqui.'] },
    fechamento: { t: 'Fechamento de caixa', p: ['Tire uma foto de cada relatório: Degust, Getnet, C6 e iFood (sem iFood no dia? toque em "Sem iFood hoje").', 'Cada lugar só aceita a foto do relatório certo: o nome (Getnet, C6…) precisa aparecer.', 'Com internet, o app lê e preenche. Se algum número estiver errado, toque em ✏ Corrigir números.', 'Teve saída ou entrada de dinheiro no caixa? Toque no botão e escreva o valor. Se não teve, não precisa tocar.', 'A abertura vem sozinha: é o que ficou no caixa no fechamento anterior. Se o Degust mostrar outro valor, explique o motivo.', 'As fotos têm que ser do mesmo dia do caixa. Se forem de outro dia, o app não deixa fechar: tire a foto certa ou mude a data.', 'Ficou caixa de dia anterior aberto? O app abre nele: feche esse primeiro e depois o de hoje.', 'Conte só o que tem na gaveta. O app mostra quanto fica no caixa (meta R$ 350, mínimo R$ 250) e quanto vai no envelope. Separou de outro jeito? Toque em ✏ Separei diferente e mude só essa nota: o app acerta o resto.', 'Vai dinheiro para depositar? Coloque no envelope transparente, feche com o lacre e tire a foto com o número do lacre e as notas em leque, só um número de cada nota à vista. O app lê o lacre e soma as notas; ninguém digita. Se não vai dinheiro, essa parte não aparece.', 'O app recusou a foto do envelope? Tire outra. Se recusar de novo, toque em "Enviar para conferência da Gestão". O caixa fecha normalmente.', 'Olhe a diferença do Total balcão. Se for grande, conte de novo; se continuar, explique o motivo.', 'Toque em Fechar caixa e depois em Enviar: o relatório e as fotos vão juntos para o grupo Financeiro. Errou e já enviou? Toque em ✏ Corrigir este fechamento.'] },
    banco: { t: 'Depósito bancário', p: ['Aparece na sua tela inicial quando a Gestão escolhe você para depositar.', 'Confira o número de cada lacre com a lista antes de sair.', 'O app mostra quantos boletos pagar e o valor de cada um. ✓ = o comprovante já está na lista.', 'Depois de depositar, toque em Tirar foto, com até 3 comprovantes na mesma foto, um ao lado do outro. O app separa cada um, lê o valor e a data e soma; ninguém digita.', 'Toque em Enviar comprovantes. Se a soma for diferente do valor dos envelopes, escreva a justificativa antes de enviar; a Gestão recebe o aviso com ela.', 'Ficou faltando um comprovante? O depósito continua na tela inicial até completar ou a Gestão conferir.'] },
    descarte: { t: 'Descarte', p: ['Digite as primeiras letras e TOQUE no item da lista.', 'Peso ou quantidade: o app mostra o campo certo para o item (kg para o que se pesa; unidade para lata, garrafa, pacote).', 'Toque no motivo.', 'Tire a foto do que vai ser descartado.', 'Toque em Enviar. Sem internet, ele fica guardado e vai sozinho depois.'] }
  };
  function abrirAjuda() {
    const tela = (location.hash || '#inicio').slice(1);
    const a = AJUDA[!usuario() ? 'quem' : ['entregas', 'pendencias'].includes(tela) && !ehGestao() ? tela + 'Equipe' : tela] || AJUDA.inicio;
    $('ajudaTitulo').textContent = '❓ ' + a.t;
    $('ajudaPassos').innerHTML = a.p.map(x => '<li>' + x + '</li>').join('');
    $('dlgAjuda').showModal();
  }

  // ---------- Quem está usando (entrada com PIN: js/equipe.js) ----------
  // sessao = { id, nome, papel: 'Equipe'|'Supervisora'|'Gestão', token, visto }. Saem sozinhas depois de paradas: equipe 5 min, Gestão e Supervisora 10 (Rodrigo, 01/01).
  // Quem saiu assim volta para a mesma tela ao entrar de novo (parou); a página não recarrega, então o que estava preenchido continua.
  const paradoMin = s => s.papel === 'Equipe' ? 5 : 10, SO_GESTAO = ['recados', 'pedido', 'embalagens', 'historico', 'financeiro', 'equipe', 'rotina'];
  const SO_DONO = ['financeiro', 'equipe', 'rotina', 'recados']; // a Supervisora não entra
  const lerSessao = () => { try { return JSON.parse(localStorage.getItem('sessao') || 'null'); } catch (e) { return null; } };
  const expirou = s => Date.now() - (s.visto || 0) > paradoMin(s) * 6e4 && !(window.Camera && Camera.aberta());
  function sessao() { const s = lerSessao(); return s && s.nome && !expirou(s) ? s : null; }
  function usuario() { return (sessao() || {}).nome || ''; }
  function ehGestao() { const s = sessao(); return !!s && s.papel !== 'Equipe'; }
  function ehDono() { const s = sessao(); return !!s && s.papel === 'Gestão'; }
  // Hortifruti direto ao fornecedor: Gestão sempre; Supervisora só se estiver ligado em Ajustes.
  function hortiDireto() { return ehDono() || (ehGestao() && !!(CONFIG.AJUSTES || {}).supHorti); }
  function podeEmbalagens() { return ehDono() || (ehGestao() && !!(CONFIG.AJUSTES || {}).supEmbalagens); }
  function entrar(s) { s.visto = Date.now(); localStorage.setItem('sessao', JSON.stringify(s)); localStorage.setItem('usuario', s.nome); mostrarUsuario(); if (s.token) { Fila.enviar(); carregarItens(); } } // o que esperava uma entrada pode ir agora
  function sair() { localStorage.removeItem('sessao'); localStorage.removeItem('usuario'); mostrarUsuario(); rota(); }
  function mostrarUsuario() {
    const el = $('nomeUsuario'), n = document.createElement('span'), p = document.createElement('small'); el.textContent = '';
    if (usuario()) { n.textContent = usuario(); p.textContent = ehDono() ? 'Gestão' : ehGestao() ? 'Supervisora' : 'Equipe'; el.append(n, p); }
    $('btnTrocar').hidden = !usuario(); $('btnAjustes').hidden = !ehDono(); }
  $('btnTrocar').onclick = () => { localStorage.removeItem('parou'); sair(); };
  function sairParado(s) {
    localStorage.setItem('parou', JSON.stringify({ id: s.id, hash: location.hash, y: window.scrollY }));
    if ($('confirma') && !$('confirma').hidden) $('confirmaNao').click(); // pergunta aberta: fica sem resposta (ao abrir o app a caixa ainda nem existe)
    if ($('dlgAjuda').open) $('dlgAjuda').close();
    sair(); toast('Saiu sozinho: ' + paradoMin(s) + ' min sem uso.');
  }
  // Depois do PIN: a mesma pessoa volta para onde estava; outra vai para a tela inicial.
  function voltar(id) {
    let p = null; try { p = JSON.parse(localStorage.getItem('parou') || 'null'); } catch (e) {}
    localStorage.removeItem('parou');
    const de = p && p.id === id ? p : null;
    window.App.voltando = !!de; location.hash = (de && de.hash) || '#inicio'; rota(); window.App.voltando = false;
    if (de && de.y) setTimeout(() => window.scrollTo(0, de.y), 150);
  }
  let tocou = 0;
  function mexeu() { conferirParado(); if (Date.now() - tocou < 15000) return; tocou = Date.now(); const s = sessao(); if (s) { s.visto = tocou; localStorage.setItem('sessao', JSON.stringify(s)); } }
  ['pointerdown', 'keydown', 'input'].forEach(ev => document.addEventListener(ev, mexeu, true));
  function conferirParado() { const s = lerSessao(); if (s && expirou(s)) sairParado(s); }
  setInterval(conferirParado, 20000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) conferirParado(); });
  // Nomes e ajustes vêm da aba Equipe da planilha (guardados no celular).
  function usarEquipe() {
    let q = null; try { q = JSON.parse(localStorage.getItem('equipe') || 'null'); } catch (e) {}
    CONFIG.USUARIOS = q ? q.pessoas.filter(p => p.ativo).map(p => p.nome) : [];
    CONFIG.AJUSTES = (q && q.ajustes) || {};
    const a = CONFIG.AJUSTES, por = (k, onde) => { if (a[k] != null) CONFIG[onde] = a[k]; };
    por('tolerancia', 'FECH_TOLERANCIA'); por('trocoMinimo', 'TROCO_MINIMO'); por('trocoPiso', 'TROCO_PISO'); por('justifica', 'FECH_JUSTIFICA'); por('prazos', 'PRAZO_ENTREGA'); por('entregaDias', 'ENTREGA_DIAS');
    $('barraTeste').hidden = !a.modoTeste;
    if (a.checklists) { const C = CONFIG.CHECKLISTS; C.abertura.itens = a.checklists.abertura; C.fechamento.itens = a.checklists.fechamento; C.limpezas = a.checklists.limpezas || {}; }
  }
  usarEquipe();
  $('btnAjuda').onclick = abrirAjuda;

  // ---------- Título fixo ----------
  // Mede o topo e o título da tela aberta, para o que é fixo ficar um embaixo do outro e nada parar escondido atrás.
  const topoEl = document.querySelector('.topo');
  function medirTopo() {
    const cab = document.querySelector('.tela:not([hidden]) > .cab-tela'), t = topoEl.offsetHeight, raiz = document.documentElement.style;
    raiz.setProperty('--topo', t + 'px'); raiz.setProperty('--cab', t + (cab && getComputedStyle(cab).position === 'sticky' ? cab.offsetHeight : 0) + 'px');
  }
  const olho = new ResizeObserver(medirTopo); olho.observe(topoEl); document.querySelectorAll('.cab-tela').forEach(c => olho.observe(c));

  // ---------- Rotas simples por # ----------
  function rota() {
    document.querySelectorAll('.tela').forEach(s => s.hidden = true);
    let tela = usuario() ? ((location.hash || '#inicio').slice(1)) : 'quem';
    if ((SO_GESTAO.includes(tela) && !ehGestao()) || (SO_DONO.includes(tela) && !ehDono()) || (tela === 'embalagens' && !podeEmbalagens())) tela = 'inicio';
    const el = $('tela-' + tela) || $('tela-inicio');
    el.hidden = false; medirTopo(); document.documentElement.classList.toggle('sem-puxar', tela === 'financeiro'); // no Financeiro, puxar para baixo não recarrega o app
    window.scrollTo(0, 0);
    document.dispatchEvent(new CustomEvent('tela', { detail: tela }));
    window.scrollTo(0, 0);
  }
  window.addEventListener('hashchange', rota);

  // Por que uma tela não carregou, em palavras simples (resposta que não é da planilha = script com erro ou fora do ar).
  function motivo(e) {
    if (!navigator.onLine || e instanceof TypeError) return 'sem conexão com a planilha';
    if (e instanceof SyntaxError) return 'a planilha não respondeu certo';
    return String((e && e.message) || 'erro na planilha').slice(0, 160);
  }

  // ---------- Aviso curto ----------
  let tt;
  function toast(msg) { const t = $('toast'); t.textContent = msg; t.hidden = false; clearTimeout(tt); tt = setTimeout(() => t.hidden = true, 3500); }

  // ---------- Lista de itens (guardada no celular para funcionar offline) ----------
  async function carregarItens() {
    let itens = JSON.parse(localStorage.getItem('itens') || '[]');
    if (usuario() && navigator.onLine && CONFIG.APPS_SCRIPT_URL) {
      try {
        const j = await ler('itens');
        if (j.ok && Array.isArray(j.itens)) { itens = j.itens; localStorage.setItem('itens', JSON.stringify(itens)); if (Array.isArray(j.det)) localStorage.setItem('itensDet', JSON.stringify(j.det)); }
      } catch (e) { /* usa a lista guardada */ }
    }
    return itens;
  }

  // ---------- Nome do produto e como ele vem ----------
  // O nome do Cadastro (coluna A, igual ao Trovers) é a chave de tudo: envios, histórico e fórmulas usam ele. Na tela aparece o "Nome no app"
  // (coluna X), com o detalhe embaixo ("pacote com 12", coluna Y) e as marcas (coluna Z) só para quem compra.
  let nomesTxt = null, nomes = {}, nomesRe = null;
  function tabelaNomes() {
    const t = localStorage.getItem('itensDet') || '[]';
    if (t !== nomesTxt) {
      nomesTxt = t; nomes = {}; JSON.parse(t).forEach(x => { nomes[x.n] = x; });
      const l = Object.keys(nomes).filter(n => nome(n) !== n || detalhe(n)).sort((a, b) => b.length - a.length).map(n => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
      nomesRe = l.length ? new RegExp('(^|[^\\p{L}\\d])(' + l.join('|') + ')(?![\\p{L}\\d])', 'gu') : null;
    }
    return nomes;
  }
  // Produto novo, ainda sem "Nome no app": tira só o "Pack c/12" do nome.
  const semPack = n => n.replace(/\s*(-\s*)?\b(pack|pacote|pct|cx)?\s*c\/\s*\d+/i, '').replace(/\s+/g, ' ').trim() || n;
  function nome(item) { const x = tabelaNomes()[item]; return x ? x.nome || semPack(x.n) : String(item == null ? '' : item); }
  function detalhe(item, un) {
    const x = tabelaNomes()[item], u = String((x && x.un) || un || '').trim(), c = String(item).match(/c\/\s*(\d+)/i);
    return (x && x.det) || (/^(un)?$/i.test(u) ? (c ? 'pacote com ' + c[1] : u && 'unidade') : u.replace(/^(\S+) (\d+)\s*(un)?$/i, '$1 com $2'));
  }
  const marcas = item => (tabelaNomes()[item] || {}).marcas || '';
  const comDetalhe = item => { const d = detalhe(item); return nome(item) + (d ? ' (' + d + ')' : ''); };
  // Textos prontos da planilha (avisos, Histórico): troca os nomes que estiverem no meio. comDet: põe o detalhe nas linhas "Item: 3" e "Item – 3".
  function trocarNomes(txt, comDet) {
    txt = String(txt == null ? '' : txt); tabelaNomes();
    return !nomesRe ? txt : txt.replace(nomesRe, (tudo, antes, n, pos) => {
      const linha = comDet && /(^|\n|[;•] ?)$/.test(txt.slice(0, pos) + antes) && /^(: | – )/.test(txt.slice(pos + tudo.length));
      return antes + (linha ? comDetalhe(n) : nome(n));
    });
  }

  // ---------- Dados do hortifruti/massas/fornecedores (guardados no celular) ----------

  // Foto reduzida (lado maior 1280 px, JPEG): usada por Descarte, Pendências etc.
  // Arquivo que não abre dá erro (com aviso): quem chama trata e deixa escolher outra.
  function reduzirFoto(arquivo, max, q) {
    return new Promise((ok, falhou) => {
      const img = new Image();
      img.onload = () => {
        const k = Math.min(1, (max || 1280) / Math.max(img.width, img.height));
        const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(img.src); ok(c.toDataURL('image/jpeg', q || 0.72));
      };
      img.onerror = () => { URL.revokeObjectURL(img.src); falhou(new Error('A foto não abriu')); };
      img.src = URL.createObjectURL(arquivo);
    });
  }

  // Igual, mas já avisa na tela; devolve '' se a foto não abriu.
  function lerFoto(arquivo, max, q) { return reduzirFoto(arquivo, max, q).catch(() => { toast('⚠ Não consegui abrir esta foto. Escolha outra ou tire de novo.'); return ''; }); }

  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
  // Pergunta do próprio app (a do navegador mostra o endereço do site).
  // titulo: aviso grande (diferença no caixa, data errada). Sem ele, é a pergunta normal.
  function confirmar(txt, sim, nao, titulo) {
    return new Promise(ok => {
      $('confirmaTit').textContent = titulo || ''; $('confirmaTit').hidden = !titulo; $('confirma').classList.toggle('grave', !!titulo);
      $('confirmaTxt').textContent = txt; $('confirmaSim').textContent = sim || '🗑 Apagar'; $('confirmaNao').textContent = nao || 'Voltar'; $('confirma').hidden = false;
      const fim = v => { $('confirma').hidden = true; $('confirmaSim').onclick = $('confirmaNao').onclick = null; ok(v); };
      $('confirmaSim').onclick = () => fim(true); $('confirmaNao').onclick = () => fim(false);
    });
  }
  // Aviso das contagens: o que falta contar (lista curta, para dar para ler).
  function textoFalta(itens) {
    const n = itens.length, mostra = itens.slice(0, 4).map(nome).join(', ') + (n > 4 ? ' e mais ' + (n - 4) : '');
    return `Falta contar ${n} ite${n > 1 ? 'ns' : 'm'}: ${mostra}. Se não tiver nenhum, coloque 0.`;
  }

  // ---------- Pedidos com a entrada do PIN (tudo que o app lê da planilha) ----------
  // Só com internet; a planilha confere quem está pedindo. Entrada vencida: volta para "Quem está usando?".
  // "Carregando" (status.js) só quando a pessoa precisa mesmo esperar para continuar (Rodrigo, 27/12): ao ler, no lugar dos dados; ao salvar, o cartão.
  // Vai por trás, sem mostrar nada: a leitura de fotos, o que está em POR_TRAS e SEM_ESPERA e a tela que já tem os dados (3º item de App.ler).
  const POR_TRAS = ['limite', 'itens', 'avisos', 'recadoImagem'], SEM_ESPERA = ['ciente', 'alertaFeito', 'recadoLi'], DA_LISTA = ['financeiro', 'vendas', 'resultado']; // avisos: js/inicio.js decide
  const calado = (acao, que) => acao !== 'ler' ? /^ler/.test(acao) || SEM_ESPERA.includes(acao) : POR_TRAS.includes(que) || (DA_LISTA.includes(que) && !$('fiMenu').hidden); // na lista do Financeiro ainda não se vê nada: espera só ao escolher (esperar)
  const BUSCA = { foto: 'a foto', contagem: 'a lista de itens', dados: 'a lista de itens', checklists: 'os checklists de hoje', dia: 'a rotina de hoje', recebimento: 'os fornecedores', fechamento: 'os caixas anteriores', embalagens: 'as embalagens', entregas: 'as entregas', pedido: 'o pedido', historico: 'o histórico', pendencias: 'as pendências', rotina: 'a sua rotina', recados: 'os avisos da equipe',
    banco: 'os depósitos', financeiro: 'as contas', vencimentos: 'as contas', vendas: 'as vendas', resultado: 'o resultado', relatorio: 'o relatório', caixa: 'o fluxo de caixa', conciliacao: 'a conferência', equipe: 'os ajustes', ajustes: 'os ajustes' };
  const buscar = que => Carrega.abrir('Buscando ' + (BUSCA[que] || 'os dados'), { modo: 'tela' });
  // Telas de consulta: o que foi lido há menos de 30 minutos, sem nada salvo depois, aparece na hora e é conferido por trás. Passou disso, espera o dado novo.
  const DE_VER = ['historico', 'entregas', 'financeiro', 'vendas', 'resultado', 'relatorio', 'caixa', 'conciliacao', 'rotina', 'banco', 'vencimentos', 'equipe'];
  let vistos = {}, salvouEm = 0;
  const chaveDe = (que, x) => usuario() + '/' + que + '/' + ((x || {}).mes || (x || {}).data || '');
  const jaTem = (dados, tem) => !!tem && (!DE_VER.includes(dados.que) || Date.now() - (vistos[chaveDe(dados.que, dados)] || 0) < 18e5);
  const mudou = () => { vistos = {}; salvouEm = Date.now(); }; // salvou alguma coisa: o que foi lido antes pode ter mudado
  const andando = {};
  async function comPin(acao, dados, id, tem) {
    const que = acao === 'ler' ? dados.que : '', ja = que && jaTem(dados, tem), solta = ja || calado(acao, que) ? () => {} : que ? buscar(que) : Carrega.abrir(acao === 'excluir' ? 'Excluindo' : 'Salvando');
    if (que && andando[que]) andando[que].solta(); // pediu de novo (outro mês, outro dia): o anterior não segura mais a tela
    const pediu = Date.now(), e = { p: pedir(acao, dados, id), solta, ja }; if (que) andando[que] = e; else if (!/^ler/.test(acao)) mudou();
    try {
      const j = await e.p;
      if (!que) { if (!/^ler/.test(acao)) mudou(); } else if (j.ok && andando[que] === e && pediu > salvouEm) [dados, j].forEach(x => { vistos[chaveDe(que, x)] = Date.now(); });
      return j;
    } finally { if (andando[que] === e) delete andando[que]; solta(); }
  }
  // A tela precisa de uma leitura que já está vindo por trás.
  function esperar(que) { const e = andando[que]; if (e && !e.ja) { const solta = e.solta = buscar(que); e.p.then(solta, solta); } }
  // Voltou para o que já tinha: o que estava vindo não segura mais a tela.
  const largar = que => { if (andando[que]) andando[que].solta(); };
  // Está digitando nesta tela: a lista nova só entra quando sair do campo, para não fechar o teclado.
  function semDigitar(tela) {
    const digita = () => { if (Camera.aberta()) return true; const c = document.activeElement; return !!c && $('tela-' + tela).contains(c) && /^(INPUT|SELECT|TEXTAREA)$/.test(c.tagName); };
    return new Promise(ok => { const ver = () => digita() ? setTimeout(ver, 300) : ok(); ver(); });
  }
  async function pedir(acao, dados, id) {
    await App.confirmado(); // PIN conferido no celular: espera a planilha confirmar
    const s = sessao();
    const r = await fetch(CONFIG.APPS_SCRIPT_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ acao, id, dados: Object.assign({}, dados, { token: (s || {}).token || '' }) }) });
    const j = await r.json(), agora = sessao();
    if (j.sessao && s && agora && agora.id === s.id) { sair(); toast('Digite o seu PIN de novo para continuar.'); }
    return j;
  }
  const token = () => (sessao() || {}).token || '';
  // tem: a tela já tem o que mostrar, então a leitura vai por trás.
  const ler = (que, mais, tem) => comPin('ler', Object.assign({ que }, mais), undefined, tem);

  window.App = { voltar, nome, detalhe, marcas, comDetalhe, trocarNomes, comPin, ler, esperar, largar, mudou, token, confirmado: () => Promise.resolve(), textoFalta, toast, confirmar, usuario, ehGestao, ehDono, hortiDireto, podeEmbalagens, sessao, entrar, sair, rota, usarEquipe, carregarItens, semDigitar, reduzirFoto, lerFoto, motivo };
  conferirParado(); mostrarUsuario(); rota(); Fila.atualizarBarra(); Fila.enviar(); if (usuario()) carregarItens();
})();
