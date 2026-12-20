import { describe, expect, it } from 'vitest';
import { classifyUrl, getDomain } from '@/lib/url';

describe('classifyUrl', () => {
  it('accepts http and https', () => {
    expect(classifyUrl('https://react.dev/')).toBe('restorable');
    expect(classifyUrl('http://example.com/a?b=1#c')).toBe('restorable');
  });
  it('flags browser internal pages', () => {
    expect(classifyUrl('chrome://extensions')).toBe('internal');
    expect(classifyUrl('about:addons')).toBe('internal');
    expect(classifyUrl('edge://settings')).toBe('internal');
    expect(classifyUrl('moz-extension://abc/page.html')).toBe('internal');
  });
  it('flags unsupported schemes and invalid input', () => {
    expect(classifyUrl('javascript:alert(1)')).toBe('unsupported');
    expect(classifyUrl('data:text/html,hi')).toBe('unsupported');
    expect(classifyUrl('not a url')).toBe('invalid');
    expect(classifyUrl('')).toBe('invalid');
  });
});

describe('getDomain', () => {
  it('strips www and handles bad input', () => {
    expect(getDomain('https://www.typescriptlang.org/docs/')).toBe('typescriptlang.org');
    expect(getDomain('nope')).toBe('');
  });
});
