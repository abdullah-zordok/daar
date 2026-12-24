// Delivery areas and dates. The demo stores a city index and a day, never an address.
export const cities: [ar: string, en: string, transit: number][] = [
  ['الرياض', 'Riyadh', 1],
  ['جدة', 'Jeddah', 2],
  ['مكة المكرمة', 'Makkah', 2],
  ['المدينة المنورة', 'Madinah', 2],
  ['الدمام', 'Dammam', 2],
  ['الخبر', 'Khobar', 2],
  ['الطائف', 'Taif', 3],
  ['بريدة', 'Buraydah', 2],
  ['أبها', 'Abha', 4],
  ['تبوك', 'Tabuk', 4],
  ['حائل', 'Hail', 3],
  ['جازان', 'Jazan', 4],
]
export const slots: [ar: string, en: string][] = [
  ['٩ ص – ١ م', '9 am – 1 pm'],
  ['٤ م – ٩ م', '4 pm – 9 pm'],
]
export type Arrival = { city: number; day: number; slot: number }

const DAY = 86400000
const noon = (t: number) => {
  const d = new Date(t)
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12).getTime()
}
/** The next `count` delivery days once the slowest maker is ready. No deliveries on Friday. */
export function arrivalDays(preparation: number[], city: number, from = Date.now(), count = 4) {
  const days: number[] = []
  let day = noon(noon(from) + DAY * (Math.max(1, ...preparation) + (cities[city]?.[2] ?? 1)))
  while (days.length < count) {
    if (new Date(day).getDay() !== 5) days.push(day)
    day = noon(day + DAY)
  }
  return days
}
export const validArrival = (a: Arrival | undefined) =>
  a === undefined ||
  (!!a && !!cities[a.city] && !!slots[a.slot] && Number.isSafeInteger(a.day) && a.day > 0)
