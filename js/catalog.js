// Catálogo orientativo: marca | modelo | CV | unidades fabricadas.
// CV = caballos métricos (PS) de la versión indicada. Las unidades de series limitadas
// (F40, 918, LaFerrari…) son cifras públicas; las de modelos de gran serie o aún en
// producción son estimaciones redondeadas. Añade o corrige líneas libremente.
const RAW = `Porsche|356|60|76000
Porsche|550 Spyder|110|90
Porsche|911 Carrera RS 2.7 (1973)|210|1580
Porsche|911 Turbo (930)|300|21589
Porsche|928|300|61056
Porsche|959|450|292
Porsche|911 Carrera (964)|250|63762
Porsche|911 Carrera (993)|285|68881
Porsche|911 Turbo (993)|408|5978
Porsche|911 Turbo (996)|420|20000
Porsche|911 GT3 (996)|360|3000
Porsche|911 Carrera (997)|325|80000
Porsche|911 GT3 RS 4.0 (997)|500|600
Porsche|911 GT2 RS (997)|620|500
Porsche|911 Carrera (991)|350|100000
Porsche|911 R (991)|500|991
Porsche|911 GT3 RS (991)|500|5000
Porsche|911 GT2 RS (991)|700|1000
Porsche|911 Carrera (992)|385|250000
Porsche|911 Carrera S (992)|450|150000
Porsche|911 Carrera GTS (992)|480|40000
Porsche|911 Turbo (992)|580|30000
Porsche|911 Turbo S (992)|650|20000
Porsche|911 GT3 (992)|510|10000
Porsche|911 GT3 Touring (992)|510|8000
Porsche|911 GT3 RS (992)|525|5000
Porsche|911 S/T (992)|525|1963
Porsche|911 Sport Classic (992)|550|1250
Porsche|911 Dakar|480|2500
Porsche|Carrera GT|612|1270
Porsche|918 Spyder|887|918
Porsche|718 Boxster|300|90000
Porsche|718 Cayman|300|90000
Porsche|718 Cayman GT4 (982)|420|10000
Porsche|718 Cayman GT4 RS|500|5000
Porsche|Panamera (2ª gen.)|330|200000
Porsche|Panamera Turbo S E-Hybrid|700|15000
Porsche|Taycan Turbo S|761|30000
Porsche|Macan|265|800000
Porsche|Cayenne (3ª gen.)|353|400000
Porsche|Cayenne Turbo GT|640|10000
Ferrari|250 GTO|300|36
Ferrari|Dino 246 GT|195|3761
Ferrari|308 GTB|255|12000
Ferrari|288 GTO|400|272
Ferrari|Testarossa|390|7177
Ferrari|328 GTB|270|7412
Ferrari|F40|478|1315
Ferrari|348|300|8844
Ferrari|F355|380|11273
Ferrari|F50|520|349
Ferrari|550 Maranello|485|3083
Ferrari|360 Modena|400|16365
Ferrari|360 Challenge Stradale|425|1288
Ferrari|575M Maranello|515|2056
Ferrari|Enzo|660|400
Ferrari|612 Scaglietti|540|3000
Ferrari|F430|490|15000
Ferrari|430 Scuderia|510|3000
Ferrari|599 GTB Fiorano|620|4000
Ferrari|599 GTO|670|599
Ferrari|California|460|10000
Ferrari|458 Italia|570|15000
Ferrari|458 Speciale|605|3000
Ferrari|FF|660|2300
Ferrari|F12berlinetta|740|10000
Ferrari|F12tdf|780|799
Ferrari|LaFerrari|963|499
Ferrari|488 GTB|670|20000
Ferrari|488 Pista|720|3500
Ferrari|GTC4Lusso|690|4000
Ferrari|Portofino|600|10000
Ferrari|812 Superfast|800|6000
Ferrari|812 Competizione|830|999
Ferrari|Monza SP1/SP2|810|499
Ferrari|F8 Tributo|720|10000
Ferrari|Roma|620|10000
Ferrari|SF90 Stradale|1000|7000
Ferrari|SF90 XX Stradale|1030|799
Ferrari|296 GTB|830|10000
Ferrari|Daytona SP3|840|599
Ferrari|Purosangue|725|3000
Ferrari|12Cilindri|830|3000
Ferrari|F80|1200|799
Lamborghini|Miura|350|764
Lamborghini|Countach (1974)|375|1999
Lamborghini|Diablo|492|2884
Lamborghini|Murciélago|580|4099
Lamborghini|Murciélago LP 670-4 SV|670|186
Lamborghini|Gallardo|500|14022
Lamborghini|Reventón|650|20
Lamborghini|Sesto Elemento|570|20
Lamborghini|Aventador|700|11465
Lamborghini|Aventador SV|750|600
Lamborghini|Aventador SVJ|770|900
Lamborghini|Veneno|750|12
Lamborghini|Centenario|770|40
Lamborghini|Huracán EVO|640|20000
Lamborghini|Huracán Performante|640|5000
Lamborghini|Huracán STO|640|2000
Lamborghini|Huracán Tecnica|640|3000
Lamborghini|Huracán Sterrato|610|1499
Lamborghini|Sián FKP 37|819|63
Lamborghini|Countach LPI 800-4|814|112
Lamborghini|Revuelto|1015|3000
Lamborghini|Temerario|920|5000
Lamborghini|Urus|650|30000
McLaren|F1|627|106
McLaren|12C|600|3500
McLaren|P1|916|375
McLaren|650S|650|4500
McLaren|675LT|675|500
McLaren|570S|570|10000
McLaren|720S|720|8000
McLaren|Senna|800|500
McLaren|600LT|600|2000
McLaren|Speedtail|1070|106
McLaren|GT|620|5000
McLaren|Elva|815|149
McLaren|765LT|765|765
McLaren|Artura|680|5000
McLaren|750S|750|3000
McLaren|W1|1275|399
Bugatti|EB110 GT|560|139
Bugatti|Veyron 16.4|1001|450
Bugatti|Veyron Super Sport|1200|48
Bugatti|Chiron|1500|500
Bugatti|Chiron Super Sport 300+|1600|30
Bugatti|Divo|1500|40
Bugatti|Centodieci|1600|10
Bugatti|La Voiture Noire|1500|1
Bugatti|Bolide|1600|40
Bugatti|Mistral|1600|99
Bugatti|Tourbillon|1800|250
Koenigsegg|CC8S|655|6
Koenigsegg|CCX|817|49
Koenigsegg|One:1|1360|7
Koenigsegg|Agera RS|1176|25
Koenigsegg|Regera|1500|80
Koenigsegg|Jesko|1600|125
Koenigsegg|Gemera|1700|300
Koenigsegg|CC850|1385|70
Pagani|Zonda|602|140
Pagani|Zonda Cinque|678|5
Pagani|Huayra|730|100
Pagani|Huayra BC|800|20
Pagani|Utopia|864|99
Aston Martin|DB5|286|1059
Aston Martin|Vanquish (2001)|466|2593
Aston Martin|One-77|760|77
Aston Martin|Vulcan|820|24
Aston Martin|DB11|608|10000
Aston Martin|DBS Superleggera|725|3000
Aston Martin|Valkyrie|1155|150
Aston Martin|DBX707|707|10000
Aston Martin|Valour|715|110
Aston Martin|Vantage|665|10000
Aston Martin|DB12|680|5000
Aston Martin|Vanquish (2024)|835|3000
Aston Martin|Valhalla|1079|999
Mercedes-Benz|300 SL Gullwing|215|1400
Mercedes-Benz|190 E 2.5-16 Evolution II|235|502
Mercedes-Benz|CLK GTR|612|26
Mercedes-Benz|SLR McLaren|626|2157
Mercedes-AMG|SLS AMG|571|8000
Mercedes-AMG|SLS AMG Black Series|631|350
Mercedes-AMG|GT (C190)|462|20000
Mercedes-AMG|GT R|585|5000
Mercedes-AMG|GT Black Series|730|1700
Mercedes-AMG|GT 63 (C192)|585|15000
Mercedes-AMG|GT 63 S 4 puertas|639|30000
Mercedes-AMG|SL 63 (R232)|585|20000
Mercedes-AMG|One|1063|275
Mercedes-AMG|A 45 S|421|50000
Mercedes-AMG|C 63 S|510|50000
Mercedes-AMG|E 63 S (W213)|612|40000
Mercedes-AMG|GLE 63 S|612|20000
Mercedes-AMG|G 63|585|100000
Mercedes-AMG|G 63 6x6|544|100
Mercedes-Maybach|S 680|612|5000
Mercedes-Maybach|GLS 600|557|15000
BMW|507|150|252
BMW|M1|277|453
BMW|M3 (E30)|200|17970
BMW|M3 Sport Evolution (E30)|238|600
BMW|M3 (E46)|343|85744
BMW|M3 CSL (E46)|360|1383
BMW|M3 (E92)|420|66000
BMW|M3 GTS (E92)|450|135
BMW|M3 (G80)|510|50000
BMW|M4 GTS (F82)|500|803
BMW|M4 CSL|550|1000
BMW|M2 (G87)|460|30000
BMW|M5 (E39)|400|20482
BMW|M5 (E60)|507|20589
BMW|M5 (F90)|600|30000
BMW|M5 (G90)|727|20000
BMW|M6 (E63)|507|14000
BMW|M8 Competition|625|15000
BMW|Z8|400|5703
BMW|Z4 M40i|340|50000
BMW|i8|374|20465
BMW|3.0 CSL (2023)|560|50
BMW|X5 M Competition|625|30000
BMW|X6 M Competition|625|20000
BMW|XM|653|15000
Audi|quattro (1980)|200|11452
Audi|Sport quattro|306|214
Audi|RS 2 Avant|315|2891
Audi|R8 V8 (1ª gen.)|420|15000
Audi|R8 V10|620|25000
Audi|R8 GT (2023)|620|333
Audi|TT RS|400|30000
Audi|RS 3|400|40000
Audi|RS 4 Avant (B9)|450|30000
Audi|RS 5|450|25000
Audi|RS 6 Avant (C8)|600|30000
Audi|RS 7|600|25000
Audi|RS e-tron GT|646|15000
Audi|RS Q8|600|25000
Nissan|Skyline GT-R (R32)|280|43937
Nissan|Skyline GT-R (R33)|280|16520
Nissan|Skyline GT-R (R34)|280|11578
Nissan|350Z|280|250000
Nissan|GT-R (R35)|570|48000
Nissan|GT-R Nismo (R35)|600|3000
Nissan|Z (RZ34)|405|30000
Toyota|2000GT|150|351
Toyota|Supra (A80)|330|40000
Toyota|GR Supra|340|60000
Toyota|GR86|235|100000
Toyota|GR Yaris|261|30000
Toyota|GR Corolla|304|20000
Lexus|LFA|560|500
Lexus|LC 500|477|30000
Honda|NSX (1ª gen.)|280|18685
Honda|S2000|240|110673
Honda|NSX (2ª gen.)|581|2900
Honda|NSX Type S|610|350
Honda|Civic Type R (FL5)|329|40000
Mazda|RX-7 (FD)|280|68589
Mazda|MX-5 (ND) 2.0|184|300000
Subaru|Impreza 22B STi|280|424
Subaru|WRX STI|300|50000
Mitsubishi|Lancer Evolution X|295|40000
Ford|GT40|340|105
Ford|RS200|250|200
Ford|Sierra RS500 Cosworth|224|500
Ford|Escort RS Cosworth|227|7145
Ford|GT (2005)|558|4038
Ford|GT (2017)|656|1350
Ford|Focus RS (Mk3)|350|40000
Ford|Mustang GT|450|1000000
Ford|Mustang Dark Horse|507|15000
Ford|Mustang Shelby GT500 (2020)|771|15000
Shelby|GT350 (1965)|310|562
Shelby|Cobra 427|431|343
Chevrolet|Corvette C1|230|69000
Chevrolet|Corvette C2 Sting Ray|300|117964
Chevrolet|Corvette C3|250|542861
Chevrolet|Corvette C4|300|358000
Chevrolet|Corvette C4 ZR-1|385|6939
Chevrolet|Corvette C5|350|248000
Chevrolet|Corvette C5 Z06|411|28000
Chevrolet|Corvette C6|442|215000
Chevrolet|Corvette C6 Z06|512|25000
Chevrolet|Corvette C6 ZR1|647|4695
Chevrolet|Corvette C7 Stingray|466|150000
Chevrolet|Corvette C7 Grand Sport|466|30000
Chevrolet|Corvette C7 Z06|659|30000
Chevrolet|Corvette C7 ZR1|766|2953
Chevrolet|Corvette C8 Stingray|495|100000
Chevrolet|Corvette C8 E-Ray|664|10000
Chevrolet|Corvette C8 Z06|679|15000
Chevrolet|Corvette C8 ZR1|1079|3000
Chevrolet|Camaro ZL1 (6ª gen.)|659|20000
Dodge|Viper RT/10|400|10000
Dodge|Viper SRT (2013)|654|3000
Dodge|Challenger SRT Hellcat|717|70000
Dodge|Challenger SRT Demon|852|3300
Dodge|Challenger SRT Demon 170|1039|3300
Dodge|Charger SRT Hellcat|717|50000
Cadillac|CT5-V Blackwing|677|5000
Cadillac|Escalade-V|690|5000
Jeep|Grand Cherokee Trackhawk|717|30000
RAM|1500 TRX|712|50000
Bentley|Mulsanne|512|7300
Bentley|Continental GT|659|80000
Bentley|Continental GT Speed|659|10000
Bentley|Flying Spur|635|20000
Bentley|Bentayga Speed|635|10000
Bentley|Mulliner Bacalar|659|12
Bentley|Mulliner Batur|750|18
Rolls-Royce|Phantom VIII|571|5000
Rolls-Royce|Ghost|571|25000
Rolls-Royce|Wraith|632|12000
Rolls-Royce|Dawn|571|4000
Rolls-Royce|Cullinan|571|10000
Rolls-Royce|Spectre|585|5000
Rolls-Royce|Boat Tail|571|3
Maserati|MC12|630|50
Maserati|GranTurismo (2007)|405|28000
Maserati|Levante Trofeo|580|5000
Maserati|MC20|630|3000
Maserati|GranTurismo Trofeo (2023)|550|5000
Alfa Romeo|33 Stradale (1967)|230|18
Alfa Romeo|8C Competizione|450|500
Alfa Romeo|4C|240|9000
Alfa Romeo|Giulia Quadrifoglio|510|20000
Alfa Romeo|Giulia GTAm|540|500
Alfa Romeo|Stelvio Quadrifoglio|510|15000
Alfa Romeo|33 Stradale (2023)|620|33
Lancia|Stratos HF Stradale|190|492
Lancia|037 Stradale|205|207
Lancia|Delta HF Integrale|200|44296
Peugeot|205 Turbo 16|200|200
Renault|5 Turbo|160|4857
Renault|Clio V6|230|2800
Renault|Mégane R.S. Trophy-R|300|500
Alpine|A110|300|25000
Lotus|Emira|405|8000
Lotus|Eletre R|918|5000
Lotus|Evija|2039|130
Jaguar|E-Type|269|72520
Jaguar|XJ220|542|281
Jaguar|F-Type Project 7|575|250
Jaguar|F-Type R|575|25000
Land Rover|Range Rover Sport SVR|575|15000
Land Rover|Defender OCTA|635|5000
De Tomaso|Pantera|330|7260
Gordon Murray|T.50|663|100
Gordon Murray|T.33|615|100
Rimac|Nevera|1914|150
Pininfarina|Battista|1900|150
Hennessey|Venom F5|1842|24
SSC|Tuatara|1774|100
Hyundai|Ioniq 5 N|650|20000
Kia|EV6 GT|585|10000
Tesla|Roadster (2008)|252|2450
Tesla|Model S Plaid|1020|50000
Cupra|Formentor VZ5|390|7000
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
