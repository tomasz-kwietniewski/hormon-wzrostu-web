import {
  addDaysIso,
  buildIntakeRows,
  buildTimeline,
  computeCycleDays,
  dayOfWeekMon0,
  daysInMonth,
  DayStatus,
  dayStatus,
  formatLongDate,
  formatMg,
  formatMonthYear,
  getShortWeekdays,
  InjectionSites,
  nextDose,
  parseAndValidateBackup,
  parseDoseInput,
  parseNumberFlexible,
  scheduleIsValid,
  todayIso,
} from './domain.js';
import {
  ampouleHint,
  APP_NAME,
  APP_VERSION,
  PLAY_STORE_URL,
  PRIVACY_URL,
  resolveLang,
  STRINGS,
} from './i18n.js';
import { buildReminderIcs } from './ics.js';
import { requestPersistentStorage, Store } from './storage.js';
import { buildIntakeXlsx, exportFileName } from './xlsx.js';

const MAX_BACKUP_BYTES = 5 * 1024 * 1024;

const LOGO_SVG = `<svg viewBox="0 0 24 24" aria-hidden="true">
  <path fill="#FFFFFF" d="M12,2 C12,2 5.5,9.5 5.5,14.5 C5.5,18.09 8.41,21 12,21 C15.59,21 18.5,18.09 18.5,14.5 C18.5,9.5 12,2 12,2 Z"/>
  <path fill="#2E6B5E" d="M11,11 h2 v3 h3 v2 h-3 v3 h-2 v-3 h-3 v-2 h3 z"/>
</svg>`;

const SETTINGS_SVG = `<svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
  <path d="M19.14,12.94a7.43,7.43,0,0,0,.05-.94,7.43,7.43,0,0,0-.05-.94l2.03-1.58a.49.49,0,0,0,.12-.61l-1.92-3.32a.49.49,0,0,0-.59-.22l-2.39.96a7.06,7.06,0,0,0-1.62-.94L14.4,2.81a.49.49,0,0,0-.48-.41H10.08a.49.49,0,0,0-.48.41L9.24,5.35a7.06,7.06,0,0,0-1.62.94l-2.39-.96a.49.49,0,0,0-.59.22L2.72,8.87a.49.49,0,0,0,.12.61l2.03,1.58a7.43,7.43,0,0,0-.05.94,7.43,7.43,0,0,0,.05.94L2.84,14.52a.49.49,0,0,0-.12.61l1.92,3.32a.49.49,0,0,0,.59.22l2.39-.96a7.06,7.06,0,0,0,1.62.94l.36,2.54a.49.49,0,0,0,.48.41h3.84a.49.49,0,0,0,.48-.41l.36-2.54a7.06,7.06,0,0,0,1.62-.94l2.39.96a.49.49,0,0,0,.59-.22l1.92-3.32a.49.49,0,0,0-.12-.61ZM12,15.6A3.6,3.6,0,1,1,15.6,12,3.6,3.6,0,0,1,12,15.6Z"/>
</svg>`;

const CLOSE_SVG = `<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
  <path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"/>
</svg>`;

const store = new Store();

const ui = {
  screen: 'main', // 'main' | 'settings'
  today: todayIso(),
  calYear: Number(todayIso().slice(0, 4)),
  calMonth: Number(todayIso().slice(5, 7)),
  // Day edit modal state
  selectedDate: null,
  prefillGiven: false,
  dialogDraft: null, // { date, comment, doseText, site, ampouleStart, chosenGiven }
  // Settings form state
  settingsDraft: null,
  settingsError: null,
  // Import confirmation modal
  pendingImport: null, // { text, childName, doseCount }
};

let toastTimer = null;

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getLang() {
  return resolveLang(store.state.lang);
}

function getStrings() {
  return STRINGS[getLang()];
}

function pad2(n) {
  return String(n).padStart(2, '0');
}

function showToast(msg) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.hidden = true;
  }, 3400);
}

function isStandaloneMode() {
  return (
    window.matchMedia?.('(display-mode: standalone)')?.matches === true ||
    window.navigator?.standalone === true
  );
}

function isIosDevice() {
  const ua = navigator.userAgent || '';
  return /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

function isAndroidDevice() {
  return /Android/i.test(navigator.userAgent || '');
}

async function deliverFile(bytesOrString, fileName, mimeType, shareTitle) {
  const blob =
    bytesOrString instanceof Uint8Array
      ? new Blob([bytesOrString], { type: mimeType })
      : new Blob([bytesOrString], { type: mimeType });

  // Prefer native Share Sheet on mobile (iOS Safari) for xlsx/json when supported.
  if (
    mimeType !== 'text/calendar;charset=utf-8' &&
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    typeof File === 'function'
  ) {
    try {
      const file = new File([blob], fileName, { type: mimeType });
      if (!navigator.canShare || navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: shareTitle });
        return;
      }
    } catch (err) {
      if (err && err.name === 'AbortError') return;
    }
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(url);
    a.remove();
  }, 2000);
}

function openSettings() {
  const s = store.state.schedule;
  const lang = getLang();
  ui.settingsDraft = {
    childName: s.childName,
    medName: s.medName,
    ampoule: formatMg(s.ampouleMg, lang),
    dailyDose: formatMg(s.dailyDoseMg, lang),
    startDateIso: s.startDateIso || ui.today,
    timeStr: `${pad2(s.reminderHour)}:${pad2(s.reminderMinute)}`,
  };
  ui.settingsError = null;
  ui.screen = 'settings';
  render();
  window.scrollTo(0, 0);
}

