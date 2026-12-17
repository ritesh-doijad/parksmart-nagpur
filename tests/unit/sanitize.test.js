import { describe, it, expect } from 'vitest';
import { sanitizePlainText, containsUnsafeMarkup, sanitizeSearchInput } from '../../src/utils/sanitize';
import { safeInternalPath } from '../../src/utils/url';
import { validate, reportSchema, complaintSchema, submissionSchema } from '../../src/utils/validation';

describe('input sanitization and XSS/injection prevention', () => {
  it('strips ASCII control characters and Unicode bidi overrides', () => {
    expect(sanitizePlainText('  hello\u0000\u0007\u202Eworld\u2066  ')).toBe('helloworld');
  });

  it('sanitizes search input by stripping angle brackets and control chars while keeping spaces', () => {
    expect(sanitizeSearchInput('<script>Sitabuldi\u0000 Lane</script>')).toBe('scriptSitabuldi Lane/script');
  });

  it.each([
    '<script>alert(1)</script>',
    '<img src=x onerror=alert(1)>',
    '<svg onload=alert(1)>',
    '<iframe src="https://evil.test"></iframe>',
    ['javascript', 'alert(document.cookie)'].join(':'),
    'data:text/html,<script>alert(1)</script>',
  ])('detects unsafe markup payload: %s', (payload) => {
    expect(containsUnsafeMarkup(payload)).toBe(true);
  });

  it('allows normal multilingual text and punctuation', () => {
    expect(containsUnsafeMarkup('Near Sitabuldi Metro Gate 2, 10 AM - 8 PM (2W & 4W)')).toBe(false);
    expect(containsUnsafeMarkup('सीताबर्डी लेन क्रमांक २ - सुरक्षित पार्किंग')).toBe(false);
  });

  it('rejects XSS payloads in report notes, complaints, and lane submissions', () => {
    expect(validate(reportSchema, { status: 'available', note: '<script>alert(1)</script>' }).errors.note).toBe('validation.unsafeInput');
    expect(validate(complaintSchema, { category: 'other', description: 'Bad lane <img src=x onerror=alert(1)>' }).errors.description).toBe(
      'validation.unsafeInput',
    );
    expect(
      validate(submissionSchema, {
        laneName: 'Valid Lane Name',
        area: 'Sitabuldi',
        latitude: 21.1458,
        longitude: 79.0882,
        capacity2w: 10,
        capacity4w: 2,
        restrictions: ['javascript', 'alert(1)'].join(':'),
        roadNotes: '',
        observations: '',
        photos: [{ kind: 'existing', path: 'u1/a.jpg' }],
      }).errors.restrictions,
    ).toBe('validation.unsafeInput');
  });

  it('blocks open redirects, control characters, and bidi overrides in safeInternalPath', () => {
    expect(safeInternalPath('//evil.com')).toBe('/');
    expect(safeInternalPath('/\\evil.com')).toBe('/');
    expect(safeInternalPath('/dashboard\u202E')).toBe('/');
    expect(safeInternalPath('/javascript:alert(1)')).toBe('/');
    expect(safeInternalPath('/lane/123?tab=info')).toBe('/lane/123?tab=info');
  });
});
