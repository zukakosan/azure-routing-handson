[目次](../Azure-Networking-Lab-Guide.md) | [全体設計と準備](./00-overview.md) | [参考資料](./09-references.md)

---

# Lab 1 - Build the virtual networks

## Objective

Hub と両 Spoke、Workload Subnet、VM を用意し、以後のすべての Lab で使う環境を作ります。

## Architecture / Current State

開始時に本 Lab のリソースはありません。RG から当日作成します。終了時は 3 VNet が存在し、**まだ相互接続されていません**。Hub 作成後に Firewall のデプロイ要求だけを先行しますが、UDR はまだありません。

## Estimated Time

60 分。RG / Hub から作成し、Firewall のデプロイ要求を先行する操作を含みます。Bastion Developer は各 Spoke で利用開始します。Firewall の完了確認とルール設定は Lab 3 です。

## What you will learn

- RG、VNet、Subnet、NIC、VM の関係
- 非重複アドレス、専用 Subnet、Public IP のない VM
- Azure の NSG とゲスト OS Firewall は別の制御であること

## Step-by-step Azure Portal instructions

**進め方**

- `xxx` は、講師・他の受講者と重複しない任意の識別子（英小文字・数字の 1～5 文字）に置き換えます。番号に限定せず、全 Lab のリソース名・子設定名で同じ `-xxx` を使います。詳細と例外は [命名ルール](./00-overview.md#02-使用する-resource-一覧) を参照してください。以降の「本 Lab」は、この識別子で作成する専用 RG を指します。
- 本 Lab のリソースはすべて当日作成します。開始時に同名の RG 等が見つかった場合は、他の環境を上書き・削除せず、講師と Subscription / 識別子を確認してください。
- Portal の日本語 / 英語やタブ構成が異なっても、以下の設定項目と値を照合します。既定値のまま作成せず、特に VNet / Subnet / Public IP / NSG を確認してください。

### 1.1 Resource Group を作成する

**権限の確認:** この作成操作は、Subscription スコープの RG 作成権限を持つ受講者が行います。RG スコープの Contributor だけでは新しい RG は作成できません。受講者に作成権限がない場合は、この手順を当日、講師・管理者が行い、作成した RG への必要権限を付与してから受講者が続けます。権限が反映されないまま次へ進まないでください。

1. 上部検索 → `Resource groups / リソース グループ` → `Create`。
2. Subscription = 割り当て先、Resource group = `rg-aznet-lab-xxx`、Region = **東日本 / Japan East**。以後のリソースも東日本に統一します。
3. 組織で必須のタグを追加し、Review + create → Create。

RG のタグは配下リソースに自動継承されません。組織指定の必須タグは、以後の作成画面の Tags にも入力します。VM とともに作成される NIC / Disk も、作成後にタグを確認してください。

**理由:** 専用 RG にまとめると、操作対象と最後の削除範囲が明確になります。RG の Region は管理メタデータの場所であり、各リソースの Region も別途指定します。

### 1.2 Hub VNet と Firewall 専用 Subnet を作成する

1. 検索 → `Virtual networks / 仮想ネットワーク` → Create。
2. Basics で RG = 本 Lab、Name = `vnet-hub-xxx`、Region = 共通リージョン。
3. Security 等のタブでは Firewall / Bastion の自動デプロイを無効にします。
4. IP addresses で IPv4 address space = `10.0.0.0/16` を確認します。既定値が同じなら変更不要です。異なる場合はこの値に合わせ、意図しない別の address space は残しません。
5. 既定の **`default` Subnet は削除せず `10.0.0.0/24` で残し**、`Add a subnet / サブネットの追加` から **別の Subnet として** `AzureFirewallSubnet` を追加します。最終的に次の 2 行になるよう確認します。

| Subnet purpose | Subnet name | Starting address / Size |
|---|---|---|
| Default | `default` | `10.0.0.0` / `/24` |
| Azure Firewall | `AzureFirewallSubnet` | `10.0.1.0` / `/26` |

6. CIDR を直接入力する UI なら追加する Firewall Subnet は `10.0.1.0/26`。Add / Save で Subnet を確定し、Review + create → Create で VNet を作成します。
7. 作成後、VNet → Subnets に上の 2 行があることと、両 Subnet の NSG / Route table が `None / なし` であることを確認します。`default` は本 Lab では未使用のままとし、VM を置きません。
![alt text](files/image-1.png)
![alt text](files/image-2.png)
**入力時の注意:** VNet の `/16` と各 Subnet の CIDR は別の入力値です。`10.0.0.0/24` と `10.0.1.0/26` は重複しません。Firewall Subnet を `10.0.0.0/26` にすると `default` と重複するため、この値は使わないでください。Portal の既定範囲が表と異なる場合は、作成画面で表の範囲に合わせます。

**理由:** Azure Firewall は専用名の Subnet を使用します。本 Lab では /26 とします。[S4]

**ここで Firewall のデプロイ要求だけを先行します。**

1. Hub のデプロイ成功を確認したら、別の Portal タブで [Lab 3.1](./03-deploy-azure-firewall.md#31-firewall-と-policy-をデプロイする) を開き、**手順 1～3**で `afw-hub-xxx` / `afwp-hub-xxx` / `pip-afw-hub-xxx` の作成要求を送信します。
2. 通知または Deployment に要求が表示されたら、完了待ちはせず、この章の **1.3** に戻ります。検証エラーで要求できなかった場合は、そのエラーを先に解決します。
3. 作成要求済みであることを記録します。同じ Firewall をもう一度作成しないでください。完了確認・IP 記録は Lab 3.1 の手順 4 以降で行います。

**理由:** Firewall はこの時点で存在する Hub / AzureFirewallSubnet だけでデプロイを始められます。待ち時間に独立した Spoke / NSG / VM の構築を進めても、後続の非推移性の確認には影響しません。ルール設定・UDR はまだ行いません。

### 1.3 Spoke VNet と Workload Subnet を作成する

1. Virtual networks → Create を 2 回実行し、次の値を使います。
2. IP addresses で既定値を置き換え、各 VNet に Workload Subnet だけを作成します。

| 項目 | Spoke 1 | Spoke 2 |
|---|---|---|
| RG / Region | 本 Lab / 共通リージョン | 同左 |
| Name | `vnet-spoke1-xxx` | `vnet-spoke2-xxx` |
| IPv4 address space | `10.1.0.0/16` | `10.2.0.0/16` |
| Subnet purpose | Default | Default |
| Subnet name | `snet-workload-xxx` | `snet-workload-xxx` |
| Starting address / Size | `10.1.1.0` / `/24` | `10.2.1.0` / `/24` |
| Private subnet / Default outbound access | Private を有効、暗黙の outbound は無効 | 同左 |
| NAT Gateway / Service endpoints / Delegation | なし | なし |

各 VNet の Review + create で、アドレス空間と Subnet の両方を確認して作成します。**Spoke では**既定の `default` を編集して `snet-workload-xxx` に名前と範囲を変更し、Workload Subnet だけを残します。Hub の未使用 `default` を残す手順とは区別してください。`snet-workload-xxx` が表の `/24` になっていることを確認し、作成後は各 VNet → Subnets で実際の保存値を確認します。

Private subnet の切り替えが作成画面にない場合は、VNet 作成後に **各 VNet → Subnets → snet-workload-xxx → Default outbound access = Disabled** を保存してから VM を作成します。既存 VM がある環境でこの設定を変更した場合は Stop / Deallocate が必要になるため、VM 作成前にそろえてください。[S9]

**理由:** 重複したアドレス空間は Peering できません。Private subnet にして、後で Firewall を使う明示的な外向き経路を設定します。Lab 4 までは一般の Internet 通信ができなくても異常ではありません。

### 1.4 NSG を作成し、Subnet に関連付ける

1. 検索 → `Network security groups / ネットワーク セキュリティ グループ` → Create。
2. 本 Lab の RG / Region で `nsg-spoke1-xxx` を作成します。同様に `nsg-spoke2-xxx`。
3. 各 NSG → `Inbound security rules / 受信セキュリティ規則` → Add から以下を追加します。Source port はすべて `*`、Service は Custom、Protocol は表の値です。

| NSG | Priority | Name | Source type / Source | Destination type / Destination | Dest port | Protocol | Action |
|---|---:|---|---|---|---|---|---|
| spoke1 | 100 | `Allow-Bastion-RDP-xxx` | Service Tag / `VirtualNetwork` | IP Addresses / `10.1.1.4/32` | `3389` | TCP | Allow |
| spoke1 | 110 | `Allow-Spoke2-HTTP-xxx` | IP Addresses / `10.2.1.0/24` | IP Addresses / `10.1.1.0/24` | `80` | TCP | Allow |
| spoke1 | 120 | `Allow-NW-PortProbe-xxx` | IP Addresses / `168.63.129.16/32` | IP Addresses / `10.1.1.0/24` | `80` | TCP | Allow |
| spoke1 | 4000 | `Deny-Other-Inbound-xxx` | Any | Any | `*` | Any | Deny |
| spoke2 | 100 | `Allow-Bastion-RDP-xxx` | Service Tag / `VirtualNetwork` | IP Addresses / `10.2.1.4/32` | `3389` | TCP | Allow |
| spoke2 | 110 | `Allow-Spoke1-HTTP-xxx` | IP Addresses / `10.1.1.0/24` | IP Addresses / `10.2.1.0/24` | `80` | TCP | Allow |
| spoke2 | 120 | `Allow-NW-PortProbe-xxx` | IP Addresses / `168.63.129.16/32` | IP Addresses / `10.2.1.0/24` | `80` | TCP | Allow |
| spoke2 | 4000 | `Deny-Other-Inbound-xxx` | Any | Any | `*` | Any | Deny |

4. Outbound security rules は既定のままです。送信の一括 Deny は追加しません。
5. `nsg-spoke1-xxx` → `Subnets` → Associate → `vnet-spoke1-xxx` / `snet-workload-xxx` → OK。
6. `nsg-spoke2-xxx` → Subnets → Associate → `vnet-spoke2-xxx` / `snet-workload-xxx` → OK。
7. 各 VNet → Subnets を開き、関連付けられた NSG 名を再確認します。

**確認ポイント:** 表の `spoke1` / `spoke2` はそれぞれ `nsg-spoke1-xxx` / `nsg-spoke2-xxx` を指します。各規則を Add / Save した後、Inbound security rules の一覧に Priority / Action / Source / Destination port が反映されたことを確認します。既定の `AllowVNetInBound` 等は削除せず、上のカスタム規則を追加してください。

**理由:** 数字の小さい Priority が先に評価されます。4000 の明示的 Deny より前に、管理・検証・診断に必要な通信だけを許可します。PortProbe は Network Watcher の Port scanner が利用する Azure プラットフォーム送信元向けです。NSG が許可しても、経路や宛先アプリケーションは別途必要です。[S7]

**Developer の RDP 許可について:** Priority 100 の `VirtualNetwork → 対象 VM:TCP/3389` は、Microsoft Q&A の接続確認例を参考にした **本 Lab 用の設定**です。Developer だけに限定した送信元ではなく、Peering や UDR によりタグの対象範囲も変わります。参照した製品ドキュメントでは Developer の VM 側の固定送信元 CIDR を確認できないため、`168.63.129.16` を RDP の保証された送信元と決め打ちしません。当日は Lab 4 の UDR 設定後も含め、新規接続を確認してから先へ進みます。接続できない場合はエラーを保存して講師に確認し、Source = Any / Internet に広げません。Bastion 専用の最小権限構成を保証する例ではありません。[S8][S13]

### 1.5 テスト VM を 2 台作成する

1. 検索 → `Virtual machines / 仮想マシン` → Create → Azure virtual machine。
2. 次の値で VM 1 を作成します。続けて VM 2 を別の Portal タブから開始すると待ち時間を重ねられます。

| 項目 | VM 1 | VM 2 |
|---|---|---|
| RG / Region | 本 Lab / 共通リージョン | 同左 |
| Name | `vm-spoke1-xxx` | `vm-spoke2-xxx` |
| Availability options | No infrastructure redundancy required | 同左 |
| Image | Windows Server 2022 Datacenter、GUI あり、x64 Gen2 | 同左 |
| Security type | イメージ / サイズ対応の既定値。Trusted launch が表示されれば維持 | 同左 |
| Size | `Standard_D2s_v5` または講師指定 | 同左 |
| Administrator | `azurelab` / 自分で管理するパスワード | 同左 |
| Public inbound ports（選択可能な場合） | None | None |
| OS disk type | Standard SSD LRS | 同左 |
| Networking: VNet | `vnet-spoke1-xxx` | `vnet-spoke2-xxx` |
| Networking: Subnet | `snet-workload-xxx` | `snet-workload-xxx` |
| Public IP | **None** | **None** |
| NIC network security group | **None**（Subnet に NSG 設定済み） | 同左 |
| Load balancing | None | None |
| Management: VM Agent | 既定で有効。無効化しない | 同左 |

**イメージの選択:** 後続は Windows のデスクトップ画面と管理者 PowerShell を使用します。`Server Core` / `Core` と表示されるイメージは選ばず、Windows Server 2022 Datacenter の GUI ありのものを選択します。管理者パスワードは安全に保管し、手順書・記録表・スクリーンショットには残さないでください。

**自動作成される名前:** NIC / OS Disk は、作成画面で名前を指定できる場合に末尾へ同じ識別子を付けます（例: `nic-spoke1-xxx` / `disk-spoke1-os-xxx`）。指定できない場合は自動生成名のままにし、作成後に実名を記録します。

3. Review + create の構成概要で、既存の VNet / Subnet、Public IP = None、NIC の NSG = None を確認して作成します。意図しない新規 VNet / Public IP / NSG が含まれていたら Networking に戻して修正します。
4. 完了後、VM → Overview で Running と Private IP を確認します。
5. VM → Networking（Network settings 等）→ 接続された **NIC 名**をクリック。
6. NIC → `IP configurations / IP 構成` → Primary の構成（通常 `ipconfig1`）を開きます。
7. Private IP allocation = Static、VM 1 は `10.1.1.4`、VM 2 は `10.2.1.4` とし Save。
8. 警告や再起動要求があれば完了を待ちます。VM 側の IP 表示を更新し、NIC 実名と IP を記録します。

**IP 設定の注意:** Static にするのは Azure の NIC 設定です。Windows 内のネットワーク設定は DHCP のままにします。指定した `.4` が別の NIC に使用されている場合は、そのリソースを削除したり別 IP で先へ進んだりせず、RG / VNet / Subnet の選択と既存 NIC を講師と確認してください。

| 記録項目 | VM 1 | VM 2 |
|---|---|---|
| VM 名 | `vm-spoke1-xxx` | `vm-spoke2-xxx` |
| 接続された NIC 実名 | 記入: | 記入: |
| 保存後の Primary Private IP | `10.1.1.4` と照合 | `10.2.1.4` と照合 |
| Private IP allocation | Static と照合 | Static と照合 |
| Public IP / NIC の NSG | いずれも None と照合 | いずれも None と照合 |

**理由:** 固定したテスト先を使うと、正常時と障害時を同じ条件で比較できます。NIC にも NSG を追加すると Subnet と NIC 両方の許可が必要になるため、今回は Subnet のみに統一します。

各 VM は、同じ Spoke の Bastion Developer から管理します。IIS の構成は Lab 2 で行います。

### 1.6 各 Spoke で Bastion Developer を利用開始する

1. `vm-spoke1-xxx` → `Connect / 接続` → `Bastion` を開きます。VNet から開く場合は **`vnet-spoke1-xxx`** → Connect → Bastion とし、対象 VM = `vm-spoke1-xxx` を確認します。
2. **Developer / Free / 無料** の接続を選びます。既定の `Deploy Bastion` は有料の Standard を作る場合があるため、そのまま押しません。
3. RDP / TCP/3389（表示される場合）、Authentication type = Username and password、Username = `azurelab`、Password = VM 作成時の値として Connect。
4. 初回の Connect で Developer が対象 VNet に自動作成される場合があります。接続が開き、Windows のデスクトップが表示されることを確認します。作成された Bastion の実名 / RG、SKU = Developer、関連付け先 = `vnet-spoke1-xxx` を記録します。
5. VM 1 の接続を切断し、同じ操作を `vm-spoke2-xxx` / **`vnet-spoke2-xxx`** に行います。接続切断は VM の停止・割り当て解除とは異なります。VM は Running のままにします。
6. 再接続時は同じ VNet の Developer を使用します。

**理由:** Developer は無料の共有基盤を使い、同じ VNet の VM に接続します。各 Spoke で利用し、VM を 1 台ずつ操作します。Developer が表示されない場合は東日本・対象 VNet・Subscription の制約を講師と確認します。[S8]

## Checkpoint

- [ ] リージョンは東日本。3 VNet と 4 Subnet（Hub の default / AzureFirewallSubnet、両 Spoke の Workload）の CIDR が IP Plan と一致する。
- [ ] 両 Workload Subnet は Private / Default outbound access = Disabled。
- [ ] VM は Running。NIC の割り当ては Static で、Private IP はそれぞれ `10.1.1.4` / `10.2.1.4`、Public IP はない。
- [ ] NSG は正しい Workload Subnet に関連付けられ、NIC には未関連付け。
- [ ] AzureFirewallSubnet に Workload VM・NSG・本 Lab の Route Table がない。
- [ ] 各 Spoke の Developer から同じ VNet の VM に接続できる。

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
