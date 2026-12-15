/**
 * Localization (PL / EN) — matches Android values-pl/strings.xml and values/strings.xml
 * plus PWA/iOS-specific guidance strings.
 */

import { AmpouleState, formatMg } from './domain.js';

export const APP_NAME = 'Hormon Wzrostu Dawkowanie';
export const APP_VERSION = '1.24 (Web/PWA)';
export const PLAY_STORE_URL = 'https://play.google.com/store/apps/details?id=pl.hormonwzrostu';
export const PRIVACY_URL = 'https://tomaszkwietniewski.pl/hormon-wzrostu-dawkowanie/polityka-prywatnosci/';

export const STRINGS = {
  pl: {
    // Main screen
    not_configured_title: 'Brak konfiguracji',
    not_configured_body: 'Uzupełnij imię dziecka, lek, dawkę dzienną i datę startu, aby zacząć śledzić dawkowanie i cykl ampułki.',
    btn_settings: 'Ustawienia / zmiana dawkowania',
    btn_configure: 'Skonfiguruj',
    disclaimer: 'To narzędzie tylko przypomina o dawce i pomaga prowadzić dziennik podań. Nie zastępuje ulotki leku ani zaleceń lekarza prowadzącego i nie jest poradą medyczną. Dawkowanie zawsze ustala lekarz.',

    today_dose_title: 'Dzisiejsza dawka',
    cycle_not_started: 'Cykl jeszcze się nie rozpoczął (data startu w przyszłości).',
    day_of_cycle_est: (child, day, est) => `${child} • dzień ${day}/~${est}`,
    ampoule_last_full: (rem) => `⚠ W ampułce jest jeszcze ${rem} mg - możesz podać całość i zamknąć ampułkę.`,
    ampoule_remnant: (rem) => `⚠ W ampułce zostało ok. ${rem} mg - to już końcówka.`,
    ampoule_empty: '⚠ Ampułka powinna być pusta. Po otwarciu nowej zaznacz „Nowa ampułka”.',
    mg_value: (v) => `${v} mg`,
    btn_mark_given: 'Oznacz: podano',
    btn_unmark_given: 'Cofnij (nie podano)',
    btn_undo_skipped: 'Cofnij pominięcie',
    given_today_done: 'Podano dzisiaj ✓',
    skipped_today_done: 'Pominięto dzisiaj ✗',

    summary_reminder_at: 'Godzina podawania / przypomnienia',
    summary_scheme: 'Dawka dzienna',
    summary_scheme_value: (v) => `${v} mg`,
    summary_ampoule: 'Ampułka',
    summary_ampoule_value: (mg, days) => `${mg} mg (ok. ~${days} dni)`,
    summary_start: 'Start cyklu',
    summary_privacy: 'Prywatność',
    summary_privacy_value: 'Dane wyłącznie lokalnie na tym urządzeniu (bez serwera i bez konta)',

    // iOS / PWA specific cards
    ios_install_title: 'Dodaj aplikację na ekran główny iPhone’a',
    ios_install_body: 'W Safari tapnij przycisk Udostępnij (kwadrat ze strzałką w górę), a potem „Dodaj do ekranu początkowego”. Aplikacja dostanie własną ikonę, będzie działać offline i bezpiecznie przechowa historię.',
    ios_install_dismiss: 'Rozumiem, ukryj',

    android_banner_title: 'Używasz Androida?',
    android_banner_body: 'Na Androida dostępna jest też natywna aplikacja w Google Play z wbudowanym budzikiem przypomnień.',
    android_banner_btn: 'Otwórz w Google Play',

    reminder_card_title: 'Codzienne przypomnienie (bez serwera)',
    reminder_card_body: (time) => `Ta wersja działa w 100% lokalnie na telefonie. Aby iPhone codziennie o ${time} przypominał o dawce również offline, dodaj cykliczne przypomnienie do systemowego Kalendarza jednym kliknięciem:`,
    btn_add_calendar_reminder: (time) => `Dodaj przypomnienie do Kalendarza (${time})`,
    reminder_health_tip_toggle: 'Wskazówka: przypomnienie przebijające tryb cichy',
    reminder_health_tip_body: 'W iPhone’ie możesz też dodać sam alarm w systemowej aplikacji Zdrowie → Przeglądaj → Leki (obsługuje alerty krytyczne nawet w trybie cichym), a tutaj prowadzić cykl ampułki, miejsca wkłucia i eksport do Excela.',
    reminder_ics_toast: 'Pobrano plik przypomnienia (.ics) — otwórz go, aby dodać do Kalendarza.',

    // Settings screen
    settings_title: 'Ustawienia dawkowania',
    btn_cancel: 'Anuluj',
    btn_back: 'Cofnij',
    field_child: 'Imię dziecka',
    field_med: 'Nazwa leku',
    field_med_default: 'Hormon wzrostu',
    field_ampoule: 'Pojemność ampułki (mg)',
    field_daily: 'Dawka dzienna (mg)',
    last_dose_calc_title: 'Szacowany zapas ampułki',
    last_dose_calc_value: (daily, ampoule, days) =>
      `Dawka dzienna ${daily} mg • ampułka ${ampoule} mg wystarcza na ~${days} dni (nową ampułkę oznaczasz ręcznie)`,
    last_dose_calc_hint: 'Uzupełnij pojemność ampułki i dawkę dzienną.',
    field_start_day: 'Dzień startu cyklu',
    field_reminder_time: 'Godzina przypomnienia',
    btn_save: 'Zapisz',
    btn_ok: 'OK',
    err_child: 'Podaj imię dziecka.',
    err_ampoule: 'Podaj poprawną pojemność ampułki.',
    err_daily: 'Podaj poprawną dawkę dzienną.',
    err_lastdose: 'Pojemność ampułki musi być większa lub równa dawce dziennej.',
    err_dose_invalid: 'Podaj poprawną dawkę większą od 0.',
    language_label: 'Język',
    language_system: 'Domyślny systemu',
    version_label: (v) => `Wersja ${v}`,
    privacy_policy_link: 'Polityka prywatności',
    play_store_link: 'Wersja na Androida (Google Play)',

    // Calendar & Day edit dialog
    legend_given: 'Podano',
    legend_missed: 'Pominięto',
    legend_today: 'Dziś',
    legend_upcoming: 'Później',
    legend_new_ampoule: 'Nowa ampułka',
    history_counts: (g, m) => `Podano: ${g} • Pominięto: ${m}`,
    prev_month: 'Poprzedni miesiąc',
    next_month: 'Następny miesiąc',
    prev_day: 'Poprzedni dzień',
    next_day: 'Następny dzień',
    edit_day_info: (day, est, mg) => `Dzień ${day}/~${est} • ${mg} mg`,
    btn_new_ampoule: 'Nowa ampułka od tego dnia',
    edit_status_label: 'Status',
    save_and_close_hint: 'Zapisuje zmiany i zamyka okno',
    field_comment: 'Komentarz (opcjonalnie)',
    field_actual_dose: 'Podana dawka (mg)',
    dose_helper: (mg) => `Wpływa na liczenie zużycia ampułki. Wg planu: ${mg} mg`,
    dose_correction_note: (mg) => `Korekta wzgl. planu (${mg} mg)`,
    edit_site_label: 'Miejsce wkłucia',
    site_suggested: (s) => `Podpowiedź: ${s}`,
    today_next_site: (s) => `Następne miejsce: ${s}`,
    sites: {
      'L-udo': 'lewe udo',
      'P-udo': 'prawe udo',
      'L-posladek': 'lewy pośladek',
      'P-posladek': 'prawy pośladek',
      'L-ramie': 'lewe ramię',
      'P-ramie': 'prawe ramię',
      'L-brzuch': 'lewy brzuch',
      'P-brzuch': 'prawy brzuch',
    },
    csv_col_date: 'Data',
    csv_col_day: 'Dzień cyklu',
    csv_col_dose: 'Dawka (mg)',
    csv_col_site: 'Miejsce',
    csv_col_status: 'Status',
    csv_col_comment: 'Komentarz',
    btn_export_xlsx: 'Eksportuj do Excela',
    xlsx_sheet: 'Historia',
    export_done_toast: 'Wygenerowano plik Excel (.xlsx).',

    // Backup
    backup_section: 'Kopia zapasowa',
    backup_hint: 'Zapisz plik kopii (np. w iCloud Drive / Pliki). Plik jest w 100% zgodny z wersją na Androida — możesz go zaimportować tutaj lub na nowym telefonie.',
    btn_export_backup: 'Eksportuj kopię zapasową',
    btn_import_backup: 'Importuj kopię zapasową',
    import_confirm_title: 'Nadpisać obecne dane?',
    import_confirm_body: (child, count) =>
      `Import tej kopii (dziecko: ${child}, zapisane podania: ${count}) zastąpi wszystkie obecne ustawienia i historię na tym urządzeniu.`,
    btn_import_confirm: 'Importuj',
    import_ok: 'Kopia zaimportowana.',
    import_fail: 'Import nieudany — błędny plik.',
    export_backup_toast: 'Zapisano plik kopii zapasowej (.json).',

    // Status words (also used in export)
    status_given: 'podano',
    status_missed: 'pominięto',
    status_pending: 'oczekuje',
  },

  en: {
    not_configured_title: 'Not configured',
    not_configured_body: "Fill in the child's name, medicine, daily dose and start date to start tracking doses and ampoule cycles.",
    btn_settings: 'Settings / change dosing',
    btn_configure: 'Set up',
    disclaimer: "This tool only reminds you about the dose and helps keep a dosing log. It does not replace the medicine leaflet or your doctor's instructions and is not medical advice. Dosing is always determined by a doctor.",

    today_dose_title: "Today's dose",
    cycle_not_started: "The cycle hasn't started yet (start date is in the future).",
    day_of_cycle_est: (child, day, est) => `${child} • day ${day}/~${est}`,
    ampoule_last_full: (rem) => `⚠ There is still ${rem} mg in the ampoule - you can give it all and finish the ampoule.`,
    ampoule_remnant: (rem) => `⚠ Only about ${rem} mg left in the ampoule - this is the last bit.`,
    ampoule_empty: '⚠ The ampoule should be empty. After opening a new one, mark "New ampoule".',
    mg_value: (v) => `${v} mg`,
    btn_mark_given: 'Mark as given',
    btn_unmark_given: 'Undo (not given)',
    btn_undo_skipped: 'Undo skipped',
    given_today_done: 'Given today ✓',
    skipped_today_done: 'Skipped today ✗',

    summary_reminder_at: 'Daily dose / reminder time',
    summary_scheme: 'Daily dose',
    summary_scheme_value: (v) => `${v} mg`,
    summary_ampoule: 'Ampoule',
    summary_ampoule_value: (mg, days) => `${mg} mg (~${days} days)`,
    summary_start: 'Cycle start',
    summary_privacy: 'Privacy',
    summary_privacy_value: 'Stored locally on this device only (no server, no account)',

    ios_install_title: 'Add this app to your iPhone Home Screen',
    ios_install_body: 'In Safari, tap Share (square with up arrow) and choose "Add to Home Screen". The app gets its own icon, works offline, and keeps your log safely on the device.',
    ios_install_dismiss: 'Got it, hide',

    android_banner_title: 'Using Android?',
    android_banner_body: 'A native Android version with built-in alarm reminders is also available on Google Play.',
    android_banner_btn: 'Open in Google Play',

    reminder_card_title: 'Daily reminder (no server)',
    reminder_card_body: (time) => `This version runs 100% locally on your phone. To get a reliable daily ${time} reminder on iPhone even offline, add a repeating reminder to Apple Calendar in one tap:`,
    btn_add_calendar_reminder: (time) => `Add daily Calendar reminder (${time})`,
    reminder_health_tip_toggle: 'Tip: alerts that bypass Silent Mode',
    reminder_health_tip_body: 'On iPhone you can also set a basic alarm in Apple Health → Browse → Medications (supports Critical Alerts even in Silent Mode), and use this app to track ampoule cycles, injection site rotation, and Excel reports.',
    reminder_ics_toast: 'Reminder file (.ics) ready — open it to add to Calendar.',

    settings_title: 'Dosing settings',
    btn_cancel: 'Cancel',
    btn_back: 'Back',
    field_child: "Child's name",
    field_med: 'Medicine name',
    field_med_default: 'Growth hormone',
    field_ampoule: 'Ampoule capacity (mg)',
    field_daily: 'Daily dose (mg)',
    last_dose_calc_title: 'Estimated ampoule supply',
    last_dose_calc_value: (daily, ampoule, days) =>
      `Daily dose ${daily} mg • ${ampoule} mg ampoule lasts ~${days} days (you mark a new ampoule manually)`,
    last_dose_calc_hint: 'Fill in ampoule capacity and daily dose.',
    field_start_day: 'Cycle start day',
    field_reminder_time: 'Reminder time',
    btn_save: 'Save',
    btn_ok: 'OK',
    err_child: "Enter the child's name.",
    err_ampoule: 'Enter a valid ampoule capacity.',
    err_daily: 'Enter a valid daily dose.',
    err_lastdose: 'Ampoule capacity must be greater than or equal to the daily dose.',
    err_dose_invalid: 'Enter a valid dose greater than 0.',
    language_label: 'Language',
    language_system: 'System default',
    version_label: (v) => `Version ${v}`,
    privacy_policy_link: 'Privacy Policy',
    play_store_link: 'Android app (Google Play)',

    legend_given: 'Given',
    legend_missed: 'Missed',
    legend_today: 'Today',
    legend_upcoming: 'Upcoming',
    legend_new_ampoule: 'New ampoule',
    history_counts: (g, m) => `Given: ${g} • Missed: ${m}`,
    prev_month: 'Previous month',
    next_month: 'Next month',
    prev_day: 'Previous day',
    next_day: 'Next day',
    edit_day_info: (day, est, mg) => `Day ${day}/~${est} • ${mg} mg`,
    btn_new_ampoule: 'New ampoule from this day',
    edit_status_label: 'Status',
    save_and_close_hint: 'Saves changes and closes',
    field_comment: 'Comment (optional)',
    field_actual_dose: 'Given dose (mg)',
    dose_helper: (mg) => `Affects ampoule usage tracking. Planned: ${mg} mg`,
    dose_correction_note: (mg) => `Correction vs planned (${mg} mg)`,
    edit_site_label: 'Injection site',
    site_suggested: (s) => `Suggested: ${s}`,
    today_next_site: (s) => `Next site: ${s}`,
    sites: {
      'L-udo': 'left thigh',
      'P-udo': 'right thigh',
      'L-posladek': 'left buttock',
      'P-posladek': 'right buttock',
      'L-ramie': 'left arm',
      'P-ramie': 'right arm',
      'L-brzuch': 'left abdomen',
      'P-brzuch': 'right abdomen',
    },
    csv_col_date: 'Date',
    csv_col_day: 'Cycle day',
    csv_col_dose: 'Dose (mg)',
    csv_col_site: 'Site',
    csv_col_status: 'Status',
    csv_col_comment: 'Comment',
    btn_export_xlsx: 'Export to Excel',
    xlsx_sheet: 'History',
    export_done_toast: 'Excel file (.xlsx) generated.',

    backup_section: 'Backup',
    backup_hint: 'Save a backup file (e.g. to iCloud Drive / Files). Fully compatible with the Android app — import it here or on a new phone anytime.',
    btn_export_backup: 'Export backup',
    btn_import_backup: 'Import backup',
    import_confirm_title: 'Overwrite current data?',
    import_confirm_body: (child, count) =>
      `Importing this backup (child: ${child}, recorded doses: ${count}) will replace all current settings and history on this device.`,
    btn_import_confirm: 'Import',
    import_ok: 'Backup imported.',
    import_fail: 'Import failed — invalid file.',
    export_backup_toast: 'Backup file (.json) saved.',

    status_given: 'given',
    status_missed: 'missed',
    status_pending: 'pending',
  },
};

export function resolveLang(prefTag, navLanguages = null) {
  if (prefTag === 'pl' || prefTag === 'en') return prefTag;
  const langs = navLanguages || (typeof navigator !== 'undefined' ? (navigator.languages || [navigator.language]) : ['pl']);
  for (const l of langs) {
    if (!l) continue;
    const low = String(l).toLowerCase();
    if (low.startsWith('pl')) return 'pl';
    if (low.startsWith('en')) return 'en';
  }
  return 'pl';
}

export function ampouleHint(t, lang, state, remainingMg) {
  if (state === AmpouleState.LAST_FULL) return t.ampoule_last_full(formatMg(remainingMg, lang));
  if (state === AmpouleState.REMNANT) return t.ampoule_remnant(formatMg(remainingMg, lang));
  if (state === AmpouleState.EMPTY) return t.ampoule_empty;
  return null;
}
