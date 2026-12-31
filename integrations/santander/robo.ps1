<#
Robô do Santander: lê saldo e extrato pela API "Saldo e Extrato v2". SÓ CONSULTA: não existe aqui nenhuma chamada que mova dinheiro.
Roda no computador do dono (Windows), porque usa o certificado A1 instalado nele. A chave do certificado não é exportada nem copiada.
As credenciais ficam em %LOCALAPPDATA%\RoboSantander, cifradas pelo Windows para este usuário. Nunca no repositório, no chat ou em log.
No modo testar só aparecem contagens. O modo conferir mostra saldo e lançamentos na tela deste computador e não guarda nada.

  robo.ps1 configurar -Ambiente sandbox     escolhe o certificado e guarda o Client ID e o Client Secret
  robo.ps1 testar     -Ambiente sandbox     conecta, lista as contas, lê saldo e extrato, e não grava nada
  robo.ps1 conferir   -Ambiente producao    o mesmo, mostrando os valores para comparar com o extrato
  robo.ps1 chave                            cria a chave de envio para a planilha; mostra só o resumo dela, que vai em apps-script/Robo.gs
  robo.ps1 simular    -Ambiente producao    soma o que caiu dos cartões e pergunta à planilha o que mudaria, sem gravar
  robo.ps1 gravar     -Ambiente producao    o mesmo, gravando na aba Conciliação, coluna "Caiu no banco"
  robo.ps1 agendar    -Ambiente producao    liga o gravar -De tudo todo dia, no Agendador de Tarefas do Windows
  robo.ps1 procurar                         só no Sandbox: mostra quais endereços da API existem lá
#>
param(
  [Parameter(Mandatory = $true)][ValidateSet('configurar', 'testar', 'conferir', 'procurar', 'chave', 'simular', 'gravar', 'agendar')][string]$Modo,
  [ValidateSet('sandbox', 'producao')][string]$Ambiente = 'sandbox',
  [ValidateRange(1, 365)][int]$Dias = 15,
  [ValidateSet('santander', 'c6', 'saldos', 'tudo')][string]$De = 'santander' # c6: pelo Open Finance autorizado no Santander; simular e gravar mandam os pagamentos. saldos: o dos dois bancos no fim de ontem. tudo: os três com uma leitura só de cada banco
)
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12

$BANCOS = @{ santander = '90400888000142'; c6 = '31872495000172' } # CNPJ (público)
$BANCO = $BANCOS[$(if ($De -eq 'c6') { 'c6' } else { 'santander' })]
$HOSTS = @{ sandbox = 'https://trust-sandbox.api.santander.com.br'; producao = 'https://trust-open.api.santander.com.br' }
$PAGINAS_MAX = 200
$PLANILHA = 'https://script.google.com/macros/s/AKfycbyHOTsVpwnB407xRNBbvOQob1DrZDnt0VKkJ5_3icWq4SAIfDkKiLAjpFwpDjKaXf-B/exec' # o mesmo endereço público de js/config.js
$HORA = '09:30'; $ABRE = 10 # a loja abre às 10h
$script:VERSAO = 'v2' # o Sandbox só tem a v1 (visto em 31/12/2026)

function Parar([string]$texto) { Write-Host "ERRO: $texto"; exit 1 }
function Pasta { Join-Path $env:LOCALAPPDATA 'RoboSantander' }
function ArquivoConfig([string]$amb) { Join-Path (Pasta) "$amb.json" }

# Só certificado de empresa ou pessoa da ICP-Brasil, com a chave neste computador e dentro da validade.
function Certificados {
  @(Get-ChildItem Cert:\CurrentUser\My | Where-Object { $_.HasPrivateKey -and $_.Issuer -like '*ICP-Brasil*' -and $_.NotAfter -gt (Get-Date) } | Sort-Object NotAfter -Descending)
}

