import {
  validateTOS,
  validateTOSWarnings,
  validatePhase,
  validatePhaseWarnings,
  validateAction,
  validateActionWarnings,
  validateRecord,
  validateRecordWarnings,
} from '../validators';
import { attributeRules, validTOS, errorsAndWarningsTOS, createTOS } from '../__mocks__/mockHelpers';

// Single-use test helpers - specific to this test file only
const createTOSMissingSSN = () => {
  const tos = createTOS();

  if (tos.attributes) {
    // Remove SocialSecurityNumber from the attributes
    const filteredAttributes = Object.keys(tos.attributes)
      .filter((key) => key !== 'SocialSecurityNumber')
      .reduce((obj, key) => {
        obj[key] = tos.attributes[key];
        return obj;
      }, {});

    return {
      ...tos,
      attributes: filteredAttributes,
    };
  }

  return tos;
};

const createTOSWithUnallowedPublicityClass = () => {
  const tos = createTOS();
  if (tos.attributes) {
    return {
      ...tos,
      attributes: {
        ...tos.attributes,
        PublicityClass: 'unallowed-publicity-class',
      },
    };
  }
  return tos;
};

// Test-specific TOS objects
const TOSmissingSSN = createTOSMissingSSN();
const unallowedPublicityClassTOS = createTOSWithUnallowedPublicityClass();

const SHOULD_RETURN_ARRAY_STRING = 'Should return an array';
const SHOULD_HAVE_ONE_ERROR_STRING = 'Should have one error';

describe('(TOS validation)', () => {
  const shouldReturnArray = (items) =>
    it(SHOULD_RETURN_ARRAY_STRING, () => {
      expect(Array.isArray(items)).toEqual(true);
    });

  describe('(TOS validation errors) Error validation', () => {
    describe('Valid TOS', () => {
      const errors = validateTOS(validTOS, attributeRules);

      shouldReturnArray(errors);

      it('Should not have errors', () => {
        expect(errors.length).toEqual(0);
      });
    });

    describe('Single missing value (SocialSecurityNumber)', () => {
      const errors = validateTOS(TOSmissingSSN, attributeRules);

      shouldReturnArray(errors);

      it(SHOULD_HAVE_ONE_ERROR_STRING, () => {
        expect(errors.length).toEqual(1);
      });
    });

    describe('Single value outside allowed values (PublicityClass)', () => {
      const errors = validateTOS(unallowedPublicityClassTOS, attributeRules);

      shouldReturnArray(errors);

      it(SHOULD_HAVE_ONE_ERROR_STRING, () => {
        expect(errors.length).toEqual(1);
      });

      it('The error should be PublicityClass', () => {
        expect(errors[0]).toEqual('PublicityClass');
      });
    });

    describe('Value outside allowed values in multi (InformationSystem)', () => {
      const errors = validateTOS(
        {
          ...validTOS,
          attributes: {
            ...validTOS.attributes,
            InformationSystem: ['Ahjo', 'Arvojoukon ulkopuolinen järjestelmä'],
          },
        },
        attributeRules,
      );

      shouldReturnArray(errors);

      it('Should not have errors', () => {
        expect(errors.length).toEqual(0);
      });
    });

    describe('"All or none" - RetentionPeriod of -1 shouldn\'t have RetentionPeriodStart', () => {
      const errors = validateTOS(
        {
          ...validTOS,
          attributes: {
            ...validTOS.attributes,
            RetentionPeriod: '-1',
            RetentionPeriodStart: 'Asian lopullinen ratkaisu',
          },
        },
        attributeRules,
      );

      shouldReturnArray(errors);

      it(SHOULD_HAVE_ONE_ERROR_STRING, () => {
        expect(errors.length).toEqual(1);
      });

      it('The error should be RetentionPeriodStart', () => {
        expect(errors[0]).toEqual('RetentionPeriodStart');
      });
    });
    describe('InformationSystem has value outside of allowed values', () => {
      const errors = validateTOS(
        {
          ...validTOS,
          attributes: {
            ...validTOS.attributes,
            InformationSystem: 'Muu järjestelmä',
          },
        },
        attributeRules,
      );

      shouldReturnArray(errors);

      it('Should have no errors', () => {
        expect(errors.length).toEqual(0);
      });
    });
  });

  describe('(TOS validation warnings) Warning validation', () => {
    describe('No warnings', () => {
      const warnings = validateTOSWarnings(validTOS, attributeRules);

      shouldReturnArray(warnings);

      it('Should not have warnings', () => {
        expect(warnings.length).toEqual(0);
      });
    });

    describe('InformationSystem has value outside of allowed values', () => {
      const warnings = validateTOSWarnings(
        {
          ...validTOS,
          attributes: {
            ...validTOS.attributes,
            InformationSystem: 'Muu järjestelmä',
          },
        },
        attributeRules,
      );

      shouldReturnArray(warnings);

      it('Should have one warning', () => {
        expect(warnings.length).toEqual(1);
      });

      it('The warning should be "InformationSystem"', () => {
        expect(warnings[0]).toEqual('InformationSystem');
      });
    });

    describe('PublicityClass has value outside of allowed values', () => {
      const warnings = validateTOSWarnings(unallowedPublicityClassTOS, attributeRules);

      shouldReturnArray(warnings);

      it('Should have no warnings', () => {
        expect(warnings.length).toEqual(0);
      });
    });
  });

  describe('(TOS validation errors & warnings)', () => {
    describe('(Errors)', () => {
      const errors = validateTOS(errorsAndWarningsTOS, attributeRules);

      it('Should have two errors', () => {
        expect(errors.length).toEqual(2);
      });

      it('Should have PublicityClass error', () => {
        expect(errors.includes('PublicityClass')).toBeTruthy();
      });
      it('Should have RetentionPeriodStart error', () => {
        expect(errors.includes('RetentionPeriodStart')).toBeTruthy();
      });
    });

    describe('(Warnings)', () => {
      const warnings = validateTOSWarnings(errorsAndWarningsTOS, attributeRules);
      it('Should have 1 warning', () => {
        expect(warnings.length).toEqual(1);
      });

      it('Should have InformationSystem warning', () => {
        expect(warnings.includes('InformationSystem')).toBeTruthy();
      });
    });
  });
});

