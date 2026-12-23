import { createTestStore } from '../../../utils/renderWithProviders';
import searchReducer, {
  initialState,
  receiveClassifications,
  searchItemsThunk,
  updateAttributeTypesThunk,
} from '../search';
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
    expect(options.map(({ value, hits }) => [value, hits])).toEqual([
      ['Test System A (sys-a)', ['f1', 'f2']],
      ['Test System B (sys-b)', ['f1']],
      ['logical-only', ['f2']],
      ['plain text', ['f3']],
    ]);
    expect(options[0].systemKey).toBe('sys-a');
    expect(options[0].ref).toContain('logical-a');
  });

  it('finds a logical name only when signed in', async () => {
    const attribute = {
      key: 'RegistrationSystem',
      name: 'Test field',
      type: TYPE_FUNCTION,
      isSystemField: true,
      options: [],
    };
    const search = searchReducer(
      { ...initialState, attributes: [attribute], filteredAttributes: [attribute] },
      receiveClassifications({ items: [createFunctionItem('f1', [systemA])], page: 1 }),
    );
    const store = createTestStore({ search });

    await store.dispatch(searchItemsThunk({ searchTerm: 'logical-a', authenticated: true }));
    expect(store.getState().search.items.map((item) => item.id)).toEqual(['f1']);

    await store.dispatch(searchItemsThunk({ searchTerm: 'logical-a', authenticated: false }));
    expect(store.getState().search.items).toEqual([]);
    expect(store.getState().search.filteredAttributes).toEqual([]);
  });

  it('matches each item by its own logical name when a system key is shared', async () => {
    const attribute = {
      key: 'RegistrationSystem',
      name: 'Test field',
      type: TYPE_FUNCTION,
      isSystemField: true,
      options: [],
    };
    const search = searchReducer(
      { ...initialState, attributes: [attribute], filteredAttributes: [attribute] },
      receiveClassifications({
        items: [
          createFunctionItem('f1', [systemA]),
          createFunctionItem('f2', [{ ...systemA, logical_name: 'other-logical-name' }]),
        ],
        page: 1,
      }),
    );
    const store = createTestStore({ search });

    await store.dispatch(searchItemsThunk({ searchTerm: 'logical-a', authenticated: true }));

    expect(store.getState().search.items.map((item) => item.id)).toEqual(['f1']);
  });

  it('does not highlight a public logical name in a signed-out search result', async () => {
    const attributes = [
      { key: 'RegistrationSystem', type: TYPE_FUNCTION, isSystemField: true, options: [] },
      { key: 'PublicityClass', type: TYPE_FUNCTION, options: [] },
    ];
    const item = createFunctionItem('f1', [{ logical_name: 'test-term' }]);
    item.function_attributes.PublicityClass = 'test-term';
    const search = searchReducer(
      { ...initialState, attributes, filteredAttributes: attributes },
      receiveClassifications({ items: [item], page: 1 }),
    );
    const store = createTestStore({ search });

    await store.dispatch(searchItemsThunk({ searchTerm: 'test-term', authenticated: false }));

    expect(store.getState().search.items[0].matchedAttributes.map((attr) => attr.key)).toEqual(['PublicityClass']);
  });
});
