[目次](../Azure-Networking-Lab-Guide.md) | [全体設計と準備](./00-overview.md) | [参考資料](./09-references.md)

---

# Lab 1 - Build the virtual networks

## Objective

Hub と両 Spoke、Workload Subnet、VM を用意し、以後のすべての Lab で使う環境を作ります。

## Architecture / Current State

開始時は未作成、または Hub 側だけが事前デプロイ済みです。終了時は 3 VNet が存在し、**まだ相互接続されていません**。

## Estimated Time

35 分。Hub 側が事前デプロイ済みの標準進行です。Bastion Developer は各 Spoke で利用開始します。

## What you will learn

- RG、VNet、Subnet、NIC、VM の関係
- 非重複アドレス、専用 Subnet、Public IP のない VM
- Azure の NSG とゲスト OS Firewall は別の制御であること

## Step-by-step Azure Portal instructions

**進め方**

- `xx` は講師指定の受講者番号に置き換え、全 Lab で同じ専用 RG を使います。以降の「本 Lab」はこの RG を指します。
- 事前作成済みのリソースは、作り直さず設定値を照合します。既存の設定が表と異なる場合は、共有環境を変更する前に講師へ確認してください。
- Portal の日本語 / 英語やタブ構成が異なっても、以下の設定項目と値を照合します。既定値のまま作成せず、特に VNet / Subnet / Public IP / NSG を確認してください。

### 1.1 Resource Group を作成する

事前作成済みなら、対象 RG の Overview で Subscription / Region を確認し、作成はスキップします。

**権限の確認:** この作成操作は、Subscription スコープの RG 作成権限を持つ講師、または許可済みの受講者が行います。既存の Lab RG に対する Contributor だけを持つ受講者は、RG を再作成せず既存のものを使用してください。作成を拒否されたら、講師に RG の準備と対象 RG への権限付与を依頼します。

1. 上部検索 → `Resource groups / リソース グループ` → `Create`。
2. Subscription = 割り当て先、Resource group = `rg-aznet-lab-xx`、Region = **東日本 / Japan East**。以後のリソースも東日本に統一します。
3. 組織で必須のタグを追加し、Review + create → Create。

RG のタグは配下リソースに自動継承されません。組織指定の必須タグは、以後の作成画面の Tags にも入力します。VM とともに作成される NIC / Disk も、作成後にタグを確認してください。

**理由:** 専用 RG にまとめると、操作対象と最後の削除範囲が明確になります。RG の Region は管理メタデータの場所であり、各リソースの Region も別途指定します。

### 1.2 Hub VNet と Firewall 専用 Subnet を作成する

事前作成済みなら `vnet-hub` → Address space / Subnets を開き、以下の値と照合します。

1. 検索 → `Virtual networks / 仮想ネットワーク` → Create。
2. Basics で RG = 本 Lab、Name = `vnet-hub`、Region = 共通リージョン。
3. Security 等のタブで、この画面から Firewall / Bastion を自動追加しません。個別の手順で作ります。
4. IP addresses で既定の IPv4 address space を `10.0.0.0/16` に置き換えます。意図しない既定の address space を残さないでください。
5. 既定 Subnet を編集するか、未使用なら削除して、次を追加します。

| Subnet purpose | Subnet name | Starting address / Size |
|---|---|---|
| Azure Firewall | `AzureFirewallSubnet` | `10.0.0.0` / `/26` |

6. CIDR を直接入力する UI なら `10.0.0.0/26`。保存・作成します。Bastion Developer 用の `AzureBastionSubnet` は作成しません。
7. 作成後、AzureFirewallSubnet の NSG と Route table が `None / なし` であることを確認します。

**入力時の注意:** VNet の `/16` と Subnet の `/26` は別の入力値です。既定の `default` Subnet が専用 Subnet の範囲と重複する場合は、その未使用 Subnet を先に編集・削除します。事前作成済み環境の使用中 Subnet は削除しないでください。

**理由:** Azure Firewall は専用名の Subnet を使用します。本 Lab は /26 とし、VM を配置しません。Bastion Developer は共有基盤を使用するため、専用 Subnet は不要です。[S4][S8]

