[目次](../Azure-Networking-Lab-Guide.md) | [全体設計と準備](./00-overview.md) | [参考資料](./09-references.md)

---

# Lab 6 - Troubleshoot a connectivity failure

## Objective

同じ環境の通信障害について、**症状 → 原因候補 → 証拠 → 原因特定 → 修正 → 再テスト**の順で調査します。

## Architecture / Current State

Lab 5 の正常な環境をそのまま使います。新規 VNet / VM / Firewall は作りません。講師またはペアの障害投入担当が、正常確認後に**既存設定の 1 か所だけ**を変更します。

## Estimated Time

35 分。目安: 正常再確認・障害準備 3 分、症状確認 4 分、証拠収集 15 分、特定・修正 6 分、再テスト・共有 7 分。

## What you will learn

- 最初から原因を決めつけず、同じ Source / Destination / Protocol / Port で比較すること
- 経路とセキュリティの問題を切り分けること
- 修正対象を最小限にし、復旧を独立したテストで確認すること

## Step-by-step Azure Portal instructions

### 6.1 正常通信を再確認し、担当を分ける

1. 両 VM の localhost:80 と、5.1 の双方向 HTTP を再実行します。
2. 失敗する場合は Lab 5 に戻ります。故障したまま追加の障害を投入しません。
3. baseline と Firewall Private IP の記録があることを確認。
4. **調査担当はここで画面共有を止め、Portal の変更履歴を見ないで待ちます。**
5. 講師が別資料の手順で変更します。ペアで実施する場合は 1 人を障害投入担当にし、その人だけが講師資料を開きます。
6. 投入担当は変更した項目・正常値・投入時刻を自分の記録に残し、調査担当には次の症状だけを伝えます。

> **インシデント**  
> 「Spoke 1 の VM から Spoke 2 の VM の HTTP サービスに接続できなくなりました。原因を調査して復旧してください。」  
> 対象: `10.1.1.4 → 10.2.1.4`、TCP/80。変更可能な範囲は、本 Lab の専用リソースだけです。

**受講者自身が変更すると、その時点で原因が分かってしまいます。** 個人で実施する場合も、可能なら講師に投入を依頼します。単独の自己投入は学習の代替モードであり、ブラインドの原因特定演習と同等ではありません。

### 6.2 症状とテスト条件をそろえる

1. VM 1 の Bastion タブで 5.1 の TCP/80 と HTTP テストを再実行し、先頭に出力される UTC 開始時刻・エラーを記録します。
2. VM 1 / VM 2 の Running、Private IP、各 localhost:80 を確認します。
3. Source = `10.1.1.4`、Destination = `10.2.1.4`、TCP/80 であることを明記。DNS 名を使わず、DNS の影響を切り離します。
4. 逆方向の新規接続も試し、「逆方向は未確認」「逆方向も失敗」など事実を記録します。逆方向が成功するとは仮定しません。
5. Bastion が使えることを観察します。管理経路が動いても、Spoke 間の業務経路が正常とは限りません。

### 6.3 Connection troubleshoot を実行する

1. Network Watcher → Connection troubleshoot。
2. Lab 5 と同じ Source VM / Destination VM、IPv4、TCP/80、同じ診断方式（Agentless / Agent 使用）と Diagnostics tests で実行します。
3. Connectivity / NSG diagnostic / Next hop / Port scanner のうち、実行した各結果を展開。使用できない項目は個別の診断画面や実通信テストで補完します。
4. エラー名、どの検査が成功・失敗したか、未実行・診断そのもののエラーを分けて記録します。
5. `Unreachable` などの表示だけで原因確定にせず、次の独立した観測へ進みます。

### 6.4 Next Hop を baseline と比較する

1. Network Watcher → Next hop。
2. Source VM 1、Source `10.1.1.4`、Destination `10.2.1.4`。
3. Next hop type、IP、Route Table ID を baseline と比較します。
4. 同じ要領で反対側からの結果も確認し、差分を書きます。
5. **「何が違うか」だけでなく、「その差分ならなぜ今回の失敗が起こるか」**を説明します。

### 6.5 Effective Routes と関連付けを比較する

1. Source NIC → Effective routes → Refresh。
2. `10.2.1.4` に一致する Active な経路を洗い出し、最長 Prefix の経路を選びます。
3. Prefix、Source、Next hop type / IP、State を baseline と照合。
4. 反対側 NIC の `10.1.1.4` 向けも同様に確認します。
5. 選ばれた Route Table → Routes と Subnets を開き、**実効結果を生んでいる設定**を対応付けます。
6. この段階では値を変更せず、仮説と根拠を先に記録します。

### 6.6 Effective Security Rules で NSG を切り分ける

1. Source NIC の Outbound、Destination NIC の Inbound の有効なセキュリティ規則を開きます。
2. TCP/80 の対象フローに合致する規則、優先順位、Allow / Deny を baseline と比較。
3. 必要なら 5.5 と同じ IP flow verify を実行し、規則名を確認します。
4. NSG が Allow なら「Azure の NSG では拒否されていない」と記録します。「すべての Firewall が無関係」とは結論しません。
5. Destination の localhost が成功していること、Windows Firewall の HTTP 許可も確認します。NSG の一覧にはゲスト Firewall は含まれません。

### 6.7 必要に応じ Firewall の Rule / Log / Metric を確認する

