# Lambda renthus-alb-rule-mirror + regra EventBridge de 1 minuto (ADR 0019 D9).
# Copia o forward da regra gerenciada pelo ECS Express para a regra dos dominios proprios.
# Uso: powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\deploy-alb-rule-mirror.ps1

param(
    [string]$Profile = "renthus",
    [string]$Region = "sa-east-1",
    [string]$SourceRuleArn = "arn:aws:elasticloadbalancing:sa-east-1:696457893414:listener-rule/app/ecs-express-gateway-alb-3b965fbc/38b88931cb4a8176/2d06266563f45cc0/5c87a7cd1a5dfe62",
    [string]$TargetRuleArn = "arn:aws:elasticloadbalancing:sa-east-1:696457893414:listener-rule/app/ecs-express-gateway-alb-3b965fbc/38b88931cb4a8176/2d06266563f45cc0/5bfeb5296ea59ec7"
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
Set-Location $Root

$AccountId = "696457893414"
$FunctionName = "renthus-alb-rule-mirror"
$RoleName = "renthus-alb-rule-mirror-role"
$RuleName = "renthus-alb-rule-mirror-1m"
$RoleArn = "arn:aws:iam::${AccountId}:role/${RoleName}"

function Invoke-Aws {
    param([string[]]$CommandArgs)
    $out = & aws --profile $Profile --region $Region --no-cli-pager @CommandArgs
    if ($LASTEXITCODE -ne 0) { throw "aws falhou: $($CommandArgs -join ' ')" }
    return $out
}

function Write-TempJson {
    param([string]$Name, [string]$Json)
    $path = Join-Path $env:TEMP $Name
    [System.IO.File]::WriteAllText($path, $Json, [System.Text.UTF8Encoding]::new($false))
    return "file://" + ($path -replace "\\", "/")
}

$prev = $ErrorActionPreference
$ErrorActionPreference = "Continue"
& aws --profile $Profile iam get-role --role-name $RoleName --output text --query Role.Arn 2>$null | Out-Null
$roleExists = $LASTEXITCODE -eq 0
$ErrorActionPreference = $prev
if (-not $roleExists) {
    $trust = Write-TempJson "alb-mirror-trust.json" '{"Version":"2012-10-17","Statement":[{"Effect":"Allow","Principal":{"Service":"lambda.amazonaws.com"},"Action":"sts:AssumeRole"}]}'
    Invoke-Aws @("iam", "create-role", "--role-name", $RoleName, "--assume-role-policy-document", $trust) | Out-Null
    Invoke-Aws @("iam", "attach-role-policy", "--role-name", $RoleName, "--policy-arn", "arn:aws:iam::aws:policy/service-role/AWSLambdaBasicExecutionRole") | Out-Null
    Start-Sleep -Seconds 10
}
$policy = @{
    Version = "2012-10-17"
    Statement = @(
        @{ Effect = "Allow"; Action = "elasticloadbalancing:DescribeRules"; Resource = "*" },
        @{ Effect = "Allow"; Action = "elasticloadbalancing:ModifyRule"; Resource = $TargetRuleArn }
    )
} | ConvertTo-Json -Depth 6 -Compress
Invoke-Aws @("iam", "put-role-policy", "--role-name", $RoleName, "--policy-name", "alb-rule-mirror", "--policy-document", (Write-TempJson "alb-mirror-policy.json" $policy)) | Out-Null

$distDir = Join-Path $Root "dist\renthus-alb-rule-mirror"
$zipPath = Join-Path $Root "dist\renthus-alb-rule-mirror.zip"
if (Test-Path $distDir) { Remove-Item -Recurse -Force $distDir }
New-Item -ItemType Directory -Path $distDir | Out-Null
Copy-Item (Join-Path $Root "infra\renthus-alb-rule-mirror\src\index.mjs") $distDir
if (Test-Path $zipPath) { Remove-Item -Force $zipPath }
Add-Type -AssemblyName "System.IO.Compression.FileSystem"
[System.IO.Compression.ZipFile]::CreateFromDirectory($distDir, $zipPath)
$zipUri = "fileb://" + ($zipPath -replace "\\", "/")

$envJson = @{ Variables = @{ SOURCE_RULE_ARN = $SourceRuleArn; TARGET_RULE_ARN = $TargetRuleArn } } | ConvertTo-Json -Depth 4 -Compress
$envUri = Write-TempJson "alb-mirror-env.json" $envJson

$ErrorActionPreference = "Continue"
& aws --profile $Profile --region $Region lambda get-function --function-name $FunctionName --output text 2>$null | Out-Null
$fnExists = $LASTEXITCODE -eq 0
$ErrorActionPreference = $prev
if (-not $fnExists) {
    Invoke-Aws @(
        "lambda", "create-function", "--function-name", $FunctionName,
        "--runtime", "nodejs22.x", "--role", $RoleArn, "--handler", "index.handler",
        "--zip-file", $zipUri, "--timeout", "20", "--memory-size", "128",
        "--environment", $envUri, "--architectures", "x86_64",
        "--description", "Espelha a regra do ECS Express na regra dos dominios proprios (ADR 0019 D9)"
    ) | Out-Null
} else {
    Invoke-Aws @("lambda", "update-function-code", "--function-name", $FunctionName, "--zip-file", $zipUri) | Out-Null
    Invoke-Aws @("lambda", "wait", "function-updated", "--function-name", $FunctionName) | Out-Null
    Invoke-Aws @("lambda", "update-function-configuration", "--function-name", $FunctionName, "--environment", $envUri) | Out-Null
}
Invoke-Aws @("lambda", "wait", "function-updated", "--function-name", $FunctionName) | Out-Null
$fnArn = (Invoke-Aws @("lambda", "get-function", "--function-name", $FunctionName, "--query", "Configuration.FunctionArn", "--output", "text") | Out-String).Trim()

Invoke-Aws @(
    "events", "put-rule", "--name", $RuleName,
    "--schedule-expression", "rate(1 minute)", "--state", "ENABLED",
    "--description", "Espelha a regra do ECS Express na regra dos dominios proprios (ADR 0019 D9)"
) | Out-Null
$targets = Write-TempJson "alb-mirror-targets.json" "[{`"Id`":`"$FunctionName`",`"Arn`":`"$fnArn`"}]"
Invoke-Aws @("events", "put-targets", "--rule", $RuleName, "--targets", $targets) | Out-Null
$ruleArn = (Invoke-Aws @("events", "describe-rule", "--name", $RuleName, "--query", "Arn", "--output", "text") | Out-String).Trim()
$ErrorActionPreference = "Continue"
& aws --profile $Profile --region $Region lambda add-permission --function-name $FunctionName `
    --statement-id "eventbridge-$RuleName" --action "lambda:InvokeFunction" `
    --principal events.amazonaws.com --source-arn $ruleArn 2>$null | Out-Null
$ErrorActionPreference = $prev

$outFile = Join-Path $env:TEMP "alb-mirror-invoke.json"
Invoke-Aws @("lambda", "invoke", "--function-name", $FunctionName, $outFile) | Out-Null
Write-Host "Invocacao: $(Get-Content $outFile -Raw)"
Write-Host "OK: $FunctionName a cada 1 minuto ($RuleName)"
