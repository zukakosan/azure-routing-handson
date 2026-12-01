[目次](../Azure-Networking-Lab-Guide.md) | [全体設計と準備](./00-overview.md) | [参考資料](./09-references.md)

---

# 0. 全体設計と準備

## 0.1 Lab 全体の Architecture

```text
受講者のブラウザー
  ├─ HTTPS/443 ─ Azure Portal
  └─ HTTPS/443 ─ 各 Spoke の Bastion Developer（共有基盤）
                   ├─ Spoke 1 内の VM 1 へ RDP
                   └─ Spoke 2 内の VM 2 へ RDP

データ通信の構成（すべて東日本 / Japan East）:
                  Hub VNet: 10.0.0.0/16
                  ├─ default: 10.0.0.0/24（未使用のまま残す）
                  └─ AzureFirewallSubnet: 10.0.1.0/26
                       └─ afw-hub-xxx（Standard）
                          Private IP = <FW_PRIVATE_IP>
                          Public IP = pip-afw-hub-xxx
                          Policy = afwp-hub-xxx
                         /                         \
             双方向 Peering                   双方向 Peering
                       /                             \
       Spoke 1: 10.1.0.0/16                   Spoke 2: 10.2.0.0/16
       snet-workload-xxx: 10.1.1.0/24             snet-workload-xxx: 10.2.1.0/24
       vm-spoke1-xxx: 10.1.1.4                    vm-spoke2-xxx: 10.2.1.4
       nsg-spoke1-xxx / rt-spoke1-xxx                 nsg-spoke2-xxx / rt-spoke2-xxx
```

Spoke 同士の直接 Peering は作成しません。

**学習する通信経路**

```text
新規接続: VM 1 → Spoke 1 の UDR → Azure Firewall → VM 2:TCP/80
応答    : VM 2 → Spoke 2 の UDR → Azure Firewall → VM 1

逆向きの新規接続も別にテスト:
          VM 2 → Spoke 2 の UDR → Azure Firewall → VM 1:TCP/80
```

- 管理接続は各 Spoke に関連付けた **Bastion Developer** から、同じ VNet の VM に対して行います。Hub の Bastion から Peering を越えて接続する構成ではありません。Spoke 間 TCP/80 とは別に、管理接続も UDR 設定前後・障害時に確認します。
- 両 VM に IIS を用意します。TCP 接続だけでなく、相手 VM 名が入った HTTP 応答を確認します。
- 既定の Azure 提供 DNS を使用します。
- Firewall の Public IP は VM を公開するためではありません。外向き管理通信の送信元 NAT 等に使用します。

## 0.2 使用する Resource 一覧

受講者ごとに専用 RG と専用環境を割り当てます。以下の名前の末尾 `xxx` は、講師・他の受講者と重複しない任意の識別子に置き換えてください。番号に限定せず、**英小文字・数字の 1～5 文字**（例: `abc`、`a7`）を使い、全 Lab で同じ識別子に統一します。Windows VM のコンピューター名の上限（15 文字）にも収まる長さです。

- 名前を指定するリソースと子設定（Subnet、Peering、NSG 規則、Firewall のルール、Route、診断設定など）には、末尾に `-xxx` を付けます。Portal の検索や一覧・構成図でも、自分の識別子を確認します。
- **`AzureFirewallSubnet` は固定名のため変更しません。** Hub に残す既定の `default`、既定の規則・Rule collection group、拡張機能の製品名も本書のままです。
- 自動作成される NIC / Disk / Bastion は、作成画面で名前を指定できる場合に `-xxx` を付けます。指定できない場合は自動生成名を使い、実名と RG を記録します。既存の共用 Network Watcher は改名しません。
- スクリーンショット内の名前が異なる場合も、入力・選択は本書の表を優先し、自分の識別子に置き換えます。

