$ErrorActionPreference = 'SilentlyContinue'
$repoRoot = Split-Path -Parent $PSScriptRoot
$appUrl = 'http://localhost:5173'

function Test-UrlReady([string]$url) {
  try {
    $req = [System.Net.WebRequest]::Create($url)
    $req.Timeout = 1000
    $resp = $req.GetResponse()
    $resp.Close()
    return $true
  } catch {
    return $false
  }
}

if (-not (Test-UrlReady $appUrl)) {
  Start-Process -FilePath 'cmd.exe' -ArgumentList '/c npm run dev' -WorkingDirectory $repoRoot -WindowStyle Hidden
  for ($i = 0; $i -lt 40; $i++) {
    if (Test-UrlReady $appUrl) { break }
    Start-Sleep -Milliseconds 500
  }
}

$chrome = 'C:\Program Files\Google\Chrome\Application\chrome.exe'
$edge = 'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'

if (Test-Path $chrome) {
  Start-Process -FilePath $chrome -ArgumentList "--app=$appUrl", '--new-window'
} elseif (Test-Path $edge) {
  Start-Process -FilePath $edge -ArgumentList "--app=$appUrl", '--new-window'
} else {
  Start-Process $appUrl
}
