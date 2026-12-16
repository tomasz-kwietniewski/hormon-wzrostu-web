/**
 * RFC 5545 .ics daily reminder generator for iPhone Calendar (100% local, zero server).
 * Uses floating local time (DTSTART without Z) so the reminder stays at e.g. 19:00
 * across daylight saving time changes and travel.
 */

import { isIsoDate, todayIso } from './domain.js?v=1.24.1';

/** Fixed UID: one reminder per app; changing the hour must replace it, not add a second one. */
export const REMINDER_UID = 'hormon-wzrostu-przypomnienie@hormon.tomaszkwietniewski.pl';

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
    `UID:${REMINDER_UID}`,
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
