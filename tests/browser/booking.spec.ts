import { expect, test, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { ownerPassword } from '../../playwright.config'

async function signInOwner(owner: Page, app: string) {
  await owner.goto(`${app}/kiriyk/manage`)
  await owner.getByLabel('Пароль').fill(ownerPassword)
  await owner.getByRole('button', { name: 'Войти' }).click()
}

async function createMeetingType(
  owner: Page,
  title: string,
  durationMinutes: string,
  description?: string,
) {
  await owner.getByRole('button', { name: 'Создать тип встречи' }).click()
  await owner.getByLabel('Название').fill(title)
  if (description !== undefined) {
    await owner.getByLabel('Описание').fill(description)
  }
  await owner.getByLabel('Длительность').selectOption(durationMinutes)
  await owner.getByRole('button', { name: 'Сохранить' }).click()
  await expect(owner.getByRole('heading', { name: title })).toBeVisible()
}

function unfoldIcs(ics: string) {
  return ics.replace(/\r\n[ \t]/g, '')
}

function decodeIcsText(value: string) {
  return value.replace(/\\([\\,;nN])/g, (_, character: string) =>
    character === 'n' || character === 'N' ? '\n' : character,
  )
}

function toIcsUtc(date: Date) {
  return date
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}Z$/, 'Z')
}

async function selectMeetingType(guest: Page, title: string) {
  await guest
    .getByRole('group', { name: 'Тип встречи' })
    .getByRole('button', { name: title })
    .click()
}

async function enterContact(guest: Page, name: string, email: string) {
  await guest.getByRole('textbox', { name: 'Имя' }).fill(name)
  await guest.getByRole('textbox', { name: 'Email' }).fill(email)
}

async function submitBooking(guest: Page) {
  const [response] = await Promise.all([
    guest.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === '/api/bookings' &&
        response.request().method() === 'POST',
    ),
    guest.getByRole('button', { name: 'Подтвердить запись' }).click(),
  ])
  return response
}