| Resource | 名前 | 数 | 用途 / 構成 |
|---|---|---:|---|
| Resource Group | `rg-aznet-lab-xxx` | 1 | 本 Lab 専用。最後に削除 |
| Hub VNet | `vnet-hub-xxx` | 1 | Firewall |
| Spoke VNet | `vnet-spoke1-xxx`, `vnet-spoke2-xxx` | 2 | ワークロード分離 |
| Hub Subnet | `default`, `AzureFirewallSubnet` | 2 | default は未使用の /24、Firewall 専用は /26 |
| Workload Subnet | 各 Spoke の `snet-workload-xxx` | 2 | 同名でも VNet が異なるため区別可能 |
| VNet Peering オブジェクト | `hub-to-spoke1-xxx`, `spoke1-to-hub-xxx`, `hub-to-spoke2-xxx`, `spoke2-to-hub-xxx` | 4 | 2 組の双方向 Peering |
| Azure Firewall | `afw-hub-xxx` | 1 | Standard / VNet 配置 / Policy 管理 |
| Firewall Policy | `afwp-hub-xxx` | 1 | Standard、親 Policy なし |
| Firewall Public IP | `pip-afw-hub-xxx` | 1 | Standard / Static / IPv4 |
| Azure Bastion | 各 Spoke で作成された名前を記録 | 2 | **Developer**、各 VNet 内の VM の管理用 |
| VM | `vm-spoke1-xxx`, `vm-spoke2-xxx` | 2 | Windows Server 2022 Datacenter、Desktop Experience、x64 Gen2 |
| NIC | VM 作成時に生成された NIC | 2 | 実名を記録。Public IP なし |
| OS Disk | VM 作成時に生成された Managed Disk | 2 | Standard SSD LRS |
| NSG | `nsg-spoke1-xxx`, `nsg-spoke2-xxx` | 2 | **Subnet のみに関連付け**。NIC に NSG を付けない |
| Route Table | `rt-spoke1-xxx`, `rt-spoke2-xxx` | 2 | 各 Workload Subnet に 1 個ずつ |
| Log Analytics workspace | `law-aznet-lab-xxx` | 1 | Firewall 構造化ログ。従量課金 |
| Diagnostic setting | `diag-afw-to-law-xxx` | 1 | Firewall の子設定、Resource specific |
| Network Watcher | リージョンに存在するインスタンス | 原則 1 | Subscription / Region 単位。通常 `NetworkWatcherRG` 内 |
| Network Watcher Agent（必要な場合のみ） | 各 VM の拡張機能 | 0～2 | 現行の Connection troubleshoot は agentless 対応。使用する診断が要求する場合だけ Windows 用を導入 |

> **SKU の注意:** 東日本の Developer を **各 Spoke で利用開始**し、同じ VNet の VM に 1 台ずつ接続します。Developer / Free の表示を確認し、有料 Standard 等の既定デプロイやアップグレードは行いません。[S8]

## 0.3 IP Address Plan

| 対象 | CIDR / IP | 備考 |
|---|---|---|
| Hub VNet | `10.0.0.0/16` | Spoke と非重複 |
| Hub default Subnet | `10.0.0.0/24` | 未使用のまま残す |
| AzureFirewallSubnet | `10.0.1.0/26` | default と別に追加。正確にこの名前。NSG / 本 Lab の UDR は付けない |
| Firewall Private IP | `<FW_PRIVATE_IP>` | **作成後に実測して全 UDR に入力**。例 `10.0.1.4` と決め打ちしない |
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
| `rt-spoke1-xxx` | `to-spoke2-via-fw-xxx` | `10.2.0.0/16` | Virtual appliance | `<FW_PRIVATE_IP>` |
| `rt-spoke2-xxx` | `to-spoke1-via-fw-xxx` | `10.1.0.0/16` | Virtual appliance | `<FW_PRIVATE_IP>` |
| 両方 | `default-via-fw-xxx` | `0.0.0.0/0` | Virtual appliance | `<FW_PRIVATE_IP>` |

`/16` の 2 経路が Spoke 間通信の学習対象です。`0.0.0.0/0` は、Public IP のない VM に **明示的な外向き経路**を用意し、Run Command の結果返却や Windows ライセンス認証などに使用します。暗黙の default outbound access には依存しません。Network Watcher の agentless 診断と、Azure VM Agent / 拡張機能 / Windows の外向き通信要件は区別します。

## 0.4 Lab 全体・各 Lab の所要時間

