const BRT_TIMEZONE = 'America/Sao_Paulo';

export interface BrtDateTime {
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
}

export function getBrtDateTime(referenceDate: Date = new Date()): BrtDateTime {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: BRT_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });

  const parts = formatter.formatToParts(referenceDate);
  const get = (type: string) => parts.find((p) => p.type === type)?.value || '00';
  const hour = get('hour') === '24' ? '00' : get('hour');

  return {
    date: `${get('year')}-${get('month')}-${get('day')}`,
    time: `${hour}:${get('minute')}`,
  };
}

export function shiftMinutesFromNowBrt(offsetMinutes: number, now: Date = new Date()): BrtDateTime {
  const shifted = new Date(now.getTime() + offsetMinutes * 60 * 1000);
  return getBrtDateTime(shifted);
}

