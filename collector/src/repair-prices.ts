// Repair prices in the UAE, by class of car: the price of each repair the inspection reports call for (repairs.ts), from
// prices that UAE garages, parts sellers and service sites publish. Each price gives its sources.
//
// Classes: A small cars (Sunny, Corolla, Elantra), B mid-size saloons and SUVs (Camry, Altima, X-Trail), C large
// four-wheel drives and pick-ups (Land Cruiser, Patrol, Hilux), D premium makes (BMW, Mercedes, Lexus, Range Rover).

export type CarClass = 'A' | 'B' | 'C' | 'D';

export type RepairOp =
  | 'tyre'
  | 'rim'
  | 'faded_paint'
  | 'panel_paint'
  | 'bumper'
  | 'bumper_new'
  | 'bumper_refit'
  | 'windshield'
  | 'windshield_chip'
  | 'headlight'
  | 'headlight_restore'
  | 'taillight'
  | 'warning'
  | 'engine'
  | 'ignition'
  | 'oil_leak'
  | 'alternator'
  | 'electrical'
  | 'engine_mount'
  | 'head_gasket'
  | 'cooling'
  | 'gearbox'
  | 'gearbox_service'
  | 'gearbox_leak'
  | 'ac'
  | 'ac_recharge'
  | 'shocks'
  | 'arm_bushes'
  | 'ball_joint'
  | 'link_rods'
  | 'tie_rod_ends'
  | 'rack_boots'
  | 'cv_boot'
  | 'steering_rack'
  | 'brake_fluid'
  | 'brakes'
  | 'caliper'
  | 'battery'
  | 'exhaust'
  | 'seat'
  | 'headliner'
  | 'window'
  | 'fuel_tank'
  | 'diagnosis';

export interface PriceSource {
  title: string;
  url: string;
  /** When the page was read or dated, YYYY-MM. */
  date: string;
  /** The words of the page the price comes from. */
  quote: string;
}

export interface RepairPrice {
  /** What one unit is: a tyre, a pair of shocks, a panel, one side, one door, the whole job. */
  unit: 'tyre' | 'rim' | 'pair' | 'unit' | 'panel' | 'job' | 'seat' | 'side' | 'door';
  /** AED, parts and labour, as the garages publish them (some include the 5% VAT, others add it): low and high, by class. */
  A: [number, number];
  B: [number, number];
  C: [number, number];
  D: [number, number];
  /**
   * For a repair that may only need checking, the price of its worst case when that is not the high end of the range: a
   * gearbox that jerks is repaired, one that was not checked may need another gearbox. AED, by class.
   */
  worst?: { A: number; B: number; C: number; D: number };
  sources: PriceSource[];
}

