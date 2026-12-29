import { test, expect, type Page, type Locator } from '@playwright/test'
import { readFile } from 'node:fs/promises'
const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
async function center(l: Locator) {
  const r = await l.boundingBox()
  return { x: r!.x + r!.width / 2, y: r!.y + r!.height / 2 }
}
async function drag(page: Page, l: Locator, x: number, y: number) {
  const pos = await center(l)
  await page.mouse.move(pos.x, pos.y)
  await page.mouse.down()
  await page.mouse.move(pos.x + x, pos.y + y, { steps: 10 })
  await page.mouse.up()
  await page.waitForTimeout(500)
}
test.beforeEach(async ({ page }) => {
  page.on('pageerror', (e) => {
    throw e
  })
  await page.route('https://fonts.googleapis.com/**', (r) => r.abort())
  await page.goto('/')
  await expect(page.locator('.poster')).toHaveCount(4)
})
test('доски и зеркала, переименование и удаление', async ({ page: p }) => {
  await p.locator('.board-name').click()
  await button(p, 'Создать зеркало').click()
  await expect(p.locator('.number.mirror')).toHaveText('1.1')
  await p.locator('.number.mirror').click()
  await button(p, 'Переименовать').click()
  await p.getByPlaceholder(/Хорроры/).fill('Ретро')
  await button(p, 'Сохранить').click()
  await p.locator('.poster').first().click()
  await p.waitForTimeout(650)
  await p.locator('.back:not([inert]) .film-title').fill('Дубликат')
  await button(p, '1').click()
  await expect(p.locator('.film-title').first()).toHaveValue('Интерстеллар')
  await button(p, '1.1').click()
  await expect(p.locator('.film-title').first()).toHaveValue('Дубликат')
  await p.locator('.board-name').click()
  await button(p, 'Сделать основной доской').click()
  await expect(button(p, '2')).toBeVisible()
  await p.locator('.board-name').click()
  await button(p, 'Удалить доску').click()
  await p.getByRole('dialog').getByText('Удалить', { exact: true }).click()
  await button(p, 'Создать доску').click()
  await p.getByPlaceholder(/Хорроры/).fill('Пустая')
  await button(p, 'Создать').click()
  await expect(p.locator('.poster')).toHaveCount(0)
  await expect(p.locator('.app')).toHaveAttribute('data-saved', 'true')
  await p.reload()
  await expect(p.locator('.board-name')).toHaveText('Пустая')
})
test('перемещение, все сетки, булавки и нити', async ({ page: p }) => {
  const card = p.locator('.poster').first(),
    pos = await center(card)
  await drag(p, card, 30, 44)
  const path = p.locator('.wire path').first()
  await expect(p.locator('.front').first()).not.toHaveAttribute('inert', '')
  expect((await center(card)).x - pos.x).toBeCloseTo(30, 0)
  const moved = await path.getAttribute('d')
  for (const name of ['Ровная сетка', 'Сдвиг по горизонтали', 'Сдвиг по вертикали', 'Хаос']) {
    await p.locator('.layout-btn').click()
    await p.locator('.layout .popup').getByText(name).click()
    await p.waitForTimeout(750)
  }
  expect((await center(card)).y - pos.y).toBeCloseTo(44, 0)
  expect(await path.getAttribute('d')).toBe(moved)
  await button(p, 'Прикрепить булавку').click()
  await button(p, 'Синий').click()
  await p.locator('.poster').nth(2).click()
  await p.locator('.poster').nth(3).click()
  await expect(p.locator('[data-pin]')).toHaveCount(4)
  await button(p, 'Протянуть нить').click()
  await button(p, 'Зелёный').click()
  const pt = await center(p.locator('[data-pin]').nth(2)),
    dest = await center(p.locator('[data-pin]').nth(3))
  await drag(p, p.locator('[data-pin]').nth(2), dest.x - pt.x, dest.y - pt.y)
  await expect(p.locator('.wire')).toHaveCount(2)
  const spot = await onPath(p.locator('.wire .hit').last(), 0.5)
  await p.mouse.move(spot.x, spot.y)
  await p.locator('.wire .snip').last().click()
  await expect(p.locator('.wire')).toHaveCount(1)
  await expect(p.locator('.app')).toHaveAttribute('data-saved', 'true')
  await p.reload()
  await expect(p.locator('[data-pin]')).toHaveCount(4)
})
test('трекер, оборот и вишлист', async ({ page: p }) => {
  const card = p.locator('.poster').first()
  await card.click()
  await p.waitForTimeout(700)
  await expect(p.locator('.wire')).toHaveCount(0)
  const back = p.locator('.back:not([inert])')
  await back.locator('.film-title').fill('Интерстеллар 2')
  await back.getByLabel('Дата первого просмотра').fill('2026-03-10')
  await back.getByLabel('Увеличить').click()
  await back.locator('.editor').fill('Что за фильм!')
  await back.getByText('В вишлист').click()
  await expect(p.locator('.poster')).toHaveCount(3)
  await button(p, 'Вишлист · 3').click()
  await button(p, 'Повесить на стену').click()
  await expect(p.locator('.tape')).toHaveCount(0)
  await expect(p.locator('.poster')).toHaveCount(4)
  await expect(p.locator('.app')).toHaveAttribute('data-saved', 'true')
  await p.reload()
  await expect(p.locator('.film-title').last()).toHaveValue('Интерстеллар 2')
  await expect(p.locator('.poster .editor').last()).toHaveText('Что за фильм!')
})
test('стикер и форматирование фрагмента', async ({ page: p }) => {
  await button(p, 'Добавить стикер').click()
  await button(p, 'Мятный').click()
  const area = p.locator('.sticky .editor').last()
  await p.waitForTimeout(650)
  await area.fill('Мой фильм')
  await area.press('End')
  await p.keyboard.down('Shift')
  for (let i = 0; i < 5; i++) await p.keyboard.press('ArrowLeft')
  await p.keyboard.up('Shift')
  await button(p, 'Жирный').click()
  await p.getByLabel('Размер в пунктах').selectOption('24')
  await p.getByLabel('Шрифт').selectOption('PT Mono')
  await p.locator('.brand').click()
  await expect(p.locator('.app')).toHaveAttribute('data-saved', 'true')
  await p.reload()
  await expect(area).toHaveText('Мой фильм')
  const html = await area.innerHTML()
  expect(html).toContain('24pt')
  expect(html).toContain('PT Mono')
  expect(html).toContain('<b>')
  expect(html).toMatch(/^Мой /)
})
test('локальное изображение, уменьшение и JSON', async ({ page: p }) => {
  await button(p, 'Добавить фильм').click()
  await p.getByLabel('Загрузить постер').setInputFiles('public/icon-512.png')
  await p.getByPlaceholder(/Например/).fill('Аватар')
  await button(p, 'Добавить').click()
  await expect(p.locator('.poster')).toHaveCount(5)
  await button(p, 'Настройки').click()
  await button(p, 'Обои 80-х').click()
  await button(p, 'Данные').click()
  const event = p.waitForEvent('download')
  await button(p, 'Экспорт всего в .json').click()
  const path = await (await event).path()
  const json = JSON.parse(await readFile(path, 'utf8'))
  expect(json.images[json.boards[0].posters.at(-1).image]).toMatch(/^data:image\/webp/)
  json.boards[0].name = 'Импорт'
  json.boards[0].notes[0].html = '<img src=x onerror=alert()>Текст'
  await p.locator('input[type=file]').setInputFiles({
    name: 'backup.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(json)),
  })
  await button(p, 'Восстановить').click()
  await expect(p.locator('.app')).toHaveAttribute('data-saved', 'true')
  await p.reload()
  await expect(p.locator('.board-name')).toHaveText('Импорт')
  await expect(p.locator('.sheet .editor')).toHaveText('Текст')
  await expect(p.locator('.sheet img')).toHaveCount(0)
})
test('сенсорный экран', async ({ browser }, info) => {
  const p = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  })
  await p.route('https://fonts.googleapis.com/**', (r) => r.abort())
  await p.goto('/')
  const card = p.locator('.poster').first()
  await p.evaluate(() => document.fonts.ready)
  await p.screenshot({ path: info.outputPath('mobile.png') })
  const finger = await p.context().newCDPSession(p)
  const start = await center(card)
  await finger.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [start] })
  for (let i = 1; i <= 8; i++)
    await finger.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x: start.x + 2 * i, y: start.y + 3 * i }],
    })
  await finger.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await p.waitForTimeout(300)
  expect((await center(card)).x - start.x).toBeCloseTo(16, 0)
  await card.tap()
  await p.waitForTimeout(600)
  await p.locator('.back:not([inert]) .film-title').fill('Тест')
  await p.locator('.back:not([inert])').getByTitle('Вернуть постер').tap()
  await p.waitForTimeout(600)
  await button(p, 'Прикрепить булавку').tap()
  await button(p, 'Жёлтый').tap()
  await card.tap()
  await expect(p.locator('[data-pin]')).toHaveCount(3)
  await button(p, 'Протянуть нить').tap()
  await button(p, 'Белый').tap()
  await p.locator('[data-pin]').first().tap()
  await p.locator('[data-pin]').nth(1).tap()
  await expect(p.locator('.wire')).toHaveCount(2)
  await p.close()
})
test('PWA открывает коллекцию без сети', async ({ page: p, context }) => {
  await p.evaluate(async () => {
    await navigator.serviceWorker.ready
  })
  await expect(p.locator('.app')).toHaveAttribute('data-saved', 'true')
  await context.setOffline(true)
  await p.reload({ waitUntil: 'domcontentloaded' })
  await expect(p.locator('.poster')).toHaveCount(4)
  await expect(p.locator('.sheet .editor')).toContainText('выходных!')
  expect(
    await p
      .locator('.poster img')
      .first()
      .evaluate(async (el: HTMLImageElement) => {
        await el.decode()
        return el.naturalWidth
      }),
  ).toBe(512)
})
test('импорт по ссылке, сжатие до 600 px и удаление', async ({ page: p }) => {
  await p.route('https://images.example.org/test.svg', (route) =>
    route.fulfill({
      headers: { 'Access-Control-Allow-Origin': '*' },
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="1500"><rect width="100%" height="100%" fill="blue"/></svg>',
    }),
  )
  await button(p, 'Добавить фильм').click()
  await button(p, 'По ссылке').click()
  await p.getByPlaceholder('https://…').fill('https://images.example.org/test.svg')
  await p.getByPlaceholder(/Например/).fill('Из сети')
  await button(p, 'Добавить').click()
  const img = p.locator('.poster img').last()
  await expect(img).toHaveAttribute('alt', 'Из сети')
  expect(
    await img.evaluate(async (el: HTMLImageElement) => {
      await el.decode()
      return [el.naturalWidth, el.naturalHeight]
    }),
  ).toEqual([600, 900])
  await img.locator('..').click()
  await p.locator('.back:not([inert])').getByTitle('Удалить').click()
  await p.getByRole('dialog').getByText('Удалить', { exact: true }).click()
  await expect(p.locator('.poster')).toHaveCount(4)
})
test('снимки рабочей стены', async ({ page }, info) => {
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({ path: info.outputPath('desktop.png') })
})
test('параметры оборота и повреждённая копия', async ({ page: p }) => {
  await button(p, 'Настройки').click()
  await button(p, 'Оборот').click()
  await p.getByLabel('Бумага').selectOption('night')
  await p.getByLabel('Формат оценки').selectOption('stamp')
  await p.getByLabel('Дата пересмотра', { exact: true }).check()
  await button(p, 'Данные').click()
  await p.locator('input[type=file]').setInputFiles({
    name: 'invalid.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{"version":1,"boards":[]}'),
  })
  await expect(p.getByRole('alert')).toContainText('повреждён')
  await button(p, 'Закрыть').click()
  await p.locator('.poster').first().click()
  const back = p.locator('.back.night:not([inert])')
  await expect(back.locator('input[type=date]')).toHaveCount(2)
  await back.getByLabel('Снизить оценку').click()
  await expect(back.locator('.stamp strong')).toHaveText('9 / 10')
  await button(p, 'Отменить').click()
  await expect(back.locator('.stamp strong')).toHaveText('10 / 10')
  await button(p, 'Повторить').click()
  await expect(back.locator('.stamp strong')).toHaveText('9 / 10')
})
test('цвет и снятие булавки, перенос стикера', async ({ page: p }) => {
  await p.locator('[data-pin]').first().click()
  await button(p, 'Белый').click()
  await expect(p.locator('[data-pin]').first()).toHaveCSS('color', 'rgb(250, 247, 237)')
  await p.locator('[data-pin]').first().click()
  await button(p, 'Снять булавку').click()
  await expect(p.locator('.wire')).toHaveCount(0)
  const sticky = p.locator('.sticky')
  const before = await center(sticky)
  await drag(p, p.locator('.note-top'), 38, -32)
  expect((await center(sticky)).x - before.x).toBeCloseTo(38, 0)
})
async function onPath(path: Locator, t: number) {
  return path.evaluate((el: SVGPathElement, t) => {
    const { x, y } = el.getPointAtLength(el.getTotalLength() * t).matrixTransform(el.getScreenCTM()!)
    return { x, y }
  }, t)
}
test('цвет и натяжение готовой нити', async ({ page: p }) => {
  const hit = p.locator('.wire .hit').first()
  const click = async () => {
    const pt = await onPath(hit, 0.45)
    await p.mouse.click(pt.x, pt.y)
  }
  await click()
  const dialog = p.locator('.wire-menu')
  await expect(dialog).toBeVisible()
  await dialog.getByTitle('Синий').click()
  await dialog.getByLabel('Провисание').selectOption('straight')
  await expect(hit).toHaveAttribute('d', / L /)
  await expect(p.locator('.wire path').nth(2)).toHaveAttribute('stroke', '#3186fb')
  await expect(p.locator('.app')).toHaveAttribute('data-saved', 'true')
  await p.reload()
  await expect(hit).toHaveAttribute('d', / L /)
  await button(p, 'Настройки').click()
  await p.getByLabel('Провисание').selectOption('deep')
  await button(p, 'Применить ко всем нитям').click()
  await expect(hit).toHaveAttribute('d', / Q /)
})
test('далёкая область, отрицательные координаты, возврат и масштаб у курсора', async ({ page: p }) => {
  const first = p.locator('.poster').first()
  const initial = await center(first)
  await p.mouse.move(initial.x, initial.y)
  await p.keyboard.down('Control')
  await p.mouse.wheel(0, -60)
  await p.keyboard.up('Control')
  await expect(p.locator('.percent')).not.toHaveText('100%')
  expect((await center(first)).x).toBeCloseTo(initial.x, 0)
  await p.locator('.percent').click()
  await p.mouse.move(600, 280)
  await p.mouse.wheel(-6400, -3800)
  await expect.poll(async () => (await center(first)).x).toBeGreaterThan(6000)
  await button(p, 'Добавить стикер').click()
  await button(p, 'Мятный').click()
  const note = p.locator('.sticky').last()
  await p.waitForTimeout(700)
  await expect(note).toBeInViewport()
  await p.reload()
  await expect(p.locator('.sticky')).toHaveCount(2)
  await expect(note).toBeInViewport()
  await button(p, 'Вместить на экран').click()
  await expect(first).toBeInViewport()
  await expect(note).toBeInViewport()
})
test('автопрокрутка у края и жест двумя пальцами', async ({ browser }) => {
  const p = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  })
  await p.route('https://fonts.googleapis.com/**', (r) => r.abort())
  await p.goto('/')
  const card = p.locator('.poster').first()
  await card.waitFor()
  const cd = await p.context().newCDPSession(p)
  const start = await center(card)
  await cd.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [start] })
  await cd.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 6, y: start.y }] })
  await p.waitForTimeout(550)
  await cd.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await p.locator('.percent').tap()
  expect((await center(card)).x).toBeLessThan(-80)
  const mid = { x: 170, y: 305 }
  const pair = (d: number) => [
    { x: mid.x - d, y: mid.y, id: 1 },
    { x: mid.x + d, y: mid.y, id: 2 },
  ]
  await cd.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pair(48) })
  await cd.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pair(96) })
  await cd.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await expect(p.locator('.percent')).toHaveText('200%')
  await expect(p.locator('.back:not([inert])')).toHaveCount(0)
  await p.close()
})
test('свои фоны, зеркало, перенос и совместимость со старой копией', async ({ page: p }, info) => {
  await button(p, 'Настройки').click()
  await p.getByLabel('Загрузить свой фон').setInputFiles('src/walls/cork.webp')
  await expect(p.locator('main.custom-wall.cover')).toHaveCount(1)
  await button(p, 'Повторять').click()
  await p.getByLabel('Затемнение').fill('40')
  await expect(p.locator('main.custom-wall.tile')).toHaveCount(1)
  await p.screenshot({ path: info.outputPath('custom.png') })
  await button(p, 'Данные').click()
  const download = p.waitForEvent('download')
  await button(p, 'Экспорт всего в .json').click()
  const file = await (await download).path()
  const json = JSON.parse(await readFile(file, 'utf8'))
  const b = json.boards[0]
  expect(json.images[b.background]).toMatch(/^data:image\/webp/)
  await button(p, 'Закрыть').click()
  await p.locator('.board-name').click()
  await button(p, 'Создать зеркало').click()
  await button(p, 'Настройки').click()
  await p.getByTitle('Удалить свой фон').click()
  await button(p, 'Закрыть').click()
  await button(p, '1').click()
  await expect(p.locator('main.custom-wall.tile')).toHaveCount(1)
  await expect(p.locator('.app')).toHaveAttribute('data-saved', 'true')
  await p.reload()
  await expect(p.locator('main.custom-wall.tile')).toHaveCount(1)
  await button(p, 'Настройки').click()
  await button(p, 'Данные').click()
  delete json.images[b.background]
  delete json.theme
  for (const k of [
    'background',
    'backgrounds',
    'backgroundMode',
    'shade',
    'sag',
    'tiltMode',
    'gridColumns',
  ])
    delete b[k]
  await p.locator('input[accept*="json"]').setInputFiles({
    name: 'old.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(json)),
  })
  await button(p, 'Восстановить').click()
  await expect(p.locator('main.loft')).toHaveCount(1)
  await expect(p.locator('.wire .hit')).toHaveAttribute('d', / Q /)
  await button(p, 'Настройки').click()
  await button(p, 'Данные').click()
  await p.locator('input[accept*="json"]').setInputFiles(file)
  await button(p, 'Восстановить').click()
  await expect(p.locator('main.custom-wall.tile')).toHaveCount(1)
})
test('фактуры и перемещение стены', async ({ page: p }, info) => {
  await button(p, 'Настройки').click()
  await p.waitForTimeout(300)
  await p.screenshot({ path: info.outputPath('settings.png') })
  for (const k of ['brick', 'retro', 'cork', 'loft']) {
    await p.locator('.sample .' + k).click()
    await button(p, 'Закрыть').click()
    await p.mouse.move(800, 490)
    await p.mouse.wheel(370, 420)
    await p.waitForTimeout(250)
    await p.screenshot({ path: info.outputPath(k + '.png') })
    await button(p, 'Настройки').click()
  }
})

