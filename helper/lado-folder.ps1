<#
  LADO folder helper: sends new files from one folder to LADO.
  For a scale computer, a scanner, or a program that saves its report into a folder.

  First time (asks for the key once and keeps it locked to this Windows user):
    powershell -ExecutionPolicy Bypass -File lado-folder.ps1 -Folder "C:\Scales\Reports" -Lado "http://localhost:3500"
  To keep watching the folder, add:  -Watch

  It only reads the folder. It never changes, moves or deletes a file.
#>
param(
  [Parameter(Mandatory = $true)][string]$Folder,
  [string]$Lado = 'http://localhost:3500',
  [switch]$Watch,
  [int]$Seconds = 60,
  [switch]$NewKey,
  [string]$Keep = (Join-Path $env:APPDATA 'LADO')
)
$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12

$kinds = '.xlsx', '.xlsm', '.csv', '.tsv', '.txt', '.pdf', '.jpg', '.jpeg', '.png', '.webp', '.eml', '.msg'
$most = 4MB
$Lado = $Lado.TrimEnd('/')
if (-not (Test-Path -LiteralPath $Folder -PathType Container)) { Write-Host "There is no folder $Folder"; exit 2 }
if ($Lado -notmatch '^https://' -and $Lado -notmatch '^http://(localhost|127\.0\.0\.1)(:\d+)?$') { Write-Host 'The address of LADO has to start with https://'; exit 2 }

New-Item -ItemType Directory -Force -Path $Keep | Out-Null
$keyFile = Join-Path $Keep 'key.txt'
$sentFile = Join-Path $Keep 'sent.txt'

# The key is locked with the Windows account: the file is useless on another computer.
if ($NewKey -or -not (Test-Path -LiteralPath $keyFile)) {
  if ($env:LADO_KEY) { $secret = ConvertTo-SecureString $env:LADO_KEY -AsPlainText -Force }
  else { $secret = Read-Host 'Paste the LADO key' -AsSecureString }
  ConvertFrom-SecureString $secret | Set-Content -LiteralPath $keyFile -Encoding ASCII
}
$secure = Get-Content -LiteralPath $keyFile | Select-Object -First 1 | ConvertTo-SecureString
$key = (New-Object System.Management.Automation.PSCredential 'lado', $secure).GetNetworkCredential().Password

$sent = New-Object 'System.Collections.Generic.HashSet[string]'
if (Test-Path -LiteralPath $sentFile) { Get-Content -LiteralPath $sentFile | ForEach-Object { if ($_.Length -ge 64) { [void]$sent.Add($_.Substring(0, 64)) } } }

function Send-NewFile {
  foreach ($file in Get-ChildItem -LiteralPath $Folder -File | Sort-Object LastWriteTime) {
    if ($kinds -notcontains $file.Extension.ToLower()) { continue }
    # A file that is still being written waits for the next round.
    if (((Get-Date) - $file.LastWriteTime).TotalSeconds -lt 3) { continue }
    try { $hash = (Get-FileHash -LiteralPath $file.FullName -Algorithm SHA256).Hash } catch { continue }
    if ($sent.Contains($hash)) { continue }
    if ($file.Length -gt $most) { Write-Host "$($file.Name): too big, up to 4 MB"; continue }
    $head = @{ Authorization = "Bearer $key"; 'X-File-Name' = [Uri]::EscapeDataString($file.Name) }
    $says = $null
    try {
      $bytes = [IO.File]::ReadAllBytes($file.FullName)
      $says = Invoke-RestMethod -Method Post -Uri "$Lado/api/v1/files" -Headers $head -ContentType 'application/octet-stream' -Body $bytes
    } catch {
      $code = 0
      if ($_.Exception.Response) { $code = [int]$_.Exception.Response.StatusCode }
      if ($code -eq 401) { Write-Host 'LADO does not accept the key. Make a new one and start again with -NewKey'; exit 3 }
      # LADO looked at the file and cannot use it. It would say the same tomorrow.
      if ($code -eq 422) { Write-Host "$($file.Name): LADO cannot use this file"; $says = $false }
      else { Write-Host "$($file.Name): LADO did not answer, trying again later"; return }
    }
    if ($says) {
      foreach ($one in $says.files) {
        $what = switch ($one.state) { 'done' { if ($one.what -eq 'table') { "$($one.added) new, $($one.known) already there" } else { "put to load $($one.load)" } } 'waits' { 'waits for a person in LADO' } 'again' { 'was there already' } default { $one.why } }
        Write-Host "$($one.name): $what"
      }
    }
    [void]$sent.Add($hash)
    Add-Content -LiteralPath $sentFile -Value "$hash $($file.Name)" -Encoding UTF8
  }
}

do {
  Send-NewFile
  if ($Watch) { Start-Sleep -Seconds ([Math]::Max($Seconds, 5)) }
} while ($Watch)