function Configurar {
  $l = Certificados
  if (-not $l.Count) { Parar 'não achei o certificado A1 instalado neste usuário do Windows.' }
  for ($i = 0; $i -lt $l.Count; $i++) { Write-Host ("{0}) {1}, vence em {2:dd/MM/yyyy}" -f ($i + 1), $l[$i].GetNameInfo('SimpleName', $false), $l[$i].NotAfter) }
  $n = 1
  if ($l.Count -gt 1 -and -not [int]::TryParse((Read-Host 'Número do certificado da loja'), [ref]$n)) { Parar 'número fora da lista.' }
  if ($n -lt 1 -or $n -gt $l.Count) { Parar 'número fora da lista.' }
  $id = Read-Host 'Cole o Client ID (botão direito do mouse) e aperte Enter' -AsSecureString
  $segredo = Read-Host 'Cole o Client Secret (botão direito do mouse) e aperte Enter' -AsSecureString
  if (-not $id.Length -or -not $segredo.Length) { Parar 'faltou o Client ID ou o Client Secret.' }
  New-Item -ItemType Directory -Force (Pasta) | Out-Null
  @{ certificado = $l[$n - 1].Thumbprint; id = (ConvertFrom-SecureString $id); segredo = (ConvertFrom-SecureString $segredo) } |
    ConvertTo-Json | Set-Content -Encoding UTF8 (ArquivoConfig $Ambiente)
  Write-Host "Guardado neste computador ($Ambiente)."
}

function Abrir([string]$cifrado) { (New-Object Net.NetworkCredential('', (ConvertTo-SecureString $cifrado))).Password.Trim() }

# Repete só o que pode ser passageiro. Em Produção a mensagem não traz o corpo da resposta; no Sandbox (dados fictícios) traz, para achar o erro.
function Pedir([hashtable]$p, [string]$oque) {
  for ($i = 1; ; $i++) {
    try { return Invoke-RestMethod @p -TimeoutSec 60 }
    catch {
      $cod = 0; if ($_.Exception.Response) { $cod = [int]$_.Exception.Response.StatusCode }
      if ($i -lt 3 -and ($cod -eq 0 -or $cod -eq 429 -or $cod -ge 500)) { Start-Sleep -Seconds (3 * $i); continue }
      $extra = ''
      if ($cod -eq 0) { $extra = ": $($_.Exception.Message)" }
      elseif (($Ambiente -eq 'sandbox' -or $De -eq 'c6') -and $_.ErrorDetails.Message) { $extra = ': ' + ($_.ErrorDetails.Message -replace '\s+', ' '); if ($extra.Length -gt 300) { $extra = $extra.Substring(0, 300) } }
      throw "$oque (código $cod)$extra"
    }
  }
}

function Conectar([string]$base, $cfg, $cert) {
  $id = Abrir $cfg.id
  $t = Pedir @{ Method = 'Post'; Uri = "$base/auth/oauth/v2/token"; Certificate = $cert; ContentType = 'application/x-www-form-urlencoded'
    Body = @{ client_id = $id; client_secret = (Abrir $cfg.segredo); grant_type = 'client_credentials' } } 'o banco recusou a conexão'
  if (-not $t.access_token) { throw 'o banco não devolveu a autorização' }
  @{ Base = $base; Cert = $cert; Cab = @{ Authorization = "Bearer $($t.access_token)"; 'X-Application-Key' = $id } }
}

function Ler($c, [string]$caminho, [hashtable]$q, [string]$oque) {
  $s = ($q.GetEnumerator() | ForEach-Object { $_.Key + '=' + [Uri]::EscapeDataString([string]$_.Value) }) -join '&'
  Pedir @{ Method = 'Get'; Uri = ($c.Base + "/bank_account_information/$script:VERSAO" + $caminho + $(if ($s) { "?$s" })); Certificate = $c.Cert; Headers = $c.Cab } $oque
}

# _offset é o número da página, a partir de 1.
function LerPaginas($c, [string]$caminho, [hashtable]$q, [string]$oque) {
  $tudo = New-Object Collections.ArrayList; $antes = ''
  for ($pag = 1; $pag -le $PAGINAS_MAX; $pag++) {
    $r = Ler $c $caminho ($q + @{ _limit = 50; _offset = $pag }) $oque
    $agora = ConvertTo-Json @($r._content) -Depth 5 -Compress
    if ($pag -gt 1 -and $agora -eq $antes) {
      if ($Ambiente -eq 'sandbox') { return , $tudo.ToArray() } # o exemplo fixo devolve sempre a mesma página
      throw "$oque (página repetida)"
    }
    $antes = $agora
    foreach ($x in @($r._content)) { if ($null -ne $x) { [void]$tudo.Add($x) } }
    $mais = $r._pageable._moreElements
    if ($null -eq $mais) { $mais = $pag -lt [int]$r._pageable.totalPages } # v1
    if ("$mais" -ne 'True') { return , $tudo.ToArray() }
  }
  throw "$oque (páginas demais)"
}

