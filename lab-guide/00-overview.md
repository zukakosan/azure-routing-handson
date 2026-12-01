[目次](../Azure-Networking-Lab-Guide.md) | [全体設計と準備](./00-overview.md) | [参考資料](./09-references.md)

---

# 0. 全体設計と準備

## 0.1 Lab 全体の Architecture

```text
受講者のブラウザー
  ├─ HTTPS/443 ─ Azure Portal
  └─ HTTPS/443 ─ Bastion の Public IP
                         │
                  Hub VNet: 10.0.0.0/16
                  ├─ AzureBastionSubnet: 10.0.1.0/26
                  │    └─ bas-hub（Basic、管理接続専用）
                  └─ AzureFirewallSubnet: 10.0.0.0/26
                       └─ afw-hub（Standard）
                          Private IP = <FW_PRIVATE_IP>
                          Public IP = pip-afw-hub
                          Policy = afwp-hub
                         /                         \
             双方向 Peering                   双方向 Peering
                       /                             \
       Spoke 1: 10.1.0.0/16                   Spoke 2: 10.2.0.0/16
       snet-workload: 10.1.1.0/24             snet-workload: 10.2.1.0/24
       vm-spoke1: 10.1.1.4                    vm-spoke2: 10.2.1.4
       nsg-spoke1 / rt-spoke1                 nsg-spoke2 / rt-spoke2
```

Spoke 同士の直接 Peering は作成しません。

**学習する通信経路**

```text
新規接続: VM 1 → Spoke 1 の UDR → Azure Firewall → VM 2:TCP/80
応答    : VM 2 → Spoke 2 の UDR → Azure Firewall → VM 1

逆向きの新規接続も別にテスト:
          VM 2 → Spoke 2 の UDR → Azure Firewall → VM 1:TCP/80
```

- Bastion から両 VM への RDP は Hub–Spoke Peering を直接使用します。これは検証対象の Spoke 間経路とは別の管理経路です。
- 両 VM に IIS を用意します。TCP 接続だけでなく、相手 VM 名が入った HTTP 応答を確認します。
- 既定の Azure 提供 DNS を使用します。DNS サーバーの変更、VPN Gateway、Route Server、DNAT は不要です。
- Firewall の Public IP は VM を公開するためではありません。外向き管理通信の送信元 NAT 等に使用します。

## 0.2 使用する Resource 一覧

受講者ごとに専用 RG と専用環境を割り当てます。以下の名前をそのまま使用できます。共用 Subscription では RG の末尾 `xx` を講師から指定された番号に置き換えてください。

| Resource | 名前 | 数 | 用途 / 構成 |
|---|---|---:|---|
| Resource Group | `rg-aznet-lab-xx` | 1 | 本 Lab 専用。最後に削除 |
| Hub VNet | `vnet-hub` | 1 | Firewall と Bastion |
| Spoke VNet | `vnet-spoke1`, `vnet-spoke2` | 2 | ワークロード分離 |
| Hub Subnet | `AzureFirewallSubnet`, `AzureBastionSubnet` | 2 | 専用名、各 /26 |
| Workload Subnet | 各 Spoke の `snet-workload` | 2 | 同名でも VNet が異なるため区別可能 |
| VNet Peering オブジェクト | `hub-to-spoke1`, `spoke1-to-hub`, `hub-to-spoke2`, `spoke2-to-hub` | 4 | 2 組の双方向 Peering |
| Azure Firewall | `afw-hub` | 1 | Standard / VNet 配置 / Policy 管理 |
| Firewall Policy | `afwp-hub` | 1 | Standard、親 Policy なし |
| Firewall Public IP | `pip-afw-hub` | 1 | Standard / Static / IPv4 |
| Azure Bastion | `bas-hub` | 1 | **Basic**、Hub から Peered VNet に接続 |
| Bastion Public IP | `pip-bas-hub` | 1 | Standard / Static / IPv4 |
| VM | `vm-spoke1`, `vm-spoke2` | 2 | Windows Server 2022 Datacenter、Desktop Experience、x64 Gen2 |
| NIC | VM 作成時に生成された NIC | 2 | 実名を記録。Public IP なし |
| OS Disk | VM 作成時に生成された Managed Disk | 2 | Standard SSD LRS |
| NSG | `nsg-spoke1`, `nsg-spoke2` | 2 | **Subnet のみに関連付け**。NIC に NSG を付けない |
| Route Table | `rt-spoke1`, `rt-spoke2` | 2 | 各 Workload Subnet に 1 個ずつ |
| Log Analytics workspace | `law-aznet-lab-xx` | 1 | Firewall 構造化ログ。従量課金 |
| Diagnostic setting | `diag-afw-to-law` | 1 | Firewall の子設定、Resource specific |
| Network Watcher | リージョンに存在するインスタンス | 原則 1 | Subscription / Region 単位。通常 `NetworkWatcherRG` 内 |
| Network Watcher Agent（必要な場合のみ） | 各 VM の拡張機能 | 0～2 | 現行の Connection troubleshoot は agentless 対応。使用する診断が要求する場合だけ Windows 用を導入 |

