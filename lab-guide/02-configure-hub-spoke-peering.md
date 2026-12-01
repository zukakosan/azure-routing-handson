[目次](../Azure-Networking-Lab-Guide.md) | [全体設計と準備](./00-overview.md) | [参考資料](./09-references.md)

---

# 演習 2 - ハブとスポークのピアリング設定

## 目的

ハブと各スポークのピアリングを構成し、ピアリングが推移的ではないことを確認します。

## 構成と現在の状態

3 仮想ネットワークは独立しています。終了時はハブ–スポークが接続されますが、スポーク同士の直接ピアリングや UDR はまだありません。

## 所要時間

25 分。

## 学習内容

- 1 組のピアリングに双方向の設定が必要なこと
- 転送されたトラフィックとゲートウェイ転送の違い
- 管理経路が使えることとスポーク間通信が使えることは別であること

## Azure portal での操作手順

### 2.1 ハブ–スポーク 1 の双方向ピアリングを作成する

1. `vnet-hub-xxx` → `ピアリング` → 追加。
2. **ピアリングの種類 = 仮想ネットワーク** を選択し、接続先サブスクリプション = 本演習、仮想ネットワーク = `vnet-spoke1-xxx` を指定します。
3. ピアリング名を、画面の **リモート → ローカル** の順に入力します。

| 項目 | ピアリング名 | 方向 |
|---|---|---|
| リモート（スポーク 1 側） | `spoke1-to-hub-xxx` | スポーク 1 → ハブ |
| ローカル（ハブ側） | `hub-to-spoke1-xxx` | ハブ → スポーク 1 |

4. **両側**の設定を次のようにします。画面の文言が異なる場合も、「相手の仮想ネットワークから転送されたトラフィックを受信する」設定を両側で有効にします。[S2]

| 設定項目の意味 | 設定 | 理由 |
|---|---|---|
| 相手仮想ネットワークへのアクセス / 仮想ネットワークへのアクセスを許可する | 両側許可 / 有効 | ハブとスポークの直接通信、ファイアウォールへの到達に必要。開発者 SKU の管理接続は各スポーク内で行う |
| 相手仮想ネットワークから転送されたトラフィックの受信 / 転送されたトラフィックを許可する | 両側許可 / 有効 | 別スポークが送信元のままハブのファイアウォールから転送される通信を受け入れる。今回ハブ側も有効に統一 |
| ゲートウェイ / Route Server による転送 / ゲートウェイ転送 | 無効 | VPN ゲートウェイ / Route Server は存在しない |
| 相手のゲートウェイ / Route Server を使用 / リモートゲートウェイを使用する | 無効 | Azure Firewall はこの設定で共有するゲートウェイではない |

5. 追加。`vnet-hub-xxx` と `vnet-spoke1-xxx` のピアリングをそれぞれ開き、相互に **接続済み** と表示されることを確認します。

> ポータルから両側を同時作成できた場合、逆向きをもう一度追加しません。一方向だけ作成された場合は、接続先仮想ネットワークから逆向きリンクを作成して接続済みにします。

### 2.2 ハブ–スポーク 2 も作成する

ハブ側から同じ操作で接続先 = `vnet-spoke2-xxx` とし、リモートのピアリング名 = `spoke2-to-hub-xxx`、ローカルのピアリング名 = `hub-to-spoke2-xxx` を入力します。設定は 2.1 と同じです。

1. ハブに 2 行、各スポークに 1 行、合計 4 オブジェクトが存在することを確認。
2. 各行を開き、アクセスと転送の許可、ゲートウェイ関連が無効であることを照合。
3. **スポーク 1–スポーク 2 のピアリングは追加しないでください。**

### 2.3 Bastion で入り、両 VM に HTTP の待受を用意する

1. `vm-spoke1-xxx` → `接続` → Bastion を選択します。
2. 演習 1 で利用開始した **同じ `vnet-spoke1-xxx` の開発者 SKU** を使用します。ハブの Bastion や有料 SKU は選びません。
3. 接続は **RDP / TCP/3389**、認証 = **ユーザー名とパスワード**、ユーザー名 / パスワード = VM 作成時に指定した値 → 接続。開発者 SKU の画面でプロトコル / ポート欄がなければ既定の Windows 接続を使います。Microsoft Entra 認証や IP ベースの接続は選びません。
4. 新しいブラウザータブで VM のデスクトップが開いたら、Windows PowerShell を**管理者として実行**します。
5. 次を貼り付けて実行します。これは Azure CLI ではなく、ポータルの Bastion 内で行うゲスト OS の初期設定です。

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

