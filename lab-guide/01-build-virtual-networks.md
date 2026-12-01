[目次](../Azure-Networking-Lab-Guide.md) | [全体設計と準備](./00-overview.md) | [参考資料](./09-references.md)

---

# Lab 1 - Build the virtual networks

## Objective

Hub と両 Spoke、Workload Subnet、VM を用意し、以後のすべての Lab で使う環境を作ります。

## Architecture / Current State

開始時は未作成、または Hub 側だけが事前デプロイ済みです。終了時は 3 VNet が存在し、**まだ相互接続されていません**。

## Estimated Time

35 分。Hub / Bastion が事前デプロイ済みの標準進行です。

## What you will learn

- RG、VNet、Subnet、NIC、VM の関係
- 非重複アドレス、専用 Subnet、Public IP のない VM
- Azure の NSG とゲスト OS Firewall は別の制御であること

## Step-by-step Azure Portal instructions

### 1.1 Resource Group を作成する

事前作成済みなら、対象 RG の Overview で Subscription / Region を確認し、作成はスキップします。

**権限の確認:** この作成操作は、Subscription スコープの RG 作成権限を持つ講師、または許可済みの受講者が行います。既存の Lab RG に対する Contributor だけを持つ受講者は、RG を再作成せず既存のものを使用してください。作成を拒否されたら、講師に RG の準備と対象 RG への権限付与を依頼します。

1. 上部検索 → `Resource groups / リソース グループ` → `Create`。
2. Subscription = 割り当て先、Resource group = `rg-aznet-lab-xx`、Region = `Japan East`。
3. 組織で必須のタグを追加し、Review + create → Create。

**理由:** 専用 RG にまとめると、操作対象と最後の削除範囲が明確になります。RG の Region は管理メタデータの場所であり、各リソースの Region も別途指定します。

### 1.2 Hub VNet と専用 Subnet を作成する

事前作成済みなら `vnet-hub` → Address space / Subnets を開き、以下の値と照合します。

1. 検索 → `Virtual networks / 仮想ネットワーク` → Create。
2. Basics で RG = 本 Lab、Name = `vnet-hub`、Region = 共通リージョン。
3. Security 等のタブで、この画面から Firewall / Bastion を自動追加しません。個別の手順で作ります。
4. IP addresses で既定の IPv4 address space を `10.0.0.0/16` に置き換えます。意図しない既定の address space を残さないでください。
5. 既定 Subnet を編集するか、未使用なら削除して、次を追加します。

| Subnet purpose | Subnet name | Starting address / Size |
|---|---|---|
| Azure Firewall | `AzureFirewallSubnet` | `10.0.0.0` / `/26` |
| Azure Bastion | `AzureBastionSubnet` | `10.0.1.0` / `/26` |

6. CIDR を直接入力する UI ならそれぞれ `10.0.0.0/26`、`10.0.1.0/26`。保存・作成します。
7. 作成後、両 Subnet の NSG と Route table が `None / なし` であることを確認します。

**理由:** Firewall / Bastion は専用名の Subnet を使用します。本 Lab はいずれも /26 とし、VM をこれらの Subnet に配置しません。[S4][S8]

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

Private subnet の切り替えが作成画面にない場合は、VNet 作成後に **各 VNet → Subnets → snet-workload → Default outbound access = Disabled** を保存してから VM を作成します。既存 VM がある環境でこの設定を変更した場合は Stop / Deallocate が必要になるため、VM 作成前にそろえてください。[S9]

**理由:** 重複したアドレス空間は Peering できません。Private subnet にして、後で Firewall を使う明示的な外向き経路を設定します。Lab 4 までは一般の Internet 通信ができなくても異常ではありません。

### 1.4 NSG を作成し、Subnet に関連付ける

1. 検索 → `Network security groups / ネットワーク セキュリティ グループ` → Create。
2. 本 Lab の RG / Region で `nsg-spoke1` を作成します。同様に `nsg-spoke2`。
3. 各 NSG → `Inbound security rules / 受信セキュリティ規則` → Add から以下を追加します。Source port はすべて `*`、Service は Custom、Protocol は表の値です。

