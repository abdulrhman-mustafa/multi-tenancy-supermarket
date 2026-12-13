import { describe, it, expect } from 'vitest';
import { normalizePhone } from './phone.js';

describe('normalizePhone', () => {
  it('keeps a local 010 number as it is', () => {
    expect(normalizePhone('01012345678')).toBe('01012345678');
  });
  it('removes the +20 country code', () => {
    expect(normalizePhone('+201012345678')).toBe('01012345678');
  });
  it('removes the 0020 international prefix', () => {
    expect(normalizePhone('00201012345678')).toBe('01012345678');
  });
  it('removes the 20 country code without a plus', () => {
    expect(normalizePhone('201012345678')).toBe('01012345678');
  });
  it('removes spaces', () => {
    expect(normalizePhone('010 1234 5678')).toBe('01012345678');
  });
  it('removes dashes', () => {
    expect(normalizePhone('010-1234-5678')).toBe('01012345678');
  });
  it('accepts 011 (Etisalat) numbers', () => {
    expect(normalizePhone('01112345678')).toBe('01112345678');
  });
  it('accepts 012 (Orange) numbers', () => {
    expect(normalizePhone('01212345678')).toBe('01212345678');
  });
  it('accepts 015 (WE) numbers', () => {
    expect(normalizePhone('01512345678')).toBe('01512345678');
  });
  it('converts Arabic digits to English digits', () => {
    expect(normalizePhone('٠١٠١٢٣٤٥٦٧٨')).toBe('01012345678');
  });
  it('013 is not a valid Egyptian phone number', () => {
    expect(normalizePhone('01312345678')).toBeNull();
  });
  it('is a valid 010 number but with incorrect length 10 digits', () => {
    expect(normalizePhone('0101234567')).toBeNull();
  });
  it('is a valid 010 number but with incorrect length 12 digits', () => {
    expect(normalizePhone('010123456789')).toBeNull();
  });
  it('not a number', () => {
    expect(normalizePhone('abc')).toBeNull();
  });
  it('empty string', () => {
    expect(normalizePhone('')).toBeNull();
  });
});
