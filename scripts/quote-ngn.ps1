# Read Reflector FX. Testnet fiat has no NGN price. Mainnet does.
# Prints the raw prices() result. Conversion uses quoteFromFeed in app/src/orbit/money.ts.
$ErrorActionPreference = "Stop"
$env:Path = "$env:USERPROFILE\bin\stellar-30;" + $env:Path
$dir = Join-Path $env:TEMP "oja-reflector"
New-Item -ItemType Directory -Force -Path $dir | Out-Null
Set-Content -Path (Join-Path $dir "ngn.json") -Value '{"Other":"NGN"}' -Encoding ascii

Write-Host "testnet NGN (expect null)"
stellar contract invoke `
  --id CCSSOHTBL3LEWUCBBEB5NJFC2OKFRC74OWEIJIZLRJBGAAU4VMU5NV4W `
  --network testnet --source-account none `
  -- lastprice --asset-file-path (Join-Path $dir "ngn.json")

Write-Host "mainnet NGN last five"
stellar contract invoke `
  --id CBKGPWGKSKZF52CFHMTRR23TBWTPMRDIYZ4O2P5VS65BMHYH4DXMCJZC `
  --source-account none `
  --rpc-url https://mainnet.sorobanrpc.com `
  --network-passphrase "Public Global Stellar Network ; September 2015" `
  -- prices --asset-file-path (Join-Path $dir "ngn.json") --records 5
