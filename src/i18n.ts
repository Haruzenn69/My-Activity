import type { LanguageSetting } from './lib/api';
import type { UiLang } from './lib/format';

const id = {
  'brand.tagline': 'Waktu layar, tercatat di komputer ini.',
  'nav.label': 'Navigasi utama',
  'nav.today': 'Hari ini',
  'nav.history': 'Riwayat',
  'nav.limits': 'Batas',
  'nav.settings': 'Pengaturan',

  'status.recording': 'Sedang mencatat',
  'status.recordingApp': 'Mencatat {app}',
  'status.paused': 'Dijeda',
  'status.ready': 'Siap mencatat',
  'status.offline': 'Tidak tersambung',

  'common.retry': 'Coba lagi',
  'common.cancel': 'Batal',
  'common.save': 'Simpan',
  'common.saving': 'Menyimpan...',
  'common.loading': 'Memuat...',
  'common.skipToContent': 'Lewati ke konten utama',
  'common.dismiss': 'Tutup pemberitahuan',

  'offline.banner':
    'Tidak dapat menghubungi My Activity. Pastikan aplikasi masih berjalan.',
  'offline.stale':
    'Data mungkin tidak terbaru karena koneksi ke aplikasi terputus.',
  'error.title': 'Gagal memuat data',
  'error.body':
    'Server lokal tidak menjawab. Pastikan My Activity masih berjalan, lalu coba lagi.',

  'err.network': 'Tidak dapat terhubung ke My Activity.',
  'err.generic': 'Terjadi kesalahan. Coba lagi.',
  'err.invalid_value': 'Nilai tidak valid.',
  'err.invalid_limit': 'Batas harus antara 1 menit dan 24 jam.',
  'err.invalid_setting': 'Nilai pengaturan tidak valid.',
  'err.invalid_app': 'Aplikasi tidak valid.',
  'err.unknown_app':
    'Aplikasi belum tercatat. Buka aplikasi itu dulu agar bisa dipilih.',
  'err.autostart_unavailable':
    'Mulai otomatis hanya tersedia di versi terpasang.',
  'err.invalid_date': 'Tanggal tidak valid.',
  'err.invalid_range': 'Rentang tanggal tidak valid.',
  'err.invalid_days': 'Jumlah hari tidak valid.',
  'err.invalid_format': 'Format ekspor tidak dikenal.',
  'err.open_failed': 'Folder data tidak dapat dibuka.',
  'err.rejected': 'Permintaan ditolak oleh server lokal.',
  'err.payload_too_large': 'Permintaan terlalu besar.',

  'today.title': 'Hari ini',
  'today.totalLabel': 'Total waktu layar',
  'today.coverage': '{recorded} dari 24 jam',
  'today.dayDialCaption': 'dari 24 jam',
  'today.dayDialAria': 'Pemakaian layar {percent} persen dari 24 jam, total {duration}.',
  'today.resumed': 'Pencatatan dilanjutkan.',
  'today.empty': 'Belum ada aktivitas tercatat hari ini.',
  'today.emptyHint':
    'Buka aplikasi apa pun dan My Activity akan mulai menghitung waktunya.',
  'today.loading': 'Memuat data hari ini...',
  'today.currentLabel': 'Sedang di depan',
  'today.currentSince': 'Sejak {time}',
  'today.noCurrent':
    'Tidak ada aplikasi di latar depan yang tercatat saat ini.',
  'today.offlineHint':
    'Status terbaru tidak diketahui sampai koneksi ke My Activity kembali.',
  'today.pausedHint':
    'Pencatatan dijeda. Aktivitas tidak akan dicatat sampai dilanjutkan.',
  'today.resume': 'Lanjutkan pencatatan',
  'today.resuming': 'Melanjutkan...',
  'today.timelineTitle': 'Linimasa 24 jam',
  'today.timelineHint': 'Setiap blok adalah sesi aplikasi di latar depan.',
  'today.timelineAria':
    'Linimasa pemakaian dari pukul 00.00 sampai 24.00. Total {total}.',
  'today.noSessions': 'Belum ada sesi untuk ditampilkan.',
  'today.untracked': 'Tidak tercatat',
  'today.legendAria': 'Keterangan warna aplikasi',
  'today.sessionTitle': '{app}, {title}, pukul {start} sampai {end}, durasi {duration}',
  'today.sessionPlain': '{app}, pukul {start} sampai {end}, durasi {duration}',
  'today.topTitle': 'Aplikasi teratas',
  'today.topHint': 'Hanya aplikasi di latar depan yang dihitung.',
  'today.topEmpty': 'Belum ada aplikasi yang tercatat hari ini.',
  'today.share': '{percent}% dari total',
  'today.showAll': 'Lihat semua',
  'today.showLess': 'Tampilkan lebih sedikit',

  'history.title': 'Riwayat',
  'history.subtitle': '30 hari terakhir',
  'history.totalLabel': 'Total 30 hari',
  'history.averageLabel': 'Rata-rata harian',
  'history.peakLabel': 'Hari tertinggi',
  'history.peakValue': '{date}, {duration}',
  'history.peakNone': 'Belum ada data',
  'history.loading': 'Memuat riwayat...',
  'history.emptyTitle': 'Belum ada riwayat pemakaian',
  'history.emptyBody': 'Setelah My Activity mencatat waktu layar, grafik 30 hari akan muncul di sini.',
  'history.chartTitle': 'Pemakaian harian',
  'history.chartHint': 'Pilih batang untuk melihat rincian hari itu.',
  'history.chartAria': 'Grafik batang pemakaian mingguan',
  'history.chartScroll': 'Grafik harian, dapat digulir ke samping',
  'history.chartRange': '{from} sampai {to}',
  'history.weekRange': '{from} – {to}',
  'history.weekPrev': 'Minggu sebelumnya',
  'history.weekNext': 'Minggu berikutnya',
  'history.barAria': '{date}: {duration}',
  'history.barEmptyAria': '{date}: belum ada data',
  'history.detailTitle': 'Rincian hari',
  'history.detailSelected': 'Tanggal terpilih',
  'history.detailLoading': 'Memuat rincian hari...',
  'history.detailEmpty': 'Tidak ada aktivitas tercatat pada tanggal ini.',
  'history.detailError': 'Rincian hari ini gagal dimuat.',
  'history.detailTotal': 'Total {duration}',
  'history.exportTitle': 'Ekspor data',
  'history.exportBody':
    'Unduh data sesi yang tersimpan sebagai CSV untuk spreadsheet atau JSON untuk diproses lagi. Berkas berisi seluruh rentang yang tersimpan.',
  'history.exportCsv': 'Ekspor CSV',
  'history.exportJson': 'Ekspor JSON',
  'history.retentionNote':
    'Data sesi lebih lama dari {days} hari dihapus otomatis.',

  'limits.title': 'Batas waktu layar',
  'limits.subtitle':
    'Dapatkan notifikasi saat pemakaian aplikasi mencapai batas harian.',
  'limits.info':
    'My Activity hanya mengirim notifikasi. Aplikasi tidak diblokir atau ditutup paksa saat batas tercapai.',
  'limits.add': 'Tambah batas',
  'limits.loading': 'Memuat batas...',
  'limits.emptyTitle': 'Belum ada batas waktu layar',
  'limits.emptyBody':
    'Tetapkan batas harian untuk aplikasi yang sering dipakai. Kamu akan mendapat notifikasi saat pemakaian mencapai batas.',
  'limits.chooseApp': 'Pilih aplikasi...',
  'limits.emptyNoApps':
    'Batas bisa ditambahkan setelah My Activity mencatat pemakaian aplikasi. Buka aplikasi yang ingin dibatasi, lalu kembali ke halaman ini.',
  'limits.allLimited':
    'Semua aplikasi yang tercatat sudah memiliki batas. Buka aplikasi lain agar bisa ditambahkan.',
  'limits.todayUsage': 'Hari ini {used} dari {limit}',
  'limits.reached': 'Batas tercapai',
  'limits.disabled': 'Nonaktif',
  'limits.notifySwitch': 'Notifikasi',
  'limits.enableLabel': 'Notifikasi aktif untuk {app}',
  'limits.edit': 'Ubah batas {app}',
  'limits.delete': 'Hapus batas {app}',
  'limits.progressAria':
    'Pemakaian {app} hari ini {percent} persen dari batas',
  'limits.dialogAdd': 'Tambah batas',
  'limits.dialogEdit': 'Ubah batas',
  'limits.dialogIntro':
    'Notifikasi muncul sekali per hari saat pemakaian mencapai batas.',
  'limits.appLabel': 'Aplikasi',
  'limits.appFixed':
    'Aplikasi tidak dapat diganti saat mengubah batas. Hapus lalu tambahkan batas baru bila perlu.',
  'limits.hours': 'Jam',
  'limits.minutes': 'Menit',
  'limits.dailyTotal': 'Batas harian: {duration}',
  'limits.notifyLabel': 'Kirim notifikasi saat batas tercapai',
  'limits.errMin': 'Batas minimal 1 menit.',
  'limits.errMax': 'Batas maksimal 24 jam.',
  'limits.errHours': 'Isi jam dengan angka 0 sampai 24.',
  'limits.errMinutes': 'Isi menit dengan angka 0 sampai 59.',
  'limits.errApp': 'Pilih aplikasi terlebih dahulu.',
  'limits.saved': 'Batas untuk {app} disimpan.',
  'limits.deleted': 'Batas untuk {app} dihapus.',
  'limits.deleteTitle': 'Hapus batas?',
  'limits.deleteBody':
    'Batas untuk {app} akan dihapus. Riwayat pemakaian tidak ikut terhapus.',
  'limits.deleteConfirm': 'Hapus',
  'limits.deleting': 'Menghapus...',

  'settings.title': 'Pengaturan',
  'settings.subtitle': 'Atur pencatatan, bahasa, dan penyimpanan data.',
  'settings.loading': 'Memuat pengaturan...',
  'settings.sectionTracking': 'Pencatatan',
  'settings.pauseLabel': 'Jeda pencatatan',
  'settings.pauseHint':
    'Saat dijeda, tidak ada aktivitas yang dicatat dan waktu yang berlalu tidak dihitung.',
  'settings.sectionIdle': 'Deteksi idle',
  'settings.idleLabel': 'Anggap idle setelah',
  'settings.idleHint':
    'Tanpa input keyboard atau mouse selama waktu ini, pencatatan sesi berhenti.',
  'settings.minutesOption': '{n} menit',
  'settings.hourOption': '1 jam',
  'settings.sectionLanguage': 'Bahasa',
  'settings.languageLabel': 'Bahasa tampilan',
  'settings.langAuto': 'Ikuti sistem',
  'settings.langId': 'Bahasa Indonesia',
  'settings.langEn': 'English',
  'settings.langHint':
    'Nama aplikasi dan judul jendela tetap seperti aslinya.',
  'settings.sectionStorage': 'Penyimpanan data',
  'settings.retentionLabel': 'Simpan riwayat',
  'settings.retentionDays': '{n} hari',
  'settings.retentionHint':
    'Sesi yang lebih lama dari batas ini dihapus otomatis. Batas yang berlaku saat ini: {days} hari.',
  'settings.openFolder': 'Buka folder data',
  'settings.folderOpening': 'Membuka folder...',
  'settings.folderOpened': 'Folder data dibuka di File Explorer.',
  'settings.folderHint':
    'Basis data dan berkas My Activity disimpan di folder ini.',
  'settings.sectionStartup': 'Mulai otomatis',
  'settings.autostartLabel': 'Mulai saat masuk',
  'settings.autostartHintOn':
    'My Activity berjalan di latar belakang saat kamu masuk. Dasbor tidak terbuka otomatis.',
  'settings.autostartHintOff':
    'My Activity tidak berjalan otomatis saat kamu masuk.',
  'settings.autostartHintDev': 'Hanya tersedia di versi terpasang.',
  'settings.sectionAbout': 'Tentang',
  'settings.aboutBody':
    'Pencatat waktu layar lokal. Semua data tersimpan di komputer ini dan tidak dikirim ke mana pun.',
  'settings.version': 'Versi {version}',
  'settings.saved': 'Pengaturan disimpan.',
} as const;

