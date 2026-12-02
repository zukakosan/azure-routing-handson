& {
    $ErrorActionPreference = 'Stop'

    function Invoke-LabAz {
        param([string[]]$Arguments)
        $json = & az @Arguments --only-show-errors --output json
        if ($LASTEXITCODE -ne 0) {
            throw 'Azure CLI failed. Stop and ask the instructor.'
        }
        ($json -join "`n") | ConvertFrom-Json -ErrorAction Stop
    }

    $path = Read-Host 'Backup JSON file path'
    $backup = Get-Content -LiteralPath $path -Raw | ConvertFrom-Json -ErrorAction Stop
    $guid = [guid]::Empty
    $ip = $null
    if (-not [guid]::TryParse([string]$backup.subscriptionId, [ref]$guid) -or
        [string]::IsNullOrWhiteSpace($backup.resourceGroup) -or
        $backup.addressPrefix -ne '10.2.0.0/16' -or
        $backup.nextHopType -ne 'VirtualAppliance' -or
        -not [System.Net.IPAddress]::TryParse([string]$backup.nextHopIpAddress, [ref]$ip)) {
        throw 'The backup does not contain the expected normal settings.'
    }
    $scope = "/subscriptions/$guid/resourceGroups/$($backup.resourceGroup)/providers/Microsoft.Network/routeTables/"
    $routeId = [string]$backup.routeId
    if (-not $routeId.StartsWith($scope, [StringComparison]::OrdinalIgnoreCase) -or
        $routeId.Substring($scope.Length) -notmatch '^[^/]+/routes/[^/]+$') {
        throw 'The backup route ID is outside the expected lab scope.'
    }
    $current = Invoke-LabAz @('network', 'route-table', 'route', 'show', '--ids', $routeId)
    if ($current.addressPrefix -ne $backup.addressPrefix -or
        $current.provisioningState -ne 'Succeeded') {
        throw 'The current route is not ready or has an unexpected prefix.'
    }
    if ($current.nextHopType -eq $backup.nextHopType -and
        $current.nextHopIpAddress -eq $backup.nextHopIpAddress) {
        Write-Host 'Already restored. Continue with section 6.9.'
        return
    }
    if ($current.nextHopType -ne 'None' -or $current.nextHopIpAddress) {
        throw 'Unexpected current settings. Ask the instructor before restoring.'
    }
    Write-Host "Subscription: $guid"
    Write-Host "Resource group: $($backup.resourceGroup)"
    Write-Host "Restore target: $routeId"
    if ((Read-Host 'Enter the resource group name to approve restoration') -cne $backup.resourceGroup) {
        throw 'Approval did not match. No changes made.'
    }
    $current = Invoke-LabAz @('network', 'route-table', 'route', 'show', '--ids', $routeId)
    if ($current.provisioningState -ne 'Succeeded' -or
        $current.addressPrefix -ne $backup.addressPrefix -or
        $current.nextHopType -ne 'None' -or $current.nextHopIpAddress) {
        throw 'The setting changed during approval. No changes made.'
    }
    $null = Invoke-LabAz @('network', 'route-table', 'route', 'update',
        '--ids', $routeId, '--next-hop-type', $backup.nextHopType,
        '--next-hop-ip-address', $backup.nextHopIpAddress)
    $restored = Invoke-LabAz @('network', 'route-table', 'route', 'show', '--ids', $routeId)
    if ($restored.provisioningState -ne 'Succeeded' -or
        $restored.addressPrefix -ne $backup.addressPrefix -or
        $restored.nextHopType -ne $backup.nextHopType -or
        $restored.nextHopIpAddress -ne $backup.nextHopIpAddress) {
        throw 'Restoration verification failed. Ask the instructor.'
    }
    Write-Host 'Restoration completed. Continue with section 6.9.'
}
