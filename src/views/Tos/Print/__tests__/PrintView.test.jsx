import { BrowserRouter } from 'react-router-dom';
import { screen } from '@testing-library/react';

import PrintView from '../PrintView';
import PrintPhase from '../../../../components/Tos/Print/PrintPhase';
import { getAttributeDisplayText } from '../../../../utils/attributeValue';
import renderWithProviders, { createTestStore } from '../../../../utils/renderWithProviders';
import { validTOS, attributeTypes, classification } from '../../../../utils/__mocks__/mockHelpers';
import * as useAuth from '../../../../hooks/useAuth';

vi.mock('react-router-dom', async () => {
  const mod = await vi.importActual('react-router-dom');

  return {
    ...mod,
    useParams: vi.fn(() => ({
      id: 'test',
      version: '1',
    })),
  };
});

vi.spyOn(useAuth, 'default').mockImplementation(() => ({
  getApiToken: vi.fn(() => 'mock-token'),
  isAuthenticated: true,
  user: { name: 'Test User' },
}));

const renderComponent = ({ selectedTOS = {}, types = attributeTypes } = {}) => {
  const store = createTestStore({
    ui: {
      attributeTypes: types,
    },
    navigation: {
      items: [validTOS],
    },
    selectedTOS: {
      ...validTOS,
      id: 'test',
      version: '1',
      classification: classification[0],
      ...selectedTOS,
    },
  });

  return renderWithProviders(
    <BrowserRouter>
      <PrintView />
    </BrowserRouter>,
    { store },
  );
};

describe('<PrintView />', () => {
  afterEach(() => {
    vi.mocked(useAuth.default).mockImplementation(() => ({
      getApiToken: vi.fn(() => 'mock-token'),
      isAuthenticated: true,
      user: { name: 'Test User' },
    }));
  });

  it('renders correctly', () => {
    renderComponent();
  });

  it.each([
    [
      [{ name: 'Test system', key: 'SYS-0000001', logical_name: 'Test logical name' }],
      'Test system (SYS-0000001)',
      true,
    ],
    [
      [{ logical_name: 'Test logical one' }, { logical_name: 'Test logical two' }],
      'Test logical one, Test logical two',
      false,
    ],
    [undefined, null, false],
  ])('prints system values on every level', (value, expected, authenticated) => {
    vi.mocked(useAuth.default).mockReturnValue({
      getApiToken: vi.fn(() => (authenticated ? 'mock-token' : null)),
      authenticated,
      isAuthenticated: authenticated,
    });
    const attributes = {
      ...(value === undefined ? {} : { TestSystem: value }),
      OtherField: ['first', 'second'],
    };
    renderComponent({
      types: {
        ...attributeTypes,
        TestSystem: { name: 'Test system field', isSystemField: true },
        OtherField: { name: 'Other field' },
      },
      selectedTOS: {
        attributes,
        phases: { phase: { id: 'phase', name: 'Test phase', attributes, actions: ['action'] } },
        actions: { action: { id: 'action', name: 'Test action', attributes, records: ['record'] } },
        records: { record: { id: 'record', name: 'Test record', attributes } },
      },
    });

    if (expected) {
      expect(screen.getAllByText(expected, { selector: 'td' })).toHaveLength(4);
    } else {
      expect(screen.queryByText('Test system field')).not.toBeInTheDocument();
    }
    expect(screen.getAllByText('first, second', { selector: 'td' })).toHaveLength(4);
    if (!authenticated) {
      expect(document.body).not.toHaveTextContent('SYS-0000001');
      expect(document.body).not.toHaveTextContent('Test system (');
    }
    expect(document.body).not.toHaveTextContent('[object Object]');
  });

  it('handles a system value in another form without printing an object', () => {
    renderComponent({
      types: { ...attributeTypes, TestSystem: { name: 'Test system field', isSystemField: true } },
      selectedTOS: {
        attributes: { TestSystem: { unexpected: 'Test value' } },
        phases: {},
        actions: {},
        records: {},
      },
    });

    expect(screen.getByText('Test system field')).toBeInTheDocument();
    expect(document.body).not.toHaveTextContent('[object Object]');
  });

  it('renders phase, action and record system values through the provided formatter', () => {
    const attributes = { TestSystem: [{ logical_name: 'Test logical name' }] };
    const getAttributeRows = (attrs) =>
      Object.entries(attrs).map(([key, value]) => [key, getAttributeDisplayText(value)]);
    const phase = {
      id: 'phase',
      name: 'Test phase',
      attributes,
      actions: [
        {
          id: 'action',
          name: 'Test action',
          attributes,
          records: [{ id: 'record', name: 'Test record', attributes }],
        },
      ],
    };

    renderWithProviders(<PrintPhase phase={phase} getAttributeRows={getAttributeRows} />);

    expect(screen.getAllByText('Test logical name', { selector: 'td' })).toHaveLength(3);
  });
});