test('гость подтверждает встречу и выбирает новое время после частичного пересечения', async ({
  page: owner,
  browser,
}) => {
  const app = `http://127.0.0.1:${process.env.OKOSHKO_TEST_PORT}`
  await signInOwner(owner, app)
  await owner.getByRole('button', { name: 'Настроить длительности' }).click()
  await owner.getByRole('button', { name: 'Добавить длительность' }).click()
  await owner.getByRole('spinbutton', { name: 'Длительность 5, мин' }).fill('720')
  await owner.getByRole('button', { name: 'Сохранить' }).click()
  await createMeetingType(owner, 'Длинная встреча', '60')
  await createMeetingType(owner, 'Короткая встреча', '30')
  await createMeetingType(owner, 'На весь день', '720')

  const guest = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  const otherGuest = await browser.newPage({ viewport: { width: 375, height: 812 } })

  try {
    await guest.goto(`${app}/kiriyk`)
    await expect(guest.getByRole('button', { name: 'Добавить в календарь' })).toHaveCount(0)
    const bookingStarts: string[] = []
    guest.on('request', (request) => {
      if (new URL(request.url()).pathname === '/api/bookings' && request.method() === 'POST') {
        bookingStarts.push((request.postDataJSON() as { startsAt: string }).startsAt)
      }
    })
    await selectMeetingType(guest, 'Длинная встреча')
    const days = guest.getByRole('button', { name: /есть свободное время/ })
    await expect(days).toHaveCount(14)
    const day = days.nth(1)
    const dayName = (await day.getAttribute('aria-label'))!
    await day.click()
    await selectMeetingType(guest, 'Короткая встреча')
    await expect(guest.getByRole('button', { name: dayName, pressed: true })).toBeVisible()
    await expect(guest.getByRole('button', { name: '19:30', exact: true })).toBeVisible()
    await guest.getByRole('button', { name: '15:00', exact: true }).click()
    await enterContact(guest, 'Первый Гость', 'first@example.com')
    await guest.getByRole('button', { name: 'Изменить время' }).click()
    const previousStart = guest.getByRole('button', {
      name: '15:00',
      exact: true,
      pressed: true,
    })
    await previousStart.click()
    await expect(guest.getByRole('textbox', { name: 'Имя' })).toHaveValue('Первый Гость')
    await expect(guest.getByRole('textbox', { name: 'Email' })).toHaveValue('first@example.com')
    await expect(guest.getByRole('button', { name: 'Добавить в календарь' })).toHaveCount(0)

    await otherGuest.goto(`${app}/kiriyk`)
    await selectMeetingType(otherGuest, 'Длинная встреча')
    await otherGuest.getByRole('button', { name: dayName, exact: true }).click()
    await otherGuest.getByRole('button', { name: '15:00', exact: true }).click()
    await enterContact(otherGuest, 'Второй Гость', 'second@example.com')

    expect((await submitBooking(guest)).status()).toBe(201)
    await expect(guest.getByRole('heading', { name: 'Вы записаны' })).toBeVisible()
    await expect(guest.getByRole('button', { name: 'Добавить в календарь' })).toBeVisible()
    expect(bookingStarts).toHaveLength(1)

    for (let downloadNumber = 0; downloadNumber < 2; downloadNumber += 1) {
      const [download] = await Promise.all([
        guest.waitForEvent('download'),
        guest.getByRole('button', { name: 'Добавить в календарь' }).click(),
      ])
      expect(download.suggestedFilename()).toMatch(/\.ics$/)
      const ics = await readFile(await download.path(), 'utf8')
      expect(ics.match(/^BEGIN:VEVENT$/gm)).toHaveLength(1)
      expect(ics).toContain('SUMMARY:Короткая встреча')
      expect(ics).not.toMatch(/^DESCRIPTION[:;]/m)

      const expectedStart = new Date(bookingStarts[0])
      const expectedEnd = new Date(expectedStart.getTime() + 30 * 60 * 1000)
      expect(
        new Intl.DateTimeFormat('en-GB', {
          timeZone: 'Europe/Moscow',
          hour: '2-digit',
          minute: '2-digit',
          hourCycle: 'h23',
        }).format(expectedStart),
      ).toBe('15:00')
      expect(expectedStart.toISOString()).toContain('T12:00:00')
      expect(expectedEnd.toISOString()).toContain('T12:30:00')
      expect(ics).toContain(`DTSTART:${toIcsUtc(expectedStart)}`)
      expect(ics).toContain(`DTEND:${toIcsUtc(expectedEnd)}`)
      expect(ics.match(/^END:VEVENT$/gm)).toHaveLength(1)
    }
    expect(bookingStarts).toHaveLength(1)

    const conflict = await submitBooking(otherGuest)
    expect(conflict.status()).toBe(409)
    expect(await conflict.json()).toEqual({ errors: [{ field: 'startsAt', code: 'slot_taken' }] })
    await expect(otherGuest.getByRole('alert')).toHaveText('Это время уже занято. Выберите другое')
    await expect(otherGuest.getByRole('heading', { name: 'Выберите дату и время' })).toBeFocused()

    const available = otherGuest.getByRole('button', { name: '15:30', exact: true })
    await expect(available).toBeVisible()
    await expect(otherGuest.getByRole('button', { name: '15:00', exact: true })).toHaveCount(0)
    await available.click()
    await expect(otherGuest.getByRole('textbox', { name: 'Имя' })).toHaveValue('Второй Гость')
    await expect(otherGuest.getByRole('textbox', { name: 'Email' })).toHaveValue(
      'second@example.com',
    )
    expect((await submitBooking(otherGuest)).status()).toBe(201)
    await expect(otherGuest.getByRole('heading', { name: 'Вы записаны' })).toBeVisible()

    await guest.reload()
    await guest.getByRole('button', { name: dayName, exact: true }).click()
    await selectMeetingType(guest, 'На весь день')
    await expect(guest.getByText('На эту дату нет свободного времени.')).toBeVisible()
    await guest.getByRole('button', { name: 'Следующий доступный день' }).click()
    await expect(guest.getByRole('button', { name: '08:00', exact: true })).toBeVisible()

    await owner.getByRole('button', { name: 'Предстоящие встречи' }).click()
    const bookings = owner.locator('.upcoming-bookings').getByRole('listitem')
    await expect(bookings).toHaveCount(2)
    await expect(bookings.nth(0)).toContainText('Короткая встреча')
    await expect(bookings.nth(0)).toContainText('first@example.com')
    await expect(bookings.nth(1)).toContainText('Длинная встреча')
    await expect(bookings.nth(1)).toContainText('second@example.com')
  } finally {
    await Promise.all([guest.close(), otherGuest.close()])
  }
})

