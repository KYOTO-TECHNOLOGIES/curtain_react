const moneyFormat = new Intl.NumberFormat('en-AE', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function moneyInFils(value: string | number | null | undefined): number | null {
  if (value === null || value === undefined || value === '') return null;
  const amount = Number(value);
  return Number.isFinite(amount) ? Math.round(amount * 100) : null;
}

export function printMoney(value: string | number | null | undefined): string {
  const fils = moneyInFils(value);
  return fils === null ? '—' : moneyFormat.format(fils / 100);
}

export function printDate(value: string | null | undefined): string {
  if (!value) return '—';
  const date = new Date(value.length === 10 ? `${value}T00:00:00Z` : value);
  return Number.isNaN(date.getTime()) ? '—' : new Intl.DateTimeFormat('en-GB', {
    day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC',
  }).format(date);
}

const ones = [
  'zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine',
  'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen',
  'seventeen', 'eighteen', 'nineteen',
];
const tens = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];

function numberInWords(value: number): string {
  if (value < 20) return ones[value];
  if (value < 100) return `${tens[Math.floor(value / 10)]}${value % 10 ? `-${ones[value % 10]}` : ''}`;
  if (value < 1000) {
    return `${ones[Math.floor(value / 100)]} hundred${value % 100 ? ` and ${numberInWords(value % 100)}` : ''}`;
  }
  for (const [size, name] of [[1e12, 'trillion'], [1e9, 'billion'], [1e6, 'million'], [1000, 'thousand']] as const) {
    if (value >= size) {
      const rest = value % size;
      return `${numberInWords(Math.floor(value / size))} ${name}${rest ? `${rest < 100 ? ' and ' : ' '}${numberInWords(rest)}` : ''}`;
    }
  }
  return '';
}

export function amountInWords(value: string | number | null | undefined): string {
  const amount = moneyInFils(value);
  if (amount === null || amount < 0 || !Number.isSafeInteger(amount)) return '—';
  const dirhams = Math.floor(amount / 100);
  const fils = amount % 100;
  const words = `${numberInWords(dirhams)} UAE ${dirhams === 1 ? 'dirham' : 'dirhams'}${fils ? ` and ${numberInWords(fils)} ${fils === 1 ? 'fil' : 'fils'}` : ''} only`;
  return words[0].toUpperCase() + words.slice(1);
}