> **SKU の注意:** Hub の Bastion で両 Spoke を管理するため、専用配置の Basic を使用します。Developer SKU は同じ VNet の VM 向けであり、本構成の代替にはしません。既定のワンクリック作成で意図せず Standard を作らないよう、手動構成を選びます。[S8]

## 0.3 IP Address Plan

| 対象 | CIDR / IP | 備考 |
|---|---|---|
| Hub VNet | `10.0.0.0/16` | Spoke と非重複 |
| AzureFirewallSubnet | `10.0.0.0/26` | 正確にこの名前。NSG / 本 Lab の UDR は付けない |
| Firewall Private IP | `<FW_PRIVATE_IP>` | **作成後に実測して全 UDR に入力**。例 `10.0.0.4` と決め打ちしない |
| AzureBastionSubnet | `10.0.1.0/26` | 正確にこの名前。NSG / 本 Lab の UDR は付けない |
| Spoke 1 VNet | `10.1.0.0/16` | |
| Spoke 1 Workload | `10.1.1.0/24` | |
| VM 1 NIC Primary IP | `10.1.1.4` | NIC の IP configuration を Static にする |
| Spoke 2 VNet | `10.2.0.0/16` | |
| Spoke 2 Workload | `10.2.1.0/24` | |
| VM 2 NIC Primary IP | `10.2.1.4` | NIC の IP configuration を Static にする |
| DNS | Azure provided | `168.63.129.16`。カスタム DNS にしない |

Azure は Subnet の先頭 4 アドレスと末尾 1 アドレスを予約します。VM に `.0`～`.3` を割り当てないでください。静的 IP は Windows 内ではなく **Azure の NIC 設定**で固定し、Windows の NIC は DHCP のままにします。[S1]

**完成時の Route Plan**

| Route Table | Route 名 | Destination | Next hop type | Next hop |
|---|---|---|---|---|
| `rt-spoke1` | `to-spoke2-via-fw` | `10.2.0.0/16` | Virtual appliance | `<FW_PRIVATE_IP>` |
| `rt-spoke2` | `to-spoke1-via-fw` | `10.1.0.0/16` | Virtual appliance | `<FW_PRIVATE_IP>` |
| 両方 | `default-via-fw` | `0.0.0.0/0` | Virtual appliance | `<FW_PRIVATE_IP>` |

`/16` の 2 経路が Spoke 間通信の学習対象です。`0.0.0.0/0` は、Public IP のない VM に **明示的な外向き経路**を用意し、Run Command の結果返却や Windows ライセンス認証などに使用します。暗黙の default outbound access には依存しません。Network Watcher の agentless 診断と、Azure VM Agent / 拡張機能 / Windows の外向き通信要件は区別します。