test('гость скачивает .ics с описанием типа встречи', async ({ page: owner, browser }) => {
  const app = `http://127.0.0.1:${process.env.OKOSHKO_TEST_PORT}`
  const description =
    'Подготовка к встрече\nОбсудим планы, задачи; файлы\\пример и длинный список вопросов для следующей встречи'
  const escapedDescription =
    'Подготовка к встрече\\nОбсудим планы\\, задачи\\; файлы\\\\пример и длинный список вопросов для следующей встречи'

  await signInOwner(owner, app)
  await createMeetingType(owner, 'Встреча с описанием', '30', description)

  const guest = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  try {
    await guest.goto(`${app}/kiriyk`)
    const bookingStarts: string[] = []
    guest.on('request', (request) => {
      if (new URL(request.url()).pathname === '/api/bookings' && request.method() === 'POST') {
        bookingStarts.push((request.postDataJSON() as { startsAt: string }).startsAt)
      }
    })
    await selectMeetingType(guest, 'Встреча с описанием')
    const days = guest.getByRole('button', { name: /есть свободное время/ })
    await expect(days).toHaveCount(14)
    await days.nth(2).click()
    await guest.getByRole('button', { name: '10:00', exact: true }).click()
    await enterContact(guest, 'Третий Гость', 'third@example.com')

    expect((await submitBooking(guest)).status()).toBe(201)
    await expect(guest.getByRole('heading', { name: 'Вы записаны' })).toBeVisible()
    expect(bookingStarts).toHaveLength(1)

    const expectedStart = new Date(bookingStarts[0])
    const expectedEnd = new Date(expectedStart.getTime() + 30 * 60 * 1000)

    for (let downloadNumber = 0; downloadNumber < 2; downloadNumber += 1) {
      const [download] = await Promise.all([
        guest.waitForEvent('download'),
        guest.getByRole('button', { name: 'Добавить в календарь' }).click(),
      ])
      expect(download.suggestedFilename()).toMatch(/\.ics$/)
      const ics = await readFile(await download.path(), 'utf8')
      expect(ics).toContain('SUMMARY:Встреча с описанием')
      expect(ics).toContain(`DTSTART:${toIcsUtc(expectedStart)}`)
      expect(ics).toContain(`DTEND:${toIcsUtc(expectedEnd)}`)
      const unfolded = unfoldIcs(ics)
      expect(unfolded.match(/^BEGIN:VEVENT$/gm)).toHaveLength(1)
      const descriptions = unfolded.split('\r\n').filter((line) => line.startsWith('DESCRIPTION:'))
      expect(descriptions).toHaveLength(1)
      expect(ics).toContain('\r\n ')
      const physicalLines = ics.split('\r\n')
      const descriptionStart = physicalLines.findIndex((line) => line.startsWith('DESCRIPTION:'))
      expect(descriptionStart).toBeGreaterThanOrEqual(0)
      const descriptionLines = [physicalLines[descriptionStart]]
      for (let lineIndex = descriptionStart + 1; lineIndex < physicalLines.length; lineIndex += 1) {
        if (!/^[ \t]/.test(physicalLines[lineIndex])) break
        descriptionLines.push(physicalLines[lineIndex])
      }
      expect(descriptionLines.length).toBeGreaterThan(1)
      for (const line of descriptionLines) {
        expect(Buffer.byteLength(line, 'utf8')).toBeLessThanOrEqual(75)
      }
      expect(descriptions[0]).toBe(`DESCRIPTION:${escapedDescription}`)
      expect(decodeIcsText(descriptions[0].slice('DESCRIPTION:'.length))).toBe(description)
      expect(bookingStarts).toHaveLength(1)
    }
  } finally {
    await guest.close()
  }
})

test('гость скачивает .ics без DESCRIPTION для описания из пробелов', async ({
  page: owner,
  browser,
}) => {
  const app = `http://127.0.0.1:${process.env.OKOSHKO_TEST_PORT}`
  await signInOwner(owner, app)
  await createMeetingType(owner, 'Встреча с пробелами', '30', '   ')

  const guest = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  try {
    await guest.goto(`${app}/kiriyk`)
    await selectMeetingType(guest, 'Встреча с пробелами')
    const days = guest.getByRole('button', { name: /есть свободное время/ })
    await expect(days).toHaveCount(14)
    await days.nth(2).click()
    await guest.getByRole('button', { name: '11:00', exact: true }).click()
    await enterContact(guest, 'Четвёртый Гость', 'fourth@example.com')

    expect((await submitBooking(guest)).status()).toBe(201)
    await expect(guest.getByRole('heading', { name: 'Вы записаны' })).toBeVisible()

    const [download] = await Promise.all([
      guest.waitForEvent('download'),
      guest.getByRole('button', { name: 'Добавить в календарь' }).click(),
    ])
    const ics = await readFile(await download.path(), 'utf8')
    expect(ics.match(/^BEGIN:VEVENT$/gm)).toHaveLength(1)
    expect(ics).toContain('SUMMARY:Встреча с пробелами')
    expect(ics).not.toMatch(/^DESCRIPTION(?:[;:]|$)/m)
  } finally {
    await guest.close()
  }
})
