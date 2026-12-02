[目次](../Azure-Networking-Lab-Guide.md) | [全体設計と準備](./00-overview.md) | [参考資料](./09-references.md)

---

# 演習 5 - 接続とルーティングの検証

## 目的

正常通信と経路の証拠を集め、演習 6 で比較する **正常時の基準** を作成します。

## 構成と現在の状態

全リソースと双方向 UDR が完成しています。ここで成功を確認できない場合は演習 6 を開始せず、講師と設定を修正します。

## 所要時間

25 分。

## 学習内容

- ゲスト上の実通信と Azure が選択する経路を分けて確認する方法
- ネクスト ホップと有効なルートの使い分け
- ファイアウォールのログで「実際に到達し許可された」証拠を確認する方法

## Azure portal での操作手順

### 5.1 両方向の実通信を確認する

**IP の確認:** 以下のコマンドは VM 1 = `10.1.0.4`、VM 2 = `10.2.0.4` の例です。各 VM の概要で実際の IP を確認し、異なる場合だけ置き換えてください。

1. Bastion 内の VM 1 の PowerShell で実行します。

```powershell
Test-NetConnection "10.2.0.4" -Port 80 -InformationLevel Detailed
curl.exe --noproxy "*" --fail --connect-timeout 5 --max-time 10 "http://10.2.0.4/"
if ($LASTEXITCODE -ne 0) { throw 'VM1 to VM2 HTTP failed.' }
```

2. `TcpTestSucceeded: True` と、次の HTTP 応答を確認します。`Response from:` の後ろが **接続先の VM 2** の名前であれば、VM 2 の IIS から応答が返っています。

```text
Response from: vm-spoke2-xxx
```

`xxx` は自分の識別子に読み替えます。表示されるのは Windows のコンピューター名（最大 15 文字）のため、長いリソース名では末尾の識別子が省略される場合があります。接続先 VM の PowerShell で `$env:COMPUTERNAME` を実行した値と照合してください。大文字・小文字は問いません。

3. VM 2 からも同様に実行します。

```powershell
Test-NetConnection "10.1.0.4" -Port 80 -InformationLevel Detailed
curl.exe --noproxy "*" --fail --connect-timeout 5 --max-time 10 "http://10.1.0.4/"
if ($LASTEXITCODE -ne 0) { throw 'VM2 to VM1 HTTP failed.' }
```

4. `TcpTestSucceeded: True` と、今度は **接続先の VM 1** の名前が返ることを確認します。

```text
Response from: vm-spoke1-xxx
```

ping / ICMP は本演習の許可条件ではありません。ping の失敗だけでネットワーク障害と判断しないでください。

### 5.2 ネクスト ホップで送出先を確かめる

1. Network Watcher → `ネクスト ホップ`。
2. ソース = VM 1 / NIC 1、ソース IP アドレス = `<VM1_PRIVATE_IP>`、宛先 IP アドレス = `<VM2_PRIVATE_IP>` → 実行。
3. 次を記録します。

| 出力 | 正常時の期待値 |
|---|---|
| ネクスト ホップの種類 | `VirtualAppliance` / 仮想アプライアンス |
| ネクスト ホップ IP | **`<FW_PRIVATE_IP>` と一致** |
| ルート テーブル ID | `rt-spoke1-xxx` のリソース ID |

4. VM 2 / `<VM2_PRIVATE_IP>` → `<VM1_PRIVATE_IP>` も実行。IP は同じファイアウォール、ルート テーブルは `rt-spoke2-xxx`。

![VM 1 から VM 2 宛てのネクスト ホップが VirtualAppliance となり、ファイアウォールのプライベート IP を示す結果](files/image-23.png)

> **ネクスト ホップで分かるのは、設定上の転送先**
>
> 宛先 IP に対して、Azure がどこへ通信を送るかを確認する画面です。実際にパケットを送って接続を確かめるテストではありません。相手への接続は `curl`、ファイアウォールを通ったことはログで確認します。[S6]

### 5.3 NIC の有効なルートを確認する

1. VM 1 → ネットワーク / ネットワーク設定 → NIC 名をクリック。
2. NIC → `有効なルート`（ヘルプ / サポートとトラブルシューティング配下など。リソース内検索も利用）。
3. VM が実行中であることを確認し、更新。
4. 次の **アクティブ / 有効な経路**を探します。画面に出るソース名はユーザー / 既定 / 仮想ネットワーク ピアリング等、表示に差があります。

**VM 1 の NIC**

| ソース | 宛先プレフィックス | ネクスト ホップの種類 | ネクスト ホップ IP |
|---|---|---|---|
| ユーザー | `10.2.0.0/16` | 仮想アプライアンス | `<FW_PRIVATE_IP>` |
| ユーザー | `0.0.0.0/0` | 仮想アプライアンス | `<FW_PRIVATE_IP>` |
| システム / ピアリング | `10.0.0.0/16` | 仮想ネットワーク ピアリング | 空欄等 |