## 0.4 Lab 全体・各 Lab の所要時間

| パート | 時間 | 到達点 |
|---|---:|---|
| 全体説明・準備確認 | 5 分 | アドレスと役割を確認 |
| Lab 1 - Build the virtual networks | 35 分 | Hub を作成または確認し、両 Spoke / VM / NSG を作成 |
| Lab 2 - Configure Hub-Spoke peering | 20 分 | Peering、IIS 準備、非推移性を確認 |
| Lab 3 - Deploy Azure Firewall | 20 分 | Firewall / Policy を作成または確認し、受講者がルール設定 |
| Lab 4 - Configure routing | 20 分 | 両方向 UDR、Subnet 関連付け、診断準備 |
| Lab 5 - Validate connectivity and routing | 25 分 | 正常通信と経路の baseline を保存 |
| Lab 6 - Troubleshoot a connectivity failure | 35 分 | 症状から証拠を集め、修正・復旧確認 |
| Cleanup | 10 分 | 削除要求と結果確認 |
| 予備 | 10 分 | デプロイや UI 操作の個人差を吸収 |
| **合計** | **180 分** | 発展問題は含まない |

### 3 時間で開催するための推奨進行

Azure Firewall、Bastion、VM のデプロイ時間や診断ログの到着時間は保証されません。**全リソースを当日ゼロから作り、全員が 3 時間以内に完了する前提にはしません。**

| 担当・タイミング | リソース / 作業 | 当日の学習内容 |
|---|---|---|
| 講師・開催前 | 受講者専用 RG、Hub VNet、2 個の専用 Subnet | Lab 1 の作成画面・設計表と既存値を照合 |
| 講師・開催前 | Firewall、Public IP、**空の** Firewall Policy | Lab 3 の全作成手順を確認し、実物の SKU / Policy / IP を記録 |
| 講師・開催前 | Bastion Basic と Public IP | Lab 2 から Portal 内 RDP を使用 |
| 講師・開催前 | Log Analytics、Firewall Diagnostic setting、リージョンの Network Watcher | ログ初期化待ちを先行。VM Agent の必要通信も事前リハーサル |
| 受講者・当日 | Spoke VNet、Subnet、VM、NSG、Peering、IIS | 基本ネットワークから自身で構築 |
| 受講者・当日 | Firewall の Network Rule、Route Table、UDR、関連付け、診断方式の確認（必要時のみ Agent 導入） | Policy と経路による制御を自身で構成 |
| 受講者・当日 | 正常時記録、調査、修正、再テスト、Cleanup | 同じ環境で完結 |

事前デプロイは学習項目の省略ではありません。各 Lab の「作成手順」を読みながら、既存リソースの同じ設定を一つずつ照合します。**既存と同名のリソースを再作成したり、既存 RG を削除したりしないでください。**

**すべて受講者が作る場合:** 目安 210～240 分を別枠で確保します。Lab 1 で Hub を作った直後に「1.6 Bastion」と「3.1 Firewall」のデプロイを開始し、その待ち時間に Spoke / VM / NSG を作成します。章の学習順序はそのままですが、時間のかかるデプロイ要求だけを先行します。Bastion が完了してから Lab 2 の VM 操作へ進みます。

## 0.5 Prerequisites

