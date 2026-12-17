/**
 * RFC 5545 .ics daily reminder generator for iPhone Calendar (100% local, zero server).
 * Uses floating local time (DTSTART without Z) so the reminder stays at e.g. 19:00
 * across daylight saving time changes and travel.
 */

import { isIsoDate, todayIso } from './domain.js?v=1.25.1';

/**
 * UID built from the hour and the title. iOS Calendar opens an .ics whose UID it already
 * knows as the stored event (with "Delete Event", no "Add") and does not update it, so a
 * fixed UID made "add again" after a time change show the old reminder (seen on iOS 27).
 * Same settings give the same UID (no duplicate); a new hour or name gives a new event,
 * and the app asks the parent to delete the old one.
 */
export function reminderUid(hour, minute, summary) {
  let h = 0x811c9dc5; // FNV-1a, 32 bit
  for (const ch of String(summary)) {
    h ^= ch.codePointAt(0);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return `hormon-wzrostu-${pad2(hour)}${pad2(minute)}-${h.toString(16).padStart(8, '0')}@hormon.tomaszkwietniewski.pl`;
}

function icsEscape(text) {
  return String(text ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

function pad2(n) {
  return String(n).padStart(2, '0');
}

function formatUtcStamp(date = new Date()) {
  return (
    date.getUTCFullYear() +
    pad2(date.getUTCMonth() + 1) +
    pad2(date.getUTCDate()) +
    'T' +
    pad2(date.getUTCHours()) +
    pad2(date.getUTCMinutes()) +
    pad2(date.getUTCSeconds()) +
    'Z'
  );
}

/**
 * Generates an .ics string with a daily recurring event and 0-minute display alarm.
 * The text contains no dose and no link (see comments below).
 */
export function buildReminderIcs(schedule, lang = 'pl', now = new Date()) {
  const startDate = isIsoDate(schedule.startDateIso) ? schedule.startDateIso : todayIso(now);
  const today = todayIso(now);
  const effectiveStart = startDate > today ? startDate : today;
  const dateCompact = effectiveStart.replace(/-/g, '');

  const hour = Number.isInteger(schedule.reminderHour) ? schedule.reminderHour : 19;
  const minute = Number.isInteger(schedule.reminderMinute) ? schedule.reminderMinute : 0;
  const endTotalMin = hour * 60 + minute + 10;
  const endHour = Math.floor(endTotalMin / 60) % 24;
  const endMinute = endTotalMin % 60;

  const dtStart = `${dateCompact}T${pad2(hour)}${pad2(minute)}00`;
  const dtEnd = `${dateCompact}T${pad2(endHour)}${pad2(endMinute)}00`;
  const dtStamp = formatUtcStamp(now);

  const child = (schedule.childName || '').trim();

  // The dose is intentionally NOT written into the calendar entry: the doctor can change it
  // and the calendar would keep showing the old value. The app shows the current dose.
  const summary =
    lang === 'en'
      ? (child ? `${child}: growth hormone` : 'Growth hormone')
      : (child ? `${child}: hormon wzrostu` : 'Hormon wzrostu');

  // No URL on purpose: on iPhone a link from Calendar always opens Safari, which keeps its
  // data apart from the Home Screen app, so the parent would land in an empty copy.
  const descLines =
    lang === 'en'
      ? [
          'Time for the daily growth hormone dose.',
          'Open the Hormon Wzrostu app from your Home Screen to mark the dose and injection site.',
        ]
      : [
          'Czas na dzienną dawkę hormonu wzrostu.',
          'Otwórz aplikację Hormon Wzrostu z ekranu głównego i oznacz podanie oraz miejsce wkłucia.',
        ];

  const alarmDesc =
    lang === 'en'
      ? `${child ? `${child}: ` : ''}time for the daily dose`
      : `${child ? `${child}: ` : ''}czas na dzienną dawkę`;

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Hormon Wzrostu Dawkowanie//PWA//PL',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${reminderUid(hour, minute, summary)}`,
    `DTSTAMP:${dtStamp}`,
    `DTSTART:${dtStart}`,
    `DTEND:${dtEnd}`,
    'RRULE:FREQ=DAILY',
    `SUMMARY:${icsEscape(summary)}`,
    `DESCRIPTION:${icsEscape(descLines.join('\n'))}`,
    'BEGIN:VALARM',
    'TRIGGER:PT0M',
    'ACTION:DISPLAY',
    `DESCRIPTION:${icsEscape(alarmDesc)}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ];

  return lines.join('\r\n') + '\r\n';
}
