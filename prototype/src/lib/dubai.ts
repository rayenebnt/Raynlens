// Days in Dubai (UTC+4 all year), without the data: the purchases' deadlines use them in the extension's content script
// too, which does not load the lots.

const DAY = 86_400_000;
const DUBAI = 4 * 3_600_000;

/** Midnight in Dubai, as a timestamp. */
export const dubaiMidnight = (ms: number) => Math.floor((ms + DUBAI) / DAY) * DAY - DUBAI;
/** 0 for Monday … 6 for Sunday, in Dubai. */
export const dubaiWeekday = (ms: number) => (new Date(ms + DUBAI).getUTCDay() + 6) % 7;