# O manual escreve /banks/banks/ em saldo e extrato e /banks/ em contas. Vale o que responder: 404 no primeiro tenta o outro.
function NoCaminho([scriptblock]$ler) {
  try { & $ler "/banks/$BANCO" } catch { if ("$_" -notlike '*código 404*') { throw }; & $ler "/banks/banks/$BANCO" }
}

# v2 primeiro; se ela não existir neste ambiente (404), v1.
function Contas($c) {
  try { $l = LerPaginas $c "/banks/$BANCO/accounts" @{} 'não consegui ler as contas' }
  catch {
    if ("$_" -notlike '*código 404*') { throw }
    $script:VERSAO = 'v1'
    $l = LerPaginas $c "/banks/$BANCO/accounts" @{} 'não consegui ler as contas'
  }
  Write-Host "Versão da API: $script:VERSAO"
  , $l
}

# O PowerShell 5.1 lê UTF-8 como Latin-1 quando o banco não diz o formato ("ITAÃ" no lugar de "ITAÚ"). Só troca se o texto refeito for UTF-8 de verdade.
function Acentos([string]$t) {
  if ($t -notmatch '[\u00C2-\u00F4][\u0080-\u00BF]' -or $t -match '[^\u0000-\u00FF]') { return $t }
  try { (New-Object Text.UTF8Encoding($false, $true)).GetString([Text.Encoding]::GetEncoding(28591).GetBytes($t)) } catch { $t }
}

# Valor em centavos, com sinal. Tipo desconhecido para tudo: melhor faltar do que lançar errado.
function Movimento($x) {
  $v = [decimal]0
  if (-not [decimal]::TryParse([Convert]::ToString($x.amount, [Globalization.CultureInfo]::InvariantCulture), [Globalization.NumberStyles]::Float, [Globalization.CultureInfo]::InvariantCulture, [ref]$v)) { throw 'valor fora do formato no extrato' }
  $cent = [math]::Abs($v) * 100
  if ($cent -ne [math]::Truncate($cent)) { throw 'valor fora do formato no extrato' }
  switch -Regex ("$($x.creditDebitType)") { '^(CR[EÉ]DITO|CREDIT|C)$' { $sinal = 1; break } '^(D[EÉ]BITO|DEBIT|D)$' { $sinal = -1; break } default { throw "tipo de lançamento desconhecido no extrato: $($x.creditDebitType)" } }
  $d = $x.transactionDate; if ($d -is [datetime]) { $d = $d.ToString('yyyy-MM-dd') }
  if ("$d" -match '^(\d{4}-\d{2}-\d{2})') { $dia = $Matches[1] }
  elseif ("$d" -match '^(\d{2})[/-](\d{2})[/-](\d{4})') { $dia = "$($Matches[3])-$($Matches[2])-$($Matches[1])" } # v1
  else { throw 'data fora do formato no extrato' }
  @{ id = [string]$x.transactionId; dia = $dia; centavos = [long]($sinal * $cent); nome = (Acentos ([string]$x.transactionName)); tipo = [string]$x.type; pessoa = [string]$x.partiePersonType; outro = ([string]$x.partieCnpjCpf -replace '\D', '') }
}