### 1.3 Spoke VNet と Workload Subnet を作成する

1. Virtual networks → Create を 2 回実行し、次の値を使います。
2. IP addresses で既定値を置き換え、各 VNet に Workload Subnet だけを作成します。

| 項目 | Spoke 1 | Spoke 2 |
|---|---|---|
| RG / Region | 本 Lab / 共通リージョン | 同左 |
| Name | `vnet-spoke1` | `vnet-spoke2` |
| IPv4 address space | `10.1.0.0/16` | `10.2.0.0/16` |
| Subnet purpose | Default | Default |
| Subnet name | `snet-workload` | `snet-workload` |
| Starting address / Size | `10.1.1.0` / `/24` | `10.2.1.0` / `/24` |
| Private subnet / Default outbound access | Private を有効、暗黙の outbound は無効 | 同左 |
| NAT Gateway / Service endpoints / Delegation | なし | なし |

各 VNet の Review + create で、アドレス空間と Subnet の両方を確認して作成します。既定の `default` Subnet を残さず、`snet-workload` が表の `/24` になっていることを確認してください。作成後は各 VNet → Subnets で実際の保存値を確認します。

Private subnet の切り替えが作成画面にない場合は、VNet 作成後に **各 VNet → Subnets → snet-workload → Default outbound access = Disabled** を保存してから VM を作成します。既存 VM がある環境でこの設定を変更した場合は Stop / Deallocate が必要になるため、VM 作成前にそろえてください。[S9]

**理由:** 重複したアドレス空間は Peering できません。Private subnet にして、後で Firewall を使う明示的な外向き経路を設定します。Lab 4 までは一般の Internet 通信ができなくても異常ではありません。

### 1.4 NSG を作成し、Subnet に関連付ける

1. 検索 → `Network security groups / ネットワーク セキュリティ グループ` → Create。
2. 本 Lab の RG / Region で `nsg-spoke1` を作成します。同様に `nsg-spoke2`。
3. 各 NSG → `Inbound security rules / 受信セキュリティ規則` → Add から以下を追加します。Source port はすべて `*`、Service は Custom、Protocol は表の値です。

| NSG | Priority | Name | Source type / Source | Destination type / Destination | Dest port | Protocol | Action |
|---|---:|---|---|---|---|---|---|
| spoke1 | 100 | `Allow-Bastion-RDP` | Service Tag / `VirtualNetwork` | IP Addresses / `10.1.1.4/32` | `3389` | TCP | Allow |
| spoke1 | 110 | `Allow-Spoke2-HTTP` | IP Addresses / `10.2.1.0/24` | IP Addresses / `10.1.1.0/24` | `80` | TCP | Allow |
| spoke1 | 120 | `Allow-NW-PortProbe` | IP Addresses / `168.63.129.16/32` | IP Addresses / `10.1.1.0/24` | `80` | TCP | Allow |
| spoke1 | 4000 | `Deny-Other-Inbound` | Any | Any | `*` | Any | Deny |
| spoke2 | 100 | `Allow-Bastion-RDP` | Service Tag / `VirtualNetwork` | IP Addresses / `10.2.1.4/32` | `3389` | TCP | Allow |
| spoke2 | 110 | `Allow-Spoke1-HTTP` | IP Addresses / `10.1.1.0/24` | IP Addresses / `10.2.1.0/24` | `80` | TCP | Allow |
| spoke2 | 120 | `Allow-NW-PortProbe` | IP Addresses / `168.63.129.16/32` | IP Addresses / `10.2.1.0/24` | `80` | TCP | Allow |
| spoke2 | 4000 | `Deny-Other-Inbound` | Any | Any | `*` | Any | Deny |

4. Outbound security rules は既定のままです。送信の一括 Deny は追加しません。
5. `nsg-spoke1` → `Subnets` → Associate → `vnet-spoke1` / `snet-workload` → OK。
6. `nsg-spoke2` → Subnets → Associate → `vnet-spoke2` / `snet-workload` → OK。
7. 各 VNet → Subnets を開き、関連付けられた NSG 名を再確認します。

