const ONES = [
  '',
  'One',
  'Two',
  'Three',
  'Four',
  'Five',
  'Six',
  'Seven',
  'Eight',
  'Nine',
  'Ten',
  'Eleven',
  'Twelve',
  'Thirteen',
  'Fourteen',
  'Fifteen',
  'Sixteen',
  'Seventeen',
  'Eighteen',
  'Nineteen',
];

const TENS = [
  '',
  '',
  'Twenty',
  'Thirty',
  'Forty',
  'Fifty',
  'Sixty',
  'Seventy',
  'Eighty',
  'Ninety',
];

const SCALES = ['', 'Thousand', 'Million', 'Billion', 'Trillion'];

function convertHundreds(num: number): string {
  const parts: string[] = [];
  const hundreds = Math.floor(num / 100);
  const remainder = num % 100;

  if (hundreds > 0) {
    parts.push(`${ONES[hundreds]} Hundred`);
  }

  if (remainder > 0) {
    if (remainder < 20) {
      parts.push(ONES[remainder]);
    } else {
      const ten = Math.floor(remainder / 10);
      const one = remainder % 10;
      parts.push(one > 0 ? `${TENS[ten]} ${ONES[one]}` : TENS[ten]);
    }
  }

  return parts.join(' ');
}

function integerToWords(num: number): string {
  if (num === 0) return 'Zero';

  let n = Math.floor(Math.abs(num));
  const groups: string[] = [];
  let scaleIndex = 0;

  while (n > 0) {
    const chunk = n % 1000;
    if (chunk > 0) {
      const chunkWords = convertHundreds(chunk);
      const scale = SCALES[scaleIndex];
      groups.unshift(scale ? `${chunkWords} ${scale}` : chunkWords);
    }
    n = Math.floor(n / 1000);
    scaleIndex += 1;
  }

  return groups.join(' ').trim();
}

export function formatAmountInWordsAed(amount: number): string {
  const rounded = Math.round((Number.isFinite(amount) ? Math.max(0, amount) : 0) * 100) / 100;
  const dirhams = Math.floor(rounded);
  const fils = Math.round((rounded - dirhams) * 100);

  const dirhamWords = integerToWords(dirhams);
  if (fils > 0) {
    const filsWords = integerToWords(fils);
    return `${dirhamWords} & ${filsWords} Fils AED Only`;
  }

  return `${dirhamWords} AED Only`;
}

export function formatCurrency(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  return safe.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function formatWholeOrDecimalQty(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  if (Number.isInteger(safe)) {
    return safe.toLocaleString('en-US');
  }
  return safe.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}
