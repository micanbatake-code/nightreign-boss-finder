# BOSS FINDER. · STEP 05 / UI Ver.1.2.1

ELDEN RING NIGHTREIGN「深き夜」の観測から標的を絞り込む、非公式のファンメイドツールです。

## 起動

ZIPを展開し、JavaScriptが動作するブラウザで `offline.html` を開きます。画面・判定・データを内蔵しており、サーバーは不要です。iPhoneやチャットアプリのファイルプレビューでは、JavaScript実行が制限される場合があります。

通常版は、展開先ディレクトリで `python3 -m http.server 3000` を実行し、同じ端末で `http://localhost:3000/` を開きます。

## ホーム画面への追加とオフライン利用

HTTPSで配信された通常版をiPhoneのSafariで開き、共有メニューの「ホーム画面に追加」を選びます。「Webアプリとして開く」が表示される場合はオンにします。対応するChromium系ブラウザでも、ブラウザのメニューからインストールできます。

初回はオンラインで起動して、オフライン用ファイルが保存されるまで待ちます。次回の起動や再読み込みから、通信なしで判定できます。端末の設定などでサイトデータが消えた場合は、オンラインで開き直してください。単体HTML版は引き続きZIPから単独で利用できます。

旧バージョンから更新する場合は、オンラインで一度開いてから、開いているアプリ画面とブラウザタブをすべて閉じて開き直します。

v1.1.1では、iOSのホーム画面から起動したときに限り、画面上端にWebKitのステータスバー描画用の固定背景を表示します。ステータスバー指定は従来の `default` のままです。まず既存アイコンから更新を確認し、更新後もブラーが残る場合は、Safariからホーム画面に新規追加した場合と比較してください。ステータスバーの指定を変更した場合に、追加時の設定が既存アイコンに残るという報告があります。 [iOS web app top blur](https://github.com/rexdotsh/ios-pwa-top-blur)

## UI Ver.1.2.1

DAY 01、DAY 02、RAID、EVENTを上から縦に配置し、夜の王の候補10体を下部固定の5列×2段で表示します。弱点は主・副それぞれのSVGサークルで表示します。 `presentation.mjs` はUI用の弱点、色、SVG、表示文言を管理します。弱点は候補判定に影響しません。

起動時は通常判定モードです。ヘッダーの「逆引き」スイッチをオンにし、下部の夜の王を1体選ぶと、出現し得るDAY 01・DAY 02のボス、襲撃、突発イベントを確認できます。各候補は個別に判定しており、すべての組み合わせが成立するわけではありません。襲撃と突発イベントは同じ出撃では択一です。金枠は未検証の候補です。

ナメレスの日程は出現パターンが未解明のため、未検証の組み合わせを含みます。「新たなる脅威」は大空洞の発生報告に基づく未検証の候補として表示します。

同じ画面でモードを切り替えると、それぞれの選択状態が復元されます。RESETは現在のモードの選択だけを解除します。ページを再読み込みすると通常判定モードに戻ります。両モードと切替時の画像は、キャッシュ済みのPWAと単体HTMLでオフライン利用できます。

### 神攻略wikiとの弱点照合

「夜の王一覧」の「有効」列および「耐性一覧」を照合し、指定された全10体の表示属性が記載と両立することを確認しました。ナメレスの炎はwikiの第1段階の補足にあります。UIでは確定仕様どおり聖・雷を表示します。グノスターの炎、フルゴールの雷などは「耐性一覧」の特殊効果欄にも記載があります。リブラの聖・炎はwikiの「有効」列では括弧付きです。主・副の選定にはUIの確定仕様を使用しています。 [夜の王一覧](https://kamikouryaku.net/nightreign_eldenring/?%E5%A4%9C%E3%81%AE%E7%8E%8B#hc70905c) · [耐性一覧](https://kamikouryaku.net/nightreign_eldenring/?%E5%A4%9C%E3%81%AE%E7%8E%8B#f6b06dab)

## 判定と検証

STEP 04の判定エンジンとデータをそのまま収録しています。判定データの出典は神攻略wikiです。[判定仕様書](judgment-spec.md) に各判定条件の確認箇所、折り畳みの確認状況、記載の食い違いを記録しています。DAY 01を選ぶと、DAY 02の確認済み候補を黒枠で表示します。薄い金枠は未検証で選択可能、灰色のボタンは選択不可です。金枠の夜の王カードをタップすると、未検証の理由を表示します。

情報源リンクは別画面で開きます。iOSでホーム画面から起動した場合は、iOSが開き先を決めます。アプリ内のブラウザ画面が開いたときは、その画面のブラウザで開く操作を利用できます。メニューにその操作がない場合は、URLをコピーしてブラウザに貼り付けます。

- `node tests/engine.test.mjs` で判定テストを実行。
- `python tests/audit-wiki.py /path/to/saved-html` でHTMLとデータを照合。Pythonに `lxml` が必要です。仕様書に記載のwiki4ページを `lords`、`deep`、`raid`、`events` のファイル名で保存して指定します。テストはネットワーク通信を行いません。
- `node tests/compare-prototype.mjs` で自作のSTEP 03とSTEP 04の候補・判定状態の差を再集計。
- ローカル配信中に `node tests/browser.test.mjs http://localhost:3000/` でChromiumの通常判定と逆引きを検証。単体HTMLの検証ではURLの末尾に `offline.html` を指定し、`BOSS_FINDER_TEST_OFFLINE=1` を設定すると読み込み後の通信を遮断できます。既存ディレクトリを `BOSS_FINDER_SCREENSHOTS` に指定するとレビュー用画像を保存します。
- `node tests/compare-step04.mjs /path/to/boss-finder-step04` で現行画面の全21,888入力の判定とDAY 02の全323件、およびエンジンとデータのバイト一致を検証。
- `node tests/build-offline.mjs` で通常版から `offline.html` を再生成。
- 配信ファイルやService Workerを変更したら、単体HTML版を再生成した後に `node tests/build-pwa.mjs` を実行し、配信用キャッシュのバージョンと整合性ハッシュを更新します。
- UI Ver.1.2.1で、モード切替時のダフネを正式SD素材に更新しました。画像を差し替える際は、`assets/daphne-normal.webp` と `assets/daphne-reverse.webp` のファイル名を維持し、上記の順序で両方のビルドを実行します。

## 開発経緯

既存のボス判別ツールを参考に、ゲームプレイ中の操作性と視認性を重視した自分用のツールとして開発しました。

判定データは神攻略wikiの情報をもとに整理し、判定ロジックおよびUIは独自に構築しています。

## 開発の参考資料

- 開発の着想。 [NIGHTREIGN ボス判別ツール](https://katsuobushifpga.github.io/web-tools/nightreign-boss-checker/) · [作者の開発記事](https://blog.k-bushi.com/post/tech/game/nightreign-boss-checker/)
- STEP 02で公開画面をデザインの参考にした資料。 [BUFF CALC.](https://micanbatake-code.github.io/nightreign-atk-checker/)
