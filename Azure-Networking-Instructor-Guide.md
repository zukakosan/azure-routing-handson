# Azure Networking ハンズオン: 講師用ガイド

> **受講者に事前配布しないでください。**  
> 本資料には Lab 6 の障害投入方法と解答があります。受講者には [Lab Guide の目次](./Azure-Networking-Lab-Guide.md) と [パート別ガイドのフォルダー](./lab-guide/) を配布し、このファイルを同じ共有フォルダーに公開しないでください。

このリポジトリ自体は公開されているため、ここにある解答をアクセス制御で隠すことはできません。ブラインド演習では受講者向けファイルのみを配布し、Lab 6 の復旧まで解答を開かない運用を説明してください。機密の試験問題として利用することは想定しません。

## 1. 実施方式と当日構築の 4 時間枠

標準時間は説明・開始確認 15 + Lab 1～6 の 60 / 25 / 30 / 25 / 25 / 35 + Cleanup 10 + 予備 15 = **240 分**です。Optional Challenges と休憩は別枠です。

**事前作成は行いません。** RG / Hub / Firewall / ログ基盤も含め、受講者の演習用リソースはすべて当日作成します。全リソースは **東日本 / Japan East**、Bastion は **各 Spoke の Developer** に統一します。4 時間は実測前の計画値であり、Azure 側の待ち時間や権限・quota の是正で超過する場合があります。内容を削って 3 時間以内と約束しません。

### 当日の開始確認と講師・管理者の担当

| 対象 | 当日に確認・対応する内容 |
|---|---|
| Subscription / RBAC | 利用可能な Subscription とアカウント、当日作成する専用 RG の変更権限、ログ参照権限を確認。不足に対応できる管理者を明確化 |
| RG の新規作成 | Lab 1.1 で作成。受講者に RG 作成権限がなければ講師・管理者が当日作成し、その RG の必要権限を付与 |
| Provider / Policy / quota | Microsoft.Network / Compute / OperationalInsights / Insights の登録、必須タグ、Public IP 制約、VM 拡張制約、計 4 vCPU と Firewall 用 Public IP 1 個の残り枠を確認 |
| リージョン / SKU | 東日本の Firewall Standard / Bastion Developer / Windows 対応 VM の利用可否を確認。利用不可なら進行を止め、無断で別リージョン・有料 SKU に変更しない |
| Network Watcher | VNet 作成に伴う自動作成・有効化を確認。無効なら管理者が当日有効化し、必要な診断権限を付与。既存の共用インスタンスを無断で変更・削除しない |
| 費用・終了責任 | 当日の利用時間と人数で見積もり、削除責任者・期限を確認 |

RG 作成や Provider 登録等の必要権限は、事前デプロイを省いても必要です。権限反映・quota 引き上げ・組織 Policy の調整は 15 分の開始確認枠で必ず完了するとは限りません。不足した状態で受講者を後続 Lab へ進めません。

作成の Portal 入力値はすべて受講者ガイドにあります。Lab 1.2 の Hub 作成成功後、別タブで **Lab 3.1 の手順 1～3 だけ**を実行し、Firewall / 空の Policy / Public IP の作成要求を先行します。要求受け付け後は Lab 1.3 に戻り、Spoke / NSG / VM の構築と待ち時間を重ねます。Lab 3 で手順 4 から再開し、同じ Firewall を二重作成しません。

### Network Watcher が専用 RG の外にある場合の診断権限

専用 Lab RG の Contributor だけでは、`NetworkWatcherRG` にある Network Watcher の診断アクションは許可されません。VM / NIC の権限と、Network Watcher に対する権限を分けて確認してください。

共用 Network Watcher では、そのリソースをスコープにした必要最小限のカスタムロール等を管理者が設定します。専用の演習 Subscription で組織方針が許せば対象リソースへの組み込み Network Contributor も候補ですが、共用リソースの変更・削除まで許可しないよう注意します。Subscription 全体の Contributor を便宜的に付けません。