**確認ポイント:** 表の `spoke1` / `spoke2` はそれぞれ `nsg-spoke1` / `nsg-spoke2` を指します。各規則を Add / Save した後、Inbound security rules の一覧に Priority / Action / Source / Destination port が反映されたことを確認します。既定の `AllowVNetInBound` 等は削除せず、上のカスタム規則を追加してください。

**理由:** 数字の小さい Priority が先に評価されます。4000 の明示的 Deny より前に、管理・検証・診断に必要な通信だけを許可します。PortProbe は Network Watcher の Port scanner が利用する Azure プラットフォーム送信元向けです。NSG が許可しても、経路や宛先アプリケーションは別途必要です。[S7]

**Developer の RDP 許可について:** Priority 100 の `VirtualNetwork → 対象 VM:TCP/3389` は、Microsoft Q&A の接続確認例を参考にした **本 Lab 用の設定**です。Developer だけに限定した送信元ではなく、Peering や UDR によりタグの対象範囲も変わります。参照した製品ドキュメントでは Developer の VM 側の固定送信元 CIDR を確認できないため、`168.63.129.16` を RDP の保証された送信元と決め打ちしません。講師は Lab 4 の UDR 設定後も含めて新規接続を事前確認してください。接続できない場合はエラーを保存して講師に確認し、Source = Any / Internet に広げません。Bastion 専用の最小権限構成を保証する例ではありません。[S8][S13]

### 1.5 テスト VM を 2 台作成する

1. 検索 → `Virtual machines / 仮想マシン` → Create → Azure virtual machine。
2. 次の値で VM 1 を作成します。続けて VM 2 を別の Portal タブから開始すると待ち時間を重ねられます。

| 項目 | VM 1 | VM 2 |
|---|---|---|
| RG / Region | 本 Lab / 共通リージョン | 同左 |
| Name | `vm-spoke1` | `vm-spoke2` |
| Availability options | No infrastructure redundancy required | 同左 |
| Image | Windows Server 2022 Datacenter、GUI あり、x64 Gen2 | 同左 |
| Security type | イメージ / サイズ対応の既定値。Trusted launch が表示されれば維持 | 同左 |
| Size | `Standard_D2s_v5` または講師指定 | 同左 |
| Administrator | `azurelab` / 自分で管理するパスワード | 同左 |
| Public inbound ports（選択可能な場合） | None | None |
| OS disk type | Standard SSD LRS | 同左 |
| Networking: VNet | `vnet-spoke1` | `vnet-spoke2` |
| Networking: Subnet | `snet-workload` | `snet-workload` |
| Public IP | **None** | **None** |
| NIC network security group | **None**（Subnet に NSG 設定済み） | 同左 |
| Load balancing | None | None |
| Management: VM Agent | 既定で有効。無効化しない | 同左 |

**イメージの選択:** 後続は Windows のデスクトップ画面と管理者 PowerShell を使用します。`Server Core` / `Core` と表示されるイメージは選ばず、Windows Server 2022 Datacenter の GUI ありのものを選択します。管理者パスワードは安全に保管し、手順書・記録表・スクリーンショットには残さないでください。

3. Review + create の構成概要で、既存の VNet / Subnet、Public IP = None、NIC の NSG = None を確認して作成します。意図しない新規 VNet / Public IP / NSG が含まれていたら Networking に戻して修正します。
4. 完了後、VM → Overview で Running と Private IP を確認します。
5. VM → Networking（Network settings 等）→ 接続された **NIC 名**をクリック。
6. NIC → `IP configurations / IP 構成` → Primary の構成（通常 `ipconfig1`）を開きます。
7. Private IP allocation = Static、VM 1 は `10.1.1.4`、VM 2 は `10.2.1.4` とし Save。
8. 警告や再起動要求があれば完了を待ちます。VM 側の IP 表示を更新し、NIC 実名と IP を記録します。

**IP 設定の注意:** Static にするのは Azure の NIC 設定です。Windows 内のネットワーク設定は DHCP のままにします。指定した `.4` が別の NIC に使用されている場合は、そのリソースを削除したり別 IP で先へ進んだりせず、RG / VNet / Subnet の選択と既存 NIC を講師と確認してください。