# Até 90 dias por pedido. O mesmo lançamento não pode entrar duas vezes na junção dos pedidos.
# O C6 só responde pelo código interno da conta (accountId), visto em 31/12/2026.
function Extrato($c, [string]$agencia, [string]$conta, [datetime]$ini, [datetime]$fim, [string]$codigo = '') {
  # O C6 (via Santander) repete e pula lançamentos entre uma página e outra: um dia por vez cabe em uma página.
  $tudo = New-Object Collections.ArrayList; $passo = $(if ($codigo) { 0 } else { 88 })
  while ($ini -le $fim) {
    $ate = $ini.AddDays($passo); if ($ate -gt $fim) { $ate = $fim }
    if ($script:VERSAO -eq 'v1') {
      $q = @{ initialDate = $ini.ToString('yyyy-MM-dd'); finalDate = $ate.ToString('yyyy-MM-dd') }
      foreach ($x in (LerPaginas $c "/banks/$BANCO/statements/$agencia.$conta" $q 'não consegui ler o extrato')) { [void]$tudo.Add((Movimento $x)) }
      $ini = $ate.AddDays(1); continue
    }
    $q = @{ branch_code = $agencia; account_number = $conta; dateInitial = $ini.ToString('yyyy-MM-dd'); dateFinal = $ate.ToString('yyyy-MM-dd') }
    if ($codigo) { $q.Remove('branch_code'); $q.Remove('account_number'); $q.account_id = $codigo }
    $l = @(NoCaminho { param($b) LerPaginas $c "$b/statements" $q 'não consegui ler o extrato' } | ForEach-Object { $_ } | Where-Object { $null -ne $_ })
    $ids = @($l | ForEach-Object { [string]$_.transactionId } | Where-Object { $_ })
    if (@($ids | Sort-Object -Unique -CaseSensitive).Count -lt $ids.Count) { # repetiu: outro pode ter ficado de fora
      if ($ate -eq $ini) { throw "o banco repetiu lançamentos de $($ini.ToString('dd/MM')); tente mais tarde" }
      $passo = 0; continue
    }
    foreach ($x in $l) { [void]$tudo.Add((Movimento $x)) }
    $ini = $ate.AddDays(1)
  }
  , $tudo.ToArray()
}

$FMT = New-Object Globalization.NumberFormatInfo; $FMT.NumberDecimalSeparator = ','; $FMT.NumberGroupSeparator = '.'; $FMT.NumberNegativePattern = 1
function Reais([long]$centavos) { ([decimal]$centavos / 100).ToString('N2', $FMT) }

# Por dia, sem nome de cliente. Dinheiro da própria empresa (Santander para C6) fica separado: não é venda.
function ResumoC6($movs, [string]$empresa) {
  foreach ($g in ($movs | Group-Object { $_.dia } | Sort-Object Name)) {
    $v = @{ pix = [long]0; proprio = [long]0; entrou = [long]0; saiu = [long]0 }; $n = 0
    foreach ($m in $g.Group) {
      if ($m.centavos -lt 0) { $v.saiu += $m.centavos }
      elseif ($empresa -and $m.outro -eq $empresa) { $v.proprio += $m.centavos }
      elseif ($m.tipo -eq 'PIX') { $v.pix += $m.centavos; $n++ }
      else { $v.entrou += $m.centavos }
    }
    Write-Host "  $($g.Name.Substring(8))/$($g.Name.Substring(5, 2))  Pix de clientes $(Reais $v.pix) ($n) | da própria empresa $(Reais $v.proprio) | outras entradas $(Reais $v.entrou) | saídas $(Reais $v.saiu)"
  }
  Write-Host "  Tipos: $(($movs | Group-Object { $_.tipo + $(if ($_.centavos -lt 0) { ' saída' } else { ' entrada' }) } | ForEach-Object { "$($_.Name) $($_.Count)" }) -join ', ')"
}

function Testar([bool]$mostrar) {
  try {
    $c = Acesso
    Write-Host 'Conexão: OK'
    $contas = Contas $c
    Write-Host "Contas: $($contas.Count)"
    if ($De -eq 'c6' -and $contas.Count) { Write-Host "Campos da conta: $((@($contas)[0].PSObject.Properties.Name) -join ', ')" }
    $hoje = (Get-Date).Date; $saldos = 0; $movs = 0
    foreach ($k in $contas) {
      $ag = ([string]$k.branchCode).PadLeft(4, '0'); $num = ([string]$k.number).PadLeft(12, '0')
      $cod = ''; $q = "$ag.$num"; if ($De -eq 'c6') { $cod = [string]$k.accountId; $q = [Uri]::EscapeDataString($cod) }
      $s = NoCaminho { param($b) Ler $c "$b/balances/$q" @{} 'não consegui ler o saldo' }
      if ($null -ne $s.availableAmount) { $saldos++ }
      $l = Extrato $c $ag $num $hoje.AddDays(1 - $Dias) $hoje $cod
      $movs += $l.Count
      if ($mostrar) {
        Write-Host "`nConta final $($num.Substring(8)): saldo disponível R$ $($s.availableAmount)"
        if ($De -eq 'c6') {
          ResumoC6 $l ([regex]::Match($c.Cert.GetNameInfo('SimpleName', $false), '\d{14}$').Value) # CNPJ da loja, do próprio certificado; o companyCnpj da conta não é o dela
          continue
        }
        foreach ($m in ($l | Sort-Object { $_.dia })) { Write-Host "  $($m.dia.Substring(8))/$($m.dia.Substring(5, 2))  $((Reais $m.centavos).PadLeft(12))  $($m.nome)" }
        Write-Host ''
      }
    }
    Write-Host "Saldos lidos: $saldos"
    Write-Host "Lançamentos lidos ($Dias dias): $movs"
    Write-Host 'Nada foi gravado.'
  } catch { Parar "$($_.Exception.Message)." }
}

