$ErrorActionPreference = "Stop"
if (-not $env:USACO_IDE_USER_DATA_DIR) {
  throw "Set USACO_IDE_USER_DATA_DIR to your Practice data directory first. See README.md."
}
$env:USACO_IDE_HOST = "127.0.0.1"
$env:USACO_COMPANION_PORT = "0"
npm.cmd --prefix (Join-Path $PSScriptRoot "..") start
exit $LASTEXITCODE