| パート | 時間 | 到達点 |
|---|---:|---|
| 全体説明・当日の開始確認 | 15 分 | Subscription、権限、Provider、割当枠とアドレスを確認 |
| Lab 1 - Build the virtual networks | 60 分 | RG / Hub を作成、Firewall デプロイ要求を先行し、両 Spoke / VM / NSG / Developer を作成 |
| Lab 2 - Configure Hub-Spoke peering | 25 分 | Peering、IIS 準備、非推移性を確認 |
| Lab 3 - Deploy Azure Firewall | 30 分 | Firewall の完了確認、Policy のルール設定、ログ基盤を作成 |
| Lab 4 - Configure routing | 25 分 | 両方向 UDR、Subnet 関連付け、診断準備 |
| Lab 5 - Validate connectivity and routing | 25 分 | 正常通信と経路の baseline を保存 |
| Lab 6 - Troubleshoot a connectivity failure | 35 分 | 症状から証拠を集め、修正・復旧確認 |
| Cleanup | 10 分 | 削除要求と結果確認 |
| 予備 | 15 分 | デプロイや UI 操作の個人差を吸収 |
| **合計** | **240 分** | 発展問題・休憩は含まない |

### 事前作成なしで進める当日の実行順

**演習用リソースの事前作成は行いません。** RG、Hub、Spoke、VM、Firewall / Policy / Public IP、Bastion Developer、Route Table、ログ基盤をすべて当日作成します。Azure Firewall、VM のデプロイ時間や診断ログの到着時間は保証されないため、全項目を維持した標準枠を **4 時間**とします。これは実測前の計画値であり、3 時間以内や 4 時間ちょうどでの完了を保証しません。休憩や権限・quota の是正にかかる時間は別途確保してください。

| タイミング | 当日作成・実施する内容 | 待ち時間の扱い |
|---|---|---|
| 開始時 | Subscription / 権限 / Provider / quota を確認 | 不足は管理者が対応。解決しない場合は開始を止める |
| Lab 1 の 1.1～1.2 | 専用 RG、Hub VNet、AzureFirewallSubnet | Hub の作成成功を確認 |
| 直後、別タブで Lab 3.1 の手順 1～3 | Firewall、空の Policy、Public IP の作成要求 | 要求を受け付けたら完了待ちをせず Lab 1.3 に戻る |
| Lab 1 の残り～Lab 2 | 両 Spoke、NSG、VM、Developer、Peering、IIS。Network Watcher の自動作成 / 有効化も確認 | Firewall のデプロイ待ちと重ねる。UDR はまだ作らない |
| Lab 3 | 先行した Firewall の完了・実測 IP を確認し、Network Rule、workspace、診断設定を作成 | 同じ Firewall を再作成しない。ログの初期化待ちを開始 |
| Lab 4～Lab 5 | UDR と関連付け、診断準備、正常時の実通信と経路を記録 | ログ待ちは他の baseline 記録と重ねる |
| Lab 6～Cleanup | 障害投入、調査、復旧、再テスト、削除 | 正常時の通信が成立してから障害を投入 |

先行するのは **Lab 3.1 の作成要求だけ**です。Firewall のルール設定や通信試験を先回りして済ませるのではありません。Lab 1 の 60 分には作成要求の操作を含め、Lab 3 の 30 分には完了確認・ルール・ログ設定を割り当てています。Firewall がまだ作成中なら Lab 3 で待ち、失敗していれば Deployment のエラーを解決してから進みます。

## 0.5 Prerequisites

