// Ajustes (só Gestão): menu e painéis. Senhas e Equipe são desenhados por equipe.js; o resto fica aqui.
// Produtos, fornecedores, metas e taxas mudam a planilha (Ajustes.gs); caixa, horários e checklists ficam nos ajustes do app (Equipe.gs).
(function () {
  const $ = id => document.getElementById(id);
  const esc = t => String(t == null ? '' : t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const num = v => { const t = String(v == null ? '' : v).trim(); return t === '' ? NaN : Number((/^[1-9]\d{0,2}(\.\d{3})+(,|$)/.test(t) ? t.replace(/\./g, '') : t).replace(',', '.')); };
  const txt = v => v === '' || v == null ? '' : String(Math.round(v * 1000) / 1000).replace('.', ',');
  const pct = v => txt(Math.round(v * 10000) / 100);
  const semAcento = t => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const PAINEIS = [
    ['senhas', 'Senhas', 'Escolha a pessoa.'],
    ['equipe', 'Equipe', 'Toque no nome para ver os botões.'],
    ['produtos', 'Produtos', 'Toque no produto para mudar.'],
    ['fornecedores', 'Fornecedores', 'Toque no fornecedor para mudar.'],
    ['metas', 'Metas do CMV', 'Porcentagem das vendas do mês.'],
    ['taxas', 'Taxas', 'Usadas em Vendas e no DRE.'],
    ['caixa', 'Caixa', ''],
    ['massas', 'Massas', 'Usado para dizer quantos baldes rodar.'],
    ['checklists', 'Checklists', 'Toque num item para mudar.'],
    ['horarios', 'Horários dos avisos', 'Toque para mudar a hora e os dias.'],
    ['teste', 'Modo teste', 'Ligado: fecha o caixa sem o envelope em mãos e mostra a faixa de teste para todos.']
  ];
  const DIAS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
  let painel = '', dados = null, pedido = 0, ocupado = false, busca = '', item = null, chk = null, lista = 'abertura', dia = 1, mudou = false;

  const campo = (id, rot, valor, sub, tipo) => '<div class="aj-campo"><label for="' + id + '">' + rot + (sub ? '<small>' + sub + '</small>' : '') + '</label><input id="' + id + '" class="campo" inputmode="' + (tipo || 'decimal') + '" autocomplete="off" value="' + esc(valor) + '"></div>';
  const form = (corpo, bot) => '<div class="fi-grupo aj-form">' + corpo + '<button type="button" class="btn-principal" data-aj-salvar>' + (bot || '✓ Salvar') + '</button></div>';
  const texto = (id, rot, v, dica) => '<label for="' + id + '">' + rot + '</label><input id="' + id + '" class="campo" maxlength="80" autocomplete="off" placeholder="' + dica + '" value="' + esc(v) + '">';
  const escolha = (id, rot, l, v, vazio) => '<label for="' + id + '">' + rot + '</label><select id="' + id + '" class="campo">' + (vazio ? '<option value="">' + vazio + '</option>' : '') + l.map(x => '<option' + (x === v ? ' selected' : '') + '>' + esc(x) + '</option>').join('') + '</select>';
  // Dias da semana: toca para ligar e desligar (dentro de um formulário).
  const escolheDias = (rot, l, id) => '<fieldset class="aj-semana"' + (id ? ' id="' + id + '"' : '') + '><legend>' + rot + '</legend><div class="aj-dias">' + DIAS.map((n, i) => '<button type="button" class="aba" data-liga="' + i + '" aria-pressed="' + l.includes(i) + '">' + n + '</button>').join('') + '</div></fieldset>';
  const diasLidos = id => [...$(id || 'ajCorpo').querySelectorAll('[data-liga][aria-pressed="true"]')].map(b => +b.dataset.liga);
  const aj = () => ((App.equipe.dados() || {}).ajustes) || {};

  function desenhar() {
    const p = PAINEIS.find(x => x[0] === painel);
    $('ajTit').textContent = item ? item.novo ? painel === 'fornecedores' ? 'Novo fornecedor' : 'Novo produto' : item.item ? App.nome(item.item) : item.nome : p ? p[1] : 'Ajustes';
    $('ajDica').textContent = p && !item ? p[2] : ''; $('ajDica').hidden = !$('ajDica').textContent;
    $('ajSair').hidden = !!p; $('ajVoltar').hidden = !p; $('ajVoltar').textContent = item ? '◀ ' + p[1] : '◀ Ajustes';
    $('ajMenu').hidden = !!p; $('eqSenhas').hidden = painel !== 'senhas'; $('eqLista').hidden = painel !== 'equipe'; $('ajCorpo').hidden = !p || painel === 'senhas' || painel === 'equipe';
    if (!p) { $('ajMenu').className = gradeDe(PAINEIS.length); $('ajMenu').innerHTML = PAINEIS.map(x => '<button type="button" class="botao" data-p="' + x[0] + '">' + icone(x[0]) + '<b>' + x[1] + '</b></button>').join(''); return; }
    const f = { produtos, fornecedores, metas: () => porcento('metas'), taxas: () => porcento('taxas'), caixa, massas: massasP, checklists, horarios, teste: testeP }[painel];
    if (f) $('ajCorpo').innerHTML = ['produtos', 'fornecedores', 'metas', 'taxas'].includes(painel) && !dados ? '' : f();
  }

  /* ---------- Produtos ---------- */
  const linhaProduto = p => '<button type="button" class="aj-item sem-ico" data-item="' + esc(p.item) + '"><span><b>' + esc(App.nome(p.item)) + '</b><small>' + esc(App.detalhe(p.item)) + ' · ' + esc(p.forn) + (p.pede || p.fixo ? '' : ' · ✕ fora do pedido') + '</small></span><span class="num2">' + txt(p.min) + ' / ' + txt(p.alvo) + '<small>mín / alvo</small></span></button>';
  function achados() { const b = semAcento(busca).split(/\s+/).filter(Boolean); return dados.produtos.filter(p => { const t = semAcento(p.item + ' ' + App.nome(p.item) + ' ' + p.marcas + ' ' + p.forn); return b.every(x => t.includes(x)); }); }
  const listaProdutos = () => { const l = achados(); return l.length ? '<div class="fi-grupo">' + l.map(linhaProduto).join('') + '</div>' : '<p class="info">Nenhum produto com esse nome.</p>'; };
  function produtos() {
    if (!item) return '<input id="ajBusca" class="campo" type="search" placeholder="Buscar produto ou fornecedor" autocomplete="off" aria-label="Buscar" value="' + esc(busca) + '" style="margin-bottom:12px"><button type="button" class="btn-acao forte" data-novo style="width:100%;margin-bottom:12px">+ Novo produto</button><div id="ajAchados">' + listaProdutos() + '</div>';
    const n = item.novo, fixos = dados.produtos.filter(p => p.fixo).map(p => p.forn).concat('Ricco'), forns = dados.fornecedores.map(f => f.nome).filter(x => n ? x !== 'Interno' : fixos.includes(x) === item.fixo || x === item.forn);
    const semLista = item.quiosque === undefined;
    return form(texto('ajNome', n ? 'Nome' : 'Nome no app', nomeDe(item), n ? 'Creme de Avelã' : '') + texto('ajDet', 'Como vem', detDe(item), 'pacote com 12') + texto('ajMarcas', 'Marcas', item.marcas, 'Tirolez, Vigor ou Quatá') +
      escolha('ajForn', 'Fornecedor', forns, item.forn, n && 'Escolher') + (n ? escolha('ajCat', 'Categoria', dados.categorias, '', 'Escolher') : '') +
      campo('ajMin', 'Mínimo', txt(item.min), 'abaixo disso, avisa') + campo('ajAlvo', 'Alvo', txt(item.alvo), 'até quanto comprar') + campo('ajMult', 'Compra de quanto em quanto', txt(item.mult), esc(n ? '' : item.un)) +
      (n ? campo('ajCusto', 'Preço de compra', '', 'de 1, em R$, se souber') : '') +
      '<div id="ajComum"' + (item.fixo ? ' hidden' : '') + '>' + escolha('ajPede', 'Entra no pedido?', ['Sim', 'Não'], item.pede ? 'Sim' : 'Não') + escolha('ajConta', 'Quem conta?', ['Equipe', 'Gestão'], item.conta) + escolha('ajLocal', 'Onde fica na contagem?', dados.locais.includes(item.local) ? dados.locais : dados.locais.concat(item.local), item.local) + '</div>' +
      (semLista && dados.listas.length ? escolha('ajLista', 'Lista do depósito', [NAO_LISTA].concat(dados.listas), NAO_LISTA) : '') +
      '<div id="ajQuiCx"' + (semLista ? ' hidden' : '') + '>' + (semLista ? '' : campo('ajId0', 'Ideal no quiosque: segunda a quinta', txtI(item, 0), 'vazio = só se precisar') + campo('ajId1', 'Ideal no quiosque: sexta a domingo', txtI(item, 1), 'vazio = só se precisar')) + '</div>' +
      (n || nomeDe(item) === item.item ? '' : '<p class="nota">No Trovers: ' + esc(item.item) + '</p>'), n ? '✓ Cadastrar' : '');
  }
  const txtI = (p, i) => p.ideal && p.ideal[i] != null ? txt(p.ideal[i]) : '';
  const NAO_LISTA = 'Não aparece', nomeDe = p => p.novo ? '' : p.nome || App.nome(p.item), detDe = p => p.novo ? '' : p.det || App.detalhe(p.item);
  const FIXOS = ['Eco Frutas', 'Irineu Citrus', 'Ricco']; // hortifruti: tem tela própria, sem "quem conta" nem local
  /* ---------- Fornecedores ---------- */
  const prazo = n => { const p = (aj().prazos || {})[n]; return p == null ? 1 : p; };
  const entrega = n => (aj().entregaDias || {})[n] || [], diasT = l => l.map(i => DIAS[i]).join(', ');
  const dd = n => n + (n === 1 ? ' dia' : ' dias');
  const diasForn = f => String(f.dias || '').split(/,\s*/).map(x => DIAS.indexOf(x)).filter(x => x >= 0);
  function fornecedores() {
    if (!item) return '<button type="button" class="btn-acao forte" data-novo style="width:100%;margin-bottom:12px">+ Novo fornecedor</button><div class="fi-grupo">' + dados.fornecedores.filter(f => f.nome !== 'Interno').map(f => '<button type="button" class="aj-item sem-ico" data-item="' + esc(f.nome) + '"><span><b>' + esc(f.nome) + '</b><small>' + [f.zap ? esc(f.zap) : '⚠ sem WhatsApp', f.contato && esc(f.contato), f.pede || f.propria ? '' : '✕ fora do pedido'].filter(Boolean).join(' · ') + '</small></span><span class="num2">' + (entrega(f.nome).length ? diasT(entrega(f.nome)) : dd(prazo(f.nome))) + '<small>de entrega</small></span></button>').join('') + '</div>';
    const n = item.novo;
    return form((n ? texto('ajNome', 'Nome', '', 'como você chama') : '') + texto('ajCurto', 'Nome curto', n ? '' : item.curto, 'aparece nas listas do app') +
      '<label for="ajZap">WhatsApp (DDD e número)</label><input id="ajZap" class="campo" inputmode="tel" autocomplete="off" value="' + esc(item.zap) + '">' + texto('ajContato', 'Falar com', item.contato, 'nome do vendedor') +
      (item.propria ? '<p class="nota">O pedido deste fornecedor é feito na tela ' + (item.nome === 'Caixamix' ? 'Embalagens' : 'Hortifruti e Massas') + '.</p>' : escolha('ajPede', 'Aparece no Pedido?', ['Sim', 'Não'], item.pede ? 'Sim' : 'Não')) +
      escolheDias('Dias de fazer pedido', diasForn(item), 'ajDiasPed') +
      campo('ajPrazo', 'Prazo de entrega', n ? 1 : prazo(item.nome), 'em dias', 'numeric') + escolheDias('Só entrega em (vazio = qualquer dia)', n ? [] : entrega(item.nome), 'ajDiasEnt') + campo('ajMinimo', 'Pedido mínimo', item.minimo ? txt(item.minimo) : '', 'R$, se tiver') +
      texto('ajPaga', 'Como paga', item.paga, 'boleto 28 dias, Pix…') + '<label for="ajObs">Observação</label><textarea id="ajObs" class="campo" rows="2" maxlength="200">' + esc(item.obs) + '</textarea>', n ? '✓ Cadastrar' : '') +
      (n ? '' : '<div class="eq-acoes">' + (item.itens ? '<button type="button" class="btn-acao" data-verprod>Ver ' + (item.itens === 1 ? '1 produto' : 'os ' + item.itens + ' produtos') + '</button>' : item.propria ? '' : '<button type="button" class="btn-acao" data-excforn>🗑 Excluir fornecedor</button>') + '</div>');
  }
  /* ---------- Metas e taxas ---------- */
  const nomeP = x => { const n = x.c || x.nome; return painel === 'metas' ? n.charAt(0) + n.slice(1).toLowerCase() : n; };
  const ehEmb = x => /^EMBALAGE/i.test(x.c), semEmb = v => dados.metas.reduce((s, x, i) => s + (ehEmb(x) ? 0 : v[i]), 0);
  // Divide a meta total entre as categorias, na proporção das metas gravadas hoje. Embalagens não muda. O que sobra do arredondamento vai na maior.
  function dividir(total) {
    const l = dados.metas, hoje = semEmb(l.map(x => x.p)); if (!(hoje > 0) || !(total > 0)) return null;
    const v = l.map(x => ehEmb(x) ? Math.round(x.p * 1e4) : Math.round(x.p / hoje * total * 100)), k = l.reduce((m, x, i) => ehEmb(x) || (m >= 0 && l[m].p >= x.p) ? m : i, -1);
    v[k] += Math.round(total * 100) - semEmb(v); return v.map(x => x / 100);
  }
  function porcento(q) {
    const l = dados[q]; if (!l.length) return '<p class="aviso">Não consegui ler ' + (q === 'metas' ? 'as metas na cópia da franquia' : 'a aba "Taxas"') + '.</p>';
    return form((q === 'metas' ? '<div class="aj-campo total"><label for="ajTudo">Meta total sem embalagens<small>% das vendas. Mude aqui e o app divide entre as categorias, pelo peso que cada uma tem hoje</small></label><input id="ajTudo" class="campo" inputmode="decimal" autocomplete="off" value="' + pct(semEmb(l.map(x => x.p))) + '"></div>' : '') + l.map((x, i) => campo('ajP' + i, esc(nomeP(x)), pct(x.p), '%')).join('') + (q === 'metas' ? '<p class="nota forte">Total: <span id="ajTotal">' + pct(l.reduce((s, x) => s + x.p, 0)) + '</span>%, com embalagens</p>' : ''));
  }
  /* ---------- Caixa e horários ---------- */
  const testeP = () => form('<label for="ajTeste">O app está em teste?</label><select id="ajTeste" class="campo"><option value="sim">Sim, é teste</option><option value="nao"' + (aj().modoTeste ? '' : ' selected') + '>Não, a loja já usa de verdade</option></select>');
  const caixa = () => form(campo('ajMeta', 'Troco que deve ficar', txt(aj().trocoMinimo), 'meta, em R$') + campo('ajPiso', 'Mínimo para fechar', txt(aj().trocoPiso), 'com menos, o app não fecha') + campo('ajTol', 'Avisar diferença a partir de', txt(aj().tolerancia), 'R$') + campo('ajJust', 'Exigir explicação a partir de', txt(aj().justifica), 'R$'));
  const plano = () => Object.assign({ venda: [110, 115, 115, 105, 115, 110, 115], balde: 75, folga: 60, max: 3 }, aj().massaPlano); // igual a Massas.gs
  const SEMANA = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
  const massasP = () => { const p = plano(); return form(p.venda.map((v, i) => campo('ajV' + i, SEMANA[i], txt(v), 'massas vendidas')).join('') + campo('ajBalde', 'Massas por balde', txt(p.balde), 'com 5 rodadas reais, vale a média delas') + campo('ajFolga', 'Folga', txt(p.folga), 'massas de sobra') + campo('ajMax', 'Máximo de baldes por dia', txt(p.max), '')); };
  // Rotinas: hora com fração (20.5 = 20h30); null = não cobra. Regras em Rotinas.gs.
  const ROTS = [['abertura', 'Checklist de abertura'], ['horti', 'Hortifruti'], ['massas', 'Massas'], ['fechamento', 'Checklist de fechamento'], ['caixa', 'Fechamento de caixa'], ['limpeza', 'Limpeza do dia'], ['contagem', 'Contagem semanal']];
  // Tarefas a que um alerta novo pode ser ligado: as que o app sabe quando foram feitas. Mesma lista de AL_TAREFAS em Rotinas.gs.
  const TAR = ROTS.slice(0, 4).concat([ROTS[5], ['deposito', 'Buscar no depósito'], ['recebimento', 'Recebimento'], ['descarte', 'Descarte'], ['contagem', 'Contagem semanal'], ROTS[4]]), tarN = t => (TAR.find(x => x[0] === t) || [])[1] || '';
  const TODOS = [0, 1, 2, 3, 4, 5, 6];
  const rot = k => ((aj().rotinas || {})[k]) || { ate: k === 'abertura' ? aj().aberturaAte : k === 'massas' ? aj().massasAte : null, antes: k === 'massas' ? 4 : 0, dias: TODOS };
  const horaTxt = v => { const m = Math.round(v * 60); return Math.floor(m / 60) + 'h' + (m % 60 ? String(m % 60).padStart(2, '0') : ''); };
  // De meia em meia hora, das 5h às 23h30, mais a hora que já estava.
  const horas = v => { const l = Array.from({ length: 38 }, (_, i) => 5 + i / 2); if (!l.includes(v)) l.push(v); return l.sort((a, b) => a - b).map(h => '<option value="' + h + '"' + (h === v ? ' selected' : '') + '>' + horaTxt(h) + '</option>').join(''); };
  const diasTxt = l => l.length === 7 ? 'todos os dias' : l.map(i => DIAS[i].toLowerCase()).join(', '), antesTxt = n => n ? n + (n === 1 ? ' hora antes' : ' horas antes') : 'só quando atrasar';
  const alertas = () => aj().alertas || [];
  // Limpeza: os dias vêm da lista de Checklists › Limpeza, não daqui.
  const diasLimpeza = () => { const l = TODOS.filter(i => ((CONFIG.CHECKLISTS.limpezas || {})[i] || []).length); return l.length ? diasTxt(l) : 'nenhuma limpeza na lista'; };
  const dmUso = d => d ? d.split('-').reverse().join('/') : '';
  function horarios() {
    if (!item) return '<button type="button" class="btn-acao forte" data-novo style="width:100%;margin-bottom:12px">+ Novo alerta</button><div class="fi-grupo"><button type="button" class="aj-item sem-ico" data-rot="uso"><span><b>Começo do uso na loja</b><small>antes desse dia, nenhuma rotina é cobrada</small></span><span class="num2">' + (aj().inicioUso ? dmUso(aj().inicioUso) : '<small>sem data</small>') + '</span></button>' + ROTS.concat(alertas().map(x => [x.k, esc(x.n || tarN(x.tar)), x])).map(([k, n, x]) => { const r = x || rot(k), cobra = r.ate != null; return '<button type="button" class="aj-item sem-ico" data-rot="' + k + '"><span><b>' + n + '</b><small>' + (x ? (x.tar ? 'alerta de ' + tarN(x.tar) + ' · ' : '⚠ toque e escolha a tarefa · ') : '') + (k === 'limpeza' ? diasLimpeza() : diasTxt(r.dias)) + (cobra && r.antes ? ' · lembra ' + antesTxt(r.antes) : '') + '</small></span><span class="num2">' + (cobra ? horaTxt(r.ate) : '<small>sem hora</small>') + '</span></button>'; }).join('') +
      '<button type="button" class="aj-item sem-ico" data-rot="sup"><span><b>Hortifruti da supervisora</b><small>quem manda ao fornecedor</small></span><span class="num2"><small>' + (aj().supHorti ? 'manda direto' : 'passa por mim') + '</small></span></button>' +
      '<button type="button" class="aj-item sem-ico" data-rot="supEmb"><span><b>Embalagens da supervisora</b><small>quem conta e pede</small></span><span class="num2"><small>' + (aj().supEmbalagens ? 'ela também' : 'só eu') + '</small></span></button>' +
      '<button type="button" class="aj-item sem-ico" data-rot="margem"><span><b>Margem da contagem</b><small>diferença menor que isso não é cobrada</small></span><span class="num2"><small>' + aj().difPct + '% ou ' + txt(aj().difMin) + '</small></span></button></div>';
    if (item.rot === 'margem') return form(campo('ajPct', 'Margem em %', txt(aj().difPct), 'do que deveria ter') + campo('ajDif', 'Ou em unidades, pacotes ou kg', txt(aj().difMin), 'vale o que for maior'));
    if (item.rot === 'uso') return form('<label for="ajUso">Em que dia a loja começa a usar o app?</label><input id="ajUso" class="campo" type="date" data-vazio value="' + esc(aj().inicioUso || '') + '"><p class="nota">Desse dia em diante, o app cobra as rotinas e mostra o que ficou sem fazer. Sem data, não cobra nada.</p>');
    if (item.rot === 'sup') return form('<label for="ajSup">Supervisora manda o hortifruti direto?</label><select id="ajSup" class="campo"><option value="nao">Não, passa por mim</option><option value="sim"' + (aj().supHorti ? ' selected' : '') + '>Sim</option></select>');
    if (item.rot === 'supEmb') return form('<label for="ajSupEmb">Supervisora conta e pede as embalagens?</label><select id="ajSupEmb" class="campo"><option value="nao">Não, só eu</option><option value="sim"' + (aj().supEmbalagens ? ' selected' : '') + '>Sim, ela também</option></select>');
    const al = item.al, r = al || rot(item.rot), cobra = r.ate != null, l = [0, 1, 2, 3, 4, 5, 6, 8]; if (!l.includes(r.antes)) l.push(r.antes);
    const nomeAl = al ? '<label for="ajTar">Qual tarefa?</label><select id="ajTar" class="campo">' + (al.tar ? '' : '<option value="">Escolha a tarefa</option>') + TAR.map(([k, n]) => '<option value="' + k + '"' + (k === al.tar ? ' selected' : '') + '>' + n + '</option>').join('') + '</select><label for="ajNome">Texto do aviso (opcional)</label><input id="ajNome" class="campo" maxlength="40" autocomplete="off" placeholder="Se deixar vazio, vai o nome da tarefa" value="' + esc(al.n) + '">' : '';
    return form(nomeAl + '<label for="ajCobra"' + (al ? ' hidden' : '') + '>Avisar quando atrasar?</label><select id="ajCobra" class="campo"' + (al ? ' hidden' : '') + '><option value="sim">Sim</option><option value="nao"' + (cobra ? '' : ' selected') + '>Não avisar</option></select>' +
      '<div id="ajHoraCx"' + (cobra ? '' : ' hidden') + '><div class="aj-campo"><label for="ajHora">Fazer até<small>depois disso, fica atrasado</small></label><select id="ajHora" class="campo">' + horas(cobra ? r.ate : 21) + '</select></div>' +
      '<label for="ajAntes">Lembrar a equipe antes?</label><select id="ajAntes" class="campo">' + l.map(n => '<option value="' + n + '"' + (n === r.antes ? ' selected' : '') + '>' + (n ? antesTxt(n) : 'Não, só quando atrasar') + '</option>').join('') + '</select></div>' +
      (item.rot === 'limpeza' ? '<p class="nota">Dias: ' + diasLimpeza() + '. Para mudar os dias ou as limpezas, vá em Ajustes › Checklists › Limpeza. Você só vê o aviso quando atrasa.</p>' : escolheDias('Em que dias tem que fazer', r.dias)), al && !al.k ? '✓ Incluir' : '') + (al ? '<p class="nota">A equipe vê o aviso na tela inicial. O toque abre a tarefa, e o aviso sai sozinho quando ela é feita no dia. Não é tarefa do app? Inclua em Ajustes › Checklists ou crie um lembrete em Pendências.</p>' : '') +
      (al && al.k ? '<div class="eq-acoes"><button type="button" class="btn-acao" data-excalerta>🗑 Excluir alerta</button></div>' : '');
  }
  /* ---------- Checklists ---------- */
  const copia = o => JSON.parse(JSON.stringify(o));
  function atuais() { const C = CONFIG.CHECKLISTS, l = {}; DIAS.forEach((_, i) => { l[i] = copia((C.limpezas || {})[i] || []); }); return { abertura: copia(C.abertura.itens), fechamento: copia(C.fechamento.itens), limpezas: l }; }
  const daVez = () => lista === 'limpezas' ? chk.limpezas[dia] : chk[lista];
  let editando = -1;
  function checklists() {
    if (!chk) chk = atuais();
    const l = daVez(), abas = [['abertura', 'Abertura'], ['fechamento', 'Fechamento'], ['limpezas', 'Limpeza']];
    const ed = (x, i) => '<div class="aj-chk" style="display:block"><label for="ajItTxt">O que fazer</label><textarea id="ajItTxt" class="campo" rows="2" maxlength="140">' + esc(x.t) + '</textarea>' +
      '<label for="ajItFoto">Precisa de foto?</label><select id="ajItFoto" class="campo"><option value="nao">Não</option><option value="sim"' + (x.foto ? ' selected' : '') + '>📷 Sim</option></select>' +
      '<div class="eq-acoes"><button type="button" class="btn-acao forte" data-c="ok">✓ OK</button>' + (i ? '<button type="button" class="btn-acao" data-c="sobe">▲ Subir</button>' : '') + (i < l.length - 1 ? '<button type="button" class="btn-acao" data-c="desce">▼ Descer</button>' : '') + '<button type="button" class="btn-acao" data-c="tira">🗑 Tirar</button></div></div>';
    return '<div class="abas tres" role="tablist">' + abas.map(([k, n]) => '<button type="button" class="aba" role="tab" data-l="' + k + '" aria-selected="' + (k === lista) + '">' + n + '</button>').join('') + '</div>' +
      (lista === 'limpezas' ? '<div class="aj-dias" role="tablist">' + DIAS.map((n, i) => '<button type="button" class="aba" role="tab" data-dia="' + i + '" aria-selected="' + (i === dia) + '">' + n + '</button>').join('') + '</div>' : '') +
      '<div class="fi-grupo aj-form">' + (l.length ? l.map((x, i) => i === editando ? ed(x, i) : '<div class="aj-chk"><button type="button" class="txt" data-i="' + i + '">' + esc(x.t) + '</button><span>' + (x.foto ? '📷' : '') + '</span></div>').join('') : '<p class="info">Nada neste dia.</p>') +
      '<button type="button" class="btn-acao" data-c="novo" style="width:100%;margin-top:10px">+ Novo item</button></div>' +
      (mudou ? '<button type="button" class="btn-principal" data-aj-salvar>✓ Salvar as listas</button>' : '');
  }
  // Guarda o que está sendo digitado antes de trocar de item ou de aba. Item sem texto sai da lista.
  function fecharItem() {
    if (editando < 0 || !$('ajItTxt')) return; const l = daVez(), t = $('ajItTxt').value.replace(/\s+/g, ' ').trim(), foto = $('ajItFoto').value === 'sim', a = l[editando];
    if (!t) l.splice(editando, 1); else { if (a.t !== t || !!a.foto !== foto) mudou = true; l[editando] = foto ? { t, foto: true } : { t }; }
    editando = -1;
  }
  function cliqueLista(e) {
    const it = e.target.closest('[data-i]'), ab = e.target.closest('[data-l]'), di = e.target.closest('[data-dia]'), c = e.target.closest('[data-c]');
    if (!it && !ab && !di && !c) return;
    const era = editando, antes = daVez().length; fecharItem(); const l = daVez(), saiu = l.length < antes;
    if (ab) lista = ab.dataset.l; if (di) dia = +di.dataset.dia;
    if (it) editando = +it.dataset.i - (saiu && era < +it.dataset.i ? 1 : 0);
    if (c && c.dataset.c === 'novo') { l.push({ t: '' }); editando = l.length - 1; }
    if (c && c.dataset.c === 'tira' && !saiu) { l.splice(era, 1); mudou = true; }
    if (c && (c.dataset.c === 'sobe' || c.dataset.c === 'desce') && !saiu) { const n = era + (c.dataset.c === 'sobe' ? -1 : 1), x = l[era]; l[era] = l[n]; l[n] = x; editando = n; mudou = true; }
    desenhar(); if (c && c.dataset.c === 'novo') $('ajItTxt').focus();
  }

  /* ---------- Salvar ---------- */
  // Monta o que mudou, pergunta e grava. m = [['Mínimo', antes, depois], ...]
  async function confirmar(titulo, m) {
    const l = m.filter(x => String(x[1]) !== String(x[2])); if (!l.length) { App.toast('Nada mudou.'); return false; }
    return App.confirmar('Tem certeza?\n\n' + titulo + '\n' + l.map(x => '• ' + x[0] + ': ' + (x[1] === '' ? '(vazio)' : x[1]) + ' → ' + (x[2] === '' ? '(vazio)' : x[2])).join('\n'), '✓ Salvar', 'Voltar');
  }
  // Nome, detalhe e marcas valem na hora em todas as telas deste celular; os outros pegam ao abrir o app.
  function chegou(j) { dados = j; localStorage.setItem('itensDet', JSON.stringify(j.produtos.map(p => ({ n: p.item, un: p.un, f: p.forn, nome: p.nome, det: p.det, marcas: p.marcas })))); }
  async function naPlanilha(d) {
    if (ocupado) return; if (!navigator.onLine) return App.toast('⚠ Precisa de internet para mudar os ajustes.');
    ocupado = true; let j; const novoProduto = item && item.novo && painel === 'produtos';
    try { j = await App.comPin('ajuste', d); } catch (e) { ocupado = false; return App.toast('⚠ Sem conexão. Confira se mudou e tente de novo.'); }
    ocupado = false; if (j.sessao) return; if (!j.ok) return App.toast('⚠ ' + (j.erro || 'Não consegui salvar.'));
    chegou(j); if (j.ajustes) App.equipe.ajustes(j.ajustes); if (novoProduto) busca = d.nome; item = null; desenhar(); window.scrollTo(0, 0); App.toast('✓ Salvo.');
  }
  async function noApp(d) {
    if (ocupado) return; ocupado = true;
    try { if (await App.equipe.adm(d, 'Salvo.')) { chk = null; item = null; mudou = false; editando = -1; desenhar(); window.scrollTo(0, 0); } } finally { ocupado = false; }
  }
  async function excluirForn() {
    const nome = item.nome; if (await App.confirmar('Tem certeza que quer excluir este fornecedor?\n\n' + nome + '\n\nEle sai do Cadastro e das listas do app. O que já foi pedido ou recebido continua no histórico.', '🗑 Excluir', 'Voltar')) naPlanilha({ op: 'fornecedorExcluir', nome });
  }
  async function excluirAlerta() {
    if (await App.confirmar('Tem certeza que quer excluir este alerta?\n\n' + (item.al.n || tarN(item.al.tar)) + '\n\nEle também sai do Histórico do dia.', '🗑 Excluir', 'Voltar')) noApp({ op: 'alerta', alerta: { k: item.al.k }, excluir: true });
  }
  async function salvar() {
    const v = id => num($(id).value), ruim = t => App.toast('⚠ ' + t);
    if (painel === 'produtos') {
      const lido = id => $(id).value.replace(/\s+/g, ' ').trim(), n = item.novo, comum = !$('ajComum').hidden, lista = $('ajLista') && $('ajLista').value !== NAO_LISTA ? $('ajLista').value : '';
      const d = { op: n ? 'novo' : 'produto', item: item.item, nome: lido('ajNome'), det: lido('ajDet'), marcas: lido('ajMarcas'), min: v('ajMin'), alvo: v('ajAlvo'), mult: v('ajMult'), forn: $('ajForn').value, pede: comum ? $('ajPede').value === 'Sim' : item.pede,
        conta: comum ? $('ajConta').value : undefined, local: comum ? $('ajLocal').value : undefined, lista: lista || undefined, ideal: item.quiosque !== undefined && $('ajId0') ? [0, 1].map(i => lido('ajId' + i) ? v('ajId' + i) : null) : undefined };
      if (!d.nome) return ruim(n ? 'Escreva o nome.' : 'O nome não pode ficar vazio.');
      if (n) { d.categoria = $('ajCat').value; d.custo = lido('ajCusto') ? v('ajCusto') : 0; if (!d.det) return ruim('Escreva como vem: pacote com 12, kg, unidade…'); if (!d.forn) return ruim('Escolha o fornecedor.'); if (!d.categoria) return ruim('Escolha a categoria.'); if (!(d.custo >= 0)) return ruim('Confira o preço.'); }
      if (d.ideal && !d.ideal.every(x => x === null || x >= 0)) return ruim('Confira a quantidade ideal.');
      if (!(d.min >= 0) || !(d.alvo >= 0) || !(d.mult > 0)) return ruim('Confira os números.'); if (d.alvo < d.min) return ruim('O alvo não pode ser menor que o mínimo.');
      const sn = x => x ? 'Sim' : 'Não';
      if (n) {
        if (await App.confirmar('Tem certeza que quer cadastrar este produto?\n\n' + [d.nome + ' (' + d.det + ')', d.marcas && 'Marcas: ' + d.marcas, 'Fornecedor: ' + d.forn, 'Categoria: ' + d.categoria, 'Mínimo ' + txt(d.min) + ', alvo ' + txt(d.alvo) + ', de ' + txt(d.mult) + ' em ' + txt(d.mult), d.custo && 'Preço: R$ ' + d.custo.toFixed(2).replace('.', ','), comum && 'Entra no pedido: ' + sn(d.pede), comum && 'Conta: ' + d.conta + ', em ' + d.local, d.lista && 'Lista do depósito: ' + d.lista].filter(Boolean).join('\n• '), '✓ Cadastrar', 'Voltar')) naPlanilha(d);
        return;
      }
      if (await confirmar(App.comDetalhe(item.item), [['Nome', nomeDe(item), d.nome], ['Como vem', detDe(item), d.det], ['Marcas', item.marcas, d.marcas], ['Mínimo', txt(item.min), txt(d.min)], ['Alvo', txt(item.alvo), txt(d.alvo)], ['De quanto em quanto', txt(item.mult), txt(d.mult)], ['Fornecedor', item.forn, d.forn], ['Entra no pedido', sn(item.pede), sn(d.pede)],
        ['Lista do depósito', NAO_LISTA, d.lista || NAO_LISTA], ['Ideal seg a qui', txtI(item, 0) || 'se precisar', d.ideal ? txtI(d, 0) || 'se precisar' : txtI(item, 0) || 'se precisar'], ['Ideal sex a dom', txtI(item, 1) || 'se precisar', d.ideal ? txtI(d, 1) || 'se precisar' : txtI(item, 1) || 'se precisar'], ['Quem conta', item.conta, d.conta || item.conta], ['Onde fica', item.local, d.local || item.local]])) naPlanilha(d);
    }
    if (painel === 'fornecedores') {
      const lido = id => $(id).value.replace(/\s+/g, ' ').trim(), n = item.novo, so = t => String(t || '').replace(/\D/g, ''), dias = diasLidos('ajDiasPed'), ent = diasLidos('ajDiasEnt');
      const d = { op: n ? 'fornecedorNovo' : 'fornecedor', nome: n ? lido('ajNome') : item.nome, curto: lido('ajCurto'), zap: $('ajZap').value.trim(), prazo: v('ajPrazo'), contato: lido('ajContato'), minimo: lido('ajMinimo') ? v('ajMinimo') : '', dias, entrega: ent, paga: lido('ajPaga'), obs: lido('ajObs'), pede: item.propria ? undefined : $('ajPede').value === 'Sim' }, z = so(d.zap);
      if (!d.nome) return ruim('Escreva o nome.'); if (!n && !d.curto) d.curto = item.nome;
      if (z !== so(item.zap) && z && (z.length < 10 || z.length > 11)) return ruim('O WhatsApp precisa do DDD e do número.'); if (!(d.prazo >= 0 && d.prazo <= 120) || d.prazo % 1) return ruim('Prazo de 0 a 120 dias.');
      if (d.minimo !== '' && !(d.minimo >= 0)) return ruim('Confira o pedido mínimo.');
      const sn = x => x ? 'Sim' : 'Não', rs = x => x ? 'R$ ' + txt(x) : '';
      if (n ? await App.confirmar('Tem certeza que quer cadastrar este fornecedor?\n\n' + d.nome + '\n• ' + [z ? 'WhatsApp: ' + d.zap : 'Sem WhatsApp', 'Entrega em ' + dd(d.prazo) + (ent.length ? ', só ' + diasT(ent) : ''), 'Aparece no Pedido: ' + sn(d.pede)].join('\n• '), '✓ Cadastrar', 'Voltar') :
        await confirmar(item.nome, [['Nome curto', item.curto, d.curto], ['WhatsApp', so(item.zap), z], ['Falar com', item.contato, d.contato], ['Aparece no Pedido', sn(item.pede), item.propria ? sn(item.pede) : sn(d.pede)], ['Dias de pedido', diasT(diasForn(item)), diasT(dias)], ['Prazo', dd(prazo(item.nome)), dd(d.prazo)], ['Dias de entrega', diasT(entrega(item.nome)) || 'qualquer dia', diasT(ent) || 'qualquer dia'], ['Pedido mínimo', rs(item.minimo), rs(d.minimo)], ['Como paga', item.paga, d.paga], ['Observação', item.obs, d.obs]])) naPlanilha(d);
    }
    if (painel === 'metas' || painel === 'taxas') {
      const l = dados[painel].map((x, i) => ({ nome: x.c || x.nome, rot: nomeP(x), antes: x.p, p: v('ajP' + i) / 100 })); if (l.some(x => !(x.p >= 0 && x.p < 1))) return ruim('Confira as porcentagens.');
      const m = l.filter(x => pct(x.antes) !== pct(x.p)); if (await confirmar(painel === 'metas' ? 'Metas do CMV' : 'Taxas', m.map(x => [x.rot, pct(x.antes) + '%', pct(x.p) + '%']))) naPlanilha({ op: painel, lista: m.map(x => ({ nome: x.nome, p: Math.round(x.p * 1e6) / 1e6 })) });
    }
    if (painel === 'caixa') {
      const n = { trocoMinimo: v('ajMeta'), trocoPiso: v('ajPiso'), tolerancia: v('ajTol'), justifica: v('ajJust') }, a = aj(); if (Object.values(n).some(x => !(x >= 0))) return ruim('Confira os números.'); if (n.trocoPiso > n.trocoMinimo) return ruim('O mínimo não pode ser maior que a meta.');
      if (await confirmar('Caixa', [['Troco que deve ficar', a.trocoMinimo, n.trocoMinimo], ['Mínimo para fechar', a.trocoPiso, n.trocoPiso], ['Avisar diferença', a.tolerancia, n.tolerancia], ['Exigir explicação', a.justifica, n.justifica]].map(x => [x[0], 'R$ ' + txt(x[1]), 'R$ ' + txt(x[2])]))) noApp({ op: 'ajustes', ajustes: n });
    }
    if (painel === 'massas') {
      const p = plano(), n = { venda: SEMANA.map((x, i) => v('ajV' + i)), balde: v('ajBalde'), folga: v('ajFolga'), max: v('ajMax') };
      if (!n.venda.every(x => x >= 0) || !(n.balde >= 10) || !(n.folga >= 0) || !(n.max >= 1)) return ruim('Confira os números.');
      const m = SEMANA.map((x, i) => [x, p.venda[i], n.venda[i]]).concat([['Massas por balde', p.balde, n.balde], ['Folga', p.folga, n.folga], ['Máximo por dia', p.max, n.max]]).filter(x => x[1] !== x[2]);
      if (await confirmar('Massas', m.map(x => [x[0], txt(x[1]), txt(x[2])]))) noApp({ op: 'ajustes', ajustes: { massaPlano: n } }); return;
    }
    if (painel === 'teste') { const s = $('ajTeste').value === 'sim'; if (await confirmar('Modo teste', [['Modo teste', aj().modoTeste ? 'Ligado' : 'Desligado', s ? 'Ligado' : 'Desligado']])) noApp({ op: 'ajustes', ajustes: { modoTeste: s } }); return; }
    if (painel === 'horarios') {
      if (item.rot === 'uso') { const d = $('ajUso').value; if (await confirmar(item.nome, [['Começa em', dmUso(aj().inicioUso) || 'sem data', dmUso(d) || 'sem data']])) noApp({ op: 'ajustes', ajustes: { inicioUso: d } }); return; }
      if (item.rot === 'margem') { const p = v('ajPct'), m = v('ajDif'); if (!(p >= 0 && p <= 100 && m >= 0 && m <= 100)) return ruim('Confira os números.'); if (await confirmar(item.nome, [['Em %', txt(aj().difPct), txt(p)], ['Em unidades ou kg', txt(aj().difMin), txt(m)]])) noApp({ op: 'ajustes', ajustes: { difPct: p, difMin: m } }); return; }
      if (item.rot === 'sup') { const s = $('ajSup').value === 'sim'; if (await confirmar(item.nome, [['Manda direto', aj().supHorti ? 'Sim' : 'Não', s ? 'Sim' : 'Não']])) noApp({ op: 'ajustes', ajustes: { supHorti: s } }); return; }
      if (item.rot === 'supEmb') { const s = $('ajSupEmb').value === 'sim'; if (await confirmar(item.nome, [['Supervisora conta e pede', aj().supEmbalagens ? 'Sim' : 'Não', s ? 'Sim' : 'Não']])) noApp({ op: 'ajustes', ajustes: { supEmbalagens: s } }); return; }
      const al = item.al, r = al || rot(item.rot), cobra = $('ajCobra').value === 'sim', n = { ate: cobra ? +$('ajHora').value : null, antes: cobra ? +$('ajAntes').value : r.antes, dias: item.rot === 'limpeza' ? r.dias : diasLidos() }, ate = x => x == null ? 'não avisa' : 'até ' + horaTxt(x);
      if (!n.dias.length) return ruim('Escolha pelo menos um dia.');
      if (al) {
        const nome = $('ajNome').value.replace(/\s+/g, ' ').trim(), tar = $('ajTar').value; if (!tar) return ruim('Escolha a tarefa.');
        const h = new Date(), passou = !al.k && n.dias.includes(h.getDay()) && h.getHours() + h.getMinutes() / 60 >= n.ate;
        const d = { op: 'alerta', alerta: Object.assign({ k: al.k, tar, n: nome }, n) };
        if (al.k ? await confirmar(al.n || tarN(al.tar), [['Tarefa', tarN(al.tar) || 'nenhuma', tarN(tar)], ['Texto', al.n || 'nome da tarefa', nome || 'nome da tarefa'], ['Hora', ate(r.ate), ate(n.ate)], ['Lembrar', antesTxt(r.antes), antesTxt(n.antes)], ['Dias', diasTxt(r.dias), diasTxt(n.dias)]]) :
          await App.confirmar('Tem certeza que quer incluir este alerta?\n\n' + (nome || tarN(tar)) + '\n• ' + ['Tarefa: ' + tarN(tar), 'Aparece para a equipe às ' + horaTxt(Math.max(0, n.ate - n.antes)), 'Fica atrasado depois das ' + horaTxt(n.ate), 'Dias: ' + diasTxt(n.dias)].concat(passou ? 'Começa amanhã, porque já passou das ' + horaTxt(n.ate) : []).join('\n• ') + '\n\nToda a equipe vai ver.', '✓ Incluir', 'Voltar')) noApp(d);
        return;
      }
      if (await confirmar(item.nome, [['Hora', ate(r.ate), ate(n.ate)], ['Lembrar', antesTxt(r.antes), antesTxt(n.antes)], ['Dias', diasTxt(r.dias), diasTxt(n.dias)]])) noApp({ op: 'ajustes', ajustes: { rotinas: { [item.rot]: n } } });
    }
    if (painel === 'checklists') {
      fecharItem(); desenhar(); if (!chk.abertura.length || !chk.fechamento.length) return ruim('Abertura e Fechamento não podem ficar vazios.');
      if (await App.confirmar('Tem certeza? As listas novas valem para toda a equipe na próxima vez que abrirem o app.', '✓ Salvar', 'Voltar')) noApp({ op: 'checklists', checklists: chk });
    }
  }

  /* ---------- Navegação ---------- */
  async function carregar() {
    if (!navigator.onLine || !CONFIG.APPS_SCRIPT_URL) { $('ajInfo').textContent = '⚠ Sem internet. Os ajustes precisam de internet.'; return; }
    const meu = ++pedido; $('ajInfo').textContent = '';
    try { const j = await App.ler('ajustes'); if (meu !== pedido) return; if (!j.ok) throw new Error(j.erro); chegou(j); $('ajInfo').textContent = ''; desenhar(); }
    catch (e) { if (meu === pedido) $('ajInfo').textContent = '⚠ Não consegui carregar. Motivo: ' + App.motivo(e) + '. Volte e abra de novo.'; }
  }
  $('ajMenu').addEventListener('click', e => {
    const b = e.target.closest('[data-p]'); if (!b) return; painel = b.dataset.p; item = null; busca = ''; chk = null; mudou = false; editando = -1; App.equipe.limpar(); desenhar(); window.scrollTo(0, 0);
    if (['produtos', 'fornecedores', 'metas', 'taxas'].includes(painel) && !dados) carregar();
  });
  $('ajVoltar').onclick = async () => {
    if (painel === 'checklists') { fecharItem(); if (mudou && !await App.confirmar('Tem certeza que quer sair sem salvar as listas?', '✕ Sair sem salvar', 'Voltar')) return desenhar(); }
    if (item) item = null; else { painel = ''; pedido++; $('ajInfo').textContent = ''; } desenhar(); window.scrollTo(0, 0);
  };
  $('ajCorpo').addEventListener('click', e => {
    if (e.target.closest('[data-aj-salvar]')) return salvar();
    if (painel === 'checklists') return cliqueLista(e);
    const lig = e.target.closest('[data-liga]'); if (lig) return lig.setAttribute('aria-pressed', lig.getAttribute('aria-pressed') !== 'true');
    const ro = e.target.closest('[data-rot]'); if (ro) { item = { rot: ro.dataset.rot, nome: ro.querySelector('b').textContent, al: alertas().find(x => x.k === ro.dataset.rot) }; desenhar(); return window.scrollTo(0, 0); }
    if (e.target.closest('[data-verprod]')) { busca = item.nome; item = null; painel = 'produtos'; desenhar(); return window.scrollTo(0, 0); }
    if (e.target.closest('[data-excforn]')) return excluirForn(); if (e.target.closest('[data-excalerta]')) return excluirAlerta();
    if (e.target.closest('[data-novo]') && painel === 'horarios') { item = { rot: 'novo', nome: 'Novo alerta', al: { k: '', tar: '', n: '', ate: 18, antes: 2, dias: TODOS } }; desenhar(); return window.scrollTo(0, 0); }
    if (e.target.closest('[data-novo]') && painel === 'fornecedores') { item = { novo: true, nome: '', curto: '', zap: '', contato: '', minimo: '', dias: '', paga: '', obs: '', pede: true }; desenhar(); return window.scrollTo(0, 0); }
    if (e.target.closest('[data-novo]')) { item = { novo: true, marcas: '', min: '', alvo: '', mult: 1, forn: '', pede: true, conta: 'Equipe', local: 'Outros' }; desenhar(); return window.scrollTo(0, 0); }
    const b = e.target.closest('[data-item]'); if (!b) return;
    item = painel === 'produtos' ? dados.produtos.find(p => p.item === b.dataset.item) : dados.fornecedores.find(f => f.nome === b.dataset.item); desenhar(); window.scrollTo(0, 0);
  });
  $('ajCorpo').addEventListener('change', e => {
    if (e.target.id === 'ajForn' && item && item.novo) $('ajComum').hidden = FIXOS.includes(e.target.value);
    if (e.target.id === 'ajCobra') $('ajHoraCx').hidden = e.target.value === 'nao';
    if (e.target.id === 'ajLista') $('ajQuiCx').hidden = e.target.value === NAO_LISTA;
  });
  $('ajCorpo').addEventListener('input', e => {
    if (e.target.id === 'ajBusca') { busca = e.target.value; $('ajAchados').innerHTML = listaProdutos(); }
    if (e.target.id === 'ajTudo') { const v = dividir(num(e.target.value)); if (v) v.forEach((x, i) => { $('ajP' + i).value = txt(x); }); }
    else if ($('ajTudo')) $('ajTudo').value = txt(semEmb(dados.metas.map((_, i) => num($('ajP' + i).value) || 0)));
    if ($('ajTotal')) { const s = dados.metas.reduce((t, _, i) => t + (num($('ajP' + i).value) || 0), 0); $('ajTotal').textContent = txt(s); }
  });
  // Atalho de outra tela (CMV › Mudar a meta): abre direto no painel.
  function abrir() { const ir = App.irAjuste; App.irAjuste = null; painel = ''; item = null; dados = null; chk = null; mudou = false; pedido++; $('ajInfo').textContent = ''; if (ir) painel = ir; desenhar(); if (ir) carregar(); }
  document.addEventListener('tela', e => { if (e.detail === 'equipe') abrir(); });
  if (!$('tela-equipe').hidden) abrir();
})();