| 記録項目 | VM 1 | VM 2 |
|---|---|---|
| VM 名 | `vm-spoke1` | `vm-spoke2` |
| 接続された NIC 実名 | 記入: | 記入: |
| 保存後の Primary Private IP | `10.1.1.4` と照合 | `10.2.1.4` と照合 |
| Private IP allocation | Static と照合 | Static と照合 |
| Public IP / NIC の NSG | いずれも None と照合 | いずれも None と照合 |

**理由:** 固定したテスト先を使うと、正常時と障害時を同じ条件で比較できます。NIC にも NSG を追加すると Subnet と NIC 両方の許可が必要になるため、今回は Subnet のみに統一します。

各 VM は、同じ Spoke の Bastion Developer から管理します。管理接続のための Hub–Spoke Peering は不要です。IIS の構成は Lab 2 で行います。

### 1.6 各 Spoke で Bastion Developer を利用開始する

1. `vm-spoke1` → `Connect / 接続` → `Bastion` を開きます。VNet から開く場合は **`vnet-spoke1`** → Connect → Bastion とし、対象 VM = `vm-spoke1` を確認します。
2. **Developer / Free / 無料** の接続を選びます。専用 Subnet / Public IP の作成を要求する場合は進まず、SKU と対象 VNet を確認します。既定の `Deploy Bastion` は Standard を作る場合があるため、そのまま押しません。
3. RDP / TCP/3389、Authentication type = Username and password、Username = `azurelab`、Password = VM 作成時の値として Connect。Developer の画面で Port 等が表示されない場合、カスタムポート設定は不要です。
4. 初回の Connect で Developer が対象 VNet に自動作成される場合があります。接続が開き、Windows のデスクトップが表示されることを確認します。作成された Bastion の実名 / RG、SKU = Developer、関連付け先 = `vnet-spoke1` を記録します。
5. VM 1 の接続を切断し、同じ操作を `vm-spoke2` / **`vnet-spoke2`** に行います。接続切断は VM の停止・割り当て解除とは異なります。VM は Running のままにします。
6. 既存の Developer がある場合は同じ VNet のものを使用します。Hub に Bastion を追加したり、有料 SKU にアップグレードしたりしません。

**理由:** Developer は無料の共有基盤を使い、VM の Public IP や専用の AzureBastionSubnet を必要としません。Peering 先には接続できないため、各 Spoke で利用します。同時接続を前提とせず、各 VM を順番に操作します。Developer が表示されない場合は東日本・対象 VNet・既存 Bastion・Subscription の制約を講師と確認し、有料構成へ自動的に切り替えません。[S8]

## Checkpoint

- [ ] リージョンは東日本。3 VNet と 3 Subnet の CIDR が IP Plan と一致する。
- [ ] 両 Workload Subnet は Private / Default outbound access = Disabled。
- [ ] VM は Running。NIC の割り当ては Static で、Private IP はそれぞれ `10.1.1.4` / `10.2.1.4`、Public IP はない。
- [ ] NSG は正しい Workload Subnet に関連付けられ、NIC には未関連付け。
- [ ] AzureFirewallSubnet に Workload VM・NSG・本 Lab の Route Table がない。
- [ ] 各 Spoke の Developer から同じ VNet の VM に接続できる。Bastion 用の専用 Subnet / Public IP は作成していない。

## Expected Result

VM 2 台と非重複の 3 VNet が存在します。Spoke 間の疎通成功はまだ求めません。

## Key Concept

VNet は IP アドレス空間、Subnet はその区画です。**作成しただけでは、別 VNet との経路はできません。**

## Troubleshooting Tip

VM 作成失敗時は Deployment → Failed operation のエラーを確認します。Quota、SKU 不足、Policy による拒否を区別し、別 Region に一部だけ作り直さないでください。

## Optional Challenge

本章は追加作成なし。「Subnet の NSG と NIC の NSG を両方設定したら、どちらが通信を拒否できるか」を説明してください。

---

[前のパート: 0. 全体設計と準備](./00-overview.md) | [次のパート: Lab 2 - Configure Hub-Spoke peering](./02-configure-hub-spoke-peering.md)
