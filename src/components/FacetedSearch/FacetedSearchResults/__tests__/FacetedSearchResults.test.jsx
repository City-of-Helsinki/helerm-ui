import { screen, render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import FacetedSearchResults from '../FacetedSearchResults';

describe('<FacetedSearchResults />', () => {
  const renderResults = (props = {}) => {
    const onSelectItem = vi.fn();
    render(
      <FacetedSearchResults
        items={[]}
        metadata={{}}
        onSelectItem={onSelectItem}
        {...props}
      />,
    );

    return { onSelectItem };
  };

  it('renders matched attributes with metadata name lookup', () => {
    renderResults({
      items: [
        {
          id: '1',
          type: 'action',
          name: 'Test action',
          matchedAttributes: [{ key: 'AttributeKey', value: 'Match' }],
        },
      ],
      metadata: { AttributeKey: { name: 'Attribute label' } },
    });

    expect(screen.getByText('Attribute label: Match')).toBeInTheDocument();
  });

  it('falls back to the attribute key when metadata is missing', () => {
    renderResults({
      items: [
        {
          id: '2',
          type: 'action',
          name: 'Test action',
          matchedAttributes: [{ key: 'UnknownKey', value: 'Match' }],
        },
      ],
      metadata: {},
    });

    expect(screen.getByText('UnknownKey: Match')).toBeInTheDocument();
  });

  it('shows system names from signed-in results and nothing for a missing system field', () => {
    renderResults({
      authenticated: true,
      items: [
        {
          id: '1',
          type: 'function',
          name: 'With systems',
          attributes: {
            TestSystem: [
              { name: 'Test system', key: 'SYS-0000001', logical_name: 'Test logical name' },
              { name: 'Second system', key: 'SYS-0000002', logical_name: '' },
            ],
          },
        },
        { id: '2', type: 'function', name: 'Without systems', attributes: {} },
      ],
      metadata: { TestSystem: { name: 'Test system field', isSystemField: true } },
    });

    expect(screen.getByText('Test system field: Test system (SYS-0000001), Second system (SYS-0000002)')).toBeInTheDocument();
    expect(screen.getByText('Without systems')).toBeInTheDocument();
    expect(screen.queryByText(/\[object Object\]/)).not.toBeInTheDocument();
  });

  it('does not duplicate a system field already shown as a highlighted match', () => {
    renderResults({
      authenticated: true,
      items: [{
        id: '1',
        type: 'function',
        name: 'Test result',
        attributes: { TestSystem: [{ name: 'Test system', key: 'SYS-0000001' }] },
        matchedAttributes: [{ key: 'TestSystem', value: '<mark>Test</mark> system (SYS-0000001)' }],
      }],
      metadata: { TestSystem: { name: 'Test system field', isSystemField: true } },
    });

    expect(screen.getAllByText(/Test system field:/)).toHaveLength(1);
    expect(screen.getByText('Test', { selector: 'mark' })).toBeInTheDocument();
  });

  it('does not add system values to signed-out results', () => {
    renderResults({
      items: [{
        id: '1',
        type: 'function',
        name: 'Public result',
        attributes: { TestSystem: [{ logical_name: 'Test logical name' }] },
      }],
      metadata: { TestSystem: { name: 'Test system field', isSystemField: true } },
    });

    expect(screen.getByText('Public result')).toBeInTheDocument();
    expect(screen.queryByText(/Test logical name/)).not.toBeInTheDocument();
  });

  it('calls onSelectItem when an item is clicked', async () => {
    const { onSelectItem } = renderResults({
      items: [{ id: '3', type: 'action', name: 'Clickable' }],
    });

    await userEvent.click(screen.getByText('Clickable'));

    expect(onSelectItem).toHaveBeenCalledWith(expect.objectContaining({ id: '3' }));
  });
});
