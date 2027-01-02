// French interface text: what the photos of a car show (i18n-seen.ts).
import type { SeenKey } from './i18n-seen.ts';

export const FR_SEEN: Record<SeenKey, string> = {
  'ph.line': "{n|one:# photo analysée|other:# photos analysées} par l'IA : {what}.",
  'ph.none': 'aucun choc visible',
  'ph.marks': 'aucun choc, quelques marques',
  'ph.airbags': 'airbags déclenchés',
  'ph.front.light': "choc léger à l'avant",
  'ph.front.hard': "choc fort à l'avant",
  'ph.rear.light': "choc léger à l'arrière",
  'ph.rear.hard': "choc fort à l'arrière",
  'ph.side.light': 'choc léger sur un côté',
  'ph.side.hard': 'choc fort sur un côté',
  'ph.sides.light': 'chocs légers sur les deux côtés',
  'ph.sides.hard': 'choc fort sur les côtés',
  'ph.roof.light': 'choc léger sur le toit',
  'ph.roof.hard': 'choc fort sur le toit',
  'ph.at.front': "à l'avant",
  'ph.at.rear': "à l'arrière",
  'ph.at.side': 'sur le côté',
  'ph.at.roof': 'sur le toit',
  'ph.the.front': "l'avant",
  'ph.the.rear': "l'arrière",
  'ph.the.side': 'les deux côtés',
  'ph.the.roof': 'le toit',
  'ph.the.under': 'le dessous',
  'ph.part': 'Vu sur les photos',
  'ph.goes': 'Va avec : {hit}',
  'ph.bags': 'Airbags déclenchés, vus sur les photos',
  'ph.hit.d':
    "Ses photos ne suffisent pas pour juger {places}, où {house} déclare un choc : Raynlens compte un choc léger. S'il est fort, comptez plutôt {aed} de réparations, et {max} d'enchère max.",
  'ph.hit.none':
    "Ses photos ne suffisent pas pour juger {places}, où {house} déclare un choc : Raynlens compte un choc léger. S'il est fort, comptez plutôt {aed} de réparations.",
  'ph.hit.no':
    "Ses photos ne suffisent pas pour juger {places}, où {house} déclare un choc : Raynlens compte un choc léger. S'il est fort, comptez plutôt {aed} de réparations : la voiture ne laisse alors aucun profit.",
  'w.heavy.t': 'Dégâts lourds',
  'w.heavy.d': "{house} déclare : {words}. Faites voir la voiture par un garage avant d'enchérir.",
  'w.heavy.seen': "{words}. Faites voir la voiture par un garage avant d'enchérir.",
  'w.seenHard.t': 'Choc fort sur les photos',
  'w.seenHard.d':
    "Sur ses photos, l'IA voit : {what}. Les réparations en tiennent compte, mais le démontage peut en révéler d'autres : faites voir la voiture par un carrossier avant d'enchérir.",
  'w.seenNone.t': 'Choc déclaré, pas visible sur les photos',
  'w.seenNone.d': "{house} déclare un choc {where}, et ses photos n'en montrent pas : il est léger, ou déjà réparé. Raynlens ne le compte pas : vérifiez-le avant d'enchérir.",
  'ok.sound': 'Aucun choc visible sur ses photos',
  'tc.repSeen': "Pas de rapport d'inspection : les dommages déclarés ou vus sur les photos, et ce qu'il faut d'habitude à cet âge pour le contrôle technique, entre {low} et {high}.",
  'rp.seen':
    "Pour tout réparer : les dommages que déclare {house} ou que montrent les photos, au prix habituel de tels dommages, et ce qu'il faut d'habitude aux voitures de son âge. Entre {low} et {high}. Pas de rapport d'inspection : voyez la voiture avant d'enchérir.",
  'run.rep.seen': "Pour le contrôle technique : ses dommages, déclarés ou vus sur les photos, et l'habituel à son âge",
  'w.noReport.seen':
    "{house} ne donne pas de rapport d'inspection : les réparations viennent des dommages qu'elle déclare, des photos et de l'habituel à cet âge, pas d'une inspection. Voyez la voiture avant d'enchérir.",
  'tc.repSeenHeavy': "Dégâts lourds qu'aucun prix de réparation ne couvre : {words}.",
  'rp.seenHeavy': "Dégâts lourds qu'aucun prix de réparation ne couvre : {words}. Voyez la voiture avant d'enchérir.",
  'nv.seenHeavy': "Dégâts lourds : {words}. Les prix des voitures qui roulent ne s'appliquent pas.",
  'me.rep.seen':
    "L'IA a regardé les photos de {n} voitures : où chacune est touchée, si le choc est léger ou fort, et quelles pièces sont abîmées. Sans rapport d'inspection, les photos passent avant ce que déclare la maison, partout où elles suffisent pour juger la voiture. Avec un rapport, seul un choc fort s'y ajoute. L'IA peut se tromper, et les photos ne montrent pas tout : voyez la voiture avant d'enchérir.",
};