test('тема интерфейса сохраняется отдельно от стены', async ({ page: p }, info) => {
  const wall = await p.locator('main').getAttribute('class')
  await button(p, 'Настройки').click()
  await button(p, 'Светлая').click()
  await expect(p.locator('html')).toHaveAttribute('data-theme', 'light')
  await expect(button(p, 'Тёмная')).toHaveCSS('color', 'rgb(39, 37, 34)')
  await p.screenshot({ path: info.outputPath('light-settings.png') })
  await p.keyboard.press('Escape')
  await expect(p.locator('.app')).toHaveAttribute('data-saved', 'true')
  await p.reload()
  await expect(p.locator('html')).toHaveAttribute('data-theme', 'light')
  await expect(p.locator('main')).toHaveAttribute('class', wall!)
  await p.evaluate(() => document.fonts.ready)
  await p.screenshot({ path: info.outputPath('light.png') })
  await button(p, 'Настройки').click()
  await button(p, 'Тёмная').click()
  await expect(p.locator('html')).toHaveAttribute('data-theme', 'dark')
})
async function chooseLayout(p: Page, name: string) {
  await p.locator('.layout-btn').click()
  await p.locator('.layout .popup').getByText(name, { exact: true }).click()
  await p.waitForTimeout(720)
}
async function setLayoutOption(p: Page, value: string) {
  await p.locator('.layout-btn').click()
  await p.locator('.layout select').selectOption(value)
  await p.waitForTimeout(720)
}
async function angleOf(card: Locator) {
  return card.evaluate((el) => {
    const m = new DOMMatrix(getComputedStyle(el).transform)
    return Math.round((Math.atan2(m.b, m.a) * 180) / Math.PI)
  })
}
test('ручной поворот и восстановление разных наклонов', async ({ page: p }, info) => {
  const card = p.locator('.poster').first()
  const original = await angleOf(card)
  const wire = p.locator('.wire path').first()
  const old = await wire.getAttribute('d')
  await setLayoutOption(p, 'manual')
  const handle = button(p, 'Повернуть · Интерстеллар')
  const start = await center(handle),
    c = await center(card)
  await drag(p, handle, c.x + 225 - start.x, c.y - start.y)
  expect(await angleOf(card)).toBe(90)
  expect(await wire.getAttribute('d')).not.toBe(old)
  await p.screenshot({ path: info.outputPath('manual.png') })
  await expect(p.locator('.app')).toHaveAttribute('data-saved', 'true')
  await p.reload()
  await expect(handle).toBeVisible()
  expect(await angleOf(card)).toBe(90)
  await setLayoutOption(p, 'straight')
  for (const item of await p.locator('.poster').all()) expect(await angleOf(item)).toBe(0)
  await setLayoutOption(p, 'random')
  expect(await angleOf(card)).toBe(original)
  await setLayoutOption(p, 'manual')
  expect(await angleOf(card)).toBe(90)
  await handle.click()
  await expect.poll(() => angleOf(card)).toBe(0)
})