function initDialogDraft(dateIso, prefillGiven) {
  const { schedule, intake, doses, comments, skipped, ampouleStarts, sites } = store.state;
  const lang = getLang();
  const timeline = buildTimeline(schedule, intake, doses, ampouleStarts);
  const ev = timeline.find((e) => e.date === dateIso) || null;
  const projected = ev ? null : nextDose(schedule, intake, doses, dateIso, ampouleStarts);
  const plannedMg = ev?.plannedMg ?? projected?.plannedMg ?? schedule.dailyDoseMg;
  const actualMg = doses[dateIso];
  const st = dayStatus(schedule, dateIso, ui.today, intake, skipped);

  let chosenGiven = null;
  if (st === DayStatus.GIVEN) chosenGiven = true;
  else if (st === DayStatus.MISSED) chosenGiven = false;
  else if (st === DayStatus.TODAY_PENDING && prefillGiven) chosenGiven = true;

  ui.selectedDate = dateIso;
  ui.prefillGiven = prefillGiven;
  ui.dialogDraft = {
    date: dateIso,
    comment: comments[dateIso] ?? '',
    doseText: formatMg(actualMg ?? plannedMg, lang),
    site: sites[dateIso] ?? null,
    ampouleStart: ampouleStarts.has(dateIso),
    chosenGiven,
  };
}

function closeDayDialog() {
  ui.selectedDate = null;
  ui.prefillGiven = false;
  ui.dialogDraft = null;
  renderModal();
}

function statusWord(t, st) {
  if (st === DayStatus.GIVEN) return t.legend_given;
  if (st === DayStatus.MISSED) return t.legend_missed;
  if (st === DayStatus.TODAY_PENDING) return t.legend_today;
  return t.legend_upcoming;
}