function Acesso {
  $arq = ArquivoConfig $Ambiente
  if (-not (Test-Path $arq)) { Parar "falta configurar: robo.ps1 configurar -Ambiente $Ambiente" }
  $cfg = Get-Content -Raw -Encoding UTF8 $arq | ConvertFrom-Json
  $cert = Certificados | Where-Object { $_.Thumbprint -eq $cfg.certificado } | Select-Object -First 1
  if (-not $cert) { Parar 'o certificado escolhido não está mais instalado ou venceu.' }
  Conectar $HOSTS[$Ambiente] $cfg $cert
}

# O gateway do Sandbox respondeu 404 no endereço do manual (30/12/2026). Uma passada por todas as formas conhecidas, com dados fictícios.
function Procurar {
  if ($Ambiente -ne 'sandbox') { Parar 'procurar é só para o Sandbox.' }
  try { $c = Acesso } catch { Parar "$($_.Exception.Message)." }
  Write-Host "Conexão: OK`n"
  $hoje = (Get-Date).Date; $ini = $hoje.AddDays(-29).ToString('yyyy-MM-dd'); $fim = $hoje.ToString('yyyy-MM-dd'); $achou = 0
  foreach ($v in 'v2', 'v1') {
    foreach ($b in 'banks', 'banks/banks') {
      $ag = '0001'; $num = '000100200300' # conta de exemplo do manual
      foreach ($o in 'contas', 'saldo', 'extrato', 'extrato-v1') {
        if ($o -eq 'extrato-v1' -and $v -ne 'v1') { continue }
        $fimUrl = switch ($o) {
          'contas' { 'accounts?_limit=50&_offset=1' }
          'saldo' { "balances/$ag.$num" }
          'extrato' { "statements?branch_code=$ag&account_number=$num&dateInitial=$ini&dateFinal=$fim&_limit=50&_offset=1" }
          'extrato-v1' { "statements/$ag.${num}?initialDate=$ini&finalDate=$fim&_limit=50&_offset=1" }
        }
        $r = $null
        try { $r = Pedir @{ Method = 'Get'; Uri = "$($c.Base)/bank_account_information/$v/$b/$BANCO/$fimUrl"; Certificate = $c.Cert; Headers = $c.Cab } 'erro'; $txt = 'OK ' + (ConvertTo-Json $r -Depth 6 -Compress); $achou++ }
        catch { $txt = $_.Exception.Message; if ($txt -like '*Unable to identify proxy*') { $txt = 'não existe no Sandbox' } }
        if ($txt.Length -gt 220) { $txt = $txt.Substring(0, 220) + '...' }
        Write-Host "$v $b ${o}: $txt"
        if ($o -eq 'contas' -and $r) { $k = @($r._content)[0]; if ($k.branchCode -and $k.number) { $ag = ([string]$k.branchCode).PadLeft(4, '0'); $num = ([string]$k.number).PadLeft(12, '0') } }
      }
    }
  }
  Write-Host "`nFim da busca. Endereços que responderam: $achou. Nada foi gravado."
}

function ArquivoChave { Join-Path (Pasta) 'chave.json' }

# Criada aqui e cifrada pelo Windows. Só o resumo sai deste computador.
function Chave {
  if (-not (Test-Path (ArquivoChave))) {
    $b = New-Object byte[] 32; $g = [Security.Cryptography.RandomNumberGenerator]::Create(); $g.GetBytes($b)
    $nova = -join ($b | ForEach-Object { $_.ToString('x2') })
    New-Item -ItemType Directory -Force (Pasta) | Out-Null
    @{ chave = (ConvertFrom-SecureString (ConvertTo-SecureString $nova -AsPlainText -Force)) } | ConvertTo-Json | Set-Content -Encoding UTF8 (ArquivoChave)
  }
  $h = [Security.Cryptography.SHA256]::Create().ComputeHash([Text.Encoding]::UTF8.GetBytes((LerChave)))
  Write-Host "Resumo da chave: $(-join ($h | ForEach-Object { $_.ToString('x2') }))"
}

