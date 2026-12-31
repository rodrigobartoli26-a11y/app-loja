<#
Teste do DDA do Santander: lista na tela os boletos em aberto no CNPJ da loja. NÃO EXISTE aqui nenhuma chamada que pague.
Usa outra aplicação do portal (DDA), separada da de saldo e extrato, guardada em %LOCALAPPDATA%\RoboSantander\dda.json, cifrada pelo Windows.
O banco pede uma "área de trabalho" (workspace). Primeiro tenta só com a consulta; ligar também o pagamento de boletos só depois de um SIM digitado.

  dda.ps1 testar      guarda o acesso (na primeira vez), cria a área e lista os boletos; não grava nada na planilha
  dda.ps1 olhar       mostra as áreas do DDA e tenta a consulta de vários jeitos; não pergunta, não cria e não apaga nada
  dda.ps1 desfazer    apaga no banco a área criada aqui e apaga o acesso deste computador
#>
param([ValidateSet('testar', 'olhar', 'desfazer')][string]$Acao = 'testar', [ValidateRange(1, 180)][int]$Frente = 60)
$antes = $env:ROBO_SANTANDER_SO_FUNCOES
$env:ROBO_SANTANDER_SO_FUNCOES = '1'
. (Join-Path $PSScriptRoot 'robo.ps1') testar -Ambiente producao
$env:ROBO_SANTANDER_SO_FUNCOES = $antes

$NOME = 'Meu Crepe DDA'
$HUB = '/management_payments_partners/v1/workspaces'
$script:SoDda = $false
function ArquivoConfig([string]$amb) { Join-Path (Pasta) $(if ($script:SoDda) { 'dda.json' } else { "$amb.json" }) }

# Mostra o código e o texto do erro do banco, sem o resto da resposta. Só leitura (Get) é repetida: criar duas vezes seria pior.
function Hub($c, [string]$metodo, [string]$caminho, $corpo, [string]$oque) {
  $p = @{ Method = $metodo; Uri = $c.Base + $HUB + $caminho; Certificate = $c.Cert; Headers = $c.Cab; TimeoutSec = 60 }
  if ($corpo) { $p.ContentType = 'application/json'; $p.Body = [Text.Encoding]::UTF8.GetBytes((ConvertTo-Json $corpo -Depth 5 -Compress)) }
  for ($i = 1; ; $i++) {
    try { return Invoke-RestMethod @p }
    catch {
      $cod = 0; if ($_.Exception.Response) { $cod = [int]$_.Exception.Response.StatusCode }
      if ($metodo -eq 'Get' -and $i -lt 3 -and ($cod -eq 0 -or $cod -eq 429 -or $cod -ge 500)) { Start-Sleep -Seconds (3 * $i); continue }
      $txt = ''
      try { $e = $_.ErrorDetails.Message | ConvertFrom-Json; $txt = (@($e._errorCode, $e._message, $e._details) + @($e._errors | ForEach-Object { $_._code; $_._field; $_._message }) | Where-Object { $_ }) -join ' | ' } catch { }
      if ($cod -eq 0) { $txt = $_.Exception.Message }
      throw "$oque (código $cod) $txt"
    }
  }
}

# O banco devolveu lista vazia com _offset=0 mesmo havendo áreas: junta o que vier de cada forma de pedir.
function TodasAreas($c, [bool]$mostrar) {
  $achadas = @{}; $falhas = @(); $formas = @('', '?_limit=50&_offset=0', '?_limit=50&_offset=1', '?_limit=50&_pageNumber=1')
  foreach ($q in $formas) {
    try { $r = Hub $c 'Get' $q $null 'não consegui ler as áreas de trabalho' }
    catch { $falhas += $_.Exception.Message; if ($mostrar) { Write-Host "  lista '$q': $($_.Exception.Message)" }; continue }
    $itens = @(@($r._content; $r.content; $r | Where-Object { $_.id }) | Where-Object { $_.id })
    if ($mostrar) { Write-Host "  lista '$q': $($itens.Count) áreas; campos: $(@($r | Select-Object -First 1 | ForEach-Object { $_.PSObject.Properties.Name }) -join ', ')" }
    foreach ($a in $itens) { $achadas["$($a.id)"] = $a }
  }
  if ($falhas.Count -eq $formas.Count) { throw $falhas[0] }
  $achadas.Values
}

