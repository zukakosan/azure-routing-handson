[目次](../Azure-Networking-Lab-Guide.md) | [全体設計と準備](./00-overview.md) | [参考資料](./08-references.md)

---

# 演習 2 - ハブとスポークのピアリング設定

## 目的

ハブと各スポークのピアリングを構成し、ピアリングが推移的ではないことを確認します。

**所要時間: 25 分**

## 構成と現在の状態

- **開始時:** 3 つの仮想ネットワークは未接続です。
- **終了時:** ハブと各スポークが接続され、両 VM の IIS が応答します。スポーク同士の直接ピアリングと UDR がないため、スポーク間はまだ通信できません。

## 学習内容

- 1 組のピアリングに双方向の設定が必要なこと
- 転送されたトラフィックとゲートウェイ転送の違い
- 管理経路が使えることとスポーク間通信が使えることは別であること

## Azure portal での操作手順

### 2.1 ハブ–スポーク 1 の双方向ピアリングを作成する

1. `vnet-hub-xxx` →「ピアリング」→「追加」を開きます。**ピアリングの種類 = 仮想ネットワーク**、接続先サブスクリプション = 本演習のサブスクリプション、仮想ネットワーク = `vnet-spoke1-xxx` を指定します。
2. リモートとローカルのピアリング名を、次の表に合わせて入力します。

| 項目 | ピアリング名 | 方向 |
|---|---|---|
| リモート（スポーク 1 側） | `spoke1-to-hub-xxx` | スポーク 1 → ハブ |
| ローカル（ハブ側） | `hub-to-spoke1-xxx` | ハブ → スポーク 1 |

3. **両側**の設定を次の表に合わせて追加します。画面の文言が異なる場合も、「相手の仮想ネットワークから転送されたトラフィックを受信する」設定を両側で有効にします。[S2]

| 設定項目の意味 | 設定 | 理由 |
|---|---|---|
| 相手仮想ネットワークへのアクセス / 仮想ネットワークへのアクセスを許可する | 両側許可 / 有効 | ハブとスポークの直接通信、ファイアウォールへの到達に必要 |
| 相手仮想ネットワークから転送されたトラフィックの受信 / 転送されたトラフィックを許可する | 両側許可 / 有効 | 別スポークからファイアウォール経由で転送される通信を受信する。本演習ではハブ側も有効に統一 |
| ゲートウェイ / Route Server による転送 / ゲートウェイ転送 | 無効 | VPN ゲートウェイ / Route Server は存在しない |
| 相手のゲートウェイ / Route Server を使用 / リモート ゲートウェイを使用する | 無効 | Azure Firewall はこの設定で共有するゲートウェイではない |

![ピアリング追加画面でリモートとローカルの名前、アクセスと転送の許可を設定](files/image-8.png)

4. ピアリングが **接続済み（Connected）** と表示されることを確認します。この操作で双方向のピアリングが作成されます。

![ハブのピアリング一覧でスポーク 1 への接続状態が Connected であることを確認](files/image-9.png)

### 2.2 ハブ–スポーク 2 も作成する

1. ハブ側から 2.1 と同じ操作で作成します。接続先 = `vnet-spoke2-xxx`、リモートのピアリング名 = `spoke2-to-hub-xxx`、ローカルのピアリング名 = `hub-to-spoke2-xxx` とします。
2. ハブに 2 行、各スポークに 1 行、計 4 つのピアリングがあることを確認します。各行を開き、アクセスと転送は許可、ゲートウェイ関連は無効であることを照合します。

**スポーク 1–スポーク 2 のピアリングは追加しないでください。**

![ハブのピアリング一覧で両スポークへの接続状態が Connected であることを確認](files/image-10.png)

### 2.3 Bastion で接続し、両 VM に HTTP の待ち受けを用意する

