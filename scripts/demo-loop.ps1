# One testnet pass: mint a demo stable (Circle's faucet is captcha-gated),
# then sale -> ladder -> fund -> repay on the Sash contract.
param([switch]$SalesOnly)
$ErrorActionPreference = "Stop"
$stellar = "$env:USERPROFILE\bin\stellar-30\stellar.exe"
$issuer = "GAVOGGBZQSU5AVYWWRZSXL3GYG3DCKEHPCC6KDTMQXHDRAZONE3DLF7U"
$asset = "SASH:$issuer"
$sac = "CDGHQHBYFDZXQWQ562LLOX5KA73SG66NI7JF2BZP3ODC35NSEPCX3R4S"
$contract = "CCCYYW5VII7NBC7XLDWN6NUCNO2J2JOTHHTJA6KHLDZZRMB4IKVFDRIE"
$network = "testnet"

function Invoke-Stellar([string]$argsLine) {
  $psi = New-Object System.Diagnostics.ProcessStartInfo
  $psi.FileName = $stellar
  $psi.Arguments = $argsLine
  $psi.RedirectStandardOutput = $true
  $psi.RedirectStandardError = $true
  $psi.UseShellExecute = $false
  $p = [System.Diagnostics.Process]::Start($psi)
  $stdout = $p.StandardOutput.ReadToEnd()
  $stderr = $p.StandardError.ReadToEnd()
  $p.WaitForExit()
  $script:lastErr = $stderr
  if ($p.ExitCode -ne 0) { throw "stellar failed ($($p.ExitCode)): $stderr" }
  return $stdout.Trim()
}

function Last-TxHash {
  if ($script:lastErr -match "tx/([a-f0-9]{64})") { return $Matches[1] }
  return $null
}

function Send-Classic([string]$buildArgs) {
  $unsigned = Invoke-Stellar "$buildArgs --build-only"
  $signed = Invoke-Stellar "--quiet tx sign --sign-with-key oja-orbit --network $network $unsigned"
  $sent = Invoke-Stellar "--quiet tx send --network $network $signed"
  $json = $sent | ConvertFrom-Json
  return $json.tx_hash
}

function Send-As([string]$signer, [string]$buildArgs) {
  $unsigned = Invoke-Stellar "$buildArgs --build-only"
  $signed = Invoke-Stellar "--quiet tx sign --sign-with-key $signer --network $network $unsigned"
  $sent = Invoke-Stellar "--quiet tx send --network $network $signed"
  $json = $sent | ConvertFrom-Json
  return $json.tx_hash
}

$log = [ordered]@{}
$holders = @{
  "sash-merchant" = "GDBP5AOZGAPHJ7CWGY7QLX7UPIIVNPNZFCN4TRAA3PW5NNFQHGPRQHLT"
  "sash-a" = "GCHNZNXMX7P6SWUBYD3D4TXKYMTWURN3ROQPSIV4B4W6ZVTZXJGTXUM6"
  "sash-b" = "GDLMAMPXZZPJSDRD76NNLNPUX6LGLOB3G3FYMNHVSEDQUEWR5WNHXQD4"
  "sash-c" = "GBLTFKSDOGU756DXUIEH4LAHYXTHO2U76JBNH37AR4H4GUKXILDMHXIZ"
  "sash-lender" = "GAUQRTNS62VMIVRLFDON5XTKKVGJ4NVGQ2HMNCQBHJFQDCVOCT6GPD7A"
}

if (-not $SalesOnly) {
  foreach ($name in $holders.Keys) {
    $dest = $holders[$name]
    Write-Host "trust+mint $name"
    $log["trust-$name"] = Send-As $name "tx new change-trust --source-account $name --network $network --line $asset"
    $log["mint-$name"] = Send-Classic "tx new payment --source-account oja-orbit --network $network --destination $dest --asset $asset --amount 5000000000"
  }

  Write-Host "init"
  Invoke-Stellar "contract invoke --id $contract --network $network --source-account sash-merchant --send=yes -- init_merchant --owner sash-merchant --name Sash --usdc $sac" | Out-Null
  $log["init"] = Last-TxHash
}

$sales = @(
  @{ who = "sash-a"; id = 1 },
  @{ who = "sash-b"; id = 2 },
  @{ who = "sash-c"; id = 3 },
  @{ who = "sash-a"; id = 4 },
  @{ who = "sash-b"; id = 5 }
)
foreach ($sale in $sales) {
  Write-Host "sale $($sale.id)"
  Invoke-Stellar "contract invoke --id $contract --network $network --source-account $($sale.who) --send=yes -- pay_invoice --merchant sash-merchant --payer $($sale.who) --amount 200000000 --invoice_id $($sale.id) --ngn_amount 0 --fx_rate 0 --oracle_ts 0" | Out-Null
  $log["sale-$($sale.id)"] = Last-TxHash
}

Write-Host "advance"
Invoke-Stellar "contract invoke --id $contract --network $network --source-account sash-merchant --send=yes -- request_advance --merchant sash-merchant --principal 100000000" | Out-Null
$log["request"] = Last-TxHash
Invoke-Stellar "contract invoke --id $contract --network $network --source-account sash-lender --send=yes -- fund_advance --advance_id 1 --lender sash-lender" | Out-Null
$log["fund"] = Last-TxHash
Write-Host "repay"
Invoke-Stellar "contract invoke --id $contract --network $network --source-account sash-c --send=yes -- pay_invoice --merchant sash-merchant --payer sash-c --amount 500000000 --invoice_id 6 --ngn_amount 0 --fx_rate 0 --oracle_ts 0" | Out-Null
$log["repay"] = Last-TxHash

$log | ConvertTo-Json | Set-Content -Path (Join-Path $PSScriptRoot "..\deployments\demo-loop.json")
$log.GetEnumerator() | ForEach-Object { Write-Host "$($_.Key) $($_.Value)" }