- Azure Portal にサインインできる Azure Subscription。会社の本番・共用業務ネットワークでは実施しないこと。
- 受講者専用 RG に Contributor 相当の作成・変更権限。講師が事前に RBAC を付与します。
- **新規 RG の作成権限は別です。** 既存 RG スコープの Contributor だけでは新しい RG を作れません。標準進行では講師が RG を先に作成します。ゼロからの進行で受講者自身が RG を作る場合だけ、Subscription スコープの `Microsoft.Resources/subscriptions/resourceGroups/write` 等の必要権限を管理者が事前確認します。便宜的に Subscription 全体の Contributor を付与しません。
- Network Watcher のリージョン有効化など、専用 RG 外の作業は Subscription 管理者が事前実施。受講者に不要な Subscription 全体の権限は与えません。
- **診断を実行する権限も必要です。** 対象の Network Watcher が `NetworkWatcherRG` にある場合、Lab 専用 RG の Contributor だけでは診断アクションの権限が不足します。講師が対象 Network Watcher への必要な診断権限を事前付与し、受講者アカウントで Next hop / Connection troubleshoot を試します。共用の Network Watcher を変更・削除できる権限を安易に付与せず、具体的なアクションは [公式 RBAC 一覧](https://learn.microsoft.com/azure/network-watcher/rbac-permissions) と講師用ガイドを参照します。
- 対象 workspace のログ参照権限（例: Log Analytics Reader）と、必要に応じた診断設定作成権限。
- `Microsoft.Network`、`Microsoft.Compute`、`Microsoft.OperationalInsights`、`Microsoft.Insights` の Resource Provider 登録。Subscription → Resource providers で講師が確認します。
- 共通リージョン: 原則 **Japan East / 東日本**。Firewall Standard、Bastion Basic、VM サイズの利用可否と割当上限を講師が確認し、不可なら**開始前に全体を同じ別リージョンへ変更**します。
- VM は 2 台分の vCPU と Standard Public IP 2 個の枠。推奨サイズ `Standard_D2s_v5` × 2。利用できない場合は講師が事前検証した同等の Windows 対応サイズを指定。
- Windows Server 2022 Datacenter **Desktop Experience / 非 Core** の Marketplace イメージ。Portal の名前が異なる場合は OS・世代・GUI の有無を確認。
- ブラウザーのポップアップと HTTPS/443 による Bastion 接続が組織ネットワークで許可されていること。
- VM 管理者名 `azurelab` と、組織基準に沿う強い固有パスワードを受講者が管理。パスワードを記録表やスクリーンショットに含めないこと。
- Azure Policy による作成拒否、必須タグ、Public IP 制限、VM 拡張機能制限を講師が事前確認。拒否時に Policy を無断で無効化しません。
- Firewall の時間料金・処理料金、Bastion、VM、Disk、Public IP、Peering、ログの料金が発生します。正確な金額は [Azure Pricing Calculator](https://azure.microsoft.com/pricing/calculator/) で開催リージョン・人数・事前起動時間を含めて見積もります。

> **課金上の注意:** VM の停止だけでは Firewall / Bastion / Disk / Public IP 等の課金は止まりません。演習後は Cleanup を実施します。

### 共通操作と記録

1. Portal 上部の検索でリソース種別または名前を検索し、**Subscription と RG** を確認して開きます。
2. 作成時は各入力表にない高度な機能を追加せず、組織必須設定は講師と確認します。
3. `Review + create / 確認および作成` → 検証 → `Create / 作成`。通知からデプロイ結果を確認します。
4. `Succeeded / 成功` になる前に、そのリソースへ依存する設定・テストへ進まないでください。
5. 各 Checkpoint を満たしてから次の Lab に進みます。失敗したまま次へ進むと、障害演習の前提が崩れます。

| 環境情報 | 受講者の記録 |
|---|---|
| Subscription / RG / Region | |
| VM 1 / NIC 実名 / IP | |
| VM 2 / NIC 実名 / IP | |
| Firewall Private IP `<FW_PRIVATE_IP>` | |
| Firewall Resource ID `<FW_RESOURCE_ID>`（ログの対象識別用） | |
| Firewall Public IP / Policy | |
| Network Watcher の RG / 名前 | |
| Workspace 名 | |

---

[目次に戻る](../Azure-Networking-Lab-Guide.md) | [次のパート: Lab 1 - Build the virtual networks](./01-build-virtual-networks.md)