describe('(System field validation)', () => {
  const levels = ['function', 'phase', 'action', 'record'];
  const validators = {
    function: [validateTOS, validateTOSWarnings],
    phase: [validatePhase, validatePhaseWarnings],
    action: [validateAction, validateActionWarnings],
    record: [validateRecord, validateRecordWarnings],
  };
  const rules = {
    TestSystem: {
      values: [{ value: 'allowed' }],
      allowedIn: levels,
      allowValuesOutsideChoicesIn: levels,
      requiredIf: [],
      requiredIn: [],
      isSystemField: true,
    },
  };
  const systems = [
    { key: 'SYS-1', name: 'Test one', logical_name: 'one' },
    { key: 'SYS-2', name: 'Test two', logical_name: 'two' },
  ];

  it.each(levels)('skips the allowed values comparison of a system field on %s without throwing', (level) => {
    const [validate, validateWarnings] = validators[level];

    [systems, 'plain text', { foo: 'bar' }].forEach((value) => {
      const obj = { attributes: { TestSystem: value } };

      expect(validate(obj, rules)).toEqual([]);
      expect(validateWarnings(obj, rules)).toEqual([]);
    });
  });

  it('still compares the allowed values when the attribute is not a system field', () => {
    const obj = { attributes: { TestSystem: 'plain text' } };
    const plainRules = { TestSystem: { ...rules.TestSystem, isSystemField: false } };

    expect(validateTOSWarnings(obj, plainRules)).toEqual(['TestSystem']);
  });
});
