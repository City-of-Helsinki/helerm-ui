/* eslint-disable no-undef */
import { render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import * as ExcelJs from 'exceljs';

import { attributeTypes, validTOS } from '../../../utils/__mocks__/mockHelpers';
import Exporter from '../Exporter';

vi.mock('exceljs', async (importOriginal) => {
  const mod = await importOriginal();

  return {
    ...mod,
    Workbook: vi.fn(function () {
      return {
        addWorksheet: vi.fn().mockReturnValue({
          addRow: vi.fn(),
        }),
        xlsx: {
          writeBuffer: vi.fn().mockResolvedValue(new ArrayBuffer(8)),
        },
      };
    }),
  };
});

vi.mock('moment', async (importOriginal) => {
  const mod = await importOriginal();

  return {
    ...mod,
    format: vi.fn().mockImplementation(() => '01.01.2022'),
  };
});

describe('<Exporter />', () => {
  // Create test data that will have the expected structure after getChildren processing
  const testItemWithPhases = {
    ...validTOS, // This has the full structure with phases
    // Make sure this item has no children so it will be included in exportData
    children: undefined,
  };
  const data = [testItemWithPhases];

  it('renders without crashing', () => {
    const { container } = render(<Exporter data={data} attributeTypes={attributeTypes} />);
    expect(container).toBeInTheDocument();
  });

  it('does not render when isVisible is false', () => {
    const { queryByTestId } = render(<Exporter data={data} attributeTypes={attributeTypes} isVisible={false} />);
    expect(queryByTestId('exporter')).toBeNull();
  });

  it('calls createSingleSheetWorkBook when select option 0', async () => {
    const { getByText } = render(<Exporter data={data} attributeTypes={attributeTypes} />);

    const user = userEvent.setup();

    global.URL.createObjectURL = vi.fn(() => 'https://test.com');
    global.URL.revokeObjectURL = vi.fn();

    await user.click(getByText('Vie hakutulokset Exceliin (1)'));
    await user.click(getByText('Yhdelle välilehdelle'));

    expect(global.URL.createObjectURL).toHaveBeenCalledTimes(1);
  });

  it('calls createWorkBook when select option 1', async () => {
    const { getByText } = render(<Exporter data={data} attributeTypes={attributeTypes} />);

    const user = userEvent.setup();

    global.URL.createObjectURL = vi.fn(() => 'https://test.com');
    global.URL.revokeObjectURL = vi.fn();

    await user.click(getByText('Vie hakutulokset Exceliin (1)'));
    await user.click(getByText('Omille välilehdille'));

    expect(global.URL.createObjectURL).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['Yhdelle välilehdelle', true, true],
    ['Yhdelle välilehdelle', true, false],
    ['Omille välilehdille', false, true],
    ['Omille välilehdille', false, false],
  ])('exports system fields with %s (single sheet: %s, signed in: %s)', async (option, singleSheet, signedIn) => {
    vi.clearAllMocks();
    global.URL.createObjectURL = vi.fn(() => 'https://test.com');
    global.URL.revokeObjectURL = vi.fn();

    const fullSystems = [
      { name: 'Test system one', key: 'SYS-0000001', logical_name: 'Test logical one' },
      { name: 'Test system two', key: 'SYS-0000002', logical_name: 'Test logical two' },
    ];
    const publicSystems = [{ logical_name: 'Test logical one' }, { logical_name: 'Test logical two' }];
    const systems = signedIn ? fullSystems : publicSystems;
    const exportTypes = {
      TestSystem: {
        name: 'Test system field',
        isSystemField: true,
        allowedIn: ['function', 'phase', 'action', 'record'],
      },
      OtherField: { name: 'Other field', allowedIn: ['function'] },
    };
    const exportData = [
      {
        code: 'TEST',
        title: 'Test classification',
        function_attributes: { TestSystem: systems, OtherField: ['first', 'second'] },
        phases: [
          {
            name: 'Test phase',
            attributes: { TestSystem: systems },
            actions: [
              {
                name: 'Test action',
                attributes: { TestSystem: systems },
                records: [{ name: 'Test record', attributes: { TestSystem: systems } }],
              },
            ],
          },
          { name: 'Empty phase', attributes: {}, actions: [] },
        ],
      },
    ];

    const { getByText } = render(<Exporter data={exportData} attributeTypes={exportTypes} />);
    const user = userEvent.setup();
    await user.click(getByText('Vie hakutulokset Exceliin (1)'));
    await user.click(getByText(option));

    const workbook = ExcelJs.Workbook.mock.results.at(-1).value;
    const worksheet = workbook.addWorksheet.mock.results[0].value;
    const rows = worksheet.addRow.mock.calls.map(([row]) => row);
    const headers = rows[0];
    const fullText = 'Test system one (SYS-0000001), Test system two (SYS-0000002)';
    const publicText = 'Test logical one, Test logical two';
    const expected = signedIn ? fullText : publicText;

    if (singleSheet) {
      expect(rows[2][headers.indexOf('function.TestSystem')]).toBe(expected);
      expect(rows[2][headers.indexOf('phase.TestSystem')]).toBe(expected);
      expect(rows[2][headers.indexOf('action.TestSystem')]).toBe(expected);
      expect(rows[2][headers.indexOf('record.TestSystem')]).toBe(expected);
      expect(rows[2][headers.indexOf('function.OtherField')]).toBe('first, second');
      expect(rows[3][headers.indexOf('phase.TestSystem')] ?? null).toBeNull();
    } else {
      const systemIndex = headers.indexOf('TestSystem');
      expect(rows.slice(2, 6).map((row) => row[systemIndex])).toEqual([expected, expected, expected, expected]);
      expect(rows[2][headers.indexOf('OtherField')]).toEqual(['first', 'second']);
      expect(rows[6][systemIndex] ?? null).toBeNull();
    }

    expect(rows.flat().some((value) => String(value).includes('[object Object]'))).toBe(false);
  });
});
