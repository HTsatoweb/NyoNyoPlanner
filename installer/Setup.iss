#define MyAppName "にょきっと予定管理"
#define MyAppVersion "3.0.0"
#define MyAppPublisher "NYO-NYO Planner"
#define MyAppExeName "NyoNyoPlanner.exe"

[Setup]
AppId={{B9E7F840-6F71-4A95-9AF3-2B5D90E2A3C1}
AppName={#MyAppName}
AppVersion={#MyAppVersion}
AppPublisher={#MyAppPublisher}
DefaultDirName={localappdata}\Programs\NyoNyoPlanner
DefaultGroupName={#MyAppName}
DisableProgramGroupPage=yes
PrivilegesRequired=lowest
OutputDir=..\Output
OutputBaseFilename=NyoNyoPlannerSetup_3.0.0
SetupIconFile=..\assets\NyoNyoPlanner.ico
UninstallDisplayIcon={app}\NyoNyoPlanner.exe
WizardStyle=modern dynamic polar includetitlebar hidebevels
WizardImageFile=..\assets\InstallerWizard.png
WizardImageFileDynamicDark=..\assets\InstallerWizard.png
WizardSmallImageFile=..\assets\InstallerSmall.png
WizardSmallImageFileDynamicDark=..\assets\InstallerSmall.png
WizardImageBackColor=#172742
WizardImageBackColorDynamicDark=#172742
WizardSmallImageBackColor=#172742
WizardSmallImageBackColorDynamicDark=#172742
WizardSizePercent=110,110
Compression=lzma2/ultra64
SolidCompression=yes
ArchitecturesInstallIn64BitMode=x64
MinVersion=10.0
CloseApplications=yes
RestartApplications=no
Uninstallable=yes
UsePreviousAppDir=yes
DisableWelcomePage=no
DisableDirPage=no
DisableReadyPage=no
DisableFinishedPage=no
UninstallDisplayName={#MyAppName}
AppMutex=Local\NYO_NYO_PLANNER_V30

[Languages]
Name: "japanese"; MessagesFile: "compiler:Languages\Japanese.isl"

[Tasks]
Name: "desktopicon"; Description: "デスクトップにショートカットを作成する（Ctrl + Alt + N）"; GroupDescription: "起動オプション:"; Flags: checkedonce

[Dirs]
Name: "{app}\data"; Flags: uninsneveruninstall
Name: "{app}\data\logs"; Flags: uninsneveruninstall
Name: "{app}\data\temp"; Flags: uninsneveruninstall
Name: "{app}\data\backups"; Flags: uninsneveruninstall
Name: "{app}\data\exports"; Flags: uninsneveruninstall
Name: "{app}\data\webview2"; Flags: uninsneveruninstall
Name: "{app}\data\pip-cache"; Flags: uninsneveruninstall

[Files]
Source: "..\dist\NyoNyoPlanner\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
Name: "{group}\{#MyAppName}"; Filename: "{app}\{#MyAppExeName}"; WorkingDir: "{app}"; IconFilename: "{app}\{#MyAppExeName}"; Comment: "NYO-NYO PLANNER"
Name: "{autodesktop}\{#MyAppName}"; Filename: "{app}\{#MyAppExeName}"; WorkingDir: "{app}"; IconFilename: "{app}\{#MyAppExeName}"; HotKey: "ctrl+alt+n"; Tasks: desktopicon; Comment: "Ctrl + Alt + N で起動"
Name: "{group}\保存フォルダー"; Filename: "{app}\data"
Name: "{group}\アンインストール"; Filename: "{uninstallexe}"

[Run]
Filename: "{app}\{#MyAppExeName}"; Description: "{#MyAppName} を起動する"; WorkingDir: "{app}"; Flags: postinstall nowait skipifsilent

[UninstallDelete]
; The user-owned data folder is deliberately retained on uninstall.
Type: filesandordirs; Name: "{app}\__pycache__"

[Messages]
WelcomeLabel1=にょきっと予定管理 v3.0.0 のセットアップへようこそ
WelcomeLabel2=予定・集中・習慣・実績を、設定をカテゴリ別に整理し、必要な項目だけを表示できるワークスペースに。%n%n初回起動時には6ステップのガイドを表示します。実績100個とXPレベルを引き継ぎ、カテゴリ別メニュー、設定カテゴリ、設定専用検索、全機能横断検索を利用できます。Ctrl + Kで予定・設定・実績・ルーティン・機能・2,500件の操作プリセットを検索できます。%n%nデスクトップショートカットを作成すると Ctrl + Alt + N で起動できます。
SelectDirLabel3=アプリ本体のインストール先を選択してください。%n%n予定・設定・ログ・実績は、インストール先の data フォルダーに保存されます。
FinishedHeadingLabel=セットアップが完了しました
FinishedLabel=にょきっと予定管理をインストールしました。%n%n最初の起動ではチュートリアルが始まります。サイドバーはカテゴリごとに折りたため、Ctrl + Kで予定・設定・実績・ルーティン・機能・2,500件の操作プリセットを横断検索できます。データは通常のアンインストールでは削除されません。
