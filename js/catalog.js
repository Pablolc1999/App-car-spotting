// Catálogo orientativo: marca | modelo | CV | unidades fabricadas.
// Las cifras de series limitadas (F40, 918, LaFerrari…) son públicas; las de modelos
// de producción actual son estimaciones aproximadas. Añade o corrige líneas libremente.
const RAW = `Porsche|911 Carrera (992)|385|250000
Porsche|911 Turbo S (992)|650|20000
Porsche|911 GT3 (992)|510|10000
Porsche|911 GT3 RS (992)|525|5000
Porsche|911 GT2 RS (991)|700|1000
Porsche|911 S/T (992)|525|1963
Porsche|918 Spyder|887|918
Porsche|Carrera GT|612|1270
Porsche|718 Cayman GT4 RS|500|5000
Porsche|Taycan Turbo S|761|30000
Porsche|Cayenne (3ª gen.)|353|400000
Porsche|Macan|265|800000
Ferrari|F40|478|1315
Ferrari|F50|520|349
Ferrari|Enzo|660|400
Ferrari|LaFerrari|963|499
Ferrari|Daytona SP3|840|599
Ferrari|Testarossa|390|7177
Ferrari|458 Italia|570|15000
Ferrari|488 GTB|670|20000
Ferrari|F8 Tributo|720|10000
Ferrari|296 GTB|830|10000
Ferrari|SF90 Stradale|1000|7000
Ferrari|812 Superfast|800|6000
Ferrari|Roma|620|10000
Ferrari|Purosangue|725|3000
Lamborghini|Countach LPI 800-4|814|112
Lamborghini|Sián FKP 37|819|63
Lamborghini|Diablo|492|2884
Lamborghini|Murciélago|580|4099
Lamborghini|Aventador|700|11465
Lamborghini|Huracán EVO|640|20000
Lamborghini|Revuelto|1015|3000
Lamborghini|Urus|650|30000
McLaren|F1|627|106
McLaren|P1|916|375
McLaren|Senna|800|500
McLaren|720S|720|8000
McLaren|750S|750|3000
McLaren|Artura|680|5000
McLaren|570S|570|10000
Bugatti|Veyron 16.4|1001|450
Bugatti|Chiron|1500|500
Bugatti|Divo|1500|40
Koenigsegg|Jesko|1600|125
Koenigsegg|Agera RS|1176|25
Pagani|Zonda|602|140
Pagani|Huayra|730|100
Aston Martin|Valkyrie|1155|150
Aston Martin|One-77|760|77
Aston Martin|DBS Superleggera|725|3000
Aston Martin|Vantage|665|10000
Aston Martin|DB12|680|5000
Mercedes-AMG|One|1063|275
Mercedes-AMG|SLS AMG|571|8000
Mercedes-AMG|GT Black Series|730|1700
Mercedes-AMG|GT R|585|5000
Mercedes-AMG|G 63|585|100000
Mercedes-AMG|C 63 S|510|50000
Mercedes-AMG|A 45 S|421|50000
BMW|M1|277|453
BMW|Z8|400|5703
BMW|3.0 CSL (2023)|560|50
BMW|M4 CSL|550|1000
BMW|i8|374|20465
BMW|M3 (G80)|510|50000
BMW|M2 (G87)|460|30000
BMW|M5 (F90)|600|30000
BMW|M8 Competition|625|15000
Audi|R8 V10|620|25000
Audi|RS 6 Avant (C8)|600|30000
Audi|RS Q8|600|25000
Audi|RS 3|400|40000
Nissan|GT-R (R35)|570|48000
Lexus|LFA|560|500
Toyota|GR Supra|340|60000
Toyota|GR Yaris|261|30000
Honda|NSX (2ª gen.)|581|2900
Honda|Civic Type R (FL5)|329|40000
Ford|GT (2017)|656|1350
Ford|Mustang GT|450|1000000
Ford|Focus RS (Mk3)|350|40000
Chevrolet|Corvette C8 Stingray|495|100000
Dodge|Challenger SRT Hellcat|717|70000
Bentley|Continental GT|659|80000
Rolls-Royce|Cullinan|571|10000
Rolls-Royce|Phantom VIII|571|5000
Maserati|MC20|630|3000
Alfa Romeo|8C Competizione|450|500
Alfa Romeo|Giulia Quadrifoglio|510|20000
Alpine|A110|300|25000
Lotus|Emira|405|8000
Cupra|Formentor VZ5|390|7000
Renault|Mégane R.S. Trophy-R|300|500
Tesla|Model S Plaid|1020|50000
Volkswagen|Golf R (Mk8)|333|150000
Volkswagen|Golf GTI|245|2500000`;

export const CAT = RAW.trim().split('\n').map(l => {
  const [b, m, cv, u] = l.split('|');
  return { b, m, cv: +cv, u: +u };
});
export const BRANDS = [...new Set(CAT.map(c => c.b))].sort((a, b) => a.localeCompare(b, 'es'));

// Niveles: [puntuación mínima, nombre, color]
export const TIERS = [
  [85, 'Unicornio', '#ffd23f'],
  [70, 'Legendario', '#ff8a1f'],
  [55, 'Épico', '#b46bff'],
  [40, 'Raro', '#3d8bff'],
  [25, 'Poco común', '#2ec4a6'],
  [0, 'Común', '#8b929c'],
];
export const PRESETS = [['1 M', 1e6], ['100 k', 1e5], ['10 k', 1e4], ['1.000', 1e3], ['100', 100], ['10', 10], ['Único', 1]];

// Exclusividad 0-100: 115 − 16·log10(unidades), +8 edición especial, +6 clásico (+25 años).
export function scoreOf(units, special, classic) {
  if (!units || units < 1) return null;
  let s = Math.max(1, Math.min(100, Math.round(115 - 16 * Math.log10(units))));
  if (special) s += 8;
  if (classic) s += 6;
  return Math.min(100, s);
}
export const tierOf = s => s == null ? ['Sin datos', '#55555e'] : (TIERS.find(t => s >= t[0]) || TIERS[5]).slice(1);
