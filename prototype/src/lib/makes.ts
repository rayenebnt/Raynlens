// One name per make, whatever the house. They write some makes differently ("Mercedes", "Mercedes Benz",
// "Mercedes-Benz"; "JETOUR" and "Jetour"; "Great Wall" and "Greatwall"), one with a typo ("Lamborgini"), and Emirates
// Auction gives the Range Rover as a make where the others give it as a Land Rover model. With one name, the filters,
// « Mes critères », the alerts and the extension's marks find every house's cars of a make.

/** Letters and digits only, in small letters: "Mercedes-Benz" and "MERCEDES BENZ" alike. */
export const bareMake = (s: string): string =>
  s
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');

/** The name kept for a make the houses write several ways, by its bare form. */
const NAMES: Record<string, string> = {
  mercedes: 'Mercedes-Benz',
  mercedesbenz: 'Mercedes-Benz',
  jetour: 'Jetour',
  greatwall: 'Great Wall',
  lamborghini: 'Lamborghini',
  lamborgini: 'Lamborghini',
  rollsroyce: 'Rolls-Royce',
  landrover: 'Land Rover',
  rangerover: 'Land Rover',
};

/** A make as Raynlens names it: the same for every house. */
export const makeName = (make: string): string => NAMES[bareMake(make)] ?? make.trim();

const RANGE = /^range\s*rover\b/i;

/** A make and its model as Raynlens names them: a Range Rover given as a make becomes a Land Rover model. */
export function makeModel(make: string, model: string): { make: string; model: string } {
  const m = model.trim();
  return { make: makeName(make), model: bareMake(make) === 'rangerover' && !RANGE.test(m) ? `Range Rover ${m}`.trim() : m };
}

/** A car's name: make and model; a Range Rover by its model alone, as people call it. */
export const carName = (make: string, model: string): string => (RANGE.test(model) ? model : [make, model].filter(Boolean).join(' '));

/** Every way the houses write a make, in bare form: to find it in a name one of them gives (Marhaba's live room). */
export function spellingsOf(make: string): string[] {
  const name = NAMES[bareMake(make)];
  return name ? Object.keys(NAMES).filter((k) => NAMES[k] === name) : [bareMake(make)];
}
