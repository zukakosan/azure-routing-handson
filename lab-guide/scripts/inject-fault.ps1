& {
    $ErrorActionPreference = 'Stop'

    function Invoke-LabAz {
        param([string[]]$Arguments)
        $json = & az @Arguments --only-show-errors --output json
        if ($LASTEXITCODE -ne 0) {
            throw 'Azure CLI failed. Stop and ask the instructor; do not rerun.'
        }
        ($json -join "`n") | ConvertFrom-Json -ErrorAction Stop
    }

    $subscriptionId = (Read-Host 'Subscription ID').Trim()
    $resourceGroup = (Read-Host 'Your lab resource group name').Trim()
    $firewallIp = (Read-Host 'Measured firewall private IP').Trim()
    $guid = [guid]::Empty
    $ip = $null
    if (-not [guid]::TryParse($subscriptionId, [ref]$guid) -or
        [string]::IsNullOrWhiteSpace($resourceGroup) -or
        -not [System.Net.IPAddress]::TryParse($firewallIp, [ref]$ip)) {
        throw 'Invalid subscription ID, resource group name, or firewall IP.'
    }
    $subscriptionId = $guid.ToString()
    $account = Invoke-LabAz @('account', 'show', '--subscription', $subscriptionId)
    if ($account.id -ne $subscriptionId -or $account.state -ne 'Enabled') {
        throw 'The selected subscription is not available.'
    }
    $group = Invoke-LabAz @('group', 'show', '--subscription', $subscriptionId,
        '--name', $resourceGroup)
    $scope = $group.id + '/providers/Microsoft.Network/routeTables/'
    $vnets = @(Invoke-LabAz @('network', 'vnet', 'list',
        '--subscription', $subscriptionId, '--resource-group', $resourceGroup))
    $subnets = @($vnets | ForEach-Object { $_.subnets })
    $source = @($subnets | Where-Object {
        @($_.addressPrefix) + @($_.addressPrefixes) -contains '10.1.0.0/24'
    })
    $destination = @($subnets | Where-Object {
        @($_.addressPrefix) + @($_.addressPrefixes) -contains '10.2.0.0/24'
    })
    if ($source.Count -ne 1 -or $destination.Count -ne 1) {
        throw 'Expected exactly one workload subnet for each spoke in this group.'
    }
    $tableId = [string]$source[0].routeTable.id
    if (-not $tableId.StartsWith($scope, [StringComparison]::OrdinalIgnoreCase)) {
        throw 'The associated route table must be inside this lab resource group.'
    }
    $table = Invoke-LabAz @('network', 'route-table', 'show', '--ids', $tableId)
    if ($table.provisioningState -ne 'Succeeded' -or
        @($table.subnets).Count -ne 1 -or
        $table.subnets[0].id -ne $source[0].id) {
        throw 'The route table is not ready or is shared with another subnet.'
    }
    $routes = @($table.routes | Where-Object { $_.addressPrefix -eq '10.2.0.0/16' })
    if ($routes.Count -ne 1) {
        throw 'Expected exactly one route to the other spoke.'
    }
    $route = $routes[0]
    if ($route.id -ne "$tableId/routes/$($route.name)" -or
        $route.provisioningState -ne 'Succeeded' -or
        $route.nextHopType -ne 'VirtualAppliance' -or
        $route.nextHopIpAddress -ne $firewallIp) {
        throw 'The route does not match the normal baseline. No changes made.'
    }

    $backup = [ordered]@{
        subscriptionId = $subscriptionId
        resourceGroup = $group.name
        routeId = $route.id
        addressPrefix = $route.addressPrefix
        nextHopType = $route.nextHopType
        nextHopIpAddress = $route.nextHopIpAddress
        savedAtUtc = [DateTime]::UtcNow.ToString('o')
    }
    $backupPath = Join-Path $HOME ("aznet-lab-backup-{0}.json" -f [guid]::NewGuid())
    $backup | ConvertTo-Json | Set-Content -LiteralPath $backupPath -Encoding utf8
    Write-Host "Subscription: $($account.name) ($subscriptionId)"
    Write-Host "Resource group: $($group.name)"
    Write-Host 'Only one existing setting in this lab group will be changed.'
    Write-Host "Backup: $backupPath"
    $approval = Read-Host 'Type yes to approve the change'
    if ($approval -cne 'yes') {
        throw 'Approval did not match. No changes made.'
    }
    $current = Invoke-LabAz @('network', 'route-table', 'route', 'show',
        '--ids', $route.id)
    if ($current.addressPrefix -ne $backup.addressPrefix -or
        $current.nextHopType -ne $backup.nextHopType -or
        $current.nextHopIpAddress -ne $backup.nextHopIpAddress) {
        throw 'The setting changed during approval. No changes made.'
    }
    $startedAt = [DateTime]::UtcNow.ToString('o')
    $null = Invoke-LabAz @('network', 'route-table', 'route', 'update',
        '--ids', $route.id, '--next-hop-type', 'None', '--remove', 'nextHopIpAddress')
    $updated = Invoke-LabAz @('network', 'route-table', 'route', 'show',
        '--ids', $route.id)
    if ($updated.provisioningState -ne 'Succeeded' -or
        $updated.addressPrefix -ne $backup.addressPrefix -or
        $updated.nextHopType -ne 'None' -or $updated.nextHopIpAddress) {
        throw "Verification failed. Keep the backup and ask the instructor: $backupPath"
    }
    Write-Host "Fault injection completed. UTC start: $startedAt"
    Write-Host "Backup: $backupPath"
    Write-Host 'Download the backup before closing or restarting Cloud Shell.'
    Write-Host 'Then continue with section 6.2 to test new HTTP connections.'
}
