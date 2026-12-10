# BOSS FINDER のコミットに関する個人情報保護ルール

このルールは、新規チャット・新規開発環境・新規クローン・作業再開を含むすべての作業に適用する。コミットの Author・Committer やファイル、コミットメッセージ、PR、ログに本名、個人メールアドレス、個人を特定できるローカルパス、認証情報を含めない。検出した実値は作業報告、ログ、新規ファイルに転載しない。

## 作業開始時の設定

このリポジトリのルートで、リポジトリ単位の設定を行う。新規 Codex 環境や新規クローンでは、初回のコミット・push より前に実行する。フックと起動時の確認には Git 2.36 以上と Python 3.9 以上を使う。

```sh
git config --local user.name micanbatake-code
git config --local user.email 365357380+micanbatake-code@users.noreply.github.com
git config --local user.useConfigOnly true
git config --local core.hooksPath .githooks
```

`user.*`、`author.*`、`committer.*` の設定元と優先順位を確認する。system・global・local・worktree・command の設定、`include`・`includeIf`、`git -c`、`--author`、フック、`GIT_AUTHOR_*`・`GIT_COMMITTER_*`・`EMAIL`・`GIT_CONFIG_*`・`GIT_DIR`・`GIT_WORK_TREE` による上書きも確認する。ログに出す情報は設定のスコープ、変数名、一致・不一致に限る。

作業を開始・再開するたびに、次の確認をリポジトリのルートで実行する。Git が実際に両フックを呼び出せることを、コミットやネットワーク接続を発生させず確認できる。

```sh
test "$(git config --get core.hooksPath)" = .githooks &&
  test -x .githooks/pre-commit &&
  test -x .githooks/pre-push &&
  git hook run pre-commit &&
  git hook run pre-push -- origin . </dev/null
```

確認に失敗した場合は設定と上書き元を修正して再確認する。`--no-verify` や `core.hooksPath` の一時上書きで検査を回避しない。動作確認にはローカルの使い捨てリポジトリと架空の氏名・メールアドレスを使う。

## 必須の確認タイミング

| タイミング | 確認する内容 |
| --- | --- |
| コミット前 | `pre-commit` が選択された Author・Committer を検査する。ステージ済みの差分とコミットメッセージも確認する。 |
| コミット後 | 作成・修正・取り込みを行ったコミットに実際に記録された Author・Committer を確認する。 |
| push 前 | `pre-push` が各送信先の現在の履歴との差分に含まれる全コミットの両識別情報と、注釈付きタグの tagger を検査する。送信先の旧オブジェクトがローカルにない場合や新規ブランチ・タグでは、送信元から到達できる履歴全体を検査する。差分、メッセージ、タグ名、注釈も確認する。 |
| PR 作成前 | 最新のベースと PR の先端を使い、`git rev-list <base>..<head>` が返す全コミットの両識別情報と差分、PR のタイトル・本文を確認する。 |
| マージ前 | 最新のベースと先端で全コミットを再確認し、必須の `Commit identity` が当該 PR の最新リビジョンで成功していることを確認する。マージ方法で新規コミットが生成される場合は、その Author・Committer にもこのルールを適用する。 |

コミットの検査には mailmap で変換する書式を避け、`git show -s --format='%an <%ae>%n%cn <%ce>' <sha>` の結果を表示せず比較する。最初の行が Author、次の行が Committer。開発者の両方の識別情報は上記の名前と noreply の完全一致を求める。GitHub が実際に作成したコミットの Committer は、GitHub API で web-flow の署名が有効と確認できた場合に限り、`GitHub <noreply@github.com>` を許可する。ローカルの `pre-push` でこの例外を照合する場合は、認証済みの `gh` が必要です。

不一致、個人情報の混入、確認不能のいずれかがあれば、コミット作成、push、PR 作成、マージを中止する。公開設定の変更やリモート履歴の書き換えは個別の承認を得る。