function renderMainScreen() {
  const lang = getLang();
  const t = getStrings();
  const { schedule, intake, doses, skipped, ampouleStarts, sites } = store.state;
  const valid = scheduleIsValid(schedule);
  const timeline = valid ? buildTimeline(schedule, intake, doses, ampouleStarts) : [];
  const timelineByDate = new Map(timeline.map((e) => [e.date, e]));
  const todayEv = timelineByDate.get(ui.today) || null;
  const todayNext = valid && !todayEv ? nextDose(schedule, intake, doses, ui.today, ampouleStarts) : null;

  const showIosBanner = isIosDevice() && !isStandaloneMode() && !store.isIosBannerDismissed();
  const showAndroidBanner = isAndroidDevice() && !store.isAndroidBannerDismissed();

  const parts = [];

  parts.push(`
    <header class="topbar">
      <div class="topbar-left">
        <div class="brand-badge">${LOGO_SVG}</div>
        <h1 class="topbar-title">${esc(APP_NAME)}</h1>
      </div>
      <button class="icon-btn" id="btn-top-settings" aria-label="${esc(t.btn_settings)}" title="${esc(t.btn_settings)}">
        ${SETTINGS_SVG}
      </button>
    </header>
  `);

  parts.push('<main class="content">');

  if (showIosBanner) {
    parts.push(`
      <section class="card card-tertiary" aria-label="${esc(t.ios_install_title)}">
        <h2 class="card-title">${esc(t.ios_install_title)}</h2>
        <p class="card-body">${esc(t.ios_install_body)}</p>
        <div class="banner-actions">
          <button class="btn btn-text btn-compact" id="btn-dismiss-ios">${esc(t.ios_install_dismiss)}</button>
        </div>
      </section>
    `);
  }

  if (showAndroidBanner) {
    parts.push(`
      <section class="card card-tertiary" aria-label="${esc(t.android_banner_title)}">
        <h2 class="card-title">${esc(t.android_banner_title)}</h2>
        <p class="card-body">${esc(t.android_banner_body)}</p>
        <div class="banner-actions">
          <a class="btn btn-primary btn-compact" href="${PLAY_STORE_URL}" target="_blank" rel="noopener">${esc(t.android_banner_btn)}</a>
          <button class="btn btn-text btn-compact" id="btn-dismiss-android">${esc(t.ios_install_dismiss)}</button>
        </div>
      </section>
    `);
  }

  if (!valid) {
    parts.push(`
      <section class="card">
        <h2 class="card-title">${esc(t.not_configured_title)}</h2>
        <p class="card-body">${esc(t.not_configured_body)}</p>
      </section>
      <button class="btn btn-primary btn-full" id="btn-configure">${esc(t.btn_configure)}</button>
    `);
  } else {
    // Today dose card
    const givenToday = intake.has(ui.today);
    const skippedToday = skipped.has(ui.today);
    const dayInCycle = todayEv?.dayInCycle ?? todayNext?.dayInCycle ?? null;
    const shownDose = todayEv?.actualMg ?? todayNext?.plannedMg ?? null;
    const ampState = todayEv?.ampouleState ?? todayNext?.ampouleState ?? null;
    const remBefore = todayEv?.remainingBeforeMg ?? todayNext?.remainingBeforeMg ?? 0;
    const hint = ampState ? ampouleHint(t, lang, ampState, remBefore) : null;
    const daysEst = computeCycleDays(schedule.ampouleMg, schedule.dailyDoseMg);
    const suggestedToken = InjectionSites.suggestedFor(sites, ui.today);
    const suggestedLabel = t.sites[suggestedToken] ?? suggestedToken;

    let todayInner = `<div class="today-eyebrow">${esc(t.today_dose_title)}</div>`;
    if (skippedToday) {
      todayInner += `
        <div class="today-status-done">${esc(t.skipped_today_done)}</div>
        <button class="btn btn-text" id="btn-undo-today">${esc(t.btn_undo_skipped)}</button>
      `;
    } else if (dayInCycle === null || shownDose === null) {
      todayInner += `<p class="card-body">${esc(t.cycle_not_started)}</p>`;
    } else {
      todayInner += `
        <div class="today-dose">${esc(t.mg_value(formatMg(shownDose, lang)))}</div>
        <div class="today-meta">${esc(t.day_of_cycle_est(schedule.childName, dayInCycle, daysEst))}</div>
        ${hint ? `<div class="today-hint">${esc(hint)}</div>` : ''}
      `;
      if (givenToday) {
        todayInner += `
          <div class="today-status-done">${esc(t.given_today_done)}</div>
          <button class="btn btn-text" id="btn-undo-today">${esc(t.btn_unmark_given)}</button>
        `;
      } else {
        todayInner += `
          <div class="today-next-site">${esc(t.today_next_site(suggestedLabel))}</div>
          <button class="btn btn-primary btn-full" id="btn-mark-today" style="margin-top:6px;">${esc(t.btn_mark_given)}</button>
        `;
      }
    }

    parts.push(`<section class="card card-primary today-card" id="today-card">${todayInner}</section>`);

    // Calendar card
    parts.push(renderCalendarCard());

    // Export Excel button
    parts.push(`
      <button class="btn btn-primary btn-full" id="btn-export-xlsx">${esc(t.btn_export_xlsx)}</button>
    `);

    // Local daily reminder (.ics) card
    const timeStr = `${pad2(schedule.reminderHour)}:${pad2(schedule.reminderMinute)}`;
    parts.push(`
      <section class="card card-tertiary" id="reminder-card">
        <h2 class="card-title">${esc(t.reminder_card_title)}</h2>
        <p class="card-body">${esc(t.reminder_card_body(timeStr))}</p>
        <div style="margin-top:12px;">
          <button class="btn btn-primary btn-full" id="btn-export-ics">${esc(t.btn_add_calendar_reminder(timeStr))}</button>
        </div>
        <details class="tip-details">
          <summary>${esc(t.reminder_health_tip_toggle)}</summary>
          <p>${esc(t.reminder_health_tip_body)}</p>
        </details>
      </section>
    `);

    // Schedule summary card
    parts.push(`
      <section class="card">
        <h2 class="card-title">${esc(schedule.medName)}</h2>
        <div class="info-list">
          <div>
            <div class="info-row-label">${esc(t.summary_reminder_at)}</div>
            <div class="info-row-val">${esc(timeStr)}</div>
          </div>
          <div>
            <div class="info-row-label">${esc(t.summary_scheme)}</div>
            <div class="info-row-val">${esc(t.summary_scheme_value(formatMg(schedule.dailyDoseMg, lang)))}</div>
          </div>
          <div>
            <div class="info-row-label">${esc(t.summary_ampoule)}</div>
            <div class="info-row-val">${esc(t.summary_ampoule_value(formatMg(schedule.ampouleMg, lang), daysEst))}</div>
          </div>
          <div>
            <div class="info-row-label">${esc(t.summary_start)}</div>
            <div class="info-row-val">${esc(formatLongDate(schedule.startDateIso, lang))}</div>
          </div>
          <div>
            <div class="info-row-label">${esc(t.summary_privacy)}</div>
            <div class="info-row-val">${esc(t.summary_privacy_value)}</div>
          </div>
        </div>
      </section>
    `);

    // Settings button
    parts.push(`
      <button class="btn btn-outlined btn-full" id="btn-open-settings">${esc(t.btn_settings)}</button>
    `);
  }

  parts.push(`
    <p class="disclaimer">${esc(t.disclaimer)}</p>
    <footer class="footer-links">
      <a href="${PRIVACY_URL}" target="_blank" rel="noopener">${esc(t.privacy_policy_link)}</a>
      <a href="${PLAY_STORE_URL}" target="_blank" rel="noopener">${esc(t.play_store_link)}</a>
    </footer>
  `);

  parts.push('</main>');
  return parts.join('');
}

