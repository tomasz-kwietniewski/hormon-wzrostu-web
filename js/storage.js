/**
 * Local persistence repository - 1:1 equivalent of ScheduleRepository.kt + MainViewModel.kt.
 * Uses localStorage with a single atomic JSON state snapshot (plus best-effort persistent storage request).
 */

import {
  BACKUP_VERSION,
  defaultSchedule,
  encodeBackup,
  freezeHistoricalDoses,
  legacyAutoAnchors,
  parseAndValidateBackup,
} from './domain.js?v=1.25.1';

const STORAGE_KEY = 'hormon_wzrostu_state_v1';
const DISMISS_IOS_KEY = 'hormon_dismiss_ios_install';
const DISMISS_ANDROID_KEY = 'hormon_dismiss_android_banner';
/** Reminder time last sent to Calendar ("HH:MM"); device-only, not part of the backup. */
const REMINDER_EXPORTED_KEY = 'hormon_reminder_exported_time';
// Device-only: on iPhone the user chose to keep using the app in Safari instead of installing it.
const IOS_BROWSER_MODE_KEY = 'hormon_ios_browser_mode';

function getDefaultState() {
  return {
    schedule: defaultSchedule(),
    intake: new Set(),
    comments: {},
    doses: {},
    skipped: new Set(),
    ampouleStarts: new Set(),
    sites: {},
    lang: '',
  };
}

