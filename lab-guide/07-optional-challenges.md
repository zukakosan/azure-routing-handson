[目次](../Azure-Networking-Lab-Guide.md) | [全体設計と準備](./00-overview.md) | [参考資料](./09-references.md)

---

# Optional Challenges

本編の 240 分には含めません。**1 問ずつ**実施し、毎回 baseline に戻してから次へ進みます。作業前に変更箇所と元の値を記録します。

## Challenge 1: NSG Failure と Routing Failure を比較する

**目安: 10～15 分 / Objective:** 経路が正常でも NSG で接続に失敗することを確認します。

1. 双方向の正常通信と Next hop を再確認。
2. `nsg-spoke2-xxx` → Inbound security rules → Add。
3. Name = `Deny-Lab-HTTP-xxx`、Priority = **105**、Source = IP Addresses / `10.1.1.4/32`、Source port = `*`、Destination = IP Addresses / `10.2.1.4/32`、Destination port = `80`、Protocol = TCP、Action = Deny。
4. 保存成功後、Effective Security Rules に新しい Deny が反映されたことを確認。VM 1 から **新しい** curl 接続を実行し失敗を確認します。既存接続では変化が見えない場合があります。
5. Connection troubleshoot、Next hop、Effective Routes、Effective Security Rules、IP flow verify を調べます。
6. 期待: Next hop と UDR は正常時と同じ、宛先 Inbound の `Deny-Lab-HTTP-xxx` が原因として観測される。
7. 追加した **`Deny-Lab-HTTP-xxx` だけ**を削除。
8. 双方向の新規 TCP/80 と HTTP 応答を再確認。

**Key Concept:** Routing は転送先、NSG は許可・拒否です。NSG Priority 105 は既存 Allow の 110 より先に評価されます。Firewall ログに Allow があっても、宛先 NSG で止まる可能性があります。

**診断結果の読み方:** Port scanner は送信元 VM とは別のプラットフォーム検査です。今回の Deny は `10.1.1.4` にだけ一致し、プラットフォーム送信元には `Allow-NW-PortProbe-xxx` が残るため、Port scanner が成功しても矛盾ではありません。対象フローの Connectivity と NSG diagnostic / IP flow verify を見て切り分けます。

## Challenge 2: Route Table を外すと、なぜ両 Spoke に届かないのか

**目安: 10～15 分 / Objective:** Peering の非推移性と、Subnet 関連付けの意味を再確認します。

1. 本編の正常通信と関連付けを保存。
2. `vnet-spoke1-xxx` → Subnets → snet-workload-xxx → Route table を **None** に変更して Save。NSG は外しません。
3. VM 1 から VM 2 へ新規 HTTP 接続を試します。
4. VM 1 の Next hop / Effective Routes と、Hub 宛ての経路を比較します。
5. 期待: Spoke 2 宛ての User route が消え、本構成では RFC1918 の System Route により Next hop = None。Hub への Peering は残ります。
6. Gateway や別の経路を追加せず、Subnet の Route table を **`rt-spoke1-xxx`** に戻して Save。
7. 双方向の TCP/80 と HTTP、Next hop を再確認します。

**注意:** この操作では管理用の `/0` も外れるため、Run Command や拡張機能の外向き通信にも影響し得ます。復旧は VM 内ではなく Azure Portal の Subnet 設定で行えます。Developer の接続先は同じ Spoke の VM であり、Hub の Peering 経路ではありません。管理接続の結果も記録し、接続できなくても Portal から元の関連付けへ戻します。

**考察:** `to-spoke2-via-fw-xxx` の `/16` だけを削除し、`default-via-fw-xxx` の `/0` を残した場合、本構成では Firewall に転送され続ける場合があります。「ルートを 1 本削除すれば必ず障害になる」とは限りません。実際に選択される経路を見て判断してください。

---

[前のパート: Lab 6 - Troubleshoot a connectivity failure](./06-troubleshoot-connectivity-failure.md) | [次のパート: Cleanup](./08-cleanup.md)
