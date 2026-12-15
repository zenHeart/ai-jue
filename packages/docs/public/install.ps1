param(
  [Parameter(Mandatory)][ValidateSet('codex','claude')][string]$Agent,
  [ValidateSet('en','zh')][string]$Lang = 'en',
  [switch]$SessionOnly
)
$ErrorActionPreference = 'Stop'
$root = Join-Path $env:USERPROFILE '.ai-jue'
$bin = Join-Path $root 'bin'
$app = Join-Path $root 'runtime\1.4.0'
$runtime = Join-Path $root 'runtime\node-v22.24.0-win-x64'
foreach ($dir in @($root,$bin,(Join-Path $root 'runtime'),$app,$runtime)) {
  if ((Test-Path -LiteralPath $dir) -and ((Get-Item -Force -LiteralPath $dir).Attributes -band [IO.FileAttributes]::ReparsePoint)) {
    throw 'Choose a local user directory without junctions for Jue.'
  }
}
[IO.Directory]::CreateDirectory($bin) | Out-Null
[IO.Directory]::CreateDirectory($app) | Out-Null
$shim = Join-Path $bin 'jue.cmd'
if ((Test-Path -LiteralPath $shim) -and !(Select-String -LiteralPath $shim -SimpleMatch 'rem Managed by ai-jue' -Quiet)) {
  throw 'An unmanaged jue.cmd exists. Move it before installing.'
}
Push-Location -LiteralPath $app
$tmp = Join-Path $app ([Guid]::NewGuid().ToString())
try {
  [IO.Directory]::CreateDirectory($tmp) | Out-Null
  $node = (Get-Command node.exe -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1).Source
  if ($node) {
    $version = [Version]((& $node -v).TrimStart('v'))
    if ($version -lt [Version]'22.12.0' -or !(Test-Path (Join-Path (Split-Path $node) 'npm.cmd'))) { $node = $null }
  }
  if (!$node) {
    if ($env:PROCESSOR_ARCHITECTURE -ne 'AMD64') { throw 'Install Node.js 22.12+ with npm and retry.' }
    $node = Join-Path $runtime 'node.exe'
    if (!(Test-Path -LiteralPath $node)) {
      $zip = Join-Path $tmp 'node.zip'
      [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
      Invoke-WebRequest -UseBasicParsing -Uri 'https://nodejs.org/dist/v22.24.0/node-v22.24.0-win-x64.zip' -OutFile $zip -TimeoutSec 180
      if ((Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash -ne '4263b6f719b291ceec663d4416100e745429f3981e76eb97d362409e635e3366') { throw 'Node.js checksum mismatch' }
      Expand-Archive -LiteralPath $zip -DestinationPath $tmp
      Move-Item -LiteralPath (Join-Path $tmp 'node-v22.24.0-win-x64') -Destination (Join-Path $root 'runtime')
    }
  }
  $nodeBin = Split-Path $node
  $env:Path = "$nodeBin;$env:Path"
  $cli = Join-Path $app 'node_modules\ai-jue\dist\cli.js'
  $manifest = Join-Path $app 'node_modules\jue-preset-base\package.json'
  if (!(Test-Path $cli) -or !(Test-Path $manifest) -or (Get-Content $manifest -Raw | ConvertFrom-Json).version -ne '1.4.0') {
    & (Join-Path $nodeBin 'npm.cmd') install --prefix $app --ignore-scripts --no-fund --no-audit --loglevel=error jue-preset-base@1.4.0
    if ($LASTEXITCODE) { throw 'Jue installation failed.' }
  }
  $flags = @('apply','--base-skills','--scope','user','--adapter',$Agent,'--lang',$Lang)
  # Windows PowerShell turns redirected native stderr (including progress) into
  # ErrorRecords. Check process exit codes without treating progress as failure.
  $ErrorActionPreference = 'Continue'
  & $node $cli @flags
  if ($LASTEXITCODE) { throw 'Review skill conflicts before retrying.' }
  & $node $cli @flags --check
  if ($LASTEXITCODE) { throw 'Jue verification failed.' }
  $ErrorActionPreference = 'Stop'
  $launcher = "@echo off`r`nrem Managed by ai-jue`r`nsetlocal`r`nset `"PATH=$nodeBin;%PATH%`"`r`n`"$node`" `"%~dp0..\runtime\1.4.0\node_modules\ai-jue\dist\cli.js`" %*`r`n"
  [IO.File]::WriteAllText((Join-Path $tmp 'jue.cmd'), $launcher, [Text.Encoding]::Default)
  Move-Item -LiteralPath (Join-Path $tmp 'jue.cmd') -Destination $shim -Force
  $current = [Environment]::GetEnvironmentVariable('Path','User')
  if (!$SessionOnly -and ($current -split ';') -notcontains $bin) {
    [Environment]::SetEnvironmentVariable('Path', "$bin;$current", 'User')
  }
  $env:Path = "$bin;$env:Path"
  & $shim --version
  if ($LASTEXITCODE) { throw 'The global command did not start.' }
  Write-Output "Open a fresh $Agent session. Run: jue inspect --assets"
} finally {
  Pop-Location
  if (Test-Path -LiteralPath $tmp) { Remove-Item -LiteralPath $tmp -Recurse -Force }
}
