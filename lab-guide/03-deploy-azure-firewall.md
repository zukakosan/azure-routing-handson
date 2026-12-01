[目次](../Azure-Networking-Lab-Guide.md) | [全体設計と準備](./00-overview.md) | [参考資料](./09-references.md)

---

# Lab 3 - Deploy Azure Firewall

## Objective

Hub に Azure Firewall / Firewall Policy を用意し、両 Spoke から開始する TCP/80 の通信を明示的に許可します。

## Architecture / Current State

Peering は完成していますが、Spoke 間通信はまだ未到達です。Firewall / 空の Policy / Public IP は、当日の Lab 1 でデプロイ要求を先行しています。本章で完了を確認して Policy を設定しても、Lab 4 の UDR までは通信は成立しません。

## Estimated Time

30 分。Lab 1 で先行した当日のデプロイの完了確認、ルール設定、ログ基盤の新規作成を行います。Firewall の待ち時間は Lab 1～2 の操作と重ねますが、この時点で未完了なら残りの待ち時間が加わります。

## What you will learn

- Firewall 本体と Firewall Policy の分離
- Network Rule の送信元・宛先・Protocol・Port
- ルールとルーティングは別の条件であること

## Step-by-step Azure Portal instructions

### 3.1 Firewall と Policy をデプロイする

**当日の先行操作:** Lab 1.2 の直後に、以下の **手順 1～3**で作成要求を送信し、Lab 1.3 に戻ります。Lab 2 終了後にこの章へ戻ったら、**手順 4 から再開**します。事前作成した環境を使うのではなく、同じ当日作成の Firewall を引き続き使います。

すでに要求済みなら Create を繰り返さず、Portal の通知 / Deployments から該当の進行状況を開きます。先行操作を行っていなかった場合は手順 1 から作成しますが、その場合は本章でデプロイ待ちが発生します。

1. 上部検索 → `Firewalls / ファイアウォール` → Create。
2. 以下を入力します。

| 設定 | 値 |
|---|---|
| Subscription / RG / Region | 本 Lab の値 |
| Name | `afw-hub` |
| Firewall SKU / Tier | **Standard** |
| Firewall management | Use a Firewall Policy to manage this firewall |
| Firewall policy | Add new → `afwp-hub`、同じ Region / Standard、親 Policy なし |
| Virtual network | Use existing → `vnet-hub` |
| Subnet | `AzureFirewallSubnet` / `10.0.1.0/26`（専用 Subnet が認識されること。`default` は使わない） |
| Public IP address | Add new → `pip-afw-hub`、Standard / Static / IPv4 |
| Enable Firewall Management NIC / Forced tunneling | **無効** |
| NAT Gateway の統合 | 無効 |
| その他 | 本 Lab では追加機能を有効にしない |

3. Management NIC を使わない構成であることを確認し、Review + create → Create。
4. Deployment が Succeeded になるまで待ちます。Firewall のデプロイは十数分以上になる場合もあり、固定の所要時間は保証されません。
5. Firewall → Overview で **Private IP**、Public IP、Policy 名を記録します。Properties または JSON View 等から **Resource ID `<FW_RESOURCE_ID>`** も記録します。ログを自分の Firewall に限定するために使います。
6. 本書の `<FW_PRIVATE_IP>` を、その実測値として扱ってください。

**理由:** Microsoft Learn の Portal Tutorial の「既存 VNet・専用 Subnet・Standard・Policy 管理・Public IP」という構成を利用します。ただし Tutorial の単一 VNet を Hub-Spoke に変更し、外部 DNS の指定や DNAT によるサーバー公開は行いません。[S4]

### 3.2 Spoke 間の Network Rule を作成する

1. Firewall → 関連する Firewall Policy `afwp-hub` を開きます。Classic rules ではなく **Policy の規則**を編集します。
2. `Network rules / ネットワーク規則`（Rules / Rule collections 配下など）→ Add a rule collection。
3. 以下を入力します。

| 項目 | 値 |
|---|---|
| Name | `rc-spoke-http` |
| Rule collection type | Network |
| Rule collection の Priority | `200`（Group 自体の Priority ではない） |
| Action | Allow |
| Rule collection group | `DefaultNetworkRuleCollectionGroup` |

4. 以下の 2 ルールを追加します。Rule collection group を明示的に求める UI でも、上記の既定グループを使います。

| Rule name | Source type / Source | Protocol | Destination type / Destination | Destination port |
|---|---|---|---|---|
| `allow-spoke1-to-spoke2-http` | IP Address / `10.1.1.0/24` | TCP | IP Address / `10.2.1.0/24` | `80` |
| `allow-spoke2-to-spoke1-http` | IP Address / `10.2.1.0/24` | TCP | IP Address / `10.1.1.0/24` | `80` |

5. Add / Save。Policy 更新が成功するまで待ちます。

**理由:** Firewall は既定で未許可の通信を拒否します。Stateful なので、許可された接続の応答用ルールは通常不要です。ただし今回は **どちらの VM からも新規接続を開始する**ため、開始方向ごとに 2 ルール作ります。RFC1918 宛ての Network Rule 通信は既定では SNAT されず、宛先側で元の Spoke の Private IP を想定できます。SNAT の Private ranges は既定のままにします。[S4][S11]

