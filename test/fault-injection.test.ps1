$ErrorActionPreference = 'Stop'
$document = Join-Path (Join-Path (Split-Path $PSScriptRoot) 'lab-guide') '06-troubleshoot-connectivity-failure.md'
$markdown = Get-Content -LiteralPath $document -Raw
$blocks = [regex]::Matches($markdown, '```powershell\r?\n([\s\S]*?)```')
$scriptsDirectory = Join-Path (Split-Path $document) 'scripts'
$injectionCode = Get-Content -LiteralPath (Join-Path $scriptsDirectory 'inject-fault.ps1') -Raw
$restorationCode = Get-Content -LiteralPath (Join-Path $scriptsDirectory 'restore-connectivity.ps1') -Raw
foreach ($code in @($blocks | ForEach-Object { $_.Groups[1].Value }) + @($injectionCode, $restorationCode)) {
    $tokens = $null
    $errors = $null
    $null = [System.Management.Automation.Language.Parser]::ParseInput(
        $code, [ref]$tokens, [ref]$errors)
    if ($errors.Count) { throw ($errors | Out-String) }
}
$inject = [scriptblock]::Create($injectionCode)
$restore = [scriptblock]::Create($restorationCode)
$subscriptionId = '11111111-1111-1111-1111-111111111111'
$groupName = 'Different-Resource-Group'
$tableId = "/subscriptions/$subscriptionId/resourceGroups/$groupName/providers/Microsoft.Network/routeTables/Unexpected-Table-Name"

function Assert-True($condition, $message) {
    if (-not $condition) { throw $message }
}

function Reset-Fixture {
    $script:route = [pscustomobject]@{
        id = "$tableId/routes/Renamed-Route"
        name = 'Renamed-Route'
        addressPrefix = '10.2.0.0/16'
        nextHopType = 'VirtualAppliance'
        nextHopIpAddress = '10.0.1.7'
        provisioningState = 'Succeeded'
    }
    $script:source = [pscustomobject]@{
        id = 'source-subnet-id'
        addressPrefix = '10.1.0.0/24'
        routeTable = @{ id = $tableId }
    }
    $script:destination = [pscustomobject]@{
        id = 'destination-subnet-id'
        addressPrefixes = @('10.2.0.0/24')
    }
    $script:subnets = @($script:source, $script:destination)
    $script:associations = @(@{ id = $script:source.id })
    $script:backup = $null
    $script:updateCalls = @()
    $script:messages = @()
    $script:failCommand = ''
    $script:badVerification = $false
    $script:answers = [System.Collections.Generic.Queue[string]]::new()
    foreach ($answer in @($subscriptionId, $groupName, '10.0.1.7', 'yes')) {
        $script:answers.Enqueue($answer)
    }
}

function Read-Host {
    param($Prompt)
    if (-not $script:answers.Count) { throw "Unexpected prompt: $Prompt" }
    $script:answers.Dequeue()
}

function Write-Host {
    $script:messages += $args -join ' '
}

function Set-Content {
    param($LiteralPath, $Encoding, [Parameter(ValueFromPipeline)]$Value)
    process {
        Assert-True ($LiteralPath -like '*aznet-lab-backup-*.json') 'Unexpected backup path.'
        $script:backup = $Value | ConvertFrom-Json
    }
}

function Get-Content {
    param($LiteralPath, [switch]$Raw)
    Assert-True ($LiteralPath -eq 'uploaded-backup.json') 'Unexpected restore input.'
    $script:backup | ConvertTo-Json
}