**VM 2 の NIC**

VM 2 でも同じ手順で NIC の「有効なルート」を開き、次を確認します。

| ソース | 宛先プレフィックス | ネクスト ホップの種類 | ネクスト ホップ IP |
|---|---|---|---|
| ユーザー | `10.1.0.0/16` | 仮想アプライアンス | `<FW_PRIVATE_IP>` |
| ユーザー | `0.0.0.0/0` | 仮想アプライアンス | `<FW_PRIVATE_IP>` |
| システム / ピアリング | `10.0.0.0/16` | 仮想ネットワーク ピアリング | 空欄等 |

5. 各 NIC の有効なルートを、スクリーンショットまたはダウンロードで保存します。

![VM 1 の NIC の有効なルートで、スポーク 2 宛てと既定ルートがファイアウォールを指すことを確認](files/image-24.png)

> **VM に適用されている Azure 側の経路を確認する**
>
> 「有効なルート」には、自分で設定した UDR と Azure のシステムルートがまとめて表示されます。Windows の `route print` は VM 内部の経路を表示するため、この画面と同じ情報ではありません。

### 5.4 ファイアウォールの実トラフィックのログを確認する

1. 両 VM の PowerShell で次のコマンドを実行します。5 秒間隔で 10 回、新しい HTTP 接続を発生させます。先頭に表示される UTC 開始時刻（末尾が `Z`）を、方向ごとに記録してください。宛先 IP が実際の値と異なる場合は置き換えます。

**VM 1 → VM 2**

```powershell
[DateTime]::UtcNow.ToString('o')
for ($i = 1; $i -le 10; $i++) {
    Write-Host "Request $i/10"
    curl.exe --noproxy "*" --fail --connect-timeout 5 --max-time 10 "http://10.2.0.4/"
    if ($LASTEXITCODE -ne 0) { throw 'VM1 to VM2 HTTP failed.' }
    if ($i -lt 10) { Start-Sleep -Seconds 5 }
}
```

**VM 2 → VM 1**

```powershell
[DateTime]::UtcNow.ToString('o')
for ($i = 1; $i -le 10; $i++) {
    Write-Host "Request $i/10"
    curl.exe --noproxy "*" --fail --connect-timeout 5 --max-time 10 "http://10.1.0.4/"
    if ($LASTEXITCODE -ne 0) { throw 'VM2 to VM1 HTTP failed.' }
    if ($i -lt 10) { Start-Sleep -Seconds 5 }
}
```

> **通信を繰り返したあと、ログの反映を待つ**
>
> 各リクエストで相手 VM の `Response from:` が返ることを確認します。通信を繰り返しても、ログがすぐ反映されるとは限りません。次のクエリで結果が出ない場合は、数分待って再実行します。初回は最大 30 分程度かかる場合があります。

2. Azure portal → `law-aznet-lab-xxx` → ログ。
3. シンプルモードの画面なら KQL モード / クエリエディターに切り替えます。
4. 次の KQL の **`<FW_RESOURCE_ID>` を演習 3 のリソース ID 全体に、`<VM1_PRIVATE_IP>` / `<VM2_PRIVATE_IP>` を各 VM の概要で確認した IP に置き換えてから**実行します。プレースホルダーを残すと該当ログを取得できません。列名は構造化ログの `AZFWNetworkRule` 用です。[S10]

```kusto
AZFWNetworkRule
| where TimeGenerated > ago(30m)
| where _ResourceId =~ "<FW_RESOURCE_ID>"
| where (SourceIp == "<VM1_PRIVATE_IP>" and DestinationIp == "<VM2_PRIVATE_IP>")
    or (SourceIp == "<VM2_PRIVATE_IP>" and DestinationIp == "<VM1_PRIVATE_IP>")
| where Protocol =~ "TCP" and DestinationPort == 80
| project TimeGenerated, SourceIp, SourcePort, DestinationIp, DestinationPort,
          Protocol, Action, ActionReason, RuleCollection, Rule, _ResourceId
| order by TimeGenerated desc
```

5. 自分の `afw-hub-xxx` の `_ResourceId`、該当の送信元 / 宛先、`Action = Allow`、作成した規則名を確認します。
6. **今回記録した開始時刻以降の**両方向の新規接続のログを保存。以前の許可だけを見て今回の成功としないでください。応答パケットの各々に別規則のログが出ることを合否条件にしません。
7. テーブルがまだない、または結果がない場合は、診断設定の保存時刻・カテゴリ・ワークスペース・リソース固有・検索時間を確認します。初回反映待ちと実際の未到達を区別してください。

