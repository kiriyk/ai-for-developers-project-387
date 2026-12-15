import type { MeetingType } from './api/generated'

export type ConfirmedBooking = { meeting: MeetingType; startsAt: string }

function escapeText(value: string) {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/([,;])/g, '\\$1')
}

function foldLine(value: string) {
  let folded = ''
  let lineBytes = 0
  for (const character of value) {
    const characterBytes = new TextEncoder().encode(character).length
    if (lineBytes + characterBytes > 75) {
      folded += '\r\n '
      lineBytes = 1
    }
    folded += character
    lineBytes += characterBytes
  }
  return folded
}

function formatUtc(date: Date) {
  return date
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}Z$/, 'Z')
}

function fileName(title: string) {
  return `${title.replace(/[\\/:*?"<>|]/g, '_').trim() || 'meeting'}.ics`
}

export function downloadCalendarEvent({ meeting, startsAt }: ConfirmedBooking) {
  const start = new Date(startsAt)
  const end = new Date(start.getTime() + meeting.durationMinutes * 60_000)
  const description = meeting.description?.trim()
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Okoshko//Calendar Event//RU',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${meeting.id}-${start.getTime()}@okoshko`,
    `DTSTAMP:${formatUtc(new Date())}`,
    `DTSTART:${formatUtc(start)}`,
    `DTEND:${formatUtc(end)}`,
    `SUMMARY:${escapeText(meeting.title)}`,
    ...(description ? [`DESCRIPTION:${escapeText(description)}`] : []),
    'END:VEVENT',
    'END:VCALENDAR',
  ]
  const content = `${lines.map(foldLine).join('\r\n')}\r\n`
  const blob = new Blob([content], { type: 'text/calendar;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName(meeting.title)
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 0)
}
