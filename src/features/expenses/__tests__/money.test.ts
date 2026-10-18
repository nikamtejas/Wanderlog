import { convert, decimalsFor, formatMoney, parseAmount, roundMoney } from '../money';

describe('roundMoney', () => {
  it('rounds halves away from zero, without floating-point surprises', () => {
    expect(roundMoney(1.005)).toBe(1.01);
    expect(roundMoney(2.675)).toBe(2.68);
    expect(roundMoney(1.004)).toBe(1);
    expect(roundMoney(-1.005)).toBe(-1.01);
    expect(roundMoney(0.1 + 0.2)).toBe(0.3);
  });

  it('supports other precisions', () => {
    expect(roundMoney(1234.5, 0)).toBe(1235);
    expect(roundMoney(1.23456, 4)).toBe(1.2346);
  });
});

describe('convert', () => {
  it('converts with the rate and rounds to cents', () => {
    expect(convert(12.5, 106.5283)).toBe(1331.6); // 1331.60375
    expect(convert(19.99, 0.88865)).toBe(17.76); // 17.7641...
    expect(convert(1200, 0.0061)).toBe(7.32); // JPY → EUR
    expect(convert(10, 1)).toBe(10);
  });
});

describe('parseAmount', () => {
  it.each([
    ['12.50', 12.5],
    ['12,50', 12.5],
    ['8', 8],
    ['€ 8.99', 8.99],
    ['1,234.56', 1234.56],
    ['1.234,56', 1234.56],
    ['1,234', 1234],
    ['12.500', 12500],
    ['1 234,5', 1234.5],
    ['1,234,567', 1234567],
    ['0,5', 0.5],
    ['3.14159', 3.14],
  ])('reads %s as %s', (input, expected) => {
    expect(parseAmount(input)).toBe(expected);
  });

  it.each(['', 'abc', '0', '0,00', '-'])('rejects %p', (input) => {
    expect(parseAmount(input)).toBeNull();
  });
});

describe('formatMoney', () => {
  it('uses the right decimals per currency', () => {
    expect(decimalsFor('JPY')).toBe(0);
    expect(decimalsFor('EUR')).toBe(2);
    expect(formatMoney(1200, 'JPY')).toBe('¥1,200');
    expect(formatMoney(12.5, 'EUR')).toBe('€12.50');
    expect(formatMoney(3410, 'INR')).toBe('₹3,410.00');
  });
});
