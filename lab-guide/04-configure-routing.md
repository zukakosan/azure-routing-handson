[目次](../Azure-Networking-Lab-Guide.md) | [全体設計と準備](./00-overview.md) | [参考資料](./09-references.md)

---

# Lab 4 - Configure routing

## Objective

両 Spoke の Workload Subnet に UDR を関連付け、往路と復路を同じ Firewall 経由にします。

## Architecture / Current State

Peering と Firewall のルールは完成しています。終了時は各 Workload Subnet で相手 Spoke 宛て・外向き管理通信の経路が Firewall を指します。

## Estimated Time

25 分。

## What you will learn

- System Route / UDR、Longest Prefix Match、Next Hop
- Virtual appliance という Next hop type
- Route Table は作成だけでなく **Subnet への関連付け**が必要なこと
- 往路・復路の両方の設計

## Step-by-step Azure Portal instructions

### 4.1 Route Table を 2 個作成する

1. 検索 → `Route tables / ルート テーブル` → Create。
2. 本 Lab の RG / Region、Name = `rt-spoke1`。
3. `Propagate gateway routes / ゲートウェイのルートを伝達する` は既定の Yes / 有効のまま。今回は Gateway がないため、この設定は使用しません。
4. Review + create → Create。`rt-spoke2` も作成します。

### 4.2 Spoke 間の明示的な経路を追加する

1. `rt-spoke1` → `Routes / ルート` → Add。
2. 次の値を入力して Add / Save。

| 設定 | Spoke 1 |
|---|---|
| Route name | `to-spoke2-via-fw` |
| Destination type | IP Addresses |
| Destination IP / CIDR | `10.2.0.0/16` |
| Next hop type | **Virtual appliance** |
| Next hop address | **実際の `<FW_PRIVATE_IP>`** |

3. `rt-spoke2` → Routes → Add で次を作成。

| 設定 | Spoke 2 |
|---|---|
| Route name | `to-spoke1-via-fw` |
| Destination type | IP Addresses |
| Destination IP / CIDR | `10.1.0.0/16` |
| Next hop type | **Virtual appliance** |
| Next hop address | **同じ `<FW_PRIVATE_IP>`** |

**理由:** Next hop は、宛先に向かう次の転送先です。Azure Firewall はマネージドサービスですが、UDR では Virtual appliance を選びます。受講者 VM で IP forwarding を有効化したり、自作ルーターにしたりする必要はありません。[S4][S5]

### 4.3 管理通信の既定ルートを両方に追加する

各 Route Table → Routes → Add で次を作成します。

| 設定 | 両 Route Table で共通 |
|---|---|
| Route name | `default-via-fw` |
| Destination type | IP Addresses |
| Destination IP / CIDR | `0.0.0.0/0` |
| Next hop type | Virtual appliance |
| Next hop address | `<FW_PRIVATE_IP>` |

これは Spoke 間 `/16` の代わりではなく、管理用 outbound のための追加です。Subnet の default outbound access が無効でも、Firewall Public IP を使う明示的な outbound ができます。

### 4.4 **各 Workload Subnet に関連付ける**

1. `rt-spoke1` → `Subnets` → `Associate / 関連付け`。
2. Virtual network = **vnet-spoke1**、Subnet = **snet-workload** → OK。
3. `rt-spoke2` → Subnets → Associate。
4. Virtual network = **vnet-spoke2**、Subnet = **snet-workload** → OK。
5. 各 VNet → Subnets → snet-workload を開き、次の組み合わせを確認します。

| Subnet | Network security group | Route table |
|---|---|---|
| vnet-spoke1 / snet-workload | `nsg-spoke1` | `rt-spoke1` |
| vnet-spoke2 / snet-workload | `nsg-spoke2` | `rt-spoke2` |

6. 管理接続も再確認します。各 VM に Developer で **新規に接続し直し**、UDR 設定後も管理できることを確認してください。失敗した場合はエラーと変更前後の NSG / Route を保存し、講師と確認してから進みます。既存セッションが残っているだけでは再接続成功の証明にしません。

**理由:** Route Table の経路は、関連付けた Subnet 内の NIC に適用されます。作成しただけでは有効になりません。Hub の AzureFirewallSubnet にこれらの Route Table を関連付けないでください。Developer は専用 Subnet を持たないため、専用 Bastion の管理経路に関する説明をそのまま適用しません。

### 4.5 Network Watcher と診断方式を確認する

