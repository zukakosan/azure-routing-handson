[目次](../Azure-Networking-Lab-Guide.md) | [全体設計と準備](./00-overview.md) | [参考資料](./09-references.md)

---

# Lab 5 - Validate connectivity and routing

## Objective

正常通信と経路の証拠を集め、Lab 6 で比較する **baseline** を作成します。

## Architecture / Current State

全リソースと双方向 UDR が完成しています。ここで成功を確認できない場合は Lab 6 を開始せず、講師と設定を修正します。

## Estimated Time

25 分。

## What you will learn

- ゲスト上の実通信と Azure が選択する経路を分けて確認する方法
- Connection troubleshoot / Next hop / Effective Routes / Effective Security Rules の使い分け
- Firewall のログで「実際に到達し許可された」証拠を確認する方法

## Step-by-step Azure Portal instructions

### 5.1 両方向の実通信を確認する

1. Bastion 内の VM 1 の PowerShell で実行します。

```powershell
[DateTime]::UtcNow.ToString('o')
Test-NetConnection 10.2.1.4 -Port 80 -InformationLevel Detailed
curl.exe --noproxy "*" --fail --connect-timeout 5 --max-time 10 http://10.2.1.4/
if ($LASTEXITCODE -ne 0) { throw 'VM1 to VM2 HTTP failed.' }
```

2. `TcpTestSucceeded: True` と、**相手 `vm-spoke2-xxx`** の文字列を確認。
3. VM 2 からも同様に実行します。

```powershell
[DateTime]::UtcNow.ToString('o')
Test-NetConnection 10.1.1.4 -Port 80 -InformationLevel Detailed
curl.exe --noproxy "*" --fail --connect-timeout 5 --max-time 10 http://10.1.1.4/
if ($LASTEXITCODE -ne 0) { throw 'VM2 to VM1 HTTP failed.' }
```

4. 両方向のテスト開始時刻と結果を保存します。先頭の出力は **UTC（末尾が `Z`）**であり、Firewall ログの `TimeGenerated` と比較できます。これらは毎回新しい TCP 接続で実行します。

ping / ICMP は本 Lab の許可条件ではありません。ping の失敗だけでネットワーク障害と判断しないでください。

### 5.2 Network Watcher Connection troubleshoot を実行する

1. Portal 検索 → Network Watcher → Network diagnostic tools → `Connection troubleshoot / 接続のトラブルシューティング`。
2. 次を入力します。[S7]

| 項目 | VM 1 → VM 2 |
|---|---|
| Subscription / Region（表示される場合） | 本 Lab |
| Source type | Virtual machine |
| Source VM | `vm-spoke1-xxx` |
| Source NIC / IP（選択がある場合） | 記録した NIC / `10.1.1.4` |
| Destination type | Select a virtual machine |
| Destination VM | `vm-spoke2-xxx` |
| Preferred IP version | IPv4 |
| Protocol | TCP |
| Destination port | `80` |
| Source port | 空欄、自動選択 |
| Diagnostic tests | Connectivity、NSG diagnostic、Next hop、Port scanner のうち使用できる項目。Agentless / Agent 使用の方式も記録 |

3. `Run diagnostic tests / 診断テストの実行`。
4. 到達性は Reachable / 成功相当、NSG は許可相当を確認。診断の各テストを展開し、実行できた項目と未実行の項目を分けて記録します。
5. Source / Destination を入れ替え、VM 2 → VM 1 も実行します。
6. 結果をスクリーンショットまたは Export to CSV で保存します。

現行の Connection troubleshoot は agentless に対応しています。画面に出る項目や必要な Agent は診断方式によって異なるため、すべての環境で 4 検査が同じ形で表示されるとは限りません。使用できない検査は「未実行」とし、Next hop と Effective Security Rules の個別画面、Bastion 内の実通信テストで補完します。Agent が不要な方式を、拡張機能未導入だけで異常と扱わないでください。[S7]

**注意:** Port scanner はプラットフォームからの別の検査であり、Source VM からの経路の成功を単独で証明しません。診断の図に Firewall が独立したホップとして表示されない場合もあります。ホップ数や全中継装置の表示を合否条件にせず、次の Next hop と経路表、ログを組み合わせます。

### 5.3 Next Hop で送出先を確かめる

1. Network Watcher → `Next hop`。
2. Source = VM 1 / NIC 1、Source IP = `10.1.1.4`、Destination IP = `10.2.1.4` → 実行。
3. 次を記録します。

| 出力 | 正常時の期待値 |
|---|---|
| Next hop type | `VirtualAppliance` / Virtual appliance |
| Next hop IP | **`<FW_PRIVATE_IP>` と一致** |
| Route table ID | `rt-spoke1-xxx` の Resource ID |