export type MessageKey = keyof typeof id;

const en: Record<MessageKey, string> = {
  'brand.tagline': 'Screen time, recorded on this computer.',
  'nav.label': 'Main navigation',
  'nav.today': 'Today',
  'nav.history': 'History',
  'nav.limits': 'Limits',
  'nav.settings': 'Settings',

  'status.recording': 'Recording',
  'status.recordingApp': 'Recording {app}',
  'status.paused': 'Paused',
  'status.ready': 'Ready to record',
  'status.offline': 'Disconnected',

  'common.retry': 'Try again',
  'common.cancel': 'Cancel',
  'common.save': 'Save',
  'common.saving': 'Saving...',
  'common.loading': 'Loading...',
  'common.skipToContent': 'Skip to main content',
  'common.dismiss': 'Dismiss notification',

  'offline.banner':
    'Cannot reach My Activity. Make sure the app is still running.',
  'offline.stale':
    'Data may be out of date because the connection to the app was lost.',
  'error.title': 'Could not load data',
  'error.body':
    'The local server did not respond. Make sure My Activity is still running, then try again.',

  'err.network': 'Cannot connect to My Activity.',
  'err.generic': 'Something went wrong. Try again.',
  'err.invalid_value': 'Invalid value.',
  'err.invalid_limit': 'Limits must be between 1 minute and 24 hours.',
  'err.invalid_setting': 'Invalid setting value.',
  'err.invalid_app': 'Invalid app.',
  'err.unknown_app':
    'This app has not been tracked yet. Open it once so it can be chosen.',
  'err.autostart_unavailable':
    'Launch at login is only available in the installed build.',
  'err.invalid_date': 'Invalid date.',
  'err.invalid_range': 'Invalid date range.',
  'err.invalid_days': 'Invalid number of days.',
  'err.invalid_format': 'Unknown export format.',
  'err.open_failed': 'The data folder could not be opened.',
  'err.rejected': 'The local server rejected the request.',
  'err.payload_too_large': 'Request too large.',

  'today.title': 'Today',
  'today.totalLabel': 'Total screen time',
  'today.coverage': '{recorded} of 24 hours',
  'today.dayDialCaption': 'of 24 hours',
  'today.dayDialAria': 'Screen time is {percent} percent of 24 hours, total {duration}.',
  'today.resumed': 'Recording resumed.',
  'today.empty': 'No activity recorded yet today.',
  'today.emptyHint': 'Open any app and My Activity will start counting its time.',
  'today.loading': "Loading today's data...",
  'today.currentLabel': 'In the foreground',
  'today.currentSince': 'Since {time}',
  'today.noCurrent': 'No foreground app is being recorded right now.',
  'today.offlineHint':
    'The latest status is unknown until the connection to My Activity returns.',
  'today.pausedHint':
    'Recording is paused. Activity will not be counted until you resume.',
  'today.resume': 'Resume recording',
  'today.resuming': 'Resuming...',
  'today.timelineTitle': '24-hour timeline',
  'today.timelineHint': 'Each block is a foreground app session.',
  'today.timelineAria':
    'Usage timeline from 00:00 to 24:00. Total {total}.',
  'today.noSessions': 'No sessions to show yet.',
  'today.untracked': 'Not recorded',
  'today.legendAria': 'App color legend',
  'today.sessionTitle': '{app}, {title}, from {start} to {end}, {duration}',
  'today.sessionPlain': '{app}, from {start} to {end}, {duration}',
  'today.topTitle': 'Top apps',
  'today.topHint': 'Only foreground apps are counted.',
  'today.topEmpty': 'No apps recorded today yet.',
  'today.share': '{percent}% of total',
  'today.showAll': 'View all',
  'today.showLess': 'Show less',

  'history.title': 'History',
  'history.subtitle': 'Last 30 days',
  'history.totalLabel': '30-day total',
  'history.averageLabel': 'Daily average',
  'history.peakLabel': 'Busiest day',
  'history.peakValue': '{date}, {duration}',
  'history.peakNone': 'No data yet',
  'history.loading': 'Loading history...',
  'history.emptyTitle': 'No usage history yet',
  'history.emptyBody': 'Once My Activity records screen time, a 30-day chart will appear here.',
  'history.chartTitle': 'Daily usage',
  'history.chartHint': "Select a bar to see that day's details.",
  'history.chartAria': 'Weekly usage bar chart',
  'history.chartScroll': 'Daily chart, scrolls horizontally',
  'history.chartRange': '{from} to {to}',
  'history.weekRange': '{from} – {to}',
  'history.weekPrev': 'Previous week',
  'history.weekNext': 'Next week',
  'history.barAria': '{date}: {duration}',
  'history.barEmptyAria': '{date}: no data recorded',
  'history.detailTitle': 'Day details',
  'history.detailSelected': 'Selected date',
  'history.detailLoading': 'Loading day details...',
  'history.detailEmpty': 'No activity recorded on this date.',
  'history.detailError': 'Could not load details for this day.',
  'history.detailTotal': 'Total {duration}',
  'history.exportTitle': 'Export data',
  'history.exportBody':
    'Download stored session data as CSV for spreadsheets or JSON for further processing. The file covers the whole stored range.',
  'history.exportCsv': 'Export CSV',
  'history.exportJson': 'Export JSON',
  'history.retentionNote':
    'Session data older than {days} days is removed automatically.',

  'limits.title': 'Screen time limits',
  'limits.subtitle':
    "Get a notification when an app's usage reaches its daily limit.",
  'limits.info':
    'My Activity only sends a notification. Apps are not blocked or force-closed when a limit is reached.',
  'limits.add': 'Add limit',
  'limits.loading': 'Loading limits...',
  'limits.emptyTitle': 'No screen time limits yet',
  'limits.emptyBody':
    'Set a daily limit for apps you use often. You will get a notification when usage reaches the limit.',
  'limits.chooseApp': 'Choose an app...',
  'limits.emptyNoApps':
    'Limits can be added after My Activity has recorded app usage. Open the app you want to limit, then come back to this page.',
  'limits.allLimited':
    'All tracked apps already have a limit. Open another app so it can be added.',
  'limits.todayUsage': 'Today {used} of {limit}',
  'limits.reached': 'Limit reached',
  'limits.disabled': 'Off',
  'limits.notifySwitch': 'Notifications',
  'limits.enableLabel': 'Notifications on for {app}',
  'limits.edit': 'Edit limit for {app}',
  'limits.delete': 'Delete limit for {app}',
  'limits.progressAria':
    "Today's usage for {app} is {percent} percent of the limit",
  'limits.dialogAdd': 'Add limit',
  'limits.dialogEdit': 'Edit limit',
  'limits.dialogIntro':
    'A notification appears once a day when usage reaches the limit.',
  'limits.appLabel': 'App',
  'limits.appFixed':
    'The app cannot be changed while editing a limit. Delete it and add a new limit if needed.',
  'limits.hours': 'Hours',
  'limits.minutes': 'Minutes',
  'limits.dailyTotal': 'Daily limit: {duration}',
  'limits.notifyLabel': 'Notify me when the limit is reached',
  'limits.errMin': 'The minimum limit is 1 minute.',
  'limits.errMax': 'The maximum limit is 24 hours.',
  'limits.errHours': 'Enter hours as a whole number from 0 to 24.',
  'limits.errMinutes': 'Enter minutes as a whole number from 0 to 59.',
  'limits.errApp': 'Choose an app first.',
  'limits.saved': 'Limit for {app} saved.',
  'limits.deleted': 'Limit for {app} deleted.',
  'limits.deleteTitle': 'Delete limit?',
  'limits.deleteBody':
    'The limit for {app} will be deleted. Usage history is kept.',
  'limits.deleteConfirm': 'Delete',
  'limits.deleting': 'Deleting...',

  'settings.title': 'Settings',
  'settings.subtitle': 'Control tracking, language, and data storage.',
  'settings.loading': 'Loading settings...',
  'settings.sectionTracking': 'Tracking',
  'settings.pauseLabel': 'Pause recording',
  'settings.pauseHint':
    'While paused, no activity is recorded and elapsed time is not counted.',
  'settings.sectionIdle': 'Idle detection',
  'settings.idleLabel': 'Treat as idle after',
  'settings.idleHint':
    'No keyboard or mouse input for this long ends the current session.',
  'settings.minutesOption': '{n} minutes',
  'settings.hourOption': '1 hour',
  'settings.sectionLanguage': 'Language',
  'settings.languageLabel': 'Display language',
  'settings.langAuto': 'Follow system',
  'settings.langId': 'Bahasa Indonesia',
  'settings.langEn': 'English',
  'settings.langHint': 'App names and window titles stay as recorded.',
  'settings.sectionStorage': 'Data storage',
  'settings.retentionLabel': 'Keep history',
  'settings.retentionDays': '{n} days',
  'settings.retentionHint':
    'Sessions older than this are removed automatically. Current limit: {days} days.',
  'settings.openFolder': 'Open data folder',
  'settings.folderOpening': 'Opening folder...',
  'settings.folderOpened': 'Data folder opened in File Explorer.',
  'settings.folderHint':
    'The My Activity database and files are stored in this folder.',
  'settings.sectionStartup': 'Startup',
  'settings.autostartLabel': 'Start when I sign in',
  'settings.autostartHintOn':
    'My Activity starts in the background when you sign in. The dashboard does not open automatically.',
  'settings.autostartHintOff':
    'My Activity will not start automatically when you sign in.',
  'settings.autostartHintDev': 'Only available in the installed build.',
  'settings.sectionAbout': 'About',
  'settings.aboutBody':
    'A local screen time tracker. All data stays on this computer and is not sent anywhere.',
  'settings.version': 'Version {version}',
  'settings.saved': 'Settings saved.',
};