1. Portal 検索 → `Network Watcher` → Overview。対象 Subscription / Region が Enabled であることを確認します。
2. 無効の場合は講師に依頼します。通常は VNet 作成時に有効になりますが、自動化を無効にした Subscription 等では別途有効化が必要です。
3. 現行の **Connection troubleshoot は agentless の診断に対応しており、Network Watcher Agent は一律必須ではありません**。この時点で使用できる診断方式・項目を講師と確認します。Agent なしで実行できる場合、追加インストールはせず Lab 5 へ進みます。[S7]
4. 使用する診断が Agent の導入を明示的に要求する場合だけ、各 VM → `Extensions + applications / 拡張機能とアプリケーション` を開きます。
5. Windows 用の `AzureNetworkWatcherExtension` または Network Watcher Agent が Succeeded なら追加不要。なければ Add → `Network Watcher Agent` → Windows 用 → Next / Create。完了を待ちます。
6. 両 VM の VM Agent が Ready であることを確認。Network Watcher Agent を使用する方式では、その拡張機能の Succeeded も確認します。使用した方式と実行可能な診断項目を baseline に記録し、Lab 6 でもそろえます。

> Agent の導入や診断で失敗する場合は、エラーを保存し、RBAC、VM Agent の状態、使用する診断方式、3.3 の管理許可、4.3 の明示的 outbound、公式の通信要件を確認します。プラットフォームが Agent を要求していないのに、Agent 未導入だけを失敗原因にしません。「診断が実行できない」を「相手 VM に到達できない」と同一視しないでください。[S7][S9][S12]

Windows のライセンス認証が Lab 4 前に未完了でも、Spoke 間の経路障害と混同しません。ここまでの設定後は KMS 用 TCP/1688 の外向き経路・許可があるため、当日の確認項目として OS の認証も講師と確認します。認証や Windows Update の問題を、検証対象である Private IP 間 TCP/80 の失敗と分けて扱います。

### 4.6 経路の選択を予想する

| VM 1 からの宛先例 | 最も具体的な関連ルート | 予想 |
|---|---|---|
| `10.2.1.4` | User `10.2.0.0/16` | Firewall の Private IP |
| Hub default 内の `10.0.0.4`（経路照会用） | System `10.0.0.0/16` | Hub への Peering。この IP に実在する機器は不要 |
| 一般の Public IP | User `0.0.0.0/0` | Firewall。接続可否は別途 Rule 次第 |

**選択順序:** 本 Lab の通常の IPv4 経路では、まず宛先に一致するうち最長の Prefix を選び、同じ Prefix の競合では UDR → BGP → System の順です。`/16` は `/0` より具体的です。「UDR なら常にどの System Route よりも優先」とは覚えないでください。Service endpoint 等には別の優先規則がありますが、本 Lab では使いません。[S5]

## Checkpoint

- [ ] 各 Route Table に相手 Spoke `/16` と管理用 `/0` がある。
- [ ] すべて Next hop type = Virtual appliance、IP は Firewall の実測 Private IP。
- [ ] 関連付けは Spoke と番号が一致し、各 snet-workload に適用されている。
- [ ] UDR 設定後も、両 VM に各 Spoke の Developer で新規接続できる。
- [ ] 診断方式を確認。Agent が必要な方式の場合のみ、両 VM の該当拡張機能が Succeeded。

## Expected Result

VM 1 の相手 Spoke 宛てと VM 2 の相手 Spoke 宛ての両方が Firewall を指します。Hub 側は Peering の System Route で各 Spoke に転送でき、Firewall Subnet に追加 UDR は不要です。

## Key Concept

TCP には応答が必要です。Firewall が Stateful でも、不適切な復路を自動修正してはくれません。**片方の UDR だけでは設計として不十分**です。

## Troubleshooting Tip

ルートの Destination は「Firewall の IP」ではなく「到達したいネットワーク」です。Next hop だけが Firewall の IP です。保存後は反映を待ち、Lab 5 の Effective Routes で実効値を確認します。

## Optional Challenge

追加変更なし。「`0.0.0.0/0` の UDR があっても Hub の `10.0.0.4` 宛てが直接 Peering を通る理由」を Prefix の長さで説明してください。この IP は経路照会用で、Firewall や Bastion の IP ではありません。

---

[前のパート: Lab 3 - Deploy Azure Firewall](./03-deploy-azure-firewall.md) | [次のパート: Lab 5 - Validate connectivity and routing](./05-validate-connectivity-and-routing.md)