function renderCalendarCard() {
  const lang = getLang();
  const t = getStrings();
  const { schedule, intake, skipped, ampouleStarts } = store.state;
  const year = ui.calYear;
  const month = ui.calMonth;
  const totalDays = daysInMonth(year, month);
  const firstIso = `${year}-${pad2(month)}-01`;
  const leading = dayOfWeekMon0(firstIso);
  const weekdays = getShortWeekdays(lang);

  let givenCount = 0;
  let missedCount = 0;
  const cellsHtml = [];

  for (let i = 0; i < leading; i++) {
    cellsHtml.push('<div class="cal-cell-slot" aria-hidden="true"></div>');
  }

  for (let d = 1; d <= totalDays; d++) {
    const iso = `${year}-${pad2(month)}-${pad2(d)}`;
    const st = dayStatus(schedule, iso, ui.today, intake, skipped);
    if (st === DayStatus.GIVEN) givenCount++;
    else if (st === DayStatus.MISSED) missedCount++;
    const canPick = st !== DayStatus.NONE;
    const isToday = iso === ui.today;
    const isAnchor = ampouleStarts.has(iso);
    const classes = [
      'cal-day',
      `status-${st}`,
      isToday ? 'is-today' : '',
      isAnchor ? 'is-ampoule-start' : '',
    ]
      .filter(Boolean)
      .join(' ');
    const aria = `${formatLongDate(iso, lang)}, ${statusWord(t, st)}`;
    if (canPick) {
      cellsHtml.push(
        `<div class="cal-cell-slot"><button class="${classes}" data-pick-day="${iso}" aria-label="${esc(aria)}">${d}</button></div>`,
      );
    } else {
      cellsHtml.push(
        `<div class="cal-cell-slot"><span class="${classes}" aria-hidden="true">${d}</span></div>`,
      );
    }
  }

  return `
    <section class="card" id="calendar-card">
      <div class="cal-header">
        <button class="icon-btn cal-nav" id="btn-prev-month" aria-label="${esc(t.prev_month)}">‹</button>
        <h2 class="cal-month">${esc(formatMonthYear(year, month, lang))}</h2>
        <button class="icon-btn cal-nav" id="btn-next-month" aria-label="${esc(t.next_month)}">›</button>
      </div>
      <div class="cal-weekdays">
        ${weekdays.map((w) => `<div class="cal-weekday">${esc(w)}</div>`).join('')}
      </div>
      <div class="cal-grid">
        ${cellsHtml.join('')}
      </div>
      <div class="cal-counts">${esc(t.history_counts(givenCount, missedCount))}</div>
      <div class="legend">
        <span class="legend-item"><span class="legend-dot" style="background:var(--given)"></span>${esc(t.legend_given)}</span>
        <span class="legend-item"><span class="legend-dot" style="background:var(--missed)"></span>${esc(t.legend_missed)}</span>
        <span class="legend-item"><span class="legend-dot" style="background:var(--today)"></span>${esc(t.legend_today)}</span>
        <span class="legend-item"><span class="legend-dot" style="background:var(--upcoming)"></span>${esc(t.legend_upcoming)}</span>
        <span class="legend-item"><span class="legend-border"></span>${esc(t.legend_new_ampoule)}</span>
      </div>
    </section>
  `;
}

function renderSettingsScreen() {
  const lang = getLang();
  const t = getStrings();
  const d = ui.settingsDraft;
  const ampouleVal = parseNumberFlexible(d.ampoule);
  const dailyVal = parseNumberFlexible(d.dailyDose);
  const daysVal = ampouleVal !== null && dailyVal !== null ? computeCycleDays(ampouleVal, dailyVal) : 0;
  const currentPrefLang = store.state.lang;

  const supplyHtml =
    daysVal >= 1 && ampouleVal !== null && dailyVal !== null
      ? `<p class="card-body">${esc(t.last_dose_calc_value(formatMg(dailyVal, lang), formatMg(ampouleVal, lang), daysVal))}</p>`
      : `<p class="card-body" style="color:var(--error);">${esc(t.last_dose_calc_hint)}</p>`;

  return `
    <header class="topbar">
      <button class="btn btn-text btn-compact" id="btn-settings-back">‹ ${esc(t.btn_back)}</button>
      <h1 class="topbar-title">${esc(t.settings_title)}</h1>
      <span style="width:48px;"></span>
    </header>
    <main class="content">
      <div class="field">
        <label class="field-label" for="set-child">${esc(t.field_child)}</label>
        <input class="input" id="set-child" type="text" value="${esc(d.childName)}" autocomplete="off">
      </div>
      <div class="field">
        <label class="field-label" for="set-med">${esc(t.field_med)}</label>
        <input class="input" id="set-med" type="text" value="${esc(d.medName)}" autocomplete="off">
      </div>
      <div class="row-2col">
        <div class="field">
          <label class="field-label" for="set-ampoule">${esc(t.field_ampoule)}</label>
          <input class="input" id="set-ampoule" type="text" inputmode="decimal" value="${esc(d.ampoule)}">
        </div>
        <div class="field">
          <label class="field-label" for="set-daily">${esc(t.field_daily)}</label>
          <input class="input" id="set-daily" type="text" inputmode="decimal" value="${esc(d.dailyDose)}">
        </div>
      </div>

      <section class="card" id="supply-card">
        <div class="field-label" style="margin-bottom:4px;">${esc(t.last_dose_calc_title)}</div>
        ${supplyHtml}
      </section>

      <div class="row-2col">
        <div class="field">
          <label class="field-label" for="set-start">${esc(t.field_start_day)}</label>
          <input class="input" id="set-start" type="date" value="${esc(d.startDateIso)}">
        </div>
        <div class="field">
          <label class="field-label" for="set-time">${esc(t.field_reminder_time)}</label>
          <input class="input" id="set-time" type="time" value="${esc(d.timeStr)}">
        </div>
      </div>

      <div class="field">
        <span class="field-label">${esc(t.language_label)}</span>
        <div class="chip-group">
          <button type="button" class="chip ${currentPrefLang === '' ? 'is-selected' : ''}" data-lang="">${esc(t.language_system)}</button>
          <button type="button" class="chip ${currentPrefLang === 'pl' ? 'is-selected' : ''}" data-lang="pl">Polski</button>
          <button type="button" class="chip ${currentPrefLang === 'en' ? 'is-selected' : ''}" data-lang="en">English</button>
        </div>
      </div>

      <section class="card" style="display:flex;flex-direction:column;gap:8px;">
        <div class="field-label">${esc(t.backup_section)}</div>
        <p class="card-body small muted">${esc(t.backup_hint)}</p>
        <button type="button" class="btn btn-outlined btn-full" id="btn-export-backup">${esc(t.btn_export_backup)}</button>
        <button type="button" class="btn btn-outlined btn-full" id="btn-import-backup">${esc(t.btn_import_backup)}</button>
        <input type="file" id="input-import-file" accept=".json,application/json,*/*" hidden>
      </section>

      ${ui.settingsError ? `<div class="error-box" role="alert">${esc(ui.settingsError)}</div>` : ''}

      <button type="button" class="btn btn-primary btn-full" id="btn-settings-save">${esc(t.btn_save)}</button>

      <p class="version-text">${esc(t.version_label(APP_VERSION))}</p>
    </main>
  `;
}

