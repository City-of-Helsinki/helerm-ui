import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import Attribute from '../Attribute';

describe('<Attribute /> system field values', () => {
  const renderAttribute = (attribute, props = {}) =>
    render(
      <Attribute
        attribute={attribute}
        attributeIndex='TestSystem'
        attributeKey='Test field'
        documentState='view'
        editable
        showAttributes
        type='attribute'
        {...props}
      />,
    );

  it('shows selected systems as "name (key)" and a logical-name-only system alone', () => {
    const { unmount } = renderAttribute([
      { key: 'TST-0001', name: 'First system', logical_name: 'first' },
      { key: 'TST-0002', name: 'Second system', logical_name: 'second' },
    ]);

    expect(screen.getByTestId('attribute-attribute-TestSystem-value')).toHaveTextContent(
      'First system (TST-0001), Second system (TST-0002)',
    );
    unmount();

    renderAttribute([{ logical_name: 'only-logical' }]);
    const value = screen.getByTestId('attribute-attribute-TestSystem-value');
    expect(value).toHaveTextContent('only-logical');
    expect(value).not.toHaveTextContent('[object Object]');
  });

  it('shows plain text in a system field as text without an error', () => {
    renderAttribute('plain draft text');

    expect(screen.getByTestId('attribute-attribute-TestSystem-value')).toHaveTextContent('plain draft text');
  });

  it('does not enter edit mode or offer an input for a system field in edit state', async () => {
    const updateAttribute = vi.fn();
    renderAttribute([{ key: 'TST-0001', name: 'First system', logical_name: 'first' }], {
      attributeTypes: { TestSystem: { isSystemField: true, values: [], multiIn: [] } },
      documentState: 'edit',
      updateAttribute,
    });

    await userEvent.click(screen.getByTestId('attribute-attribute-TestSystem-key'));

    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.getByTestId('attribute-attribute-TestSystem-value')).toHaveTextContent('First system (TST-0001)');
    expect(updateAttribute).not.toHaveBeenCalled();
  });

  it('shows systems in the non-editable basic view without "[object Object]"', () => {
    renderAttribute([{ key: 'TST-0001', name: 'First system', logical_name: 'first' }], {
      editable: false,
      type: 'basic',
    });

    expect(screen.getByText('First system (TST-0001)')).toBeInTheDocument();
    expect(screen.queryByText(/\[object Object\]/)).not.toBeInTheDocument();
  });
});
