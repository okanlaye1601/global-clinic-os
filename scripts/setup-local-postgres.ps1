$ErrorActionPreference = "Stop"

$ProjectRoot = Resolve-Path (Join-Path $PSScriptRoot "..")
$Psql = "C:\Program Files\PostgreSQL\17\bin\psql.exe"
$DbName = "global_clinic_os"
$DbUser = "postgres"
$DbHost = "127.0.0.1"
$DbPort = "5432"

if (-not (Test-Path -LiteralPath $Psql)) {
  throw "No se encontro psql.exe en $Psql"
}

Write-Host "Global Clinic OS - setup local PostgreSQL"
Write-Host "Ingresa la contrasena local del usuario postgres. No se mostrara en pantalla."
$SecurePassword = Read-Host "Password postgres" -AsSecureString
$Bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($SecurePassword)
$PlainPassword = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($Bstr)
[Runtime.InteropServices.Marshal]::ZeroFreeBSTR($Bstr)

try {
  $env:PGPASSWORD = $PlainPassword

  Write-Host "Verificando conexion..."
  & $Psql -h $DbHost -p $DbPort -U $DbUser -d postgres -v ON_ERROR_STOP=1 -c "SELECT version();" | Out-Host

  Write-Host "Creando base si no existe..."
  $Exists = & $Psql -h $DbHost -p $DbPort -U $DbUser -d postgres -tAc "SELECT 1 FROM pg_database WHERE datname = '$DbName';"
  $ExistsText = ($Exists | Out-String).Trim()
  if ($ExistsText -ne "1") {
    & $Psql -h $DbHost -p $DbPort -U $DbUser -d postgres -v ON_ERROR_STOP=1 -c "CREATE DATABASE $DbName;" | Out-Host
  } else {
    Write-Host "La base $DbName ya existe."
  }

  $EncodedPassword = [System.Uri]::EscapeDataString($PlainPassword)
  $SecretBytes = New-Object byte[] 48
  $Rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
  try {
    $Rng.GetBytes($SecretBytes)
  } finally {
    $Rng.Dispose()
  }
  $SessionSecret = [Convert]::ToBase64String($SecretBytes)

  $EnvPath = Join-Path $ProjectRoot ".env"
  $EnvContent = @(
    "DATABASE_URL=`"postgresql://${DbUser}:${EncodedPassword}@${DbHost}:${DbPort}/${DbName}?schema=public`"",
    "SESSION_SECRET=`"$SessionSecret`"",
    "APP_URL=`"http://localhost:3000`"",
    "LOG_LEVEL=`"info`""
  )
  Set-Content -Path $EnvPath -Value $EnvContent -Encoding UTF8
  Write-Host ".env creado en $EnvPath"

  Push-Location $ProjectRoot
  try {
    Write-Host "Ejecutando migraciones Prisma..."
    npm.cmd run db:migrate -- --name phase0_foundation

    Write-Host "Cargando seed demo..."
    npm.cmd run db:seed

    Write-Host "Validando build, lint y tests..."
    npm.cmd run lint
    npm.cmd test
    npm.cmd run build
  } finally {
    Pop-Location
  }

  Write-Host "Setup completo."
} finally {
  Remove-Item Env:\PGPASSWORD -ErrorAction SilentlyContinue
  $PlainPassword = $null
}
