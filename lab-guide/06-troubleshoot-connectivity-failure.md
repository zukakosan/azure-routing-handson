[目次](../Azure-Networking-Lab-Guide.md) | [全体設計と準備](./00-overview.md) | [参考資料](./09-references.md)

---

# 演習 6 - 接続障害の調査と復旧

## 目的

演習 5 と同じ環境で、**通信の失敗を確認 → 経路・規則・ログを調査 → 原因を説明 → 修正 → 復旧を確認**します。

## 構成と現在の状態

演習 5 で両方向の HTTP 通信が成功した環境を使います。各自が以下のスクリプトを Cloud Shell で実行し、自分の演習環境の既存設定を 1 か所変更します。新しい環境は作りません。

## 所要時間

35 分。

## 学習内容

- 正常時の結果と比較して、変わった設定を見つける
- 経路、NSG、Windows ファイアウォール、IIS を分けて調べる
- 原因となる設定だけを戻し、両方向の通信で復旧を確かめる

## Azure portal での操作手順

### 6.1 正常通信を再確認し、スクリプトで障害を投入する

1. 両 VM の `http://127.0.0.1/` と、[5.1 の双方向 HTTP テスト](./05-validate-connectivity-and-routing.md#51-両方向の実通信を確認する) を再実行します。正常時のメモ・スクリーンショットと、ファイアウォールのプライベート IP を手元に用意します。
2. 正常を確認したら、Azure portal 上部の **Cloud Shell** を開き、**PowerShell** を選びます（VM 内の PowerShell ではありません）。以下をコピーして貼り付け、必要なら Enter で実行します。入力欄には自分のサブスクリプション ID、リソースグループ名、実測ファイアウォール IP を入力します。表示された対象を確認し、バックアップをダウンロードしてから投入を承認します。完了メッセージと投入時刻を控え、6.2 に進みます。

> **Cloud Shell の準備とバックアップ**
>
> 初回は画面の案内に従って起動します。既に Azure にサインイン済みなので、追加の `az login` は不要です。Cloud Shell を起動できない場合や権限エラーは講師に確認します。
>
> スクリプトが表示するバックアップのパスを、Cloud Shell のファイル管理メニュー →「ダウンロード」に指定して保存します。ストレージを接続していない Cloud Shell では、終了・再起動でファイルが失われるため、**投入前にダウンロードしてください**。本演習の IP 設計・正常値と一致しない環境は、変更せずエラーで停止します。

```powershell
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
    $approval = Read-Host 'Download the backup, then enter the resource group name to approve'
    if ($approval -cne $group.name) {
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
    Write-Host 'Continue with section 6.2 to test new HTTP connections.'
}
```

> **今回の障害**
>
> スポーク 1 の VM からスポーク 2 の VM の HTTP サービスに接続できなくなりました。原因を調査して復旧してください。
>
> 対象は VM 1 → VM 2 の TCP/80。変更してよい範囲は、本演習の専用リソースだけです。

> **変更処理の詳細は演習後に確認**
>
> 原因調査を体験したい方は、スクリプトの変更処理や講師用の解答は演習後に確認してください。ただし、実行対象・確認メッセージ・エラーは必ず読みます。変更箇所が分かっても、診断結果から通信失敗の理由を説明することが演習の目的です。
>
> 正常通信が失敗している場合は、障害を追加せず演習 5 に戻ります。スクリプトがエラーになった場合は再実行せず、メッセージを講師に伝えて変更済みか確認します。スクリプトが保存した正常値は復旧用に保持します。

<details>
<summary>緊急時の復旧スクリプト（講師と確認してから実行）</summary>

通常は 6.8 で原因を説明し、Azure portal で修正します。時間切れなどの場合だけ、以下を **Cloud Shell の PowerShell** で実行します。別セッションでは、先ほどダウンロードした JSON をファイル管理メニューからアップロードし、そのパスを入力します。復旧後も 6.9 の実通信で確認してください。

```powershell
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
```

</details>

### 6.2 症状とテスト条件をそろえる

1. VM 1 の PowerShell で次のコマンドを実行し、UTC 開始時刻（末尾が `Z`）と結果をメモします。IP が異なる場合は実際の値に置き換えます。HTTP のエラーは、今回確認する障害の症状です。

```powershell
[DateTime]::UtcNow.ToString('o')
Test-NetConnection "10.2.0.4" -Port 80 -InformationLevel Detailed
curl.exe --noproxy "*" --fail --connect-timeout 5 --max-time 10 "http://10.2.0.4/"
if ($LASTEXITCODE -ne 0) { throw 'VM1 to VM2 HTTP failed.' }
```

2. VM 2 から VM 1 も、[5.1 のコマンド](./05-validate-connectivity-and-routing.md#51-両方向の実通信を確認する) で試します。実行前に上と同じ時刻出力を行い、どちらの方向が成功・失敗したか記録します。
3. 両 VM が実行中で、プライベート IP が変わっていないことを Azure portal で確認します。Bastion で接続でき、両 VM の `http://127.0.0.1/` が応答することも確認します。

> **Bastion が使えても、VM 間の通信が正常とは限らない**
>
> 管理接続とスポーク間の HTTP 通信は別の経路です。逆方向の HTTP も成功するとは限らないため、両方向を試します。ping は今回許可している通信ではないので、判定には使いません。

### 6.3 接続のトラブルシューティングを実行する

1. Azure portal → Network Watcher → ネットワーク診断ツール →「接続のトラブルシューティング」を開き、次の値を入力して実行します。[S7]

| 項目 | VM 1 → VM 2 |
|---|---|
| サブスクリプション / リージョン（表示される場合） | 本演習 |
| ソースの種類 / VM | 仮想マシン / `vm-spoke1-xxx` |
| ソース NIC / IP（選択がある場合） | VM 1 に接続された NIC / 実際の VM 1 の IP |
| 宛先の種類 / VM | 仮想マシンの選択 / `vm-spoke2-xxx` |
| 優先 IP バージョン / プロトコル | IPv4 / TCP |
| 宛先ポート / ソース ポート | `80` / 空欄（自動選択） |
| 診断テスト | 接続性、NSG 診断、ネクスト ホップ、ポート スキャナーのうち使用できる項目 |

2. 各結果を展開し、成功・失敗・未実行の検査とエラーをメモまたはスクリーンショットで残します。復旧後も同じ条件で比較できるよう、選んだ検査と診断方式も控えます。
3. ソースと宛先を入れ替え、VM 2 → VM 1 も診断します。

> **診断を実行できない場合**
>
> Network Watcher の「概要」で対象リージョンが有効か確認します。エージェントの追加は画面で要求された場合だけ、対象 VM の「拡張機能とアプリケーション」から Windows 用の「Network Watcher エージェント」を追加します。既に `AzureNetworkWatcherExtension` が成功していれば追加不要です。権限エラーは講師に確認します。
>
> 未実行の検査は、以下の個別画面や実通信で補います。診断そのもののエラーと接続失敗は別に扱います。ポート スキャナーの成功や図の表示だけで、通信経路全体が正常とは判断しません。[S7]

### 6.4 ネクスト ホップを正常時の結果と比較する

1. [5.2 の手順](./05-validate-connectivity-and-routing.md#52-ネクスト-ホップで送出先を確かめる) で VM 1 → VM 2 のネクスト ホップを確認し、種類・IP・ルート テーブル ID を正常時の結果と比較します。
2. VM 2 → VM 1 も同様に確認し、どちらの転送先が変わったかメモします。

> **設定上の転送先と、実際の通信を分けて見る**
>
> ネクスト ホップは、Azure が選ぶ転送先です。ファイアウォールを指していても、接続成功の証明にはなりません。6.2 の実通信の結果と合わせて判断します。

### 6.5 有効なルートと関連付けを比較する

1. [5.3 の手順](./05-validate-connectivity-and-routing.md#53-nic-の有効なルートを確認する) で VM 1 の NIC の「有効なルート」を更新します。VM 2 の IP に一致するアクティブなルートのうち、最も具体的なアドレス範囲のルートを探し、正常時と比較します。
2. VM 2 の NIC でも、VM 1 宛てのルートを確認します。アドレス範囲、ソース、ネクスト ホップの種類・IP、状態の違いをメモします。
3. 各ルート テーブルの「ルート」と「サブネット」を開き、画面で見つけた差分がどの設定から来ているか確認します。まだ設定は変えません。

> **広いルートがあっても、相手宛てのルートを先に確認する**
>
> `0.0.0.0/0` より、宛先に一致する `/16` などの具体的なルートが優先されます。デフォルトの経路があるだけでは、相手に届くとは限りません。

### 6.6 有効なセキュリティ規則で NSG を切り分ける

1. VM のネットワーク画面から NIC →「有効なセキュリティ規則」を開き、VM 1 の送信と VM 2 の受信が TCP/80 を許可するか確認します。逆方向も確認します。

| 確認対象 | 演習 1 で設定した許可規則 |
|---|---|
| 各 VM の送信 | 既定の許可規則 |
| VM 2 の受信 | `Allow-Spoke1-HTTP` |
| VM 1 の受信 | `Allow-Spoke2-HTTP` |

2. 規則を判断しづらい場合は、Network Watcher →「IP フローの確認」で次の通信を評価し、許可／拒否と規則名を確認します。

| 項目 | VM 2 の受信を調べる値 |
|---|---|
| VM / 方向 / プロトコル | VM 2 / 受信 / TCP |
| ローカル IP / ポート | 実際の VM 2 の IP / `80` |
| リモート IP / ポート | 実際の VM 1 の IP / `50000`（評価用の例） |

3. 両 VM の Windows ファイアウォールで `AzureNetworkingLab-HTTP` が有効な TCP/80 の受信許可規則であることを確認します。6.2 の localhost の結果と合わせ、NSG・Windows ファイアウォール・IIS のどこに問題があるか整理します。

> **NSG の許可だけでは通信成功とは言えない**
>
> Azure 側の規則と、Windows ファイアウォール・IIS は別に確認します。IP フローの確認は規則の評価であり、実通信のテストではありません。

### 6.7 ファイアウォールの規則とログを確認する

1. `afw-hub-xxx` が正常に動作し、作成したポリシーに関連付いていることを確認します。ポリシーのネットワーク規則で、両方向の TCP/80 の許可が残っているか確認します。
2. 6.2 のテストを両方向で再実行して UTC 開始時刻を控え、本演習のワークスペースで [5.4 の KQL](./05-validate-connectivity-and-routing.md#54-ファイアウォールの実トラフィックのログを確認する) を実行します。`VM1_IP` / `VM2_IP` を実際の値にし、時刻条件は次の形に変更します。

```kusto
| where TimeGenerated >= datetime(<テスト開始UTC時刻>)
```

`<テスト開始UTC時刻>` は、時刻出力の `Z` 付きの値に置き換えます。両方向をまとめて調べる場合は、先に実行したテストの開始時刻を使います。

3. 今回のテストの送信元・宛先、許可／拒否、規則名を確認し、通信結果と比較します。結果がない場合は反映を待ち、検索時間・IP・ワークスペース・診断設定を確認します。

> **ログの「許可」と、HTTP の成功は別**
>
> ファイアウォールが許可していても、その先や応答の経路で失敗する場合があります。ログがないことだけでも原因は断定できません。設定の差分と実通信の結果を合わせて考えます。

**Observability Agent で調査する場合（任意）**

5章と同じ Agent に、次のプロンプトでログの整理を依頼できます。名前・IP・時刻を自分の値に置き換え、回答は KQL と Azure portal の設定に照らして確認します。

```prompt
afw-hub-xxx のログについて、<テスト開始UTC時刻> 以降の VM 1（<VM1_IP>）と VM 2（<VM2_IP>）の双方向 TCP/80 通信を調べてください。方向ごとに許可・拒否、規則名、記録時刻を整理し、ログで確認できる事実と、追加で調べるべきことを分けて説明してください。設定変更は行わないでください。
```

### 6.8 原因を説明してから、必要な設定だけ修正する

1. 次の内容を講師に説明し、原因となる設定と戻す値を特定します。

| 説明すること | 内容 |
|---|---|
| 症状 | どちらの方向の、どの通信が失敗したか |
| 根拠 | 正常時と変わった設定、確認した画面・ログ |
| 原因 | その違いがなぜ通信失敗につながるか |
| 修正 | どのリソースの、どの設定を、どの値に戻すか |

2. 原因となる設定だけを正常時の値に戻し、保存・更新の成功を確認します。
3. 原因が分からない場合は、下のヒントを 1 つずつ開き、確認した事実から見直します。

> **別の構成で迂回せず、元の設計に戻す**
>
> 直接ピアリングの追加、すべての通信の許可、NSG の取り外し、VM の作り直しは行いません。原因を説明する前に複数の設定を変えると、何が効いたか分からなくなります。

### 6.9 復旧を再テストする

1. 両 VM のネクスト ホップと有効なルートを更新し、正常時と一致することを確認します。
2. UTC 開始時刻を記録してから [5.1 のテスト](./05-validate-connectivity-and-routing.md#51-両方向の実通信を確認する) を両方向で実行し、`TcpTestSucceeded: True` と、相手のコンピューター名を含む `Response from:` を確認します。
3. 接続のトラブルシューティングを6.3と同じ条件で再実行し、到達性が復旧したことを確認します。
4. 6.7 の方法で復旧後の時刻以降のログを検索し、両方向の許可を確認します。修正内容と結果を自由な形式で残し、講師と振り返ります。ログが未反映なら、未確認として後で再検索します。

### 段階的ヒント（必要なものだけ開く）

<details>
<summary>ヒント 1: 通信結果と経路は別々に確認する</summary>

接続失敗だけでは原因の場所は分かりません。両方向のネクスト ホップを正常時の結果と比較してください。

</details>

<details>
<summary>ヒント 2: 有効な経路と、その設定元を対応付ける</summary>

相手 IP に最も具体的に一致するルートを探し、そのルート テーブルとサブネットの関連付けを確認してください。

</details>

<details>
<summary>ヒント 3: 広い経路があっても、最長プレフィックスが選ばれる</summary>

`0.0.0.0/0` だけでなく、相手宛てのより具体的なルートがどこへ送る設定かを確認してください。

</details>

## 確認項目

- [ ] 両方向の通信結果を確認し、正常時と変わった経路・設定を見つけた。
- [ ] NSG、Windows ファイアウォール、IIS、ファイアウォールの規則・ログを調べ、原因を根拠とともに説明した。
- [ ] 原因となる設定だけを正常値に戻し、両方向の HTTP 通信・経路・接続のトラブルシューティングで復旧を確認した。
- [ ] 修正内容と復旧後の結果をメモやスクリーンショットで残した。ログが未反映なら、未確認として再検索する。

## 期待する結果

元の構成で両方向の HTTP 通信が再び成功し、原因と修正内容を説明できる状態です。

---

[前のパート: 演習 5 - 接続とルーティングの検証](./05-validate-connectivity-and-routing.md) | [次のパート: 発展演習](./07-optional-challenges.md)