1. `afw-hub-xxx` → Overview で Provisioning state / 関連 Policy を確認。
2. `afwp-hub-xxx` → Network rules で、該当する Source / Destination / TCP/80 の Allow が存在するかを確認。
3. 新しい curl テストの直前に `[DateTime]::UtcNow.ToString('o')` で UTC 開始時刻を記録。workspace → Logs で [5.6 の KQL](./05-validate-connectivity-and-routing.md#56-firewall-の実トラフィックのログを確認する) の Firewall ID を自分の値にし、時刻条件を **`where TimeGenerated >= datetime(今回記録したUTC開始時刻)`** に置き換えて実行します。説明用の時刻文字列は実際の `Z` 付き時刻に置き換えます。障害前の Allow を除外して、今回の新規接続が到達しているか、Allow / Deny はどうかを調べます。
4. 反映遅延、検索時間、Resource ID、診断設定、直近の正常ログを確認します。**ログがないこと単独では原因を確定できません。**
5. 補助として Firewall → Metrics → Firewall health、Network rule hit count 等、表示されるメトリックを時間範囲・集計とともに確認します。全体的な稼働確認には使えますが、1 フローの許可・到達の証明にはしません。

### 6.8 原因を宣言してから、1 か所だけ修正する

次の形式で講師に説明し、対象設定を特定します。

> 「対象フローは ______。baseline との差分は ______。  
> その証拠は ______ 画面の ______。  
> NSG / 宛先サービスについては ______ を確認した。  
> このため ______ が原因と判断し、______ を正常時の値 ______ に戻す。」

1. baseline との差分を生んだ設定だけを修正します。
2. 保存成功と設定反映を確認します。
3. Spoke 間の直接 Peering、`Any → Any Allow`、NSG の取り外し、新規 VM への交換などで迂回しないでください。
4. 原因が分からない場合は、下の段階的ヒントを 1 つずつ使います。

### 6.9 復旧を再テストする

1. Next hop と Source NIC の Effective Routes を更新し、正常時と一致することを確認。
2. `[DateTime]::UtcNow.ToString('o')` で復旧後のテスト開始 UTC を記録してから、VM 1 → VM 2 の **新規 TCP 接続 + HTTP 応答**を再確認。
3. VM 2 → VM 1 も新規接続で再確認。
4. Connection troubleshoot を同じ条件で再実行し、到達性の復旧を確認。
5. Firewall の該当 Allow を、ログ到着後に確認。**復旧後の再テスト開始 UTC 時刻以降**に絞り、baseline の古い Allow ではなく今回の通信であることを確認します。未到着なら再確認予定を残します。
6. 実施した修正値、復旧時刻、証跡を記録し、講師と振り返ります。

### 調査・復旧記録表

| 項目 | 記録 |
|---|---|
| 症状 / 発生時刻 / 影響方向 | |
| Source / Destination / Protocol / Port | |
| 原因候補 1 / 確認する画面 / 観測結果 | |
| 原因候補 2 / 確認する画面 / 観測結果 | |
| baseline との具体的な差分 | |
| NSG / ゲスト OS / Firewall の切り分け | |
| 特定した原因 / なぜ失敗するか | |
| 修正リソース / 設定項目 / 修正前後の値 | |
| 再テスト結果（両方向） / 復旧時刻 | |
| 再発防止案（例: 経路変更のレビュー、baseline 管理） | |

### 段階的ヒント（必要なものだけ開く）

<details>
<summary>Hint 1: 通信結果と経路は別々に確認する</summary>

到達性の失敗だけでは原因の位置は分かりません。送信元 NIC に対して Azure が選択する Next hop を baseline と比較してください。

</details>

<details>
<summary>Hint 2: 有効な経路と、その設定元を対応付ける</summary>

相手 IP に最も具体的に一致する経路の Prefix、Source、Next hop を確認します。その結果を生んだ Route Table と Subnet の関連付けに戻ってください。

</details>

<details>
<summary>Hint 3: 広い経路があっても、最長 Prefix が選ばれる</summary>

`0.0.0.0/0` の存在だけで通信経路は保証されません。相手宛てのより具体的な経路と、その転送先の意味を確認してください。

</details>

## Checkpoint

- [ ] 症状と原因を区別し、画面・時刻・値を記録した。
- [ ] Next hop / Effective Routes / Effective Security Rules を baseline と比較した。
- [ ] 原因となる設定と失敗の因果関係を説明した。
- [ ] 必要最小限の変更で復旧し、双方向 TCP/80・HTTP・Connection troubleshoot を再確認した。

## Expected Result

正常時と同じ構成・通信状態に戻ります。設定をたまたま当てるのではなく、**証拠に基づく原因特定**を説明できます。

## Key Concept

「接続できない」は症状です。原因は、観測結果から検証して特定します。修正が正しく保存されたことと、実通信が復旧したことは、別々に確認します。

## Troubleshooting Tip

結果が変わらない場合は、対象 Subscription / RG / NIC、反映待ち、古いタブの表示、既存の TCP 接続を確認します。一度に複数の設定を変えると因果関係が分からなくなります。

## Optional Challenge

Lab 6 の復旧と記録が終わった人だけ、以下へ進んでください。

---

[前のパート: Lab 5 - Validate connectivity and routing](./05-validate-connectivity-and-routing.md) | [次のパート: Optional Challenges](./07-optional-challenges.md)
