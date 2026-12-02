[目次](../Azure-Networking-Lab-Guide.md) | [全体設計と準備](./00-overview.md) | [参考資料](./08-references.md)

---

# 参考資料

本文中の [S1]～[S12] に対応する Microsoft の公式ドキュメントです。操作中に迷ったときや、演習後の復習に参照します。手順と入力値は、本演習の構成に合わせた各章の本文・表に従います。

## 公式ドキュメント

| ID | 公式資料 | 主に参照した内容 |
|---|---|---|
| S1 | [Azure の仮想ネットワークと仮想マシン](https://learn.microsoft.com/ja-jp/azure/virtual-network/network-overview)、[Azure portal で仮想ネットワークを作成する](https://learn.microsoft.com/ja-jp/azure/virtual-network/quick-create-portal)、[Azure portal でリソース グループを管理する](https://learn.microsoft.com/ja-jp/azure/azure-resource-manager/management/manage-resource-groups-portal) | 仮想ネットワーク、サブネット、IP、RG の基本 |
| S2 | [仮想ネットワーク ピアリングの作成・変更・削除](https://learn.microsoft.com/ja-jp/azure/virtual-network/virtual-network-manage-peering) | 双方向リンク、転送されたトラフィック、ゲートウェイ関連設定項目 |
| S3 | [Azure のハブアンドスポーク構成](https://learn.microsoft.com/ja-jp/azure/architecture/networking/architecture/hub-spoke)、[仮想ネットワーク ピアリングの概要](https://learn.microsoft.com/ja-jp/azure/virtual-network/virtual-network-peering-overview) | ハブアンドスポークとピアリングの非推移性 |
| S4 | [Azure portal で Azure Firewall とポリシーをデプロイ・構成する](https://learn.microsoft.com/ja-jp/azure/firewall/tutorial-firewall-deploy-portal-policy) | 専用 /26、標準、ポリシー、パブリック IP、仮想アプライアンス、規則 |
| S5 | [Azure 仮想ネットワークのトラフィック ルーティング](https://learn.microsoft.com/ja-jp/azure/virtual-network/virtual-networks-udr-overview)、[ルート テーブルの作成・変更・削除](https://learn.microsoft.com/ja-jp/azure/virtual-network/manage-route-table) | システム ルート、UDR、最長プレフィックス一致、関連付け |
| S6 | [仮想マシンのネットワーク ルーティング問題を診断する](https://learn.microsoft.com/ja-jp/azure/network-watcher/diagnose-vm-network-routing-problem) | ネクスト ホップ、有効なルート、経路の障害切り分け |
| S7 | [接続のトラブルシューティングの概要](https://learn.microsoft.com/ja-jp/azure/network-watcher/connection-troubleshoot-overview)、[送信接続のトラブルシューティング](https://learn.microsoft.com/ja-jp/azure/network-watcher/connection-troubleshoot-manage)、[Network Watcher エージェントの管理](https://learn.microsoft.com/ja-jp/azure/network-watcher/network-watcher-agent-windows)、[有効なセキュリティ規則の概要](https://learn.microsoft.com/ja-jp/azure/network-watcher/effective-security-rules-overview)、[IP フローの確認の概要](https://learn.microsoft.com/ja-jp/azure/network-watcher/ip-flow-verify-overview)、[Network Watcher の RBAC 権限](https://learn.microsoft.com/ja-jp/azure/network-watcher/rbac-permissions) | 診断条件、エージェント、NSG、ポート スキャナー、実行権限 |
| S8 | [Bastion の SKU 比較](https://learn.microsoft.com/ja-jp/azure/bastion/bastion-sku-comparison)、[Azure Bastion の設計と構成](https://learn.microsoft.com/ja-jp/azure/bastion/design-architecture)、[Azure portal で Bastion の開発者 SKU をデプロイする](https://learn.microsoft.com/ja-jp/azure/bastion/quickstart-host-portal?tabs=developer)、[Bastion 接続でのコピーと貼り付け](https://learn.microsoft.com/ja-jp/azure/bastion/bastion-vm-copy-paste) | 東日本での開発者 SKU 提供、同じ仮想ネットワークのみ接続、接続数・無料枠・貼り付け |
| S9 | [実行コマンドを使用して Windows VM でスクリプトを実行する](https://learn.microsoft.com/ja-jp/azure/virtual-machines/windows/run-command)、[Azure の既定の送信アクセス](https://learn.microsoft.com/ja-jp/azure/virtual-network/ip-services/default-outbound-access) | VM 管理通信、AzureCloud:443、暗黙の送信に依存しない設計 |
| S10 | [Azure Firewall の監視](https://learn.microsoft.com/ja-jp/azure/firewall/firewall-diagnostics)、[AZFWNetworkRule テーブル](https://learn.microsoft.com/ja-jp/azure/azure-monitor/reference/tables/azfwnetworkrule) | リソース固有、初回ログ遅延、KQL 列名 |
| S11 | [Azure Firewall の SNAT プライベート IP アドレス範囲](https://learn.microsoft.com/ja-jp/azure/firewall/snat-private-range)、[Azure Firewall の規則の処理](https://learn.microsoft.com/ja-jp/azure/firewall/rule-processing) | プライベート宛ての SNAT、ステートフル制御、規則の評価 |
| S12 | [Windows VM の拡張機能](https://learn.microsoft.com/ja-jp/azure/virtual-machines/extensions/features-windows)、[Windows VM のライセンス認証のトラブルシューティング](https://learn.microsoft.com/ja-jp/troubleshoot/azure/virtual-machines/windows/troubleshoot-activation-problems) | HostGAPlugin、VM エージェントのプラットフォーム通信、Windows KMS の TCP/1688 |

## 利用時の注意

- **環境による違い:** Azure portal の表示、利用可能な SKU、権限、クォータ、組織ポリシーは環境によって異なります。手順どおりに進められない場合は、独断で構成を変えず講師に確認します。
- **完了の判断:** 設定の保存だけでなく、各章の確認項目と通信テストの結果で判断します。所要時間は目安であり、デプロイやログの反映待ちで延びる場合があります。
- **管理接続:** 各スポークの Bastion 開発者 SKU を使います。UDR の設定前後は新規接続で確認し、障害調査・復旧後も接続できることを確認します。接続できない状態では次の演習に進みません。

<details>
<summary>補足：演習用構成の前提</summary>

ハブとスポークのピアリング、両方向の `/16` の UDR、管理通信用の `0.0.0.0/0`、ファイアウォールと NSG の許可規則、IIS の待ち受けを組み合わせています。プライベート IP 間の通信では既定の SNAT 設定を使います。

NSG は既定の仮想ネットワーク内通信許可を利用し、管理通信には広い範囲の `AzureCloud` を使います。演習向けに簡略化した構成であり、本番環境の最小権限設計を示すものではありません。

診断ツールの結果、実際の HTTP 応答、ファイアウォールのログは別々に確認します。ログは対象の通信とテスト開始時刻を照合し、診断ツールのエラーを通信障害と取り違えないようにします。

</details>

---

[前のパート: リソースの削除](./07-cleanup.md) | [目次に戻る](../Azure-Networking-Lab-Guide.md)