障害時・復旧後は検索範囲の使い回しに注意してください。上の `where TimeGenerated > ago(30m)` を、`where TimeGenerated >= datetime(記録したUTC開始時刻)` に置き換えると、その再テスト以降に限定できます。`記録したUTC開始時刻` は説明用の文字列なので、実行前に実際の `Z` 付き時刻に置き換えます。たとえば UTC の出力が `2026-12-01T06:10:00.0000000Z` なら `datetime(2026-12-01T06:10:00.0000000Z)` です。例示の日付をそのまま使用しないでください。

構造化ログの初回反映は最大 30 分程度かかる場合があります。診断設定は当日の演習 3.4 で作成し、演習 4 の操作と正常時の基準記録に待ち時間を重ねます。遅延があれば、通信 / ネクスト ホップ / 有効なルートの正常時の基準を先に保存し、**ログだけは「未確認・理由・再確認時刻」を記録**して講師に報告します。予備時間等で再確認し、存在しないログを成功扱いにはしません。

### 5.5 Observability Agent と対話する（任意）

Observability Agent を利用できる環境で、自然言語によるログ検索を試します。利用できない場合は、このパートを省略して構いません。

1. Observability Agent を開き、次のプロンプトをコピーして送信します。`fw-hub-xxx` は実際のファイアウォール名（本演習では `afw-hub-xxx`）に置き換えてください。対象を聞かれたら、本演習のサブスクリプション、RG、ワークスペースと両 VM のプライベート IP を指定します。

```prompt
fw-hub-xxx で、直近30分の VM 1 → VM 2 の TCP/80 通信ログを調べてください。許可・拒否、適用された規則名、記録時刻を示してください。
```

2. 回答の送信元・宛先、許可／拒否、規則名、記録時刻を、5.4 の KQL で取得したログと照合します。

> **エージェントの回答もログで確かめる**
>
> 対象の取り違えやログの反映待ちがあると、期待した結果が得られない場合があります。「ログがない」という回答だけで、通信が失敗したとは判断しません。

### 5.6 通信経路と証拠を対応付ける

| 主張 | Azure portal 等で対応する証拠 | その証拠だけでは分からないこと |
|---|---|---|
| ソース VM が相手に新規接続した | Bastion 内の Test-NetConnection / curl | 全中継点の一覧 |
| ワークロードサブネットに UDR が適用された | ルート テーブルのサブネットとソース NIC の有効なルート | ファイアウォールが実際に受信したか |
| Azure はファイアウォールに送ろうとする | ネクスト ホップ = 仮想アプライアンス、IP = ファイアウォールのプライベート IP | その IP で応答・転送できるか |
| ファイアウォールを実際に通り許可された | ファイアウォールのネットワーク規則ログ、対象フローの許可 / 規則名 | 宛先サービスの最終応答 |
| 宛先が HTTP を返した | curl に相手 VM 名、宛先の IIS localhost / 待ち受け | 別宛先の経路 |
| 復路もファイアウォールを指す | 反対側 NIC の有効なルート / ネクスト ホップ | 同じ TCP 接続のパケット単位の完全な追跡 |

**ソース → UDR → Azure Firewall → 宛先** を、1 枚の図や traceroute だけで断定せず、上記を組み合わせて説明してください。

> **正常時の結果を自由な形式で残す**
>
> 演習 6 で比較できるよう、両方向の通信結果・経路・ログをメモやスクリーンショットで残してください。形式は自由です。ログの記録にはテスト時刻も添え、認証情報が映り込まないようにします。

一般インターネットへのアクセスは本編の成功条件ではありません。管理用以外に広い許可は追加しないでください。

## 確認項目

- [ ] 双方向の TCP/80 と、相手 VM 名を含む HTTP 応答が成功。
- [ ] 双方向のネクスト ホップが、同じ実測ファイアウォールのプライベート IP。
- [ ] 各 NIC の相手スポーク `/16` がアクティブのユーザー定義ルート。
- [ ] ファイアウォールの許可を確認。未到着なら未確認であることを明記して講師に連絡。
- [ ] 正常時の基準を保存。**通信が未成功なら演習 6 に進まない。**

## 期待する結果

正常状態を再現でき、通信結果と構成上の経路を対応付けて説明できます。

## 重要な考え方

**設定・実効状態・実トラフィックは異なる観測対象**です。複数の独立した証拠で結論を補強します。

## トラブルシューティングのヒント

ネクスト ホップが正しくても失敗する場合、NSG、ファイアウォール ポリシー、IIS / Windows ファイアウォール、復路を確認します。ログがないだけでファイアウォールの拒否と断定しないでください。

## 発展課題

時間外の発展演習に進む前に、正常時の基準が両方向そろっていることを確認してください。

---

[前のパート: 演習 4 - ルーティングの設定](./04-configure-routing.md) | [次のパート: 演習 6 - 接続障害の調査と復旧](./06-troubleshoot-connectivity-failure.md)
