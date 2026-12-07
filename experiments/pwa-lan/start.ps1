param(
  [Parameter(Mandatory=$true)][string]$Name,
  [string]$Bind = '127.0.0.1',
  [int]$Port = 8443
)
$ErrorActionPreference = 'Stop'
$parsedName = $null
$isIp = [System.Net.IPAddress]::TryParse($Name, [ref]$parsedName)
if (!$isIp -and $Name -notmatch '^(?=.{1,253}$)([A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?)(\.([A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?))*$') { throw 'Name должен быть IP-адресом или DNS-именем.' }
if ($Bind -in @('0.0.0.0','::','::0')) { throw 'Wildcard bind запрещён. Укажите конкретный адрес интерфейса.' }
$parsedBind = $null
if (![System.Net.IPAddress]::TryParse($Bind, [ref]$parsedBind)) { throw 'Bind должен быть конкретным IP-адресом интерфейса.' }
if ($Port -lt 1 -or $Port -gt 65535) { throw 'Порт должен быть от 1 до 65535.' }
$openssl = (Get-Command openssl -ErrorAction Stop).Source
$tempRoot = [System.IO.Path]::GetFullPath([System.IO.Path]::GetTempPath())
$temp = Join-Path $tempRoot ('extendly-pwa-lan-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $temp | Out-Null
try {
  $caKey = Join-Path $temp 'ca.key'; $caCert = Join-Path $temp 'ca.crt'
  $key = Join-Path $temp 'server.key'; $csr = Join-Path $temp 'server.csr'; $cert = Join-Path $temp 'server.crt'
  $profile = Join-Path $temp 'ca.mobileconfig'; $der = Join-Path $temp 'ca.der'; $ext = Join-Path $temp 'server.ext'
  & $openssl req -x509 -newkey rsa:3072 -sha256 -days 3 -nodes -keyout $caKey -out $caCert -subj '/CN=Extendly temporary PWA LAN CA' -addext 'basicConstraints=critical,CA:TRUE' -addext 'keyUsage=critical,keyCertSign,cRLSign'
  if ($LASTEXITCODE -ne 0) { throw 'Не удалось создать локальный CA.' }
  & $openssl req -new -newkey rsa:2048 -nodes -keyout $key -out $csr -subj "/CN=$Name"
  if ($LASTEXITCODE -ne 0) { throw 'Не удалось создать ключ HTTPS-сервера.' }
  $san = if ([System.Net.IPAddress]::TryParse($Name, [ref]$parsedName)) { "IP:$Name" } else { "DNS:$Name" }
  @("subjectAltName=$san",'extendedKeyUsage=serverAuth','keyUsage=digitalSignature,keyEncipherment','basicConstraints=CA:FALSE') | Set-Content -LiteralPath $ext -Encoding ascii
  & $openssl x509 -req -in $csr -CA $caCert -CAkey $caKey -CAcreateserial -out $cert -days 3 -sha256 -extfile $ext
  if ($LASTEXITCODE -ne 0) { throw 'Не удалось подписать HTTPS-сертификат.' }
  & $openssl x509 -in $caCert -outform DER -out $der
  if ($LASTEXITCODE -ne 0) { throw 'Не удалось подготовить CA-профиль.' }
  $payload = [Convert]::ToBase64String([IO.File]::ReadAllBytes($der))
  $profileId = [guid]::NewGuid().ToString().ToUpperInvariant(); $payloadId = [guid]::NewGuid().ToString().ToUpperInvariant()
  $xml = @"
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict><key>PayloadContent</key><array><dict><key>PayloadCertificateFileName</key><string>Extendly-Test-CA.cer</string><key>PayloadContent</key><data>$payload</data><key>PayloadDescription</key><string>Temporary Extendly local HTTPS test CA</string><key>PayloadDisplayName</key><string>Extendly temporary PWA LAN CA</string><key>PayloadIdentifier</key><string>local.extendly.testca.$payloadId</string><key>PayloadType</key><string>com.apple.security.root</string><key>PayloadUUID</key><string>$payloadId</string><key>PayloadVersion</key><integer>1</integer></dict></array><key>PayloadDescription</key><string>Short-lived certificate for the Extendly local PWA test</string><key>PayloadDisplayName</key><string>Extendly temporary PWA LAN CA</string><key>PayloadIdentifier</key><string>local.extendly.testca.profile.$profileId</string><key>PayloadRemovalDisallowed</key><false/><key>PayloadType</key><string>Configuration</string><key>PayloadUUID</key><string>$profileId</string><key>PayloadVersion</key><integer>1</integer></dict></plist>
"@
  [IO.File]::WriteAllText($profile, $xml, [Text.UTF8Encoding]::new($false))
  $fingerprint = (& $openssl x509 -in $caCert -noout -fingerprint -sha256) -replace '^.*=', ''
  if ($LASTEXITCODE -ne 0) { throw 'Не удалось вычислить отпечаток CA.' }
  Write-Host "SHA-256 CA: $fingerprint"
  Write-Host "Публичный сертификат CA для проверки HTTPS: $caCert"
  Write-Host "Профиль CA для ручного переноса на тестовое устройство: $profile"
  Write-Host 'Сертификат НЕ установлен и НЕ добавлен в доверенные хранилища.'
  & node (Join-Path $PSScriptRoot 'server.mjs') --name $Name --bind $Bind --port $Port --key $key --cert $cert --profile $profile --fingerprint $fingerprint
} finally {
  $resolved = [System.IO.Path]::GetFullPath($temp)
  if ($resolved.StartsWith($tempRoot.TrimEnd([IO.Path]::DirectorySeparatorChar) + [IO.Path]::DirectorySeparatorChar, [System.StringComparison]::OrdinalIgnoreCase) -and (Split-Path $resolved -Leaf).StartsWith('extendly-pwa-lan-')) {
    Remove-Item -LiteralPath $resolved -Recurse -Force -ErrorAction SilentlyContinue
  }
}

