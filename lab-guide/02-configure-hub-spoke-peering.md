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
3. リモートとローカルのピアリング名を、次の表に合わせて入力します。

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

![ピアリング追加画面でリモートとローカルの名前、アクセスと転送の許可を設定](files/image-8.png)

5. ピアリングが **接続済み** と表示されることを確認します。一つの画面から、双方向作成されています。

![ハブのピアリング一覧でスポーク 1 への接続状態が Connected であることを確認](files/image-9.png)

### 2.2 ハブ–スポーク 2 も作成する

ハブ側から同じ操作で接続先 = `vnet-spoke2-xxx` とし、リモートのピアリング名 = `spoke2-to-hub-xxx`、ローカルのピアリング名 = `hub-to-spoke2-xxx` を入力します。設定は 2.1 と同じです。

1. ハブに 2 行、各スポークに 1 行、合計 4 つのピアリングが存在することを確認。
2. 各行を開き、アクセスと転送の許可、ゲートウェイ関連が無効であることを照合。

**スポーク 1–スポーク 2 のピアリングは追加しないでください。**

![ハブのピアリング一覧で両スポークへの接続状態が Connected であることを確認](files/image-10.png)

### 2.3 Bastion で入り、両 VM に HTTP の待受を用意する

1. `vm-spoke1-xxx` に Bastion で接続します（[接続手順：演習 1.6](./01-build-virtual-networks.md#16-各スポークで-bastion-開発者-sku-を利用開始する)）。
2. 接続先の Windows PowerShell を**管理者として実行**します。
3. 次のスクリプトを実行します。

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

応答文字列だけ変更する場合は、スクリプト中の `Set-Content` の行だけを両 VM で実行します。

4. `W3SVC = Running`、TCP/80 の待ち受け、`Response from: vm-spoke1-xxx` の応答を確認します。`Response from:` の後ろは、応答を返した VM の Windows コンピューター名です。大文字・小文字は問いません。
5. `vm-spoke2-xxx` にも Bastion で接続し、同じスクリプトを実行して、自身の VM 名の HTTP 応答を確認します。

**表示名の注意:** Windows のコンピューター名は最大 15 文字です。長いリソース名では末尾の識別子（`xxx`）が省略される場合があります。表示がリソース名と異なる場合は、その VM の PowerShell で `$env:COMPUTERNAME` を実行して照合します。本書の命名（`vm-spoke1-xxx`、識別子は 1～5 文字）なら 15 文字以内です。[公式仕様](https://learn.microsoft.com/ja-jp/azure/virtual-machines/windows/faq#are-there-any-computer-name-requirements)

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

2. `TcpTestSucceeded: False` を確認します。スポーク間はまだ通信できません。
3. Azure portal → `Network Watcher` → `ネクスト ホップ` を開き、ソース VM = `vm-spoke1-xxx`、ソース IP = `10.1.0.4` を指定します。
4. 宛先 IP を次の 2 通りで実行し、結果を確認します。

| 宛先 IP | 期待するネクスト ホップ |
|---|---|
| `10.2.0.4`（スポーク 2） | なし |
| `10.0.0.4`（ハブ） | 仮想ネットワーク ピアリング（`VirtualNetworkPeering`） |

**確認する問い:** 「ハブと各スポークが接続済みなのに、なぜ VM 1 から VM 2 に届かないのか」を自分の言葉で説明してください。

![Network Watcher のネクスト ホップ画面で VM 1 を送信元、VM 2 の IP を宛先に指定](files/image-12.png)

## 確認項目

- [ ] ハブと各スポークの双方向ピアリング（計 4 つ）が「接続済み」になっている。
- [ ] スポーク 1 とスポーク 2 を直接つなぐピアリングは作成していない。
- [ ] 両 VM に Bastion で接続でき、各 VM の `http://127.0.0.1/` から自分の VM 名を含む応答が返る。
- [ ] VM 1 から VM 2 への TCP/80 接続は失敗する。
- [ ] VM 1 のネクスト ホップは、ハブ宛てが「仮想ネットワーク ピアリング」、VM 2 宛てが「なし」になっている。

## 期待する結果

**A↔ハブとハブ↔B が接続されても、A↔B は自動接続されません。**

## 重要な考え方

仮想ネットワーク ピアリングは **非推移的** です。転送されたトラフィックを許可にするだけでもスポーク間のルートは生成されません。転送するファイアウォールと、それを指す UDR の両方が必要です。[S2][S3]

## トラブルシューティングのヒント

ピアリングが開始済みのままなら逆方向リンクと権限を確認。Bastion 接続失敗なら東日本・開発者 SKU・対象 VM と同じ仮想ネットワーク・既存セッションの切断・VM の起動状態・NSG の既定規則と追加の拒否規則の有無・ゲスト OS の RDP 設定を確認します。開発者 SKU の接続先をハブに変更したり、RDP をインターネット全体に開放したりして回避しないでください。

## 発展課題

本章は追加構成なし。「転送されたトラフィックを有効にする」と「経路を作る」の役割の違いを説明してください。

---

[前のパート: 演習 1 - 仮想ネットワークの構築](./01-build-virtual-networks.md) | [次のパート: 演習 3 - Azure Firewall のデプロイ](./03-deploy-azure-firewall.md)
