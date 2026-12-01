[目次](../Azure-Networking-Lab-Guide.md) | [全体設計と準備](./00-overview.md) | [参考資料](./09-references.md)

---

# 参考資料

S1～S12 は Microsoft の製品ドキュメントです。S13 は Microsoft Q&A のコミュニティ回答であり、製品仕様を保証する一次資料とは区別します。手順は引用コピーではなく、この演習の IP アドレス計画・ハブアンドスポーク・検証要件に合わせて再構成しています。

| ID | 公式資料 | 主に参照した内容 |
|---|---|---|
| S1 | [Azure の仮想ネットワークと仮想マシン](https://learn.microsoft.com/ja-jp/azure/virtual-network/network-overview)、[Azure portal で仮想ネットワークを作成する](https://learn.microsoft.com/ja-jp/azure/virtual-network/quick-create-portal)、[Azure portal でリソース グループを管理する](https://learn.microsoft.com/ja-jp/azure/azure-resource-manager/management/manage-resource-groups-portal) | 仮想ネットワーク、サブネット、IP の基本とポータル / RG 作成 |
| S2 | [仮想ネットワーク ピアリングの作成・変更・削除](https://learn.microsoft.com/ja-jp/azure/virtual-network/virtual-network-manage-peering) | 双方向リンク、転送されたトラフィック、ゲートウェイ関連設定項目 |
| S3 | [Azure のハブアンドスポーク構成](https://learn.microsoft.com/ja-jp/azure/architecture/networking/architecture/hub-spoke)、[仮想ネットワーク ピアリングの概要](https://learn.microsoft.com/ja-jp/azure/virtual-network/virtual-network-peering-overview) | ハブアンドスポークとピアリングの非推移性 |
| S4 | [Azure portal で Azure Firewall とポリシーをデプロイ・構成する](https://learn.microsoft.com/ja-jp/azure/firewall/tutorial-firewall-deploy-portal-policy) | 専用 /26、標準、ポリシー、パブリック IP、仮想アプライアンス、規則 |
| S5 | [Azure 仮想ネットワークのトラフィック ルーティング](https://learn.microsoft.com/ja-jp/azure/virtual-network/virtual-networks-udr-overview)、[ルート テーブルの作成・変更・削除](https://learn.microsoft.com/ja-jp/azure/virtual-network/manage-route-table) | システムルート、UDR、最長プレフィックス一致、関連付け |
| S6 | [仮想マシンのネットワーク ルーティング問題を診断する](https://learn.microsoft.com/ja-jp/azure/network-watcher/diagnose-vm-network-routing-problem) | 次ホップ、有効なルート、経路の障害切り分け |
| S7 | [接続のトラブルシューティングの概要](https://learn.microsoft.com/ja-jp/azure/network-watcher/connection-troubleshoot-overview)、[送信接続のトラブルシューティング](https://learn.microsoft.com/ja-jp/azure/network-watcher/connection-troubleshoot-manage)、[Network Watcher エージェントの管理](https://learn.microsoft.com/ja-jp/azure/network-watcher/network-watcher-agent-windows)、[有効なセキュリティ規則の概要](https://learn.microsoft.com/ja-jp/azure/network-watcher/effective-security-rules-overview)、[IP フローの確認の概要](https://learn.microsoft.com/ja-jp/azure/network-watcher/ip-flow-verify-overview)、[Network Watcher の RBAC 権限](https://learn.microsoft.com/ja-jp/azure/network-watcher/rbac-permissions) | 診断条件、エージェント、NSG、ポート スキャナー、実行権限 |
| S8 | [Bastion の SKU 比較](https://learn.microsoft.com/ja-jp/azure/bastion/bastion-sku-comparison)、[Azure Bastion の設計と構成](https://learn.microsoft.com/ja-jp/azure/bastion/design-architecture)、[Azure portal で Bastion の開発者 SKU をデプロイする](https://learn.microsoft.com/ja-jp/azure/bastion/quickstart-host-portal?tabs=developer)、[Bastion 接続でのコピーと貼り付け](https://learn.microsoft.com/ja-jp/azure/bastion/bastion-vm-copy-paste) | 東日本での開発者 SKU 提供、同じ仮想ネットワークのみ接続、接続数・無料枠・貼り付け |
| S9 | [実行コマンドを使用して Windows VM でスクリプトを実行する](https://learn.microsoft.com/ja-jp/azure/virtual-machines/windows/run-command)、[Azure の既定の送信アクセス](https://learn.microsoft.com/ja-jp/azure/virtual-network/ip-services/default-outbound-access) | VM 管理通信、AzureCloud:443、暗黙の送信に依存しない設計 |
| S10 | [Azure Firewall の監視](https://learn.microsoft.com/ja-jp/azure/firewall/firewall-diagnostics)、[AZFWNetworkRule テーブル](https://learn.microsoft.com/ja-jp/azure/azure-monitor/reference/tables/azfwnetworkrule) | リソース固有、初回ログ遅延、KQL 列名 |
| S11 | [Azure Firewall の SNAT プライベート IP アドレス範囲](https://learn.microsoft.com/ja-jp/azure/firewall/snat-private-range)、[Azure Firewall の規則の処理](https://learn.microsoft.com/ja-jp/azure/firewall/rule-processing) | プライベート宛ての SNAT、ステートフル制御、ルール評価 |
| S12 | [Windows VM の拡張機能](https://learn.microsoft.com/ja-jp/azure/virtual-machines/extensions/features-windows)、[Windows VM のライセンス認証のトラブルシューティング](https://learn.microsoft.com/ja-jp/troubleshoot/azure/virtual-machines/windows/troubleshoot-activation-problems) | HostGAPlugin、VM エージェントのプラットフォーム通信、Windows KMS の TCP/1688 |
| S13 | [Bastion 開発者 SKU の NSG 送信元制限に関する回答](https://learn.microsoft.com/answers/questions/6061815/azure-bastion-developer-nsg-source-restrictions-rd)（コミュニティ回答） | `VirtualNetwork → VM:TCP/3389` の接続確認例。開発者 SKU 専用の最小送信元や固定 IP を保証しない。各段階で実機確認が必要 |

**検証範囲:** 本書は上記の公式仕様・ポータル手順に基づく設計レビューと静的整合性確認を行ったガイドです。この成果物作成時に Azure 実環境でのデプロイ・疎通・所要時間の実測は実施していません。演習用リソースの事前作成は不要です。当日は各演習の確認項目と講師用ガイドの成立確認項目を使用し、開催サブスクリプション・リージョン・組織ポリシー・当日のポータル UI で一連の動作確認を行います。事前作成しないことと、実機での成功が保証されることは別です。

**レビューで確認した成立条件:** ハブ–スポークのピアリング、RFC1918 宛てネットワーク規則の既定 SNAT、両方向 `/16` の UDR、管理用 `/0`、サブネットの NSG、IIS の待受を組み合わせる設計です。ファイアウォールへの送出設定と実際の到達は別々に確認します。接続のトラブルシューティングは現行のエージェントレス対応を踏まえて診断方式を固定し、ログは対象ファイアウォールと各再テストの UTC 時刻で絞ります。これらの静的な確認を、Azure 実環境での合格証明とは扱いません。

**開発者 SKU 構成の要確認事項:** 各スポークの管理接続は、UDR 設定前・設定後・障害中・復旧後に新規接続で確認します。開発者 SKU の VM 側の固定送信元は参照製品資料で確認できていないため、NSG の例を公式保証の最小権限設定とは扱いません。管理接続が成立しない状態では次の演習に進みません。

---

[前のパート: リソースの削除](./08-cleanup.md) | [目次に戻る](../Azure-Networking-Lab-Guide.md)
