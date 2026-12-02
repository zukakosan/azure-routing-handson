[目次](../Azure-Networking-Lab-Guide.md) | [全体設計と準備](./00-overview.md) | [参考資料](./08-references.md)

---

# 0. 全体設計と準備

同じ環境で、**ネットワークの構築 → 正常時の通信検証 → 障害の調査・復旧**を行います。

**所要時間: 約 4 時間 / リージョン: 東日本 / 日本語版 Azure portal を使用**

事前作業はありません。すべてのリソースを当日作成し、演習後に削除します。

## 0.1 演習全体の構成

ハブに Azure Firewall、2 つのスポークに Windows VM を配置します。スポーク同士は直接ピアリングせず、ファイアウォール経由で双方向の HTTP 通信（TCP/80）を確認します。

![最終構成の概要。両スポークの VM 間の HTTP 通信はハブの Azure Firewall を経由し、VNet 外の Bastion 開発者 SKU から両 VM を管理する。ファイアウォールのログは Log Analytics に送信する](files/final-topology.svg)

図のアイコンは [Microsoft の Azure 公式アイコン](https://learn.microsoft.com/azure/architecture/icons/)を使用しています。

- **管理接続:** Bastion 開発者 SKU（Microsoft 管理の共有サービス）から接続します。VM にパブリック IP は付けません。
- **通信経路:** UDR で相手スポーク宛てと外向きの通信をファイアウォールへ送り、両 VM の IIS の応答を確認します。
- **障害調査:** ファイアウォールのログと Network Watcher で、正常時との違いを調べます。

## 0.2 当日の流れ

| パート | 目安 |
|---|---:|
| 全体説明・開始前の確認 | 15 分 |
| 演習 1: 仮想ネットワーク・VM の作成 | 60 分 |
| 演習 2: ピアリング・IIS の設定 | 25 分 |
| 演習 3: ファイアウォールの規則・ログの設定 | 30 分 |
| 演習 4: ルーティングの設定 | 25 分 |
| 演習 5: 正常時の通信・経路の検証 | 25 分 |
| 演習 6: 障害の調査・復旧 | 35 分 |
| リソースの削除 | 10 分 |
| 予備 | 15 分 |
| **合計（休憩を除く）** | **240 分** |

> [!IMPORTANT]
>
> **ファイアウォールの作成だけ先行します。** 演習 1.2 の後に [演習 3.1](./03-deploy-azure-firewall.md#31-ファイアウォールとポリシーをデプロイする) の手順 1～3 を行い、演習 1.3 に戻ります。演習 2 終了後は、3.1 の手順 4 から再開します。同じファイアウォールは再作成しません。

各章の手順と確認項目に沿って進めます。入力値は画像ではなく本文・表を正とし、任意のパートは必要に応じて実施します。デプロイやログの反映待ちで、予定時間を超える場合があります。

## 0.3 開始前の確認

講師と次の内容を確認してから、演習 1 に進みます。

- 日本語版 Azure portal にサインインでき、割り当てられたサブスクリプションを選べる。
- 演習用リソースの作成権限があり、東日本で **標準パブリック IP 1 個・4 vCPU** の残り枠を確保できる（詳細は下の折りたたみを参照）。
- ブラウザーのポップアップと、Bastion への HTTPS/443 接続が許可されている。

権限やクォータが不足する場合は講師に確認し、解決するまで該当の作業は進めません。独断でリージョンや有料 Bastion に変更しないでください。VM のパスワードは各自で管理し、記録や画像に残しません。

<details>
<summary>権限・クォータなどの詳細（講師・管理者と確認）</summary>

| 対象 | 必要な条件 |
|---|---|
| 権限 | 専用 RG と配下リソースの作成・変更、診断設定の作成、ログの参照が可能。RG 作成や権限付与は必要に応じて講師・管理者が実施 |
| Network Watcher | 診断の実行権限が必要。専用 RG 外の共用インスタンスを使う場合は、その権限も確認 |
| リソース プロバイダー | `Microsoft.Network`、`Microsoft.Compute`、`Microsoft.OperationalInsights`、`Microsoft.Insights` が登録済み。未登録なら管理者が登録 |
| リージョン・SKU | 東日本で Azure Firewall 標準 SKU、Bastion 開発者 SKU、VM `Standard_D2s_v5`（または講師指定サイズ）を利用可能 |
| 利用環境 | 検証用サブスクリプションを使用し、必要なリソースが Azure Policy で禁止されていない |

**Public IP・vCPU の残り枠を確認する**

Azure portal 上部で「サブスクリプション」を検索し、演習用サブスクリプション →「使用量 + クォータ」を開きます。リージョン = **Japan East**、使用状況 = **すべてを表示**にして、**上限 − 現在の使用量**が下表を満たすか確認します。

| プロバイダー | 確認するクォータ | 1 人分の追加必要量 |
|---|---|---|
| Networking | `Public IP Addresses` と `Public IPv4 Addresses - Standard` | それぞれ 1 個以上 |
| Compute | リージョン全体の vCPU（`Total Regional vCPUs`） | 4 vCPU 以上 |
| Compute | `Standard DSv5 ファミリ vCPU` | 4 vCPU 以上 |

標準パブリック IP は Firewall 用の 1 個、VM は `Standard_D2s_v5`（2 vCPU）× 2 台を想定しています。同じサブスクリプションを複数人で使う場合は人数分を確保し、講師指定サイズの場合は該当ファミリと必要 vCPU 数で確認してください。

**Public IP:** プロバイダーを **Networking**、検索を `Public` にします。下図の 2 行について、それぞれ残り枠を確認します。

![東日本の使用量とクォータで、Networking の Public IP Addresses と標準 IPv4 パブリック IP の使用量・上限を確認](files/image-37.png)

**vCPU:** プロバイダーを **Compute**、検索を `Standard DSv5` にします。ファミリの残り枠を確認したら、検索条件を変えてリージョン全体の vCPU も確認します。**ファミリとリージョン合計の両方**に残り枠が必要です。

![東日本の使用量とクォータで、Compute の Standard DSv5 ファミリ vCPU の使用量・上限を確認](files/image-38.png)

画像のサブスクリプション名・使用量・上限は一例です。自分の値で判断し、不足する場合や確認できない場合は講師・管理者に相談してください。[クォータの表示方法（Microsoft Learn）](https://learn.microsoft.com/ja-jp/azure/quotas/view-quotas)

</details>

> [!WARNING]
>
> **演習後はリソースを削除します。** Bastion 開発者 SKU は無料ですが、Firewall、VM、ディスク、パブリック IP、ログなどは課金対象です。VM の停止だけでは課金は止まりません。[料金計算ツール](https://azure.microsoft.com/pricing/calculator/)

## 0.4 使用するリソース一覧

各自で専用のリソース グループ（RG）を作成します。名前の `xxx` は、他の受講者と重複しない **英小文字・数字の 1～5 文字**（例: `abc`、`a7`）に置き換え、全演習で統一します。

<details>
<summary>リソース名・構成と命名ルール</summary>

VM は仮想マシン、NSG はネットワーク セキュリティ グループ、UDR はユーザー定義ルートの略です。

| リソース | 名前 / 構成 |
|---|---|
| リソース グループ | `rg-aznet-lab-xxx` |
| 仮想ネットワーク | `vnet-hub-xxx`、`vnet-spoke1-xxx`、`vnet-spoke2-xxx` |
| サブネット | ハブ: `default`、`AzureFirewallSubnet` / 各スポーク: `snet-workload-xxx` |
| ピアリング | `hub-to-spoke1-xxx`、`spoke1-to-hub-xxx`、`hub-to-spoke2-xxx`、`spoke2-to-hub-xxx` |
| Azure Firewall / ポリシー | `afw-hub-xxx` / `afwp-hub-xxx`（どちらも標準） |
| ファイアウォール用パブリック IP | `pip-afw-hub-xxx`（標準・静的・IPv4） |
| VM | `vm-spoke1-xxx`、`vm-spoke2-xxx`（Windows Server 2025 Datacenter Azure Edition、GUI、x64 Gen2） |
| NSG | `nsg-spoke1-xxx`、`nsg-spoke2-xxx`（サブネットに関連付け、NIC には付けない） |
| Bastion | 各スポークで開発者 SKU を利用開始 |
| ルート テーブル | `rt-spoke1-xxx`、`rt-spoke2-xxx` |
| Log Analytics / 診断設定 | `law-aznet-lab-xxx` / `diag-afw-to-law-xxx` |

- `AzureFirewallSubnet`、既定の `default`、既定の規則グループ名は変更しません。NSG 内の規則名には `-xxx` を付けません。
- NIC（ネットワーク インターフェイス）やディスクなど、名前を指定できないリソースは自動生成名を使います。
- Network Watcher は通常、仮想ネットワーク作成時に自動で有効になります。既存の共用インスタンスは変更・削除しません。

</details>

## 0.5 IP アドレス計画

<details>
<summary>ネットワークのアドレス範囲と、記録する IP</summary>

すべて **東日本 / Japan East** に作成し、DNS は Azure 提供のまま使用します。

| 対象 | アドレス範囲 |
|---|---|
| ハブ仮想ネットワーク | `10.0.0.0/16` |
| ハブの `default`（未使用） | `10.0.0.0/24` |
| `AzureFirewallSubnet` | `10.0.1.0/26`（NSG・本演習の UDR は付けない） |
| スポーク 1 / ワークロード サブネット | `10.1.0.0/16` / `10.1.0.0/24` |
| スポーク 2 / ワークロード サブネット | `10.2.0.0/16` / `10.2.0.0/24` |

作成後に確認した IP を記録し、以降の手順やコマンドの例を実際の値に置き換えます。

| 表記 | 使用する値 |
|---|---|
| `<VM1_PRIVATE_IP>` / `<VM2_PRIVATE_IP>` | 各 VM の概要に表示されるプライベート IP |
| `<FW_PRIVATE_IP>` | ファイアウォールのプライベート IP。演習 3 で記録し、UDR に入力 |

VM の IP 割り当ては動的、Windows 内のネットワーク設定は DHCP のまま使用します。

</details>

---

[目次に戻る](../Azure-Networking-Lab-Guide.md) | [次のパート: 演習 1 - 仮想ネットワークの構築](./01-build-virtual-networks.md)
