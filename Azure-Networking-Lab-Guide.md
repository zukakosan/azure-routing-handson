# Azure Networking ハンズオン Lab Guide

## Hub-Spoke を構築し、通信経路を観察し、障害から復旧する

対象: Azure Networking 初心者～中級者 / 操作の中心: Azure Portal  
標準時間: 240 分 / 4 時間（事前作成なし・全リソースを当日構築。発展問題は時間外）  
リージョン: 東日本（Japan East） / 管理接続: 各 Spoke の Azure Bastion Developer  
公式情報の確認日: 2026 年 12 月 1 日

> **このガイドの使い方**  
> Lab 1 で用意した同じ環境を Cleanup まで使用します。別のトラブルシューティング用環境は作りません。  
> RG、Hub、Spoke、VM、Firewall、ログ基盤はすべて当日作成します。待ち時間を重ねるため、Lab 1 で Hub を作った直後に Lab 3.1 の Firewall デプロイ要求だけを先行し、Lab 1 に戻ります。  
> 本書は受講者に配布できます。障害投入方法と解答は講師用の別資料で管理します。**Lab 6 の調査・復旧が終わるまで、講師用資料は開かないでください。** 公開リポジトリには解答も含まれるため、ブラインド演習では講師が受講者向けファイルだけを別途配布します。公開状態で解答へのアクセス自体を制限できるわけではありません。
>
> Portal の表示は言語・リージョン・更新で変わります。日本語名に加え、検索に使える英語名を併記します。メニューが見つからない場合はリソース内の検索を使い、[参考資料](./lab-guide/09-references.md) の Microsoft Learn の Portal 手順を優先してください。画面の位置ではなく、**対象リソース・設定項目・値**を照合します。

---

## チェック付き Pages 版

Pages 版では各番号付き操作と Checkpoint にチェックを付け、パート別・全体の進捗を確認できます。チェックは同じ端末・同じブラウザーに自動保存され、ページ移動や再読み込み後も復元されます。端末間の同期はなく、閲覧データを削除すると消えます。Azure の実際の設定・疎通結果を自動判定する機能ではありません。

Markdown が原本です。本文・所属見出しが変わった手順は新しいチェック項目になります。Pages の公開対象は受講者向け資料のみですが、公開リポジトリ内の講師用資料へのアクセスを制限するものではありません。

<details>
<summary>Pages 版の公開・ローカル確認（管理者向け）</summary>

- 初回はリポジトリの Settings → Pages → Build and deployment → Source を **GitHub Actions** にします。
- `main` への push でテスト・ビルド・公開します。初回設定後に必要なら Actions → Publish lab guide → Run workflow を実行します。
- ローカルは Node.js 22 以降で `npm ci` → `npm test` → `npm run build`。`python -m http.server 8000 --directory _site` を実行し、`http://localhost:8000` を開きます。
- 生成物は `_site`。講師用資料を含むリポジトリ全体を公開ディレクトリに指定しないでください。

</details>

# パート別ガイド

各パートは個別の Markdown ファイルに分かれています。最初に全体設計と準備を確認し、Lab 1 から順番に進めてください。各ファイルの冒頭から目次・全体設計・参考資料に移動でき、末尾から前後のパートへ進めます。

| パート | 内容 | 所要時間 |
|---|---|---:|
| [0. 全体設計と準備](./lab-guide/00-overview.md) | Architecture、Resource 一覧、IP Address Plan、当日の権限・割当枠確認 | 15 分 |
| [Lab 1 - Build the virtual networks](./lab-guide/01-build-virtual-networks.md) | RG、VNet、Subnet、NSG、VM、Bastion、Firewall デプロイ要求の先行 | 60 分 |
| [Lab 2 - Configure Hub-Spoke peering](./lab-guide/02-configure-hub-spoke-peering.md) | 双方向 Peering、IIS、非推移性の確認 | 25 分 |
| [Lab 3 - Deploy Azure Firewall](./lab-guide/03-deploy-azure-firewall.md) | Firewall の完了確認、Policy、Network Rule、診断ログ | 30 分 |
| [Lab 4 - Configure routing](./lab-guide/04-configure-routing.md) | UDR、Subnet 関連付け、診断方式の確認 | 25 分 |
| [Lab 5 - Validate connectivity and routing](./lab-guide/05-validate-connectivity-and-routing.md) | 双方向の通信・経路確認、baseline の記録 | 25 分 |
| [Lab 6 - Troubleshoot a connectivity failure](./lab-guide/06-troubleshoot-connectivity-failure.md) | 症状から証拠を集め、原因特定・修正・復旧確認 | 35 分 |
| [Optional Challenges](./lab-guide/07-optional-challenges.md) | NSG Failure と Routing Failure の比較、関連付けの影響 | 各 10～15 分・別枠 |
| [Cleanup](./lab-guide/08-cleanup.md) | 専用リソースの削除と結果確認 | 10 分 |
| [参考資料](./lab-guide/09-references.md) | Microsoft Learn の公式資料・検証範囲 | 随時参照 |

予備 15 分を含めて **240 分**です。[全体設計と準備](./lab-guide/00-overview.md) に当日の進行順を示します。事前デプロイは行わず、Bastion Developer も各 Spoke で受講者が利用を開始します。全項目を残して当日構築するため、従来の 3 時間ではなく 4 時間を計画値とし、Azure 側の待ち時間による超過も見込みます。

配布時は、この目次と [lab-guide フォルダー](./lab-guide/) をセットにしてください。講師用ガイドは別管理します。

## 参考資料

公式資料と検証範囲は、[参考資料パート](./lab-guide/09-references.md) にまとめています。
