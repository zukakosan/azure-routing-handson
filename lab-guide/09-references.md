[目次](../Azure-Networking-Lab-Guide.md) | [全体設計と準備](./00-overview.md) | [参考資料](./09-references.md)

---

# 参考資料

以下は Microsoft の公式資料です。手順は引用コピーではなく、この Lab の IP Plan・Hub-Spoke・検証要件に合わせて再構成しています。

| ID | 公式資料 | 主に参照した内容 |
|---|---|---|
| S1 | [Virtual networks and virtual machines in Azure](https://learn.microsoft.com/azure/virtual-network/network-overview)、[Create a virtual network using the Azure portal](https://learn.microsoft.com/azure/virtual-network/quick-create-portal)、[Manage resource groups using the Azure portal](https://learn.microsoft.com/azure/azure-resource-manager/management/manage-resource-groups-portal) | VNet、Subnet、IP の基本と Portal / RG 作成 |
| S2 | [Create, change, or delete virtual network peering](https://learn.microsoft.com/azure/virtual-network/virtual-network-manage-peering) | 双方向リンク、Forwarded traffic、Gateway 関連 Option |
| S3 | [Hub-spoke network topology in Azure](https://learn.microsoft.com/azure/architecture/networking/architecture/hub-spoke)、[Virtual network peering overview](https://learn.microsoft.com/azure/virtual-network/virtual-network-peering-overview) | Hub-Spoke と Peering の非推移性 |
| S4 | [Tutorial: Deploy and configure Azure Firewall and policy using the Azure portal](https://learn.microsoft.com/azure/firewall/tutorial-firewall-deploy-portal-policy) | 専用 /26、Standard、Policy、Public IP、Virtual appliance、Rule |
| S5 | [Azure virtual network traffic routing](https://learn.microsoft.com/azure/virtual-network/virtual-networks-udr-overview)、[Create, change, or delete a route table](https://learn.microsoft.com/azure/virtual-network/manage-route-table) | System Route、UDR、Longest Prefix Match、関連付け |
| S6 | [Diagnose a virtual machine network routing problem using the Azure portal](https://learn.microsoft.com/azure/network-watcher/diagnose-vm-network-routing-problem) | Next hop、Effective Routes、経路の障害切り分け |
| S7 | [Connection troubleshoot overview](https://learn.microsoft.com/azure/network-watcher/connection-troubleshoot-overview)、[Troubleshoot outbound connections](https://learn.microsoft.com/azure/network-watcher/connection-troubleshoot-manage)、[Manage Network Watcher Agent](https://learn.microsoft.com/azure/network-watcher/network-watcher-agent-windows)、[Effective security rules overview](https://learn.microsoft.com/azure/network-watcher/effective-security-rules-overview)、[IP flow verify overview](https://learn.microsoft.com/azure/network-watcher/ip-flow-verify-overview)、[Network Watcher RBAC permissions](https://learn.microsoft.com/azure/network-watcher/rbac-permissions) | 診断条件、Agent、NSG、Port scanner、実行権限 |
| S8 | [Design architecture for Azure Bastion](https://learn.microsoft.com/azure/bastion/design-architecture)、[Deploy Azure Bastion using the Azure portal](https://learn.microsoft.com/azure/bastion/quickstart-host-portal)、[RDP connection using Azure Bastion](https://learn.microsoft.com/azure/bastion/bastion-connect-vm-rdp-windows)、[Copy and paste via Bastion](https://learn.microsoft.com/azure/bastion/bastion-vm-copy-paste) | Peering 接続、Basic 以上の専用 Subnet /26、手動構成、接続・貼り付け |
| S9 | [Run scripts in your Windows VM by using Run Command](https://learn.microsoft.com/azure/virtual-machines/windows/run-command)、[Default outbound access in Azure](https://learn.microsoft.com/azure/virtual-network/ip-services/default-outbound-access) | VM 管理通信、AzureCloud:443、暗黙の outbound に依存しない設計 |
| S10 | [Monitor Azure Firewall](https://learn.microsoft.com/azure/firewall/firewall-diagnostics)、[AZFWNetworkRule table](https://learn.microsoft.com/azure/azure-monitor/reference/tables/azfwnetworkrule) | Resource specific、初回ログ遅延、KQL 列名 |
| S11 | [Azure Firewall SNAT private IP address ranges](https://learn.microsoft.com/azure/firewall/snat-private-range)、[Azure Firewall rule processing](https://learn.microsoft.com/azure/firewall/rule-processing) | Private 宛ての SNAT、Stateful 制御、ルール評価 |
| S12 | [VM extensions and features for Windows](https://learn.microsoft.com/azure/virtual-machines/extensions/features-windows)、[Troubleshoot Windows VM activation](https://learn.microsoft.com/troubleshoot/azure/virtual-machines/windows/troubleshoot-activation-problems) | HostGAPlugin、VM Agent のプラットフォーム通信、Windows KMS の TCP/1688 |

**検証範囲:** 本書は上記の公式仕様・Portal 手順に基づく設計レビューと静的整合性確認を行ったガイドです。この成果物作成時に Azure 実環境でのデプロイ・疎通・所要時間の実測は実施していません。顧客開催前には、講師用ガイドのリハーサル項目を使用し、開催 Subscription・Region・組織 Policy・当日の Portal UI で end-to-end 確認を行ってください。

**レビューで確認した成立条件:** Hub–Spoke の Peering、RFC1918 宛て Network Rule の既定 SNAT、両方向 `/16` の UDR、管理用 `/0`、Subnet の NSG、IIS の待受を組み合わせる設計です。Firewall への送出設定と実際の到達は別々に確認します。Connection troubleshoot は現行の agentless 対応を踏まえて診断方式を固定し、ログは対象 Firewall と各再テストの UTC 時刻で絞ります。これらの静的な確認を、Azure 実環境での合格証明とは扱いません。

---

[前のパート: Cleanup](./08-cleanup.md) | [目次に戻る](../Azure-Networking-Lab-Guide.md)