const DICTIONARIES: Record<UiLang, Record<MessageKey, string>> = { id, en };

export type Translate = (
  key: MessageKey,
  vars?: Record<string, string | number>,
) => string;

export function resolveUiLanguage(
  setting: LanguageSetting | undefined,
  navLanguage: string,
): UiLang {
  if (setting === 'id' || setting === 'en') return setting;
  return navLanguage.toLowerCase().startsWith('id') ? 'id' : 'en';
}

export function makeTranslator(lang: UiLang): Translate {
  const dictionary = DICTIONARIES[lang];
  return (key, vars) => {
    let text: string = dictionary[key];
    if (vars) {
      for (const [name, value] of Object.entries(vars)) {
        text = text.replaceAll(`{${name}}`, String(value));
      }
    }
    return text;
  };
}

const ERROR_KEYS: Record<string, MessageKey> = {
  network: 'err.network',
  invalid_value: 'err.invalid_value',
  invalid_limit: 'err.invalid_limit',
  invalid_setting: 'err.invalid_setting',
  invalid_enabled: 'err.invalid_limit',
  invalid_app: 'err.invalid_app',
  unknown_app: 'err.unknown_app',
  autostart_unavailable: 'err.autostart_unavailable',
  invalid_date: 'err.invalid_date',
  invalid_range: 'err.invalid_range',
  invalid_days: 'err.invalid_days',
  invalid_format: 'err.invalid_format',
  open_failed: 'err.open_failed',
  forbidden_origin: 'err.rejected',
  forbidden_host: 'err.rejected',
  payload_too_large: 'err.payload_too_large',
};

export function describeError(lang: UiLang, code: string): string {
  const key = ERROR_KEYS[code] ?? 'err.generic';
  return makeTranslator(lang)(key);
}
