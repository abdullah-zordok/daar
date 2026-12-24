import { materials, model, rooms, shops, type Item } from './domain.ts'

/** Shopper-facing groups. Every furniture model belongs to exactly one. */
export const kinds = [
  ['كراسي', 'Chairs'],
  ['كنب ومقاعد', 'Sofas and benches'],
  ['طاولات ومكاتب', 'Tables and desks'],
  ['إضاءة', 'Lighting'],
  ['تخزين', 'Storage'],
  ['ديكور', 'Decor'],
]
const chair = 'كرسي كراسي فوتيه مقعد chair seat',
  table = 'طاولة طاولات ترابيزة طربيزة table',
  lamp = 'مصباح مصابيح لمبة لمبات اضاءة نور اباجورة lamp light lighting',
  hanging = 'ثريا نجفة معلقة سقف pendant chandelier ceiling'
// Everyday words for each model, beside its listed name.
const about: [kind: number, words: string][] = [
  [0, chair + ' ارمشير انتريه صالون armchair اخضر green'],
  [3, lamp + ' ارضي floor احمر red'],
  [4, 'خزانة دولاب بوفيه كومودينو ادراج تخزين sideboard cabinet storage خشب wood بني brown'],
  [1, 'اريكة كنبة كنب صوفا انتريه صالون sofa couch احمر red'],
  [2, table + ' قهوة وسط صالون coffee رمادي gray grey'],
  [5, 'حوض زرع نبات شجرة اصيص زرعة ديكور planter plant decor pot'],
  [2, 'مكتب مكاتب ' + table + ' desk office خشب wood بني brown'],
  [0, chair + ' مكتب office دوار swivel اخضر green'],
  [3, lamp + ' مكتب desk احمر red'],
  [2, table + ' طعام سفرة اكل dining خشب wood بني brown'],
  [0, chair + ' طعام سفرة dining اسود black خشب wood'],
  [3, lamp + ' ' + hanging + ' اخضر green'],
  [1, 'مقعد بنش كنبة كنب bench seat برتقالي orange مدخل'],
  [4, 'علاقة شماعة ملابس معاطف تخزين مدخل coat rack hanger stand storage اسود black'],
  [2, table + ' جانبية side اخضر green'],
  [2, table + ' مستديرة دائرية فطور طعام سفرة round dining breakfast خشب wood بني brown'],
  [0, chair + ' فطور طعام سفرة dining اخضر green'],
  [3, lamp + ' ' + hanging + ' احمر red'],
]
export const kindOf = (v: Item) => about[model(v)][0]

/** One spelling for the letters people mix up: hamza seats, final yaa and taa marbuta. */
export function plain(text: string) {
  return text
    .normalize('NFD')
    .replace(/[\p{M}ـ]/gu, '')
    .replace(/ٱ/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/گ/g, 'ك')
    .toLowerCase()
}
const words = (text: string) => plain(text).split(/[^\p{L}\p{N}]+/u).filter(Boolean)
// "الكرسي" and "كرسي" are the same search.
const bare = (word: string) => (/^ال.{3,}/u.test(word) ? word.slice(2) : word)

/** Every word typed must appear in the piece's name, maker, material, room or everyday words. */
export function finds(v: Item, query: string) {
  const wanted = words(query).map(bare)
  if (!wanted.length) return true
  const m = model(v)
  // A seller's own piece borrows only the shape, so its colour words are not promised.
  const known = words(
    [...v.name, ...shops[v.s], ...materials[v.m], ...rooms[Math.floor(m / 3)], ...kinds[about[m][0]], about[m][1]].join(' '),
  ).map(bare)
  return wanted.every((q) => known.some((word) => word.startsWith(q) || (q.length > 2 && word.includes(q))))
}
