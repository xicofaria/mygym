import { fmtNumber } from "./format";

/** What a workout weighed, told as animals and things people can picture. */

type Thing = {
  emoji: string;
  /** With its article: "um elefante africano". */
  one: string;
  many: string;
  /** Only for objects: half an animal is not a cheerful picture. */
  half?: string;
  kg: number;
};

/**
 * Typical adult or empty weights, lightest first. "wiki" is the English
 * Wikipedia article of the thing, read in December 2026; where it gives a
 * range, the value is inside it.
 */
export const THINGS: readonly Thing[] = [
  { emoji: "🍚", one: "um pacote de arroz", many: "pacotes de arroz", kg: 1 }, // sold by the kilo
  { emoji: "🐈", one: "um gato", many: "gatos", kg: 4.5 }, // everyday estimate
  { emoji: "🎳", one: "uma bola de bowling", many: "bolas de bowling", kg: 7 }, // wiki: at most 16 lb, 7.26 kg
  { emoji: "🚲", one: "uma bicicleta", many: "bicicletas", kg: 15 }, // everyday estimate, city bike
  { emoji: "🐧", one: "um pinguim-imperador", many: "pinguins-imperadores", kg: 30 }, // wiki: 22–45
  { emoji: "🐺", one: "um lobo", many: "lobos", kg: 40 }, // wiki: mean 40
  { emoji: "🐑", one: "uma ovelha", many: "ovelhas", kg: 60 }, // everyday estimate
  { emoji: "🦘", one: "um canguru", many: "cangurus", kg: 75 }, // wiki: red kangaroo males 55–90
  { emoji: "🐼", one: "um panda gigante", many: "pandas gigantes", kg: 105 }, // wiki: 100–115
  { emoji: "🛵", one: "uma scooter", many: "scooters", kg: 125 }, // everyday estimate, 125 cc
  { emoji: "🦍", one: "um gorila", many: "gorilas", kg: 160 }, // berggorilla.org: male means 140–180
  { emoji: "🏍️", one: "uma mota", many: "motas", kg: 200 }, // everyday estimate, mid-size
  { emoji: "🐅", one: "um tigre-de-bengala", many: "tigres-de-bengala", kg: 220 }, // wiki: males 200–260
  { emoji: "🐻‍❄️", one: "um urso-polar", many: "ursos-polares", kg: 450 }, // wiki: males 300–800
  { emoji: "🎹", one: "um piano de cauda", many: "pianos de cauda", half: "meio piano de cauda", kg: 480 }, // wiki: Steinway D
  { emoji: "🐎", one: "um cavalo", many: "cavalos", kg: 500 }, // everyday estimate, riding horse
  { emoji: "🐊", one: "um crocodilo-marinho", many: "crocodilos-marinhos", kg: 550 }, // wiki: males 408–770
  { emoji: "🐫", one: "um camelo", many: "camelos", kg: 600 }, // wiki: Bactrian males around 600
  { emoji: "🐄", one: "uma vaca leiteira", many: "vacas leiteiras", kg: 700 }, // wiki: Holstein 680–770
  { emoji: "🦬", one: "um bisonte", many: "bisontes", kg: 750 }, // wiki: medians 730–792
  { emoji: "🏎️", one: "um carro de Fórmula 1", many: "carros de Fórmula 1", half: "meio carro de Fórmula 1", kg: 800 }, // wiki: minimum 798 with driver
  { emoji: "🚗", one: "um carro citadino", many: "carros citadinos", half: "meio carro citadino", kg: 950 }, // wiki: Fiat 500, 865–980
  { emoji: "🦒", one: "uma girafa", many: "girafas", kg: 1190 }, // wiki: average male 1192
  { emoji: "🚁", one: "um helicóptero ligeiro", many: "helicópteros ligeiros", half: "meio helicóptero ligeiro", kg: 1250 }, // Airbus H125, empty 1220–1300
  { emoji: "🦛", one: "um hipopótamo", many: "hipopótamos", kg: 1500 }, // wiki: bulls average 1500
  { emoji: "🦏", one: "um rinoceronte branco", many: "rinocerontes brancos", kg: 2150 }, // wiki: bulls 2000–2300
  { emoji: "🐘", one: "um elefante asiático", many: "elefantes asiáticos", kg: 4000 }, // wiki: males average 4 t
  { emoji: "🐘", one: "um elefante africano", many: "elefantes africanos", kg: 6000 }, // wiki: bulls average 6.0 t
  { emoji: "🦖", one: "um tiranossauro", many: "tiranossauros", kg: 7000 }, // wiki: 5.4–8 t
  { emoji: "🚋", one: "um elétrico de Lisboa", many: "elétricos de Lisboa", half: "meio elétrico de Lisboa", kg: 10_800 }, // trampicturebook.de: Remodelado, empty
  { emoji: "🚌", one: "um autocarro londrino", many: "autocarros londrinos", half: "meio autocarro londrino", kg: 12_650 }, // wiki: New Routemaster
  { emoji: "🐋", one: "uma baleia-corcunda", many: "baleias-corcundas", kg: 30_000 }, // wiki: up to 40 t
  { emoji: "✈️", one: "um avião Boeing 737", many: "aviões Boeing 737", half: "meio avião Boeing 737", kg: 41_413 }, // wiki: 737-800, empty
  { emoji: "🚀", one: "um vaivém espacial", many: "vaivéns espaciais", half: "meio vaivém espacial", kg: 78_000 }, // esa.int: orbiter, dry
  { emoji: "🚆", one: "uma locomotiva da CP", many: "locomotivas da CP", half: "meia locomotiva da CP", kg: 87_000 }, // pt wiki: série 5600
  { emoji: "🐳", one: "uma baleia-azul", many: "baleias-azuis", kg: 110_000 }, // wiki: 72–135 t
];