function LerChave {
  if (-not (Test-Path (ArquivoChave))) { throw 'falta criar a chave: robo.ps1 chave' }
  Abrir (Get-Content -Raw -Encoding UTF8 (ArquivoChave) | ConvertFrom-Json).chave
}

# Só entradas. ANTECIPACAO CREDENCIADORA é o vale, que na planilha anda junto com o débito (visto em 29/12/2026).
# Entrada de cartão com nome novo para tudo: melhor faltar do que somar na forma errada.
function Forma([string]$nome) {
  switch -Regex ($nome) {
    '^ANTECIPACAO GETNET|^PAGAMENTO CARTAO DE CREDITO' { return 'credito' }
    '^ANTECIPACAO CREDENCIADORA|^PAGAMENTO CARTAO DE DEBITO' { return 'debito' }
    'ANTECIPACAO|CARTAO|GETNET|CREDENCIADORA' { throw "entrada de cartão com nome novo no extrato: $nome" }
  }
  ''
}

# O dia de hoje fica de fora: ainda pode cair mais.
function CaiuPorDia($movs, [string]$hoje) {
  $por = @{}
  foreach ($m in $movs) {
    if ($m.centavos -le 0 -or $m.dia -ge $hoje) { continue }
    $f = Forma $m.nome; if (-not $f) { continue }
    if (-not $por[$m.dia]) { $por[$m.dia] = @{ d = $m.dia; credito = [long]0; debito = [long]0 } }
    $por[$m.dia][$f] += $m.centavos
  }
  , @($por.Keys | Sort-Object | ForEach-Object { $por[$_] })
}

# Saídas do C6: dia, valor, tipo e favorecido. Pessoa física vai sem nome; dinheiro para a própria empresa não vai.
function Pagamentos($movs, [string]$empresa) {
  $sha = [Security.Cryptography.SHA256]::Create()
  $l = foreach ($m in $movs) {
    if ($m.centavos -ge 0 -or ($empresa -and $m.outro -eq $empresa)) { continue }
    if (-not $m.id) { throw 'pagamento sem código no extrato' }
    $pf = $m.pessoa -like '*NATURAL*' -or $m.outro.Length -eq 11
    $nome = ($m.nome -replace '\s+', ' ').Trim(); if ($nome.Length -gt 120) { $nome = $nome.Substring(0, 120) }
    $h = -join ($sha.ComputeHash([Text.Encoding]::UTF8.GetBytes($m.id)) | Select-Object -First 8 | ForEach-Object { $_.ToString('x2') })
    @{ id = $h; d = $m.dia; v = -$m.centavos; tipo = $(if ($m.tipo -in 'PIX', 'BOLETO') { $m.tipo } else { 'OUTRO' }); pf = [bool]$pf; nome = $(if ($pf) { '' } else { $nome }) }
  }
  , @($l | Where-Object { $_ })
}

# Uma leitura de cada banco serve para tudo: o C6, por ser outro banco, tem limite de 240 consultas por mês e gasta uma por dia de extrato.
function LerBanco($c, [string]$qual, [datetime]$hoje, [int]$n) {
  $script:BANCO = $BANCOS[$qual]; $r = @{ saldo = [long]0; movs = @(); empresa = [regex]::Match($c.Cert.GetNameInfo('SimpleName', $false), '\d{14}$').Value }
  foreach ($k in (Contas $c)) {
    $ag = ([string]$k.branchCode).PadLeft(4, '0'); $num = ([string]$k.number).PadLeft(12, '0'); $cod = ''; $q = "$ag.$num"
    if ($qual -eq 'c6') { $cod = [string]$k.accountId; $q = [Uri]::EscapeDataString($cod) }
    if ($De -in 'saldos', 'tudo' -and $null -ne $r.saldo) {
      try { $r.saldo += Centavos (NoCaminho { param($b) Ler $c "$b/balances/$q" @{} 'não consegui ler o saldo' }).availableAmount } catch { $r.saldo = $null }
    }
    $r.movs += Extrato $c $ag $num $hoje.AddDays(1 - $n) $hoje $cod
  }
  $r
}