test('колонки и перестановка во всех сетках не меняют хаос', async ({ page: p }, info) => {
  await p.setViewportSize({ width: 760, height: 910 })
  await p.waitForTimeout(500)
  const first = p.locator('.poster[aria-label="Интерстеллар"]')
  const origin = await center(first)
  const cards = p.locator('.poster')
  for (const name of ['Сдвиг по горизонтали', 'Сдвиг по вертикали', 'Ровная сетка']) {
    await chooseLayout(p, name)
    const a = await center(cards.first()),
      b = await center(cards.nth(1)),
      c = await center(cards.nth(2))
    expect(b.x - a.x).toBeGreaterThan(200)
    expect(c.y - a.y).toBeGreaterThan(320)
    if (name === 'Сдвиг по вертикали') {
      expect(b.y - a.y).toBeGreaterThan(160)
      await p.screenshot({ path: info.outputPath('columns.png') })
    }
    if (name === 'Сдвиг по горизонтали') expect(c.x - a.x).toBeGreaterThan(100)
    const title = await cards.first().getAttribute('aria-label')
    await drag(p, cards.first(), b.x - a.x, b.y - a.y)
    await expect(cards.nth(1)).toHaveAttribute('aria-label', title!)
    expect((await center(cards.nth(1))).x).toBeCloseTo(b.x, 0)
    expect((await center(cards.first())).y).toBeCloseTo(a.y, 0)
    await expect(p.locator('.grid-target')).toHaveCount(0)
    await expect(p.locator('.wire')).toHaveCount(1)
  }
  await button(p, 'Отменить').click()
  await expect(cards.first()).toHaveAttribute('aria-label', 'Интерстеллар')
  await setLayoutOption(p, '3')
  expect((await center(cards.nth(2))).y).toBeCloseTo((await center(cards.first())).y, 0)
  await drag(p, cards.first(), (await center(cards.nth(2))).x - (await center(cards.first())).x, 0)
  await expect(cards.nth(2)).toHaveAttribute('aria-label', 'Интерстеллар')
  await expect(p.locator('.app')).toHaveAttribute('data-saved', 'true')
  await p.reload()
  await expect(cards.nth(2)).toHaveAttribute('aria-label', 'Интерстеллар')
  expect((await center(cards.nth(2))).y).toBeCloseTo((await center(cards.first())).y, 0)
  await chooseLayout(p, 'Хаос')
  expect((await center(first)).x).toBeCloseTo(origin.x, 0)
  expect((await center(first)).y).toBeCloseTo(origin.y, 0)
})

