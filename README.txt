にょきっと予定管理 v3.0.0

■ 今回の整理・強化
・全機能横断検索：Ctrl + K または / キー。機能ライブラリ、実行アクション、ルーティン、予定、実績、設定項目を検索できます。
・サイドバーを「予定を管理」「毎日のリズム」「コレクション」「アプリ」の4グループに整理。各グループは折りたたみ可能で、状態を保存します。
・設定カードを折りたたみ可能にし、よく使う通知・モーション設定以外は初期状態で格納。空白を減らして一覧性を改善します。
・実績100種類、XP・レベルアップ、初回チュートリアル、通知、予定管理など既存機能は維持。
・実行可能な操作プリセットを2,000件から2,000件へ拡張（今回500件追加）。既存機能エンジンを呼び出す設定・操作プロファイル集です。

■ 全機能検索
上部の検索ボタン、Ctrl + K、または / キーで検索パレットを開きます。機能名・説明・カテゴリ・予定名・実績名・設定名を横断検索し、選択すると該当画面・設定・操作を開きます。実行アクションは選択後に対応する既存処理を呼び出します。

■ ナビゲーション
サイドバーは4つのカテゴリに分類されています。見出しを押すと展開・格納できます。設定カードにも折りたたみ機能を追加し、開閉状態は保存されます。検索から設定を開くと、該当カードが自動展開されます。

■ 既存機能
予定管理、繰り返し予定、通知音・ポップアップ反復、確認後の音声応答、集中タイマー、外部iCalendar読み取り専用連携、JSON/CSV/ICS/HTML/Markdown入出力、バックアップ、10テーマ、習慣、インサイト、ルーティン集、機能ライブラリ、実績100種類、XP・レベルアップ、初回チュートリアル、パーティクル、モーション設定、320種類のUIマイクロインタラクションを維持します。

■ Windows EXE化
Windows 10/11、Python 3.10以上で build_exe.bat を実行してください。dist\NyoNyoPlanner\NyoNyoPlanner.exe が生成されます。関連ファイルを含むフォルダー全体を使用してください。Inno Setup 7.1.1以降を導入後、build_installer.bat でインストーラーを作れます。

■ データ保存
アプリ管理データはインストール先の data フォルダー以下。アンインストール時も data フォルダーは削除しません。旧版データは不足分のみ移行します。

■ カタログ数の説明
機能ライブラリは1,200項目、ルーティンは500件、実行アクションは2,000件です。実行アクションは2,000個の独立プログラムではなく、既存処理を呼び出す設定・操作プリセットです。機能ライブラリ内の「開発候補」は未実装案であり、動作する機能ではありません。

■ EXEの注意
開発環境はLinuxのためWindows用EXEはこのZIP内でコンパイルされていません。Windows上でbuild_exe.batを実行して生成してください。


v3.0.0 UI ORGANIZATION
- Sidebar navigation is grouped into four collapsible sections; the current section expands automatically.
- Ctrl+K or / opens universal search across pages, settings, plans, routines, achievements, feature library entries, and 2,000 runnable action presets.
- Settings panels are independently collapsible; notification and acknowledgement settings remain visible by default.
- Achievement search is available on the achievement screen.
- Existing 100 achievements, XP progression, first-run tutorial, notifications, focus timer, routines, data operations, themes, and calendar feed integration are retained.
- This build contains 2,000 action presets in total (500 added in v3.0.0). Presets reuse existing feature engines and are not 2,000 independent modules.
- Windows EXE and installer must be built on Windows using build_exe.bat and build_installer.bat.


v3.0.0 — UI CLARITY UPDATE
- Rebuilt the settings page as a category-based workspace (Notifications, Appearance & motion, App behavior, Data & connections).
- Added a dedicated settings search; matching rows are filtered and the correct category opens from global search.
- Replaced positional label localization with control-ID-based Japanese/English labels to prevent labels drifting onto unrelated controls.
- Replaced decorative English-only labels on Japanese screens with clear Japanese descriptions; English mode retains English labels.
- Removed the multicolumn masonry layout that caused irregular gaps and confusing reading order. Settings now use a stable single-column panel layout.
- Increased key typography, control heights, text contrast, and responsive wrapping across all pages.
- Added 500 action presets (2,500 total) using supported existing handlers.
