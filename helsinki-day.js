const formatter = new Intl.DateTimeFormat('sv-SE', {
  year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'Europe/Helsinki'
});

export function helsinkiDay(value) {
  if (!value) return '';
  if (/^\d{4}-\d{2}-\d{2}$/u.test(value)) return value;
  const date = new Date(value);
  return Number.isFinite(date.valueOf()) ? formatter.format(date) : '';
}