1. `vm-spoke1-xxx` に Bastion で接続し（[演習 1.6](./01-build-virtual-networks.md#16-各スポークで-bastion-開発者-sku-を利用開始する)）、接続先の Windows PowerShell を**管理者として実行**します。
2. 次のスクリプトを実行します。

貼り付けできない場合はブラウザーのクリップボード許可を確認します。Bastion セッション左端の `>>` にあるクリップボードのツールパレット経由でもテキストを転送できます。ローカル PC の PowerShell ではなく、**接続先 VM 内**で実行してください。[S8]

```powershell
$ErrorActionPreference = 'Stop'
$result = Install-WindowsFeature -Name Web-Server -IncludeManagementTools
if (-not $result.Success) { throw 'IIS installation failed. Stop and contact the instructor.' }
if ($result.RestartNeeded -eq 'Yes') { throw 'Restart the VM, reconnect, then rerun this setup.' }
Set-Content -Path 'C:\inetpub\wwwroot\iisstart.htm' -Value ("Response from: " + $env:COMPUTERNAME)
New-NetFirewallRule -Name 'AzureNetworkingLab-HTTP' -DisplayName 'Azure Networking Lab HTTP' `
    -Direction Inbound -Protocol TCP -LocalPort 80 -Action Allow -Profile Any
Start-Service W3SVC
Get-Service W3SVC
Get-NetTCPConnection -LocalPort 80 -State Listen
curl.exe --noproxy "*" --fail --max-time 10 http://127.0.0.1/
if ($LASTEXITCODE -ne 0) { throw 'Local HTTP test failed.' }
```

3. `W3SVC = Running`、TCP/80 の待ち受け、`Response from: vm-spoke1-xxx` の応答を確認します。`Response from:` の後ろは、応答を返した VM の Windows コンピューター名です。大文字・小文字は問いません。
4. `vm-spoke2-xxx` にも Bastion で接続し、同じスクリプトを実行して、自身の VM 名の HTTP 応答を確認します。

**表示名の確認:** `xxx` は自分の識別子に読み替えます。表示名が異なる場合は、その VM で `$env:COMPUTERNAME` を実行して照合します。本書の命名なら Windows の上限である 15 文字以内です。[公式仕様](https://learn.microsoft.com/ja-jp/azure/virtual-machines/windows/faq#are-there-any-computer-name-requirements)

> [!NOTE]
>
> **まず VM 自身の HTTP サービスを確認する**
>
> 経路が正しくても、接続先の IIS が動いていなければ通信は成功しません。両 VM で `http://127.0.0.1/` の応答を確認してから、VM 間の通信を調べます。

![PowerShell で IIS サービスの起動、TCP 80 の待ち受け、localhost の HTTP 応答を確認](files/image-11.png)

### 2.4 ピアリングの非推移性を確認する

**IP の確認:** 以下は VM 1 = `10.1.0.4`、VM 2 = `10.2.0.4` の例です。各 VM の概要で実際の IP を確認し、異なる場合だけ置き換えてください。

1. VM 1 に Bastion で接続し、PowerShell で実行します。

```powershell
Test-NetConnection "10.2.0.4" -Port 80 -InformationLevel Detailed
```

2. `TcpTestSucceeded: False` を確認します。続けて Azure portal →「Network Watcher」→「ネクスト ホップ」を開き、ソース VM = `vm-spoke1-xxx`、ソース IP = `10.1.0.4` を指定します。
3. 宛先 IP を次の 2 通りで実行し、結果を確認します。

| 宛先 IP | 期待するネクスト ホップ |
|---|---|
| `10.2.0.4`（スポーク 2） | なし |
| `10.0.0.4`（ハブ） | 仮想ネットワーク ピアリング（`VirtualNetworkPeering`） |

**考えてみましょう**

ハブと各スポークは接続済みなのに、なぜ VM 1 から VM 2 に通信できないのでしょうか。自分の言葉で説明してください。

![Network Watcher のネクスト ホップ画面で VM 1 を送信元、VM 2 の IP を宛先に指定](files/image-12.png)

## 確認項目

- [ ] ハブと各スポークの双方向ピアリング（計 4 つ）が「接続済み」で、スポーク同士の直接ピアリングはない。
- [ ] 両 VM の `http://127.0.0.1/` から、自分の VM 名を含む応答が返ることを確認した。
- [ ] VM 1 → VM 2 の TCP/80 接続が失敗することを確認した。
- [ ] VM 1 のネクスト ホップが、ハブ宛ては「仮想ネットワーク ピアリング」、VM 2 宛ては「なし」であることを確認した。

**ハブと各スポークが接続されても、スポーク同士は自動的には接続されません。**

## 重要な考え方

仮想ネットワーク ピアリングは **非推移的** です。転送されたトラフィックを許可にするだけでもスポーク間のルートは生成されません。転送するファイアウォールと、それを指す UDR の両方が必要です。[S2][S3]

## トラブルシューティングのヒント

- ピアリングが「開始済み」のままの場合は、逆方向のピアリングと権限を確認します。
- Bastion に接続できない場合は、東日本・開発者 SKU・対象 VM と同じ仮想ネットワークを選んでいるか確認します。
- 続けて、既存セッションの切断、VM の起動状態、NSG の既定規則と追加の拒否規則、ゲスト OS の RDP 設定を確認します。

**ハブ側の Bastion への切り替えや、インターネット全体への RDP 開放では回避しません。**

---

[前のパート: 演習 1 - 仮想ネットワークの構築](./01-build-virtual-networks.md) | [次のパート: 演習 3 - Azure Firewall のデプロイ](./03-deploy-azure-firewall.md)