export const PRICES: Record<RepairOp, RepairPrice> = {
  tyre: {
    unit: "tyre",
    A: [260, 407],
    B: [300, 470],
    C: [399, 682],
    D: [460, 1050],
    sources: [
      { title: "195/65 R15 tyres (tire.ae)", url: "https://www.tire.ae/en/tyres/size/195-65-r15", date: "2026-12", quote: "Laufenn G Fit AS LH41 91H 2026 AED 260.00; Nexen IQ Series 1 91H 2026 AED 260.00; Kumho Solus TA21 91H 2026 AED 290.00; Yokohama BluEarth ES32 95V 2025 AED 329.00 (Fully Fitted Price per Tyre)" },
      { title: "205/55 R16 tyres (tire.ae)", url: "https://www.tire.ae/en/tyres/size/205-55-r16", date: "2026-12", quote: "Laufenn G Fit AS LH41 91H AED 275.00; Dunlop SP Sport LM705 91V AED 310.00; Nexen N'Blue HD Plus 91V AED 325.00; Kumho Ecsta HS51 91H AED 350.00 (Fully Fitted Price per Tyre)" },
      { title: "205/55 R16 tyres (Autostudio.ae)", url: "https://www.autostudio.ae/tyres/tyre-size/205-55-r16.html", date: "2026-12", quote: "Roadstone N Blue Eco 91V AED 291.00; Nexen N Blue HD Plus 91V AED 354.00; Yokohama BluEarth ES32 91V AED 407.00 (Fully Fitted Price per Tyre)" },
      { title: "225/65 R17 tyres (tire.ae)", url: "https://www.tire.ae/en/tyres/size/225-65-r17", date: "2026-12", quote: "Kumho Crugen HP71 102V 2025 AED 300.00; Laufenn S Fit AS LH01 102H AED 390.00; Nexen Roadian GTX RG1 102V AED 420.00; Nexen Roadian HTX2 102H AED 448.00; Yokohama Geolandar G91 102H AED 470.00 (Fully Fitted Price per Tyre)" },
      { title: "215/55 R17 tyres (tire.ae)", url: "https://www.tire.ae/en/tyres/size/215-55-r17", date: "2026-12", quote: "Nexen N'Blue HD Plus 94V AED 325.00; Yokohama AVS db E70B 94V AED 399.00; Goodyear EfficientGrip Performance 2 98W AED 410.00; Yokohama BluEarth ES32 94V AED 420.00 (Fully Fitted Price per Tyre)" },
      { title: "265/65 R17 tyres (tire.ae)", url: "https://www.tire.ae/en/tyres/size/265-65-r17", date: "2026-12", quote: "Kumho Crugen HP91 112V 2025 AED 399.00; Laufenn X FIT HT LD01 116H AED 495.00; Roadstone Roadian HTX RH5 112H AED 500.00; Nexen Roadian HTX RH5 112H AED 545.00; Kumho Crugen HT51 112T AED 575.00; Yokohama Geolandar A/T G015 112H AED 610.00 (Fully Fitted Price per Tyre)" },
      { title: "285/60 R18 tyres (tire.ae)", url: "https://www.tire.ae/en/tyres/size/285-60-r18", date: "2026-12", quote: "Kumho Ecsta PS71 116V AED 460.00; Nexen Roadian HTX RH5 SUV 116V AED 490.00; Yokohama Geolandar G94B 116V AED 500.00 (2025) / AED 635.00 (2026); Nexen Roadian HTX RH5 116V AED 650.00 (Fully Fitted Price per Tyre)" },
      { title: "265/65 R17 tyres (Autostudio.ae)", url: "https://www.autostudio.ae/tyres/tyre-size/265-65-r17.html", date: "2026-12", quote: "Nexen Roadian HTX2 112T AED 617.00; Goodyear Eagle Sport 2 SUV 112H AED 629.00; Kumho Crugen HT51 112T AED 669.00; Yokohama Geolandar A/T G015 112H AED 682.00 (Fully Fitted Price per Tyre)" },
      { title: "255/50 R19 tyres (tire.ae)", url: "https://www.tire.ae/en/tyres/size/255-50-r19", date: "2026-12", quote: "Yokohama Advan db V552 107W 2024 AED 460.00; Nexen N'Fera RU1 107W 2025 AED 480.00; Goodyear Eagle LS 2 N0 103V AED 640.00; Dunlop SP Sport Maxx 060 Plus 107Y AED 840.00; Michelin Pilot Sport 4 SUV 107Y AED 870.00 (Fully Fitted Price per Tyre)" },
      { title: "255/50 R19 tyres, page 2 (tire.ae)", url: "https://www.tire.ae/en/tyres/size/255-50-r19?p=2", date: "2026-12", quote: "Bridgestone Dueler D Sport * (run-flat) 107W 2024 AED 800.00; Goodyear Eagle F1 Asymmetric SUV 4X4 * (run-flat) 107W 2024 AED 970.00" },
      { title: "275/45 R20 tyres (tire.ae)", url: "https://www.tire.ae/en/tyres/size/275-45-r20", date: "2026-12", quote: "Nexen Roadian GTX RG1 110V AED 670.00; Dunlop SP Sport Maxx 060 Plus 110Y AED 835.00; Continental ContiEcoContact 6 VOL 110V 2025 AED 940.00; Bridgestone Alenza 001 110Y AED 1,020.00; Bridgestone Turanza 6 110Y AED 1,050.00 (Fully Fitted Price per Tyre)" },
    ],
  },
  rim: {
    unit: "rim",
    A: [285, 710],
    B: [285, 710],
    C: [285, 710],
    D: [285, 710],
    sources: [
      { title: "Rim Repair in Dubai (Auto Repair UAE / Good Speed Auto Garage)", url: "https://autorepairuae.com/services/rim-repair-service-dubai/", date: "2026", quote: "Bent rim straightening: AED 285 to 610 per wheel; Crack repair where suitable: AED 330 to 710 per wheel" },
      { title: "Rim Repair Dubai From AED 300 (iTyreCare, Al Quoz)", url: "https://www.ityrecare.com/car-rim-repair", date: "2026", quote: "Bent rim straightening | From AED 350; Crack repair (welding) | From AED 400" },
    ],
  },
  faded_paint: {
    unit: "job",
    A: [349, 1200],
    B: [349, 1400],
    C: [449, 1400],
    D: [349, 3000],
    sources: [
      { title: "Car Polishing Price Dubai (SuperQuick Car Detailers / Super Quick Care Car Wash LLC, Al Quoz 1)", url: "https://superquickcardetailers.ae/car-polishing-price-dubai", date: "2026-06", quote: "Sedan pricing: Single-stage AED 349. Two-stage AED 500 to AED 600. Full correction AED 700 to AED 800. · Single-stage AED 349 (sedan) ... Single-stage AED 449 (SUV) · SUV pricing: Single-stage AED 449. Two-stage AED 600 to AED 750. Full correction AED 800 to AED 900. · SUV pricing is AED 50 to AED 100 higher per stage due to larger panel area." },
      { title: "Prices - Golden Horse Car Repair (Al Quoz workshop price list)", url: "https://golden-horse.ae/prices/", date: "2026-12", quote: "Whole car polishing — from 1200 AED · 4-8 hours" },
      { title: "Car Painting Dubai and Panel Respray Prices (Wrapping.ae / Good Speed Auto Garage, Al Quoz 3)", url: "https://wrapping.ae/car-painting/", date: "2026", quote: "Sedan door or fender ... AED 400–700 per panel · Larger SUV panel ... AED 550–1,400 per panel" },
      { title: "Car Painting Cost Dubai for Panels Bumpers and Full Repaints (BodyShop.ae / Good Speed Auto Garage, Al Quoz 3)", url: "https://bodyshop.ae/car-painting-cost-dubai/", date: "2026", quote: "Door or fender ... AED 450 to 800; Bonnet ... AED 700 to 1,200" },
      { title: "Paint Refinishing Dubai (Platinum One Auto Services LLC, Al Quoz 3)", url: "https://www.platinum1auto.com/body-paint/paint-refinishing", date: "2026", quote: "Single panel respray (Sedan) from 500 AED · Single panel respray (Sedan) from 500 AED; Single panel respray (SUV) from 650 AED" },
      { title: "Car Body & Paint Repair Dubai (FixGo Auto Repairing & Maintenance LLC, Al Quoz)", url: "https://www.fixgo.ae/services/car-body-paint-repair-dubai", date: "2026", quote: "Single panel respray ... 400 to 900" },
      { title: "Car Body Repair in Dubai - Golden Horse Car Repair (Al Quoz price list)", url: "https://golden-horse.ae/services/car-body-repair/", date: "2026", quote: "Car Body panel painting ... from 600 AED" },
      { title: "Car Painting Service in DIP Dubai | Professional Auto Paint & Refinishing (Meta Mechanics)", url: "https://metamechanics.ae/?p=88888", date: "2026-05", quote: "Single panel repaint (door, fender) | 800 – 1,800" },
      { title: "Paint Correction Dubai - Polishing From AED 1,400 (Washii)", url: "https://washii.com/paint-correction", date: "2026", quote: "AED 1,400 sedan · AED 1,500 SUV" },
      { title: "Accident & Body Repair Dubai (BRITFIX Auto Repair LLC, Al Quoz 4)", url: "https://britfix.ae/blog/accident-repair-dubai", date: "2025-11", quote: "SUVs and luxury vehicles cost 30-50% more · Quality Single Panel Respray ... AED 1,500-3,000" },
      { title: "Mercedes Body Shop Dubai (MercGarage / AMF Auto Services LLC, Al Quoz 4, independent)", url: "https://mercgarage.ae/body-shop/", date: "2026", quote: "Single-panel repainting generally needs an AED 850–1,600 budget" },
      { title: "BMW Accident Repair Dubai (Auto Repair UAE / Good Speed Auto Garage)", url: "https://autorepairuae.com/bmw-repair-dubai/accident-repair/", date: "2026", quote: "Panel repair and paint | AED 900 to 2,800 per panel" },
    ],
  },
  panel_paint: {
    unit: "panel",
    A: [400, 1200],
    B: [500, 1400],
    C: [550, 1400],
    D: [850, 3000],
    sources: [
      { title: "Car Painting Dubai and Panel Respray Prices (Wrapping.ae / Good Speed Auto Garage, Al Quoz 3)", url: "https://wrapping.ae/car-painting/", date: "2026", quote: "Sedan door or fender ... AED 400–700 per panel · Larger SUV panel ... AED 550–1,400 per panel" },
      { title: "Car Painting Cost Dubai for Panels Bumpers and Full Repaints (BodyShop.ae / Good Speed Auto Garage, Al Quoz 3)", url: "https://bodyshop.ae/car-painting-cost-dubai/", date: "2026", quote: "Door or fender ... AED 450 to 800; Bonnet ... AED 700 to 1,200" },
      { title: "Paint Refinishing Dubai (Platinum One Auto Services LLC, Al Quoz 3)", url: "https://www.platinum1auto.com/body-paint/paint-refinishing", date: "2026", quote: "Single panel respray (Sedan) from 500 AED · Single panel respray (Sedan) from 500 AED; Single panel respray (SUV) from 650 AED" },
      { title: "Car Body & Paint Repair Dubai (FixGo Auto Repairing & Maintenance LLC, Al Quoz)", url: "https://www.fixgo.ae/services/car-body-paint-repair-dubai", date: "2026", quote: "Single panel respray ... 400 to 900" },
      { title: "Car Body Repair in Dubai - Golden Horse Car Repair (Al Quoz price list)", url: "https://golden-horse.ae/services/car-body-repair/", date: "2026", quote: "Car Body panel painting ... from 600 AED" },
      { title: "Car Painting Service in DIP Dubai | Professional Auto Paint & Refinishing (Meta Mechanics)", url: "https://metamechanics.ae/?p=88888", date: "2026-05", quote: "Single panel repaint (door, fender) | 800 – 1,800" },
      { title: "Accident & Body Repair Dubai (BRITFIX Auto Repair LLC, Al Quoz 4)", url: "https://britfix.ae/blog/accident-repair-dubai", date: "2025-11", quote: "SUVs and luxury vehicles cost 30-50% more · Quality Single Panel Respray ... AED 1,500-3,000" },
      { title: "Mercedes Body Shop Dubai (MercGarage / AMF Auto Services LLC, Al Quoz 4, independent)", url: "https://mercgarage.ae/body-shop/", date: "2026", quote: "Single-panel repainting generally needs an AED 850–1,600 budget" },
      { title: "BMW Accident Repair Dubai (Auto Repair UAE / Good Speed Auto Garage)", url: "https://autorepairuae.com/bmw-repair-dubai/accident-repair/", date: "2026", quote: "Panel repair and paint | AED 900 to 2,800 per panel" },
    ],
  },
  bumper: {
    unit: "unit",
    A: [600, 1200],
    B: [600, 1200],
    C: [600, 1200],
    D: [800, 2200],
    sources: [
      { title: "Car Bumper Repair Cost in Dubai (2026 Guide) (AutoMagic, Al Quoz 1)", url: "https://www.automagic.ae/how-much-does-it-cost-to-fix-a-cars-bumper/", date: "2026-05", quote: "Plastic crack repair | AED 600 – 1,200" },
      { title: "Bumper Repair in Dubai: Repair vs Replace in Al Quoz (DX Garage)", url: "https://dxgarage.com/bumper-repair-dubai-repair-vs-replace-al-quoz/", date: "2026", quote: "Plastic welding + repaint: AED 650–1,200" },
      { title: "Car Body Shop Dubai (Auto Repair UAE / Good Speed Auto Garage, Al Quoz 3)", url: "https://autorepairuae.com/services/car-body-shop-dubai/", date: "2026", quote: "Bumper repair and refinish ... AED 620–1,525" },
      { title: "Car Body Repair in Dubai - Golden Horse Car Repair (Al Quoz price list)", url: "https://golden-horse.ae/services/car-body-repair/", date: "2026", quote: "Bumper repair ... from 600 AED" },
      { title: "Car Bumper Coming Loose in Dubai: Causes & Fast Fixes (Rapid Rev Garage, Al Quoz)", url: "https://rapidrevgarage.com/car-bumper-coming-loose/", date: "2026-08", quote: "AED 300–600 depending on the number of tab repairs needed." },
      { title: "BMW Accident Repair Dubai (Auto Repair UAE / Good Speed Auto Garage)", url: "https://autorepairuae.com/bmw-repair-dubai/accident-repair/", date: "2026", quote: "Bumper repair and repaint | AED 800 to 2,200 per bumper" },
      { title: "Mercedes Body Shop Dubai (MercGarage / AMF Auto Services LLC, Al Quoz 4, independent)", url: "https://mercgarage.ae/body-shop/", date: "2026", quote: "Repairable bumper damage: AED 900–1,800" },
    ],
  },
  bumper_new: {
    unit: "unit",
    A: [1200, 3000],
    B: [1200, 3000],
    C: [1200, 3000],
    D: [1200, 7000],
    sources: [
      { title: "Bumper Repair in Dubai: Repair vs Replace in Al Quoz (DX Garage)", url: "https://dxgarage.com/bumper-repair-dubai-repair-vs-replace-al-quoz/", date: "2026", quote: "Replacement (painted & fitted): AED 1,200–2,500+ depending on model, parts availability, and sensor housings" },
      { title: "Car Bumper Repair Cost in Dubai (2026 Guide) (AutoMagic, Al Quoz 1)", url: "https://www.automagic.ae/how-much-does-it-cost-to-fix-a-cars-bumper/", date: "2026-05", quote: "Aftermarket bumper replacement | AED 1,500 – 3,000 · OEM bumper replacement | AED 3,000 – 7,000+" },
      { title: "Car Bumper Coming Loose in Dubai: Causes & Fast Fixes (Rapid Rev Garage, Al Quoz)", url: "https://rapidrevgarage.com/car-bumper-coming-loose/", date: "2026-08", quote: "AED 800–3,500 depending on the vehicle and whether colour-matched painting is required." },
    ],
  },
  bumper_refit: {
    unit: "unit",
    A: [150, 400],
    B: [150, 400],
    C: [150, 400],
    D: [150, 400],
    sources: [
      { title: "Car Bumper Coming Loose in Dubai: Causes & Fast Fixes (Rapid Rev Garage, Al Quoz)", url: "https://rapidrevgarage.com/car-bumper-coming-loose/", date: "2026-08", quote: "New clips and screws reattach the bumper correctly. AED 150–400 for parts and labour." },
    ],
  },
  windshield: {
    unit: "job",
    A: [300, 1400],
    B: [450, 1400],
    C: [700, 1900],
    D: [900, 3800],
    sources: [
      { title: "Windshield Replacement Prices in Dubai for Vans and Commuter Cars (Express Autoglass)", url: "https://expressglass.ae/windshield-replacement-prices-in-dubai-by-vehicles/", date: "2026-09", quote: "The Sunny is our cheapest common fit: AED 300 to AED 550 aftermarket, AED 500 to AED 850 OEM. · Pajero windshield replacement costs AED 500 to AED 900 aftermarket and AED 800 to AED 1,400 for OEM." },
      { title: "Windshield Replacement Dubai: Cost, Process, Same-Day Options & ADAS Calibration (2026 Guide) (Carzilla Auto Service, Al Quoz 2)", url: "https://carzillauae.com/windshield-replacement-dubai-guide/", date: "2026", quote: "Compact & mid-size sedan (Corolla, Elantra, Civic) | 450 – 850 | 800 – 1,400 | 1,400 – 2,400 | 400 – 700 · Mainstream SUV (Prado, Patrol, Explorer) | 700 – 1,200 | 1,100 – 1,900 | 1,900 – 3,200 | 450 – 800 · Premium German saloon (3/5 Series, C/E-Class, A4/A6) | 900 – 1,600 ...; Premium SUV (X5, GLE, Q7, Cayenne, Range Rover Sport) | 1,200 – 2,200 ... · Premium German saloon ... | 1,600 – 2,900 | 2,800 – 5,000 | 500 – 1,000; Premium SUV (X5, GLE, Q7, Cayenne, Range Rover Sport) | ... | 2,000 – 3,800 | 3,500 – 6,500 | 600 – 1,200" },
      { title: "Car Windscreen Replacement (Car Care Shop, Al Satwa)", url: "https://carcareshop.ae/car-windscreen-replacement/", date: "2026", quote: "Economy cars AED 400-800 · Japanese cars AED 600-1,200 · BMW windscreen replacement AED 1,500-3,500" },
      { title: "Car Windscreen Replacement Dubai (Auto Repair UAE / Good Speed Auto Garage)", url: "https://autorepairuae.com/services/car-windscreen-replacement-dubai/", date: "2026", quote: "Standard sedan fitting is estimated at AED 620–1,145 · 2020 Toyota Camry ... AED 905 total; Standard SUV windscreen: AED 810–1,525 before VAT · 2021 Nissan Patrol ... AED 1,665 total · 2022 BMW 5 Series ... acoustic camera windscreen with camera calibration ... AED 3,240 total" },
      { title: "Car Windshield Repair in Dubai - Golden Horse", url: "https://golden-horse.ae/services/windshield-repair", date: "2026", quote: "Complete windscreen repair and replacement services: AED 650 - 1,500" },
      { title: "Windshield Crack Repair vs Replacement in the UAE: Your Complete Guide (YallaMotor)", url: "https://www.yallamotor.com/news/windshield-crack-repair-vs-replacement-in-the-uae-your-complete-guide-54518", date: "2025-09", quote: "Windshield replacement can range from AED 1,200 to 3,000, depending on the model." },
      { title: "Mercedes Body Shop Dubai (MercGarage / AMF Auto Services LLC, Al Quoz 4, independent)", url: "https://mercgarage.ae/body-shop/", date: "2026", quote: "Windshield replacement: typically AED 1,600–2,400; camera calibration extra where required" },
    ],
  },
  windshield_chip: {
    unit: "job",
    A: [150, 450],
    B: [150, 450],
    C: [150, 450],
    D: [150, 450],
    sources: [
      { title: "Car Windshield Repair in Dubai - Golden Horse", url: "https://golden-horse.ae/services/windshield-repair", date: "2026", quote: "Minor chip or crack repair: AED 150 - 250" },
      { title: "Windshield Replacement Dubai: Cost, Process, Same-Day Options & ADAS Calibration (2026 Guide) (Carzilla Auto Service, Al Quoz 2)", url: "https://carzillauae.com/windshield-replacement-dubai-guide/", date: "2026", quote: "Chip repair: AED 150 to AED 450" },
      { title: "Car Windscreen Replacement Dubai (Auto Repair UAE / Good Speed Auto Garage)", url: "https://autorepairuae.com/services/car-windscreen-replacement-dubai/", date: "2026", quote: "Small chip repair: AED 145–285 before VAT" },
      { title: "Windshield Crack Repair vs Replacement in the UAE: Your Complete Guide (YallaMotor)", url: "https://www.yallamotor.com/news/windshield-crack-repair-vs-replacement-in-the-uae-your-complete-guide-54518", date: "2025-09", quote: "Small crack repairs start from AED 200." },
      { title: "Car Windshield Replacements in Dubai, Sharjah & Abu Dhabi (Dynatrade)", url: "https://dynatrade-uae.com/car-services/windshield-replacement/", date: "2026", quote: "typically starts from AED 300, depending on the severity of the crack or chip and the location of the damage" },
    ],
  },
  headlight: {
    unit: "unit",
    A: [500, 2000],
    B: [500, 2000],
    C: [500, 2000],
    D: [1800, 4500],
    sources: [
      { title: "Headlight Restoration Dubai (SuperQuick)", url: "https://superquickcardetailers.ae/headlight-restoration", date: "2026", quote: "Restoration costs AED 250-600 vs AED 500-2,000+ per headlight for replacement. · OEM headlight assemblies can exceed AED 5,000 per side." },
      { title: "Headlight Restoration vs Replacement Dubai (SuperQuick)", url: "https://superquickcardetailers.ae/headlight-restoration-vs-replacement-dubai", date: "2026-06", quote: "OEM replacement (pair): AED 1,500 to AED 8,000+ installed." },
      { title: "Headlights - Auto Parts Market UAE (Auto Parts Market LLC-FZ, Dubai)", url: "https://autopartsmarket.ae/store/catalog/Electrical_Parts/Lighting_and_Signalling_Related_Parts/Headlights", date: "2026-12", quote: "Genuine Toyota Headlamp Assembly LH - 81170-0D841 ... 382.60 (with VAT); Halogen Headlight Assembly - TOYOTA (Right Passenger Side) 81130-48031 ... 1,261.53; Genuine Nissan Headlamp Assembly Right-Hand 26010-5RA0A ... 665.88" },
      { title: "Mercedes Headlight Repair and Replacement (MercGarage / AMF Auto Services LLC)", url: "https://mercgarage.ae/electrical/head-light/", date: "2025", quote: "LED Headlight Replacement ... AED 1,800 – AED 2,900; Adaptive / Multibeam LED Replacement ... AED 2,800 – AED 4,500" },
    ],
  },
  headlight_restore: {
    unit: "pair",
    A: [149, 300],
    B: [149, 300],
    C: [149, 300],
    D: [149, 300],
    sources: [
      { title: "Headlight Restoration vs Replacement Dubai (SuperQuick)", url: "https://superquickcardetailers.ae/headlight-restoration-vs-replacement-dubai", date: "2026-06", quote: "Restoration (both headlights): AED 149 to AED 299 at SuperQuick" },
      { title: "Headlight Restoration Dubai (SuperQuick)", url: "https://superquickcardetailers.ae/headlight-restoration", date: "2026", quote: "the standard UV sealant at AED 250 for both headlights" },
      { title: "Car Light Repair in Dubai - Golden Horse", url: "https://golden-horse.ae/services/car-light-repair/", date: "2026", quote: "Polishing and UV protection costs from AED 300." },
      { title: "How Much Does It Cost to Reupholster Car Seats in the UAE? (Exotic Car Care, Musaffah, Abu Dhabi)", url: "https://exoticcarcare.ae/car-seat-reupholstery-cost-uae/", date: "2026-11", quote: "Headlight restoration: from AED 300" },
    ],
  },
  taillight: {
    unit: "unit",
    A: [150, 800],
    B: [150, 800],
    C: [150, 800],
    D: [900, 3500],
    sources: [
      { title: "Car Back Light Repair in Dubai - Golden Horse", url: "https://golden-horse.ae/services/car-back-light-repair/", date: "2026", quote: "On average, prices range from AED 150 to AED 800." },
      { title: "Tail Light Replacement: Steps, Cost, Fines & More (dubizzle blog)", url: "https://www.dubizzle.com/blog/cars/tail-lights-replacement/", date: "2021", quote: "The tail lights cost somewhere between AED 200 and AED 700." },
      { title: "Rear Lights - Auto Parts Market UAE", url: "https://autopartsmarket.ae/store/catalog/Electrical_Parts/Lighting_and_Signalling_Related_Parts/Rear_Lights", date: "2026-12", quote: "GENUINE OEM Hyundai KIA RR Combination Outside Lamp LH 92407K0100 ... 201.27 (with VAT); GENUINE OEM Tail Light Lamp RH 92403D4610 ... 1,370.37; Genuine Toyota Camry Rear Combination Lamp Lens LH 81561-8Y003 ... 221.55" },
      { title: "BMW Tail Light Repair Dubai (BM Specialist, Al Quoz)", url: "https://bmspecialist.ae/bmw-electrical-repair-dubai/tail-light-repair/", date: "2026", quote: "AED 900 to 1,800 (OEM brand LED unit, fitted, per side); AED 1,800 to 3,500 (Genuine BMW LED unit, fitted, per side)" },
      { title: "Mercedes Tail Light Replacement Dubai (MercGarage / AMF Auto Services LLC)", url: "https://mercgarage.ae/electrical/tail-light/", date: "2025", quote: "E-Class (W212/W213), full LED assembly: AED 1,500–2,400" },
    ],
  },
  warning: {
    unit: "job",
    A: [0, 0],
    B: [0, 0],
    C: [0, 0],
    D: [0, 0],
    sources: [],
  },
  engine: {
    unit: "job",
    A: [4000, 8000],
    B: [4300, 10500],
    C: [5800, 25000],
    D: [5300, 20500],
    sources: [
      { title: "Used engines - prices (Easy Auto, UAE parts seller)", url: "https://easyauto.ae/parts/engines", date: "2026-11", quote: "Used engine, independent fitting | AED 4,000 to 8,000 on a volume Japanese car · Japanese and Korean four-cylinder (Corolla, Sunny, Elantra) | 2,500 to 6,000 · Independent fitting labour runs roughly AED 800 to 2,500 for most cars, and agency labour is a multiple of that. · Japanese V6 (Camry, Altima VQ, Pathfinder) | 3,500 to 8,000 · V8 (Land Cruiser, Patrol, American trucks) | 5,000 to 15,000 | Wide spread by condition and mileage · European premium (BMW, Mercedes, Range Rover) | 4,500 to 18,000 or more | Buy only with a written warranty" },
      { title: "Dealer or garage? What servicing a car really costs in the UAE (YallaMotor)", url: "https://www.yallamotor.com/news/car-servicing-costs-uae-dealer-vs-garage-55883", date: "2026-11", quote: "At the top of the scale, a Patrol V8 engine replacement can cost AED 15,000–25,000." },
      { title: "Nissan Patrol Repair (Mechanics)", url: "https://themechanicautos.com/nissan/nissan-patrol-repair/", date: "2026-12", quote: "Nissan Patrol Engine Replacement Cost: AED 15,000 – AED 30,000+" },
      { title: "What Does It Really Cost to Replace a Toyota Land Cruiser Engine in UAE? (PartFinder UAE blog)", url: "https://blog.thepartfinder.ae/what-does-it-really-cost-to-replace-a-toyota-land-cruiser-engine-in-uae", date: "2026-05", quote: "Japanese Imported Engine | 12,000 – 28,000 | 4,000 – 10,000 | 18,000 – 38,000 (engine | labour | total)" },
      { title: "Used engine prices in the UAE (2026, by make) (Easy Auto)", url: "https://easyauto.ae/guides/used-engine-prices-uae", date: "2026-07", quote: "| Land Rover / Range Rover | V6 & V8 petrol | 6,000–18,000+ |" },
    ],
  },
  ignition: {
    unit: "job",
    A: [200, 650],
    B: [350, 900],
    C: [500, 1200],
    D: [700, 1800],
    sources: [
      { title: "Spark plugs in Dubai: symptoms, when to change, replacement cost (2026 guide) (95 Services, Abu Hail / Al Khabaisi)", url: "https://95services.com/spark-plugs-in-dubai-symptoms-when-to-change-replacement-cost-2026-guide/", date: "2026-12", quote: "4-cylinder (Toyota Corolla, Nissan Sunny, Hyundai Elantra, Kia Cerato) | 4 | AED 200–450 ... 4-cylinder, iridium plugs (most modern cars) | 4 | AED 350–650 · 4-cylinder, iridium plugs (most modern cars) | 4 | AED 350–650 ... V6 (Nissan Patrol Y62, Toyota Land Cruiser Prado, Lexus RX) | 6 | AED 500–900 · V6 (Nissan Patrol Y62, Toyota Land Cruiser Prado, Lexus RX) | 6 | AED 500–900 ... V8 (Nissan Patrol V8, Toyota Land Cruiser, Lexus LX) | 8 | AED 700–1,200 · Luxury / performance (Mercedes, BMW, Porsche) | 4–8 | AED 800–1,800+ ... V8 (Nissan Patrol V8, Toyota Land Cruiser, Lexus LX) | 8 | AED 700–1,200" },
      { title: "Dubai Car Repair Price Index 2026: 20 Common Jobs (JAD Garage, Al Quoz 4)", url: "https://www.jadgarage.com/blog/dubai-car-repair-price-index-2026-20-common-jobs", date: "2026-07", quote: "Spark Plugs (4-cyl / 6-cyl / 8-cyl) | 300 – 1,200" },
      { title: "Toyota Engine Repair Prices (Golden Horse, Al Quoz)", url: "https://golden-horse.ae/services/toyota/toyota-engine-repair/", date: "2026", quote: "Spark plug replacement — from 190 AED · from 1 hour" },
      { title: "Car Engine Repair Dubai (Mechanics, Al Quoz 3)", url: "https://themechanicautos.com/service/engine-repair/", date: "2026", quote: "2020 Toyota Corolla (ignition coil and spark-plug set): AED 1,050" },
      { title: "Check Engine Light On in Dubai: What to Do (JAD Garage)", url: "https://www.jadgarage.com/blog/check-engine-light-on-in-dubai-what-to-do-before-you-drive", date: "2026-07", quote: "Replace spark plugs (set of 4–8) | 400–1,500" },
    ],
  },
  oil_leak: {
    unit: "job",
    A: [300, 1500],
    B: [300, 1500],
    C: [300, 1500],
    D: [600, 2200],
    sources: [
      { title: "Motor Oil Leak Repair in Dubai (Car Servicing Dubai, Ras Al Khor)", url: "https://carservicingdubai.com/motor-oil-leak-repair-dubai/", date: "2026-07", quote: "| Valve cover gasket replacement | AED 300–800 | · | Oil pan gasket replacement | AED 500–1,500 |" },
      { title: "Car Valve Cover Gasket Leak Repair (Car Garage Dubai)", url: "https://cargaragedubai.com/car-valve-cover-gasket-leak-repair/", date: "2025", quote: "On average, you can expect prices to range between AED 450 and AED 1000 at Car Garage Dubai." },
      { title: "Toyota Engine Repair Prices (Golden Horse, Al Quoz)", url: "https://golden-horse.ae/services/toyota/toyota-engine-repair/", date: "2026", quote: "Valve cover gasket replacement — from 350 AED · 1-7 hours (excluding 5% VAT)" },
      { title: "Oil Leaks in European Cars: Where They Start and What They Cost (JAD Garage)", url: "https://www.jadgarage.com/blog/oil-leaks-in-european-cars-where-they-start-and-what-they-cost", date: "2026-07", quote: "AED 600–1,200 for a four-cylinder engine, AED 1,200–2,200 for V6/V8 engines with two covers · AED 800–2,000 depending on access difficulty and subframe removal requirements" },
    ],
  },
  alternator: {
    unit: "job",
    A: [630, 2500],
    B: [630, 2500],
    C: [630, 2500],
    D: [998, 3675],
    sources: [
      { title: "Car Alternator Repair Dubai (Mechanics, Al Quoz 3)", url: "https://themechanicautos.com/service/alternator-repair/", date: "2026", quote: "Conventional alternator replacement AED 800–2,500" },
      { title: "Car Alternator Replacement Dubai (iTyreCare, Al Quoz)", url: "https://www.ityrecare.com/car-alternator-replacement-dubai", date: "2026", quote: "At iTyreCare, car alternator replacement starts from AED 630." },
      { title: "Toyota Engine Repair Prices (Golden Horse, Al Quoz)", url: "https://golden-horse.ae/services/toyota/toyota-engine-repair/", date: "2026", quote: "Replacement of engine \"attachments\" (alternator, starter) — from 650 AED · from 1 hour" },
      { title: "Dubai Car Repair Price Index 2026: 20 Common Jobs (JAD Garage, Al Quoz 4)", url: "https://www.jadgarage.com/blog/dubai-car-repair-price-index-2026-20-common-jobs", date: "2026-07", quote: "Alternator Replacement | 1,200 – 3,000" },
      { title: "BMW Alternator Repair & Replacement Dubai (BMW Garage, Al Quoz, independent)", url: "https://bmwgarage.ae/battery/alternator/", date: "2026-09", quote: "Selected remanufactured replacements from AED 997.50 including VAT (AED 950 before VAT). · Planning estimate AED 1,890–3,675 or more, including VAT." },
    ],
  },
  electrical: {
    unit: "job",
    A: [0, 0],
    B: [0, 0],
    C: [0, 0],
    D: [0, 0],
    sources: [],
  },
  engine_mount: {
    unit: "job",
    A: [500, 900],
    B: [500, 900],
    C: [500, 900],
    D: [700, 1200],
    sources: [
      { title: "Car Engine Mount Replacement & Repair Dubai (Mechanics)", url: "https://themechanicautos.com/service/engine-repair/engine-mount-replacement/", date: "2023-11", quote: "Toyota Engine Motor Mount Replacement Cost: AED 500 – AED 800; Nissan ... AED 550 – AED 900; Hyundai ... AED 500 – AED 800; Kia ... AED 550 – AED 900; Chevrolet ... AED 550 – AED 850 · Mercedes-Benz Engine Motor Mount Replacement Cost: AED 700 – AED 1,200; Lexus ... AED 700 – AED 1,200; BMW ... AED 700 – AED 1,200" },
      { title: "Replacing Damaged Engine Mounts: Signs, Cost & More (dubizzle blog)", url: "https://www.dubizzle.com/blog/cars/damaged-engine-mount/", date: "2021-11", quote: "Normally, a good mechanic takes 3 or 4 hours for the whole job and engine mounts cost around AED 350 in the UAE." },
      { title: "Corolla Engine Mount Guide (iCartea, Dubai FZCO service platform)", url: "https://www.icartea.com/en/wiki/corolla-engine-mount-guide-symptoms-smart-fixes-for-smooth-driving", date: "2025-04", quote: "Genuine Toyota parts (OEM) ... AED 850-1,200 ... Quality alternatives are available at a lower cost, ranging from AED 450-700" },
      { title: "Bad engine mount (Rapid Rev Garage, Al Quoz)", url: "https://rapidrevgarage.com/bad-engine-mount/", date: "2026-09", quote: "As a rough guide, many Dubai drivers pay between AED 300 and AED 1,500 per mount, including labor." },
    ],
  },
  head_gasket: {
    unit: "job",
    A: [1200, 3000],
    B: [2000, 4500],
    C: [3500, 7350],
    D: [5000, 9000],
    sources: [
      { title: "How Much Does Engine Head Gasket Repair Cost in Dubai? (Meta Mechanics, Dubai)", url: "https://metamechanics.ae/how-much-does-engine-head-gasket-repair-cost-in-dubai-complete-breakdown/", date: "2025-07", quote: "Small/Economy Car | 1,200 – 2,000 AED (These are labor + parts estimates.) · If the engine overheated, the head may be warped and need machining. This adds 400–1,000 AED to the bill. · Mid-Range Sedan | 2,000 – 3,500 AED (These are labor + parts estimates.) · SUV/4×4 | 3,500 – 5,000 AED (These are labor + parts estimates.) · Luxury Vehicle | 5,000 – 8,000+ AED (These are labor + parts estimates.)" },
      { title: "Car Engine Repair Dubai (Mechanics, Al Quoz 3)", url: "https://themechanicautos.com/service/engine-repair/", date: "2026", quote: "Head gasket replacement | AED 3,150–8,400 (Budget including 5% VAT) · 2015 Nissan Patrol (head-gasket replacement): Example total including 5% VAT: AED 7,350." },
    ],
  },
  cooling: {
    unit: "job",
    A: [600, 1500],
    B: [600, 1500],
    C: [600, 1500],
    D: [1150, 3500],
    sources: [
      { title: "Car Radiator Repair Dubai (Mechanics, Al Quoz 3)", url: "https://themechanicautos.com/service/radiator-repair/", date: "2026", quote: "Economy or mid-range radiator replacement: AED 600–1,500 ... A general market band for one radiator with fitting labor. · Vehicle-specific examples including 5% VAT ... Mercedes radiator replacement ... AED 1,150–3,200 ... BMW 328i radiator replacement ... AED 1,995–2,940" },
      { title: "Car Radiator Repair Dubai (iTyreCare, Al Quoz)", url: "https://www.ityrecare.com/car-radiator-repair-dubai", date: "2026-11", quote: "Full Radiator Replacement (standard car) | From AED 750 · Full Radiator Replacement (luxury/European) | From AED 1,200" },
      { title: "Dubai Car Repair Price Index 2026: 20 Common Jobs (JAD Garage, Al Quoz 4)", url: "https://www.jadgarage.com/blog/dubai-car-repair-price-index-2026-20-common-jobs", date: "2026-07", quote: "Radiator Replacement | 1,000 – 3,500" },
    ],
  },
  gearbox: {
    unit: "job",
    A: [420, 5775],
    B: [420, 5775],
    C: [420, 5775],
    D: [3000, 8000],
    worst: { A: 8300, B: 8300, C: 12800, D: 14800 },
    sources: [
      { title: "Gearbox & Transmission Repair in Dubai (Mechanics, Al Quoz 3)", url: "https://themechanicautos.com/service/transmission-repair/", date: "2026", quote: "Solenoid or sensor replacement: AED 420–1,260 ... Valve body or mechatronic repair: AED 2,100–5,775 (5% VAT included)" },
      { title: "The Cost of Gearbox Repair Vs. Gearbox Replacement in Dubai (Super5 Auto)", url: "https://www.super5gearbox.com/The-Cost-of-Gearbox-Repair-Vs-Gearbox-Replacement-in-Dubai-id49062665.html", date: "2026-02", quote: "Solenoid Replacement | 500 - 1,500 ... Valve Body Repair | 800 - 2,000" },
      { title: "Car Repair and Annual Maintenance Costs in Dubai (BRITFIX Auto Services, Al Quoz 4)", url: "https://britfix.ae/blog/car-repair-cost-dubai", date: "2025-01", quote: "mechatronic unit repair AED 3,000-8,000," },
      { title: "Automatic Gearbox UAE Price (FindMyParto, Sharjah parts marketplace)", url: "https://findmyparto.com/popular-parts/automatic-gearbox-uae-price", date: "2025", quote: "Corolla (2007–2018) Aisin U341E 4-speed 2,200 – 4,000 [used] 4,000 – 6,500 [reconditioned]; Corolla (2019+) CVT 3,500 – 6,500 | 6,000 – 9,500; Sunny / Sentra (auto) 2,500 – 5,500 | 5,200 – 7,800; Hyundai Sonata / Elantra 2,200 – 5,500 | 4,500 – 8,000 · All prices exclude workshop fitting labour (typically AED 500–1,800 depending on model). · Camry (2006–2017) Aisin U660E 6-speed 2,800 – 5,500 | 5,000 – 8,500; X-Trail / Murano Jatco JF011E CVT 3,000 – 6,500 | 5,500 – 9,000 · Land Cruiser 200 Aisin AB60F 6-speed 5,500 – 11,000 | 9,500 – 16,000; Prado 150 3,500 – 7,500 | 6,500 – 11,500; Fortuner / HiLux Auto 2,500 – 5,500 | 4,500 – 8,500; Patrol Y62 Jatco RE7R01A 4,500 – 9,000 | 8,500 – 14,000 · X5 / X6 (F15/F16) ZF 8HP70/8HP75 8-speed 6,000 – 13,000 | 11,000 – 18,000; C/E Class 7G-Tronic 5,000 – 11,000 | 9,500 – 16,000; GLE / ML 6,000 – 13,000 | 11,000 – 18,000" },
      { title: "Gearboxes - prices & suppliers (Easy Auto, UAE parts seller)", url: "https://easyauto.ae/parts/gearboxes", date: "2026-11", quote: "Fitting a gearbox is usually AED 700 to 2,000 in independent labour · Conventional automatic, Japanese and Korean | 2,000 to 6,500 | 4,000 to 9,000 (used | rebuilt); CVT 2,500 to 7,000 | 4,500 to 10,000 · European automatic (ZF, 7G and 9G, DSG) | 4,000 to 12,000 or more | 7,000 to 16,000 or more" },
    ],
  },
  gearbox_service: {
    unit: "job",
    A: [263, 630],
    B: [263, 630],
    C: [263, 630],
    D: [600, 1800],
    sources: [
      { title: "Gearbox & Transmission Repair in Dubai (Mechanics, Al Quoz 3)", url: "https://themechanicautos.com/service/transmission-repair/", date: "2026", quote: "Fluid and filter service: AED 262.50–630 ... 2012 Toyota Corolla: AED 525 (Example total including 5% VAT)" },
      { title: "Dealer or garage? What servicing a car really costs in the UAE (YallaMotor)", url: "https://www.yallamotor.com/news/car-servicing-costs-uae-dealer-vs-garage-55883", date: "2026-11", quote: "A Sunny CVT fluid change costs AED 280–380; skipping it risks a rebuild of AED 4,500–7,000 at a garage" },
      { title: "Dubai Car Repair Price Index 2026: 20 Common Jobs (JAD Garage, Al Quoz 4)", url: "https://www.jadgarage.com/blog/dubai-car-repair-price-index-2026-20-common-jobs", date: "2026-07", quote: "Gearbox Oil Change (Auto) | 600 – 1,800 | ZF 8-speed and dual-clutch (DSG, PDK) require specific fluids and procedures" },
      { title: "Car Repair and Annual Maintenance Costs in Dubai (BRITFIX Auto Services, Al Quoz 4)", url: "https://britfix.ae/blog/car-repair-cost-dubai", date: "2025-01", quote: "Automatic transmission service AED 800-1,500, mechatronic unit repair AED 3,000-8,000," },
    ],
  },
  gearbox_leak: {
    unit: "job",
    A: [400, 1200],
    B: [400, 1200],
    C: [400, 1200],
    D: [400, 1200],
    sources: [
      { title: "The Cost of Gearbox Repair Vs. Gearbox Replacement in Dubai (Super5 Auto)", url: "https://www.super5gearbox.com/The-Cost-of-Gearbox-Repair-Vs-Gearbox-Replacement-in-Dubai-id49062665.html", date: "2026-02", quote: "Fluid Change and Seal Repair | 600 - 1,200 · Seals, gaskets, and bearings may range from AED 300 to AED 1,500." },
      { title: "Gearbox Repair in Dubai (Procto, Al Quoz)", url: "https://procto.ae/gearbox-repair.html", date: "2026", quote: "Gearbox leak repair | from 400 AED | 2h." },
      { title: "Volkswagen Gearbox Repair (Volkswagen Repair Dubai, Al Quoz 3)", url: "https://vwrepairdubai.com/volkswagen-gearbox-repair/", date: "2026", quote: "Transmission leak repair | AED 1,500 to 3,000+" },
    ],
  },
  ac: {
    unit: "job",
    A: [250, 2625],
    B: [250, 2625],
    C: [350, 3500],
    D: [600, 4725],
    sources: [
      { title: "Car AC Gas Refill in Dubai: R134a vs R1234yf and Real Cost (JAD Garage)", url: "https://www.jadgarage.com/blog/car-ac-gas-refill-in-dubai-r134a-vs-r1234yf-and-real-cost", date: "2026-07", quote: "R134a recharge (standard sedans, 450–600g): 250–400 AED including labour, vacuum and performance test · Leak detection (UV dye + electronic sniffer): 150–250 AED additional · R134a recharge (large SUVs, 700–900g): 350–500 AED · R1234yf recharge (standard sedans, 400–550g): 600–900 AED ... R1234yf recharge (luxury SUVs, 650–850g): 900–1,200 AED" },
      { title: "Dubai Car Repair Price Index 2026: 20 Common Jobs (JAD Garage, Al Quoz 4)", url: "https://www.jadgarage.com/blog/dubai-car-repair-price-index-2026-20-common-jobs", date: "2026-07", quote: "AC Gas Recharge | 200 – 500 | R1234yf refrigerant (post-2017 models) costs more; includes leak test · AC Compressor Replacement | 1,800 – 4,500 | Includes receiver-drier, evacuation and recharge" },
      { title: "Car AC Repair Dubai (Mechanics, Al Quoz 3)", url: "https://themechanicautos.com/service/car-ac-repair/", date: "2026", quote: "R134a refill: AED 160–420 per vehicle, including 5% VAT. ... 2018 Toyota Corolla: Example total including 5% VAT: AED 315. · Toyota, Nissan, Honda, Hyundai and Kia mainstream petrol models: AED 1,260–2,625 including 5% VAT · 2019 Nissan Altima: Example total including 5% VAT: AED 2,520. · BMW, Mercedes-Benz and selected Lexus conventional systems: AED 2,100–4,725 including 5% VAT" },
      { title: "Car AC Repair Dubai (iTyreCare)", url: "https://www.ityrecare.com/car-ac-repair-dubai-guide", date: "2026-10", quote: "AC gas refill, R-134a | From AED 150; AC gas refill, R-1234yf | From AED 550; AC leak detection | From AED 200" },
      { title: "Car AC Compressor Cost Dubai by Make and Repair (Car AC Heroes, inside AMF Auto Services, Al Quoz 4)", url: "https://caracheroes.com/guides/ac-compressor-replacement-cost-dubai/", date: "2026-09", quote: "AED 1,200–2,500 (Toyota Corolla, Camry, Honda Civic, Accord, Nissan Sunny, Hyundai Elantra) · Land Cruiser, Patrol and large SUVs with rear AC: AED 2,000–3,500 (Land Cruiser, Patrol, Tahoe, large family SUVs) · BMW and Mercedes-Benz: AED 2,000–4,500; Range Rover and selected luxury models: AED 3,000–6,500+" },
      { title: "Car AC Compressor Repair & Replacement Dubai (iTyreCare)", url: "https://www.ityrecare.com/car-ac-compressor-solutions-in-dubai", date: "2026-11", quote: "Toyota Camry / Corolla | From AED 900 | Aftermarket available (All prices include labour and system recharge.) · Hyundai Tucson / Sonata | From AED 850 | Aftermarket available · Nissan Patrol / Pathfinder | From AED 1,200 ... Land Cruiser / Prado | From AED 1,200 ... GMC Yukon / Suburban | From AED 1,300" },
    ],
  },
  ac_recharge: {
    unit: "job",
    A: [250, 400],
    B: [250, 400],
    C: [350, 500],
    D: [600, 1200],
    sources: [
      { title: "Car AC Gas Refill in Dubai: R134a vs R1234yf and Real Cost (JAD Garage)", url: "https://www.jadgarage.com/blog/car-ac-gas-refill-in-dubai-r134a-vs-r1234yf-and-real-cost", date: "2026-07", quote: "R134a recharge (standard sedans, 450–600g): 250–400 AED including labour, vacuum and performance test · Leak detection (UV dye + electronic sniffer): 150–250 AED additional · R134a recharge (large SUVs, 700–900g): 350–500 AED · R1234yf recharge (standard sedans, 400–550g): 600–900 AED ... R1234yf recharge (luxury SUVs, 650–850g): 900–1,200 AED" },
      { title: "Dubai Car Repair Price Index 2026: 20 Common Jobs (JAD Garage, Al Quoz 4)", url: "https://www.jadgarage.com/blog/dubai-car-repair-price-index-2026-20-common-jobs", date: "2026-07", quote: "AC Gas Recharge | 200 – 500 | R1234yf refrigerant (post-2017 models) costs more; includes leak test" },
      { title: "Car AC Repair Dubai (Mechanics, Al Quoz 3)", url: "https://themechanicautos.com/service/car-ac-repair/", date: "2026", quote: "R134a refill: AED 160–420 per vehicle, including 5% VAT. ... 2018 Toyota Corolla: Example total including 5% VAT: AED 315." },
      { title: "Car AC Repair Dubai (iTyreCare)", url: "https://www.ityrecare.com/car-ac-repair-dubai-guide", date: "2026-10", quote: "AC gas refill, R-134a | From AED 150; AC gas refill, R-1234yf | From AED 550; AC leak detection | From AED 200" },
    ],
  },
  shocks: {
    unit: "pair",
    A: [525, 1680],
    B: [525, 1680],
    C: [1000, 2000],
    D: [1200, 3500],
    sources: [
      { title: "Car Suspension Repair Dubai (Mechanics, Al Quoz 3)", url: "https://themechanicautos.com/service/suspension-repair/", date: "2026", quote: "Conventional shock replacement | AED 525–1,680 per axle pair" },
      { title: "Car Shock Absorber Replacement Dubai (Mechanics, Al Quoz 3)", url: "https://themechanicautos.com/service/shock-absorber-replacement/", date: "2026", quote: "AED 525–1,680 for a conventional pair (Market planning estimate for two standard shocks and routine fitting, including a 5% VAT allowance.)" },
      { title: "Everything You Need To Know About Car Suspension (dubizzle blog)", url: "https://www.dubizzle.com/blog/cars/car-suspension-types-maintenance/", date: "2026", quote: "The replacement of shocks and struts cost around AED 850 to AED 1000 for a regular vehicle, and AED 1500 or more for luxury or sport vehicles." },
      { title: "Car Repair and Annual Maintenance Costs in Dubai (BRITFIX Auto Services, Al Quoz 4)", url: "https://britfix.ae/blog/car-repair-cost-dubai", date: "2025-01", quote: "Shock absorbers AED 800-2,500 per pair, control arms AED 600-1,800, air suspension compressor AED 2,500-5,000," },
      { title: "Car Shock Absorber Replacement in Dubai (Golden Horse)", url: "https://golden-horse.ae/services/shock-absorber-replacement/", date: "2026", quote: "Replacements start from AED 350; full sets cost more. (All prices are quoted excluding 5% VAT)" },
      { title: "Suspension Repair Dubai (FixGo, Al Quoz)", url: "https://fixgo.ae/services/suspension-repair-dubai", date: "2026", quote: "Shock absorber or strut (per unit) | 150 to 500 | 1 to 2 hours ... AED, indicative starting ranges (before VAT)" },
      { title: "Nissan Patrol Repair (Mechanics)", url: "https://themechanicautos.com/nissan/nissan-patrol-repair/", date: "2026-12", quote: "Nissan Patrol Rear Shock Absorber Replacement Cost: AED 1,000 – AED 2,000" },
      { title: "Shock Absorbers UAE Price (FindMyParto, Sharjah parts marketplace)", url: "https://findmyparto.com/popular-parts/shock-absorbers-uae-price/", date: "2025", quote: "Toyota Land Cruiser / Prado | 300 – 700 | 350 – 800 (front | rear, per unit, aftermarket); Nissan Patrol Y61/Y62 | 350 – 750 | 400 – 800" },
      { title: "Suspension repair cost in Dubai for European cars (JAD Garage)", url: "https://www.jadgarage.com/blog/suspension-repair-cost-in-dubai-for-european-cars", date: "2026-08", quote: "typically costs 1,200-2,500 AED per axle in Dubai, depending on the model (BMW shock absorbers; price includes labour)" },
      { title: "Dubai Car Repair Price Index 2026: 20 Common Jobs (JAD Garage, Al Quoz 4)", url: "https://www.jadgarage.com/blog/dubai-car-repair-price-index-2026-20-common-jobs", date: "2026-07", quote: "Front Shock Absorbers (pair) | 1,200 – 3,500 | Adaptive/electronic dampers (BMW, Audi, Mercedes) cost 2,500–3,500 AED" },
    ],
  },
  arm_bushes: {
    unit: "pair",
    A: [700, 2000],
    B: [700, 2000],
    C: [700, 2000],
    D: [1100, 2500],
    sources: [
      { title: "Car Suspension Repair in Dubai (Golden Horse, Al Quoz 3)", url: "https://golden-horse.ae/services/suspension-repair/", date: "2026", quote: "Replacement of lower arms (2 pcs) — from 700 AED · from 2 hours (prices excluding 5% VAT)" },
      { title: "Dubai Car Repair Price Index 2026: 20 Common Jobs (JAD Garage, Al Quoz 4)", url: "https://www.jadgarage.com/blog/dubai-car-repair-price-index-2026-20-common-jobs", date: "2026-07", quote: "Control Arm Bushings (front, both sides) | 800 – 2,000 | Polyurethane bushings last longer in heat; includes alignment" },
      { title: "Car Control Arm Replacement Dubai (Mechanics, Al Quoz 3)", url: "https://themechanicautos.com/service/control-arm-replacement/", date: "2026", quote: "Two arm replacements ... Example total: AED 1,680 (two arms at AED 735 each plus one AED 210 alignment, incl. 5% VAT) · AED 420–1,050 per eligible arm (bushing-only replacement, incl. 5% VAT)" },
      { title: "Suspension Repair Dubai (FixGo, Al Quoz)", url: "https://fixgo.ae/services/suspension-repair-dubai", date: "2026", quote: "Control arm replacement | 400 to 1,200 | 2 to 3 hours ... AED, indicative starting ranges (before VAT)" },
      { title: "BMW X5 Control Arm Replacement Dubai (BMW Garage, Al Quoz, independent)", url: "https://bmwgarage.ae/x5/control-arm/", date: "2026", quote: "E70 (2007–2013): AED 1,100 – 1,400 (front pair) ... F15 (2014–2018): AED 1,300 – 1,600 ... G05 (2019–Present): AED 1,500 – 1,850" },
      { title: "Range Rover Sport Control Arm Bushing Replacement Dubai (rangeroverspecialist.ae)", url: "https://rangeroverspecialist.ae/sport/control-arm-bushing/", date: "2026", quote: "Prices usually fall between AED 800 and AED 2,500, depending on the type of bushings, labor," },
    ],
  },
  ball_joint: {
    unit: "side",
    A: [250, 735],
    B: [250, 735],
    C: [250, 735],
    D: [350, 900],
    sources: [
      { title: "Car Suspension Repair Dubai (Mechanics, Al Quoz 3)", url: "https://themechanicautos.com/service/suspension-repair/", date: "2026", quote: "Ball joint replacement | AED 262.50–735 per joint" },
      { title: "Suspension Repair Dubai (FixGo, Al Quoz)", url: "https://fixgo.ae/services/suspension-repair-dubai", date: "2026", quote: "Ball joint replacement | 250 to 700 | 1 to 2 hours ... AED, indicative starting ranges (before VAT)" },
      { title: "Suspension repair cost in Dubai for European cars (JAD Garage)", url: "https://www.jadgarage.com/blog/suspension-repair-cost-in-dubai-for-european-cars", date: "2026-08", quote: "Ball joint replacement (single): 350-900 AED" },
    ],
  },
  link_rods: {
    unit: "pair",
    A: [250, 600],
    B: [250, 600],
    C: [250, 600],
    D: [250, 600],
    sources: [
      { title: "Suspension repair cost in Dubai for European cars (JAD Garage)", url: "https://www.jadgarage.com/blog/suspension-repair-cost-in-dubai-for-european-cars", date: "2026-08", quote: "Anti-roll bar link (pair): 250-600 AED" },
      { title: "Car Suspension Repair in Dubai (Golden Horse, Al Quoz 3)", url: "https://golden-horse.ae/services/suspension-repair/", date: "2026", quote: "Stabilizer struts replacement (2 pcs) — from 250 AED · from 1 hour" },
      { title: "Suspension Repair Dubai (FixGo, Al Quoz)", url: "https://fixgo.ae/services/suspension-repair-dubai", date: "2026", quote: "Bush / anti-roll bar link replacement | from 150 | 1 to 2 hours" },
    ],
  },
  tie_rod_ends: {
    unit: "side",
    A: [350, 800],
    B: [350, 800],
    C: [400, 1365],
    D: [600, 1900],
    sources: [
      { title: "Car Steering Repair Dubai (iTyreCare, Al Quoz)", url: "https://www.ityrecare.com/car-steering-repair-dubai", date: "2026", quote: "Tie Rod End Replacement (incl. wheel alignment) | From AED 350 ... *Starting prices, VAT included." },
      { title: "Car Steering Repair Dubai (Mechanics, Al Quoz 3)", url: "https://themechanicautos.com/service/steering-repair/", date: "2026", quote: "Outer tie rod end replacement: Around AED 370 onwards for end replacement." },
      { title: "Tie Rod Replacement Service in Dubai (Mechanics)", url: "https://themechanicautos.com/service/steering-repair/tie-rod/", date: "2023-11", quote: "Toyota Tie Rod End Replacement Cost: 400 – 800 AED ... Nissan Tie Rod Replacement Cost: 400 – 800 AED ... Hyundai Tie Rod Replacement Cost: 350 – 750 AED ... Kia Tie Rod Replacement Cost: 350 – 750 AED · BMW Tie Rod Replacement Cost: 600 – 1,200 AED ... Mercedes-Benz Tie Rod Replacement Cost: 650 – 1,300 AED ... Lexus Tie Rod Replacement Cost: 600 – 1,200 AED" },
      { title: "Car Steering Repair Services in Dubai (Tyre Experts / F&T Auto Services, Dubai)", url: "https://tyreexperts.ae/services/steering-system-repair", date: "2026", quote: "Minor problems like replacing tie rod ends or steering linkages may cost around AED 300 to AED 800," },
      { title: "GMC Steering Repair in Dubai (Auto Repair UAE / Good Speed Auto Garage, Al Quoz 3)", url: "https://autorepairuae.com/gmc-repair-dubai/steering-repair/", date: "2026-08", quote: "Outer tie-rod end | AED 630 to 1,365 per side | Part, fitting, basic checks, and VAT" },
      { title: "BMW Steering Repair Dubai (Auto Repair UAE, Al Quoz 3)", url: "https://autorepairuae.com/bmw-repair-dubai/steering-repair/", date: "2026", quote: "Tie rod or steering joint repair | AED 650 to 1,900 ... 2016 BMW 320i tie-rod repair | AED 1,250 | Replacement of one worn outer tie-rod end, fitting labor, steering play check and wheel alignment." },
      { title: "Mercedes Steering Repair Dubai (Auto Repair UAE, Al Quoz 3)", url: "https://autorepairuae.com/mercedes-repair-dubai/steering-repair/", date: "2026-08", quote: "Tie rod replacement | AED 650 to 1,400 per side ... 2020 Mercedes C-Class tie rod replacement | Example total AED 1,150" },
      { title: "Land Rover Steering Repair Dubai (Auto Repair UAE, Al Quoz 3)", url: "https://autorepairuae.com/land-rover-repair-dubai/steering-repair/", date: "2026-09", quote: "Outer tie-rod ends, pair | AED 900 to 1,700" },
    ],
  },
  rack_boots: {
    unit: "side",
    A: [200, 500],
    B: [200, 500],
    C: [200, 500],
    D: [200, 500],
    sources: [
      { title: "Bad steering rack: symptoms and repair cost (Rapid Rev Garage, Al Quoz Industrial Area 2)", url: "https://rapidrevgarage.com/bad-steering-rack/", date: "2026-10", quote: "Boot replacement: around AED 200 to 500 per side" },
    ],
  },
  cv_boot: {
    unit: "side",
    A: [150, 1200],
    B: [150, 1200],
    C: [150, 1200],
    D: [150, 1200],
    sources: [
      { title: "Front & rear CV axle and boot service (Marwat Garage, Ajman Industrial Area 2)", url: "https://marwatgarage.com/front-rear-cv-constant-velocity-axle-service-boot-service/", date: "2026", quote: "what could have been a AED 150 CV boot replacement has become an AED 900 full axle replacement" },
      { title: "Car axle & driveshaft repair services in Dubai (Meta Mechanics, DIP 2)", url: "https://metamechanics.ae/car-axle-driveshaft-repair-services-in-dubai-uae-keeping-you-moving-safely/", date: "2025-10", quote: "CV Joint/Boot Service ... Service Cost: AED 600-1200" },
      { title: "Axle Repair in Dubai (Golden Horse, Al Quoz 3)", url: "https://golden-horse.ae/services/axle-repair/", date: "2026", quote: "Axle repair — from 350 AED ... All prices are quoted excluding 5% VAT, which will be added at the time of invoicing." },
    ],
  },
  steering_rack: {
    unit: "job",
    A: [600, 2000],
    B: [600, 2000],
    C: [600, 2000],
    D: [1800, 5800],
    sources: [
      { title: "Car Steering Repair Dubai (iTyreCare, Al Quoz)", url: "https://www.ityrecare.com/car-steering-repair-dubai", date: "2026", quote: "Rack & Pinion Repair | From AED 600 ... *Starting prices, VAT included." },
      { title: "Car Steering Repair Dubai (Mechanics, Al Quoz 3)", url: "https://themechanicautos.com/service/steering-repair/", date: "2026", quote: "Rack-and-pinion repair: Around AED 630 onwards per rack." },
      { title: "Bad steering rack: symptoms and repair cost (Rapid Rev Garage, Al Quoz Industrial Area 2)", url: "https://rapidrevgarage.com/bad-steering-rack/", date: "2026-10", quote: "Rack reseal or rebuild: around AED 800 to 2,000" },
      { title: "Car Steering System Repair in Dubai (Procto, Al Quoz)", url: "https://procto.ae/steering-wheel-repair.html", date: "2026", quote: "Steering rack repair / replacement | From 400 AED | 2h (Spare parts and consumables are charged separately.)" },
      { title: "Mercedes Steering Repair Dubai (Auto Repair UAE, Al Quoz 3)", url: "https://autorepairuae.com/mercedes-repair-dubai/steering-repair/", date: "2026-08", quote: "Steering rack repair or replacement | AED 1,800 to 4,500 ... 2019 Mercedes GLC steering rack repair | Example total AED 3,600" },
      { title: "Land Rover Steering Repair Dubai (Auto Repair UAE, Al Quoz 3)", url: "https://autorepairuae.com/land-rover-repair-dubai/steering-repair/", date: "2026-09", quote: "A typical rack repair is estimated at AED 2,800 to AED 5,800. ... 2018 Range Rover Sport steering rack repair | Estimated total: AED 4,800" },
    ],
  },
  brake_fluid: {
    unit: "job",
    A: [80, 400],
    B: [80, 400],
    C: [80, 400],
    D: [80, 400],
    sources: [
      { title: "Car Brake Repair & Pad Replacement Dubai (iTyreCare)", url: "https://www.ityrecare.com/brake-pad-replacement-service-dubai", date: "2026", quote: "Brake Fluid Change | From AED 80 | Brake fluid flush & replacement (Prices include VAT.)" },
      { title: "Brake Repair in Dubai (Golden Horse)", url: "https://golden-horse.ae/services/brakes-repair/", date: "2026", quote: "Brake fluid replacement — from 190 AED · from 1 hour (excluding 5% VAT)" },
      { title: "Car Repair and Annual Maintenance Costs in Dubai (BRITFIX Auto Services, Al Quoz 4)", url: "https://britfix.ae/blog/car-repair-cost-dubai", date: "2025-01", quote: "brake fluid flush AED 200-400, complete brake overhaul AED 2,500-6,000." },
      { title: "Brake Repair Dubai (FixGo, Al Quoz)", url: "https://fixgo.ae/services/brakes-repair-dubai", date: "2026", quote: "Brake fluid flush | 120 to 250 | 45 min" },
      { title: "Car Brakes Repair in Dubai (Al Satwa Trading / New Habib Garage, Arabian Ranches)", url: "https://www.alsatwa-trading.com/services/car-brakes-repair-in-dubai", date: "2026", quote: "Brake fluid flush: AED 150-300" },
    ],
  },
  brakes: {
    unit: "job",
    A: [400, 3000],
    B: [400, 3000],
    C: [400, 3000],
    D: [400, 6000],
    sources: [
      { title: "Car Brakes Repair in Dubai (Al Satwa Trading / New Habib Garage, Arabian Ranches)", url: "https://www.alsatwa-trading.com/services/car-brakes-repair-in-dubai", date: "2026", quote: "Caliper replacement (per caliper): AED 400-1,200" },
      { title: "Brake Repair Dubai (FixGo, Al Quoz)", url: "https://fixgo.ae/services/brakes-repair-dubai", date: "2026", quote: "Caliper repair / replacement | 400 to 1,500 | 2 to 4 hours ... AED, indicative starting ranges (before VAT)" },
      { title: "Brake Repair in Dubai (Golden Horse)", url: "https://golden-horse.ae/services/brakes-repair/", date: "2026", quote: "Brake caliper replacement — from 270 AED · from 1 hour ... All prices are quoted excluding 5% VAT, which will be added at the time of invoicing." },
      { title: "ABS Module Repair & Replacement Dubai (Mechanics)", url: "https://themechanicautos.com/service/brake-repair/abs-module/", date: "2023-11", quote: "Toyota ABS Module Replacement Cost: 1,500 – 3,000 AED ... Nissan ABS Module Replacement Cost: 1,500 – 3,000 AED ... Hyundai ABS Module Replacement Cost: 1,400 – 2,800 AED ... Kia ABS Module Replacement Cost: 1,400 – 2,800 AED ... Chevrolet ABS Module Replacement Cost: 1,500 – 3,000 AED · Mercedes-Benz ABS Module Replacement Cost: 2,500 – 5,000 AED ... BMW ABS Module Replacement Cost: 2,000 – 4,000 AED ... Lexus ABS Module Replacement Cost: 2,000 – 4,000 AED" },
      { title: "ABS Repair in Dubai (Procto, Al Quoz)", url: "https://procto.ae/abs-repair.html", date: "2026", quote: "ABS Pump Replacement | from 600 AED | 3h ... ABS Valve Replacement | from 500 AED | 2.5h ... ABS System Inspection | from 200 AED | 1h" },
      { title: "Car Brake Repair & Pad Replacement Dubai (iTyreCare)", url: "https://www.ityrecare.com/brake-pad-replacement-service-dubai", date: "2026", quote: "ABS Diagnosis & Repair | From AED 150 | Diagnostic scan included" },
      { title: "ABS warning light: sensor, ring or module (JAD Garage)", url: "https://www.jadgarage.com/blog/abs-warning-light-sensor-ring-or-module", date: "2026-06", quote: "Module replacement in Dubai typically costs AED 2,500-6,000 including parts, labour and bleeding" },
      { title: "Dubai Car Repair Price Index 2026: 20 Common Jobs (JAD Garage, Al Quoz 4)", url: "https://www.jadgarage.com/blog/dubai-car-repair-price-index-2026-20-common-jobs", date: "2026-07", quote: "a failing ABS module (2,500+ AED)" },
    ],
  },
  caliper: {
    unit: "unit",
    A: [400, 1500],
    B: [400, 1500],
    C: [400, 1500],
    D: [400, 1500],
    sources: [
      { title: "Car Brakes Repair in Dubai (Al Satwa Trading / New Habib Garage, Arabian Ranches)", url: "https://www.alsatwa-trading.com/services/car-brakes-repair-in-dubai", date: "2026", quote: "Caliper replacement (per caliper): AED 400-1,200" },
      { title: "Brake Repair Dubai (FixGo, Al Quoz)", url: "https://fixgo.ae/services/brakes-repair-dubai", date: "2026", quote: "Caliper repair / replacement | 400 to 1,500 | 2 to 4 hours ... AED, indicative starting ranges (before VAT)" },
      { title: "Brake Repair in Dubai (Golden Horse)", url: "https://golden-horse.ae/services/brakes-repair/", date: "2026", quote: "Brake caliper replacement — from 270 AED · from 1 hour ... All prices are quoted excluding 5% VAT, which will be added at the time of invoicing." },
    ],
  },
  battery: {
    unit: "unit",
    A: [250, 500],
    B: [300, 650],
    C: [387, 750],
    D: [704, 1300],
    sources: [
      { title: "Dealer or garage? What servicing a car really costs in the UAE (YallaMotor)", url: "https://www.yallamotor.com/news/car-servicing-costs-uae-dealer-vs-garage-55883", date: "2026-11", quote: "Battery, garage | AED 250 | AED 500" },
      { title: "Toyota Corolla battery, Al Barsha 1 (BatteryGuru)", url: "https://batteryguru.me/toyota/corolla/battery/al-barsha-1", date: "2026-12", quote: "POWERTECH 55D23L 60Ah AED 281.65 ... AMARON 55D23L 60Ah AED 370.9 ... ENERGIZER 55D23R 60Ah AED 749; technician 'fits the new battery on the spot and recycles your old one'" },
      { title: "Car battery price in the UAE: what named UAE shops list (Easy Auto)", url: "https://easyauto.ae/guides/car-battery-price-uae", date: "2026-10", quote: "55D23L, 55D23R, 85D23L, 85D23R | 60Ah | Bekon 260.00; Eveready 358.60; Bosch 385.00 and 400.00; Varta 400.00 ... AC Delco 450.00 · 80D26L, 80D26R | 70Ah ... | Bekon 310.00; Eveready 375.80 and 401.60; Varta 410.00 ... Bosch 425.00 and 445.00; Amaron 450.00 · 100Ah | Bekon 420.00; Autopart 505.00; Eveready 599.40; Varta 660.00 and 710.00; Bosch 735.00; Amaron 760.00; AC Delco 790.00 and 960.00 · 95Ah | Power Zone 970.00; Autopart 992.40; Eveready 1,010.00; Amaron 1,090.00; Bosch 1,140.00; Varta 1,290.00; Leoch 1,300.00" },
      { title: "Toyota Camry battery, Al Barsha 1 (BatteryGuru)", url: "https://batteryguru.me/toyota/camry/battery/al-barsha-1", date: "2026-12", quote: "POWERTECH 80D26L 70Ah AED 299.5; AC DELCO 80D26R 70Ah AED 385.6; BOSCH 80D26R 70Ah AED 625; AMARON 80D26L 70Ah AED 650; ENERGIZER AED 1,599" },
      { title: "All About Car Battery Replacement Cost (dubizzle blog)", url: "https://www.dubizzle.com/blog/cars/car-battery-replacement-cost/", date: "2026", quote: "Medium/SUV (60Ah – 75Ah): AED 300 – AED 500." },
      { title: "Nissan Patrol battery, Al Barsha 1 (BatteryGuru)", url: "https://batteryguru.me/nissan/patrol/battery/al-barsha-1", date: "2026-12", quote: "POWERTECH 105D31L 100Ah AED 387; AC DELCO 115D31R 100Ah AED 549; BOSCH 115D31R 100Ah AED 740; AMARON 115D31R 100Ah AED 750; ENERGIZER AED 1,899" },
      { title: "Range Rover battery, Al Barsha 1 (BatteryGuru)", url: "https://batteryguru.me/land-rover/range-rover/battery/al-barsha-1", date: "2026-12", quote: "AUTOPARTS 95AGM 95Ah AGM 703.75; EVEREADY 95AGM 787.75; ENERGIZER 95AGM 1,899; LEOCH 95AGM R 1,899; FIAMM 80AGM 1,999" },
      { title: "BMW X5 battery, Al Barsha 1 (BatteryGuru)", url: "https://batteryguru.me/bmw/x5/battery/al-barsha-1", date: "2026-12", quote: "AUTOPARTS 95AGM 703.75; LEOCH 95AGM R 1,899; FIAMM 105AGM 2,499" },
      { title: "Varta VA-595901085-AGM 12V 95AH (Autostudio.ae)", url: "https://www.autostudio.ae/varta-va-595901085-agm-12v-95ah.html", date: "2026-12", quote: "Price Incl. Replacement per Battery AED 1,100.00 (Varta AGM 95Ah; VAT, battery fixing and disposal included; Mobile Van Fitting Charges Excluded)" },
      { title: "Dubai Car Repair Price Index 2026: 20 Common Jobs (JAD Garage, Al Quoz 4)", url: "https://www.jadgarage.com/blog/dubai-car-repair-price-index-2026-20-common-jobs", date: "2026-07", quote: "AGM batteries for start-stop systems cost 800–1,200 AED; conventional lead-acid 350–600 AED" },
    ],
  },
  exhaust: {
    unit: "job",
    A: [400, 1000],
    B: [400, 1000],
    C: [400, 1000],
    D: [400, 1000],
    sources: [
      { title: "Muffler and exhaust repair in Dubai (Easy Care Auto Service LLC, Al Quoz 3)", url: "https://ecareauto.ae/muffler-and-exhaust-repair", date: "2026", quote: "Exhaust repair from AED 400" },
      { title: "Muffler & Exhaust Repair in Dubai - Golden Horse", url: "https://golden-horse.ae/services/muffler-and-exhaust-repair/", date: "2026", quote: "Muffler & Exhaust Repair ... from 500 AED; Muffler repairs start from AED 500 depending on damage and vehicle type. · Muffler repairs start from AED 500 depending on damage and vehicle type. (All prices are quoted excluding 5% VAT)" },
      { title: "Exhaust Repair in Dubai (Dubai Car Repair, Al Quoz)", url: "https://dubaicarrepair.ae/exhaust-system-repair-in-dubai/", date: "2024", quote: "In general, exhaust repairs in Dubai will cost between AED 500 and AED 1,000." },
      { title: "Car Exhaust System (HPG Auto Repair, Dubai Investment Park 2)", url: "https://www.hpgautorepair.com/home/car-exhaust-system/services", date: "2021", quote: "Typical Price Range AED 300 - AED 4,000 Depending on vehicle & condition" },
    ],
  },
  seat: {
    unit: "seat",
    A: [150, 800],
    B: [150, 800],
    C: [150, 800],
    D: [150, 800],
    sources: [
      { title: "How Much Does It Cost to Reupholster Car Seats in the UAE? (Exotic Car Care, Musaffah, Abu Dhabi)", url: "https://exoticcarcare.ae/car-seat-reupholstery-cost-uae/", date: "2026-11", quote: "Single panel or bolster (tear repair or panel swap) | 150 to 300 | 200 to 400 | 400 to 800" },
      { title: "Desert Diamond (Dubai) - price list on Yango Maps", url: "https://maps.yango.com/org/57193218437/prices/", date: "2026-12", quote: "Car Leather Rip Repair in Dubai ... 150 AED" },
      { title: "Leather Car Seat Repair Dubai (Desert Diamond Car Care Center, Al Quoz 3)", url: "https://car-care.center/services/detailing/leather-car-seat-repair/", date: "2026", quote: "Car leather repair ... from 300 AED" },
      { title: "Car Upholstery Repair Dubai (Auto Repair UAE / Good Speed Auto Garage)", url: "https://autorepairuae.com/services/car-upholstery-repair-dubai/", date: "2026", quote: "Small leather or vinyl repair ... AED 335 to 855" },
      { title: "Car Upholstery Services in Dubai (Meta Mechanics)", url: "https://metamechanics.ae/?p=85763", date: "2025-10", quote: "Fabric Repair & Patching (AED 300-800); Leather Repair & Restoration (AED 400-1,200)" },
    ],
  },
  headliner: {
    unit: "job",
    A: [500, 1200],
    B: [500, 1400],
    C: [500, 2500],
    D: [500, 3000],
    sources: [
      { title: "Luxury Car Roof Repair Dubai (Kartal Auto, Al Quoz 3)", url: "https://kartalauto.ae/roof-repair/", date: "2026", quote: "Headliner re-gluing starts from AED 500. · Full headliner re-trim with factory fabric starts from AED 1,200." },
      { title: "Car Liner Repair In Dubai - Roof Lining (Mechanics, 352 22nd St Al Quoz 3 = Good Speed address)", url: "https://themechanicautos.com/service/car-liner-repair/", date: "2026", quote: "The repair price guide is AED 500–2,000, subject to the vehicle and work needed." },
      { title: "How Much Does Car Upholstery Cost in Dubai? Full Price Breakdown (Impact Wealth contributor piece promoting a Dubai upholstery shop)", url: "https://impactwealth.org/how-much-does-car-upholstery-cost-in-dubai-full-price-breakdown/", date: "2025-05", quote: "Typical prices range around AED 500 up to AED 1,000 for most cars · Many shops will quote roughly AED 800–1,000 for an average sedan's headliner" },
      { title: "Car Upholstery in Dubai: Types, Cost, Cleaning Tips & More (dubizzle blog)", url: "https://www.dubizzle.com/blog/cars/car-upholstery-dubai/", date: "2026", quote: "Headliner Replacement Small & Medium Cars 1,200 AED · Headliner Replacement Small & Medium Cars 1,200 AED; Headliner Replacement Large Cars 1,400 AED" },
      { title: "Car Upholstery Services in Dubai (Meta Mechanics)", url: "https://metamechanics.ae/?p=85763", date: "2025-10", quote: "Headliner Replacement (AED 800-2,500)" },
      { title: "Car Upholstery Repair Dubai (Auto Repair UAE / Good Speed Auto Garage)", url: "https://autorepairuae.com/services/car-upholstery-repair-dubai/", date: "2026", quote: "Headliner replacement ... AED 855 to 2,380" },
      { title: "Mercedes Headliner Replacement Service in Dubai (MercGarage)", url: "https://mercgarage.ae/upholstery/headliner/", date: "2025", quote: "E-Class / GLC / GLA ... 1,500 – 2,000; S-Class / GLE / GLS ... 2,200 – 3,000+" },
    ],
  },
  window: {
    unit: "door",
    A: [300, 1500],
    B: [300, 1500],
    C: [300, 1500],
    D: [300, 1500],
    sources: [
      { title: "Power Windows Stop Working: Causes and Dubai Fixes (Rapid Rev Garage, Al Quoz)", url: "https://rapidrevgarage.com/power-windows-stop-working/", date: "2026-09", quote: "Window motor replacement: AED 300–800; Window regulator replacement: AED 400–900; Motor and regulator assembly: AED 600–1,400 · Window motor replacement | AED 300–800 ... Window regulator replacement | AED 400–900 ... Motor and regulator assembly | AED 600–1,400 · falls in the AED 600–900 range for parts and labour" },
      { title: "Car Power Window Repair Dubai From AED 200 (iTyreCare, Al Quoz)", url: "https://www.ityrecare.com/car-power-window-repair", date: "2026", quote: "Window regulator replacement | From AED 500; Power window motor replacement | From AED 525 · Window regulator replacement | From AED 500 ... Power window motor replacement | From AED 525" },
      { title: "Car Door Interior Repair Services in Dubai Guide (Auto Repair UAE)", url: "https://autorepairuae.com/advisor/car-door-interior-repair-services/", date: "2026-09", quote: "Window regulator or motor work ... AED 450 to 1,800" },
      { title: "Power windows move slowly (Rapid Rev Garage, Al Quoz)", url: "https://rapidrevgarage.com/power-windows-move-slowly/", date: "2026-09", quote: "Regulator replacement (with motor): AED 500–1,500" },
    ],
  },
  fuel_tank: {
    unit: "job",
    A: [750, 4000],
    B: [750, 4000],
    C: [750, 4000],
    D: [750, 4000],
    sources: [
      { title: "Car Gas Tank Repair in Dubai (Golden Horse, Al Quoz 3)", url: "https://golden-horse.ae/services/car-gas-tank-repair/", date: "2026", quote: "Gas tank repair — from 750 AED ... All prices are quoted excluding 5% VAT, which will be added at the time of invoicing." },
      { title: "Is it safe to drive with a fuel leak? (Car Garage Expert, Al Quoz; a Rapid Rev Garage project)", url: "https://cargarageexpert.com/is-it-safe-to-drive-with-a-fuel-leak/", date: "2026-04", quote: "Fuel tank crack/leak | 800 – 2500+ | High ... Full Car Fuel Tank Repair | 1000 – 4000+ | Complex" },
    ],
  },
  diagnosis: {
    unit: "job",
    A: [100, 400],
    B: [100, 400],
    C: [100, 400],
    D: [250, 500],
    sources: [
      { title: "Car Computer Diagnostics Dubai (FixGo, Al Quoz)", url: "https://www.fixgo.ae/services/car-computer-diagnostics-dubai", date: "2026", quote: "Basic OBD scan (engine codes) | from 100 | 20 to 30 min; Full multi-system scan (all modules) | 150 to 300 | 30 to 60 min (before VAT) · Specialist / European brand diagnosis | 250 to 500 | 1 to 2 hours" },
      { title: "Car Repair and Annual Maintenance Costs in Dubai (BRITFIX Auto Services, Al Quoz 4)", url: "https://britfix.ae/blog/car-repair-cost-dubai", date: "2025-01", quote: "Basic OBD scan AED 50-150, comprehensive diagnostics AED 150-350, · brand-specific diagnostics (like SDD, STAR, ISTA) AED 250-500." },
      { title: "Dubai Car Repair Price Index 2026: 20 Common Jobs (JAD Garage, Al Quoz 4)", url: "https://www.jadgarage.com/blog/dubai-car-repair-price-index-2026-20-common-jobs", date: "2026-07", quote: "Diagnostic Scan (OBD + Manufacturer Protocol) | 150 – 400 | Includes fault-code read, live data and system health report" },
      { title: "Car Engine Repair Dubai (Mechanics, Al Quoz 3)", url: "https://themechanicautos.com/service/engine-repair/", date: "2026", quote: "Paid computer diagnosis | From AED 157.50 (Budget including 5% VAT)" },
    ],
  },
};
