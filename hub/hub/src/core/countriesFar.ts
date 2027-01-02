// Are two countries far apart: no neighbours, and more than about 1,500 km between their edges. For the one sentence that says a
// server is far away (shell/bar/SignalBars.tsx), which must be true; a wrong "no" only leaves it out.
// Each country is its middle (degrees) and how far it reaches from there, in hundreds of km: a circle around all of it with its near islands, rather too
// large than too small, so neighbours touch also where one of them is vast. A country that is not here is never called far.
const MIDDLES =
  'AD42.5,1.5,0 AE24,54,2 AF33,65,7 AG17,-62,0 AL41,20,1 AM40,45,1 AO-12,18,10 AR-34,-64,24 AT47,14,2 AU-25,134,25 AZ40,48,2 ' +
  'BA44,18,1 BB13,-59,0 BD24,90,2 BE51,4,1 BF12,-2,3 BG43,25,2 BH26,50,0 BI-3,30,1 BJ9,2,2 BN4,115,0 BO-17,-65,8 BR-10,-52,27 BS24,-76,1 BT27,90,1 BW-22,24,4 BY53,28,3 BZ17,-88,1 ' +
  'CA60,-100,33 CD-3,23,13 CF7,21,4 CG-1,15,3 CH47,8,1 CI8,-5,3 CL-30,-71,29 CM6,12,4 CN35,104,30 CO4,-73,13 CR10,-84,1 CU22,-79,7 CV16,-24,1 CY35,33,1 CZ50,15,2 ' +
  'DE51,10,5 DJ12,43,1 DK56,10,1 DM15,-61,0 DO19,-71,1 DZ28,3,12 EC-2,-78,14 EE59,26,1 EG27,30,8 ER15,39,2 ES40,-4,18 ET8,38,8 FI64,26,7 FJ-18,178,1 FR46,2,8 ' +
  'GA-1,12,3 GB54,-2,8 GD12,-62,0 GE42,43,2 GF4,-53,2 GH8,-1,3 GI36,-5,0 GM13,-16,1 GN11,-10,3 GP16,-62,0 GQ2,10,1 GR39,22,8 GT15,-90,2 GU13,145,0 GW12,-15,1 GY5,-59,3 ' +
  'HK22,114,0 HN15,-86,2 HR45,16,2 HT19,-72,1 HU47,19,2 ID-2,118,27 IE53,-8,1 IL31,35,1 IN22,79,23 IQ33,44,4 IR32,53,11 IS65,-18,2 IT43,12,9 JM18,-77,1 JO31,36,2 JP36,138,20 ' +
  'KE0,38,6 KG41,75,3 KH13,105,2 KM-12,44,0 KN17,-63,0 KR36,128,2 KW29,48,1 KY19,-81,0 KZ48,67,16 LA18,105,3 LB34,36,1 LC14,-61,0 LI47,9.5,0 LK7,81,1 LR6,-9,2 LS-29,28,1 LT55,24,1 LU50,6,0 LV57,25,1 LY27,17,7 ' +
  'MA32,-6,17 MC44,7,0 MD47,29,1 ME43,19,1 MG-19,47,8 MK42,22,1 ML17,-4,10 MM21,96,13 MN46,105,13 MO22,113,0 MQ15,-61,0 MR20,-10,6 MT36,14,0 MU-20,57,0 MV3,73,2 MW-13,34,3 MX23,-102,18 MY4,109,12 MZ-18,35,11 ' +
  'NA-22,17,8 NC-21,165,1 NE17,8,10 NG9,8,5 NI13,-85,2 NL52,5,1 NO65,13,18 NP28,84,3 NZ-41,174,9 OM21,57,8 PA9,-80,2 PE-10,-76,12 PF-15,-145,5 PG-6,147,11 PH13,122,10 PK30,70,10 PL52,19,4 PR18,-66,0 PS32,35,0 PT39,-8,20 PY-23,-58,4 ' +
  'QA25,51,1 RE-21,55,0 RO46,25,4 RS44,21,2 RU60,95,43 RW-2,30,1 SA24,45,12 SC-5,55,12 SD15,30,10 SE62,15,9 SG1,104,0 SI46,15,1 SK49,19,2 SL8,-12,1 SM44,12,0 SN14,-14,3 SO6,46,10 SR4,-56,2 SS7,30,5 SV14,-89,1 SZ-26,31,1 ' +
  'TD15,19,10 TG8,1,2 TH15,101,11 TJ39,71,2 TL-9,126,1 TM39,60,5 TN34,9,3 TR39,35,8 TT11,-61,0 TW24,121,2 TZ-6,35,7 UA49,32,7 UG1,32,3 US39,-98,27 UY-33,-56,2 UZ41,64,8 VC13,-61,0 VE7,-66,9 VN16,107,9 VU-16,167,2 WS-14,-172,0 XK43,21,1 YE15,48,8 ZA-29,25,10 ZM-14,28,5 ZW-19,30,3';

const FAR_KM = 1500;
const EARTH_KM = 6371;
const rad = (degrees: number): number => (degrees * Math.PI) / 180;

let middles: Map<string, readonly [number, number, number]> | undefined;
const middleOf = (code: string) => {
  middles ??= new Map(MIDDLES.split(' ').map((row) => {
    const [lat = 0, lon = 0, reach = 0] = row.slice(2).split(',').map(Number);
    return [row.slice(0, 2), [lat, lon, reach * 100]];
  }));
  return middles.get(code.toUpperCase());
};

/** Whether a code is a country of the list above: "ZZ" and the like say that nobody knows. */
export const countryKnown = (code: string | undefined): boolean => !!code && middleOf(code) !== undefined;

/** Two ISO 3166 alpha-2 codes. False as well where one of them is not known. */
export function countriesFar(a: string | undefined, b: string | undefined): boolean {
  const from = a && middleOf(a), to = b && middleOf(b);
  if (!from || !to || from === to) return false;
  const [aLat, aLon, aReach] = from, [bLat, bLon, bReach] = to;
  const h = Math.sin(rad(bLat - aLat) / 2) ** 2 + Math.cos(rad(aLat)) * Math.cos(rad(bLat)) * Math.sin(rad(bLon - aLon) / 2) ** 2;
  return 2 * EARTH_KM * Math.asin(Math.sqrt(h)) - aReach - bReach > FAR_KM;
}