### 3.3 VM 管理の明示的な外向き通信を用意する

1. 同じ Network rules → Add a rule collection。
2. Name = `rc-lab-platform`、Type = Network、Priority = `300`、Action = Allow、Group = `DefaultNetworkRuleCollectionGroup`。
3. 以下を追加します。

| Rule name | Source type / Source | Protocol | Destination type / Destination | Destination port |
|---|---|---|---|---|
| `allow-vm-agent-https` | IP Address / `10.1.1.4,10.2.1.4` | TCP | Service Tag / `AzureCloud` | `443` |
| `allow-windows-kms` | IP Address / `10.1.1.4,10.2.1.4` | TCP | Service Tag / `AzureCloud` | `1688` |

4. 複数 Source を個別の入力欄で指定する UI なら 2 個登録します。保存して更新成功を待ちます。

**理由と制約:** Run Command の結果返却等に Azure の Public IP 宛て TCP/443、Azure Public Cloud の Windows ライセンス認証には `azkms.core.windows.net:1688` への通信が必要です。Lab 4 の `0.0.0.0/0 → Firewall` と組み合わせます。TCP/443 の許可だけでは Windows の認証要件を満たしません。`AzureCloud` は Azure 全体の広い範囲であり、特定の管理サービスや KMS だけを意味しません。Source を今回の 2 VM に絞った **Lab 専用の簡略化**で、本番向けの最小権限ルールではありません。Windows Update や一般 Web サイトへの通信を保証するものでもありません。[S9][S12]

Network Watcher Agent を使用する診断では `169.254.169.254:80` と `168.63.129.16:8037`、Azure VM Agent では `168.63.129.16` の TCP/80・32526 等のプラットフォーム通信をゲスト / NSG / Proxy で妨げないでください。サポート対象の Windows VM Agent は HostGAPlugin のプライベートチャネル経由で拡張機能パッケージの取得・状態報告を行えるため、「すべての拡張機能に Public Internet 接続が必須」とは限りません。拡張機能自身の追加通信要件や Run Command の結果返却は別途確認します。[S7][S12]

### 3.4 Firewall のログを有効にする

workspace と診断設定も当日ここで新規作成します。

1. 検索 → `Log Analytics workspaces` → Create。
2. RG = 本 Lab、Name = `law-aznet-lab-xx`、Region = 共通リージョン → 作成。料金プランは標準の従量課金を使います。
3. **Firewall 本体 `afw-hub`** → Monitoring → `Diagnostic settings / 診断設定` → Add diagnostic setting。
4. Name = `diag-afw-to-law`。
5. Logs で構造化ログの **Azure Firewall Network Rule**（カテゴリ識別子 `AZFWNetworkRule`）を選択。旧形式の Network rule log と区別します。
6. Send to Log Analytics workspace を有効 → 本 Lab の workspace。
7. Destination table = **Resource specific / リソース固有** → Save。
8. 診断設定が保存され、送信先が正しいことを確認します。任意で構造化 Application Rule ログも選べますが、本編では使いません。

**理由:** Rule 名、送信元、宛先、Action を列として検索できるようにします。初期反映に最大 30 分程度かかる場合があり、ログは遡って収集されません。Lab 5 の通信を発生させる前に有効化してください。[S10]

### 3.5 Application Rule を本編で使わない理由を確認する

本編の要件は Private IP 間の TCP/80 であり、Network Rule が適切です。Application Rule は HTTP/S の FQDN 制御などに使用します。公式 Tutorial の Application Rule、外部 DNS、DNAT をそのまま追加する必要はありません。

Application Rule を追加しても、先に許可される Network Rule があれば、その HTTPS 通信が Application Rule の制御を受けるとは限りません。特に 3.3 の広い `AzureCloud:443` 許可がある環境で、Web サイトに接続できたことだけをもって Application Rule が効いたと判断しないでください。

## Checkpoint

- [ ] Firewall / Policy は Standard、Private IP を記録した。
- [ ] Policy は `afw-hub` に関連付け済み。
- [ ] 新規接続用の Spoke 間 HTTP ルールが 2 個ある。
- [ ] 管理用 AzureCloud:443、Windows 認証用 AzureCloud:1688 のルールと診断設定を確認した。

## Expected Result

Firewall は通信を許可する準備ができています。**まだ UDR がないため、Spoke 間の到達性は未完成**です。

## Key Concept

「Firewall が許可している」と「トラフィックが Firewall に届く」は別です。**経路による誘導 + Firewall の許可 + NSG の許可 + 宛先の待受**が必要です。

## Troubleshooting Tip

更新後は Provisioning state と通知を確認します。Policy の保存中に続けて別の更新を行わず、成功を待ってください。Firewall の Public IP を UDR の Next hop に入力しないでください。

## Optional Challenge

追加設定なし。「既存接続の応答」と「逆向きに開始する新規接続」で、必要な Rule の考え方がどう違うかを説明してください。

---

[前のパート: Lab 2 - Configure Hub-Spoke peering](./02-configure-hub-spoke-peering.md) | [次のパート: Lab 4 - Configure routing](./04-configure-routing.md)
