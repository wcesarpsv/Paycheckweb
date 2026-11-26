function decimal(value, places, minimum, maximum) {
  return ['string', 'number'].includes(typeof value) &&
    new RegExp('^\\d+(\\.\\d{1,' + places + '})?$').test(String(value)) &&
    Number(value) >= minimum && Number(value) <= maximum;
}

export function validSiteId(value) {
  return typeof value === 'string' && /^[1-9]\d{0,18}$/.test(value) && BigInt(value) <= 9223372036854775807n;
}

export function drywallLine(line) {
  if (!line || !decimal(line.width, 2, .01, 50) ||
      !decimal(line.length, 2, .01, 50) || !['string', 'number'].includes(typeof line.quantity) ||
      !/^[1-9]\d{0,4}$/.test(String(line.quantity)) ||
      !decimal(line.rate, 4, 0, 1000) || typeof line.thickness !== 'string' ||
      line.thickness.length > 40) return null;
  const width = Number(line.width);
  const length = Number(line.length);
  const quantity = Number(line.quantity);
  const rate = Number(line.rate);
  const areaUnits = BigInt(quantity) * BigInt(Math.round(width * 100)) * BigInt(Math.round(length * 100));
  const cents = (areaUnits * BigInt(Math.round(rate * 10000)) + 500000n) / 1000000n;
  return { width, length, quantity, rate, thickness: line.thickness.trim(), area: Number(areaUnits) / 10000, total: Number(cents) / 100 };
}
