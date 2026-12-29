export const walls = {
  cinema: 'Кинотеатр',
  retro: 'Обои 80-х',
  cork: 'Пробковая доска',
  loft: 'Лофт-бетон',
  brick: 'Кирпичная стена',
  neon: 'Полуночный неон',
}
export const papers = {
  ruled: 'Блокнот в линейку',
  dot: 'Тетрадь в точку',
  library: 'Библиотечный формуляр',
  night: 'Тёмный минимализм',
  kraft: 'Крафтовая бумага',
}
export const ratings = {
  five: '5 звёзд',
  half: '5 звёзд с половинками',
  ten: '10 звёзд',
  stamp: 'Штамп N / 10',
}
export const fields = {
  year: 'Год выхода',
  first: 'Дата первого просмотра',
  again: 'Дата пересмотра',
  views: 'Количество просмотров',
  rating: 'Оценка',
}
export const tilts = { random: 'Случайный', manual: 'Вручную', straight: 'Без наклона' }
export const layouts = {
  chaos: 'Хаос',
  grid: 'Ровная сетка',
  rows: 'Сдвиг по горизонтали',
  columns: 'Сдвиг по вертикали',
}
export const noteColors = {
  yellow: '#ffe589',
  pink: '#ffb5ce',
  mint: '#a4edd0',
  blue: '#aae0ff',
  kraft: '#d8ad78',
}
export const pinColors = {
  red: '#ea3a31',
  blue: '#3186fb',
  yellow: '#ffc32e',
  green: '#26bc6f',
  black: '#393636',
  white: '#faf7ed',
}
export const colorNames = {
  red: 'Красный',
  blue: 'Синий',
  yellow: 'Жёлтый',
  green: 'Зелёный',
  black: 'Чёрный',
  white: 'Белый',
  pink: 'Розовый',
  mint: 'Мятный',
  kraft: 'Крафтовый',
}
export const fonts = {
  Caveat: 'Прописной',
  'PT Mono': 'Печатная машинка',
  'PT Serif': 'PT Serif',
  'Times New Roman': 'Times New Roman',
  Inter: 'Современный',
  Oswald: 'Плакатный',
}
export const sizes = [8, 10, 12, 14, 16, 18, 20, 22, 24, 28, 32, 36]
export const keys = <T extends object>(obj: T) =>
  Object.keys(obj) as [keyof T & string, ...(keyof T & string)[]]
export const W = 260,
  H = 390,
  N = 214
export type Point = { x: number; y: number }
export type Pose = Point & { angle: number }
export const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n))

// Поворот относительно центра. Прямая и обратная проекции нужны для нитей и установки булавки.
export function rotate({ x, y }: Point, angle: number) {
  const a = (angle * Math.PI) / 180
  return { x: x * Math.cos(a) - y * Math.sin(a), y: x * Math.sin(a) + y * Math.cos(a) }
}

export const threadColors = {
  red: pinColors.red,
  white: pinColors.white,
  yellow: pinColors.yellow,
  blue: pinColors.blue,
  green: pinColors.green,
}
export const tension = {
  straight: 'Внатяг',
  light: 'Лёгкое',
  normal: 'Среднее',
  deep: 'Сильное',
}
