/**
 * RFC 5545 .ics daily reminder generator for iPhone Calendar (100% local, zero server).
 * Uses floating local time (DTSTART without Z) so the reminder stays at e.g. 19:00
 * across daylight saving time changes and travel.
 */

import { formatMg, isIsoDate, todayIso } from './domain.js';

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
 */
export function buildReminderIcs(schedule, lang = 'pl', appUrl = '', now = new Date()) {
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

  const doseStr = formatMg(schedule.dailyDoseMg, lang);
  const child = (schedule.childName || '').trim();
  const med = (schedule.medName || '').trim();

  const summary =
    lang === 'en'
      ? (child ? `${child} — Growth hormone (${doseStr} mg)` : `Growth hormone (${doseStr} mg)`)
      : (child ? `${child} — Hormon wzrostu (${doseStr} mg)` : `Hormon wzrostu (${doseStr} mg)`);

  const descLines =
    lang === 'en'
      ? [
          `Daily dose: ${doseStr} mg${med ? ` (${med})` : ''}.`,
          appUrl ? `Open app to mark dose & injection site: ${appUrl}` : 'Open Hormon Wzrostu Dawkowanie to mark dose.',
        ]
      : [
          `Dawka dzienna: ${doseStr} mg${med ? ` (${med})` : ''}.`,
          appUrl ? `Otwórz aplikację, aby odznaczyć podanie i miejsce wkłucia: ${appUrl}` : 'Otwórz Hormon Wzrostu Dawkowanie, aby odznaczyć podanie.',
        ];

  const alarmDesc =
    lang === 'en'
      ? `${child ? `${child}: ` : ''}Time for daily dose (${doseStr} mg)`
      : `${child ? `${child}: ` : ''}Czas na dzienną dawkę (${doseStr} mg)`;

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Hormon Wzrostu Dawkowanie//PWA 1.24//PL',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:hormon-wzrostu-daily-${pad2(hour)}${pad2(minute)}@hormonwzrostu.pl`,
    `DTSTAMP:${dtStamp}`,
    `DTSTART:${dtStart}`,
    `DTEND:${dtEnd}`,
    'RRULE:FREQ=DAILY',
    `SUMMARY:${icsEscape(summary)}`,
    `DESCRIPTION:${icsEscape(descLines.join('\n'))}`,
    ...(appUrl ? [`URL:${appUrl}`] : []),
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