function renderDayEditModal() {
  const date = ui.selectedDate;
  const draft = ui.dialogDraft;
  if (!date || !draft) return '';

  const lang = getLang();
  const t = getStrings();
  const { schedule, intake, doses, skipped, ampouleStarts, sites } = store.state;
  const timeline = buildTimeline(schedule, intake, doses, ampouleStarts);
  const ev = timeline.find((e) => e.date === date) || null;
  const projected = ev ? null : nextDose(schedule, intake, doses, date, ampouleStarts);
  const status = dayStatus(schedule, date, ui.today, intake, skipped);
  const plannedMg = ev?.plannedMg ?? projected?.plannedMg ?? schedule.dailyDoseMg;
  const dayState = ev?.ampouleState ?? projected?.ampouleState ?? null;
  const dayRem = ev?.remainingBeforeMg ?? projected?.remainingBeforeMg ?? 0;
  const dayHint = dayState ? ampouleHint(t, lang, dayState, dayRem) : null;
  const daysEst = computeCycleDays(schedule.ampouleMg, schedule.dailyDoseMg);

  const canPrev = Boolean(schedule.startDateIso && date > schedule.startDateIso);
  const canNext = date < ui.today;
  const isStartDay = date === schedule.startDateIso;
  const canDose = status !== DayStatus.UPCOMING && status !== DayStatus.NONE;

  const doseParsed = parseDoseInput(draft.doseText, plannedMg);
  const doseHasError = canDose && draft.chosenGiven !== false && !doseParsed.valid;
  const isCorrection = doseParsed.valid && doseParsed.overrideMg !== null;

  const subtitle = ev
    ? `${statusWord(t, status)} · ${t.edit_day_info(ev.dayInCycle, daysEst, formatMg(doses[date] ?? plannedMg, lang))}`
    : statusWord(t, status);

  const suggestedToken = InjectionSites.suggestedFor(sites, date);
  const suggestedLabel = t.sites[suggestedToken] ?? suggestedToken;

  let doseHelper = t.dose_helper(formatMg(plannedMg, lang));
  let doseHelperClass = 'field-helper';
  if (doseHasError) {
    doseHelper = t.err_dose_invalid;
    doseHelperClass = 'field-helper is-error';
  } else if (isCorrection) {
    doseHelper = t.dose_correction_note(formatMg(plannedMg, lang));
    doseHelperClass = 'field-helper is-correction';
  }

  return `
    <div class="modal-backdrop" id="day-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="modal-date-title">
      <div class="modal-card">
        <div class="modal-header" id="modal-swipe-header">
          <button class="icon-btn cal-nav" id="btn-prev-day" aria-label="${esc(t.prev_day)}" ${canPrev ? '' : 'disabled'}>‹</button>
          <h2 class="modal-date" id="modal-date-title">${esc(formatLongDate(date, lang))}</h2>
          <button class="icon-btn cal-nav" id="btn-next-day" aria-label="${esc(t.next_day)}" ${canNext ? '' : 'disabled'}>›</button>
          <button class="icon-btn" id="btn-close-day" aria-label="${esc(t.btn_cancel)}">${CLOSE_SVG}</button>
        </div>
        <p class="modal-subtitle">${esc(subtitle)}</p>

        ${
          canDose
            ? `
          <div class="field">
            <label class="field-label" for="day-dose-input">${esc(t.field_actual_dose)}</label>
            <input
              class="input ${doseHasError ? 'is-error' : isCorrection ? 'is-correction' : ''}"
              id="day-dose-input"
              type="text"
              inputmode="decimal"
              value="${esc(draft.doseText)}"
            >
            <div class="${doseHelperClass}" id="day-dose-helper">${esc(doseHelper)}</div>
            ${dayHint ? `<p class="ampoule-inline-hint">${esc(dayHint)}</p>` : ''}
          </div>
        `
            : ''
        }

        <div class="field">
          <label class="field-label" for="day-comment-input">${esc(t.field_comment)}</label>
          <textarea class="textarea" id="day-comment-input" rows="2">${esc(draft.comment)}</textarea>
        </div>

        ${
          canDose
            ? `
          <div class="field">
            <span class="field-label">${esc(t.edit_site_label)}</span>
            ${!draft.site ? `<div class="field-helper" style="color:var(--primary);font-weight:600;">${esc(t.site_suggested(suggestedLabel))}</div>` : ''}
            <div class="chip-group">
              ${InjectionSites.ROTATION.map((tok) => {
                const isSel = draft.site === tok;
                const lbl = t.sites[tok] ?? tok;
                return `<button type="button" class="chip ${isSel ? 'is-selected' : ''}" data-site="${tok}">${isSel ? '✓ ' : ''}${esc(lbl)}</button>`;
              }).join('')}
            </div>
          </div>
        `
            : ''
        }

        ${
          canDose && !isStartDay
            ? `
          <label class="ampoule-tile ${draft.ampouleStart ? 'is-checked' : ''}" for="day-ampoule-check">
            <input type="checkbox" id="day-ampoule-check" ${draft.ampouleStart ? 'checked' : ''}>
            <span>${esc(t.btn_new_ampoule)}</span>
          </label>
        `
            : ''
        }

        ${
          canDose
            ? `
          <div class="field">
            <span class="field-label">${esc(t.edit_status_label)}</span>
            <div class="status-row">
              <button type="button" class="status-btn ${draft.chosenGiven === true ? 'selected-given' : ''}" id="btn-status-given">
                ${draft.chosenGiven === true ? '✓ ' : ''}${esc(t.legend_given)}
              </button>
              <button type="button" class="status-btn ${draft.chosenGiven === false ? 'selected-missed' : ''}" id="btn-status-missed">
                ${draft.chosenGiven === false ? '✓ ' : ''}${esc(t.legend_missed)}
              </button>
            </div>
          </div>
        `
            : ''
        }

        <button type="button" class="btn btn-primary btn-full" id="btn-day-save" ${doseHasError ? 'disabled' : ''}>${esc(t.btn_save)}</button>
        <p class="save-hint">${esc(t.save_and_close_hint)}</p>
      </div>
    </div>
  `;
}