export type Comparison = {
  /** Fits after "o equivalente a": "quase 3 pianos de cauda". */
  text: string;
  emoji: string;
  /** How many to draw; 0.5 is half of one. */
  count: number;
};

/** More than this is hard to picture, and to draw. */
const MAX_COUNT = 6;
/** How far above a count the total may be and still be told as that count. */
const ABOVE = 1.2;
/** How far below it may be and still be "quase". */
const BELOW = 0.93;

function amount(thing: Thing, count: number): string {
  if (count === 0.5) return thing.half!;
  return count === 1 ? thing.one : `${fmtNumber(count, 0)} ${thing.many}`;
}

function compare(kg: number, thing: Thing): Comparison | null {
  const ratio = kg / thing.kg;
  const counts = [
    ...(thing.half ? [0.5] : []),
    ...Array.from({ length: MAX_COUNT }, (_, i) => i + 1),
  ];
  const count = counts.find(
    (n) => ratio >= n * BELOW && ratio < n * ABOVE,
  );
  if (count == null) return null;
  const text = amount(thing, count);
  return {
    text: ratio < count ? `quase ${text}` : text,
    emoji: thing.emoji,
    count,
  };
}

/**
 * Everything the total can honestly be compared with: rounded down, or said to
 * be "quase". The seed (the workout) decides which comes first, so a reload
 * tells the same and the next workout, with much the same total, another.
 * Empty only below one kilo.
 */
export function comparisonsFor(kg: number, seed: number): Comparison[] {
  const found = THINGS.flatMap((thing) => compare(kg, thing) ?? []);
  if (found.length > 0) {
    const first = seed % found.length;
    return [...found.slice(first), ...found.slice(0, first)];
  }
  const heaviest = THINGS.findLast((thing) => thing.kg <= kg);
  if (!heaviest) return [];
  return [
    {
      text: `mais de ${amount(heaviest, Math.floor(kg / heaviest.kg))}`,
      emoji: heaviest.emoji,
      count: 1,
    },
  ];
}
