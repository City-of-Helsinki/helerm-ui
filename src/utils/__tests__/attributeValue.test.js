import { getAttributeDisplayText, getAttributeValueTexts } from '../attributeValue';

describe('attributeValue', () => {
  it('shows systems as "name (key)" in saved order, logical name alone, and keeps text and { value }', () => {
    const systems = [
      { key: 'TST-0002', name: 'Second system', logical_name: 'second' },
      { key: 'TST-0001', name: 'First system', logical_name: 'first' },
    ];

    expect(getAttributeValueTexts(systems)).toEqual(['Second system (TST-0002)', 'First system (TST-0001)']);
    expect(getAttributeDisplayText(systems)).toBe('Second system (TST-0002), First system (TST-0001)');
    expect(getAttributeValueTexts([{ logical_name: 'only-logical' }])).toEqual(['only-logical']);
    expect(getAttributeValueTexts([{ name: 'Test system' }])).toEqual(['Test system']);
    expect(getAttributeValueTexts('plain text')).toEqual(['plain text']);
    expect(getAttributeValueTexts(['one', 'two'])).toEqual(['one', 'two']);
    expect(getAttributeValueTexts({ value: 'wrapped' })).toEqual(['wrapped']);
  });

  it('gives an empty value for any other form without throwing', () => {
    [null, undefined, true, {}, [], [null, [], { value: {} }], () => 'fn'].forEach((value) => {
      expect(getAttributeValueTexts(value)).toEqual([]);
      expect(getAttributeDisplayText(value)).toBe('');
    });
  });
});