export class Store {
  constructor(storage = globalThis.localStorage) {
    this.storage = storage;
    this.state = this.load();
    this.listeners = new Set();
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  _notify() {
    for (const fn of this.listeners) fn(this.state);
  }

  load() {
    try {
      const raw = this.storage.getItem(STORAGE_KEY);
      if (!raw) return getDefaultState();
      const parsed = parseAndValidateBackup(raw);
      if (!parsed) return getDefaultState();
      return {
        schedule: parsed.schedule,
        intake: parsed.intake,
        comments: parsed.comments,
        doses: parsed.doses,
        skipped: parsed.skipped,
        ampouleStarts: parsed.ampouleStarts,
        sites: parsed.sites,
        lang: parsed.lang,
      };
    } catch {
      return getDefaultState();
    }
  }

  _save() {
    try {
      const serialized = encodeBackup({
        version: BACKUP_VERSION,
        ...this.state,
      });
      this.storage.setItem(STORAGE_KEY, serialized);
    } catch {
      // Ignore quota errors in restricted browsing modes.
    }
    this._notify();
  }

  updateSchedule(newSchedule) {
    const frozen = freezeHistoricalDoses(
      this.state.schedule,
      newSchedule,
      this.state.intake,
      this.state.doses,
    );
    this.state.doses = frozen;
    this.state.schedule = { ...newSchedule };
    this._save();
  }

  setGiven(dateIso, given) {
    if (given) {
      this.state.intake.add(dateIso);
      this.state.skipped.delete(dateIso);
    } else {
      this.state.intake.delete(dateIso);
    }
    this._save();
  }

  setSkipped(dateIso, skip) {
    if (skip) {
      this.state.skipped.add(dateIso);
      this.state.intake.delete(dateIso);
    } else {
      this.state.skipped.delete(dateIso);
    }
    this._save();
  }

  setAmpouleStart(dateIso, anchor) {
    if (anchor) this.state.ampouleStarts.add(dateIso);
    else this.state.ampouleStarts.delete(dateIso);
    this._save();
  }

  setSite(dateIso, token) {
    if (!token) delete this.state.sites[dateIso];
    else this.state.sites[dateIso] = token;
    this._save();
  }

  setComment(dateIso, text) {
    const trimmed = (text ?? '').trim();
    if (!trimmed) delete this.state.comments[dateIso];
    else this.state.comments[dateIso] = trimmed;
    this._save();
  }

  setActualDose(dateIso, mg) {
    if (mg === null || mg === undefined || !Number.isFinite(mg) || mg <= 0) {
      delete this.state.doses[dateIso];
    } else {
      this.state.doses[dateIso] = mg;
    }
    this._save();
  }

  /** Atomic batch update for DayEditDialog save. */
  saveDayEdit(dateIso, { given, comment, doseMg, site, ampouleStart }) {
    const trimmed = (comment ?? '').trim();
    if (!trimmed) delete this.state.comments[dateIso];
    else this.state.comments[dateIso] = trimmed;

    const effectiveGiven =
      given === null && (ampouleStart || site !== null || doseMg !== null) ? true : given;

    if (effectiveGiven === true) {
      if (doseMg === null || doseMg === undefined || !Number.isFinite(doseMg) || doseMg <= 0) {
        delete this.state.doses[dateIso];
      } else {
        this.state.doses[dateIso] = doseMg;
      }
      if (!site) delete this.state.sites[dateIso];
      else this.state.sites[dateIso] = site;

      if (ampouleStart) this.state.ampouleStarts.add(dateIso);
      else this.state.ampouleStarts.delete(dateIso);

      this.state.intake.add(dateIso);
      this.state.skipped.delete(dateIso);
    } else if (effectiveGiven === false) {
      delete this.state.doses[dateIso];
      delete this.state.sites[dateIso];
      this.state.ampouleStarts.delete(dateIso);
      this.state.intake.delete(dateIso);
      this.state.skipped.add(dateIso);
    }

    this._save();
  }

  undoDay(dateIso) {
    delete this.state.doses[dateIso];
    delete this.state.sites[dateIso];
    this.state.ampouleStarts.delete(dateIso);
    this.state.skipped.delete(dateIso);
    this.state.intake.delete(dateIso);
    this._save();
  }

  setLang(tag) {
    this.state.lang = tag === 'pl' || tag === 'en' ? tag : '';
    this._save();
  }

  exportBackup() {
    return encodeBackup({
      version: BACKUP_VERSION,
      ...this.state,
    });
  }

  importBackup(text) {
    const parsed = parseAndValidateBackup(text);
    if (!parsed) return false;

    let anchors = parsed.ampouleStarts;
    if (parsed.version < BACKUP_VERSION) {
      const added = legacyAutoAnchors(parsed.schedule, parsed.intake, parsed.doses, anchors);
      anchors = new Set([...anchors, ...added]);
    }

    this.state = {
      schedule: parsed.schedule,
      intake: parsed.intake,
      comments: parsed.comments,
      doses: parsed.doses,
      skipped: parsed.skipped,
      ampouleStarts: anchors,
      sites: parsed.sites,
      lang: parsed.lang,
    };
    this._save();
    return true;
  }

  isIosBannerDismissed() {
    try { return this.storage.getItem(DISMISS_IOS_KEY) === '1'; } catch { return false; }
  }

  dismissIosBanner() {
    try { this.storage.setItem(DISMISS_IOS_KEY, '1'); } catch {}
    this._notify();
  }

  isBrowserModeChosen() {
    try { return this.storage.getItem(IOS_BROWSER_MODE_KEY) === '1'; } catch { return false; }
  }

  chooseBrowserMode() {
    try { this.storage.setItem(IOS_BROWSER_MODE_KEY, '1'); } catch {}
  }

  isIosBrowserModeChosen() {
    return this.isBrowserModeChosen();
  }

  chooseIosBrowserMode() {
    this.chooseBrowserMode();
  }

  getReminderExportedTime() {
    try { return this.storage.getItem(REMINDER_EXPORTED_KEY) || ''; } catch { return ''; }
  }

  setReminderExportedTime(hhmm) {
    try { this.storage.setItem(REMINDER_EXPORTED_KEY, hhmm); } catch {}
    this._notify();
  }

  isAndroidBannerDismissed() {
    try { return this.storage.getItem(DISMISS_ANDROID_KEY) === '1'; } catch { return false; }
  }

  dismissAndroidBanner() {
    try { this.storage.setItem(DISMISS_ANDROID_KEY, '1'); } catch {}
    this._notify();
  }
}

export async function requestPersistentStorage() {
  try {
    if (navigator?.storage?.persist) {
      await navigator.storage.persist();
    }
  } catch {
    // Non-critical.
  }
}
