const currencyFormat = (decimals: number) =>
  new Intl.NumberFormat('en-IN', {
    currency: 'INR',
    maximumFractionDigits: 2,
    minimumFractionDigits: decimals,
    style: 'currency',
  });
const whole = currencyFormat(0);
const fractional = currencyFormat(2);

export function formatInr(amountPaise: number) {
  return (amountPaise % 100 ? fractional : whole).format(amountPaise / 100);
}

export function parseInrToPaise(value: string) {
  const normalizedValue = value.trim().replace(/,/g, '');

  if (!/^\d+(\.\d{0,2})?$/.test(normalizedValue)) {
    return null;
  }

  const [rupees, paise = ''] = normalizedValue.split('.');
  const amountPaise = Number(rupees) * 100 + Number(paise.padEnd(2, '0'));

  if (!Number.isSafeInteger(amountPaise) || amountPaise <= 0) {
    return null;
  }

  return amountPaise;
}

export function normalizeInrInput(value: string) {
  const numericValue = value.replace(/,/g, '').replace(/[^\d.]/g, '');
  const [rupees, ...decimalParts] = numericValue.split('.');

  if (!decimalParts.length) {
    return rupees;
  }

  return `${rupees}.${decimalParts.join('').slice(0, 2)}`;
}
