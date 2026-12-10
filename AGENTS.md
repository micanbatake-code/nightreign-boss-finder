# BOSS FINDER のコミットに関する個人情報保護ルール

このルールは、新規チャット・新規開発環境・新規クローン・作業再開を含むすべての作業に適用する。コミットの Author・Committer やファイル、コミットメッセージ、PR、ログに本名、個人メールアドレス、個人を特定できるローカルパス、認証情報を含めない。検出した実値は作業報告、ログ、新規ファイルに転載しない。

## 作業開始時の設定

このリポジトリのルートで、リポジトリ単位の設定を行う。

```sh
git config --local user.name micanbatake-code
git config --local user.email 365357380+micanbatake-code@users.noreply.github.com
git config --local user.useConfigOnly true
```

`user.*`、`author.*`、`committer.*` の設定元と優先順位を確認する。system・global・local・worktree・command の設定、`include`・`includeIf`、`git -c`、`--author`、フック、`GIT_AUTHOR_*`・`GIT_COMMITTER_*`・`EMAIL`・`GIT_CONFIG_*`・`GIT_DIR`・`GIT_WORK_TREE` による上書きも確認する。ログに出す情報は設定のスコープ、変数名、一致・不一致に限る。

コミット前に `git var GIT_AUTHOR_IDENT` と `git var GIT_COMMITTER_IDENT` の両方を、実値を表示せず確認する。Bash で次の確認を実行できる。

```bash
expected='micanbatake-code <365357380+micanbatake-code@users.noreply.github.com>'
for role in AUTHOR COMMITTER; do
  if ! actual=$(git var "GIT_${role}_IDENT" 2>/dev/null) ||
     [[ $actual != "$expected "* ]]; then
    printf 'Git %s の設定が承認済みの識別情報と一致しません。\n' "$role" >&2
    exit 1
  fi
done
```

## 必須の確認タイミング

| タイミング | 確認する内容 |
| --- | --- |
| コミット前 | 有効な Author・Committer、ステージ済みの差分、コミットメッセージを確認する。 |
| コミット後 | 作成・修正・取り込みを行ったコミットに実際に記録された Author・Committer を確認する。 |
| push 前 | 送信先の最新参照と比較し、対象ブランチ・タグから追加で到達可能になる全コミットの両識別情報、差分、メッセージを確認する。タグを作る場合はタグ名、tagger、注釈も確認する。 |
| PR 作成前 | 最新のベースと PR の先端を使い、`git rev-list <base>..<head>` が返す全コミットの両識別情報と差分、PR のタイトル・本文を確認する。 |
| マージ前 | 最新のベースと先端で全コミットを再確認し、必須の `Commit identity` が当該 PR の最新リビジョンで成功していることを確認する。マージ方法で新規コミットが生成される場合は、その Author・Committer にもこのルールを適用する。 |

コミットの検査には mailmap で変換する書式を避け、`git show -s --format='%an <%ae>%n%cn <%ce>' <sha>` の結果を表示せず比較する。最初の行が Author、次の行が Committer。開発者の両方の識別情報は上記の名前と noreply の完全一致を求める。GitHub が実際に作成したコミットの Committer は、GitHub API で web-flow の署名が有効と確認できた場合に限り、`GitHub <noreply@github.com>` を許可する。今回の履歴修復で親 SHA が変わった既存の GitHub コミットは、修復前に検証した GitHub の Committer 表記を維持する。

不一致、個人情報の混入、確認不能のいずれかがあれば、コミット作成、push、PR 作成、マージを中止する。公開設定の変更やリモート履歴の書き換えは個別の承認を得る。