| NSG | Priority | Name | Source type / Source | Destination type / Destination | Dest port | Protocol | Action |
|---|---:|---|---|---|---|---|---|
| spoke1 | 100 | `Allow-Bastion-RDP` | IP Addresses / `10.0.1.0/26` | IP Addresses / `10.1.1.0/24` | `3389` | TCP | Allow |
| spoke1 | 110 | `Allow-Spoke2-HTTP` | IP Addresses / `10.2.1.0/24` | IP Addresses / `10.1.1.0/24` | `80` | TCP | Allow |
| spoke1 | 120 | `Allow-NW-PortProbe` | IP Addresses / `168.63.129.16/32` | IP Addresses / `10.1.1.0/24` | `80` | TCP | Allow |
| spoke1 | 4000 | `Deny-Other-Inbound` | Any | Any | `*` | Any | Deny |
| spoke2 | 100 | `Allow-Bastion-RDP` | IP Addresses / `10.0.1.0/26` | IP Addresses / `10.2.1.0/24` | `3389` | TCP | Allow |
| spoke2 | 110 | `Allow-Spoke1-HTTP` | IP Addresses / `10.1.1.0/24` | IP Addresses / `10.2.1.0/24` | `80` | TCP | Allow |
| spoke2 | 120 | `Allow-NW-PortProbe` | IP Addresses / `168.63.129.16/32` | IP Addresses / `10.2.1.0/24` | `80` | TCP | Allow |
| spoke2 | 4000 | `Deny-Other-Inbound` | Any | Any | `*` | Any | Deny |

4. Outbound security rules は既定のままです。送信の一括 Deny は追加しません。
5. `nsg-spoke1` → `Subnets` → Associate → `vnet-spoke1` / `snet-workload` → OK。
6. `nsg-spoke2` → Subnets → Associate → `vnet-spoke2` / `snet-workload` → OK。
7. 各 VNet → Subnets を開き、関連付けられた NSG 名を再確認します。

**理由:** 数字の小さい Priority が先に評価されます。4000 の明示的 Deny より前に、管理・検証・診断に必要な通信だけを許可します。PortProbe は Network Watcher の Port scanner が利用する Azure プラットフォーム送信元向けです。NSG が許可しても、経路や宛先アプリケーションは別途必要です。[S7]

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

3. Review + create の構成概要で、VNet / Subnet / Public IP が正しいことを確認して作成します。
4. 完了後、VM → Overview で Running と Private IP を確認します。
5. VM → Networking（Network settings 等）→ 接続された **NIC 名**をクリック。
6. NIC → `IP configurations / IP 構成` → Primary の構成（通常 `ipconfig1`）を開きます。
7. Private IP allocation = Static、VM 1 は `10.1.1.4`、VM 2 は `10.2.1.4` とし Save。
8. 警告や再起動要求があれば完了を待ちます。VM 側の IP 表示を更新し、NIC 実名と IP を記録します。

**理由:** 固定したテスト先を使うと、正常時と障害時を同じ条件で比較できます。NIC にも NSG を追加すると Subnet と NIC 両方の許可が必要になるため、今回は Subnet のみに統一します。

この時点では Bastion 用 Peering がないため、Hub の Bastion から VM に入れません。IIS の構成は Lab 2 で行います。

### 1.6 Bastion を作成する（事前作成済みなら値の確認のみ）

1. `vnet-hub` → `Bastion`（Connect 配下など）→ **Configure manually / 手動で構成**。
2. Name = `bas-hub`、RG / Region = 本 Lab、Tier / SKU = **Basic**。
3. Virtual network = `vnet-hub`、Subnet = `AzureBastionSubnet`。
4. Public IP → Create new → `pip-bas-hub`、Standard / Static / IPv4。
5. その他は既定、Review + create → Create。完了後 Overview で構成を確認します。

**理由:** Bastion の公開 HTTPS 接続を使い、VM の RDP を Internet に直接公開せずに管理します。作成に約 10 分以上かかる場合があるため、標準進行では事前準備します。[S8]

## Checkpoint

- [ ] 3 VNet と 4 Subnet の CIDR が IP Plan と一致する。
- [ ] VM は Running。Private IP は `.4`、Public IP はない。
- [ ] NSG は正しい Workload Subnet に関連付けられ、NIC には未関連付け。
- [ ] Firewall / Bastion 専用 Subnet に Workload VM・NSG・本 Lab の Route Table がない。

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
