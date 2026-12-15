/**
 * Core dosing domain logic — 1:1 port of Android Kotlin modules:
 * Schedule.kt, CycleTimeline.kt, CycleMigration.kt, InjectionSite.kt,
 * Adherence.kt, Backup.kt, parseDoseInput (Calendar.kt).
 *
 * All dates are local ISO strings ("YYYY-MM-DD") to avoid timezone/DST drift.
 * All milligram math uses integer thousandths (1 mg = 1000) to avoid float error.
 */

export const BACKUP_VERSION = 5;

export const AmpouleState = Object.freeze({
  NORMAL: 'NORMAL',
  LAST_FULL: 'LAST_FULL',
  REMNANT: 'REMNANT',
  EMPTY: 'EMPTY',
});

export const DayStatus = Object.freeze({
  GIVEN: 'GIVEN',
  MISSED: 'MISSED',
  TODAY_PENDING: 'TODAY_PENDING',
  UPCOMING: 'UPCOMING',
  NONE: 'NONE',
});

export const InjectionSites = Object.freeze({
  SIDES: Object.freeze(['L', 'P']),
  REGIONS: Object.freeze(['udo', 'posladek', 'ramie', 'brzuch']),
  /** Fixed 8-site rotation: adjacent entries differ in both side and region. */
  ROTATION: Object.freeze([
    'L-udo', 'P-ramie', 'L-posladek', 'P-brzuch',
    'L-ramie', 'P-udo', 'L-brzuch', 'P-posladek',
  ]),
  isValid(token) {
    return typeof token === 'string' && this.ROTATION.includes(token);
  },
  nextAfter(last) {
    const i = this.ROTATION.indexOf(last);
    return i < 0 ? this.ROTATION[0] : this.ROTATION[(i + 1) % this.ROTATION.length];
  },
  suggestedFor(sites, onDateIso) {
    let lastDate = null;
    let lastSite = null;
    for (const [d, s] of Object.entries(sites || {})) {
      if (!isIsoDate(d) || !this.isValid(s)) continue;
      if (d < onDateIso && (lastDate === null || d > lastDate)) {
        lastDate = d;
        lastSite = s;
      }
    }
    return this.nextAfter(lastSite);
  },
});

const ISO_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isIsoDate(value) {
  if (typeof value !== 'string') return false;
  const m = ISO_RE.exec(value);
  if (!m) return false;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
}