# A lista pode vir sem as permissões: busca o detalhe de cada área.
function Areas($c, [bool]$mostrar = $false) {
  foreach ($a in (TodasAreas $c $mostrar)) {
    try { $a = Hub $c 'Get' "/$($a.id)" $null 'não consegui ler a área' } catch { Write-Host "  $($_.Exception.Message)" }
    if ($mostrar) { Write-Host "  área '$($a.description)' tipo $($a.type) situação $($a.status) DDA $($a.bankSlipAvailableActive) boletos $($a.bankSlipPaymentsActive)" }
    if ("$($a.description)".Trim() -eq $NOME) { $a }
  }
}

# Tudo o que move dinheiro vai escrito como desligado. $boleto só é verdadeiro depois do SIM.
function CriarArea($c, $conta, [bool]$boleto) {
  Hub $c 'Post' '' @{
    type = 'PAYMENTS'; description = $NOME; mainDebitAccount = $conta
    bankSlipAvailableActive = $true; bankSlipPaymentsActive = $boleto
    pixPaymentsActive = $false; barCodePaymentsActive = $false; bankTransferPaymentsActive = $false; smartTransfersActive = $false
    taxesByFieldPaymentsActive = $false; vehicleTaxesPaymentsActive = $false; bankSlipAvailableWebhookActive = $false
  } 'o banco não criou a área de trabalho'
}

# Sem boletos na página pedida, o banco responde 404 com o código 70805: é lista vazia, não recusa.
function Pagina($c, [string]$caminho) {
  try { $r = Hub $c 'Get' $caminho $null 'não consegui ler os boletos' }
  catch { if ("$($_.Exception.Message)" -match '\(código 404\).*\b70805\b') { return }; throw }
  $r._content | Where-Object { $_ }
}

# A primeira página é 1 ou 0? O manual não diz: página 1 vazia, tenta a 0.
function Boletos($c, [string]$id, [datetime]$ini, [datetime]$fim) {
  $tudo = @(); $q = "/$id/authorized_direct_debits?_limit=200&initialDueDate=$($ini.ToString('yyyy-MM-dd'))&finalDueDate=$($fim.ToString('yyyy-MM-dd'))&titleSituation=ALL&_PageNumber="
  for ($pag = 1; $pag -le 20; $pag++) {
    $l = @(Pagina $c "$q$pag")
    if ($pag -eq 1 -and -not $l.Count) { return , @(Pagina $c "${q}0") }
    $tudo += $l
    if ($l.Count -lt 200) { return , $tudo }
  }
  throw 'boletos demais'
}

# A lista voltou vazia, mas o app do banco mostra boletos: tenta outras formas da mesma consulta (só leitura) e diz o que cada uma respondeu.
function Diagnostico($c, $area) {
  Write-Host "`nÁrea: situação $($area.status), DDA $($area.bankSlipAvailableActive), boletos $($area.bankSlipPaymentsActive), criada $($area.creationDate)"
  $h = (Get-Date).Date; $f = 'yyyy-MM-dd'
  $datas = "&initialDueDate=$($h.ToString($f))&finalDueDate=$($h.AddDays(30).ToString($f))"
  $base = '_limit=200&_PageNumber=1'
  foreach ($t in @(
      @('30 dias, sem filtro', "$base$datas"),
      @('30 dias, todos em aberto', "$base$datas&titleSituation=ALL"),
      @('30 dias, a vencer', "$base$datas&titleSituation=OPEN_TO_EXPIRE"),
      @('30 dias, origem todas', "$base$datas&titleSituation=ALL&titleOrigin=ALL"),
      @('30 dias, origem própria', "$base$datas&titleSituation=ALL&titleOrigin=OWN"),
      @('30 dias, página minúscula', "_limit=50&_pageNumber=1$datas"),
      @('sem datas', $base))) {
    try { $l = @((Hub $c 'Get' "/$($area.id)/authorized_direct_debits?$($t[1])" $null 'erro')._content | Where-Object { $_ }); $res = "$($l.Count) boletos" }
    catch { $l = @(); $res = $_.Exception.Message }
    Write-Host "  $($t[0]): $res"
    if ($l.Count) { return , $l }
  }
  return , @()
}