4. VM 2 / `10.2.1.4` → `10.1.1.4` も実行。IP は同じ Firewall、Route Table は `rt-spoke2-xxx`。

**意味:** Next hop は **Azure が送出先として選ぶ設定**を示します。それ自体は Firewall への実到達、Rule の許可、宛先応答を保証しません。[S6]

### 5.4 NIC の Effective Routes を確認する

1. VM 1 → Networking / Network settings → NIC 名をクリック。
2. NIC → `Effective routes / 有効なルート`（Help / Support + troubleshooting 配下など。リソース内検索も利用）。
3. VM が Running であることを確認し、Refresh。
4. 次の **Active / 有効な経路**を探します。画面に出る Source 名は User / Default / Virtual network peering 等、表示に差があります。

| NIC | Source | Destination prefix | Next hop type | Next hop IP |
|---|---|---|---|---|
| VM 1 | User | `10.2.0.0/16` | Virtual appliance | `<FW_PRIVATE_IP>` |
| VM 1 | User | `0.0.0.0/0` | Virtual appliance | `<FW_PRIVATE_IP>` |
| VM 1 | System / Peering | `10.0.0.0/16` | Virtual network peering | 空欄等 |
| VM 2 | User | `10.1.0.0/16` | Virtual appliance | `<FW_PRIVATE_IP>` |
| VM 2 | User | `0.0.0.0/0` | Virtual appliance | `<FW_PRIVATE_IP>` |
| VM 2 | System / Peering | `10.0.0.0/16` | Virtual network peering | 空欄等 |

5. 各 NIC の結果をダウンロードまたは撮影します。
6. `rt-spoke1-xxx` / `rt-spoke2-xxx` → Subnets の関連付け画面も保存します。

**意味:** Effective Routes は、UDR と System Route 等を合わせた、NIC に適用される Azure 側の経路情報です。Windows の `route print` はゲストの経路表であり、同じ情報ではありません。

### 5.5 Effective Security Rules を確認する

1. 同じ NIC → `Effective security rules / 有効なセキュリティ規則`。見つからなければ Network Watcher → Effective security rules → 対象 VM / NIC。
2. **VM 1 の Outbound** と **VM 2 の Inbound** を確認します。
3. Source = `10.1.1.4`、Destination = `10.2.1.4`、Protocol = TCP、Destination port = 80 の場合に合致する規則を確認します。
4. VM 2 Inbound は `Allow-Spoke1-HTTP-xxx`、送信側は既定の Allow 規則が想定です。Priority 4000 の Deny より先に Allow が評価されます。
5. 逆方向についても Source / Destination を入れ替え、VM 1 Inbound の `Allow-Spoke2-HTTP-xxx` を確認します。
6. 規則と関連付け元が分かるスクリーンショットまたは CSV を保存します。

**意味:** ここで分かるのは Azure の NSG / 適用される管理規則です。ゲストの Windows Firewall、IIS の状態、Azure Firewall の Rule をまとめて検査する画面ではありません。

必要なら Network Watcher → **IP flow verify** で具体的なフローを検証します。たとえば宛先 VM 2 の Inbound では Local IP / Port = `10.2.1.4:80`、Remote IP / Port = `10.1.1.4:50000`、TCP として実行し、Allow と規則名を確認します。`50000` は比較用の一時ポート例であり、実際の接続の送信元ポートを固定する指示ではありません。

### 5.6 Firewall の実トラフィックのログを確認する

1. 5.1 の curl を両方向にもう一度実行し、**実行直前の UTC 時刻**を記録します。
2. Portal → `law-aznet-lab-xxx` → Logs。
3. Simple mode の画面なら KQL mode / Query editor に切り替えます。
4. 次の KQL の **`<FW_RESOURCE_ID>` を、Lab 3 で記録した自分の Firewall の Resource ID 全体に置き換えてから**実行します。プレースホルダーを残すと該当ログを取得できません。列名は構造化ログの `AZFWNetworkRule` 用です。[S10]

```kusto
AZFWNetworkRule
| where TimeGenerated > ago(30m)
| where _ResourceId =~ "<FW_RESOURCE_ID>"
| where (SourceIp == "10.1.1.4" and DestinationIp == "10.2.1.4")
    or (SourceIp == "10.2.1.4" and DestinationIp == "10.1.1.4")
| where Protocol =~ "TCP" and DestinationPort == 80
| project TimeGenerated, SourceIp, SourcePort, DestinationIp, DestinationPort,
          Protocol, Action, ActionReason, RuleCollection, Rule, _ResourceId
| order by TimeGenerated desc
```