本 Lab で参照する主な Network Watcher 側のアクションは以下です。当日の診断時に実際の Portal 呼び出しと権限エラーを確認し、[公式 RBAC 一覧](https://learn.microsoft.com/azure/network-watcher/rbac-permissions) の各機能の必要権限をそろえます。

| 機能 | 主なアクション（先頭は `Microsoft.Network/networkWatchers/`） |
|---|---|
| Network Watcher の参照 | `read` |
| Connection troubleshoot | `connectivityCheck/action`、`connectivityCheck/read`、`troubleshoot/action`、`queryTroubleshootResult/action`、`networkConfigurationDiagnostic/read` |
| Next hop | `nextHop/action`、`nextHop/read` |
| IP flow verify | `ipFlowVerify/action`、`ipFlowVerify/read` |
| Network security group view | `securityGroupView/action` |

VM / NIC の参照、VM 拡張機能の参照・作成、NIC の実効ルート・実効 NSG の取得は、専用 Lab RG の Contributor でカバーされることを確認します。ロール付与そのものは管理者が行い、反映後は**実際の受講者アカウント**で診断を試します。

### 当日、受講者が作成・構成するもの

- 専用 RG、Hub VNet（未使用の `default` / `10.0.0.0/24` を残し、`AzureFirewallSubnet` / `10.0.1.0/26` を追加）
- Hub 作成直後の Firewall / 空の Policy / Public IP のデプロイ要求と、Lab 3 での完了確認
- 両 Spoke VNet と Workload Subnet
- 両 NSG と Subnet 関連付け、VM / NIC / Disk、Static Private IP
- 2 組 4 方向の Peering、Forwarded traffic
- 各 Spoke の Bastion Developer の利用開始、順番に VM 接続、IIS 初期設定と localhost 確認
- 双方向の Network Rule、管理用 AzureCloud:443、Windows KMS 用 AzureCloud:1688 Rule
- Log Analytics workspace、Firewall の構造化 Network Rule ログの診断設定
- 2 Route Table、相手 Spoke `/16` と管理用 `/0`、Subnet 関連付け
- Connection troubleshoot の診断方式の確認。Network Watcher Agent は使用する診断が要求する場合だけ導入
- 正常系 baseline、原因調査、修正、再テスト、Cleanup

受講者の操作を講師が先回りして完了しないでください。講師・管理者による操作は、権限不足時の当日の作成・権限対応など必要なものに限定します。全員が作成値とデプロイ結果を確認します。

## 2. 当日の成立確認とドライラン項目

本ガイドの作成時点では実 Azure デプロイ・所要時間の実測を行っていません。公式資料と静的整合性確認だけで、開催環境での成功を保証しないでください。

以下は当日の各 Lab で順に確認します。事前の別環境は必要ありません。各 Checkpoint と正常時 baseline を満たしてから障害演習へ進みます。任意にドライランする場合も同じ手順を使い、そのリソースを当日の事前作成済み環境として流用する前提にはしません。

- [ ] 東日本で Developer、Firewall Standard、VM サイズの利用可否・割当枠と、Windows Server 2022 の GUI ありイメージを確認。
- [ ] VNet / VM 作成の Private subnet の UI と既定値を確認。
- [ ] VM Public IP なしで、各 Spoke の Developer から同じ VNet の VM に順番に接続できる。専用 Subnet / Bastion 用 Public IP はない。
- [ ] Developer の RDP 許可は受講者ガイド 1.4 の Lab 用設定で確認。`VirtualNetwork` は Bastion 専用の送信元タグではなく、Peering / UDR で範囲が変わることを説明。固定送信元 IP を推測せず、接続できなければ次の Lab に進む前に解決する。
- [ ] NSG は Workload Subnet のみに関連付け、NIC の NSG はなし。
- [ ] IIS が組織指定イメージでインストールできる。追加ソースや再起動が必要なら、Lab 2 で対応して localhost 成功を確認。
- [ ] 両 VM の TCP/80 Listen と localhost HTTP を確認。
- [ ] UDR 前は Spoke 間が失敗し、Next hop は None、Hub 宛ては Peering。
- [ ] Lab 2 の Hub 宛て Next hop は未使用 default 内の経路照会用 `10.0.0.4` で確認でき、先行デプロイした Firewall の完了や Private IP に依存しない。
- [ ] Firewall Policy / Private ranges は既定、Private 宛て Network Rule 通信の送信元が元の VM IP であることをログで確認。
- [ ] `/16` と `/0` を両 Spoke に関連付けると、両方向の新規 TCP/80・HTTP が成功。
- [ ] UDR 設定後も Developer の既存接続を切断して両 VM への新規接続に成功。障害中・復旧後も再接続を確認し、接続が残っているだけで成功としない。
- [ ] AzureCloud:443 の管理許可と明示的 outbound の下で、必要な管理通信が成功。拡張機能の HostGAPlugin 経由の通信と、拡張機能自身の Public 通信要件を区別。
- [ ] Windows ライセンス認証の `azkms.core.windows.net:1688` が許可され、OS 認証を確認できる。広い AzureCloud 許可は Lab 専用の簡略化と説明。
- [ ] VM Agent は Ready。Connection troubleshoot は agentless 対応を踏まえて使用方式を決め、必要な場合だけ Network Watcher Agent の Succeeded を確認。
- [ ] Azure VM Agent の `168.63.129.16:80,32526`、Agent 使用の診断では `169.254.169.254:80` と `168.63.129.16:8037` を組織のゲスト制御が妨げない。
- [ ] Port scanner 用に宛先 NSG / ゲストが `168.63.129.16 → TCP/80` を許可。
- [ ] Connection troubleshoot の使用可能な診断、Next hop、Effective Routes、Effective Security Rules の現在の UI を確認。利用できない検査は個別画面と実通信で補完。
- [ ] 専用 Lab RG 外の Network Watcher に対しても、受講者アカウントで診断を実行できる。不要な共用リソースの変更権限は与えていない。
- [ ] 構造化ログの送信先・カテゴリが正しく、`AZFWNetworkRule` に Allow / Rule 名が到着。
- [ ] Firewall Resource ID と再テスト開始 UTC を記録し、障害前・復旧前の古い Allow を今回の証拠と混同しない。
- [ ] 後述の障害で確実に新規通信が失敗し、修復後は両方向が復旧。
- [ ] 管理経路の Bastion は障害中も使える。復旧は Portal の制御プレーンから実施可能。
- [ ] 実測時間を記録。遅延は予備時間を使って調整し、正常系確認や復旧確認を省略して帳尻を合わせない。
- [ ] 人数分の費用、当日の起動時間、終了後の削除責任者と期限を確認。

診断ログは初回反映に最大 30 分程度かかることがあります。workspace と診断設定は当日の Lab 3.4 で作成し、Lab 4 の作業と初期化待ちを重ねます。Spoke 間通信を流す前に診断設定を有効化し、Lab 5 で実通信のログを確認します。遅延時は未確認・理由・再確認時刻を記録し、予備時間でも再確認します。ログ配送のために広い一時許可ルールを残しません。

## 3. 進行上の留意点

- Peering の転送許可は Portal の Local / Remote の見出しだけで判断せず、「どの VNet がどこからの転送を受信するか」を説明します。本 Lab は両側で Allow に統一します。
- Azure Firewall は VPN Gateway ではありません。Use remote gateways / Gateway transit を有効にしません。
- 本 Lab の VM は Windows Server です。IIS 導入後に TCP/80 の待受を確認してからネットワーク疎通を評価します。
- 管理用 AzureCloud:443 と Windows KMS 用 AzureCloud:1688 の許可は広い簡略化です。本番環境の推奨最小権限構成と説明しないでください。
- Next hop / Effective Routes の照会に Network Watcher Agent は不要です。Connection troubleshoot も現行は agentless 対応のため、Agent 未導入だけを失敗や不合格の理由にしません。Agentless / Agent 使用の方式は baseline と障害時でそろえます。
- Azure Firewall の Application Rule は本編に不要です。HTTPS が通るだけでは Application Rule の適用を証明できず、Network Rule が先に許可する場合があります。
- `/0` だけで non-transitive の学習を済ませず、両方向の明示的 `/16` と Next hop の関係を観察させます。
- Firewall を全ホップが見えるルーターと同じように扱いません。Next hop は設定上の転送先、Rule ログは実トラフィックの別の証拠です。
- ログが遅延した場合は「未確認」と記録し、他の証拠で調査を進めます。存在しないログを Allow の証拠にしません。

## 4. Lab 6: 障害の選定と理由（解答）

### 選ぶ障害

**`rt-spoke1` の既存 Route `to-spoke2-via-fw` の Next hop type を、`Virtual appliance` から `None` に変更する。**

Destination Prefix `10.2.0.0/16` は変えません。Spoke 2 の Route、管理用 `/0`、NSG、Firewall Rule、Peering は一切変更しません。

### この障害を選ぶ理由

1. Next hop = None は意図的に破棄する経路であり、未使用の「誤った IP」の存在確認やサービスの IP 割当状況に依存しません。
2. より具体的な `/16` が選ばれるため、正常な `/0 → Firewall` が残っていても対象フローは失敗し、Longest Prefix Match を体験できます。
3. 既存 Route 1 個の変更であり、元の Virtual appliance / 実測 Private IP に戻すだけで復旧できます。
4. 管理用 `/0` や NSG は変更せず、Spoke 間の `/16` だけを変更します。Developer の接続先は各 Spoke 内の VM です。管理接続と診断基盤も障害投入前後に確認し、Hub Bastion の Peering 経路で管理しているとは説明しません。
5. Next hop / Effective Routes に具体的な差が現れ、NSG が Allow のままであることとの比較が明確です。

### 他の候補を本編にしない理由

- **誤った Next hop IP:** 空き IP の仮定や IP 使用状況に依存し、診断結果がより一般的な Timeout になる場合があります。
- **Route を 1 本削除:** 本環境では管理用 `/0 → Firewall` が代わりに選ばれ、障害にならない場合があります。
- **Subnet 関連付けを外す:** 有効な演習ですが管理用 `/0` も同時に消えるため、本編では避け、Optional に分けます。
- **NSG を先に Block:** これも有効ですが、今回はルーティングの証拠を読むことを主題にします。

## 5. 障害投入の Portal 手順

### 投入前のゲート

1. 調査担当が両方向 TCP/80 と HTTP の成功を再確認したことを確認。
2. 両 VM の localhost と IIS が正常、両方向 Next hop が実測 `<FW_PRIVATE_IP>` であることを確認。
3. 正常値、Route Table の関連付け、投入時刻、担当者名を講師だけが記録。認証情報は残しません。
4. **受講者の画面共有を停止**し、変更箇所を見せないでください。調査担当に操作させて障害の答えを教えないこと。

### 設定変更

1. Portal → Route tables → 対象受講者の RG にある **`rt-spoke1`**。
2. Routes → **`to-spoke2-via-fw`** を開きます。
3. Prefix = `10.2.0.0/16`、Next hop type = Virtual appliance、IP = 正常値であることを最終確認。
4. Next hop type を **None / なし** に変更して Save。
5. Next hop IP 欄が非表示または空欄になるのは Type に伴う変化です。正常 IP の記録を保持してください。
6. 保存成功後、設定反映を待ち、VM 1 の NIC の Effective Routes または Next hop で `10.2.1.4` 宛てが None になったことを確認します。
7. 既存のブラウザー接続を再利用せず、VM 1 から新規 curl を実行して失敗を確認します。失敗しなければ、Source / Destination / 関連付け / 反映状態を確認し、障害が成立するまで開始宣言しません。
8. 調査担当には以下だけを提示します。

> 「Spoke 1 の VM から Spoke 2 の VM の HTTP サービスに接続できなくなりました。原因を調査して復旧してください。」  
> `10.1.1.4 → 10.2.1.4`、TCP/80。本 Lab 専用リソースの範囲で調査してください。

受講者ガイドに沿って調査させます。変更箇所や「UDR の障害」と先に断定しません。

投入・障害後のテスト・復旧後のテストでそれぞれ UTC 開始時刻を記録します。ログ比較では [Lab 5 の KQL](./lab-guide/05-validate-connectivity-and-routing.md#56-firewall-の実トラフィックのログを確認する) の対象 Resource ID と `TimeGenerated` 条件を使い、過去 30 分の検索結果に残る正常時の Allow を、障害中や復旧後の新しい接続の証拠にしないよう指導します。

## 6. 期待する観測と解釈

| 観測対象 | 期待する状態 | 解釈・指導上の注意 |
|---|---|---|
| 両 VM Running / localhost:80 | 成功 | サーバー未起動・IIS 未準備ではない |
| 各 Spoke の Developer から同じ VNet の VM への RDP | 継続・新規再接続を確認 | Spoke 間 TCP/80 とは別に確認する。Hub の Peering を使う管理経路ではない |
| VM 1 → VM 2 の新規 TCP/80 / HTTP | 失敗 | Source 側の相手宛て `/16` が破棄 |
| Connection troubleshoot | 到達不可または経路等の異常が示されることを確認し、実通信も失敗 | Agentless / Agent 使用、検査項目により表示は異なる。具体的な文言・ホップ表示は固定の採点条件にしない |
| VM 1 の Next hop | **None**、Route Table = `rt-spoke1` | baseline の VirtualAppliance / Firewall IP と異なる |
| VM 1 の Effective Routes | Active / User / `10.2.0.0/16` / **None** | 設定の差分と原因が対応 |
| VM 1 の `0.0.0.0/0` | Virtual appliance / 正常な Firewall IP のまま | `/16` が最長一致なので救済しない |
| VM 2 の Next hop | `10.1.1.4` 宛ては Firewall のまま | 送出経路だけが正しくても接続全体は成功しない |
| 両 NIC の Effective Security Rules | 正常時と同じ、対象 TCP/80 は Allow | NSG 原因を否定する証拠。ただしゲスト Firewall 等は別途確認 |
| Firewall Policy / health | 原則正常、Rule 変更なし | Firewall 全体の障害と混同しない |
| Firewall ログ: VM 1 開始の新規フロー | 障害後の該当フローは到達しないことが期待される | 不在だけで原因を断定しない。遅延・時間範囲・診断設定も確認 |
| VM 2 → VM 1 の新規接続 | **こちらも失敗し得る / 本構成では失敗が期待される** | SYN は Firewall 経由で VM 1 へ届いても、VM 1 の SYN-ACK が相手 Spoke 宛ての None で破棄される |
| Firewall ログ: VM 2 開始フロー | VM 2 → VM 1 の Allow が記録され得る | Allow は TCP ハンドシェイク全体の成功を保証しない |

**重要:** 変更したのは 1 か所ですが、影響は「VM 1 開始だけ」に限定されません。TCP は双方向なので、逆向きに開始した接続も復路の破棄で失敗します。これを障害投入の失敗と誤認しないでください。

### 期待する原因説明の例

> 「`10.2.1.4` に最長一致する User route `10.2.0.0/16` の Next hop が、baseline の Firewall から None に変わっている。Azure はこの Route を選んで破棄するため、正常な `/0` があっても VM 1 から届かない。NSG と localhost の結果は正常であり、Source NIC の実効経路と設定元の差分が根拠になる。」

## 7. 正常設定への復旧

1. Portal → `rt-spoke1` → Routes → `to-spoke2-via-fw`。
2. Destination = `10.2.0.0/16` を維持。
3. Next hop type = **Virtual appliance**。
4. Next hop address = **`afw-hub` の実際の Private IP**。Public IP や例示値を入力しない。
5. Save → 成功・反映を待ちます。
6. Next hop が Firewall Private IP、Effective Routes の `/16` が Active / User / Virtual appliance に戻ったことを確認。
7. 両方向の新規 Test-NetConnection、curl の相手 VM 名、Connection troubleshoot の成功を確認。
8. Firewall の Allow をログ到着後に再確認。自分の Resource ID と、復旧後の再テスト開始 UTC 時刻以降に絞り、正常時と復旧後それぞれの証跡を残します。

復旧のために Spoke 間の直接 Peering を作ったり、NSG / Firewall を外したりした場合は合格にしません。**元の設計へ戻す**ことが目標です。

## 8. 採点・振り返り

| 観点 | 達成基準 |
|---|---|
| 症状の明確化 | Source / Destination / Protocol / Port、発生時刻、影響方向を記録 |
| 仮説と検証 | ルート・セキュリティ・宛先サービスを区別し、少なくとも 2 候補を検証 |
| 証拠 | baseline との差分を Next hop と Effective Routes で示す |
| 切り分け | NSG Allow、localhost 正常、Firewall Rule の状態を説明 |
| 原因と因果関係 | None が選ばれる理由を Longest Prefix Match と結び付ける |
| 変更管理 | 原因箇所だけを正常値へ戻す |
| 復旧確認 | 両方向の新規 TCP/80・HTTP、Azure 側の経路、Connection troubleshoot を確認 |

振り返りでは「最初に見た症状」「最も有効だった証拠」「誤解しやすかった点」「次回の変更時に残すべき baseline」を各 1 つ共有させます。

個人演習で自己投入した場合は、ブラインドの原因特定ではなく、観測と復旧手順の確認として評価してください。

## 9. 終了・削除責任

- 各参加者の専用 RG の削除完了を確認します。申請済みだけでなく完了 / 失敗を追跡します。
- Firewall / Bastion / Public IP / Disk / workspace を残さないよう確認します。
- 共用 `NetworkWatcherRG` や、ほかの参加者の RG を削除させません。
- 削除未完了があれば、対象 RG、失敗理由、担当、再確認期限を記録します。
- 受講者の認証情報、Subscription ID 等が含まれる証跡を無断で外部共有しません。

技術仕様と公式参照先は [受講者ガイドの参考資料](./lab-guide/09-references.md) を参照してください。