function renderImportConfirmModal() {
  const pending = ui.pendingImport;
  if (!pending) return '';
  const t = getStrings();
  return `
    <div class="modal-backdrop" id="import-modal-backdrop" role="dialog" aria-modal="true">
      <div class="modal-card">
        <h2 class="card-title" style="margin:0;">${esc(t.import_confirm_title)}</h2>
        <p class="card-body">${esc(t.import_confirm_body(pending.childName, pending.doseCount))}</p>
        <div style="display:flex;gap:10px;justify-content:flex-end;margin-top:6px;">
          <button type="button" class="btn btn-text" id="btn-import-cancel">${esc(t.btn_cancel)}</button>
          <button type="button" class="btn btn-primary" id="btn-import-confirm">${esc(t.btn_import_confirm)}</button>
        </div>
      </div>
    </div>
  `;
}

function renderModal() {
  const root = document.getElementById('modal-root');
  if (!root) return;
  if (ui.pendingImport) {
    root.innerHTML = renderImportConfirmModal();
    bindImportModalEvents();
  } else if (ui.selectedDate && ui.dialogDraft) {
    root.innerHTML = renderDayEditModal();
    bindDayModalEvents();
  } else {
    root.innerHTML = '';
  }
}

function render() {
  document.documentElement.lang = getLang();
  const root = document.getElementById('app');
  if (!root) return;
  if (ui.screen === 'settings') {
    root.innerHTML = renderSettingsScreen();
    bindSettingsEvents();
  } else {
    root.innerHTML = renderMainScreen();
    bindMainEvents();
  }
  renderModal();
}

function bindMainEvents() {
  document.getElementById('btn-top-settings')?.addEventListener('click', openSettings);
  document.getElementById('btn-open-settings')?.addEventListener('click', openSettings);
  document.getElementById('btn-configure')?.addEventListener('click', openSettings);

  document.getElementById('btn-dismiss-ios')?.addEventListener('click', () => store.dismissIosBanner());
  document.getElementById('btn-dismiss-android')?.addEventListener('click', () => store.dismissAndroidBanner());

  document.getElementById('btn-mark-today')?.addEventListener('click', () => {
    initDialogDraft(ui.today, true);
    renderModal();
  });

  document.getElementById('btn-undo-today')?.addEventListener('click', () => {
    store.undoDay(ui.today);
  });

  document.getElementById('btn-prev-month')?.addEventListener('click', () => {
    ui.calMonth -= 1;
    if (ui.calMonth < 1) {
      ui.calMonth = 12;
      ui.calYear -= 1;
    }
    render();
  });

  document.getElementById('btn-next-month')?.addEventListener('click', () => {
    ui.calMonth += 1;
    if (ui.calMonth > 12) {
      ui.calMonth = 1;
      ui.calYear += 1;
    }
    render();
  });

  document.querySelectorAll('[data-pick-day]').forEach((btn) => {
    btn.addEventListener('click', () => {
      initDialogDraft(btn.dataset.pickDay, false);
      renderModal();
    });
  });

  document.getElementById('btn-export-xlsx')?.addEventListener('click', async () => {
    const t = getStrings();
    const { schedule, intake, doses, comments, skipped, ampouleStarts, sites } = store.state;
    const labels = {
      date: t.csv_col_date,
      day: t.csv_col_day,
      dose: t.csv_col_dose,
      site: t.csv_col_site,
      status: t.csv_col_status,
      comment: t.csv_col_comment,
      given: t.status_given,
      missed: t.status_missed,
      pending: t.status_pending,
    };
    const rows = buildIntakeRows(
      schedule, intake, doses, comments, ui.today, labels,
      ampouleStarts, skipped, sites, t.sites,
    );
    const bytes = buildIntakeXlsx(t.xlsx_sheet, labels, rows);
    const fileName = exportFileName(schedule.childName, ui.today);
    await deliverFile(
      bytes,
      fileName,
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      t.btn_export_xlsx,
    );
    showToast(t.export_done_toast);
  });

  document.getElementById('btn-export-ics')?.addEventListener('click', async () => {
    const lang = getLang();
    const t = getStrings();
    const appUrl = window.location.origin + window.location.pathname;
    const ics = buildReminderIcs(store.state.schedule, lang, appUrl);
    await deliverFile(ics, 'hormon_przypomnienie.ics', 'text/calendar;charset=utf-8', t.reminder_card_title);
    showToast(t.reminder_ics_toast);
  });
}