export function todayIso(now = new Date()) {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysIso(iso, deltaDays) {
  const m = ISO_RE.exec(iso);
  if (!m) throw new Error(`Invalid ISO date: ${iso}`);
  const dt = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + deltaDays));
  const y = dt.getUTCFullYear();
  const mo = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${mo}-${d}`;
}

export function daysInMonth(year, month1Based) {
  return new Date(Date.UTC(year, month1Based, 0)).getUTCDate();
}

/** 0 = Monday ... 6 = Sunday */
export function dayOfWeekMon0(iso) {
  const m = ISO_RE.exec(iso);
  const dow = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))).getUTCDay();
  return (dow + 6) % 7;
}

export function isoToLocalDate(iso) {
  const m = ISO_RE.exec(iso);
  if (!m) return null;
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12, 0, 0);
}

export function formatLongDate(iso, lang) {
  const dt = isoToLocalDate(iso);
  if (!dt) return '—';
  const locale = lang === 'en' ? 'en-US' : 'pl-PL';
  return new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(dt);
}

export function formatMonthYear(year, month1Based, lang) {
  const dt = new Date(year, month1Based - 1, 15, 12, 0, 0);
  const locale = lang === 'en' ? 'en-US' : 'pl-PL';
  const raw = new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }).format(dt);
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

export function getShortWeekdays(lang) {
  const locale = lang === 'en' ? 'en-US' : 'pl-PL';
  const fmt = new Intl.DateTimeFormat(locale, { weekday: 'short' });
  // 2026-01-05 is a Monday.
  return Array.from({ length: 7 }, (_, i) => fmt.format(new Date(2026, 0, 5 + i, 12, 0, 0)));
}

export function defaultSchedule() {
  return {
    childName: '',
    medName: 'Omnitrope 10 mg (somatropina)',
    ampouleMg: 10.0,
    dailyDoseMg: 0.8,
    startDateIso: '',
    reminderHour: 19,
    reminderMinute: 0,
    enabled: true,
  };
}

export function toTh(mg) {
  return Math.round(mg * 1000);
}

export function toMg(th) {
  return th / 1000;
}

export function computeCycleDays(ampouleMg, dailyMg) {
  if (!Number.isFinite(dailyMg) || !Number.isFinite(ampouleMg) || dailyMg <= 0 || ampouleMg <= 0) {
    return 0;
  }
  const ampoule = toTh(ampouleMg);
  const daily = toTh(dailyMg);
  if (daily <= 0 || ampoule < daily) return 0;
  return Math.floor(ampoule / daily);
}

export function scheduleIsValid(schedule) {
  if (!schedule) return false;
  const days = computeCycleDays(schedule.ampouleMg, schedule.dailyDoseMg);
  return (
    typeof schedule.childName === 'string' &&
    schedule.childName.trim().length > 0 &&
    Number.isFinite(schedule.ampouleMg) &&
    Number.isFinite(schedule.dailyDoseMg) &&
    days >= 1 &&
    schedule.dailyDoseMg > 0 &&
    schedule.ampouleMg > 0 &&
    isIsoDate(schedule.startDateIso) &&
    Number.isInteger(schedule.reminderHour) &&
    schedule.reminderHour >= 0 &&
    schedule.reminderHour <= 23 &&
    Number.isInteger(schedule.reminderMinute) &&
    schedule.reminderMinute >= 0 &&
    schedule.reminderMinute <= 59
  );
}

/**
 * Formats milligrams up to 3 decimal places without trailing zeros (HALF_UP),
 * using decimal separator matching language ('pl' -> ',', 'en' -> '.').
 */
export function formatMg(value, lang = 'pl') {
  if (!Number.isFinite(value)) return '0';
  const rounded = Math.round((value + Number.EPSILON) * 1000) / 1000;
  const fixed = Math.abs(rounded) === 0 ? '0' : rounded.toFixed(3).replace(/\.?0+$/, '');
  const sep = lang === 'en' ? '.' : ',';
  return fixed.replace('.', sep);
}

export function parseNumberFlexible(text) {
  if (typeof text !== 'string') return null;
  const trimmed = text.trim();
  if (!trimmed) return null;
  const normalized = trimmed.replace(',', '.');
  if (!/^[+-]?(\d+\.?\d*|\.\d+)$/.test(normalized)) return null;
  const n = Number(normalized);
  return Number.isFinite(n) ? n : null;
}

/**
 * Parses dose input in DayEditDialog (accepts comma or dot).
 * Matches parseDoseInput() in Calendar.kt.
 */
export function parseDoseInput(text, plannedMg) {
  const trimmed = (text ?? '').trim();
  if (!trimmed) return { valid: true, overrideMg: null };
  const value = parseNumberFlexible(trimmed);
  if (value === null || !Number.isFinite(value) || value <= 0) {
    return { valid: false, overrideMg: null };
  }
  const rounded = Math.round(value * 1000) / 1000;
  if (rounded <= 0) return { valid: false, overrideMg: null };
  const plannedRounded = Math.round(plannedMg * 1000) / 1000;
  return { valid: true, overrideMg: rounded === plannedRounded ? null : rounded };
}

function prep(schedule) {
  if (!schedule || !isIsoDate(schedule.startDateIso)) return null;
  const ampouleTh = toTh(schedule.ampouleMg);
  const dailyTh = toTh(schedule.dailyDoseMg);
  if (ampouleTh <= 0 || dailyTh <= 0 || ampouleTh < dailyTh) return null;
  return { start: schedule.startDateIso, ampouleTh, dailyTh };
}

function sortedDates(intake, startIso) {
  const out = [];
  for (const d of intake || []) {
    if (isIsoDate(d) && d >= startIso) out.push(d);
  }
  out.sort();
  return out;
}

function isAmpouleAnchor(dateIso, p, ampouleStarts) {
  return dateIso !== p.start && ampouleStarts.has(dateIso);
}

function stateOf(remainingTh, dailyTh) {
  if (remainingTh <= 0) return AmpouleState.EMPTY;
  if (remainingTh < dailyTh) return AmpouleState.REMNANT;
  if (remainingTh < 2 * dailyTh) return AmpouleState.LAST_FULL;
  return AmpouleState.NORMAL;
}

function walk(p, dates, doses, ampouleStarts, collect) {
  let remaining = p.ampouleTh;
  let cycle = 1;
  let dayInCycle = 0;
  for (const date of dates) {
    if (isAmpouleAnchor(date, p, ampouleStarts)) {
      cycle++;
      remaining = p.ampouleTh;
      dayInCycle = 0;
    }
    dayInCycle++;
    const before = remaining;
    const rawActual = doses[date];
    const actualTh =
      typeof rawActual === 'number' && Number.isFinite(rawActual) && toTh(rawActual) > 0
        ? toTh(rawActual)
        : p.dailyTh;
    remaining -= actualTh;
    if (collect) {
      collect({
        date,
        cycleNumber: cycle,
        dayInCycle,
        plannedMg: toMg(p.dailyTh),
        actualMg: toMg(actualTh),
        remainingBeforeMg: toMg(before),
        ampouleState: stateOf(before, p.dailyTh),
      });
    }
  }
  return { remainingTh: remaining, cycle, dayInCycle };
}

export function buildTimeline(schedule, intake, doses = {}, ampouleStarts = new Set()) {
  const p = prep(schedule);
  if (!p) return [];
  const startsSet = ampouleStarts instanceof Set ? ampouleStarts : new Set(ampouleStarts);
  const out = [];
  walk(p, sortedDates(intake, p.start), doses, startsSet, (ev) => out.push(ev));
  return out;
}

export function nextDose(schedule, intake, doses = {}, onDateIso, ampouleStarts = new Set()) {
  const p = prep(schedule);
  if (!p || !isIsoDate(onDateIso) || onDateIso < p.start) return null;
  const startsSet = ampouleStarts instanceof Set ? ampouleStarts : new Set(ampouleStarts);
  const priorDates = sortedDates(intake, p.start).filter((d) => d < onDateIso);
  const s = walk(p, priorDates, doses, startsSet, null);

  let remaining = s.remainingTh;
  let cycle = s.cycle;
  let dayInCycle = s.dayInCycle;
  if (isAmpouleAnchor(onDateIso, p, startsSet)) {
    cycle++;
    remaining = p.ampouleTh;
    dayInCycle = 0;
  }
  dayInCycle++;
  return {
    cycleNumber: cycle,
    dayInCycle,
    plannedMg: toMg(p.dailyTh),
    remainingBeforeMg: toMg(remaining),
    ampouleState: stateOf(remaining, p.dailyTh),
  };
}

export function freezeHistoricalDoses(previousSchedule, newSchedule, intake, doses) {
  if (!Number.isFinite(previousSchedule.dailyDoseMg) || previousSchedule.dailyDoseMg <= 0) return doses;
  if (!Number.isFinite(newSchedule.dailyDoseMg) || newSchedule.dailyDoseMg <= 0) return doses;
  const prevTh = toTh(previousSchedule.dailyDoseMg);
  const newTh = toTh(newSchedule.dailyDoseMg);
  const intakeSet = intake instanceof Set ? intake : new Set(intake);
  if (prevTh <= 0 || prevTh === newTh || intakeSet.size === 0) return doses;

  const prevStart = isIsoDate(previousSchedule.startDateIso) ? previousSchedule.startDateIso : null;
  const frozenDose = toMg(prevTh);
  let changed = false;
  const result = { ...doses };
  for (const iso of intakeSet) {
    if (!isIsoDate(iso)) continue;
    if (prevStart && iso < prevStart) continue;
    const existing = result[iso];
    if (existing === undefined || !Number.isFinite(existing) || existing <= 0) {
      result[iso] = frozenDose;
      changed = true;
    }
  }
  return changed ? result : doses;
}

export function legacyAutoAnchors(schedule, intake, doses = {}, ampouleStarts = new Set()) {
  if (!schedule || !isIsoDate(schedule.startDateIso)) return new Set();
  const start = schedule.startDateIso;
  const ampoule = toTh(schedule.ampouleMg);
  const daily = toTh(schedule.dailyDoseMg);
  if (ampoule <= 0 || daily <= 0 || ampoule < daily) return new Set();

  const startsSet = ampouleStarts instanceof Set ? ampouleStarts : new Set(ampouleStarts);
  const dates = sortedDates(intake, start);
  const autoStarts = [];
  let remaining = ampoule;

  for (let i = 0; i < dates.length; i++) {
    const date = dates[i];
    const manual = date !== start && startsSet.has(date);
    if (remaining <= 0 || manual) {
      if (!manual) autoStarts.push(i);
      remaining = ampoule;
    }
    const planned = remaining >= 2 * daily ? daily : remaining;
    const raw = doses[date];
    const actual = typeof raw === 'number' && Number.isFinite(raw) && toTh(raw) > 0 ? toTh(raw) : planned;
    remaining -= actual;
  }

  const out = new Set();
  for (const idx of autoStarts) {
    const next = dates[idx + 1];
    if (!next || !startsSet.has(next)) {
      out.add(dates[idx]);
    }
  }
  return out;
}

export function dayStatus(schedule, dateIso, todayDateIso, intake, skipped = new Set()) {
  if (!schedule || !isIsoDate(schedule.startDateIso) || !isIsoDate(dateIso)) return DayStatus.NONE;
  if (dateIso < schedule.startDateIso) return DayStatus.NONE;
  const intakeSet = intake instanceof Set ? intake : new Set(intake);
  const skippedSet = skipped instanceof Set ? skipped : new Set(skipped);
  if (intakeSet.has(dateIso)) return DayStatus.GIVEN;
  if (skippedSet.has(dateIso)) return DayStatus.MISSED;
  if (dateIso < todayDateIso) return DayStatus.MISSED;
  if (dateIso === todayDateIso) return DayStatus.TODAY_PENDING;
  return DayStatus.UPCOMING;
}

export function buildIntakeRows(
  schedule,
  intake,
  doses,
  comments,
  todayDateIso,
  labels,
  ampouleStarts = new Set(),
  skipped = new Set(),
  sites = {},
  siteLabels = {},
) {
  const rows = [];
  if (!schedule || !isIsoDate(schedule.startDateIso)) return rows;
  const timeline = buildTimeline(schedule, intake, doses, ampouleStarts);
  const byDate = new Map(timeline.map((ev) => [ev.date, ev]));
  let date = schedule.startDateIso;
  while (date <= todayDateIso) {
    const comment = comments[date] ?? '';
    const siteToken = sites[date];
    const site = siteToken ? (siteLabels[siteToken] ?? siteToken) : '';
    const st = dayStatus(schedule, date, todayDateIso, intake, skipped);
    if (st === DayStatus.GIVEN) {
      const ev = byDate.get(date);
      rows.push({
        date,
        day: ev ? ev.dayInCycle : null,
        doseMg: ev ? ev.actualMg : null,
        status: labels.given,
        comment,
        site,
      });
    } else if (st === DayStatus.TODAY_PENDING) {
      rows.push({ date, day: null, doseMg: null, status: labels.pending, comment, site });
    } else {
      rows.push({ date, day: null, doseMg: null, status: labels.missed, comment, site });
    }
    date = addDaysIso(date, 1);
  }
  return rows;
}

const ALLOWED_LANGS = new Set(['', 'pl', 'en']);

/**
 * Encodes full backup JSON compatible with Android Backup.kt (version 5).
 */
export function encodeBackup(data) {
  const payload = {
    version: data.version ?? BACKUP_VERSION,
    schedule: {
      childName: data.schedule?.childName ?? '',
      medName: data.schedule?.medName ?? 'Omnitrope 10 mg (somatropina)',
      ampouleMg: data.schedule?.ampouleMg ?? 10.0,
      dailyDoseMg: data.schedule?.dailyDoseMg ?? 0.8,
      startDateIso: data.schedule?.startDateIso ?? '',
      reminderHour: data.schedule?.reminderHour ?? 19,
      reminderMinute: data.schedule?.reminderMinute ?? 0,
      enabled: data.schedule?.enabled ?? true,
    },
    intake: Array.from(data.intake || []),
    comments: { ...(data.comments || {}) },
    lang: data.lang ?? '',
    doses: { ...(data.doses || {}) },
    skipped: Array.from(data.skipped || []),
    ampouleStarts: Array.from(data.ampouleStarts || []),
    sites: { ...(data.sites || {}) },
  };
  return JSON.stringify(payload);
}

/**
 * Parses and validates Android/Web backup JSON. Returns normalized object or null.
 */
export function parseAndValidateBackup(text) {
  try {
    const root = JSON.parse(text);
    if (!root || typeof root !== 'object' || Array.isArray(root)) return null;
    if (!root.schedule || typeof root.schedule !== 'object' || Array.isArray(root.schedule)) return null;

    let version = BACKUP_VERSION;
    if (root.version !== undefined) {
      if (typeof root.version !== 'number' || !Number.isInteger(root.version) || root.version < 1) {
        return null;
      }
      version = root.version;
    }

    const def = defaultSchedule();
    const rs = root.schedule;
    const schedule = {
      childName: typeof rs.childName === 'string' ? rs.childName : def.childName,
      medName: typeof rs.medName === 'string' ? rs.medName : def.medName,
      ampouleMg: typeof rs.ampouleMg === 'number' ? rs.ampouleMg : def.ampouleMg,
      dailyDoseMg: typeof rs.dailyDoseMg === 'number' ? rs.dailyDoseMg : def.dailyDoseMg,
      startDateIso: typeof rs.startDateIso === 'string' ? rs.startDateIso : def.startDateIso,
      reminderHour: typeof rs.reminderHour === 'number' ? rs.reminderHour : def.reminderHour,
      reminderMinute: typeof rs.reminderMinute === 'number' ? rs.reminderMinute : def.reminderMinute,
      enabled: typeof rs.enabled === 'boolean' ? rs.enabled : def.enabled,
    };

    if (!Number.isFinite(schedule.ampouleMg) || schedule.ampouleMg <= 0) return null;
    if (!Number.isFinite(schedule.dailyDoseMg) || schedule.dailyDoseMg <= 0) return null;
    if (!Number.isInteger(schedule.reminderHour) || schedule.reminderHour < 0 || schedule.reminderHour > 23) return null;
    if (!Number.isInteger(schedule.reminderMinute) || schedule.reminderMinute < 0 || schedule.reminderMinute > 59) return null;
    if (schedule.startDateIso.trim() !== '' && !isIsoDate(schedule.startDateIso)) return null;

    const validIntake = new Set();
    if (Array.isArray(root.intake)) {
      for (const d of root.intake) {
        if (isIsoDate(d)) validIntake.add(d);
      }
    }

    const validSkipped = new Set();
    if (Array.isArray(root.skipped)) {
      for (const d of root.skipped) {
        if (isIsoDate(d) && !validIntake.has(d)) validSkipped.add(d);
      }
    }

    const validAnchors = new Set();
    if (Array.isArray(root.ampouleStarts)) {
      for (const d of root.ampouleStarts) {
        if (isIsoDate(d)) validAnchors.add(d);
      }
    }

    const validDoses = {};
    if (root.doses && typeof root.doses === 'object' && !Array.isArray(root.doses)) {
      for (const [k, v] of Object.entries(root.doses)) {
        if (isIsoDate(k) && typeof v === 'number' && Number.isFinite(v) && v > 0) {
          validDoses[k] = v;
        }
      }
    }

    const validComments = {};
    if (root.comments && typeof root.comments === 'object' && !Array.isArray(root.comments)) {
      for (const [k, v] of Object.entries(root.comments)) {
        if (isIsoDate(k) && typeof v === 'string') {
          const trimmed = v.trim();
          if (trimmed) validComments[k] = trimmed;
        }
      }
    }

    const validSites = {};
    if (root.sites && typeof root.sites === 'object' && !Array.isArray(root.sites)) {
      for (const [k, v] of Object.entries(root.sites)) {
        if (isIsoDate(k) && InjectionSites.isValid(v)) {
          validSites[k] = v;
        }
      }
    }

    const validLang = typeof root.lang === 'string' && ALLOWED_LANGS.has(root.lang) ? root.lang : '';

    return {
      version,
      schedule,
      intake: validIntake,
      comments: validComments,
      lang: validLang,
      doses: validDoses,
      skipped: validSkipped,
      ampouleStarts: validAnchors,
      sites: validSites,
    };
  } catch {
    return null;
  }
}