function Centavos($x) {
  if ($null -eq $x) { throw 'o banco não devolveu o saldo' }
  [long][math]::Round([decimal]::Parse([Convert]::ToString($x, [Globalization.CultureInfo]::InvariantCulture), [Globalization.NumberStyles]::Float, [Globalization.CultureInfo]::InvariantCulture) * 100)
}

function EnviarCartoes([string]$chave, [bool]$gravar, $b, [datetime]$hoje) {
  $lista = CaiuPorDia $b.movs $hoje.ToString('yyyy-MM-dd')
  foreach ($x in $lista) { Write-Host "  $($x.d.Substring(8))/$($x.d.Substring(5, 2))  crédito $((Reais $x.credito).PadLeft(10))  débito $((Reais $x.debito).PadLeft(10))" }
  $r = Mandar @{ acao = 'robo'; chave = $chave; dados = @{ fonte = 'santander'; gravar = $gravar; dias = $lista } }
  Write-Host "$(if ($gravar) { 'Gravados' } else { 'Seriam gravados' }): $($r.gravados) | já certos: $($r.iguais) | escritos à mão, não mexi: $($r.manuais) | sem fechamento: $($r.semLinha) | não fecham: $($r.naoFecha)"
  foreach ($a in $r.avisos) { Write-Host "  Conferir $($a.forma), vendas de $($a.de) a $($a.ate): caiu $($a.caiu), esperado $($a.esperado)" }
}

function EnviarPagamentos([string]$chave, [bool]$gravar, $b) {
  $lista = Pagamentos $b.movs $b.empresa
  foreach ($x in $lista) { Write-Host "  $($x.d.Substring(8))/$($x.d.Substring(5, 2))  $((Reais $x.v).PadLeft(10))  $($x.tipo)  $(if ($x.pf) { 'pessoa física' } else { $x.nome })" }
  $r = Mandar @{ acao = 'robo'; chave = $chave; dados = @{ fonte = 'c6'; gravar = $gravar; saidas = $lista } }
  Write-Host "$(if ($gravar) { 'Gravados' } else { 'Seriam gravados' }): $($r.novos) | já estavam: $($r.repetidos)"
  foreach ($a in $r.linhas) { Write-Host "  $($a.d.Substring(8))/$($a.d.Substring(5, 2))  $($a.v)  $($a.situacao)  $($a.conta)" }
}

# Fim de ontem = disponível agora menos o que se moveu hoje. ContaMax é a aplicação do próprio saldo: não conta.
# No C6, Pix recebido com a data de hoje antes de a loja abrir é venda de ontem depois das 21h (o banco usa a hora de Londres): fica no saldo de ontem.
function FimDeOntem($b, [string]$dia, [bool]$c6) {
  if ($null -eq $b.saldo) { throw 'não consegui ler o saldo' }
  $v = $b.saldo
  foreach ($m in $b.movs) {
    if ($m.dia -ne $dia -or $m.nome -like '*CONTAMAX*' -or ($c6 -and $m.tipo -eq 'PIX' -and $m.centavos -gt 0 -and $m.outro -ne $b.empresa)) { continue }
    $v -= $m.centavos
  }
  $v
}

function EnviarSaldos([string]$chave, [bool]$gravar, $sant, $c6, [datetime]$hoje) {
  $dia = $hoje.ToString('yyyy-MM-dd'); $ontem = $hoje.AddDays(-1).ToString('yyyy-MM-dd')
  $s = FimDeOntem $sant $dia $false; $x = FimDeOntem $c6 $dia $true
  Write-Host "  fim de ontem: Santander $(Reais $s) | C6 $(Reais $x) | total $(Reais ($s + $x))"
  $r = Mandar @{ acao = 'robo'; chave = $chave; dados = @{ fonte = 'saldos'; gravar = $gravar; dia = $ontem; santander = $s; c6 = $x } }
  Write-Host "$(if (-not $r.novo) { 'A planilha já tem saldo desse dia ou depois: não mexi.' } elseif ($gravar) { 'Saldo gravado.' } else { 'O saldo seria gravado.' })"
}

function Agora { Get-Date }
function ArquivoC6 { Join-Path (Pasta) 'ultimo-c6.txt' }
# Dias do C6 a ler: desde a última vez que deu certo, com um de folga. No dia a dia são 3, ou seja, 5 consultas.
function DiasC6([datetime]$hoje) {
  $u = [datetime]::MinValue
  if (-not (Test-Path (ArquivoC6)) -or -not [datetime]::TryParseExact((Get-Content -Raw (ArquivoC6)).Trim(), 'yyyy-MM-dd', [Globalization.CultureInfo]::InvariantCulture, 'None', [ref]$u)) { return 7 }
  [math]::Max(3, [math]::Min(15, ($hoje - $u).Days + 2))
}