6. `W3SVC = Running`、TCP/80 の待ち受け、`Azure Networking Lab - vm-spoke1-xxx` 相当の文字列を確認します。Windows のコンピューター名の大文字・小文字は問いません。
7. 記録後に VM 1 の Bastion 接続を切断し、`vm-spoke2-xxx` へ同じ `vnet-spoke2-xxx` の開発者 SKU で接続します。同じスクリプトを実行し、自身の VM 名の HTTP 応答を確認します。接続切断後も IIS は動き続けるため、VM 自体は停止しません。

**理由:** 相手に待受がない状態では、正しいネットワークでも TCP 接続に失敗します。両 VM の localhost 成功を先に確認し、以後の失敗を単なる「サーバー未準備」と混同しないようにします。

> 再実行時、同名の Windows ファイアウォールルールが既に存在する場合は、そのルールが有効・TCP/80・許可であることを `Get-NetFirewallRule -Name AzureNetworkingLab-HTTP` と、その出力を `Get-NetFirewallPortFilter` に渡して確認します。一致する場合だけ、`New-NetFirewallRule` から次の `-Direction ... -Profile Any` までの **2 行全体**を省いてください。不一致やその他のエラーを無視して続行しません。IIS は通常イメージ内の機能で導入できます。ソース不足などで導入できない場合は講師に連絡し、ルーティングの障害として扱いません。

### 2.4 ピアリングの非推移性を確認する

1. VM 2 の Bastion 接続を切断し、VM 1 に開発者 SKU で再接続します。VM 1 の PowerShell で実行します。

```powershell
Test-NetConnection "<VM2_PRIVATE_IP>" -Port 80 -InformationLevel Detailed
```

2. この段階では `TcpTestSucceeded: False` が期待値です。両 VM の localhost は成功していることを併せて確認します。
3. ポータル検索 → `Network Watcher`。対象サブスクリプション / リージョンが有効であることを確認し、`次ホップ` を開きます。無効または権限エラーなら講師に依頼します。次ホップの照会には Network Watcher エージェントのインストールは不要です。
4. ソース VM = `vm-spoke1-xxx`、NIC = 対象 VM に接続された NIC、ソース IP アドレス = `<VM1_PRIVATE_IP>`、宛先 IP アドレス = `<VM2_PRIVATE_IP>` → 次ホップを実行。
5. UDR 等がない本構成では `10.0.0.0/8` のシステムルートにより **次ホップ = なし** が期待値です。
6. 宛先を **`10.0.0.4`** に変更して再実行。ハブ宛ては `VirtualNetworkPeering` / 仮想ネットワーク ピアリング相当の経路になります。この IP は未使用のハブ `default` サブネット内にある**経路照会用**の値であり、VM 等が実在することや TCP/80 で応答することを求めません。ファイアウォールのプライベート IP ではなく、先行デプロイの完了を待たずに確認できます。

**確認する問い:** 「ハブと各スポークが接続済みなのに、なぜ VM 1 から VM 2 に届かないのか」を自分の言葉で説明してください。

## 確認項目

- [ ] 4 オブジェクトが接続済み。スポーク間の直接ピアリングはない。
- [ ] 両 VM に Bastion 接続でき、各 localhost:80 が成功。
- [ ] VM 1 → VM 2 は未到達、ハブ宛てと別スポーク宛てでは選ばれる経路が異なる。

## 期待する結果

**A↔ハブとハブ↔B が接続されても、A↔B は自動接続されません。** 本章はファイアウォールのプライベート IP や作成完了に依存しません。各スポークの開発者 SKU からの管理接続が成功しても、スポーク間の経路ができたことにはなりません。

## 重要な考え方

仮想ネットワーク ピアリングは **非推移的** です。転送されたトラフィックを許可にするだけでもスポーク間のルートは生成されません。転送するファイアウォールと、それを指す UDR の両方が必要です。[S2][S3]

## トラブルシューティングのヒント

ピアリングが開始済みのままなら逆方向リンクと権限を確認。Bastion 接続失敗なら東日本・開発者 SKU・対象 VM と同じ仮想ネットワーク・既存セッションの切断・VM の起動状態・NSG の既定規則と追加の拒否規則の有無・ゲスト OS の RDP 設定を確認します。開発者 SKU の接続先をハブに変更したり、RDP をインターネット全体に開放したりして回避しないでください。

## 発展課題

本章は追加構成なし。「転送されたトラフィックを有効にする」と「経路を作る」の役割の違いを説明してください。

---

[前のパート: 演習 1 - 仮想ネットワークの構築](./01-build-virtual-networks.md) | [次のパート: 演習 3 - Azure Firewall のデプロイ](./03-deploy-azure-firewall.md)