test('перестановка пальцем на узкой стене', async ({ browser }, info) => {
  const p = await browser.newPage({
    viewport: { width: 442, height: 784 },
    hasTouch: true,
    isMobile: true,
  })
  await p.route('https://fonts.googleapis.com/**', (r) => r.abort())
  await p.goto('/')
  await chooseLayout(p, 'Сдвиг по вертикали')
  const cards = p.locator('.poster')
  const a = await center(cards.first()),
    b = await center(cards.nth(1))
  expect(b.x - a.x).toBeGreaterThan(180)
  await p.screenshot({ path: info.outputPath('mobile-grid.png') })
  const cd = await p.context().newCDPSession(p)
  await cd.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [a] })
  for (let i = 1; i <= 8; i++)
    await cd.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x: a.x + ((b.x - a.x) * i) / 8, y: a.y + ((b.y - a.y) * i) / 8 }],
    })
  await expect(p.locator('.grid-target')).toBeVisible()
  await cd.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await expect(cards.nth(1)).toHaveAttribute('aria-label', 'Интерстеллар')
  await expect(p.locator('.back:not([inert])')).toHaveCount(0)
  await p.close()
})

test('поворот пальцем и выравнивание касанием', async ({ browser }) => {
  const p = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  })
  await p.route('https://fonts.googleapis.com/**', (r) => r.abort())
  await p.goto('/')
  await setLayoutOption(p, 'manual')
  const cd = await p.context().newCDPSession(p)
  const handle = button(p, 'Повернуть · Интерстеллар')
  const card = p.locator('.poster').first()
  const a = await center(handle),
    c = await center(card)
  await cd.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [a] })
  await cd.send('Input.dispatchTouchEvent', {
    type: 'touchMove',
    touchPoints: [{ x: c.x + 92, y: c.y - 92 }],
  })
  await cd.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await expect.poll(() => angleOf(card)).toBe(45)
  await handle.tap()
  await expect.poll(() => angleOf(card)).toBe(0)
  await p.close()
})
