[目次](../Azure-Networking-Lab-Guide.md) | [全体設計と準備](./00-overview.md) | [参考資料](./09-references.md)

---

# Cleanup

**Estimated Time: 10 分（Azure 側の削除完了待ちは超過する場合があります）**

1. 必要な baseline・復旧記録を保存します。パスワード等は保存しません。
2. Optional Challenges の設定が残っていないことを確認します。
3. 講師から環境保持の指示がなければ、Portal → Resource groups → **自分の `rg-aznet-lab-xxx`** を開きます。
4. Resource 一覧を見て、Firewall、Bastion、VM、Disk、Public IP、workspace が自分専用か確認します。
5. **Delete resource group / リソース グループの削除** → 正確な RG 名を入力 → 削除確認。
6. 通知と Resource groups 一覧を更新し、削除完了を確認します。失敗時は Deployment / Activity log の対象エラー、Resource lock、依存リソースを確認して講師に連絡します。
7. Lab 1 で先行デプロイした Firewall と、各 Spoke の Developer リソースも削除対象です。Lab 1 で記録した実名 / RG を照合し、専用 RG 外に作成されていた場合は講師が所有者を確認して、その専用リソースだけを削除します。Developer が無料でも残置しません。受講者に削除権限がない場合、講師が責任を持って削除します。
8. `NetworkWatcherRG` は他の利用者と共用の場合があります。**削除しないでください。** 本 Lab 用に専用作成した補助リソースを消す必要があれば、講師が対象と所有者を確認して実施します。
9. 別 RG に誤作成した Disk / Public IP / workspace 等がないか、自分の作成履歴と照合します。他の利用者のリソースは削除しません。

**Expected Result:** 本 Lab 専用の課金リソースが削除されています。VM の Stop / Deallocate だけで完了にしないでください。Cost Management への反映は遅れることがあります。

---

[前のパート: Optional Challenges](./07-optional-challenges.md) | [次のパート: 参考資料](./09-references.md)
