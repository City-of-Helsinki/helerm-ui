import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

import PreviewItem from '../PreviewItem';

describe('<PreviewItem />', () => {
  it('shows two selected systems as "name (key)" and a logical-name-only system alone', () => {
    const item = {
      id: 'item-1',
      type: 'function',
      name: 'Test function',
      path: ['Test path'],
      attributes: {
        TestSystem: [
          { key: 'TST-0001', name: 'First system', logical_name: 'first' },
          { key: 'TST-0002', name: 'Second system', logical_name: 'second' },
        ],
        OtherSystem: [{ logical_name: 'only-logical' }],
      },
    };

    render(
      <MemoryRouter>
        <PreviewItem
          item={item}
          metadata={{ TestSystem: { name: 'Test system field' }, OtherSystem: { name: 'Other system field' } }}
          onClose={vi.fn()}
        />
      </MemoryRouter>,
    );

    expect(screen.getByText('First system (TST-0001), Second system (TST-0002)')).toBeInTheDocument();
    expect(screen.getByText('only-logical')).toBeInTheDocument();
    expect(screen.queryByText(/\[object Object\]/)).not.toBeInTheDocument();
  });

  it('renders a result without system fields', () => {
    render(
      <MemoryRouter>
        <PreviewItem
          item={{ id: 'item-2', type: 'function', name: 'Test function', path: [], attributes: {} }}
          metadata={{ TestSystem: { name: 'Test system field', isSystemField: true } }}
          onClose={vi.fn()}
        />
      </MemoryRouter>,
    );

    expect(screen.getByText('Test function')).toBeInTheDocument();
    expect(screen.queryByText('Test system field')).not.toBeInTheDocument();
  });
});
