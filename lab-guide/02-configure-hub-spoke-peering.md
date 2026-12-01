[目次](../Azure-Networking-Lab-Guide.md) | [全体設計と準備](./00-overview.md) | [参考資料](./09-references.md)

---

# Lab 2 - Configure Hub-Spoke peering

## Objective

Hub と各 Spoke の Peering を構成し、Peering が推移的ではないことを確認します。

## Architecture / Current State

3 VNet は独立しています。終了時は Hub–Spoke が接続されますが、Spoke 同士の直接 Peering や UDR はまだありません。

## Estimated Time

25 分。

## What you will learn

- 1 組の Peering に双方向の設定が必要なこと
- Forwarded traffic と Gateway transit の違い
- 管理経路が使えることと Spoke 間通信が使えることは別であること

## Step-by-step Azure Portal instructions

### 2.1 Hub–Spoke 1 の双方向 Peering を作成する

1. `vnet-hub-xxx` → `Peerings / ピアリング` → Add。
2. 接続先 Subscription = 本 Lab、Virtual network = `vnet-spoke1-xxx`。
3. 名前は「どちらの VNet に保存されるリンクか」を確認して入力します。Portal が Local / Remote の順を変えても、次の対応にします。

| 保存先 VNet | Peering 名 | 接続先 |
|---|---|---|
| `vnet-hub-xxx` | `hub-to-spoke1-xxx` | `vnet-spoke1-xxx` |
| `vnet-spoke1-xxx` | `spoke1-to-hub-xxx` | `vnet-hub-xxx` |

4. **両側**の設定を次のようにします。画面が “Allow ... to receive forwarded traffic from ...” と表示する場合も、両側の受け入れを有効にします。[S2]

| Option の意味 | 設定 | 理由 |
|---|---|---|
| 相手 VNet へのアクセス / Allow virtual network access | 両側 Allow / 有効 | Hub と Spoke の直接通信、Firewall への到達に必要。Developer の管理接続は各 Spoke 内で行う |
| 相手 VNet から転送されたトラフィックの受信 / Allow forwarded traffic | 両側 Allow / 有効 | 別 Spoke が送信元のまま Hub の Firewall から転送される通信を受け入れる。今回 Hub 側も有効に統一 |
| Gateway / Route Server による転送 / Gateway transit | 無効 | VPN Gateway / Route Server は存在しない |
| 相手の Gateway / Route Server を使用 / Use remote gateways | 無効 | Azure Firewall はこの設定で共有する Gateway ではない |

5. Add。`vnet-hub-xxx` と `vnet-spoke1-xxx` の Peerings をそれぞれ開き、相互に **Connected** と表示されることを確認します。

> Portal から両側を同時作成できた場合、逆向きをもう一度 Add しません。一方向だけ作成された場合は、接続先 VNet から逆向きリンクを作成して Connected にします。

### 2.2 Hub–Spoke 2 も作成する

同じ操作で接続先 = `vnet-spoke2-xxx`、名前 = `hub-to-spoke2-xxx` / `spoke2-to-hub-xxx`。設定は 2.1 と同じです。

1. Hub に 2 行、各 Spoke に 1 行、合計 4 オブジェクトが存在することを確認。
2. 各行を開き、アクセスと転送の許可、Gateway 関連が無効であることを照合。
3. **Spoke 1–Spoke 2 の Peering は追加しないでください。**

### 2.3 Bastion で入り、両 VM に HTTP の待受を用意する

1. `vm-spoke1-xxx` → `Connect / 接続` → Bastion を選択します。
2. Lab 1 で利用開始した **同じ `vnet-spoke1-xxx` の Developer** を使用します。Hub の Bastion や有料 SKU は選びません。
3. 接続は **RDP / TCP/3389**、認証 = **Username and password**、Username = `azurelab`、Password = 作成時の値 → Connect。Developer の画面で Protocol / Port 欄がなければ既定の Windows 接続を使います。Microsoft Entra 認証や IP-based connection は選びません。
4. 新しいブラウザータブで VM の Desktop が開いたら、Windows PowerShell を**管理者として実行**します。
5. 次を貼り付けて実行します。これは Azure CLI ではなく、Portal の Bastion 内で行うゲスト OS の初期設定です。

貼り付けできない場合はブラウザーのクリップボード許可を確認します。Bastion セッション左端の `>>` にあるクリップボードのツールパレット経由でもテキストを転送できます。ローカル PC の PowerShell ではなく、**接続先 VM 内**で実行してください。[S8]

```powershell
$ErrorActionPreference = 'Stop'
$result = Install-WindowsFeature -Name Web-Server -IncludeManagementTools
if (-not $result.Success) { throw 'IIS installation failed. Stop and contact the instructor.' }
if ($result.RestartNeeded -eq 'Yes') { throw 'Restart the VM, reconnect, then rerun this setup.' }
Set-Content -Path 'C:\inetpub\wwwroot\iisstart.htm' -Value ("Azure Networking Lab - " + $env:COMPUTERNAME)
New-NetFirewallRule -Name 'AzureNetworkingLab-HTTP' -DisplayName 'Azure Networking Lab HTTP' `
    -Direction Inbound -Protocol TCP -LocalPort 80 -Action Allow -Profile Any