function Mandar($oque) {
  $corpo = ConvertTo-Json $oque -Depth 6 -Compress
  $r = Pedir @{ Method = 'Post'; Uri = $PLANILHA; ContentType = 'text/plain; charset=utf-8'; Body = [Text.Encoding]::UTF8.GetBytes($corpo) } 'a planilha não respondeu'
  if ($r.ok -ne $true) { throw "a planilha recusou ($($r.motivo))" }
  $r
}

# Uma parte que falha não impede as outras.
function Enviar([bool]$gravar) {
  $erros = @()
  try {
    if ($Ambiente -ne 'producao') { throw 'só a Produção vai para a planilha' }
    $chave = LerChave; $agora = Agora; $hoje = $agora.Date; $cedo = $agora.Hour -lt $ABRE
    if ($De -eq 'saldos' -and -not $cedo) { throw "o saldo só sai certo antes das ${ABRE}h, com a loja fechada" }
    $c = Acesso; $sant = $null; $c6 = $null
    if ($De -ne 'c6') { try { $sant = LerBanco $c 'santander' $hoje $(if ($De -eq 'saldos') { 1 } else { $Dias }) } catch { $erros += "Santander: $($_.Exception.Message)" } }
    if ($De -ne 'santander') { try { $c6 = LerBanco $c 'c6' $hoje $(if ($De -eq 'saldos') { 1 } elseif ($De -eq 'tudo') { DiasC6 $hoje } else { $Dias }) } catch { $erros += "C6: $($_.Exception.Message)" } }
    if ($sant -and $De -ne 'saldos') { try { EnviarCartoes $chave $gravar $sant $hoje } catch { $erros += "cartões: $($_.Exception.Message)" } }
    if ($c6 -and $De -ne 'saldos') {
      try { EnviarPagamentos $chave $gravar $c6; if ($gravar -and $De -eq 'tudo') { Set-Content -Encoding ASCII (ArquivoC6) $hoje.ToString('yyyy-MM-dd') } } catch { $erros += "pagamentos: $($_.Exception.Message)" }
    }
    if ($sant -and $c6 -and $cedo) { try { EnviarSaldos $chave $gravar $sant $c6 $hoje } catch { $erros += "saldo: $($_.Exception.Message)" } }
    elseif ($De -eq 'tudo' -and -not $cedo) { Write-Host "Saldo: pulei, porque já passou das ${ABRE}h." }
    if (-not $gravar) { Write-Host 'Nada foi gravado.' }
  } catch { $erros += $_.Exception.Message }
  if ($erros.Count) { Parar "$($erros -join '; ')." }
}

# Copia o robô para a pasta dele, para a tarefa não depender da pasta Downloads. Roda com o usuário conectado; se o computador estava desligado, roda quando ligar.
function Agendar {
  try {
    if ($Ambiente -ne 'producao') { throw 'só a Produção pode ser agendada' }
    [void](LerChave)
    $destino = Join-Path (Pasta) 'robo.ps1'
    if ($PSCommandPath -ne $destino) { Copy-Item $PSCommandPath $destino -Force }
    $registro = Join-Path (Pasta) 'ultima-vez.txt'
    $acao = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -Command `"& '$destino' gravar -Ambiente producao -De tudo *> '$registro'`""
    $regras = New-ScheduledTaskSettingsSet -StartWhenAvailable -RunOnlyIfNetworkAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Minutes 15)
    Register-ScheduledTask -TaskName 'Robo Santander' -Action $acao -Trigger (New-ScheduledTaskTrigger -Daily -At $HORA) -Settings $regras -Force | Out-Null
    Write-Host "Agendado: todo dia às $HORA."
  } catch { Parar "$($_.Exception.Message)." }
}

if ($env:ROBO_SANTANDER_SO_FUNCOES) { return } # testes
switch ($Modo) {
  'configurar' { Configurar }
  'procurar' { Procurar }
  'chave' { Chave }
  'agendar' { Agendar }
  { $_ -in 'simular', 'gravar' } { Enviar ($Modo -eq 'gravar') }
  default { Testar ($Modo -eq 'conferir') }
}