- Azure Portal にサインインできる Azure Subscription。会社の本番・共用業務ネットワークでは実施しないこと。
- 当日作成する専用 RG に Contributor 相当の作成・変更権限が必要です。**事前デプロイ不要と、Azure Subscription / アカウント / 必要権限が不要であることは別です。** 権限不足に当日対応できる管理者を確認します。
- **新規 RG の作成権限は別です。** RG スコープの Contributor だけでは新しい RG を作れません。Lab 1.1 で作成するアカウントには、Subscription スコープの `Microsoft.Resources/subscriptions/resourceGroups/write` 等が必要です。受講者に作成権限がなければ、当日 Lab 1.1 で講師・管理者が作成し、その RG への必要権限を付与してから受講者が続けます。便宜的に Subscription 全体の Contributor を付与しません。
- Network Watcher は、通常、当日の VNet 作成に伴いリージョンで自動的に作成・有効化されます。自動化が無効なら、Lab 2.4 で Subscription 管理者が有効化します。既存の共用インスタンスがある場合はそれを利用し、専用 RG 外のリソースを無断で変更・削除しません。
- **診断を実行する権限も必要です。** 対象の Network Watcher が `NetworkWatcherRG` にある場合、Lab 専用 RG の Contributor だけでは診断アクションの権限が不足します。当日、管理者が対象 Network Watcher への必要な診断権限を確認・付与し、Lab 2.4 で受講者アカウントの Next hop を確認します。共用の Network Watcher を変更・削除できる権限を安易に付与せず、具体的なアクションは [公式 RBAC 一覧](https://learn.microsoft.com/azure/network-watcher/rbac-permissions) と講師用ガイドを参照します。
- 対象 workspace のログ参照権限（例: Log Analytics Reader）と、必要に応じた診断設定作成権限。
- `Microsoft.Network`、`Microsoft.Compute`、`Microsoft.OperationalInsights`、`Microsoft.Insights` の Resource Provider 登録。開始時に Subscription → Resource providers で確認し、未登録なら権限を持つ管理者が Register を実行して Registered を待ちます。
- 共通リージョン: **東日本 / Japan East**。開始時に Firewall Standard、Bastion Developer、VM サイズの利用可否と割当上限を確認します。利用できない場合は開始を止めて講師に確認し、受講者の判断で別リージョンや有料 Bastion に変更しません。
- VM は 2 台分の vCPU と Firewall 用 Standard Public IP 1 個の枠。推奨サイズ `Standard_D2s_v5` × 2（計 4 vCPU）。開始時に Subscription → Usage + quotas 等でリージョン全体・対象 VM ファミリーの残り枠を確認します。代替サイズは講師が Windows 対応・機能・料金を確認して指定します。quota 引き上げの承認や容量確保は当日中に終わるとは限りません。
- Windows Server 2022 Datacenter **Desktop Experience / 非 Core** の Marketplace イメージ。Portal の名前が異なる場合は OS・世代・GUI の有無を確認。
- ブラウザーのポップアップと HTTPS/443 による Bastion 接続が組織ネットワークで許可されていること。
- VM 管理者名 `azurelab` と、組織基準に沿う強い固有パスワードを受講者が管理。パスワードを記録表やスクリーンショットに含めないこと。
- Azure Policy による作成拒否、必須タグ、Public IP 制限、VM 拡張機能制限を開始時に確認。拒否時に Policy を無断で無効化しません。
- Bastion Developer 自体の時間料金・Bastion の外向きデータ転送料は無料です。Firewall の時間料金・処理料金、VM、Disk、Firewall 用 Public IP、Peering、ログ等は課金対象です。正確な金額は [Azure Pricing Calculator](https://azure.microsoft.com/pricing/calculator/) で東日本・人数・当日の起動時間を含めて見積もります。[S8]

> **課金上の注意:** Developer が無料でも Lab 全体は無料ではありません。VM の停止だけでは Firewall / Disk / Public IP 等の課金は止まりません。演習後は Cleanup を実施します。

### 共通操作と記録

1. Portal 上部の検索でリソース種別または名前を検索し、**Subscription と RG** を確認して開きます。
2. 作成時は各入力表にない高度な機能を追加せず、組織必須設定は講師と確認します。
3. `Review + create / 確認および作成` → 検証 → `Create / 作成`。通知からデプロイ結果を確認します。
4. `Succeeded / 成功` になる前に、そのリソースへ依存する設定・テストへ進まないでください。
5. 各 Checkpoint を満たしてから次の Lab に進みます。失敗したまま次へ進むと、障害演習の前提が崩れます。

| 環境情報 | 受講者の記録 |
|---|---|
| 識別子（`xxx` に置き換える値） | |
| Subscription / RG / Region | |
| VM 1 / NIC 実名 / IP | |
| VM 2 / NIC 実名 / IP | |
| 各 Spoke の Bastion 実名 / RG / SKU = Developer | |
| Firewall Private IP `<FW_PRIVATE_IP>` | |
| Firewall Resource ID `<FW_RESOURCE_ID>`（ログの対象識別用） | |
| Firewall Public IP / Policy | |
| Network Watcher の RG / 名前 | |
| Workspace 名 | |

---

[目次に戻る](../Azure-Networking-Lab-Guide.md) | [次のパート: Lab 1 - Build the virtual networks](./01-build-virtual-networks.md)