function updateSupplyCardLive() {
  const card = document.getElementById('supply-card');
  if (!card || !ui.settingsDraft) return;
  const lang = getLang();
  const t = getStrings();
  const ampouleVal = parseNumberFlexible(ui.settingsDraft.ampoule);
  const dailyVal = parseNumberFlexible(ui.settingsDraft.dailyDose);
  const daysVal = ampouleVal !== null && dailyVal !== null ? computeCycleDays(ampouleVal, dailyVal) : 0;
  const html =
    daysVal >= 1 && ampouleVal !== null && dailyVal !== null
      ? `<p class="card-body">${esc(t.last_dose_calc_value(formatMg(dailyVal, lang), formatMg(ampouleVal, lang), daysVal))}</p>`
      : `<p class="card-body" style="color:var(--error);">${esc(t.last_dose_calc_hint)}</p>`;
  card.innerHTML = `<div class="field-label" style="margin-bottom:4px;">${esc(t.last_dose_calc_title)}</div>${html}`;
}

function bindSettingsEvents() {
  const d = ui.settingsDraft;
  const t = getStrings();

  document.getElementById('btn-settings-back')?.addEventListener('click', () => {
    ui.screen = 'main';
    ui.settingsError = null;
    render();
  });

  document.getElementById('set-child')?.addEventListener('input', (e) => {
    d.childName = e.target.value;
  });
  document.getElementById('set-med')?.addEventListener('input', (e) => {
    d.medName = e.target.value;
  });
  document.getElementById('set-ampoule')?.addEventListener('input', (e) => {
    d.ampoule = e.target.value;
    updateSupplyCardLive();
  });
  document.getElementById('set-daily')?.addEventListener('input', (e) => {
    d.dailyDose = e.target.value;
    updateSupplyCardLive();
  });
  document.getElementById('set-start')?.addEventListener('change', (e) => {
    d.startDateIso = e.target.value;
  });
  document.getElementById('set-time')?.addEventListener('change', (e) => {
    d.timeStr = e.target.value;
  });

  document.querySelectorAll('[data-lang]').forEach((btn) => {
    btn.addEventListener('click', () => {
      store.setLang(btn.dataset.lang);
      const newLang = getLang();
      const amp = parseNumberFlexible(d.ampoule);
      const daily = parseNumberFlexible(d.dailyDose);
      if (amp !== null) d.ampoule = formatMg(amp, newLang);
      if (daily !== null) d.dailyDose = formatMg(daily, newLang);
      render();
    });
  });

  document.getElementById('btn-export-backup')?.addEventListener('click', async () => {
    const json = store.exportBackup();
    const fileName = `hormon_backup_${ui.today}.json`;
    await deliverFile(json, fileName, 'application/json', t.backup_section);
    showToast(t.export_backup_toast);
  });

  const fileInput = document.getElementById('input-import-file');
  document.getElementById('btn-import-backup')?.addEventListener('click', () => {
    if (fileInput) {
      fileInput.value = '';
      fileInput.click();
    }
  });

  fileInput?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > MAX_BACKUP_BYTES) {
      showToast(t.import_fail);
      return;
    }
    const text = await file.text();
    const parsed = parseAndValidateBackup(text);
    if (!parsed) {
      showToast(t.import_fail);
      return;
    }
    ui.pendingImport = {
      text,
      childName: parsed.schedule.childName.trim() || '—',
      doseCount: parsed.intake.size,
    };
    renderModal();
  });

  document.getElementById('btn-settings-save')?.addEventListener('click', () => {
    const ampouleVal = parseNumberFlexible(d.ampoule);
    const dailyVal = parseNumberFlexible(d.dailyDose);
    const daysVal = ampouleVal !== null && dailyVal !== null ? computeCycleDays(ampouleVal, dailyVal) : 0;

    let err = null;
    if (!d.childName.trim()) err = t.err_child;
    else if (ampouleVal === null || !Number.isFinite(ampouleVal) || ampouleVal <= 0) err = t.err_ampoule;
    else if (dailyVal === null || !Number.isFinite(dailyVal) || dailyVal <= 0) err = t.err_daily;
    else if (daysVal < 1) err = t.err_lastdose;

    if (err) {
      ui.settingsError = err;
      render();
      return;
    }

    const [hRaw, mRaw] = (d.timeStr || '19:00').split(':');
    const hour = Math.min(23, Math.max(0, Number.parseInt(hRaw, 10) || 19));
    const minute = Math.min(59, Math.max(0, Number.parseInt(mRaw, 10) || 0));

    store.updateSchedule({
      childName: d.childName.trim(),
      medName: d.medName.trim() || t.field_med_default,
      ampouleMg: ampouleVal,
      dailyDoseMg: dailyVal,
      startDateIso: d.startDateIso || ui.today,
      reminderHour: hour,
      reminderMinute: minute,
      enabled: true,
    });
    ui.settingsError = null;
    ui.screen = 'main';
    render();
    window.scrollTo(0, 0);
  });
}