Start-Service W3SVC
Get-Service W3SVC
Get-NetTCPConnection -LocalPort 80 -State Listen
curl.exe --noproxy "*" --fail --max-time 10 http://127.0.0.1/
if ($LASTEXITCODE -ne 0) { throw 'Local HTTP test failed.' }
```

6. `W3SVC = Running`、TCP/80 の Listen、`Azure Networking Lab - vm-spoke1-xxx` 相当の文字列を確認します。Windows のコンピューター名の大文字・小文字は問いません。
7. 記録後に VM 1 の Bastion 接続を切断し、`vm-spoke2-xxx` へ同じ `vnet-spoke2-xxx` の Developer で接続します。同じスクリプトを実行し、自身の VM 名の HTTP 応答を確認します。接続切断後も IIS は動き続けるため、VM 自体は停止しません。

**理由:** 相手に待受がない状態では、正しいネットワークでも TCP 接続に失敗します。両 VM の localhost 成功を先に確認し、以後の失敗を単なる「サーバー未準備」と混同しないようにします。

> 再実行時、同名の Windows Firewall ルールが既に存在する場合は、そのルールが有効・TCP/80・Allow であることを `Get-NetFirewallRule -Name AzureNetworkingLab-HTTP` と、その出力を `Get-NetFirewallPortFilter` に渡して確認します。一致する場合だけ、`New-NetFirewallRule` から次の `-Direction ... -Profile Any` までの **2 行全体**を省いてください。不一致やその他のエラーを無視して続行しません。IIS は通常イメージ内の機能で導入できます。ソース不足などで導入できない場合は講師に連絡し、ルーティングの障害として扱いません。

### 2.4 Peering の非推移性を確認する

1. VM 2 の Bastion 接続を切断し、VM 1 に Developer で再接続します。VM 1 の PowerShell で実行します。

```powershell
Test-NetConnection 10.2.1.4 -Port 80 -InformationLevel Detailed
```

2. この段階では `TcpTestSucceeded: False` が期待値です。両 VM の localhost は成功していることを併せて確認します。
3. Portal 検索 → `Network Watcher`。対象 Subscription / Region が Enabled であることを確認し、`Next hop / 次ホップ` を開きます。無効または権限エラーなら講師に依頼します。Next hop の照会には Network Watcher Agent のインストールは不要です。
4. Source VM = `vm-spoke1-xxx`、NIC = 記録した NIC、Source IP = `10.1.1.4`、Destination IP = `10.2.1.4` → Next hop を実行。
5. UDR 等がない本構成では `10.0.0.0/8` の System Route により **Next hop = None** が期待値です。
6. Destination を **`10.0.0.4`** に変更して再実行。Hub 宛ては `VirtualNetworkPeering` / Virtual network peering 相当の経路になります。この IP は未使用の Hub `default` Subnet 内にある**経路照会用**の値であり、VM 等が実在することや TCP/80 で応答することを求めません。Firewall の Private IP ではなく、先行デプロイの完了を待たずに確認できます。

**確認する問い:** 「Hub と各 Spoke が Connected なのに、なぜ VM 1 から VM 2 に届かないのか」を自分の言葉で説明してください。

## Checkpoint

- [ ] 4 オブジェクトが Connected。Spoke 間の直接 Peering はない。
- [ ] 両 VM に Bastion 接続でき、各 localhost:80 が成功。
- [ ] VM 1 → VM 2 は未到達、Hub 宛てと別 Spoke 宛てでは選ばれる経路が異なる。

## Expected Result

**A↔Hub と Hub↔B が接続されても、A↔B は自動接続されません。** 本章は Firewall の Private IP や作成完了に依存しません。各 Spoke の Developer からの管理接続が成功しても、Spoke 間の経路ができたことにはなりません。

## Key Concept

VNet Peering は **non-transitive（非推移的）** です。Forwarded traffic を Allow にするだけでも Spoke 間のルートは生成されません。転送する Firewall と、それを指す UDR の両方が必要です。[S2][S3]

## Troubleshooting Tip

Peering が Initiated のままなら逆方向リンクと権限を確認。Bastion 接続失敗なら東日本・Developer・対象 VM と同じ VNet・既存セッションの切断・VM の起動状態・1.4 の RDP 許可・ゲスト OS の RDP 設定を確認します。Developer の接続先を Hub に変更したり、RDP を Internet 全体に開放したりして回避しないでください。

## Optional Challenge

本章は追加構成なし。「Forwarded traffic を有効にする」と「経路を作る」の役割の違いを説明してください。

---

[前のパート: Lab 1 - Build the virtual networks](./01-build-virtual-networks.md) | [次のパート: Lab 3 - Deploy Azure Firewall](./03-deploy-azure-firewall.md)