5. 自分の `afw-hub-xxx` の `_ResourceId`、該当の送信元 / 宛先、`Action = Allow`、作成した Rule 名を確認します。
6. **今回記録した開始時刻以降の**両方向の新規接続のログを保存。以前の Allow だけを見て今回の成功としないでください。応答パケットの各々に別 Rule のログが出ることを合否条件にしません。
7. テーブルがまだない、または結果がない場合は、診断設定の保存時刻・カテゴリ・workspace・Resource specific・検索時間を確認します。初回反映待ちと実際の未到達を区別してください。

障害時・復旧後は検索範囲の使い回しに注意してください。上の `where TimeGenerated > ago(30m)` を、`where TimeGenerated >= datetime(記録したUTC開始時刻)` に置き換えると、その再テスト以降に限定できます。`記録したUTC開始時刻` は説明用の文字列なので、実行前に実際の `Z` 付き時刻に置き換えます。たとえば UTC の出力が `2026-12-01T06:10:00.0000000Z` なら `datetime(2026-12-01T06:10:00.0000000Z)` です。例示の日付をそのまま使用しないでください。

構造化ログの初回反映は最大 30 分程度かかる場合があります。診断設定は当日の Lab 3.4 で作成し、Lab 4 の操作と baseline 記録に待ち時間を重ねます。遅延があれば、通信 / Next hop / Effective Routes の baseline を先に保存し、**ログだけは「未確認・理由・再確認時刻」を記録**して講師に報告します。予備時間等で再確認し、存在しないログを成功扱いにはしません。

### 5.7 通信経路と証拠を対応付ける

| 主張 | Portal 等で対応する証拠 | その証拠だけでは分からないこと |
|---|---|---|
| Source VM が相手に新規接続した | Bastion 内の Test-NetConnection / curl と Connection troubleshoot | 全中継点の一覧 |
| Workload Subnet に UDR が適用された | Route Table の Subnets と Source NIC の Effective Routes | Firewall が実際に受信したか |
| Azure は Firewall に送ろうとする | Next hop = Virtual appliance、IP = Firewall Private IP | その IP で応答・転送できるか |
| Firewall を実際に通り許可された | Firewall の Network Rule ログ、対象フローの Allow / Rule 名 | 宛先サービスの最終応答 |
| Destination が HTTP を返した | curl に相手 VM 名、Destination の IIS localhost / Listen | 別宛先の経路 |
| 復路も Firewall を指す | 反対側 NIC の Effective Routes / Next hop | 同じ TCP 接続のパケット単位の完全な追跡 |

**Source → UDR → Azure Firewall → Destination** を、1 枚の図や traceroute だけで断定せず、上記を組み合わせて説明してください。

### Baseline 記録表（必須）

スクリーンショット名、CSV 名、テスト実行時刻を含めます。顧客情報・認証情報が映り込まないよう注意します。

| 項目 | VM 1 → VM 2 | VM 2 → VM 1 |
|---|---|---|
| Source / Destination IP・port | | |
| テスト開始 UTC 時刻（`Z` 付き） | | |
| Test-NetConnection 結果 | | |
| HTTP 応答の VM 名 | | |
| Connection troubleshoot 結果 / 証跡名 | | |
| 診断方式（Agentless / Agent 使用）・実行した検査 | | |
| Next hop type / IP | | |
| Route Table ID | | |
| Effective Route: Prefix / Source / State | | |
| Subnet と Route Table の関連付け | | |
| Inbound / Outbound の許可 NSG 規則 | | |
| Firewall Allow / Rule 名 / 時刻、または未確認理由 | | |
| Firewall Resource ID / ログの検索開始 UTC | | |

一般 Internet へのアクセスは本編の成功条件ではありません。管理用以外に広い許可は追加しないでください。

## Checkpoint

- [ ] 双方向の TCP/80 と、相手 VM 名を含む HTTP 応答が成功。
- [ ] 双方向の Next hop が、同じ実測 Firewall Private IP。
- [ ] 各 NIC の相手 Spoke `/16` が Active の User route。
- [ ] Effective Security Rules の許可を確認・保存。
- [ ] Firewall の Allow を確認。未到着なら未確認であることを明記して講師に連絡。
- [ ] baseline を保存。**通信が未成功なら Lab 6 に進まない。**

## Expected Result

正常状態を再現でき、通信結果と構成上の経路を対応付けて説明できます。

## Key Concept

**設定・実効状態・実トラフィックは異なる観測対象**です。複数の独立した証拠で結論を補強します。

## Troubleshooting Tip

Next hop が正しくても失敗する場合、NSG、Firewall Policy、IIS / Windows Firewall、復路を確認します。ログがないだけで Firewall の Deny と断定しないでください。

## Optional Challenge

時間外の Optional Challenges に進む前に、baseline が両方向そろっていることを確認してください。

---

[前のパート: Lab 4 - Configure routing](./04-configure-routing.md) | [次のパート: Lab 6 - Troubleshoot a connectivity failure](./06-troubleshoot-connectivity-failure.md)