function bindDayModalEvents() {
  const date = ui.selectedDate;
  const draft = ui.dialogDraft;
  if (!date || !draft) return;

  const { schedule, intake, doses, ampouleStarts, skipped } = store.state;
  const lang = getLang();
  const t = getStrings();
  const timeline = buildTimeline(schedule, intake, doses, ampouleStarts);
  const ev = timeline.find((e) => e.date === date) || null;
  const projected = ev ? null : nextDose(schedule, intake, doses, date, ampouleStarts);
  const plannedMg = ev?.plannedMg ?? projected?.plannedMg ?? schedule.dailyDoseMg;
  const status = dayStatus(schedule, date, ui.today, intake, skipped);
  const canDose = status !== DayStatus.UPCOMING && status !== DayStatus.NONE;

  document.getElementById('day-modal-backdrop')?.addEventListener('click', (e) => {
    if (e.target.id === 'day-modal-backdrop') closeDayDialog();
  });
  document.getElementById('btn-close-day')?.addEventListener('click', closeDayDialog);

  const goPrev = () => {
    if (schedule.startDateIso && date > schedule.startDateIso) {
      initDialogDraft(addDaysIso(date, -1), false);
      renderModal();
    }
  };
  const goNext = () => {
    if (date < ui.today) {
      initDialogDraft(addDaysIso(date, 1), false);
      renderModal();
    }
  };

  document.getElementById('btn-prev-day')?.addEventListener('click', goPrev);
  document.getElementById('btn-next-day')?.addEventListener('click', goNext);

  // Horizontal swipe on modal header
  const header = document.getElementById('modal-swipe-header');
  if (header) {
    let startX = null;
    header.addEventListener('touchstart', (e) => {
      startX = e.touches[0]?.clientX ?? null;
    }, { passive: true });
    header.addEventListener('touchend', (e) => {
      if (startX === null) return;
      const endX = e.changedTouches[0]?.clientX ?? startX;
      const dx = endX - startX;
      startX = null;
      if (dx > 52) goPrev();
      else if (dx < -52) goNext();
    }, { passive: true });
  }

  const updateDoseValidationUi = () => {
    const input = document.getElementById('day-dose-input');
    const helper = document.getElementById('day-dose-helper');
    const saveBtn = document.getElementById('btn-day-save');
    if (!input || !helper || !saveBtn) return;

    const parsed = parseDoseInput(draft.doseText, plannedMg);
    const hasErr = canDose && draft.chosenGiven !== false && !parsed.valid;
    const isCorr = parsed.valid && parsed.overrideMg !== null;

    input.classList.toggle('is-error', hasErr);
    input.classList.toggle('is-correction', !hasErr && isCorr);
    helper.className = hasErr
      ? 'field-helper is-error'
      : isCorr
        ? 'field-helper is-correction'
        : 'field-helper';
    helper.textContent = hasErr
      ? t.err_dose_invalid
      : isCorr
        ? t.dose_correction_note(formatMg(plannedMg, lang))
        : t.dose_helper(formatMg(plannedMg, lang));
    saveBtn.disabled = hasErr;
  };

  document.getElementById('day-dose-input')?.addEventListener('input', (e) => {
    draft.doseText = e.target.value;
    updateDoseValidationUi();
  });

  document.getElementById('day-comment-input')?.addEventListener('input', (e) => {
    draft.comment = e.target.value;
  });

  document.querySelectorAll('[data-site]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tok = btn.dataset.site;
      const nextSite = draft.site === tok ? null : tok;
      draft.site = nextSite;
      if (nextSite !== null) {
        draft.chosenGiven = true;
      }
      renderModal();
    });
  });

  document.getElementById('day-ampoule-check')?.addEventListener('change', (e) => {
    draft.ampouleStart = e.target.checked;
    if (draft.ampouleStart) {
      draft.chosenGiven = true;
    }
    renderModal();
  });

  document.getElementById('btn-status-given')?.addEventListener('click', () => {
    draft.chosenGiven = true;
    renderModal();
  });

  document.getElementById('btn-status-missed')?.addEventListener('click', () => {
    draft.chosenGiven = false;
    renderModal();
  });

  document.getElementById('btn-day-save')?.addEventListener('click', () => {
    const parsed = parseDoseInput(draft.doseText, plannedMg);
    if (canDose && draft.chosenGiven !== false && !parsed.valid) return;
    store.saveDayEdit(date, {
      given: draft.chosenGiven,
      comment: draft.comment,
      doseMg: parsed.overrideMg,
      site: draft.site,
      ampouleStart: draft.ampouleStart,
    });
    closeDayDialog();
  });
}

function bindImportModalEvents() {
  const t = getStrings();
  document.getElementById('import-modal-backdrop')?.addEventListener('click', (e) => {
    if (e.target.id === 'import-modal-backdrop') {
      ui.pendingImport = null;
      renderModal();
    }
  });
  document.getElementById('btn-import-cancel')?.addEventListener('click', () => {
    ui.pendingImport = null;
    renderModal();
  });
  document.getElementById('btn-import-confirm')?.addEventListener('click', () => {
    const text = ui.pendingImport?.text;
    ui.pendingImport = null;
    const ok = text ? store.importBackup(text) : false;
    const tAfter = getStrings();
    showToast(ok ? tAfter.import_ok : tAfter.import_fail);
    if (ok) {
      openSettings();
    } else {
      renderModal();
    }
  });
}

// Refresh "today" when app returns to foreground (e.g. after midnight).
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') {
    const nowDay = todayIso();
    if (nowDay !== ui.today) {
      ui.today = nowDay;
      render();
    }
  }
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (ui.pendingImport) {
      ui.pendingImport = null;
      renderModal();
    } else if (ui.selectedDate) {
      closeDayDialog();
    }
  }
});

store.subscribe(() => {
  render();
});

requestPersistentStorage();

if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}

render();
