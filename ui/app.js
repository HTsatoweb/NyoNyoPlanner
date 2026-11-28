(() => {
  'use strict';
  const $ = (selector) => document.querySelector(selector);
  const $$ = (selector) => Array.from(document.querySelectorAll(selector));
  let state = { events: [], settings: {}, stats: {} };
  let activeView = 'home';
  let listFilter = 'active';
  let toastTimer = null;
  let audioContext = null;
  const selectedEventIds = new Set();
  let visibleEventIds = [];
  let calendarCursor = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  let selectedCalendarDate = localDateString();
  let featurePage = 0;
  let routinePage = 0;
  const ROUTINE_PAGE_SIZE = 24;
  const featurePageSize = 40;
  const ACTION_PAGE_SIZE = 24;
  let actionPage = 0;
  let activeSmartFilter = null;
  let favoriteFeatures = new Set();
  try { favoriteFeatures = new Set(JSON.parse(localStorage.getItem('nyonyo-feature-favorites') || '[]')); } catch (_) {}
  let focusDurationSeconds = 25 * 60;
  let focusRemainingSeconds = focusDurationSeconds;
  let focusEndAt = null;
  let focusInterval = null;
  let focusStartedAt = null;
  let commandSelection = 0;
  let tutorialStep = 0;
  let achievementFilter = 'all';
  let achievementPage = 0;
  let achievementSearch = '';
  let navGroupState = {}; 
  const ACHIEVEMENT_PAGE_SIZE = 20;
  let achievementPresentationQueue = [];
  let achievementPresentationBusy = false;
  let levelUpAutoCloseTimer = null;
  const queuedAchievementIds = new Set();
  const queuedLevelNumbers = new Set();
  let particleFrame = 0;
  let particleCtx = null;
  let ambientParticles = [];
  let lastParticleWidth = 0;
  let lastParticleHeight = 0;
  const jaWeekdays = ['日','月','火','水','木','金','土'];
  const tips = [
    '予定をひとつずつ。今日のペースで進めましょう。',
    '小さな予定も、書き出すと頭がすっきりします。',
    '次の一歩が見えたら、それだけで十分前進。',
    '休憩も大切な予定のひとつです。'
  ];
  const themeNames = {
    mint: 'ミント＆ラベンダー', lavender: 'ラベンダー', forest: 'フォレスト',
    sakura: 'さくら', midnight: 'ミッドナイト', ocean: 'オーシャン',
    sunset: 'サンセット', mono: 'モノクロ', cream: 'クリーム', cyber: 'サイバー'
  };

  const en = {
    navHome: 'Dashboard', navAll: 'All plans', navSettings: 'Settings',
    workspace: 'WORKSPACE', quickNote: 'QUICK NOTE', quickTitle: 'Keep it simple, keep it flowing.',
    quickCopy: 'Save a plan here before it slips your mind.', status: 'Reminder monitor running',
    homeEyebrow: 'YOUR DAY, WELL ORGANIZED', homeTitle: 'Make today feel ', homeHighlight: 'organized.',
    add: 'Add plan', registered: 'Active plans', registeredFoot: 'Plans still to come', today: "Today's plans",
    todayFoot: 'Your schedule for today', upcoming: 'Upcoming', upcomingFoot: 'Stay ahead of your plans',
    schedule: "Today's timeline", seeAll: 'See all', timelineHint: 'Check how your day flows', next: 'UP NEXT',
    nextCaption: 'Next plan', nextEmpty: 'Add a plan to get started', nextEmptyMeta: 'Your next plan will appear here',
    nextLabel: 'NEXT EVENT', dailyTip: 'A little note',
    allTitle: 'All your ', allHighlight: 'plans.', allSub: 'Review, search, sort, and manage every plan in one place.',
    search: 'Search plans and notes...', sortDate: 'Soonest first', sortDateDesc: 'Latest first', sortTitle: 'Name A–Z', sortCreated: 'Recently added',
    import: '↑ Import file', exportJSON: 'Save JSON', exportCSV: 'Save CSV', exportICS: 'Save ICS', exportHTML: 'Save HTML', exportMD: 'Save Markdown', active: 'Active', all: 'All', completed: 'Completed',
    settingsTitle: 'Make it ', settingsHighlight: 'yours.', settingsSub: 'Fine-tune voice, sounds, popups, background behavior, language, and appearance.',
    empty: 'No plans to show', emptySearch: 'Try changing your search or filter.', emptyStart: 'Add a plan and it will appear here.',
    edit: 'Edit', done: '✓ Done', delete: 'Delete', completedTag: 'Completed', repeatNone: 'One-time', repeatDaily: 'Daily', repeatWeekly: 'Weekly',
    todayEmpty: 'No plans for today yet.', todayEmptyHint: 'Use “Add plan” to create one.', noMemo: 'No notes', snoozed: 'Snooze scheduled',
    saved: 'Saved ✓', autoSaved: 'Settings are saved automatically', importDone: 'plans imported', importSkipped: 'skipped',
    footer: 'Your plans are stored on this PC',
    navCalendar: 'Calendar', navHabits: 'Habits', navFocus: 'Focus', navInsights: 'Insights', navFeatures: 'Feature Lab', navActions: 'Action studio',
  };
  const ja = {
    navHome: 'ダッシュボード', navAll: 'すべての予定', navSettings: '通知の設定',
    workspace: 'メニュー', quickNote: 'クイックメモ', quickTitle: '小さく整えて、軽やかに。',
    quickCopy: '思いついた予定は、忘れる前にここへ。', status: '通知モニター稼働中',
    homeEyebrow: 'YOUR DAY, WELL ORGANIZED', homeTitle: '今日を、気持ちよく', homeHighlight: '整える。',
    add: '予定を追加', registered: '登録中の予定', registeredFoot: 'これからの予定', today: '今日の予定',
    todayFoot: '今日のスケジュール', upcoming: '今後の予定', upcomingFoot: '先の予定も見通しよく',
    schedule: '今日のタイムライン', seeAll: 'すべて見る', timelineHint: '予定の流れをチェック', next: 'UP NEXT',
    nextCaption: '次の予定', nextEmpty: '予定を追加してみましょう', nextEmptyMeta: '次の予定がここに表示されます',
    nextLabel: 'NEXT EVENT', dailyTip: 'ひとこと',
    allTitle: 'すべての', allHighlight: '予定。', allSub: '日付ごとに整理して、検索・並べ替え・一括読み込みができます。',
    search: '予定名・メモを検索...', sortDate: '日時が近い順', sortDateDesc: '日時が遠い順', sortTitle: '名前順', sortCreated: '登録した順',
    import: '↑ ファイルから読み込む', exportJSON: 'JSON保存', exportCSV: 'CSV保存', exportICS: 'ICS保存', exportHTML: 'HTML保存', exportMD: 'Markdown保存', active: '未完了', all: 'すべて', completed: '完了済み',
    settingsTitle: '自分好みに', settingsHighlight: 'カスタマイズ。', settingsSub: '声・通知音・ポップアップ・バックグラウンド動作・言語・画面デザインを細かく調整できます。',
    empty: '表示する予定がありません', emptySearch: '検索条件を変えてみてください。', emptyStart: '新しい予定を追加すると、ここに一覧表示されます。',
    edit: '編集', done: '✓ 完了', delete: '削除', completedTag: '完了', repeatNone: '単発', repeatDaily: '毎日', repeatWeekly: '毎週',
    todayEmpty: '今日はまだ予定がありません。', todayEmptyHint: '右上の「予定を追加」から登録できます。', noMemo: 'メモはありません', snoozed: '再通知予約中',
    saved: '保存しました ✓', autoSaved: '設定は自動保存されます', importDone: '件を読み込みました', importSkipped: '件をスキップ',
    footer: '予定データはこのPCに保存されます',
    navCalendar: 'カレンダー', navHabits: '習慣トラッカー', navFocus: '集中タイマー', navInsights: 'インサイト', navFeatures: '機能ライブラリ', navActions: '実行アクション',
  };

  function lang() { return state.settings?.language === 'en' ? 'en' : 'ja'; }
  function tr(key) { return (lang() === 'en' ? en : ja)[key] ?? ja[key] ?? key; }
  function localDateString(date = new Date()) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  function parseDateTime(dateStr, timeStr) {
    const [y, m, d] = String(dateStr || '').split('-').map(Number);
    const [hh, mm] = String(timeStr || '00:00').split(':').map(Number);
    return new Date(y || 2000, (m || 1) - 1, d || 1, hh || 0, mm || 0, 0);
  }
  function occurrenceDate(event, now = new Date()) {
    const start = parseDateTime(event.date, event.time);
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const base = new Date(start.getFullYear(), start.getMonth(), start.getDate());
    if (event.repeat === 'daily') {
      const day = base > today ? new Date(base) : new Date(today);
      const candidate = new Date(day.getFullYear(), day.getMonth(), day.getDate(), start.getHours(), start.getMinutes());
      if (candidate < now && day.getTime() === today.getTime()) day.setDate(day.getDate() + 1);
      return day;
    }
    if (event.repeat === 'weekly') {
      const weekdays = Array.isArray(event.repeat_days) && event.repeat_days.length
        ? [...new Set(event.repeat_days.map(Number).filter(day => Number.isInteger(day) && day >= 0 && day <= 6))].sort((a,b)=>a-b)
        : [(base.getDay() + 6) % 7];
      for (let offset = 0; offset < 14; offset++) {
        const candidateDay = new Date(today);
        candidateDay.setDate(today.getDate() + offset);
        if (candidateDay < base || !weekdays.includes((candidateDay.getDay() + 6) % 7)) continue;
        const candidate = new Date(candidateDay.getFullYear(), candidateDay.getMonth(), candidateDay.getDate(), start.getHours(), start.getMinutes());
        if (candidate >= now || offset > 0) return candidateDay;
      }
      return new Date(today.getFullYear(), today.getMonth(), today.getDate()+7);
    }
    return base;
  }
  function nextDateTime(event, now = new Date()) {
    const day = occurrenceDate(event, now);
    const source = parseDateTime(event.date, event.time);
    return new Date(day.getFullYear(), day.getMonth(), day.getDate(), source.getHours(), source.getMinutes());
  }
  function formatDate(dateStr, options = {}) {
    const date = new Date(`${dateStr}T12:00:00`);
    return new Intl.DateTimeFormat(lang() === 'en' ? 'en-US' : 'ja-JP', options).format(date);
  }
  function escapeHTML(value) {
    return String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function repeatLabel(repeat) {
    return repeat === 'daily' ? tr('repeatDaily') : repeat === 'weekly' ? tr('repeatWeekly') : tr('repeatNone');
  }
  function setRepeatDaysVisibility(seedIfEmpty = false) {
    const visible = $('#event-repeat').value === 'weekly';
    $('#repeat-days-row').hidden = !visible;
    if (visible && seedIfEmpty && !$$('[data-repeat-day]:checked').length) {
      const d = new Date(`${$('#event-date').value || localDateString()}T12:00:00`);
      const weekday = (d.getDay() + 6) % 7;
      const target = $(`[data-repeat-day="${weekday}"]`);
      if (target) target.checked = true;
    }
  }
  function notify(message) {
    $('#toast-message').textContent = message;
    $('#toast').classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => $('#toast').classList.remove('show'), 2800);
  }
  function applyLanguage() {
    const isEn = lang() === 'en';
    document.documentElement.lang = isEn ? 'en' : 'ja';
    const prefixInput = $('#speech-prefix');
    if (prefixInput) {
      if (isEn && prefixInput.value === '予定のお知らせです。') prefixInput.value = 'A reminder for you.';
      if (!isEn && prefixInput.value === 'A reminder for you.') prefixInput.value = '予定のお知らせです。';
    }
    $('#language-select').value = isEn ? 'en' : 'ja';
    $('#nav-home-label').textContent = tr('navHome');
    $('#nav-all-label').textContent = tr('navAll');
    $('#nav-settings-label').textContent = tr('navSettings');
    $('#nav-routines-label').textContent = isEn ? 'Routine library' : 'ルーティン集';
    $('#nav-calendar-label').textContent = tr('navCalendar');
    $('#nav-habits-label').textContent = tr('navHabits');
    $('#nav-focus-label').textContent = tr('navFocus');
    $('#nav-insights-label').textContent = tr('navInsights');
    $('#nav-achievements-label').textContent = isEn ? 'Achievements' : '実績・バッジ';
    $('#nav-features-label').textContent = tr('navFeatures');
    $('#nav-actions-label').textContent = tr('navActions');
    if ($('#tutorial-backdrop')?.classList.contains('show')) renderTutorialStep();
    const sidebarLabels = $$('.sidebar-label');
    if (sidebarLabels[0]) sidebarLabels[0].textContent = tr('workspace');
    if (sidebarLabels[1]) sidebarLabels[1].textContent = tr('quickNote');
    $('.tip-title').textContent = tr('quickTitle');
    $('.tip-copy').textContent = tr('quickCopy');
    $('.status-indicator').innerHTML = `<span class="status-pulse"></span>${tr('status')}`;
    $('.welcome-row .eyebrow').innerHTML = '<span class="eyebrow-line"></span>' + tr('homeEyebrow');
    $('.welcome-row h1').innerHTML = `${tr('homeTitle')}<span class="title-highlight">${tr('homeHighlight')}</span>`;
    $('#add-event-top').innerHTML = `<span class="plus-symbol">＋</span>${tr('add')}<span class="button-arrow">↗</span>`;
    const statLabels = $$('.stat-label');
    const statFoots = $$('.stat-foot');
    [tr('registered'), tr('today'), tr('upcoming')].forEach((v,i)=>{ if(statLabels[i]) statLabels[i].textContent=v; });
    [tr('registeredFoot'), tr('todayFoot'), tr('upcomingFoot')].forEach((v,i)=>{ if(statFoots[i]) statFoots[i].textContent=v; });
    $('.agenda-panel .section-kicker').textContent = isEn ? 'YOUR SCHEDULE' : 'YOUR SCHEDULE';
    $('.agenda-panel h2').textContent = tr('schedule');
    $('#show-all-home').innerHTML = `${tr('seeAll')} <span>→</span>`;
    $('.agenda-date-strip span').textContent = tr('timelineHint');
    $('.next-caption').textContent = tr('nextCaption');
    $('.countdown-caption').textContent = tr('nextLabel');
    $('.tip-card-title').textContent = tr('dailyTip');
    const allHeading = $('#view-all h1');
    allHeading.innerHTML = `${tr('allTitle')}<span class="title-highlight">${tr('allHighlight')}</span>`;
    $('#view-all .welcome-sub').textContent = tr('allSub');
    $('#add-event-all').innerHTML = `<span class="plus-symbol">＋</span>${tr('add')}<span class="button-arrow">↗</span>`;
    $('#event-search').placeholder = tr('search');
    const sort = $('#event-sort');
    if (sort) {
      const labels = [tr('sortDate'), tr('sortDateDesc'), tr('sortTitle'), tr('sortCreated')];
      Array.from(sort.options).forEach((o,i)=>{ if(labels[i]) o.textContent=labels[i]; });
    }
    $('#import-events').textContent = tr('import');
    $('#export-json').textContent = tr('exportJSON');
    $('#export-csv').textContent = tr('exportCSV');
    $('#export-ics').textContent = tr('exportICS');
    $('#export-html').textContent = tr('exportHTML');
    $('#export-md').textContent = tr('exportMD');
    $$('.filter-pill').forEach((b)=>{ b.textContent = b.dataset.filter === 'active' ? tr('active') : b.dataset.filter === 'completed' ? tr('completed') : tr('all'); });
    $('#view-settings h1').innerHTML = `${tr('settingsTitle')}<span class="title-highlight">${tr('settingsHighlight')}</span>`;
    $('#view-settings > .welcome-sub').textContent = tr('settingsSub');
    const settingCardCopy = {
      motion: ['モーション・パーティクル','Motion & particles','画面の動きや細かな光の粒を調整します','Tune interface motion and subtle ambient particles'],
      language: ['言語・表示','Language & display','アプリの表示言語を切り替えます','Choose the language used across the app'],
      acknowledgement: ['確認後の音声','Acknowledgement voice','通知中は読み上げず、確認ボタンを押したあとだけ返答します','Do not speak while a reminder is pending; reply only after acknowledgement'],
      notification: ['通知音・ポップアップ','Notification sound & popup','家族がいる場所でも使いやすい控えめな通知に調整します','Configure gentle reminders for shared spaces'],
      background: ['バックグラウンド・起動','Background & startup','画面を閉じたときの動作とWindows起動時の設定です','Configure tray behavior and Windows startup'],
      effects: ['操作時の効果音','Interface sound effects','ボタン操作に小さな音を付けます','Add subtle sounds to button interactions'],
      calendar: ['他のカレンダーと連携','Calendar connections','Google カレンダーや Outlook の予定を読み込みます','Subscribe to Google Calendar, Outlook, and iCalendar feeds'],
      'appearance-theme': ['画面デザイン','Appearance','アプリ全体の色とテーマを変更します','Change the colors and theme of the app'],
      backup: ['データ保護・バックアップ','Data & backups','予定・設定・集中記録をまとめて保管します','Back up plans, settings, and focus sessions']
    };
    Object.entries(settingCardCopy).forEach(([key,values])=>{
      const card=$(`#view-settings [data-setting-card="${key}"]`); if(!card)return;
      const title=card.querySelector('.settings-card-heading h2'); const desc=card.querySelector('.settings-card-heading p');
      if(title)title.textContent=values[isEn?1:0]; if(desc)desc.textContent=values[isEn?3:2];
    });
    const settingControlCopy = {
      'motion-intensity':['アニメーションの強さ','Animation intensity'],
      'ambient-particles-enabled':['背景パーティクルを表示','Show ambient particles'],
      'ambient-particle-density':['パーティクルの密度','Particle density'],
      'language-select':['表示言語','Display language'],
      'speech-enabled':['確認後に「確認しました」と読み上げる','Speak “Acknowledged” after confirmation'],
      'speech-voice':['読み上げる声','Voice'],
      'speech-read-details':['確認後に予定名も読み上げる','Include plan title after confirmation'],
      'acknowledgement-sound-enabled':['音声が使えないとき確認音を鳴らす','Play a confirmation tone if speech is unavailable'],
      'speech-prefix':['確認後に読み上げる言葉','Acknowledgement phrase'],
      'speech-rate':['読み上げ速度','Speaking speed'],
      'speech-volume':['読み上げ音量','Speech volume'],
      'notification-repeat-enabled':['確認するまで通知音とポップアップを繰り返す','Repeat sound and popup until acknowledged'],
      'notification-repeat-interval':['繰り返し間隔','Repeat interval'],
      'notification-environment':['通知する場所・音量プリセット','Notification environment & volume preset'],
      'sound-enabled':['通知音を鳴らす','Play notification sound'],
      'notification-audio-mode':['通知方法','Notification method'],
      'sound-profile':['通知音の種類','Notification sound'],
      'sound-volume':['通知音の音量','Notification volume'],
      'popup-position':['ポップアップの表示位置','Popup position'],
      'popup-size':['ポップアップの大きさ','Popup size'],
      'auto-close':['自動で閉じるまで','Auto-close delay'],
      'popup-animation':['スライドアニメーション','Slide animation'],
      'popup-show-details':['ポップアップにメモを表示','Show notes in popup'],
      'popup-opacity':['ポップアップの透明度','Popup opacity'],
      'snooze-minutes':['再通知までの時間','Snooze interval'],
      'quiet-hours-enabled':['おやすみ時間を有効にする','Enable quiet hours'],
      'quiet-hours-start':['おやすみ開始','Quiet-hours start'],
      'quiet-hours-end':['おやすみ終了','Quiet-hours end'],
      'close-to-tray':['×で閉じたときトレイに常駐','Minimize to tray when closed'],
      'autostart-enabled':['Windowsサインイン時に自動起動','Start automatically at Windows sign-in'],
      'start-hidden':['自動起動時は画面を表示しない','Start hidden in tray'],
      'ui-sound-enabled':['操作音を有効にする','Enable interface sounds'],
      'ui-sound-profile':['操作音の種類','Interface sound'],
      'ui-sound-volume':['操作音の音量','Interface sound volume'],
      'calendar-name':['カレンダー名','Calendar name'],
      'calendar-url':['iCalendar / ICS URL','iCalendar / ICS URL'],
      'calendar-sync-minutes':['自動同期の間隔','Automatic sync interval']
    };
    Object.entries(settingControlCopy).forEach(([id,labels])=>{
      const control=$(`#${id}`); if(!control)return;
      const form=control.closest('.form-setting'); const row=control.closest('.setting-row');
      const label=form?.querySelector('.setting-name[for]') || row?.querySelector('.setting-name') || $(`#view-settings label.setting-name[for="${id}"]`);
      if(label)label.textContent=labels[isEn?1:0];
    });
    const settingDescriptionCopy = {
      'ambient-particles-enabled':['小さな光の粒が背景をゆっくり漂います','Small light particles drift slowly in the background'],
      'speech-enabled':['通知中は読み上げず、確認後に一度だけ返答します','Do not speak while the reminder is pending; reply once after acknowledgement'],
      'speech-read-details':['ONにすると、確認後に予定名も続けて読み上げます','When enabled, the plan title is spoken after acknowledgement'],
      'acknowledgement-sound-enabled':['音声合成を使えない場合だけ、小さな確認音を1回鳴らします','Play one soft acknowledgement tone only if speech is unavailable'],
      'speech-rate':['ゆっくりから速めまで調整できます','Adjust from slower to faster speech'],
      'speech-volume':['確認メッセージの音量を調整します','Adjust the acknowledgement voice volume'],
      'notification-repeat-enabled':['予定名は読み上げず、確認されるまで通知音を繰り返します','Do not read the plan title; repeat the tone until acknowledged'],
      'sound-enabled':['確認ボタンを押すまで通知音を繰り返します','Repeat the notification tone until you acknowledge'],
      'sound-volume':['通知音だけの音量を調整します','Adjust notification sound volume only'],
      'popup-animation':['画面の端から滑らかに表示します','Slide smoothly in from the screen edge'],
      'popup-show-details':['通知カードに予定のメモを表示します','Show plan notes on the reminder card'],
      'popup-opacity':['透明度を調整して読みやすさを保ちます','Adjust transparency while keeping text readable'],
      'quiet-hours-enabled':['指定した時間はポップアップのみ表示し、音を停止します','During quiet hours, show the popup without sound'],
      'close-to-tray':['右上の×で閉じても、通知の監視を続けます','Keep reminders running in the system tray when closed'],
      'autostart-enabled':['Windowsにサインインしたとき自動で起動します','Launch automatically when you sign in to Windows'],
      'start-hidden':['画面を開かず、通知領域で静かに起動します','Start quietly in the system tray'],
      'ui-sound-enabled':['ボタン操作に短い効果音を付けます','Play a short sound when buttons are pressed'],
      'ui-sound-volume':['操作音だけの音量を調整します','Adjust interface sound volume']
    };
    Object.entries(settingDescriptionCopy).forEach(([id,copy])=>{
      const control=$(`#${id}`); const desc=control?.closest('.setting-row')?.querySelector('.setting-desc');
      if(desc)desc.textContent=copy[isEn?1:0];
    });
    const setCopy=(selector,jaText,enText)=>{const node=$(selector);if(node)node.textContent=isEn?enText:jaText;};
    setCopy('#motion-help','「おだやか」は動きを抑え、「いきいき」は表示演出を強めます。','Calm reduces motion; Playful makes transitions more expressive.');
    setCopy('#language-help','メニュー、予定一覧、設定項目の表示言語を切り替えます。','Changes the language used by menus, plans, and settings.');
    setCopy('#sound-help','短く控えめな通知音です。PC本体の音量にも影響されます。','Short, gentle tones. The PC master volume also applies.');
    setCopy('#settings-warning','アプリを完全終了すると予定監視も停止します。右上の×は終了ではなく、通知領域にしまう操作です。','Choosing Exit from the tray menu stops reminders. The window close button hides the app in the tray.');
    const settingsSearch=$('#settings-page-search-input');
    if(settingsSearch){settingsSearch.placeholder=isEn?'Search setting names and descriptions…':'設定名・説明を検索...';settingsSearch.setAttribute('aria-label',isEn?'Search setting names and descriptions':'設定名と説明を検索');}
    const categoryLabels={notifications:['通知','Notifications'],appearance:['見た目・動き','Appearance & motion'],behavior:['アプリの動作','App behavior'],data:['データ・連携','Data & connections'],all:['すべて','All settings']};
    $$('[data-settings-filter]').forEach(button=>{const v=categoryLabels[button.dataset.settingsFilter];if(v)button.textContent=v[isEn?1:0];});
    setCopy('#settings-workspace-title','設定カテゴリ','Settings categories');
    setCopy('#settings-search-clear','検索をクリア','Clear search');
    setCopy('#settings-result-count','設定項目を整理して表示','Settings organized by category');
    const navGroupTitles = $$('.nav-group-title');
    const navGroupJa = ['予定を管理','毎日のリズム','コレクション','アプリ'];
    const navGroupEn = ['Plans','Daily rhythm','Collections','App'];
    navGroupTitles.forEach((node,i)=>{node.textContent=(isEn?navGroupEn:navGroupJa)[i]||node.textContent;});
    const globalSearchText = $('.global-search-text');
    if(globalSearchText) globalSearchText.textContent = isEn ? 'Search features, plans & settings…' : '機能・予定・設定を検索...';
    $('#global-search-trigger')?.setAttribute('aria-label',isEn?'Search features, plans, settings and achievements':'機能・予定・設定・実績を検索');
    const commandSearch = $('#command-search');
    if(commandSearch) commandSearch.placeholder = isEn ? 'Search anything… (e.g. add a plan)' : '操作を検索...（例：予定を追加）';
    const commandDialog = $('.command-palette');
    if(commandDialog) commandDialog.setAttribute('aria-label',isEn?'Search menu':'コマンドメニュー');
    const commandHint = $('.command-hint');
    if(commandHint) commandHint.textContent = isEn ? '↑ ↓ to move · Enter to open · Ctrl + K or / to search' : '↑ ↓ で選択 ・ Enter で実行 ・ Ctrl + K または / で検索';
    $('#test-speech').textContent = isEn ? '▷ Preview acknowledgement phrase' : '▷ 確認メッセージを試聴';
    const repeatRow = $('#notification-repeat-enabled')?.closest('.setting-row');
    if (repeatRow) { const t=repeatRow.querySelector('.setting-name'); const d=repeatRow.querySelector('.setting-desc'); if(t)t.textContent=isEn?'Repeat sound and popup until acknowledged':'確認するまで通知音とポップアップを繰り返す'; if(d)d.textContent=isEn?'The plan title is not spoken while pending; the tone repeats until you acknowledge':'予定名の読み上げは行わず、ポップアップを表示したまま通知音を再生します'; }
    const repeatLabel = document.querySelector('label[for="notification-repeat-interval"]'); if(repeatLabel) repeatLabel.textContent=isEn?'Repeat interval':'繰り返し間隔';
    const intervalHelp = $('#notification-repeat-interval')?.parentElement?.querySelector('span'); if(intervalHelp) intervalHelp.textContent=isEn?'seconds after each phrase or tone':'秒（音声・音の再生が終わってから）';
    const modeLabel = document.querySelector('label[for="notification-audio-mode"]'); if(modeLabel) modeLabel.textContent=isEn?'Notification method':'通知方法';
    const modeSelect = $('#notification-audio-mode'); if(modeSelect) { const opts=isEn?['Repeat notification sound and keep popup visible','Popup only (no sound)']:['通知音を繰り返し・ポップアップを表示','音なし・ポップアップのみ']; Array.from(modeSelect.options).forEach((o,i)=>o.textContent=opts[i]||o.textContent); }
    const envSelect=$('#notification-environment'); if(envSelect) { const labels=isEn?['Shared space · very quiet','Normal','Easier to hear','Silent · popup only','Custom · manual settings']:['家族がいる場所（かなり控えめ）','標準','聞き逃しにくい','音を出さない（ポップアップのみ）','カスタム（手動設定）']; Array.from(envSelect.options).forEach((o,i)=>o.textContent=labels[i]||o.textContent); }
    const closeSelect=$('#auto-close'); if(closeSelect?.options.length) closeSelect.options[0].textContent=isEn?'Until acknowledged':'確認するまで閉じない';
    $('#test-sound').textContent = isEn ? '♫ Preview selected sound' : '♫ 選択した音を試聴';
    $('#test-notification').textContent = isEn ? '▷ Test full reminder' : '▷ 通知全体をテスト';
    $('#test-ui-sound').textContent = isEn ? '▷ Preview interface sound' : '▷ 操作音を試聴';
    $('#desktop-shortcut').textContent = isEn ? 'Create desktop shortcut' : 'デスクトップにショートカット作成';
    if ($('#open-data-folder')) $('#open-data-folder').textContent = isEn ? 'Open data folder' : '保存フォルダーを開く';
    $('#settings-saved').textContent = tr('autoSaved');
    $('#calendar-add').textContent = isEn ? '+ Add calendar' : '＋ カレンダーを追加';
    $('#calendar-sync').textContent = isEn ? 'Sync now' : '今すぐ同期';
    $('#calendar-sync-minutes').previousElementSibling.textContent = isEn ? 'Automatic sync interval' : '自動同期の間隔';
    renderIntegrations();
    $('#calendar-title').textContent = isEn ? 'Connect other calendars' : '他のカレンダーと連携';
    $('#calendar-subtitle').textContent = isEn ? 'Subscribe to Google Calendar, Outlook, and other iCalendar feeds for reminders.' : 'Google カレンダー・Outlook などの iCalendar を定期確認して通知します';
    $('#calendar-name-label').textContent = isEn ? 'Calendar name' : 'カレンダー名';
    $('#calendar-url-label').textContent = isEn ? 'iCalendar / ICS URL' : 'iCalendar / ICS URL';
    $('#calendar-name').placeholder = isEn ? 'e.g. Google Calendar' : '例：Google カレンダー';
    $('#calendar-url').placeholder = isEn ? 'https://... or webcal://...' : 'https://... または webcal://...';
    $('#calendar-privacy-note').textContent = isEn ? 'An iCal URL can reveal calendar details. Keep it private. The URL is stored on this PC.' : 'iCalのURLは予定の詳細を見られる秘密のリンクです。ほかの人に共有しないでください。同期対象URLはこのPC内に保存します。';
    const guideStrong = $$('.calendar-guide strong');
    const guideSpan = $$('.calendar-guide span');
    if (isEn) {
      if (guideStrong[0]) guideStrong[0].textContent = 'Google Calendar';
      if (guideSpan[0]) guideSpan[0].textContent = 'Settings → choose a calendar → Integrate calendar → copy “Secret address in iCal format”.';
      if (guideStrong[1]) guideStrong[1].textContent = 'Outlook';
      if (guideSpan[1]) guideSpan[1].textContent = 'Settings → Shared calendars → Publish a calendar → copy the ICS link.';
    } else {
      if (guideStrong[0]) guideStrong[0].textContent = 'Google カレンダー';
      if (guideSpan[0]) guideSpan[0].textContent = '設定 → 対象カレンダー → カレンダーの統合 →「iCal形式のシークレットアドレス」をコピー';
      if (guideStrong[1]) guideStrong[1].textContent = 'Outlook';
      if (guideSpan[1]) guideSpan[1].textContent = '設定 → 共有予定表 → 予定表の公開 → ICSリンクをコピー';
    }
    const syncSelect = $('#calendar-sync-minutes');
    Array.from(syncSelect.options).forEach((o,i) => { const jaLabels=['5分','10分','15分','30分','1時間','2時間']; const enLabels=['5 minutes','10 minutes','15 minutes','30 minutes','1 hour','2 hours']; o.textContent=(isEn?enLabels:jaLabels)[i]; });
    $('#language-help').textContent = isEn ? 'Menus, the plan list, and settings labels switch immediately.' : '選択するとメニュー・予定一覧・設定ラベルをすぐに切り替えます。';
    if ($('#view-routines h1')) $('#view-routines h1').innerHTML = isEn ? '500 <span class="title-highlight">routines.</span>' : '500の<span class="title-highlight">ルーティン。</span>';
    if ($('#view-routines .welcome-sub')) $('#view-routines .welcome-sub').textContent = isEn ? 'Choose a ready-made plan, then set its date and time before saving.' : 'よくある予定をワンクリックで入力フォームへ。日付と時刻を選んで保存できます。';
    if ($('#routine-search')) $('#routine-search').placeholder = isEn ? 'Search routine presets…' : '予定テンプレートを検索...';
    if ($('#routine-category')?.options[0]) $('#routine-category').options[0].textContent = isEn ? 'All categories' : 'すべてのカテゴリ';
    renderRoutines();
    $('#sound-help').textContent = isEn ? 'Short synthesized sounds designed to be gentle. The PC master volume also applies.' : '通知音は短く、耳に刺さりにくい合成音です。音量はPC側の音量にも連動します。';
    $('#settings-warning').textContent = isEn ? 'Choosing Exit from the tray menu stops reminder monitoring. The window close button hides the app in the tray.' : 'このアプリを「終了」すると予定監視も停止します。ウィンドウ右上の×は終了ではなく、トレイにしまう動作です。';
    if ($('#data-location')) { const mb=((Number(state.runtime?.data_size_bytes)||0)/1048576).toFixed(1); $('#data-location').textContent = (lang()==='en'?'App data folder: ':'保存データの場所：') + (state.runtime?.data_dir || 'data') + (lang()==='en'?` · ${mb} MB used`:` · 使用量 ${mb} MB`); }
    if ($('#shortcut-help')) $('#shortcut-help').textContent = lang()==='en'?'Global shortcut: Ctrl + Alt + N (desktop shortcut required)':'起動ショートカット：Ctrl + Alt + N（デスクトップショートカットが必要です）';
    $('#autostart-status').textContent = state.runtime?.autostart_enabled ? (isEn?'Automatic startup is enabled.':'Windows起動時に自動起動する設定です。') : (isEn?'Automatic startup is off.':'自動起動はオフです。オンにするとスタートアップに登録します。');
    const themeNameEn = {mint:'Mint & lavender',lavender:'Lavender',forest:'Forest',sakura:'Sakura',midnight:'Midnight',ocean:'Ocean',sunset:'Sunset',mono:'Monochrome',cream:'Cream',cyber:'Cyber'};
    $$('.theme-choice').forEach(button=>{ const b=button.querySelector('b'); const sm=button.querySelector('small'); const names= isEn?themeNameEn:themeNames; if(b) b.textContent=names[button.dataset.theme]; if(sm && isEn) sm.textContent=({mint:'Fresh and gentle colors',lavender:'Soft violet and lilac',forest:'Deep greens and leaves',sakura:'Petal pink and blush',midnight:'A deep dark workspace',ocean:'Sea blue and cyan',sunset:'Warm coral and amber',mono:'Crisp black and white',cream:'Warm paper and coffee',cyber:'Dark space with neon glow'})[button.dataset.theme]; else if(sm) sm.textContent=({mint:'軽やかでやさしい定番',lavender:'紫と淡い藤色の世界',forest:'深い森と葉のグリーン',sakura:'桜色とミルクピンク',midnight:'深い夜のダークテーマ',ocean:'青い海とシアン',sunset:'夕焼けのオレンジと珊瑚色',mono:'シャープな白・黒・グレー',cream:'温かい紙とコーヒー色',cyber:'暗い宇宙とネオンの光'})[button.dataset.theme]; });
    const optionLabels = {
      'event-repeat': isEn ? ['One-time','Daily','Weekly (selected weekdays)'] : ['繰り返さない','毎日','毎週（選択した曜日）'],
      'event-priority': isEn ? ['Normal','Low','High','Urgent'] : ['通常','低','高','最優先'],
      'event-color': isEn ? ['Theme default','Mint','Blue','Violet','Amber','Rose','Teal'] : ['テーマ標準','ミント','ブルー','バイオレット','アンバー','ローズ','ティール'],
      'event-duration': isEn ? ['15 minutes','25 minutes','30 minutes','45 minutes','1 hour','1 hour 30 minutes','2 hours','3 hours'] : ['15分','25分','30分','45分','1時間','1時間30分','2時間','3時間'],
      'event-reminder': isEn ? ['At start only','5 minutes before','10 minutes before','15 minutes before','30 minutes before','1 hour before','1 day before'] : ['予定時刻のみ','5分前','10分前','15分前','30分前','1時間前','1日前'],
      'sound-profile': isEn ? ['Gentle chime','Soft bell','Wooden pop','Glass drop','Kalimba','Warm marimba','Water drop','Soft two-note pop','Muted tone','Silent'] : ['やさしいチャイム','やわらかいベル','ぽきっ・木の音','透明なガラスの雫','カリンバ','やわらかいマリンバ','水滴・ぽちゃん','ぽこん・2音','控えめな単音','音を鳴らさない'],
      'popup-position': isEn ? ['Bottom left','Bottom right','Top left','Top right'] : ['左下（にょきっと登場）','右下','左上','右上'],
      'popup-size': isEn ? ['Compact','Standard','Large'] : ['コンパクト','標準','大きめ'],
      'auto-close': isEn ? ['Until acknowledged','10 seconds','20 seconds','25 seconds','30 seconds','45 seconds','60 seconds','90 seconds','2 minutes'] : ['確認するまで閉じない','10秒','20秒','25秒','30秒','45秒','60秒','90秒','2分'],
      'snooze-minutes': isEn ? ['1 minute','3 minutes','5 minutes','10 minutes','15 minutes','30 minutes','1 hour'] : ['1分後','3分後','5分後','10分後','15分後','30分後','1時間後'],
      'ui-sound-profile': isEn ? ['Wooden pop','Soft tick','Bubble pop','None'] : ['木のぽきっ','やわらかいコツッ','ぽこっ・泡','なし']
    };
    Object.entries(optionLabels).forEach(([id, labels])=>{ const select=$(`#${id}`); if(select) Array.from(select.options).forEach((o,i)=>{ if(labels[i]) o.textContent=labels[i]; }); });
    const setUiText=(selector,jp,en)=>{const node=$(selector);if(node)node.textContent=isEn?en:jp;};
    setUiText('.brand-caption','予定と時間を整える','TIME & PLAN ORGANIZER');
    setUiText('.breadcrumb > span','マイスペース','MY SPACE');
    setUiText('.sidebar-player-copy > span','現在のレベル','YOUR LEVEL');
    setUiText('.sidebar-main-label','メニュー','WORKSPACE');
    const noteLabel=$$('.sidebar-label').find(x=>!x.classList.contains('sidebar-main-label')); if(noteLabel)noteLabel.textContent=isEn?'QUICK NOTE':'クイックメモ';
    setUiText('#view-all > .eyebrow','すべての予定','ALL PLANS');
    setUiText('.agenda-panel .section-kicker','今日の予定','TODAY’S SCHEDULE');
    setUiText('.next-label','次の予定','UP NEXT');
    setUiText('.countdown-caption','次の予定まで','NEXT PLAN IN');
    setUiText('#view-calendar .eyebrow','月間カレンダー','MONTHLY CALENDAR');
    setUiText('.month-toolbar div span','月間表示','MONTH VIEW');
    setUiText('.selected-day-panel .section-kicker','選択した日の予定','SELECTED DAY');
    setUiText('#view-habits > .eyebrow','習慣トラッカー','HABIT TRACKER');
    setUiText('.habit-create .section-kicker','今日の習慣','TODAY’S HABITS');
    setUiText('#view-focus > .eyebrow','集中タイマー','FOCUS TIMER');
    setUiText('.focus-card .section-kicker','集中セッション','FOCUS SESSION');
    setUiText('.focus-side .section-kicker','最近の集中記録','RECENT FOCUS');
    setUiText('#view-insights > .eyebrow','週間レポート','WEEKLY OVERVIEW');
    setUiText('.insight-chart-panel .section-kicker','週間の活動','WEEKLY ACTIVITY');
    setUiText('#view-achievements > .eyebrow','実績コレクション・全100種類','100 ACHIEVEMENTS');
    setUiText('.achievement-total-card span','獲得したバッジ','BADGES UNLOCKED');
    setUiText('.player-level-copy .section-kicker','現在のレベル','YOUR PLANNER LEVEL');
    setUiText('.achievement-progress-top .section-kicker','達成の記録','YOUR JOURNEY');
    setUiText('#view-routines .eyebrow','予定テンプレート','ROUTINE TEMPLATES');
    setUiText('#view-routines .routine-hero-count span','テンプレート','READY-MADE PRESETS');
    setUiText('#view-features > .eyebrow','機能一覧','FEATURE EXPLORER');
    const featureHeading=$('#view-features h1'); if(featureHeading)featureHeading.innerHTML=isEn?'NYO-NYO <span class="title-highlight">FEATURE LIBRARY.</span>':'機能ライブラリ';
    setUiText('.feature-hero .section-kicker','このアプリを育てる','A WORKSPACE THAT GROWS WITH YOU');
    setUiText('.feature-hero-number span','機能ライブラリの項目','FEATURES IN LIBRARY');
    setUiText('#view-actions > .eyebrow','実行アクション一覧・2,500件','2,500 READY-TO-RUN ACTIONS');
    setUiText('#view-actions .routine-hero-count span','操作プリセット','READY-TO-RUN ACTIONS');
    setUiText('#view-settings > .eyebrow','設定','SETTINGS');
    const levelKicker=$('#level-up-kicker'); if(levelKicker)levelKicker.textContent=isEn?'LEVEL UP':'レベルアップ';
    const modalKicker=$('#event-modal .section-kicker'); if(modalKicker)modalKicker.textContent=isEn?'CREATE A PLAN':'予定を作成';
    const tutorialKicker=$('#tutorial-kicker'); if(tutorialKicker && !tutorialKicker.textContent.includes('/'))tutorialKicker.textContent=isEn?'GETTING STARTED':'使い方ガイド';
    renderSettingsWorkspace();
    $('.main-footer span:last-child').textContent = tr('footer');
    const modalLabels = {
      'event-title': isEn ? 'Plan title <span>required</span>' : '予定の名前 <span>必須</span>',
      'event-date': isEn ? 'Date' : '日付',
      'event-time': isEn ? 'Time' : '時刻',
      'event-repeat': isEn ? 'Repeat' : '繰り返し',
      'event-category': isEn ? 'Category' : 'カテゴリ',
      'event-priority': isEn ? 'Priority' : '優先度',
      'event-duration': isEn ? 'Duration' : '所要時間',
      'event-color': isEn ? 'Event card color' : '予定カードの色',
      'event-location': isEn ? 'Location <span class="optional-label">optional</span>' : '場所 <span class="optional-label">任意</span>',
      'event-reminder': isEn ? 'Advance reminder' : '事前通知',
      'event-url': isEn ? 'Related link <span class="optional-label">optional</span>' : '関連リンク <span class="optional-label">任意</span>',
      'event-tags': isEn ? 'Tags (comma-separated)' : 'タグ（カンマ区切り）',
      'event-checklist': isEn ? 'Checklist (one item per line)' : 'チェックリスト（1行に1項目）',
      'event-details': isEn ? 'Notes <span class="optional-label">optional</span>' : 'メモ <span class="optional-label">任意</span>'
    };
    Object.entries(modalLabels).forEach(([id,label])=>{ const node=$(`#event-modal label[for="${id}"]`); if(node) node.innerHTML=label; });
    const daysLabel=$('#repeat-days-row > .field-label'); if(daysLabel) daysLabel.textContent=isEn?'Days to notify':'通知する曜日';
    $$('[data-repeat-day]').forEach((node,index)=>{ const label=node.nextElementSibling; if(label) label.textContent=(isEn?['Mon','Tue','Wed','Thu','Fri','Sat','Sun']:['月','火','水','木','金','土','日'])[index]; });
    $('#modal-title').textContent = isEn ? 'Add a new plan' : '新しい予定を追加';
    $('#event-title').placeholder = isEn ? 'e.g. Homework, practice, shopping...' : '例：宿題をする、部活、買い物...';
    $('#event-details').placeholder = isEn ? 'Notes, things to bring, and more' : '持ち物やメモなど';
    $('#event-category').placeholder = isEn ? 'Type a category' : 'カテゴリを入力';
    $('#modal-cancel').textContent = isEn ? 'Cancel' : 'キャンセル';
    $('#save-event-button').innerHTML = isEn ? 'Save plan <span class="button-arrow">↗</span>' : '予定を保存 <span class="button-arrow">↗</span>';
  }
  async function refresh() {
    try {
      state = await window.pywebview.api.get_state();
      if (!state.settings) state.settings = {};
      render();
      loadSettings();
      applyLanguage();
      const pendingUnlocks = Array.isArray(state.pending_achievement_unlocks) ? state.pending_achievement_unlocks : [];
      const pendingLevels = Array.isArray(state.pending_level_ups) ? state.pending_level_ups : [];
      if (pendingUnlocks.length || pendingLevels.length) {
        enqueueAchievementPresentation(pendingUnlocks, pendingLevels);
      }
    } catch (error) {
      console.error(error);
      notify(lang() === 'en' ? 'Could not connect to the app' : 'アプリとの接続に失敗しました');
    }
  }
  function render() {
    const now = new Date();
    const today = localDateString(now);
    const active = state.events.filter(e => !e.completed);
    const todays = active.filter(e => e.date === today || (e.repeat === 'daily' && e.date <= today) || (e.repeat === 'weekly' && e.date <= today && (Array.isArray(e.repeat_days) && e.repeat_days.length ? e.repeat_days.includes((now.getDay() + 6) % 7) : parseDateTime(e.date, e.time).getDay() === now.getDay())));
    $('#stat-total').textContent = active.length;
    $('#stat-today').textContent = todays.length;
    $('#stat-upcoming').textContent = active.filter(e => e.date >= today || e.repeat !== 'none').length;
    $('#nav-count').textContent = active.length;
    $('#today-chip').textContent = lang()==='en' ? formatDate(today, {month:'short',day:'numeric'}) : `${now.getMonth()+1}月${now.getDate()}日`;
    $('#agenda-date-label').textContent = lang()==='en' ? formatDate(today, {weekday:'long'}) : `${jaWeekdays[now.getDay()]}曜日のスケジュール`;
    $('#welcome-date').textContent = lang()==='en'
      ? formatDate(today, {year:'numeric',month:'long',day:'numeric',weekday:'long'})
      : `${now.getFullYear()}年${now.getMonth()+1}月${now.getDate()}日（${jaWeekdays[now.getDay()]}）の予定を確認しましょう。`;
    $('#topbar-date').textContent = lang()==='en' ? formatDate(today, {year:'numeric',month:'short',day:'numeric'}) : `${now.getFullYear()}.${String(now.getMonth()+1).padStart(2,'0')}.${String(now.getDate()).padStart(2,'0')}`;
    $('#daily-tip').textContent = lang()==='en' ? ['One plan at a time. Keep a comfortable pace.','Writing things down clears your mind.','A clear next step is progress.','Rest deserves a place on your schedule.'][now.getDay()%4] : tips[now.getDay() % tips.length];
    renderToday(todays, now);
    renderNext(active, now);
    renderAllEvents();
    renderCalendar();
    renderHabits();
    renderFocusHistory();
    renderInsights();
    renderAchievements();
    renderFeatures();
    applyMicroUiPolish();
  }
  function renderToday(events, now) {
    const today = localDateString(now);
    const items = events.map(event => {
      const isToday = event.date === today || (event.repeat === 'daily' && event.date <= today) || (event.repeat === 'weekly' && event.date <= today && (Array.isArray(event.repeat_days) && event.repeat_days.length ? event.repeat_days.includes((now.getDay() + 6) % 7) : parseDateTime(event.date, event.time).getDay() === now.getDay()));
      const due = parseDateTime(today, event.time);
      return { ...event, due, isToday };
    }).filter(e => e.isToday).sort((a,b) => a.due - b.due);
    const host = $('#today-agenda');
    if (!items.length) {
      host.innerHTML = `<div class="agenda-empty"><div><div class="empty-icon">✦</div>${tr('todayEmpty')}<br>${tr('todayEmptyHint')}</div></div>`;
      return;
    }
    host.innerHTML = items.slice(0, 10).map((event, index) => `
      <div class="agenda-item">
        <div class="agenda-time">${escapeHTML(event.time)}</div><div class="agenda-rail"></div>
        <div class="agenda-info"><div class="agenda-title" title="${escapeHTML(event.title)}">${escapeHTML(event.title)}</div><div class="agenda-detail">${escapeHTML(event.details || tr('noMemo'))}</div></div>
        ${index === 0 ? `<span class="agenda-badge">${lang()==='en'?'NEXT':'次'} </span>` : ''}
      </div>`).join('');
  }
  function renderNext(events, now) {
    const candidates = events.map(e => ({ ...e, due: nextDateTime(e, now) })).filter(e => e.repeat !== 'none' || e.due >= now).sort((a,b) => a.due - b.due);
    const next = candidates[0];
    if (!next) {
      $('#next-title').textContent = tr('nextEmpty');
      $('#next-meta').textContent = tr('nextEmptyMeta');
      $('#next-countdown').textContent = '—';
      $('#next-progress-bar').style.width = '0%';
      return;
    }
    $('#next-title').textContent = next.title;
    $('#next-meta').textContent = `${formatDate(localDateString(next.due))}  ${next.time} · ${repeatLabel(next.repeat)}`;
    const diff = Math.max(0, next.due - now);
    const totalMinutes = Math.floor(diff / 60000);
    const days = Math.floor(totalMinutes / 1440);
    const hours = Math.floor((totalMinutes % 1440) / 60);
    const minutes = totalMinutes % 60;
    let countdown = days ? (lang()==='en' ? `${days}d ${hours}h` : `${days}日 ${hours}時間`) : hours ? (lang()==='en' ? `${hours}h ${minutes}m` : `${hours}時間 ${minutes}分`) : (lang()==='en' ? `${minutes}m` : `${minutes}分`);
    if (diff < 60000) countdown = lang()==='en' ? 'Soon' : 'まもなく';
    $('#next-countdown').textContent = countdown;
    const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const dayProgress = Math.min(100, Math.max(0, ((now.getTime() - startOfDay) / 86400000) * 100));
    $('#next-progress-bar').style.width = `${dayProgress}%`;
  }
  function renderAllEvents() {
    const search = ($('#event-search')?.value || '').trim().toLowerCase();
    let events = [...state.events];
    if (listFilter === 'active') events = events.filter(e => !e.completed);
    if (listFilter === 'completed') events = events.filter(e => e.completed);
    if (search) events = events.filter(e => `${e.title} ${e.details || ''} ${e.category || ''} ${(e.tags || []).join(' ')} ${e.location || ''}`.toLowerCase().includes(search));
    const categorySelect = $('#category-filter');
    if (categorySelect) {
      const selectedCategory = categorySelect.value;
      const existing = new Set(Array.from(categorySelect.options).map(option => option.value || option.textContent));
      [...new Set(state.events.map(event => String(event.category || 'その他')).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'ja')).forEach(category => {
        if (!existing.has(category)) categorySelect.add(new Option(category, category));
      });
      categorySelect.value = selectedCategory;
    }
    const categoryFilter = categorySelect?.value || '';
    const priorityFilter = $('#priority-filter')?.value || '';
    if (categoryFilter) events = events.filter(e => (e.category || 'その他') === categoryFilter);
    if (priorityFilter) events = events.filter(e => (e.priority || 'normal') === priorityFilter);
    if (activeSmartFilter) {
      const today = localDateString();
      const tomorrowDate = new Date(); tomorrowDate.setDate(tomorrowDate.getDate()+1);
      const tomorrow = localDateString(tomorrowDate);
      const limit = new Date(); limit.setDate(limit.getDate() + (activeSmartFilter.scope === 'week' ? 7 : 30));
      const limitDate = localDateString(limit);
      const now = new Date();
      const scope = activeSmartFilter.scope;
      events = events.filter(e => {
        const dateValue = String(e.date || '');
        if (scope === 'today' && !(dateValue === today || (e.repeat === 'daily' && dateValue <= today) || (e.repeat === 'weekly' && dateValue <= today && (e.repeat_days || []).includes((new Date().getDay()+6)%7))) ) return false;
        if (scope === 'tomorrow' && !(dateValue === tomorrow || (e.repeat === 'daily' && dateValue <= tomorrow) || (e.repeat === 'weekly' && dateValue <= tomorrow && (e.repeat_days || []).includes((tomorrowDate.getDay()+6)%7)))) return false;
        if (scope === 'week' && !(dateValue >= today && dateValue <= limitDate) && e.repeat === 'none') return false;
        if (scope === 'month' && !(dateValue >= today && dateValue <= limitDate) && e.repeat === 'none') return false;
        if (scope === 'overdue' && (e.completed || e.repeat !== 'none' || nextDateTime(e) >= now)) return false;
        if (scope === 'repeating' && (!e.repeat || e.repeat === 'none')) return false;
        if (scope === 'with_notes' && !(String(e.details || '').trim() || (e.tags || []).length || (e.checklist || []).length)) return false;
        if (scope === 'high_priority' && !['high','urgent'].includes(e.priority || 'normal')) return false;
        if (scope === 'completed' && !e.completed) return false;
        if (scope === 'active' && e.completed) return false;
        if (activeSmartFilter.priority && activeSmartFilter.priority !== 'all' && (e.priority || 'normal') !== activeSmartFilter.priority) return false;
        return true;
      });
    }
    const filterBanner = $('#action-filter-banner');
    if (filterBanner) {
      filterBanner.hidden = !activeSmartFilter;
      if (activeSmartFilter) $('#action-filter-label').textContent = `${activeSmartFilter.label || 'スマート検索'} · ${events.length}件`;
    }
    const sortMode = $('#event-sort')?.value || 'date';
    if (sortMode === 'title') events.sort((a,b) => a.title.localeCompare(b.title, lang()==='en'?'en':'ja'));
    else if (sortMode === 'created') events.sort((a,b) => String(b.created_at||'').localeCompare(String(a.created_at||'')));
    else events.sort((a,b) => sortMode === 'date_desc' ? nextDateTime(b) - nextDateTime(a) : nextDateTime(a) - nextDateTime(b));
    visibleEventIds = events.filter(e => !e.external).map(e => e.id);
    $('#list-summary').textContent = lang()==='en' ? `${events.length} plan${events.length===1?'':'s'}` : `${events.length}件の予定`;
    const host = $('#all-events');
    if (!events.length) {
      host.innerHTML = `<div class="list-empty"><span class="list-empty-icon">✦</span><strong>${tr('empty')}</strong>${search ? tr('emptySearch') : tr('emptyStart')}</div>`;
      updateBulkToolbar();
      return;
    }
    let groups = [];
    if (sortMode === 'title' || sortMode === 'created') {
      groups = [{ key: lang()==='en'?'Plans':'予定一覧', items: events }];
    } else {
      const map = new Map();
      events.forEach(e => { const key = e.repeat && e.repeat !== 'none' ? localDateString(nextDateTime(e)) : (e.date || 'unknown'); if(!map.has(key)) map.set(key,[]); map.get(key).push(e); });
      groups = Array.from(map.entries()).map(([key,items])=>({key,items}));
    }
    host.innerHTML = groups.map(group => {
      const valid = /^\d{4}-\d{2}-\d{2}$/.test(group.key);
      const d = valid ? new Date(`${group.key}T12:00:00`) : null;
      const groupTitle = d ? (lang()==='en' ? formatDate(group.key,{year:'numeric',month:'long',day:'numeric',weekday:'long'}) : `${d.getFullYear()}年${d.getMonth()+1}月${d.getDate()}日（${jaWeekdays[d.getDay()]}）`) : group.key;
      const countLabel = lang()==='en' ? `${group.items.length} item${group.items.length===1?'':'s'}` : `${group.items.length}件`;
      const rows = group.items.map(event => {
        const displayDate = event.repeat && event.repeat !== 'none' ? localDateString(nextDateTime(event)) : event.date;
        const dte = new Date(`${displayDate}T12:00:00`);
        const dateTop = lang()==='en' ? formatDate(displayDate,{month:'short'}) : `${dte.getMonth()+1}月`;
        const dateBottom = lang()==='en' ? formatDate(displayDate,{day:'numeric',weekday:'short'}) : `${dte.getDate()}日 · ${jaWeekdays[dte.getDay()]}`;
        const isOverdue = !event.completed && event.repeat === 'none' && nextDateTime(event) < new Date();
        const actions = event.external
          ? `<span class="external-readonly">↔ ${escapeHTML(event.source_name || (lang()==='en'?'External calendar':'外部カレンダー'))}</span>`
          : `<button class="mini-action" data-action="edit" data-id="${escapeHTML(event.id)}">${tr('edit')}</button>${!event.completed ? `<button class="mini-action done" data-action="complete" data-id="${escapeHTML(event.id)}">${tr('done')}</button>` : ''}<button class="mini-action" data-action="duplicate" data-id="${escapeHTML(event.id)}">複製</button><button class="mini-action danger" data-action="delete" data-id="${escapeHTML(event.id)}">${tr('delete')}</button>`;
        const priorityLabel = ({urgent:'最優先',high:'高',normal:'通常',low:'低'})[event.priority || 'normal'];
        const tags = `${event.external ? '<span class="event-tag external-tag">iCal</span>' : ''}<span class="event-tag category-tag">${escapeHTML(event.category || 'その他')}</span><span class="event-tag priority-${escapeHTML(event.priority || 'normal')}">${priorityLabel}</span><span class="event-tag">${event.repeat === 'weekly' && event.repeat_days?.length ? `${repeatLabel(event.repeat)}：${event.repeat_days.map(n=>['月','火','水','木','金','土','日'][n]).join('・')}` : repeatLabel(event.repeat)}</span>${event.reminder_minutes ? `<span class="event-tag reminder-tag">${event.reminder_minutes>=60?`${event.reminder_minutes/60}時間前`:`${event.reminder_minutes}分前`}</span>` : ''}${event.snooze_at ? `<span class="event-tag repeat">${tr('snoozed')}</span>` : ''}${event.completed ? `<span class="event-tag completed-tag">${tr('completedTag')}</span>` : ''}${isOverdue ? `<span class="event-tag overdue-tag">${lang()==='en'?'Overdue':'期限経過'}</span>` : ''}`;
        const checklist = Array.isArray(event.checklist) && event.checklist.length ? `<div class="event-checklist">${event.checklist.map((item,index)=>{const text=typeof item==='string'?item:item.text;const done=typeof item==='object'&&item.done;return `<label><input type="checkbox" data-check-event="${escapeHTML(event.id)}" data-check-index="${index}" ${done?'checked':''}><span class="${done?'checked':''}">${escapeHTML(text)}</span></label>`;}).join('')}</div>` : '';
        const extraMeta = [event.location ? `⌖ ${escapeHTML(event.location)}` : '', event.duration ? `◷ ${Number(event.duration)}分` : '', event.url ? `<a href="${escapeHTML(event.url)}" target="_blank" rel="noopener">リンク ↗</a>` : ''].filter(Boolean).join('　');
        return `<article class="event-row ${event.completed?'is-completed':''} ${isOverdue?'is-overdue':''} priority-border-${escapeHTML(event.priority || 'normal')} event-color-${escapeHTML(event.color || 'default')}">
          <div class="event-date-box"><label class="event-select"><input type="checkbox" data-select-event="${escapeHTML(event.id)}" ${selectedEventIds.has(event.id)?'checked':''}></label><strong>${escapeHTML(event.time)}</strong><span>${escapeHTML(dateTop)} ${escapeHTML(dateBottom)}</span></div>
          <div class="event-main"><div class="event-main-title">${escapeHTML(event.title)}</div>${extraMeta?`<div class="event-extra-meta">${extraMeta}</div>`:''}${event.details ? (event.details.length > 180 ? `<details class="event-notes-expand"><summary>${lang()==='en'?'Show full notes':'メモ全文を表示'}（${event.details.length}）</summary><div>${escapeHTML(event.details)}</div></details>` : `<div class="event-main-details">${escapeHTML(event.details)}</div>`) : `<div class="event-main-details empty-details">${tr('noMemo')}</div>`}<div class="event-tags">${tags}</div>${checklist}</div>
          <div class="event-actions">${actions}</div>
        </article>`;
      }).join('');
      return `<section class="event-group"><div class="event-group-heading"><div class="event-group-mark"></div><h3>${escapeHTML(groupTitle)}</h3><span>${countLabel}</span></div><div class="event-group-items">${rows}</div></section>`;
    }).join('');
    updateBulkToolbar();
  }
  function setView(view, trigger = null) {
    activeView = view;
    $$('.page-view').forEach(el => {
      const active = el.id === `view-${view}`;
      el.classList.toggle('active', active);
      if (active && trigger) {
        const rect = trigger.getBoundingClientRect();
        const target = el.getBoundingClientRect();
        el.style.setProperty('--origin-x', `${rect.left + rect.width/2 - target.left}px`);
        el.style.setProperty('--origin-y', `${rect.top + rect.height/2 - target.top}px`);
        el.classList.remove('page-pop-in');
        void el.offsetWidth;
        el.classList.add('page-pop-in');
      }
    });
    $$('.nav-item').forEach(el => el.classList.toggle('active', el.dataset.view === view));
    const activeNav = document.querySelector(`.nav-item[data-view="${view}"]`);
    const activeGroup = activeNav?.closest('.nav-group');
    if (activeGroup?.classList.contains('is-collapsed')) {
      activeGroup.classList.remove('is-collapsed');
      const toggle = activeGroup.querySelector('.nav-group-toggle');
      toggle?.setAttribute('aria-expanded','true');
      const key = activeGroup.dataset.navGroup;
      navGroupState[key] = false;
      try { localStorage.setItem('nyonyo-nav-groups', JSON.stringify(navGroupState)); } catch (_) {}
    }
    const crumbsJa={home:'概要',all:'すべての予定',calendar:'カレンダー',habits:'習慣',focus:'集中タイマー',insights:'週間レポート',achievements:'実績',routines:'ルーティン',features:'機能一覧',actions:'実行アクション',settings:'設定'};
    const crumbsEn={home:'OVERVIEW',all:'ALL PLANS',calendar:'CALENDAR',habits:'HABITS',focus:'FOCUS TIMER',insights:'WEEKLY OVERVIEW',achievements:'ACHIEVEMENTS',routines:'ROUTINES',features:'FEATURES',actions:'ACTIONS',settings:'SETTINGS'};
    $('#breadcrumb-current').textContent = (lang()==='en'?crumbsEn:crumbsJa)[view] || (lang()==='en'?'WORKSPACE':'メニュー');
    if (view === 'all') renderAllEvents();
    if (view === 'calendar') renderCalendar();
    if (view === 'habits') renderHabits();
    if (view === 'focus') renderFocusHistory();
    if (view === 'insights') renderInsights();
    if (view === 'achievements') renderAchievements();
    if (view === 'routines') renderRoutines();
    if (view === 'features') renderFeatures();
    if (view === 'actions') renderActions();
    requestAnimationFrame(applyMicroUiPolish);
  }
  function openModal(event = null, trigger = null) {
    $('#form-error').textContent = '';
    $('#event-form').reset();
    $('#event-id').value = event?.id || '';
    $('#modal-title').textContent = event ? (lang()==='en'?'Edit plan':'予定を編集') : (lang()==='en'?'Add a new plan':'新しい予定を追加');
    $('#save-event-button').innerHTML = event ? (lang()==='en'?'Save changes <span class="button-arrow">↗</span>':'変更を保存 <span class="button-arrow">↗</span>') : (lang()==='en'?'Save plan <span class="button-arrow">↗</span>':'予定を保存 <span class="button-arrow">↗</span>');
    if (event) {
      $('#event-title').value = event.title;
      $('#event-date').value = event.date;
      $('#event-time').value = event.time;
      $('#event-repeat').value = event.repeat || 'none';
      $$('[data-repeat-day]').forEach(box => { const d = event.repeat_days?.length ? event.repeat_days : [(new Date(`${event.date}T12:00:00`).getDay()+6)%7]; box.checked = d.includes(Number(box.dataset.repeatDay)); });
      $('#event-category').value = event.category || 'その他';
      $('#event-color').value = event.color || 'default';
      $('#event-priority').value = event.priority || 'normal';
      $('#event-duration').value = String(event.duration || 30);
      $('#event-location').value = event.location || '';
      $('#event-reminder').value = String(event.reminder_minutes || 0);
      $('#event-url').value = event.url || '';
      $('#event-tags').value = Array.isArray(event.tags) ? event.tags.join(', ') : '';
      $('#event-checklist').value = Array.isArray(event.checklist) ? event.checklist.map(x => typeof x === 'string' ? x : x.text).join('\n') : '';
      $('#event-details').value = event.details || '';
    } else {
      const now = new Date();
      now.setMinutes(now.getMinutes() + 10);
      now.setSeconds(0, 0);
      $('#event-date').value = localDateString(now);
      $('#event-time').value = `${String(now.getHours()).padStart(2,'0')}:${String(now.getMinutes()).padStart(2,'0')}`;
      $('#event-repeat').value = 'none';
      $$('[data-repeat-day]').forEach(box => { box.checked = false; });
      $('#event-category').value = 'その他'; $('#event-color').value = 'default'; $('#event-priority').value = 'normal';
      $('#event-duration').value = '30'; $('#event-location').value = ''; $('#event-reminder').value = '0';
      $('#event-url').value = ''; $('#event-tags').value = ''; $('#event-checklist').value = '';
    }
    setRepeatDaysVisibility(false);
    const source = trigger || document.activeElement;
    const sourceRect = source?.getBoundingClientRect ? source.getBoundingClientRect() : null;
    $('#event-modal').classList.add('show');
    $('#event-modal').setAttribute('aria-hidden', 'false');
    if (sourceRect) requestAnimationFrame(() => {
      const modalRect = $('#event-modal').querySelector('.event-modal').getBoundingClientRect();
      $('#event-modal').style.setProperty('--origin-x', `${sourceRect.left + sourceRect.width/2 - modalRect.left}px`);
      $('#event-modal').style.setProperty('--origin-y', `${sourceRect.top + sourceRect.height/2 - modalRect.top}px`);
    });
    setTimeout(() => $('#event-title').focus(), 80);
  }
  function closeModal() {
    $('#event-modal').classList.remove('show');
    $('#event-modal').setAttribute('aria-hidden', 'true');
  }
  async function saveEvent(event) {
    event.preventDefault();
    const payload = {
      id: $('#event-id').value || undefined,
      title: $('#event-title').value,
      date: $('#event-date').value,
      time: $('#event-time').value,
      repeat: $('#event-repeat').value,
      repeat_days: $('#event-repeat').value === 'weekly' ? $$('[data-repeat-day]:checked').map(box => Number(box.dataset.repeatDay)) : [],
      details: $('#event-details').value,
      category: $('#event-category').value,
      color: $('#event-color').value,
      priority: $('#event-priority').value,
      duration: Number($('#event-duration').value),
      location: $('#event-location').value,
      reminder_minutes: Number($('#event-reminder').value),
      url: $('#event-url').value,
      tags: $('#event-tags').value.split(',').map(x=>x.trim()).filter(Boolean),
      checklist: $('#event-checklist').value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean)
    };
    const result = await window.pywebview.api.save_event(payload);
    if (!result.ok) {
      $('#form-error').textContent = result.error || '保存できませんでした。';
      return;
    }
    closeModal();
    await refresh();
    notify(payload.id ? (lang()==='en'?'Plan updated':'予定を更新しました') : (lang()==='en'?'Plan added':'予定を追加しました'));
  }
  async function handleEventAction(action, id) {
    const event = state.events.find(e => e.id === id);
    if (!event) return;
    if (action === 'edit') openModal(event, document.querySelector(`[data-action="edit"][data-id="${CSS.escape(id)}"]`));
    if (action === 'duplicate') { const result=await window.pywebview.api.duplicate_event(id); if(result.ok){await refresh();notify('予定を複製しました');} }
    if (action === 'complete') {
      const result = await window.pywebview.api.complete_event(id);
      if (result.ok) { await refresh(); notify(lang()==='en'?'Plan completed':'予定を完了にしました'); }
    }
    if (action === 'delete') {
      if (!window.confirm(lang()==='en'?`Delete “${event.title}”?`:`「${event.title}」を削除しますか？`)) return;
      const result = await window.pywebview.api.delete_event(id);
      if (result.ok) { await refresh(); showUndoToast(lang()==='en'?'Plan deleted':'予定を削除しました'); }
    }
  }
  async function saveSettings(showSaved = true) {
    const payload = {
      speech_enabled: $('#speech-enabled').checked,
      acknowledgement_sound_enabled: $('#acknowledgement-sound-enabled').checked,
      speech_read_details: $('#speech-read-details').checked,
      notification_repeat_enabled: $('#notification-repeat-enabled').checked,
      notification_repeat_interval: Number($('#notification-repeat-interval').value),
      notification_audio_mode: $('#notification-audio-mode').value,
      notification_environment: $('#notification-environment').value,
      speech_voice: $('#speech-voice').value,
      speech_prefix: $('#speech-prefix').value,
      speech_rate: Number($('#speech-rate').value),
      speech_volume: Number($('#speech-volume').value) / 100,
      sound_enabled: $('#sound-enabled').checked,
      sound_profile: $('#sound-profile').value,
      sound_volume: Number($('#sound-volume').value),
      auto_close_seconds: Number($('#auto-close').value),
      popup_position: $('#popup-position').value,
      popup_size: $('#popup-size').value,
      popup_animation: $('#popup-animation').checked,
      popup_show_details: $('#popup-show-details').checked,
      popup_opacity: Number($('#popup-opacity').value),
      snooze_minutes: Number($('#snooze-minutes').value),
      quiet_hours_enabled: $('#quiet-hours-enabled').checked,
      quiet_hours_start: $('#quiet-hours-start').value,
      quiet_hours_end: $('#quiet-hours-end').value,
      ui_sound_enabled: $('#ui-sound-enabled').checked,
      ui_sound_profile: $('#ui-sound-profile').value,
      ui_sound_volume: Number($('#ui-sound-volume').value),
      close_to_tray: $('#close-to-tray').checked,
      start_hidden: $('#start-hidden').checked,
      ambient_particles_enabled: $('#ambient-particles-enabled').checked,
      ambient_particle_density: Number($('#ambient-particle-density').value),
      motion_intensity: $('#motion-intensity').value,
      theme: document.body.dataset.theme || 'mint',
      language: $('#language-select').value || 'ja'
    };
    const result = await window.pywebview.api.update_settings(payload);
    if (result.ok) {
      state.settings = result.settings;
      document.body.dataset.motion = result.settings.motion_intensity || 'balanced';
      applyParticleSettings();
      if (showSaved) {
        $('#settings-saved').textContent = tr('saved');
        setTimeout(() => { $('#settings-saved').textContent = tr('autoSaved'); }, 1600);
      }
    } else {
      notify(result.error || (lang()==='en'?'Could not save settings':'設定を保存できませんでした'));
    }
    return result;
  }
  function loadVoiceOptions() {
    const select = $('#speech-voice');
    const selected = state.settings?.speech_voice || '';
    const preferredCulture = lang()==='en' ? 'en' : 'ja';
    select.innerHTML = `<option value="">${lang()==='en'?'Automatic (prefer English voice)':'自動（日本語音声を優先）'}</option>`;
    const voices = Array.isArray(state.speech_voices) ? [...state.speech_voices] : [];
    voices.sort((a, b) => {
      const aj = String(a.culture || '').toLowerCase().startsWith(preferredCulture) ? 0 : 1;
      const bj = String(b.culture || '').toLowerCase().startsWith(preferredCulture) ? 0 : 1;
      return aj - bj || String(a.name).localeCompare(String(b.name), 'ja');
    });
    voices.forEach(voice => {
      const option = document.createElement('option');
      option.value = voice.name;
      option.textContent = `${voice.name}（${voice.culture || '言語不明'}）`;
      select.appendChild(option);
    });
    select.value = selected;
    const preferredVoices = voices.filter(v => String(v.culture || '').toLowerCase().startsWith(preferredCulture));
    const status = $('#voice-status');
    if (preferredVoices.length) {
      status.textContent = lang()==='en' ? `${preferredVoices.length} English voice(s) available.` : `日本語音声を${preferredVoices.length}種類確認しました。読み上げテストで声を確認できます。`;
      status.classList.remove('warning-text');
    } else if (voices.length) {
      status.textContent = lang()==='en' ? 'No English voice found. Another installed voice will be used as a fallback.' : `音声は${voices.length}種類ありますが、日本語音声は見つかりません。Windowsの設定から日本語の音声を追加してください。`;
      status.classList.add('warning-text');
    } else {
      status.textContent = lang()==='en' ? 'No Windows voices could be found. Check Windows speech components.' : 'Windowsの音声一覧を取得できません。PowerShell／Windows音声機能を確認してください。';
      status.classList.add('warning-text');
    }
  }
  const notificationEnvironments = {
    family_quiet: {notification_environment:'family_quiet',notification_audio_mode:'sound_popup',sound_enabled:true,sound_profile:'muted_tone',sound_volume:20,speech_enabled:true,speech_volume:0.28,acknowledgement_sound_enabled:true,notification_repeat_enabled:true,notification_repeat_interval:0.8},
    normal: {notification_environment:'normal',notification_audio_mode:'sound_popup',sound_enabled:true,sound_profile:'gentle_chime',sound_volume:42,speech_enabled:true,speech_volume:0.55,acknowledgement_sound_enabled:true,notification_repeat_enabled:true,notification_repeat_interval:0.8},
    clear: {notification_environment:'clear',notification_audio_mode:'sound_popup',sound_enabled:true,sound_profile:'soft_bell',sound_volume:68,speech_enabled:true,speech_volume:0.82,acknowledgement_sound_enabled:true,notification_repeat_enabled:true,notification_repeat_interval:1.2},
    silent: {notification_environment:'silent',notification_audio_mode:'popup_only',sound_enabled:false,sound_profile:'none',sound_volume:0,speech_enabled:false,acknowledgement_sound_enabled:false,notification_repeat_enabled:true,notification_repeat_interval:0.8}
  };
  async function applyNotificationEnvironment(name) {
    if (name === 'custom') { await saveSettings(); return; }
    const profile = notificationEnvironments[name]; if (!profile) return;
    const result = await window.pywebview.api.update_settings(profile);
    if (!result.ok) { notify(result.error || '通知プリセットを保存できませんでした'); return; }
    state.settings = result.settings; loadSettings();
    notify(lang()==='en' ? `Notification profile applied: ${name}` : `通知プリセットを適用しました：${({family_quiet:'家族がいる場所',normal:'標準',clear:'聞き逃しにくい',silent:'ポップアップのみ'})[name]}`);
  }
  function loadSettings() {
    const s = state.settings || {};
    $('#speech-enabled').checked = s.speech_enabled !== false;
    $('#acknowledgement-sound-enabled').checked = s.acknowledgement_sound_enabled !== false;
    $('#speech-read-details').checked = s.speech_read_details === true;
    $('#notification-repeat-enabled').checked = s.notification_repeat_enabled !== false;
    $('#notification-repeat-interval').value = String(s.notification_repeat_interval ?? 0.8);
    $('#notification-audio-mode').value = ['sound_popup','popup_only'].includes(s.notification_audio_mode) ? s.notification_audio_mode : 'sound_popup';
    $('#notification-environment').value = s.notification_environment || 'family_quiet';
    $('#speech-prefix').value = s.speech_prefix ?? '確認しました。';
    $('#sound-enabled').checked = s.sound_enabled !== false;
    $('#speech-rate').value = s.speech_rate ?? 175;
    $('#speech-volume').value = Math.round((s.speech_volume ?? .72) * 100);
    $('#sound-profile').value = s.sound_profile ?? 'gentle_chime';
    $('#sound-volume').value = s.sound_volume ?? 60;
    $('#auto-close').value = String(s.auto_close_seconds ?? 0);
    $('#popup-position').value = s.popup_position ?? 'bottom_left';
    $('#popup-size').value = s.popup_size ?? 'standard';
    $('#popup-animation').checked = s.popup_animation !== false;
    $('#popup-show-details').checked = s.popup_show_details !== false;
    $('#popup-opacity').value = s.popup_opacity ?? 96;
    $('#snooze-minutes').value = String(s.snooze_minutes ?? 5);
    $('#quiet-hours-enabled').checked = s.quiet_hours_enabled === true;
    $('#quiet-hours-start').value = s.quiet_hours_start ?? '22:00';
    $('#quiet-hours-end').value = s.quiet_hours_end ?? '07:00';
    $('#ui-sound-enabled').checked = s.ui_sound_enabled === true;
    $('#ui-sound-profile').value = s.ui_sound_profile ?? 'wood_pop';
    $('#ui-sound-volume').value = s.ui_sound_volume ?? 35;
    $('#close-to-tray').checked = s.close_to_tray !== false;
    $('#start-hidden').checked = s.start_hidden !== false;
    $('#ambient-particles-enabled').checked = s.ambient_particles_enabled !== false;
    $('#ambient-particle-density').value = s.ambient_particle_density ?? 24;
    $('#ambient-particle-density-value').textContent = $('#ambient-particle-density').value;
    $('#motion-intensity').value = s.motion_intensity || 'balanced';
    document.body.dataset.motion = s.motion_intensity || 'balanced';
    applyParticleSettings();
    $('#autostart-enabled').checked = state.runtime?.autostart_enabled === true;
    $('#language-select').value = s.language ?? 'ja';
    $('#speech-rate-value').textContent = $('#speech-rate').value;
    $('#speech-volume-value').textContent = `${$('#speech-volume').value}%`;
    $('#sound-volume-value').textContent = `${$('#sound-volume').value}%`;
    $('#popup-opacity-value').textContent = `${$('#popup-opacity').value}%`;
    $('#ui-sound-volume-value').textContent = `${$('#ui-sound-volume').value}%`;
    document.body.dataset.theme = s.theme || 'mint';
    $$('.theme-choice').forEach(button => button.classList.toggle('active', button.dataset.theme === document.body.dataset.theme));
    loadVoiceOptions();
    $('#autostart-status').textContent = state.runtime?.autostart_enabled
      ? (lang()==='en'?'Automatic startup is enabled.':'Windows起動時に自動起動する設定です。')
      : (lang()==='en'?'Automatic startup is off.':'自動起動はオフです。オンにするとスタートアップに登録します。');
  }
  async function updateAutostart() {
    const enabled = $('#autostart-enabled').checked;
    await saveSettings(false);
    const result = await window.pywebview.api.set_autostart(enabled, $('#start-hidden').checked);
    if (!result.ok) {
      $('#autostart-enabled').checked = !enabled;
      notify(result.error || (lang()==='en'?'Could not change startup settings':'自動起動を変更できませんでした'));
      return;
    }
    state.runtime = state.runtime || {};
    state.runtime.autostart_enabled = enabled;
    $('#autostart-status').textContent = enabled
      ? (lang()==='en'?'Automatic startup registered.':'Windows起動時の自動起動を登録しました。')
      : (lang()==='en'?'Automatic startup removed.':'Windows起動時の自動起動を解除しました。');
    notify(enabled ? (lang()==='en'?'Automatic startup enabled':'PC起動時の自動起動を設定しました') : (lang()==='en'?'Automatic startup disabled':'自動起動を解除しました'));
  }
  const ACHIEVEMENT_FILTER_LABELS = {all:'すべて',earned:'獲得済み',locked:'未獲得'};
  function renderPlayerProfile() {
    const p = state.player_profile || {level:1,xp_total:0,level_title:'たね'};
    const level = Math.max(1, Number(p.level) || 1);
    const xp = Math.max(0, Number(p.xp_total) || 0);
    const inLevel = xp % 100;
    const percent = Math.max(0, Math.min(100, inLevel));
    const title = p.level_title || 'たね';
    if ($('#player-level-number')) $('#player-level-number').textContent = level;
    if ($('#player-level-title')) $('#player-level-title').textContent = title;
    if ($('#player-level-caption')) $('#player-level-caption').textContent = `次のレベルまであと${100-inLevel} XP`;
    if ($('#player-xp-total')) $('#player-xp-total').textContent = `${xp.toLocaleString()} XP`;
    if ($('#player-level-next')) $('#player-level-next').textContent = `次のレベル：${level+1}`;
    if ($('#player-level-fill')) $('#player-level-fill').style.width = `${percent}%`;
    if ($('#player-level-progress')) $('#player-level-progress').textContent = `${inLevel} / 100 XP`;
    if ($('#sidebar-level-number')) $('#sidebar-level-number').textContent = level;
    if ($('#sidebar-level-title')) $('#sidebar-level-title').textContent = `${title} · ${xp.toLocaleString()} XP`;
    if ($('#sidebar-level-fill')) $('#sidebar-level-fill').style.width = `${percent}%`;
  }
  function renderAchievements() {
    const items = Array.isArray(state.achievements) ? state.achievements : [];
    const earned = items.filter(x => x.earned).length;
    const total = items.length || 100;
    const percent = total ? Math.round(earned / total * 100) : 0;
    $('#achievement-earned-count').textContent = `${earned} / ${total}`;
    $('#achievement-progress-percent').textContent = `${percent}%`;
    $('#achievement-progress-fill').style.width = `${percent}%`;
    $('#achievement-progress-caption').textContent = earned === total ? '100個すべてのバッジを獲得しました。お見事！' : `あと${total-earned}個のバッジが待っています。獲得するとXPが加算されます。`;
    $('#nav-achievement-count').textContent = `${earned}/${total}`;
    renderPlayerProfile();
    const categorySelect = $('#achievement-category-filter');
    if (categorySelect) {
      const selected = categorySelect.value;
      const categories = [...new Set(items.map(x => x.category || 'その他'))].sort((a,b)=>a.localeCompare(b,'ja'));
      const currentOptions = Array.from(categorySelect.options).slice(1).map(x=>x.value);
      if (categories.join('|') !== currentOptions.join('|')) {
        categorySelect.innerHTML = '<option value="">すべてのカテゴリ</option>' + categories.map(x=>`<option value="${escapeHTML(x)}">${escapeHTML(x)}</option>`).join('');
      }
      categorySelect.value = selected;
    }
    const q = String(achievementSearch || $('#achievement-search')?.value || '').trim().toLocaleLowerCase();
    let filtered = items.filter(item => achievementFilter === 'all' || (achievementFilter === 'earned' ? item.earned : !item.earned));
    if (q) filtered = filtered.filter(item => `${item.title} ${item.description} ${item.category} ${item.id}`.toLocaleLowerCase().includes(q));
    const category = categorySelect?.value || '';
    if (category) filtered = filtered.filter(item => (item.category || 'その他') === category);
    const pages = Math.max(1, Math.ceil(filtered.length / ACHIEVEMENT_PAGE_SIZE));
    achievementPage = Math.max(0, Math.min(achievementPage, pages-1));
    const shown = filtered.slice(achievementPage*ACHIEVEMENT_PAGE_SIZE, (achievementPage+1)*ACHIEVEMENT_PAGE_SIZE);
    $('#achievement-grid').innerHTML = shown.map(item => {
      const target = Math.max(1, Number(item.target) || 1);
      const progress = Math.max(0, Math.min(target, Number(item.progress) || 0));
      const reward = Number(item.xp || item.earned_xp || 10);
      return `<article class="achievement-card ${item.earned?'earned':'locked'}"><div class="achievement-card-icon">${escapeHTML(item.icon || '✦')}</div><div class="achievement-card-body"><div class="achievement-card-meta"><span>${escapeHTML(item.category || 'ACHIEVEMENT')}</span><b>${item.earned?'獲得済み':'チャレンジ'}</b></div><h3>${escapeHTML(item.title)}</h3><p>${escapeHTML(item.description)}</p><div class="achievement-mini-progress"><span style="width:${Math.round(progress/target*100)}%"></span></div><small>${progress.toLocaleString()} / ${target.toLocaleString()} · ${item.earned?`獲得済み +${reward} XP`:`解除で +${reward} XP`}${item.earned_at?` · ${escapeHTML(String(item.earned_at).slice(0,10))}`:''}</small></div><div class="achievement-state">${item.earned?'✓':'✧'}</div></article>`;
    }).join('') || '<div class="list-empty">該当する実績はありません。</div>';
    $('#achievement-page-label').textContent = `${achievementPage+1} / ${pages}`;
    $('#achievement-prev').disabled = achievementPage === 0;
    $('#achievement-next').disabled = achievementPage >= pages-1;
    $$('#achievement-filters [data-achievement-filter]').forEach(button => button.classList.toggle('active', button.dataset.achievementFilter === achievementFilter));
  }
  function enqueueAchievementPresentation(unlocks, levelUps) {
    const list = (Array.isArray(unlocks) ? unlocks : []).filter(item => item && item.id && !queuedAchievementIds.has(String(item.id)));
    const levels = (Array.isArray(levelUps) ? levelUps : []).filter(item => item && Number(item.to_level) >= 2 && !queuedLevelNumbers.has(Number(item.to_level)));
    if (list.length) {
      list.forEach(item => queuedAchievementIds.add(String(item.id)));
      list.slice(0, 4).forEach(item => achievementPresentationQueue.push({type:'achievement', item}));
      if (list.length > 4) achievementPresentationQueue.push({type:'summary', count:list.length-4});
      // Persistence is cleared only after the badges/summary have actually been shown.
      achievementPresentationQueue.push({type:'ackAchievements', ids:list.map(item => String(item.id))});
    }
    if (levels.length) {
      levels.sort((a,b)=>Number(a.to_level)-Number(b.to_level));
      levels.forEach(item => {
        const level = Number(item.to_level);
        queuedLevelNumbers.add(level);
        achievementPresentationQueue.push({type:'level', item});
      });
      achievementPresentationQueue.push({type:'ackLevels', levels:levels.map(item=>Number(item.to_level))});
    }
    pumpAchievementPresentation();
  }
  function pumpAchievementPresentation() {
    if (achievementPresentationBusy || !achievementPresentationQueue.length) return;
    achievementPresentationBusy = true;
    const next = achievementPresentationQueue.shift();
    if (next.type === 'ackAchievements' || next.type === 'ackLevels') {
      const ids = next.type === 'ackAchievements' ? next.ids : [];
      const levels = next.type === 'ackLevels' ? next.levels : [];
      window.pywebview.api.acknowledge_achievement_notifications(ids, false, levels)
        .then(result => {
          if (!result || !result.ok) throw new Error('Could not acknowledge achievement notices');
          (ids || []).forEach(id => queuedAchievementIds.delete(String(id)));
          (levels || []).forEach(level => queuedLevelNumbers.delete(Number(level)));
        })
        .catch(error => {
          (ids || []).forEach(id => queuedAchievementIds.delete(String(id)));
          (levels || []).forEach(level => queuedLevelNumbers.delete(Number(level)));
          console.warn('Achievement notification acknowledgement failed', error);
        })
        .finally(() => { achievementPresentationBusy = false; pumpAchievementPresentation(); });
      return;
    }
    if (next.type === 'level') {
      const level = Math.max(2, Number(next.item.to_level) || 2);
      $('#level-up-number').textContent = level;
      $('#level-up-caption').textContent = `レベル${level}「${levelNameForUi(level)}」に到達しました。`;
      $('#level-up-xp').textContent = `${Number(next.item.xp_total || 0).toLocaleString()} XP`;
      $('#level-up-backdrop').classList.add('show');
      $('#level-up-backdrop').setAttribute('aria-hidden','false');
      if (levelUpAutoCloseTimer) window.clearTimeout(levelUpAutoCloseTimer);
      levelUpAutoCloseTimer = window.setTimeout(() => {
        levelUpAutoCloseTimer = null;
        $('#level-up-backdrop').classList.remove('show');
        $('#level-up-backdrop').setAttribute('aria-hidden','true');
        achievementPresentationBusy = false;
        pumpAchievementPresentation();
      }, 4200);
      return;
    }
    const host = $('#achievement-toast-stack');
    const toast = document.createElement('article');
    toast.className = 'achievement-unlock-toast';
    if (next.type === 'summary') {
      toast.innerHTML = `<span class="unlock-toast-icon">🏆</span><span class="unlock-toast-copy"><b>実績をまとめて獲得！</b><small>ほかに${next.count}個の実績も解除されました。</small></span><span class="unlock-toast-mark">+XP</span>`;
    } else {
      const item = next.item || {};
      toast.innerHTML = `<span class="unlock-toast-icon">${escapeHTML(item.icon || '✦')}</span><span class="unlock-toast-copy"><b>実績解除 · ${escapeHTML(item.title || '')}</b><small>${escapeHTML(item.category || 'ACHIEVEMENT')} · 新しいバッジを獲得</small></span><span class="unlock-toast-mark">+${Number(item.xp || 10)} XP</span>`;
    }
    host.appendChild(toast);
    requestAnimationFrame(() => toast.classList.add('show'));
    window.setTimeout(() => {
      toast.classList.remove('show');
      window.setTimeout(() => { toast.remove(); achievementPresentationBusy = false; pumpAchievementPresentation(); }, 320);
    }, 3200);
  }
  function levelNameForUi(level) {
    if (level >= 100) return 'レジェンド'; if (level >= 75) return '時間の賢者'; if (level >= 50) return '森の主';
    if (level >= 35) return '森の守り手'; if (level >= 25) return '樹木'; if (level >= 20) return '花ひらく';
    if (level >= 15) return 'つぼみ'; if (level >= 10) return '若葉'; if (level >= 5) return '芽吹き'; return 'たね';
  }


  const tutorialSteps = [
    {eyebrow:'WELCOME ABOARD · 01 / 06',title:'にょきっと予定管理へようこそ',description:'予定・集中・習慣を、ひとつの場所で軽やかに整えましょう。小さな一歩から始められます。',enTitle:'Welcome to Nyo-Nyo Planner',enDescription:'Bring plans, focus sessions, and habits together in one calm workspace.'},
    {eyebrow:'YOUR PLANS · 02 / 06',title:'予定を登録してみましょう',description:'右上の「予定を追加」から日付・時刻・繰り返し・メモを登録できます。Ctrl + N でもすぐ開けます。',enTitle:'Add your first plan',enDescription:'Use Add plan to set a date, time, recurrence, and notes. Ctrl + N opens the editor.'},
    {eyebrow:'SEE THE FLOW · 03 / 06',title:'カレンダーで全体を見渡す',description:'月間カレンダーで予定の重なりや空き時間を確認。外部カレンダーは設定から読み取り専用で連携できます。',enTitle:'See your month at a glance',enDescription:'The monthly calendar reveals busy days and free time. External calendars can be connected in Settings.'},
    {eyebrow:'DEEP WORK · 04 / 06',title:'集中タイマーでひと区切り',description:'集中タイマーを使って作業時間を記録。休憩も予定の一部として大切にしましょう。',enTitle:'Make room for focus',enDescription:'Use the focus timer to record deep-work sessions. Breaks are part of a healthy plan.'},
    {eyebrow:'YOUR STYLE · 05 / 06',title:'音・色・動きを自分好みに',description:'設定から10種類のテーマ、通知音、パーティクル、アニメーションの強さを調整できます。',enTitle:'Make the workspace yours',enDescription:'Choose from 10 themes and tune reminders, particles, and motion in Settings.'},
    {eyebrow:'LITTLE WINS · 06 / 06',title:'小さな達成を集めましょう',description:'予定の登録・完了、集中記録、習慣の積み重ねで実績バッジが自動で解除されます。',enTitle:'Collect your little wins',enDescription:'Achievement badges unlock as you create plans, complete tasks, focus, and build habits.'}
  ];
  function openTutorial() {
    tutorialStep = 0;
    renderTutorialStep();
    const backdrop = $('#tutorial-backdrop');
    backdrop.classList.add('show');
    backdrop.setAttribute('aria-hidden','false');
  }
  function closeTutorialVisual() {
    const backdrop = $('#tutorial-backdrop');
    backdrop.classList.remove('show');
    backdrop.setAttribute('aria-hidden','true');
  }
  function renderTutorialStep() {
    const step = tutorialSteps[tutorialStep];
    const english = lang() === 'en';
    $('#tutorial-kicker').textContent = step.eyebrow;
    $('#tutorial-title').textContent = english ? step.enTitle : step.title;
    $('#tutorial-description').textContent = english ? step.enDescription : step.description;
    $('#tutorial-step-indicators').innerHTML = tutorialSteps.map((_,i)=>`<span class="${i===tutorialStep?'active':''} ${i<tutorialStep?'done':''}"></span>`).join('');
    $('#tutorial-back').disabled = tutorialStep === 0;
    $('#tutorial-next').innerHTML = tutorialStep === tutorialSteps.length-1 ? (english?'Finish ✓':'はじめる ✓') : (english?'Next <span class="button-arrow">↗</span>':'次へ <span class="button-arrow">↗</span>');
  }
  async function finishTutorial() {
    try {
      const result = await window.pywebview.api.complete_tutorial();
      if (!result.ok) throw new Error(result.error || 'チュートリアルを保存できませんでした');
      state.onboarding_completed = true;
      await refresh();
      closeTutorialVisual();
      notify(lang()==='en'?'Tutorial complete. Your first welcome badge is ready!':'チュートリアル完了！最初のウェルカム実績を獲得しました');
    } catch (error) { notify(error.message || 'チュートリアルを保存できませんでした'); }
  }
  async function skipTutorial() { await finishTutorial(); }
  function nextTutorialStep() {
    if (tutorialStep >= tutorialSteps.length - 1) { finishTutorial(); return; }
    tutorialStep += 1;
    renderTutorialStep();
  }

  function applyMicroUiPolish() {
    const catalog = window.NYO_MICRO_UI_CATALOG || [];
    if (!catalog.length) return;
    // Query each selector once (32 scans instead of 320) and apply its 10
    // property profiles together. This keeps the enhancement layer light.
    const groups = new Map();
    for (const item of catalog) {
      if (!groups.has(item.selector)) groups.set(item.selector, []);
      groups.get(item.selector).push(item);
    }
    for (const [selector, profiles] of groups) {
      let nodes = [];
      try { nodes = document.querySelectorAll(selector); } catch (_) { continue; }
      nodes.forEach(node => {
        node.classList.add('micro-ui-enhanced');
        node.dataset.microFamily = profiles[0].family;
        for (const item of profiles) node.style.setProperty(item.variable, item.value);
      });
    }
    document.documentElement.dataset.microUiEnhancements = String(catalog.length);
  }

  function initAmbientParticles() {
    const canvas = $('#ambient-particles');
    if (!canvas || !canvas.getContext) return;
    particleCtx = canvas.getContext('2d', {alpha:true});
    const resize = () => {
      const dpr = Math.min(1.5, window.devicePixelRatio || 1);
      lastParticleWidth = window.innerWidth; lastParticleHeight = window.innerHeight;
      canvas.width = Math.round(lastParticleWidth*dpr); canvas.height = Math.round(lastParticleHeight*dpr);
      canvas.style.width = `${lastParticleWidth}px`; canvas.style.height = `${lastParticleHeight}px`;
      particleCtx.setTransform(dpr,0,0,dpr,0,0);
      applyParticleSettings(true);
    };
    window.addEventListener('resize', resize, {passive:true});
    resize();
    const frame = () => {
      particleFrame = 0;
      if (document.hidden || !state.settings?.ambient_particles_enabled || (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)) return;
      const density = Math.max(0, Math.min(60, Number(state.settings?.ambient_particle_density ?? 24)));
      if (!density) return;
      const ctx=particleCtx,w=lastParticleWidth,h=lastParticleHeight;
      ctx.clearRect(0,0,w,h);
      const palette = ['125,226,193','151,145,244','255,220,164'];
      const speed = state.settings?.motion_intensity === 'playful' ? 0.38 : state.settings?.motion_intensity === 'calm' ? 0.12 : 0.22;
      const time=performance.now()/1000;
      ambientParticles.forEach((dot,i)=>{
        dot.y -= dot.speed*speed; dot.x += Math.sin(time*0.45+dot.phase)*0.12;
        if(dot.y < -8){dot.y=h+8;dot.x=Math.random()*w;}
        const twinkle=0.45+0.45*Math.sin(time*1.3+dot.phase);
        ctx.beginPath();ctx.arc(dot.x,dot.y,dot.r,0,Math.PI*2);
        ctx.fillStyle=`rgba(${palette[i%palette.length]},${dot.alpha*twinkle})`;ctx.fill();
        if(dot.r>2.1){ctx.beginPath();ctx.arc(dot.x,dot.y,dot.r*2.5,0,Math.PI*2);ctx.fillStyle=`rgba(${palette[i%palette.length]},${dot.alpha*0.10})`;ctx.fill();}
      });
      particleFrame=requestAnimationFrame(frame);
    };
    window.startNyoParticles = () => { if(!particleFrame && state.settings?.ambient_particles_enabled && !document.hidden) particleFrame=requestAnimationFrame(frame); };
    document.addEventListener('visibilitychange',()=>{if(document.hidden){if(particleFrame)cancelAnimationFrame(particleFrame);particleFrame=0;}else window.startNyoParticles?.();});
  }
  function applyParticleSettings(rebuild=false) {
    const canvas=$('#ambient-particles'); if(!canvas)return;
    const enabled=state.settings?.ambient_particles_enabled !== false;
    const density=Math.max(0,Math.min(60,Number(state.settings?.ambient_particle_density ?? 24)));
    if(rebuild || ambientParticles.length !== density) {
      ambientParticles=Array.from({length:density},()=>({x:Math.random()*Math.max(1,lastParticleWidth),y:Math.random()*Math.max(1,lastParticleHeight),r:0.7+Math.random()*2.0,speed:0.2+Math.random()*0.7,alpha:0.12+Math.random()*0.28,phase:Math.random()*Math.PI*2}));
    }
    canvas.classList.toggle('particles-disabled',!enabled || !density || (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches));
    if(window.startNyoParticles) {
      if(enabled && density && !document.hidden && !canvas.classList.contains('particles-disabled')) window.startNyoParticles();
      else if(particleFrame){cancelAnimationFrame(particleFrame);particleFrame=0;}
    }
  }

  function renderIntegrations() {
    const host = $('#calendar-connections');
    if (!host) return;
    const items = state.integrations || [];
    if (!items.length) {
      host.innerHTML = `<div class="calendar-empty">${lang()==='en'?'No connected calendars yet.':'まだカレンダーは連携されていません。'}</div>`;
      return;
    }
    host.innerHTML = items.map(item => `<div class="calendar-connection" data-feed="${escapeHTML(item.id)}">
      <div class="calendar-connection-main"><strong>${escapeHTML(item.name)}</strong><span>${escapeHTML(lang()==='en' ? ({'同期済み':'Synced','未同期':'Not synced'}[item.status] || item.status || 'Not synced') : (item.status || '未同期'))} · ${Number(item.event_count||0)} ${lang()==='en'?'events':'件'}</span><small>${item.last_sync ? escapeHTML(new Date(item.last_sync).toLocaleString(lang()==='en'?'en-US':'ja-JP')) : (lang()==='en'?'Not synced yet':'まだ同期していません')}</small></div>
      <button class="mini-action danger" data-feed-remove="${escapeHTML(item.id)}">${lang()==='en'?'Remove':'連携解除'}</button>
    </div>`).join('');
  }
  async function addCalendarFeed() {
    const name = $('#calendar-name').value.trim();
    const url = $('#calendar-url').value.trim();
    if (!url) { notify(lang()==='en'?'Enter an iCalendar URL':'iCalendar URLを入力してください'); return; }
    const button = $('#calendar-add');
    button.disabled = true;
    button.textContent = lang()==='en'?'Connecting…':'接続中…';
    try {
      const result = await window.pywebview.api.add_calendar_feed(name, url);
      if (!result.ok) throw new Error(result.error || 'Could not add calendar');
      $('#calendar-name').value = '';
      $('#calendar-url').value = '';
      await refresh();
      notify(lang()==='en'?'Calendar connected':'カレンダーを連携しました');
      if (result.sync && !result.sync.ok) alert((lang()==='en'?'The calendar was saved, but its first sync failed: ':'カレンダーは登録しましたが、初回同期に失敗しました：') + result.sync.error);
    } catch (err) {
      alert((lang()==='en'?'Could not connect this calendar: ':'カレンダーを連携できませんでした：') + err.message);
    } finally {
      button.disabled = false;
      button.textContent = lang()==='en'?'+ Add calendar':'＋ カレンダーを追加';
    }
  }
  async function syncCalendars() {
    const button = $('#calendar-sync');
    button.disabled = true;
    try {
      const result = await window.pywebview.api.sync_all_calendars();
      await refresh();
      const failed = (result || []).filter(x => !x.ok).length;
      notify(failed ? (lang()==='en'?`${failed} calendar sync(s) failed`:`${failed}件のカレンダー同期に失敗`) : (lang()==='en'?'Calendars synchronized':'カレンダーを同期しました'));
    } catch (err) {
      alert((lang()==='en'?'Sync failed: ':'同期に失敗しました：') + err.message);
    } finally { button.disabled = false; }
  }
  function updateClock() {
    const now = new Date();
    $('#live-clock').textContent = now.toLocaleTimeString(lang()==='en'?'en-US':'ja-JP', { hour12: false });
  }
  function playUiSound(force = false) {
    const settings = state.settings || {};
    if (!force && !settings.ui_sound_enabled) return;
    const profile = settings.ui_sound_profile || 'wood_pop';
    if (profile === 'none') return;
    const volume = Math.max(0, Math.min(100, Number(settings.ui_sound_volume ?? 35))) / 100;
    if (!volume) return;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      audioContext = audioContext || new AudioCtx();
      if (audioContext.state === 'suspended') audioContext.resume();
      const now = audioContext.currentTime;
      const frequencies = profile === 'bubble' ? [520, 760] : profile === 'soft_tick' ? [880] : [310, 620];
      frequencies.forEach((freq, index) => {
        const osc = audioContext.createOscillator();
        const gain = audioContext.createGain();
        osc.type = profile === 'bubble' ? 'sine' : 'triangle';
        osc.frequency.setValueAtTime(freq, now + index * (profile === 'bubble' ? .045 : .008));
        if (profile === 'bubble') osc.frequency.exponentialRampToValueAtTime(freq * .72, now + .13 + index*.045);
        gain.gain.setValueAtTime(0.0001, now + index*.008);
        gain.gain.exponentialRampToValueAtTime(Math.max(.0002, .12 * volume), now + .012 + index*.008);
        gain.gain.exponentialRampToValueAtTime(.0001, now + (profile==='bubble'?.16:.075) + index*.01);
        osc.connect(gain); gain.connect(audioContext.destination);
        osc.start(now + index*.008); osc.stop(now + (profile==='bubble'?.17:.085) + index*.01);
      });
    } catch (err) { console.debug('UI sound unavailable', err); }
  }
  function csvEscape(value) {
    const text = String(value ?? '');
    return /[",\r\n]/.test(text) ? `"${text.replace(/"/g,'""')}"` : text;
  }
  function downloadFile(name, content, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }
  function parseCsv(text) {
    const rows=[]; let row=[]; let cell=''; let quoted=false;
    for(let i=0;i<text.length;i++){
      const ch=text[i];
      if(quoted){ if(ch==='"' && text[i+1]==='"'){cell+='"';i++;} else if(ch==='"'){quoted=false;} else cell+=ch; }
      else if(ch==='"') quoted=true;
      else if(ch===','){row.push(cell);cell='';}
      else if(ch==='\n'){row.push(cell);rows.push(row);row=[];cell='';}
      else if(ch!=='\r') cell+=ch;
    }
    if(cell.length || row.length){row.push(cell);rows.push(row);}
    if(!rows.length) return [];
    const headers=rows.shift().map(h=>h.trim().toLowerCase());
    const aliases={
      title:['title','name','summary','予定名','タイトル','予定'], date:['date','start date','日付'],
      time:['time','start time','時刻','時間'], details:['details','description','notes','メモ','詳細'],
      repeat:['repeat','繰り返し'], completed:['completed','done','完了'], category:['category','カテゴリ'],
      priority:['priority','優先度'], location:['location','place','場所'], url:['url','link','リンク'],
      duration:['duration','duration_minutes','所要時間'], reminder_minutes:['reminder_minutes','reminder','事前通知'],
      tags:['tags','tag','タグ'], checklist:['checklist','todo','チェックリスト'], color:['color','色'], repeat_days:['repeat_days','曜日']
    };
    const index={};
    Object.entries(aliases).forEach(([key,names])=>{ index[key]=headers.findIndex(h=>names.includes(h)); });
    return rows.filter(r=>r.some(v=>String(v).trim())).map(r=>({
      title:r[index.title]??'', date:r[index.date]??'', time:r[index.time]??'09:00', details:r[index.details]??'',
      repeat:normalizeRepeat(r[index.repeat]??''), completed:/^(1|true|yes|完了)$/i.test(String(r[index.completed]??'')),
      category:r[index.category]??'その他', priority:(()=>{const v=String(r[index.priority]??'normal').toLowerCase();return ({'最優先':'urgent','緊急':'urgent','高':'high','通常':'normal','低':'low'})[v]||v;})(), location:r[index.location]??'',
      url:r[index.url]??'', duration:Number(r[index.duration]??30)||30, reminder_minutes:Number(r[index.reminder_minutes]??0)||0,
      tags:String(r[index.tags]??'').split(/[,;|]/).map(x=>x.trim()).filter(Boolean), checklist:String(r[index.checklist]??'').split(/\r?\n/).map(x=>x.trim()).filter(Boolean), color:r[index.color]??'default',
      repeat_days:String(r[index.repeat_days]??'').split(/[;|,]/).map(x=>Number(x.trim())).filter(x=>Number.isInteger(x)&&x>=0&&x<=6)
    }));
  }
  function normalizeRepeat(value) {
    const v=String(value??'').trim().toLowerCase();
    if(['daily','毎日','日次'].includes(v)) return 'daily';
    if(['weekly','毎週','週次'].includes(v)) return 'weekly';
    return 'none';
  }
  function normalizeImportDate(value) {
    const v=String(value??'').trim();
    let m=v.match(/^(\d{4})[\/-](\d{1,2})[\/-](\d{1,2})/);
    if(m) return `${m[1]}-${String(m[2]).padStart(2,'0')}-${String(m[3]).padStart(2,'0')}`;
    return v.slice(0,10);
  }
  function normalizeImportTime(value) {
    const v=String(value??'09:00').trim();
    const m=v.match(/^(\d{1,2}):(\d{2})/);
    if(m && Number(m[1])<=23 && Number(m[2])<=59) return `${String(Number(m[1])).padStart(2,'0')}:${m[2]}`;
    return v.slice(0,5);
  }
  function parseIcs(text) {
    const unfolded=text.replace(/\r?\n[ \t]/g,'');
    const blocks=unfolded.split(/BEGIN:VEVENT/i).slice(1);
    return blocks.map(block=>{
      const content=block.split(/END:VEVENT/i)[0];
      const lines=content.split(/\r?\n/);
      const pick=(name)=>lines.find(line=>line.toUpperCase().startsWith(name+':')||line.toUpperCase().startsWith(name+';'))||'';
      const field=(line)=>line.substring(line.indexOf(':')+1).trim().replace(/\\n/gi,' ').replace(/\\,/g,',').replace(/\\;/g,';').replace(/\\\\/g,'\\');
      const dt=pick('DTSTART'); const dtValue=field(dt).replace(/[^0-9TZ]/g,'');
      let date='',time='09:00';
      if(/^\d{8}/.test(dtValue)){ date=`${dtValue.slice(0,4)}-${dtValue.slice(4,6)}-${dtValue.slice(6,8)}`; if(dtValue.length>=15 && dtValue[8]==='T') time=`${dtValue.slice(9,11)}:${dtValue.slice(11,13)}`; }
      const rule=pick('RRULE').toUpperCase();
      const repeat=rule.includes('FREQ=DAILY')?'daily':rule.includes('FREQ=WEEKLY')?'weekly':'none';
      const dayMap={MO:0,TU:1,WE:2,TH:3,FR:4,SA:5,SU:6};
      const byday=rule.match(/(?:^|;)BYDAY=([^;]+)/);
      const repeat_days=repeat==='weekly' && byday ? byday[1].split(',').map(x=>dayMap[x.slice(-2)]).filter(Number.isInteger) : [];
      return {title:field(pick('SUMMARY')),details:field(pick('DESCRIPTION')),date,time,repeat,repeat_days};
    }).filter(e=>e.title && e.date);
  }
  async function importSelectedFile(file) {
    if (!file) return;
    try {
      const text=await file.text();
      const ext=file.name.split('.').pop().toLowerCase();
      let records=[];
      if(ext==='json'){
        const parsed=JSON.parse(text);
        records=Array.isArray(parsed)?parsed:(Array.isArray(parsed.events)?parsed.events:[]);
      } else if(ext==='csv') records=parseCsv(text.replace(/^\uFEFF/,''));
      else if(ext==='ics') records=parseIcs(text);
      else throw new Error(lang()==='en'?'Unsupported file type':'対応していないファイル形式です');
      records=records.map(record=>({...record,date:normalizeImportDate(record.date),time:normalizeImportTime(record.time),repeat:normalizeRepeat(record.repeat)}));
      if(!records.length) throw new Error(lang()==='en'?'No plans were found in this file':'ファイル内に読み込める予定が見つかりません');
      if(!window.confirm(lang()==='en'?`Found ${records.length} plan(s). Import them without deleting existing plans?`:`${records.length}件の予定が見つかりました。既存の予定を残したまま追加しますか？`)) return;
      const result=await window.pywebview.api.import_events(records);
      if(!result.ok) throw new Error(result.error||'Import failed');
      await refresh();
      const msg=lang()==='en'?`${result.imported} imported, ${result.skipped} skipped`:`${result.imported}${tr('importDone')}（${result.skipped}${tr('importSkipped')}）`;
      notify(msg);
      if(result.errors?.length) alert(result.errors.join('\n'));
    } catch(err) {
      console.error(err);
      alert((lang()==='en'?'Could not import this file: ':'ファイルを読み込めませんでした：')+err.message);
    } finally { $('#import-file').value=''; }
  }
  async function exportEvents(format, filters = {scope:'all'}) {
    try {
      const result = await window.pywebview.api.export_events(format, filters);
      if (result.cancelled) return;
      if (!result.ok) throw new Error(result.error || 'Export failed');
      const filename = String(result.path || '').split(/[\\/]/).pop();
      notify(lang()==='en' ? `Saved ${result.count} plan(s): ${filename}` : `${result.count}件を書き出しました：${filename}`);
    } catch (err) {
      console.error(err);
      alert((lang()==='en'?'Could not export: ':'書き出しに失敗しました：') + err.message);
    }
  }

  function updateBulkToolbar() {
    const bar = $('#bulk-toolbar'); if (!bar) return;
    const valid = [...selectedEventIds].filter(id => visibleEventIds.includes(id));
    $('#bulk-count').textContent = `${valid.length}件選択中`;
    bar.hidden = valid.length === 0;
    $('#select-all-visible').checked = visibleEventIds.length > 0 && visibleEventIds.every(id => selectedEventIds.has(id));
  }
  function showUndoToast(message) {
    $('#toast-message').textContent = message;
    const undo = $('#toast-undo'); if (undo) undo.hidden = false;
    $('#toast').classList.add('show'); clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { $('#toast').classList.remove('show'); if(undo) undo.hidden=true; }, 6500);
  }
  function eventsForDate(dateStr) {
    const d = new Date(`${dateStr}T12:00:00`); const weekday=(d.getDay()+6)%7;
    return state.events.filter(e=>{
      if(e.completed && e.repeat==='none') return e.date===dateStr;
      if(e.date===dateStr) return true;
      if(e.repeat==='daily' && e.date<=dateStr) return true;
      if(e.repeat==='weekly' && e.date<=dateStr){const days=Array.isArray(e.repeat_days)&&e.repeat_days.length?e.repeat_days:[(new Date(`${e.date}T12:00:00`).getDay()+6)%7];return days.includes(weekday);}
      return false;
    }).sort((a,b)=>String(a.time).localeCompare(String(b.time)));
  }
  function renderCalendar() {
    const grid=$('#month-grid'); if(!grid) return;
    const year=calendarCursor.getFullYear(), month=calendarCursor.getMonth();
    $('#month-label').textContent=new Intl.DateTimeFormat(lang()==='en'?'en-US':'ja-JP',{year:'numeric',month:'long'}).format(calendarCursor);
    $('#month-weekdays').innerHTML=(lang()==='en'?['Sun','Mon','Tue','Wed','Thu','Fri','Sat']:['日','月','火','水','木','金','土']).map(x=>`<span>${x}</span>`).join('');
    const first=new Date(year,month,1).getDay(); const days=new Date(year,month+1,0).getDate(); const prevDays=new Date(year,month,0).getDate();
    const cells=[];
    for(let i=0;i<42;i++){
      let day, dateObj, other=false;
      if(i<first){day=prevDays-first+i+1;dateObj=new Date(year,month-1,day);other=true;}
      else if(i>=first+days){day=i-first-days+1;dateObj=new Date(year,month+1,day);other=true;}
      else {day=i-first+1;dateObj=new Date(year,month,day);}
      const key=localDateString(dateObj), items=eventsForDate(key), high=items.some(e=>['high','urgent'].includes(e.priority)), done=items.length>0&&items.every(e=>e.completed);
      cells.push(`<button class="month-day ${other?'other-month':''} ${key===selectedCalendarDate?'selected':''} ${key===localDateString()?'is-today':''}" data-calendar-date="${key}"><span>${day}</span>${items.length?`<small>${items.length}</small>`:''}<i class="${done?'done':high?'high':''}"></i></button>`);
    }
    grid.innerHTML=cells.join('');
    const items=eventsForDate(selectedCalendarDate); const titleDate=new Date(`${selectedCalendarDate}T12:00:00`);
    $('#selected-day-title').textContent=titleDate.toLocaleDateString(lang()==='en'?'en-US':'ja-JP',{year:'numeric',month:'long',day:'numeric',weekday:'long'});
    $('#selected-day-count').textContent=`${items.length}件`;
    $('#selected-day-events').innerHTML=items.length?items.map(e=>`<div class="selected-day-event"><time>${escapeHTML(e.time)}</time><div><strong>${escapeHTML(e.title)}</strong><small>${escapeHTML(e.category||'その他')} ・ ${escapeHTML(e.location||'場所未設定')}</small></div>${e.completed?'<span>✓</span>':`<button data-calendar-edit="${escapeHTML(e.id)}">編集</button>`}</div>`).join(''):`<div class="calendar-day-empty">この日はまだ予定がありません。<br>右上から予定を追加できます。</div>`;
  }
  function renderHabits() {
    const host=$('#habit-list'); if(!host) return;
    const habits=state.habits||[], today=localDateString();
    if(!habits.length){host.innerHTML='<div class="habit-empty premium-panel">習慣はまだありません。最初のひとつを登録してみましょう。</div>';return;}
    host.innerHTML=habits.map(h=>{
      const dates=new Set(h.completed_dates||[]); let streak=0; const probe=new Date(`${today}T12:00:00`); if(!dates.has(today)) probe.setDate(probe.getDate()-1);
      for(let i=0;i<366;i++){const key=localDateString(probe);if(!dates.has(key))break;streak++;probe.setDate(probe.getDate()-1);}
      const done=dates.has(today); const week=Array.from({length:7},(_,i)=>{const d=new Date(`${today}T12:00:00`);d.setDate(d.getDate()-6+i);const k=localDateString(d);return `<i class="${dates.has(k)?'done':''}" title="${k}"></i>`;}).join('');
      return `<article class="habit-card premium-panel habit-${escapeHTML(h.color||'mint')}"><div class="habit-card-top"><span class="habit-symbol">✿</span><button class="habit-delete" data-habit-delete="${escapeHTML(h.id)}" title="削除">×</button></div><h3>${escapeHTML(h.name)}</h3><div class="habit-streak">🔥 ${streak}日連続</div><div class="habit-week">${week}</div><button class="habit-check ${done?'done':''}" data-habit-toggle="${escapeHTML(h.id)}">${done?'✓ 今日達成！':'今日の分を完了'}</button></article>`;
    }).join('');
  }
  function renderFocusHistory() {
    const host=$('#focus-history'); if(!host)return;
    const sessions=(state.focus_sessions||[]).slice().reverse().slice(0,8);
    $('#focus-week-minutes').textContent=state.stats?.focus_minutes_week||0;
    host.innerHTML=sessions.length?sessions.map(x=>`<div class="focus-history-row"><span>${escapeHTML(x.label||'集中')}</span><strong>${Number(x.minutes)||0}分</strong><small>${escapeHTML(x.date||'')}</small></div>`).join(''):'<p class="calendar-day-empty">集中記録はまだありません。</p>';
  }
  function renderInsights() {
    if(!$('#weekly-chart'))return;
    const stats=state.stats||{}, habits=state.habits||[], today=localDateString();
    const hit=habits.filter(h=>(h.completed_dates||[]).includes(today)).length;
    $('#insight-completed').textContent=stats.completed_week||0;
    $('#insight-focus').textContent=`${stats.focus_minutes_week||0}分`;
    $('#insight-habits').textContent=habits.length?`${Math.round(hit/habits.length*100)}%`:'—';
    const rows=[]; let max=1;
    for(let i=6;i>=0;i--){const d=new Date();d.setDate(d.getDate()-i);const key=localDateString(d);const n=(state.events||[]).filter(e=>e.completed&&String(e.completed_at||'').slice(0,10)===key).length;max=Math.max(max,n);rows.push({key,n,label:d.toLocaleDateString(lang()==='en'?'en-US':'ja-JP',{weekday:'short'})});}
    $('#weekly-chart').innerHTML=rows.map(r=>`<div class="weekly-bar-column"><span>${r.n}</span><div><i style="height:${Math.max(4,r.n/max*100)}%"></i></div><small>${r.label}</small></div>`).join('');
  }
  function filteredRoutines() {
    const all=Array.isArray(window.NYO_ROUTINE_TEMPLATES)?window.NYO_ROUTINE_TEMPLATES:[];
    const q=($('#routine-search')?.value||'').trim().toLowerCase();
    const category=$('#routine-category')?.value||'';
    return all.filter(x=>(!category||x.group===category) && (!q||`${x.title} ${x.group} ${x.details} ${x.tags.join(' ')}`.toLowerCase().includes(q)));
  }
  function renderRoutines() {
    const host=$('#routine-grid'); if(!host)return;
    const all=Array.isArray(window.NYO_ROUTINE_TEMPLATES)?window.NYO_ROUTINE_TEMPLATES:[];
    const select=$('#routine-category');
    if(select && select.options.length===1){ [...new Set(all.map(x=>x.group))].forEach(name=>{const o=document.createElement('option');o.value=name;o.textContent=name;select.appendChild(o);}); }
    const list=filteredRoutines();
    const pages=Math.max(1,Math.ceil(list.length/ROUTINE_PAGE_SIZE)); routinePage=Math.min(routinePage,pages-1);
    const page=list.slice(routinePage*ROUTINE_PAGE_SIZE,(routinePage+1)*ROUTINE_PAGE_SIZE);
    $('#routine-count').textContent=lang()==='en'?`${list.length} presets`:`${list.length}件`;
    $('#routine-page-label').textContent=`${routinePage+1} / ${pages}`;
    $('#routine-prev').disabled=routinePage<=0;$('#routine-next').disabled=routinePage>=pages-1;
    host.innerHTML=page.map(x=>`<article class="routine-card premium-panel"><div class="routine-card-top"><span>${escapeHTML(x.group)}</span><small>${x.duration}分 · ${escapeHTML(x.priority==='high'?'優先度 高':x.priority==='low'?'優先度 低':'通常')}</small></div><h3>${escapeHTML(x.title)}</h3><p>${escapeHTML(x.details)}</p><div class="routine-card-meta"><span>◷ ${x.duration}分</span><span>◉ ${x.reminder_minutes?`${x.reminder_minutes}分前`:'開始時'}</span></div><button class="primary-button routine-use" data-routine-id="${escapeHTML(x.id)}">このテンプレートを使う <span>↗</span></button></article>`).join('') || `<div class="routine-empty">${lang()==='en'?'No matching presets.':'条件に合うテンプレートがありません。'}</div>`;
  }
  function useRoutine(id, trigger) {
    const item=(window.NYO_ROUTINE_TEMPLATES||[]).find(x=>x.id===id); if(!item)return;
    openModal(null,trigger);
    $('#event-title').value=item.title;
    $('#event-category').value=item.category;
    $('#event-priority').value=item.priority;
    $('#event-duration').value=String(item.duration);
    $('#event-color').value=item.color;
    $('#event-reminder').value=String(item.reminder_minutes);
    $('#event-tags').value=item.tags.join(', ');
    $('#event-checklist').value=item.checklist.join('\n');
    $('#event-details').value=item.details;
    $('#event-repeat').value='none';
    setRepeatDaysVisibility(false);
    setTimeout(()=>$('#event-title').focus(),90);
  }
  function renderFeatures() {
    const host=$('#feature-grid'); if(!host||!Array.isArray(window.NYO_FEATURE_CATALOG))return;
    const all=window.NYO_FEATURE_CATALOG, query=($('#feature-search')?.value||'').trim().toLowerCase(), category=$('#feature-category')?.value||'', status=$('#feature-status')?.value||'all';
    if($('#feature-category').options.length===1){[...new Set(all.map(x=>x.category))].forEach(cat=>{const opt=document.createElement('option');opt.value=cat;opt.textContent=cat;$('#feature-category').appendChild(opt);});}
    const live=all.filter(x=>x.status==='live').length; $('#feature-total-count').textContent=`${all.length.toLocaleString()}+`;$('#feature-live-count').textContent=live;$('#feature-planned-count').textContent=all.length-live;
    let filtered=all.filter(x=>(!query||`${x.title} ${x.description} ${x.category}`.toLowerCase().includes(query))&&(!category||x.category===category));
    if(status==='live')filtered=filtered.filter(x=>x.status==='live');
    if(status==='planned')filtered=filtered.filter(x=>x.status==='planned');
    if(status==='favorite')filtered=filtered.filter(x=>favoriteFeatures.has(x.id));
    const pageCount=Math.max(1,Math.ceil(filtered.length/featurePageSize));featurePage=Math.max(0,Math.min(featurePage,pageCount-1));
    $('#feature-result-count').textContent=`${filtered.length.toLocaleString()}項目`;
    const pageItems=filtered.slice(featurePage*featurePageSize,(featurePage+1)*featurePageSize);
    host.innerHTML=pageItems.length?pageItems.map(x=>`<article class="feature-card"><div class="feature-card-top"><span class="feature-category">${escapeHTML(x.category)}</span><button class="feature-favorite ${favoriteFeatures.has(x.id)?'active':''}" data-feature-fav="${x.id}" title="お気に入り">${favoriteFeatures.has(x.id)?'★':'☆'}</button></div><h3>${escapeHTML(x.title.replace(x.category+'：',''))}</h3><p>${escapeHTML(x.description)}</p><span class="feature-status ${x.status}">${x.status==='live'?'✓ 実装済み':'◇ 開発候補'}</span></article>`).join(''):'<div class="list-empty">該当する機能がありません。</div>';
    $('#feature-page-label').textContent=`${featurePage+1} / ${pageCount}`;$('#feature-prev').disabled=featurePage===0;$('#feature-next').disabled=featurePage>=pageCount-1;
  }
  function filteredActions() {
    const all = Array.isArray(window.NYO_ACTION_CATALOG) ? window.NYO_ACTION_CATALOG : [];
    const q = ($('#action-search')?.value || '').trim().toLowerCase();
    const category = $('#action-category')?.value || '';
    return all.filter(x => (!category || x.category === category) && (!q || `${x.title} ${x.description} ${x.category}`.toLowerCase().includes(q)));
  }
  function renderActions() {
    const host = $('#action-grid'); if (!host) return;
    const all = Array.isArray(window.NYO_ACTION_CATALOG) ? window.NYO_ACTION_CATALOG : [];
    const select = $('#action-category');
    if (select && select.options.length === 1) {
      [...new Set(all.map(x => x.category))].forEach(cat => { const option = document.createElement('option'); option.value = cat; option.textContent = cat; select.appendChild(option); });
    }
    const list = filteredActions();
    const pages = Math.max(1, Math.ceil(list.length / ACTION_PAGE_SIZE));
    actionPage = Math.max(0, Math.min(actionPage, pages - 1));
    const page = list.slice(actionPage * ACTION_PAGE_SIZE, (actionPage + 1) * ACTION_PAGE_SIZE);
    $('#action-total').textContent = all.length.toLocaleString();
    $('#action-count').textContent = `${list.length}件`;
    $('#action-page-label').textContent = `${actionPage+1} / ${pages}`;
    $('#action-prev').disabled = actionPage === 0;
    $('#action-next').disabled = actionPage >= pages - 1;
    host.innerHTML = page.map(x => `<article class="action-card premium-panel"><div class="action-card-head"><span>${escapeHTML(x.category)}</span><small>${escapeHTML(x.id)}</small></div><h3>${escapeHTML(x.title)}</h3><p>${escapeHTML(x.description)}</p><button class="primary-button action-run" data-action-preset="${escapeHTML(x.id)}">実行する <span>↗</span></button></article>`).join('') || '<div class="list-empty">該当するアクションがありません。</div>';
  }
  function applyUiProfile(zoom, density) {
    const safeZoom = Math.max(.8, Math.min(1.35, Number(zoom) || 1));
    const valid = ['standard','compact','spacious','high-contrast','reduced-motion'];
    const safeDensity = valid.includes(density) ? density : 'standard';
    document.body.style.zoom = String(safeZoom);
    document.body.dataset.density = safeDensity;
    try { localStorage.setItem('nyonyo-ui-zoom', String(safeZoom)); localStorage.setItem('nyonyo-ui-density', safeDensity); } catch (_) {}
  }
  function restoreUiProfile() {
    try { applyUiProfile(localStorage.getItem('nyonyo-ui-zoom') || 1, localStorage.getItem('nyonyo-ui-density') || 'standard'); } catch (_) { applyUiProfile(1, 'standard'); }
  }
  async function runActionPreset(id, trigger) {
    const item = (window.NYO_ACTION_CATALOG || []).find(x => x.id === id);
    if (!item) return;
    const p = item.payload || {};
    try {
      if (item.kind === 'focus') {
        if (focusEndAt) { notify('タイマー実行中は時間を変更できません。一時停止してからお試しください。'); return; }
        focusDurationSeconds = Number(p.minutes) * 60; focusRemainingSeconds = focusDurationSeconds; formatFocus();
        $$('.focus-presets button').forEach(b => b.classList.toggle('active', Number(b.dataset.focusMin) === Number(p.minutes)));
        $('#focus-label').textContent = `集中 ${p.minutes}分`;
        $('#focus-subtext').textContent = 'アクション集のプリセットを適用しました。';
        setView('focus', trigger); notify(`${p.minutes}分の集中タイマーを設定しました`);
      } else if (item.kind === 'notification') {
        const result = await window.pywebview.api.update_settings(p);
        if (!result.ok) throw new Error(result.error || '通知設定を保存できませんでした');
        state.settings = result.settings; loadSettings(); setView('settings', trigger); notify('通知プロファイルを保存しました');
      } else if (item.kind === 'theme') {
        const result = await window.pywebview.api.update_settings({theme:p.theme});
        if (!result.ok) throw new Error(result.error || 'テーマを保存できませんでした');
        state.settings = result.settings; loadSettings(); applyUiProfile(p.zoom, document.body.dataset.density || 'standard');
        setView('settings', trigger); notify(`テーマと画面倍率を適用しました（${Math.round(p.zoom*100)}%）`);
      } else if (item.kind === 'habit') {
        const result = await window.pywebview.api.create_habit(p.name, p.color, p.target);
        if (!result.ok) { notify(result.error || '習慣を追加できませんでした'); return; }
        await refresh(); setView('habits', trigger); notify(`習慣「${p.name}」を追加しました`);
      } else if (item.kind === 'event' || item.kind === 'checklist') {
        openModal(null, trigger);
        $('#event-title').value = p.title || item.title;
        $('#event-category').value = p.category || 'その他';
        $('#event-priority').value = p.priority || 'normal';
        $('#event-duration').value = String([15,25,30,45,60,90,120,180].includes(Number(p.duration)) ? p.duration : 30);
        $('#event-reminder').value = String([0,5,10,15,30,60,1440].includes(Number(p.reminder_minutes)) ? p.reminder_minutes : 0);
        $('#event-color').value = p.color || 'default';
        $('#event-tags').value = (p.tags || []).join(', ');
        $('#event-checklist').value = (p.checklist || []).join('\n');
        $('#event-details').value = p.details || '';
        $('#event-date').value = localDateString();
        $('#event-time').value = '09:00';
        $('#event-repeat').value = 'none'; setRepeatDaysVisibility(false);
        notify('予定フォームにプリセットを反映しました。内容を確認して保存してください。');
      } else if (item.kind === 'calendar') {
        const target = new Date(); target.setDate(target.getDate() + Number(p.offset || 0));
        selectedCalendarDate = localDateString(target); calendarCursor = new Date(target.getFullYear(), target.getMonth(), 1);
        setView('calendar', trigger); renderCalendar(); notify(`カレンダーを${p.offset===0?'今日':p.offset>0?`${p.offset}日後`:`${Math.abs(p.offset)}日前`}へ移動しました`);
      } else if (item.kind === 'filter') {
        activeSmartFilter = {...p, label:item.title}; listFilter = 'all';
        $('#event-search').value = ''; $('#category-filter').value = ''; $('#priority-filter').value = '';
        setView('all', trigger); renderAllEvents(); notify(`スマート検索「${item.title}」を適用しました`);
      } else if (item.kind === 'export') {
        await exportEvents(p.format, {scope:p.scope});
      } else if (item.kind === 'accessibility') {
        applyUiProfile(p.zoom, p.density); notify(`表示設定を適用しました：${Math.round(p.zoom*100)}%・${p.density}`);
      } else if (item.kind === 'motion') {
        const result = await window.pywebview.api.update_settings(p);
        if (!result.ok) throw new Error(result.error || '演出設定を保存できませんでした');
        state.settings = result.settings; loadSettings(); applyParticleSettings(true);
        setView('settings', trigger); notify('モーション・パーティクル設定を適用しました');
      }
    } catch (error) {
      console.error(error); notify(error.message || 'アクションを実行できませんでした');
    }
  }

  function parseQuickAdd(raw) {
    let text=raw.trim(), dateValue=localDateString(), timeValue='09:00', category='その他', priority='normal', duration=30;
    const now=new Date();
    if(/^(明日|あした|tomorrow)\s*/i.test(text)){const d=new Date();d.setDate(d.getDate()+1);dateValue=localDateString(d);text=text.replace(/^(明日|あした|tomorrow)\s*/i,'');}
    else if(/^(今日|きょう|today)\s*/i.test(text)){text=text.replace(/^(今日|きょう|today)\s*/i,'');}
    const iso=text.match(/(20\d{2}-\d{1,2}-\d{1,2})/);if(iso){dateValue=normalizeImportDate(iso[1]);text=text.replace(iso[0],'');}
    const md=text.match(/(\d{1,2})月(\d{1,2})日/);if(md){dateValue=`${now.getFullYear()}-${String(+md[1]).padStart(2,'0')}-${String(+md[2]).padStart(2,'0')}`;text=text.replace(md[0],'');}
    const tm=text.match(/(\d{1,2})[:：](\d{2})|(?:^|\s)(\d{1,2})時(?:(\d{1,2})分?)?/);if(tm){const h=Number(tm[1]||tm[3]),m=Number(tm[2]||tm[4]||0);if(h<=23&&m<=59)timeValue=`${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}`;text=text.replace(tm[0],' ');}
    const cat=text.match(/#([^\s#]+)/);if(cat){category=cat[1].slice(0,32);text=text.replace(cat[0],' ');}
    const pri=text.match(/!(最優先|緊急|高|低|urgent|high|low)/i);if(pri){const v=pri[1].toLowerCase();priority=['最優先','緊急','urgent'].includes(v)?'urgent':['高','high'].includes(v)?'high':'low';text=text.replace(pri[0],' ');}
    const dur=text.match(/(\d+)\s*(分|min|minutes|時間|h)/i);if(dur){duration=Math.min(600,Math.max(5,Number(dur[1])*(/時間|h/i.test(dur[2])?60:1)));text=text.replace(dur[0],' ');}
    return {title:text.replace(/\s+/g,' ').trim(),date:dateValue,time:timeValue,category,priority,duration,repeat:'none',details:''};
  }
  async function runQuickAdd(){const input=$('#quick-add-input'),raw=input.value;if(!raw.trim())return;const payload=parseQuickAdd(raw);if(!payload.title){notify('予定名を入力してください');return;}const result=await window.pywebview.api.save_event(payload);if(!result.ok){notify(result.error||'追加に失敗しました');return;}input.value='';await refresh();notify('クイック追加しました');}
  let commandItems=[];
  const COMMAND_PAGES = [
    {label:'ダッシュボード',desc:'今日の予定・概要',view:'home',terms:'home dashboard 今日 予定 概要'},
    {label:'すべての予定',desc:'予定一覧・検索・一括操作',view:'all',terms:'予定 一覧 検索 編集 削除 完了'},
    {label:'カレンダー',desc:'月間カレンダー・日付移動',view:'calendar',terms:'月間 日付 カレンダー calendar'},
    {label:'習慣トラッカー',desc:'習慣の登録・毎日の記録',view:'habits',terms:'習慣 habit streak'},
    {label:'集中タイマー',desc:'集中時間・セッション履歴',view:'focus',terms:'集中 focus pomodoro タイマー'},
    {label:'インサイト',desc:'週間の振り返り・統計',view:'insights',terms:'統計 グラフ insight'},
    {label:'実績・レベル',desc:'100個のバッジ・XP・レベル',view:'achievements',terms:'実績 achievement バッジ xp level レベル'},
    {label:'ルーティン集',desc:'500件の予定テンプレート',view:'routines',terms:'routine ルーティン テンプレート'},
    {label:'機能ライブラリ',desc:'実装済み機能・開発候補を検索',view:'features',terms:'機能 feature library 実装 候補'},
    {label:'実行アクション',desc:'2,500件の操作プリセット',view:'actions',terms:'action アクション プリセット 操作'},
    {label:'通知・設定',desc:'通知音・読み上げ・テーマ・連携',view:'settings',terms:'設定 通知 音 音声 テーマ language 言語'}
  ];
  const SEARCHABLE_SETTINGS = [
    {label:'通知音の種類',desc:'やさしいチャイム・木の音・カリンバなど',terms:'通知 音 音色 チャイム ベル 木 水滴 カリンバ',selector:'#sound-profile'},
    {label:'通知音の音量',desc:'家族向けの控えめ音量など',terms:'通知 音量 小さい 大きい 家族 控えめ',selector:'#sound-volume'},
    {label:'通知の繰り返し間隔',desc:'再生終了後の待ち時間',terms:'通知 反復 繰り返し 間隔 秒 0.8',selector:'#notification-repeat-interval'},
    {label:'確認後の音声',desc:'確認しましたの読み上げ',terms:'確認 音声 読み上げ speech',selector:'#speech-enabled'},
    {label:'ポップアップ表示位置',desc:'左下・右下・左上・右上',terms:'ポップアップ 表示位置 左下 右下',selector:'#popup-position'},
    {label:'おやすみ時間',desc:'夜間の通知音を停止',terms:'おやすみ 夜間 静か quiet hours',selector:'#quiet-hours-enabled'},
    {label:'Windows起動時の自動起動',desc:'サインイン後に自動で起動',terms:'自動 起動 windows startup',selector:'#autostart-enabled'},
    {label:'デスクトップショートカット',desc:'Ctrl + Alt + N で起動',terms:'ショートカット hotkey ctrl alt n 起動',selector:'#desktop-shortcut'},
    {label:'画面テーマ',desc:'10種類のテーマを切り替える',terms:'テーマ 色 デザイン mint lavender forest',selector:'#theme-choices'},
    {label:'パーティクル密度',desc:'背景の光の粒の量',terms:'粒子 パーティクル particle 背景 光',selector:'#ambient-particle-density'},
    {label:'アニメーションの強さ',desc:'おだやか・標準・元気',terms:'アニメーション motion 動き 演出',selector:'#motion-intensity'},
    {label:'表示言語',desc:'日本語・English',terms:'言語 language 日本語 英語 english',selector:'#language-select'},
    {label:'カレンダー連携',desc:'Google・OutlookのICSフィード',terms:'google outlook 連携 ics カレンダー',selector:'#calendar-url'},
    {label:'データバックアップ',desc:'予定・設定・実績を保存',terms:'バックアップ backup 保存 復元',selector:'#backup-export'},
    {label:'操作時の効果音',desc:'ぽきっ・ぽこっなど',terms:'操作音 効果音 ぽきっ ぽこっ sound',selector:'#ui-sound-profile'},
    {label:'初回チュートリアル',desc:'使い方ガイドを再生',terms:'チュートリアル ガイド 初回 help tutorial',selector:'#replay-tutorial'}
  ];
  function openCommandPalette(prefill=''){
    const backdrop=$('#command-backdrop');
    backdrop.classList.add('show');backdrop.setAttribute('aria-hidden','false');
    $('#command-search').value=prefill;
    renderCommandResults();$('#command-search').focus();
    if(prefill) $('#command-search').setSelectionRange(prefill.length,prefill.length);
  }
  function closeCommandPalette(){const backdrop=$('#command-backdrop');backdrop.classList.remove('show');backdrop.setAttribute('aria-hidden','true');}
  function buildSearchResult(label,desc,type,run,score=0){return {label,desc,type,run,score};}
  function renderCommandResults(){
    const raw=$('#command-search').value||'';
    const q=raw.trim().toLocaleLowerCase();
    const results=[];
    const push=(item)=>{if(results.length<100)results.push(item);};
    const pages=COMMAND_PAGES.filter(x=>!q||`${x.label} ${x.desc} ${x.terms}`.toLocaleLowerCase().includes(q));
    pages.forEach(x=>push(buildSearchResult(x.label,x.desc,'画面',()=>setView(x.view),0)));
    if(q){
      SEARCHABLE_SETTINGS.filter(x=>`${x.label} ${x.desc} ${x.terms}`.toLocaleLowerCase().includes(q)).forEach(x=>push(buildSearchResult(x.label,x.desc,'設定',()=>openSettingSearchResult(x.selector),1)));
      const eventMatches=(state.events||[]).filter(x=>`${x.title||''} ${x.details||''} ${x.category||''} ${(x.tags||[]).join(' ')} ${x.location||''}`.toLocaleLowerCase().includes(q)).slice(0,8);
      eventMatches.forEach(x=>push(buildSearchResult(x.title,`${x.date||''} ${x.time||''} · ${x.category||'その他'}`,'予定',()=>{listFilter='all';activeSmartFilter=null;$('#event-search').value=x.title;$('#category-filter').value='';$('#priority-filter').value='';setView('all');renderAllEvents();},2)));
      const actions=(window.NYO_ACTION_CATALOG||[]).filter(x=>`${x.title} ${x.description} ${x.category}`.toLocaleLowerCase().includes(q)).slice(0,18);
      actions.forEach(x=>push(buildSearchResult(x.title,`${x.category} · ${x.description}`,'実行アクション',()=>runActionPreset(x.id),3)));
      const features=(window.NYO_FEATURE_CATALOG||[]).filter(x=>`${x.title} ${x.description} ${x.category}`.toLocaleLowerCase().includes(q)).slice(0,14);
      features.forEach(x=>push(buildSearchResult(x.title,`${x.category} · ${x.status==='live'?'実装済み':'開発候補'}`,'機能ライブラリ',()=>{setView('features');$('#feature-search').value=x.title;featurePage=0;renderFeatures();},4)));
      const routines=(window.NYO_ROUTINE_TEMPLATES||[]).filter(x=>`${x.title} ${x.details} ${x.group} ${x.category}`.toLocaleLowerCase().includes(q)).slice(0,12);
      routines.forEach(x=>push(buildSearchResult(x.title,`${x.group} · ${x.duration}分`,'ルーティン',()=>useRoutine(x.id,$('#global-search-trigger')) ,5)));
      const achievements=(state.achievements||[]).filter(x=>`${x.title} ${x.description} ${x.category} ${x.id}`.toLocaleLowerCase().includes(q)).slice(0,10);
      achievements.forEach(x=>push(buildSearchResult(`${x.icon||'✦'} ${x.title}`,`${x.category} · ${x.earned?'獲得済み':'未獲得'}`,'実績',()=>{achievementSearch=x.title;$('#achievement-search').value=x.title;achievementFilter='all';$('#achievement-category-filter').value='';achievementPage=0;setView('achievements');renderAchievements();},6)));
    } else {
      SEARCHABLE_SETTINGS.slice(0,5).forEach(x=>push(buildSearchResult(x.label,x.desc,'設定',()=>openSettingSearchResult(x.selector),1)));
    }
    // Keep the best matches first while retaining navigation shortcuts near the top.
    if(q) results.sort((a,b)=>a.score-b.score || a.label.localeCompare(b.label,'ja'));
    commandItems=results.slice(0,100);commandSelection=0;
    const typeNames = lang()==='en' ? {'画面':'Page','設定':'Setting','予定':'Plan','実行アクション':'Action','機能ライブラリ':'Feature','ルーティン':'Routine','実績':'Achievement'} : {};
    $('#command-results').innerHTML=commandItems.map((x,i)=>`<button class="command-item ${i===0?'active':''}" data-command-index="${i}" type="button"><span>${escapeHTML(x.label)}</span><small>${escapeHTML(x.desc)}</small><em class="command-type">${escapeHTML(typeNames[x.type]||x.type)}</em><kbd>↵</kbd></button>`).join('')||`<p class="command-empty">${lang()==='en'?'No matches. Try another search term.':'該当する機能がありません。別の言葉で検索してください。'}</p>`;
    $('#command-result-count').textContent=q?(lang()==='en'?`${commandItems.length} matches`:`${commandItems.length}件の候補`):(lang()==='en'?'Quick access':'よく使う機能');
  }
  let activeSettingsCategory='notifications';
  const SETTINGS_CARD_GROUPS={motion:'appearance',language:'appearance',acknowledgement:'notifications',notification:'notifications',background:'behavior',effects:'behavior',calendar:'data','appearance-theme':'appearance',backup:'data'};
  function renderSettingsWorkspace(){
    const query=($('#settings-page-search-input')?.value||'').trim().toLocaleLowerCase();
    const cards=$$('#view-settings .settings-grid > .settings-card');
    let visibleCards=0, visibleControls=0;
    cards.forEach(card=>{
      const category=card.dataset.settingsCategory||SETTINGS_CARD_GROUPS[card.dataset.settingCard]||'data';
      const body=card.querySelector('.settings-card-content');
      const heading=card.querySelector('.settings-card-heading')?.textContent||'';
      const nodes=body?[...body.children]:[];
      let nodeMatches=0;
      if(query){
        const headingMatches=heading.toLocaleLowerCase().includes(query);
        nodes.forEach(node=>{
          const matches=headingMatches||node.textContent.toLocaleLowerCase().includes(query);
          node.hidden=!matches;
          if(matches)nodeMatches++;
        });
      }else nodes.forEach(node=>{node.hidden=false;});
      const categoryMatches=activeSettingsCategory==='all'||category===activeSettingsCategory;
      const queryMatches=!query||heading.toLocaleLowerCase().includes(query)||nodeMatches>0;
      const show=query?queryMatches:categoryMatches;
      card.hidden=!show;
      if(show){visibleCards++;visibleControls+=query?nodeMatches:nodes.length;}
    });
    $$('[data-settings-filter]').forEach(button=>{
      const active=button.dataset.settingsFilter===activeSettingsCategory&&!query;
      button.classList.toggle('active',active);button.setAttribute('aria-selected',String(active));
    });
    const count=$('#settings-result-count');
    if(count){
      const labels=lang()==='en'?{notifications:'Notification settings',appearance:'Appearance settings',behavior:'App behavior settings',data:'Data and connection settings',all:'All settings'}:{notifications:'通知の設定',appearance:'見た目・動きの設定',behavior:'アプリの動作設定',data:'データ・連携の設定',all:'すべての設定'};
      count.textContent=query?(lang()==='en'?`${visibleCards} matching groups · ${visibleControls} matching rows`:`${visibleCards}グループ・${visibleControls}項目が見つかりました`):`${labels[activeSettingsCategory]||labels.all} · ${visibleCards}/${cards.length}`;
    }
    const clear=$('#settings-search-clear');if(clear)clear.hidden=!query;
    const summary=$('#settings-workspace-summary');if(summary)summary.textContent=query?(lang()==='en'?'Search results across all settings':'全カテゴリから検索しています'):(lang()==='en'?'Choose a category to show only related options':'カテゴリを選ぶと、関連する設定だけを表示します');
  }
  function setSettingsCategory(category){
    const localSearch=$('#settings-page-search-input');if(localSearch&&localSearch.value)localSearch.value='';
    activeSettingsCategory=SETTINGS_CARD_GROUPS[category]||category||'notifications';
    if(!['notifications','appearance','behavior','data','all'].includes(activeSettingsCategory))activeSettingsCategory='all';
    renderSettingsWorkspace();
    try{localStorage.setItem('nyonyo-v30-settings-category',activeSettingsCategory);}catch(_){}
  }
  function openSettingSearchResult(selector){
    setView('settings',$('#global-search-trigger'));
    window.setTimeout(()=>{
      const target=$(selector); if(!target)return;
      const card=target.closest('.settings-card')||target;
      const category=card.dataset.settingsCategory||'all';
      activeSettingsCategory=category;
      if($('#settings-page-search-input'))$('#settings-page-search-input').value='';
      renderSettingsWorkspace();
      card.classList.remove('is-collapsed');
      const body=card.querySelector('.settings-card-content');
      const toggle=card.querySelector('.settings-card-toggle');
      if(body)body.hidden=false;
      if(toggle){toggle.setAttribute('aria-expanded','true');toggle.setAttribute('aria-label',`${card.querySelector('h2')?.textContent||'設定'}を折りたたむ`);const text=toggle.querySelector('.settings-toggle-text');if(text)text.textContent=lang()==='en'?'Collapse':'設定を閉じる';}
      if(card.dataset.settingKey)try{localStorage.setItem(card.dataset.settingKey,'0');}catch(_){}
      card.classList.add('search-highlight');
      card.scrollIntoView({behavior:'smooth',block:'center'});
      if(target.matches('input,select,button,textarea'))target.focus({preventScroll:true});
      window.setTimeout(()=>card.classList.remove('search-highlight'),2200);
    },120);
  }
  function executeCommand(index){const item=commandItems[index];if(!item)return;closeCommandPalette();item.run();}
  function initSettingsWorkspace(){
    try{activeSettingsCategory=localStorage.getItem('nyonyo-v30-settings-category')||'notifications';}catch(_){activeSettingsCategory='notifications';}
    if(!['notifications','appearance','behavior','data','all'].includes(activeSettingsCategory))activeSettingsCategory='notifications';
    $$('[data-settings-filter]').forEach(button=>button.addEventListener('click',()=>setSettingsCategory(button.dataset.settingsFilter)));
    $('#settings-page-search-input')?.addEventListener('input',renderSettingsWorkspace);
    $('#settings-search-clear')?.addEventListener('click',()=>{const input=$('#settings-page-search-input');if(input)input.value='';renderSettingsWorkspace();input?.focus();});
    renderSettingsWorkspace();
  }
  function initNavGroups(){
    try{navGroupState=JSON.parse(localStorage.getItem('nyonyo-nav-groups')||'{}')||{};}catch(_){navGroupState={};}
    document.querySelectorAll('.nav-group').forEach(group=>{
      const key=group.dataset.navGroup;
      const hasActive=!!group.querySelector('.nav-item.active');
      const savedState=Object.prototype.hasOwnProperty.call(navGroupState,key);
      const collapsed=!hasActive&&(savedState?navGroupState[key]===true:true);
      group.classList.toggle('is-collapsed',collapsed);
      const toggle=group.querySelector('.nav-group-toggle');
      const items=group.querySelector('.nav-group-items');
      if(items&&!items.id)items.id=`nav-group-items-${key}`;
      if(items)toggle?.setAttribute('aria-controls',items.id);
      toggle?.setAttribute('aria-expanded',String(!collapsed));
      toggle?.addEventListener('click',()=>{
        const next=group.classList.toggle('is-collapsed');toggle.setAttribute('aria-expanded',String(!next));navGroupState[key]=next;
        try{localStorage.setItem('nyonyo-nav-groups',JSON.stringify(navGroupState));}catch(_){}
      });
    });
  }
  function enhanceSettingsCards(){
    const grid=$('.settings-grid');if(!grid||grid.dataset.enhanced==='1')return;
    grid.dataset.enhanced='1';
    grid.querySelectorAll(':scope > .settings-card').forEach((card,index)=>{
      const heading=card.querySelector('.settings-card-heading');if(!heading)return;
      const title=heading.querySelector('h2')?.textContent?.trim()||`設定 ${index+1}`;
      const key=`nyonyo-v30-settings-card-${card.dataset.settingCard||index}`;
      const legacyKey=`nyonyo-v29-settings-card-${index}`;
      const body=document.createElement('div');body.className='settings-card-content';
      [...card.childNodes].filter(node=>node!==heading).forEach(node=>body.appendChild(node));
      card.appendChild(body);card.dataset.settingKey=key;
      const toggle=document.createElement('button');toggle.className='settings-card-toggle';toggle.type='button';
      toggle.setAttribute('aria-controls',`${key}-content`);body.id=`${key}-content`;
      toggle.innerHTML='<span class="settings-toggle-text">設定を閉じる</span><span class="settings-toggle-chevron" aria-hidden="true">⌄</span>';
      heading.appendChild(toggle);
      let saved=null;try{saved=localStorage.getItem(key);if(saved===null)saved=localStorage.getItem(legacyKey);}catch(_){}
      const defaultCollapsed=!['notification','acknowledgement'].includes(card.dataset.settingCard);
      const collapsed=saved===null?defaultCollapsed:saved==='1';
      const update=next=>{card.classList.toggle('is-collapsed',next);body.hidden=next;toggle.setAttribute('aria-expanded',String(!next));toggle.setAttribute('aria-label',`${title}${next?'を展開':'を折りたたむ'}`);const label=toggle.querySelector('.settings-toggle-text');if(label)label.textContent=lang()==='en'?(next?'Expand settings':'Collapse settings'):(next?'設定を開く':'設定を閉じる');};
      update(collapsed);
      toggle.addEventListener('click',()=>{const next=!card.classList.contains('is-collapsed');update(next);try{localStorage.setItem(key,next?'1':'0');}catch(_){}});
    });
  }
  async function updateHabit(action, id){let result;if(action==='toggle')result=await window.pywebview.api.toggle_habit(id,localDateString());else result=await window.pywebview.api.delete_habit(id);if(result?.ok){await refresh();notify(action==='toggle'?'習慣の記録を更新しました':'習慣を削除しました');}}
  function formatFocus(){const n=Math.max(0,focusRemainingSeconds),m=Math.floor(n/60),sec=n%60;$('#focus-clock').textContent=`${String(m).padStart(2,'0')}:${String(sec).padStart(2,'0')}`;const percent=100*(1-n/focusDurationSeconds);$('#focus-progress-bar').style.width=`${Math.max(0,Math.min(100,percent))}%`;}
  function stopFocusLoop(){if(focusInterval){clearInterval(focusInterval);focusInterval=null;}}
  function tickFocus(){if(!focusEndAt)return;focusRemainingSeconds=Math.max(0,Math.ceil((focusEndAt-Date.now())/1000));formatFocus();if(focusRemainingSeconds<=0){stopFocusLoop();focusEndAt=null;$('#focus-start').textContent='もう一度集中';const elapsed=Math.round(focusDurationSeconds/60);window.pywebview.api.record_focus_session(elapsed,'集中タイム').then(async r=>{if(r.ok){await window.pywebview.api.notify_focus_complete(elapsed,'集中タイム');await refresh();notify('集中セッションを記録しました');}});$('#focus-subtext').textContent='おつかれさま！少し休憩しましょう。';}}
  function startPauseFocus(){if(focusEndAt){focusRemainingSeconds=Math.max(0,Math.ceil((focusEndAt-Date.now())/1000));focusEndAt=null;stopFocusLoop();$('#focus-start').textContent='再開';$('#focus-subtext').textContent='一時停止中';return;}if(focusRemainingSeconds<=0)focusRemainingSeconds=focusDurationSeconds;focusStartedAt=Date.now();focusEndAt=Date.now()+focusRemainingSeconds*1000;$('#focus-start').textContent='一時停止';$('#focus-subtext').textContent='いいペースで進めましょう。';tickFocus();focusInterval=setInterval(tickFocus,250);}
  function resetFocus(){stopFocusLoop();focusEndAt=null;focusRemainingSeconds=focusDurationSeconds;formatFocus();$('#focus-start').textContent='集中を開始';$('#focus-subtext').textContent='準備ができたらスタート。';}
  async function restoreBackup(file){if(!file)return;try{const data=JSON.parse(await file.text());if(!confirm('現在の予定・習慣・設定をバックアップの内容で置き換えます。続けますか？'))return;const result=await window.pywebview.api.restore_backup(data);if(!result.ok)throw new Error(result.error);await refresh();notify(`${result.count}件の予定を復元しました`);}catch(e){alert('バックアップを復元できませんでした：'+e.message);}finally{$('#backup-import').value='';}}

  function bindEvents() {
    initNavGroups();
    $('#global-search-trigger').addEventListener('click',()=>openCommandPalette());
    $$('.nav-item').forEach(button => button.addEventListener('click', () => setView(button.dataset.view, button)));
    $('#add-event-top').addEventListener('click', (e) => openModal(null, e.currentTarget));
    $('#add-event-all').addEventListener('click', (e) => openModal(null, e.currentTarget));
    $('#show-all-home').addEventListener('click', (e) => setView('all', e.currentTarget));
    $('#modal-close').addEventListener('click', closeModal);
    $('#modal-cancel').addEventListener('click', closeModal);
    $('#event-modal').addEventListener('click', e => { if (e.target === $('#event-modal')) closeModal(); });
    $('#event-form').addEventListener('submit', saveEvent);
    $('#event-repeat').addEventListener('change', () => setRepeatDaysVisibility(true));
    $('#event-date').addEventListener('change', () => { if ($('#event-repeat').value === 'weekly' && !$$('[data-repeat-day]:checked').length) setRepeatDaysVisibility(true); });
    $('#all-events').addEventListener('click', e => {
      const button = e.target.closest('[data-action]');
      if (button) handleEventAction(button.dataset.action, button.dataset.id);
    });
    $$('.filter-pill').forEach(button => button.addEventListener('click', () => {
      activeSmartFilter = null;
      listFilter = button.dataset.filter;
      $$('.filter-pill').forEach(b => b.classList.toggle('active', b.dataset.filter === listFilter));
      renderAllEvents();
    }));
    $('#event-search').addEventListener('input', renderAllEvents);
    $('#event-sort').addEventListener('change', renderAllEvents);
    $('#category-filter').addEventListener('change', renderAllEvents);
    $('#priority-filter').addEventListener('change', renderAllEvents);
    $('#all-events').addEventListener('change', async e => {
      const box=e.target.closest('[data-select-event]');
      if(box){box.checked?selectedEventIds.add(box.dataset.selectEvent):selectedEventIds.delete(box.dataset.selectEvent);updateBulkToolbar();}
      const check=e.target.closest('[data-check-event]');
      if(check){const result=await window.pywebview.api.toggle_event_subtask(check.dataset.checkEvent,Number(check.dataset.checkIndex),check.checked);if(result.ok)await refresh();}
    });
    $('#select-all-visible').addEventListener('change',e=>{visibleEventIds.forEach(id=>e.target.checked?selectedEventIds.add(id):selectedEventIds.delete(id));renderAllEvents();});
    $('#bulk-clear').addEventListener('click',()=>{selectedEventIds.clear();renderAllEvents();});
    $('#bulk-complete').addEventListener('click',async()=>{const ids=[...selectedEventIds];const r=await window.pywebview.api.bulk_event_action(ids,'complete');if(r.ok){selectedEventIds.clear();await refresh();notify(`${r.changed}件を完了しました`);}});
    $('#bulk-delete').addEventListener('click',async()=>{const ids=[...selectedEventIds];if(!confirm(`${ids.length}件の予定を削除しますか？`))return;const r=await window.pywebview.api.bulk_event_action(ids,'delete');if(r.ok){selectedEventIds.clear();await refresh();showUndoToast(`${r.changed}件を削除しました`);}});
    $('#quick-add-button').addEventListener('click',runQuickAdd);
    $('#quick-add-input').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();runQuickAdd();}});
    $('#import-events').addEventListener('click', () => $('#import-file').click());
    $('#import-file').addEventListener('change', e => importSelectedFile(e.target.files?.[0]));
    $('#export-json').addEventListener('click', () => exportEvents('json'));
    $('#export-csv').addEventListener('click', () => exportEvents('csv'));
    $('#export-ics').addEventListener('click', () => exportEvents('ics'));
    $('#export-html').addEventListener('click', () => exportEvents('html'));
    $('#export-md').addEventListener('click', () => exportEvents('md')); 
    $('#month-prev').addEventListener('click',()=>{calendarCursor.setMonth(calendarCursor.getMonth()-1);renderCalendar();});
    $('#month-next').addEventListener('click',()=>{calendarCursor.setMonth(calendarCursor.getMonth()+1);renderCalendar();});
    $('#month-today').addEventListener('click',()=>{calendarCursor=new Date(new Date().getFullYear(),new Date().getMonth(),1);selectedCalendarDate=localDateString();renderCalendar();});
    $('#month-grid').addEventListener('click',e=>{const b=e.target.closest('[data-calendar-date]');if(b){selectedCalendarDate=b.dataset.calendarDate;const d=new Date(`${selectedCalendarDate}T12:00:00`);calendarCursor=new Date(d.getFullYear(),d.getMonth(),1);renderCalendar();}});
    $('#selected-day-events').addEventListener('click',e=>{const b=e.target.closest('[data-calendar-edit]');if(b){const event=state.events.find(x=>x.id===b.dataset.calendarEdit);if(event)openModal(event,b);}});
    $('#calendar-add-event').addEventListener('click',e=>{openModal(null,e.currentTarget);$('#event-date').value=selectedCalendarDate;});
    $('#habit-add').addEventListener('click',async()=>{const name=$('#habit-name').value.trim();if(!name)return;const r=await window.pywebview.api.create_habit(name,$('#habit-color').value,7);if(r.ok){$('#habit-name').value='';await refresh();notify('習慣を追加しました');}else notify(r.error);});
    $('#habit-name').addEventListener('keydown',e=>{if(e.key==='Enter')$('#habit-add').click();});
    $('#habit-list').addEventListener('click',e=>{const t=e.target.closest('[data-habit-toggle]'),d=e.target.closest('[data-habit-delete]');if(t)updateHabit('toggle',t.dataset.habitToggle);if(d&&confirm('この習慣を削除しますか？'))updateHabit('delete',d.dataset.habitDelete);});
    $$('.focus-presets button').forEach(b=>b.addEventListener('click',()=>{if(focusEndAt)return;focusDurationSeconds=Number(b.dataset.focusMin)*60;focusRemainingSeconds=focusDurationSeconds;$$('.focus-presets button').forEach(x=>x.classList.toggle('active',x===b));formatFocus();}));
    $('#focus-start').addEventListener('click',startPauseFocus);$('#focus-reset').addEventListener('click',resetFocus);
    $('#achievement-filters').addEventListener('click',e=>{const b=e.target.closest('[data-achievement-filter]');if(!b)return;achievementFilter=b.dataset.achievementFilter;achievementPage=0;renderAchievements();});
    $('#achievement-category-filter').addEventListener('change',()=>{achievementPage=0;renderAchievements();});
    $('#achievement-prev').addEventListener('click',()=>{achievementPage=Math.max(0,achievementPage-1);renderAchievements();});
    $('#achievement-next').addEventListener('click',()=>{achievementPage++;renderAchievements();});
    $('#sidebar-player').addEventListener('click',()=>setView('achievements'));
    $('#level-up-close').addEventListener('click',()=>{ if(levelUpAutoCloseTimer){window.clearTimeout(levelUpAutoCloseTimer);levelUpAutoCloseTimer=null;} $('#level-up-backdrop').classList.remove('show'); $('#level-up-backdrop').setAttribute('aria-hidden','true'); achievementPresentationBusy=false; pumpAchievementPresentation(); });
    $('#level-up-backdrop').addEventListener('click',e=>{if(e.target.id==='level-up-backdrop')$('#level-up-close').click();});
    $('#tutorial-next').addEventListener('click',nextTutorialStep);$('#tutorial-back').addEventListener('click',()=>{tutorialStep=Math.max(0,tutorialStep-1);renderTutorialStep();});$('#tutorial-skip').addEventListener('click',skipTutorial);$('#tutorial-backdrop').addEventListener('click',e=>{if(e.target.id==='tutorial-backdrop')skipTutorial();});
    $('#replay-tutorial').addEventListener('click',()=>openTutorial());
    $('#routine-search').addEventListener('input',()=>{routinePage=0;renderRoutines();});
    $('#routine-category').addEventListener('change',()=>{routinePage=0;renderRoutines();});
    $('#routine-prev').addEventListener('click',()=>{routinePage=Math.max(0,routinePage-1);renderRoutines();});
    $('#routine-next').addEventListener('click',()=>{routinePage++;renderRoutines();});
    $('#routine-grid').addEventListener('click',e=>{const b=e.target.closest('[data-routine-id]');if(b)useRoutine(b.dataset.routineId,b);});
    $('#feature-search').addEventListener('input',()=>{featurePage=0;renderFeatures();});$('#feature-category').addEventListener('change',()=>{featurePage=0;renderFeatures();});$('#feature-status').addEventListener('change',()=>{featurePage=0;renderFeatures();});
    $('#feature-prev').addEventListener('click',()=>{featurePage=Math.max(0,featurePage-1);renderFeatures();});$('#feature-next').addEventListener('click',()=>{featurePage++;renderFeatures();});
    $('#feature-grid').addEventListener('click',e=>{const b=e.target.closest('[data-feature-fav]');if(!b)return;const id=b.dataset.featureFav;favoriteFeatures.has(id)?favoriteFeatures.delete(id):favoriteFeatures.add(id);localStorage.setItem('nyonyo-feature-favorites',JSON.stringify([...favoriteFeatures]));renderFeatures();});
    $('#action-search').addEventListener('input',()=>{actionPage=0;renderActions();});
    $('#action-category').addEventListener('change',()=>{actionPage=0;renderActions();});
    $('#action-prev').addEventListener('click',()=>{actionPage=Math.max(0,actionPage-1);renderActions();});
    $('#action-next').addEventListener('click',()=>{actionPage++;renderActions();});
    $('#action-grid').addEventListener('click',e=>{const b=e.target.closest('[data-action-preset]');if(b)runActionPreset(b.dataset.actionPreset,b);});
    $('#action-filter-clear')?.addEventListener('click',()=>{activeSmartFilter=null;renderAllEvents();notify('スマート検索を解除しました');});
    $('#backup-export').addEventListener('click',async()=>{const r=await window.pywebview.api.create_backup();if(r.ok)notify('バックアップを保存しました');else if(!r.cancelled)notify(r.error||'保存に失敗しました');});
    $('#backup-import').addEventListener('change',e=>restoreBackup(e.target.files?.[0]));
    $('#toast-undo').addEventListener('click',async()=>{const r=await window.pywebview.api.undo_delete_event();if(r.ok){await refresh();notify('削除を元に戻しました');}else notify(r.error);});
    $('#command-search').addEventListener('input',renderCommandResults);
    $('#achievement-search')?.addEventListener('input',()=>{achievementSearch=$('#achievement-search').value;achievementPage=0;renderAchievements();});
    $('#command-results').addEventListener('click',e=>{const b=e.target.closest('[data-command-index]');if(b)executeCommand(Number(b.dataset.commandIndex));});
    $('#command-backdrop').addEventListener('click',e=>{if(e.target.id==='command-backdrop')closeCommandPalette();});
    $('#calendar-add').addEventListener('click', addCalendarFeed);
    $('#calendar-sync').addEventListener('click', syncCalendars);
    $('#calendar-connections').addEventListener('click', async (e) => {
      const button = e.target.closest('[data-feed-remove]');
      if (!button) return;
      const id = button.dataset.feedRemove;
      if (!confirm(lang()==='en'?'Remove this calendar and its imported events?':'このカレンダーとの連携を解除し、取り込んだ予定も削除しますか？')) return;
      const result = await window.pywebview.api.remove_calendar_feed(id);
      if (result.ok) { await refresh(); notify(lang()==='en'?'Calendar removed':'カレンダー連携を解除しました'); }
    });
    $('#calendar-sync-minutes').addEventListener('change', async () => {
      const result = await window.pywebview.api.update_settings({calendar_sync_minutes:Number($('#calendar-sync-minutes').value)});
      if (result.ok) state.settings = result.settings;
    });
    ['ambient-particles-enabled','speech-enabled','acknowledgement-sound-enabled','speech-read-details','notification-repeat-enabled','sound-enabled','popup-animation','popup-show-details','quiet-hours-enabled','ui-sound-enabled','close-to-tray'].forEach(id => $(`#${id}`).addEventListener('change', () => { if(id==='sound-enabled') $('#notification-environment').value='custom'; saveSettings(); }));
    ['speech-voice','speech-prefix','notification-audio-mode','sound-profile','auto-close','popup-position','popup-size','snooze-minutes','quiet-hours-start','quiet-hours-end','ui-sound-profile'].forEach(id => $(`#${id}`).addEventListener('change', () => { if(['notification-audio-mode','sound-profile'].includes(id)) $('#notification-environment').value='custom'; saveSettings(); }));
    ['ambient-particle-density','speech-rate','speech-volume','sound-volume','popup-opacity','ui-sound-volume'].forEach(id => $(`#${id}`).addEventListener('input', () => {
      const display={'ambient-particle-density':'ambient-particle-density-value','speech-rate':'speech-rate-value','speech-volume':'speech-volume-value','sound-volume':'sound-volume-value','popup-opacity':'popup-opacity-value','ui-sound-volume':'ui-sound-volume-value'}[id];
      const suffix=id==='ambient-particle-density'?'':' %';
      $(`#${display}`).textContent = `${$(`#${id}`).value}${suffix}`;
    }));
    ['ambient-particle-density','speech-rate','speech-volume','sound-volume','popup-opacity','ui-sound-volume'].forEach(id => $(`#${id}`).addEventListener('change', () => { if(id==='sound-volume') $('#notification-environment').value='custom'; saveSettings(); }));
    $('#motion-intensity').addEventListener('change',async()=>{document.body.dataset.motion=$('#motion-intensity').value;await saveSettings(false);});
    $('#notification-repeat-interval').addEventListener('change', () => { const el=$('#notification-repeat-interval'); el.value=String(Math.max(0.8,Math.min(10,Number(el.value)||0.8))); saveSettings(); });
    $('#autostart-enabled').addEventListener('change', updateAutostart);
    $('#start-hidden').addEventListener('change', async () => { await saveSettings(false); if ($('#autostart-enabled').checked) await updateAutostart(); });
    $('#desktop-shortcut').addEventListener('click', async () => {
      const result = await window.pywebview.api.create_desktop_shortcut();
      if (result.ok) notify(lang()==='en'?'Desktop shortcut created':'デスクトップにショートカットを作成しました');
      else notify(result.error || (lang()==='en'?'Could not create shortcut':'ショートカットを作成できませんでした'));
    });
    $('#open-data-folder')?.addEventListener('click', async () => {
      const result = await window.pywebview.api.open_data_folder();
      if (!result.ok) notify(result.error || (lang()==='en'?'Could not open data folder':'保存フォルダーを開けませんでした'));
    });
    $$('.theme-choice').forEach(button => button.addEventListener('click', async () => {
      document.body.dataset.theme = button.dataset.theme;
      $$('.theme-choice').forEach(item => item.classList.toggle('active', item === button));
      await saveSettings();
      notify(lang()==='en'?`${button.dataset.theme} theme applied`:`テーマを「${themeNames[button.dataset.theme]}」に変更しました`);
    }));
    $('#language-select').addEventListener('change', async () => {
      state.settings.language=$('#language-select').value;
      loadVoiceOptions();
      applyLanguage(); updateClock(); render();
      await saveSettings(false);
      notify(lang()==='en'?'Language updated':'言語を変更しました');
    });
    $('#notification-environment').addEventListener('change', () => applyNotificationEnvironment($('#notification-environment').value));
    $('#test-speech').addEventListener('click', async () => {
      await saveSettings(false);
      $('#speech-test-status').textContent = lang()==='en'?'Testing…':'テスト中…';
      const result = await window.pywebview.api.test_speech();
      $('#speech-test-status').textContent = result.ok ? (lang()==='en'?'Acknowledgement voice test completed ✓':'確認メッセージの音声テストが完了しました ✓') : (result.error || (lang()==='en'?'Speech failed':'確認メッセージの読み上げに失敗しました'));
      if (!result.ok) notify(result.error || '確認メッセージの読み上げに失敗しました');
    });
    $('#test-sound').addEventListener('click', async () => {
      await saveSettings(false);
      const result=await window.pywebview.api.test_sound();
      if(result.ok) notify(result.silent ? (lang()==='en'?'Sound is disabled':'無音設定になっています') : (lang()==='en'?'Playing selected reminder sound':'選択した通知音を再生します'));
    });
    $('#test-ui-sound').addEventListener('click', () => {
      state.settings.ui_sound_profile=$('#ui-sound-profile').value;
      state.settings.ui_sound_volume=Number($('#ui-sound-volume').value);
      playUiSound(true);
      notify(lang()==='en'?'Interface sound preview':'操作音を試聴しています');
    });
    $('#test-notification').addEventListener('click', async () => {
      await saveSettings();
      const result = await window.pywebview.api.test_notification();
      if (result.ok) notify(lang()==='en'?'Reminder popup and repeating tone preview opened':'通知ポップアップと繰り返し音を表示しました');
    });
    document.addEventListener('click', e => {
      if (!state.settings?.ui_sound_enabled) return;
      const button=e.target.closest('button');
      if (!button || ['test-ui-sound','test-sound','test-speech','test-notification'].includes(button.id)) return;
      playUiSound(false);
    }, true);
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape') { closeModal(); closeCommandPalette(); }
      if (e.key === '/' && !e.ctrlKey && !e.metaKey && !['INPUT','TEXTAREA','SELECT'].includes(document.activeElement?.tagName)) { e.preventDefault(); openCommandPalette(); }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'n') { e.preventDefault(); openModal(); }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openCommandPalette(); }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f' && activeView==='all') { e.preventDefault(); $('#event-search').focus(); }
      if ($('#command-backdrop').classList.contains('show')) {
        if(e.key==='ArrowDown'){e.preventDefault();commandSelection=Math.min(commandItems.length-1,commandSelection+1);$$('.command-item').forEach((x,i)=>x.classList.toggle('active',i===commandSelection));}
        if(e.key==='ArrowUp'){e.preventDefault();commandSelection=Math.max(0,commandSelection-1);$$('.command-item').forEach((x,i)=>x.classList.toggle('active',i===commandSelection));}
        if(e.key==='Enter'){e.preventDefault();executeCommand(commandSelection);}
      }
    });
  }
  async function init() {
    if (!window.pywebview || !window.pywebview.api) return;
    enhanceSettingsCards();
    initSettingsWorkspace();
    bindEvents();
    await refresh();
    initAmbientParticles();
    applyMicroUiPolish();
    const microObserver = new MutationObserver(() => {
      if (window.__nyoMicroApplyQueued) return;
      window.__nyoMicroApplyQueued = true;
      requestAnimationFrame(() => { window.__nyoMicroApplyQueued = false; applyMicroUiPolish(); });
    });
    microObserver.observe(document.querySelector('.main-area'), {childList:true,subtree:true});
    if (!state.onboarding_completed) setTimeout(openTutorial, 420);
    restoreUiProfile();
    formatFocus();
    updateClock();
    setInterval(updateClock, 1000);
    setInterval(refresh, 15000);
  }
  window.addEventListener('pywebviewready', init);
  if (window.pywebview && window.pywebview.api) init();
})();