function Mostrar($l) {
  Write-Host "`nBoletos em aberto: $($l.Count)"
  foreach ($b in ($l | Sort-Object { "$($_.dueDate)" })) {
    $d = $b.dueDate; if ($d -is [datetime]) { $d = $d.ToString('yyyy-MM-dd') }
    $v = [decimal]::Parse([Convert]::ToString($b.nominalValue, [Globalization.CultureInfo]::InvariantCulture), [Globalization.NumberStyles]::Float, [Globalization.CultureInfo]::InvariantCulture)
    $n = $b.beneficiary.name; if (-not $n) { $n = $b.beneficiary.beneficiaryName }; if (-not $n) { $n = $b.beneficiaryName }
    Write-Host "  $("$d".Substring(8, 2))/$("$d".Substring(5, 2))  $((Reais ([long]($v * 100))).PadLeft(10))  $n"
  }
}

function ContaDaLoja {
  $l = @(Contas (Acesso))
  if ($l.Count -ne 1) { throw "esperava 1 conta no Santander, achei $($l.Count)" }
  @{ branch = ([string]$l[0].branchCode).PadLeft(4, '0'); number = ([string]$l[0].number).PadLeft(12, '0') }
}

function TestarDda {
  $conta = ContaDaLoja
  $script:SoDda = $true
  if (-not (Test-Path (ArquivoConfig 'producao'))) { Write-Host "`nAgora o acesso da aplicação do DDA (a nova, não a do extrato)."; Configurar }
  $c = Acesso
  Write-Host 'Conexão do DDA: OK'
  $ini = (Get-Date).Date.AddDays(-5); $fim = (Get-Date).Date.AddDays($Frente)
  # Se sobrou mais de uma, vale a que já tem a permissão.
  $area = @(Areas $c | Sort-Object { $_.bankSlipPaymentsActive -ne $true })[0]
  $l = @(); $motivo = ''
  try {
    if (-not $area) { $area = CriarArea $c $conta $false }
    $l = Boletos $c $area.id $ini $fim
    if (-not $l.Count) { $motivo = 'nenhum boleto encontrado' }
  } catch {
    if ($area.bankSlipPaymentsActive -eq $true) { throw }
    $motivo = $_.Exception.Message
  }
  if ($motivo -and $area.bankSlipPaymentsActive -ne $true) {
    Write-Host "`nSó com a consulta, o banco respondeu: $motivo"
    Write-Host 'O manual do banco diz que o DDA pede também o pagamento de boletos ligado.'
    Write-Host 'Se o DDA ainda não estiver ativado no Santander, ligar não adianta: ative primeiro.'
    Write-Host 'Se ligar: este robô continua sem saber pagar, mas a chave guardada neste computador teria essa permissão. Pix e TED ficam desligados.'
    if ((Read-Host 'Digite SIM para ligar, ou Enter para parar') -ne 'SIM') { Write-Host 'Parei aqui. Nada foi ligado.'; return }
    if ($area.id) { [void](Hub $c 'Delete' "/$($area.id)" $null 'não consegui trocar a área de trabalho') }
    $area = CriarArea $c $conta $true
    $l = Boletos $c $area.id $ini $fim
  }
  if (-not $l.Count) { $l = Diagnostico $c $area }
  Mostrar $l
  if (-not $l.Count) { Write-Host "O banco aceitou a consulta, mas não achou boletos de $($ini.ToString('dd/MM')) a $($fim.ToString('dd/MM')). Confira se o DDA está ativado no Santander." }
  Write-Host "`nPagamento de boletos nesta chave: $(if ($area.bankSlipPaymentsActive -eq $true) { 'LIGADO' } else { 'desligado' })"
  Write-Host 'Nada foi gravado na planilha.'
}

function Olhar {
  $script:SoDda = $true
  $c = Acesso
  $l = @(Areas $c $true)
  Write-Host "Áreas '$NOME': $($l.Count)"
  foreach ($a in $l) { $b = Diagnostico $c $a; if ($b.Count) { Mostrar $b; return } }
}

function Desfazer {
  $script:SoDda = $true
  $c = Acesso; $n = 0
  $l = @(Areas $c)
  if (-not $l.Count) { throw 'não achei nenhuma área no banco; o acesso guardado aqui não foi apagado' }
  foreach ($a in $l) { [void](Hub $c 'Delete' "/$($a.id)" $null 'o banco não apagou a área de trabalho'); $n++ }
  Remove-Item (ArquivoConfig 'producao')
  Write-Host "Áreas apagadas no banco: $n. Acesso do DDA apagado deste computador."
}

if ($env:DDA_SO_FUNCOES) { return } # testes
try { if ($Acao -eq 'desfazer') { Desfazer } elseif ($Acao -eq 'olhar') { Olhar } else { TestarDda } } catch { Parar "$($_.Exception.Message)" }