function az {
    $command = $args[0..([Math]::Min(3, $args.Count - 1))] -join ' '
    $global:LASTEXITCODE = 0
    if ($script:failCommand -and $command.StartsWith($script:failCommand)) {
        $global:LASTEXITCODE = 1
        return
    }
    $result = switch -Wildcard ($command) {
        'account show *' { @{ id = $subscriptionId; name = 'Training'; state = 'Enabled' }; break }
        'group show *' { @{ id = "/subscriptions/$subscriptionId/resourceGroups/$groupName"; name = $groupName }; break }
        'network vnet list *' { ,@(@{ name = 'Renamed-VNet'; subnets = $script:subnets }); break }
        'network route-table show *' {
            @{ provisioningState = 'Succeeded'; subnets = $script:associations; routes = @($script:route) }
            break
        }
        'network route-table route show' {
            Assert-True ($args[$args.IndexOf('--ids') + 1] -eq $script:route.id) 'Wrong route ID.'
            $script:route
            break
        }
        'network route-table route update' {
            Assert-True ($null -ne $script:backup) 'An update occurred before backup.'
            Assert-True ($args[$args.IndexOf('--ids') + 1] -eq $script:route.id) 'Wrong update scope.'
            $script:updateCalls += ,$args
            $script:route.nextHopType = $args[$args.IndexOf('--next-hop-type') + 1]
            if ($script:route.nextHopType -eq 'None') {
                Assert-True ($args -contains '--remove') 'Old IP was not cleared.'
                Assert-True ($args[$args.IndexOf('--remove') + 1] -eq 'nextHopIpAddress') 'Wrong removed property.'
                $script:route.nextHopIpAddress = $null
            } else {
                $script:route.nextHopIpAddress = $args[$args.IndexOf('--next-hop-ip-address') + 1]
            }
            if ($script:badVerification) { $script:route.provisioningState = 'Failed' }
            $script:route
            break
        }
        default { throw "Unexpected Azure CLI command: $command" }
    }
    ConvertTo-Json -InputObject $result -Depth 10
}

Reset-Fixture
& $inject
Assert-True ($script:updateCalls.Count -eq 1) 'Injection must update exactly one route.'
Assert-True ($script:backup.nextHopIpAddress -eq '10.0.1.7') 'The measured, non-default IP was not saved.'
Assert-True ($script:backup.nextHopType -eq 'VirtualAppliance') 'The original type was not saved.'
Assert-True (($script:messages -join "`n") -match 'Fault injection completed\.[^\n]*\nBackup: [^\n]+\nDownload the backup') 'The download reminder must follow successful injection.'
$script:answers.Enqueue('uploaded-backup.json')
$script:answers.Enqueue('yes')
& $restore
Assert-True ($script:updateCalls.Count -eq 2) 'Restoration must update exactly one route.'
Assert-True ($script:route.nextHopIpAddress -eq '10.0.1.7') 'Restoration did not use the saved IP.'
$script:answers.Enqueue('uploaded-backup.json')
& $restore
Assert-True ($script:updateCalls.Count -eq 2) 'An already restored route must not be updated.'

foreach ($scenario in @('duplicate-subnet', 'external-table', 'shared-table', 'wrong-baseline',
    'already-injected', 'wrong-approval', 'cli-failure', 'verification-failure')) {
    Reset-Fixture
    switch ($scenario) {
        'duplicate-subnet' { $script:subnets += $script:source }
        'external-table' { $script:source.routeTable.id = $tableId.Replace($groupName, 'Other-Group') }
        'shared-table' { $script:associations += @{ id = 'another-subnet-id' } }
        'wrong-baseline' { $script:route.nextHopIpAddress = '10.0.1.8' }
        'already-injected' { $script:route.nextHopType = 'None' }
        'wrong-approval' { $script:answers = [System.Collections.Generic.Queue[string]]::new([string[]]@($subscriptionId, $groupName, '10.0.1.7', $groupName)) }
        'cli-failure' { $script:failCommand = 'network vnet list' }
        'verification-failure' { $script:badVerification = $true }
    }
    $failed = $false
    try { & $inject } catch { $failed = $true }
    Assert-True $failed "Expected failure for $scenario."
    $expectedUpdates = if ($scenario -eq 'verification-failure') { 1 } else { 0 }
    Assert-True ($script:updateCalls.Count -eq $expectedUpdates) "Unexpected update for $scenario."
    Assert-True (-not ($script:messages -like 'Fault injection completed.*')) "False success for $scenario."
}

Reset-Fixture
& $inject
$script:answers.Enqueue('uploaded-backup.json')
$script:answers.Enqueue($groupName)
$failed = $false
try { & $restore } catch { $failed = $true }
Assert-True $failed 'Restoration must reject the resource group name instead of yes.'
Assert-True ($script:updateCalls.Count -eq 1) 'Unapproved restoration must not update the route.'

Reset-Fixture
& $inject
$script:backup.routeId = $script:backup.routeId.Replace($groupName, 'Other-Group')
$script:answers.Enqueue('uploaded-backup.json')
$failed = $false
try { & $restore } catch { $failed = $true }
Assert-True $failed 'An out-of-scope backup must be rejected.'
Assert-True ($script:updateCalls.Count -eq 1) 'An invalid backup must not cause a restore update.'
[Console]::WriteLine('Cloud Shell script syntax and mocked injection/restoration checks passed.')
