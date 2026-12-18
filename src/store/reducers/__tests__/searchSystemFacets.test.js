import { createTestStore } from '../../../utils/renderWithProviders';
import searchReducer, { initialState, receiveClassifications, updateAttributeTypesThunk } from '../search';
import { TYPE_FUNCTION } from '../../../constants';

describe('system field facets', () => {
  const systemA = { key: 'sys-a', name: 'Test System A', logical_name: 'logical-a' };
  const systemB = { key: 'sys-b', name: 'Test System B', logical_name: 'logical-b' };
  const logicalOnly = { logical_name: 'logical-only' };

  const createFunctionItem = (id, systems) => ({
    id: `class-${id}`,
    code: id,
    title: `Title ${id}`,
    function: id,
    function_attributes: { RegistrationSystem: systems },
  });

  it('marks system fields when attribute types are transformed', async () => {
    const store = createTestStore({ search: initialState });

    await store.dispatch(
      updateAttributeTypesThunk({
        RegistrationSystem: { name: 'Test field', allowedIn: [TYPE_FUNCTION], isSystemField: true },
        PublicityClass: { name: 'Other field', allowedIn: [TYPE_FUNCTION] },
      }),
    );

    const { attributes } = store.getActions().find((action) => action.type === 'search/setAttributeTypes').payload;
    expect(attributes.find((attr) => attr.key === 'RegistrationSystem').isSystemField).toBe(true);
    expect(attributes.find((attr) => attr.key === 'PublicityClass').isSystemField).toBe(false);
  });

  it('makes one option per system, counting a shared system under one option', () => {
    const attribute = {
      key: 'RegistrationSystem',
      name: 'Test field',
      type: TYPE_FUNCTION,
      isSystemField: true,
      open: false,
      showAll: false,
      options: [],
    };
    const items = [
      createFunctionItem('f1', [systemA, systemB]),
      createFunctionItem('f2', [systemA, logicalOnly]),
      createFunctionItem('f3', 'plain text'),
    ];

    const state = searchReducer(
      { ...initialState, attributes: [attribute], filteredAttributes: [attribute] },
      receiveClassifications({ items, page: 1 }),
    );

    const options = state.filteredAttributes.find((attr) => attr.key === 'RegistrationSystem').options;
    expect(options.map(({ value, ref, hits }) => [value, ref, hits])).toEqual([
      ['Test System A (sys-a)', 'test system a (sys-a)', ['f1', 'f2']],
      ['Test System B (sys-b)', 'test system b (sys-b)', ['f1']],
      ['logical-only', 'logical-only', ['f2']],
      ['plain text', 'plain text', ['f3']],
    ]);
  });
});
