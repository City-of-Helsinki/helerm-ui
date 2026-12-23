import { BrowserRouter } from 'react-router-dom';
import { screen, act, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import FacetedSearch from '../FacetedSearch';
import renderWithProviders, { storeDefaultState, createTestStore } from '../../../utils/renderWithProviders';
import api from '../../../utils/api';
import useAuth from '../../../hooks/useAuth';
import { classification, attributeTypes, template } from '../../../utils/__mocks__/mockHelpers';
import { TYPE_CLASSIFICATION, TYPE_FUNCTION } from '../../../constants';

const mockClassificationResponse = {
  count: classification.length,
  next: null,
  previous: null,
  results: classification,
};

vi.spyOn(api, 'get').mockImplementation((url) => {
  if (url === 'all-search') {
    return Promise.resolve({
      ok: true,
      json: () => ({ facet_filter_contract: 1, next: null, results: [] }),
    });
  }
  if (url.includes('classification')) {
    return Promise.resolve({
      ok: true,
      json: () => mockClassificationResponse,
    });
  }
  if (url.includes('attribute/schemas')) {
    return Promise.resolve({
      ok: true,
      json: () => attributeTypes,
    });
  }
  if (url.includes('attribute') && !url.includes('schemas')) {
    return Promise.resolve({
      ok: true,
      json: () => ({ results: [] }),
    });
  }
  if (url.includes('templates')) {
    return Promise.resolve({
      ok: true,
      json: () => template,
    });
  }
  return Promise.resolve({ ok: true, json: () => ({}) });
});

const createMockData = () => {
  const mockSearchResults = classification.slice(0, 2).map((item) => ({
    id: item.id,
    type: TYPE_CLASSIFICATION,
    title: item.title,
    name: item.title,
    code: item.code,
    path: ['Root', 'Parent', item.title],
    attributes: {
      name: item.title,
      description: item.description || '',
      additional_information: item.additional_information || '',
    },
  }));

  const mockSuggestions = [
    {
      type: TYPE_CLASSIFICATION,
      count: classification.length,
      label: 'Tehtäväluokka',
    },
    {
      type: TYPE_FUNCTION,
      count: 3,
      label: 'Toiminto',
    },
  ];

  const retentionPeriodAttribute = {
    key: 'RetentionPeriod',
    name: 'Säilytysaika',
    type: TYPE_CLASSIFICATION,
    options: [
      { value: '-1', count: 1, hits: ['item1'] },
      { value: '5', count: 2, hits: ['item2', 'item3'] },
      { value: '10', count: 1, hits: ['item4'] },
    ],
    open: true,
    showAll: false,
  };

  const mockFilteredAttributes = {
    [TYPE_CLASSIFICATION]: [retentionPeriodAttribute],
  };

  const mockMetadata = {
    name: { name: 'Nimi' },
    description: { name: 'Kuvaus' },
    additional_information: { name: 'Lisätiedot' },
    RetentionPeriod: {
      name: 'Säilytysaika',
      values: [
        { value: '-1', name: 'Pysyvästi' },
        { value: '5', name: '5 vuotta' },
        { value: '10', name: '10 vuotta' },
      ],
    },
  };

  return {
    searchResults: mockSearchResults,
    suggestions: mockSuggestions,
    filteredAttributes: mockFilteredAttributes,
    metadata: mockMetadata,
    retentionPeriodAttribute,
  };
};

const mockData = createMockData();
const defaultAuth = vi.mocked(useAuth).getMockImplementation();

const renderComponent = (initialState = {}) => {
  const state = {
    search: {
      ...storeDefaultState.search,
      dataAuthenticated: true,
      ...initialState,
    },
    ui: {
      ...storeDefaultState.ui,
    },
  };

  const store = createTestStore(state);
  const user = userEvent.setup();

  const component = renderWithProviders(
    <BrowserRouter>
      <FacetedSearch />
    </BrowserRouter>,
    { store },
  );

  return { ...component, user, store };
};

describe('<FacetedSearch />', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.mocked(useAuth).mockImplementation(defaultAuth);
  });

  it('renders correctly', () => {
    renderComponent();
  });

  it('performs search when submitting the form', async () => {
    const searchTerm = 'Terv';

    const { user, store } = renderComponent();

    const searchInput = screen.getByPlaceholderText(/Vapaasanahaku/i);
    await user.type(searchInput, searchTerm);

    const searchButton = screen.getByRole('button', { name: /Hae/i });
    await user.click(searchButton);

    const searchAction = store.getActions().find((action) => action.type === 'search/searchItems/pending');

    expect(searchAction).toBeTruthy();
  });

  it('submits search when pressing enter in search field', async () => {
    const { user, store } = renderComponent();

    const searchInput = screen.getByPlaceholderText(/Vapaasanahaku/i);
    await user.type(searchInput, 'test{enter}');

    const searchAction = store.getActions().find((action) => action.type === 'search/searchItems/pending');
    expect(searchAction).toBeTruthy();
  });

  it('shows suggestions when typing in the search field', async () => {
    const { user } = renderComponent({
      suggestions: mockData.suggestions,
    });

    const searchInput = screen.getByPlaceholderText(/Vapaasanahaku/i);
    await user.type(searchInput, 'test');

    expect(screen.getByText('Rajaukset')).toBeInTheDocument();

    const suggestions = document.querySelectorAll('.faceted-search-suggestion');
    expect(suggestions.length).toBeGreaterThan(0);
  });

  it('does not show suggestions for short search terms', async () => {
    const { user } = renderComponent();

    const searchInput = screen.getByPlaceholderText(/Vapaasanahaku/i);
    await user.type(searchInput, 't');

    const suggestions = document.querySelector('.faceted-search-suggestions.show');
    expect(suggestions).toBeFalsy();
  });

  it('displays search results and handles click interactions', async () => {
    const { user } = renderComponent({
      items: mockData.searchResults,
      metadata: mockData.metadata,
    });

    expect(screen.getByText(`Hakutulokset (${mockData.searchResults.length})`)).toBeInTheDocument();

    const resultItems = screen.getAllByText('Tehtäväluokka');
    expect(resultItems.length).toBe(mockData.searchResults.length);

    const resultItem = resultItems[0].closest('.faceted-search-results-item');
    await user.click(resultItem);

    expect(document.querySelector('.faceted-search-preview')).toBeInTheDocument();

    // Get the sticky element and mock its position to trigger sticky behavior
    const stickyElement = document.querySelector('.faceted-search-preview').children[0].children[0];

    // Mock getBoundingClientRect to simulate the element being above the scroll position
    const mockGetBoundingClientRect = vi.fn();
    mockGetBoundingClientRect.mockReturnValue({
      top: 100,
      left: 50,
      width: 300,
      height: 60,
    });

    if (stickyElement) {
      stickyElement.getBoundingClientRect = mockGetBoundingClientRect;
      stickyElement.children[0].getBoundingClientRect = mockGetBoundingClientRect;

      // Simulate scroll to trigger sticky behavior
      await act(async () => {
        Object.defineProperty(window, 'scrollY', { value: 200 });
        window.dispatchEvent(new Event('scroll'));

        // Wait for the sticky state to update
        await new Promise((resolve) => setTimeout(resolve, 10));
      });
    }

    expect(document.querySelector('.faceted-search-preview-sticky')).toBeInTheDocument();
  });

  it('passes sign-in state and system metadata to search results', () => {
    renderComponent({
      items: [{
        id: 'result-1',
        type: TYPE_FUNCTION,
        name: 'Test result',
        attributes: { TestSystem: [{ name: 'Test system', key: 'SYS-0000001', logical_name: 'Test logical name' }] },
      }],
      metadata: { TestSystem: { name: 'Test system field', isSystemField: true } },
    });

    expect(screen.getByText('Test system field: Test system (SYS-0000001)')).toBeInTheDocument();
  });

  it('renders facet options correctly with filteredAttributes', () => {
    const { store } = renderComponent({
      filteredAttributes: mockData.filteredAttributes,
      metadata: mockData.metadata,
    });

    expect(screen.getByText(/Tehtäväluokka/)).toBeInTheDocument();

    const state = store.getState();
    expect(state.search.filteredAttributes).toEqual(mockData.filteredAttributes);
  });

  it('resets the search when reset button is clicked', async () => {
    const { user, store } = renderComponent({
      items: mockData.searchResults,
      searchTerm: 'test',
      selectedFacets: {
        classification: [{ key: 'RetentionPeriod', value: '-1', name: 'Säilytysaika', type: TYPE_CLASSIFICATION }],
        function: [],
        phase: [],
        action: [],
        record: [],
      },
      terms: ['test'],
    });

    const resetButton = screen.getByText('Poista rajaukset');
    expect(resetButton).toBeInTheDocument();

    await user.click(resetButton);

    const actions = store.getActions();

    expect(actions).toContainEqual(
      expect.objectContaining({
        type: 'search/searchItems/pending',
      }),
    );

    const searchAction = actions.find((action) => action.type === 'search/searchItems/pending');

    expect(searchAction.meta.arg.searchTerm).toBe('');
  });

  it('handles empty results and loading state correctly', () => {
    const { unmount } = renderComponent({
      items: [],
      isFetching: false,
    });
    expect(screen.getByText('Hakutulokset (0)')).toBeInTheDocument();

    unmount();

    renderComponent({
      isFetching: true,
    });

    expect(document.querySelector('.faceted-search-loader')).toBeInTheDocument();
    expect(document.querySelector('.fa-spinner.fa-spin')).toBeInTheDocument();
  });

  it('handles preview item initialization and search with terms', () => {
    renderComponent({
      items: mockData.searchResults,
      filteredAttributes: mockData.filteredAttributes,
      terms: ['Test Search'],
      metadata: mockData.metadata,
      previewItem: {
        ...mockData.searchResults[0],
        attributes: {
          name: 'Test Item',
          description: 'Test description',
        },
        id: 'test-id',
        type: TYPE_CLASSIFICATION,
        path: ['Root', 'Parent', 'Test'],
      },
    });

    expect(screen.getByText('Hakutulokset (2)')).toBeInTheDocument();
    expect(document.querySelector('.faceted-search-results')).toBeInTheDocument();
    expect(document.querySelector('.faceted-search-preview')).toBeInTheDocument();
  });

  it('handles facet interactions and suggestions', async () => {
    const { user } = renderComponent({
      filteredAttributes: mockData.filteredAttributes,
      suggestions: mockData.suggestions,
      facetsOpen: [TYPE_CLASSIFICATION],
      metadata: mockData.metadata,
    });

    const facetTitle = document.querySelector('.faceted-search-facets-item-title');
    const facetButton = facetTitle;

    const iconInitial = facetButton.querySelector('i');
    expect(iconInitial).toHaveClass('fa-angle-down');

    await user.click(facetButton);
    expect(facetButton.querySelector('i')).toHaveClass('fa-angle-up');

    const searchInput = screen.getByPlaceholderText(/Vapaasanahaku/i);
    await user.type(searchInput, 'test');

    expect(screen.getByText('Rajaukset')).toBeInTheDocument();
    const suggestions = document.querySelectorAll('.faceted-search-suggestion');
    expect(suggestions.length).toBeGreaterThan(0);

    await user.click(suggestions[0]);

    // Clicking a suggestion triggers resetSuggestionsThunk, clearing suggestions from state
    await waitFor(() => {
      expect(document.querySelectorAll('.faceted-search-suggestion').length).toBe(0);
    });
  });

  it('shows one option per system with its count and selects it by its text', async () => {
    vi.mocked(api.get).mockResolvedValueOnce({
      ok: true,
      json: async () => ({ facet_filter_contract: 1, next: null, results: [{ id: 'item1', type: 1 }] }),
    });
    const systemAttribute = {
      key: 'RegistrationSystem',
      name: 'Test system field',
      type: TYPE_CLASSIFICATION,
      isSystemField: true,
      open: true,
      showAll: false,
      options: [
        { value: 'Test System A (sys-a)', systemKey: 'sys-a', ref: 'test system a (sys-a)', hits: ['item1', 'item2'], selected: false },
        { value: 'logical-only', ref: 'logical-only', hits: ['item2'], selected: false },
      ],
    };

    const { user, store } = renderComponent({
      filteredAttributes: [systemAttribute],
      classifications: [
        { id: 'item1', type: TYPE_CLASSIFICATION, name: 'Matching classification', attributes: {} },
        { id: 'item2', type: TYPE_CLASSIFICATION, name: 'Other classification', attributes: {} },
      ],
      metadata: { RegistrationSystem: { name: 'Test system field' } },
    });

    await user.click(document.querySelector('.faceted-search-facets-item-title'));

    const optionA = screen.getByRole('button', { name: /Test System A \(sys-a\)\s*\(2\)/ });
    expect(screen.getByRole('button', { name: /logical-only\s*\(1\)/ })).toBeInTheDocument();
    expect(document.body).not.toHaveTextContent('[object Object]');

    await user.click(optionA);

    expect(optionA).toHaveAttribute('aria-pressed', 'true');
    expect(store.getActions().some((action) => action.type === 'search/filterItems/pending')).toBe(true);
    await waitFor(() => {
      const request = vi.mocked(api.get).mock.calls.find(([endpoint]) => endpoint === 'all-search');
      expect(JSON.parse(decodeURIComponent(request[1].facet_filters))).toEqual({
        filters: [{ type: 'classification', field: 'classification_RegistrationSystem+key', values: ['sys-a'] }],
      });
    });
    expect(await screen.findByText('Matching classification')).toBeInTheDocument();
    expect(screen.queryByText('Other classification')).not.toBeInTheDocument();
  });

  it('hides system facets while signed out', async () => {
    vi.mocked(useAuth).mockReturnValue({ authenticated: false, getApiToken: () => undefined });
    const systemAttribute = {
      key: 'RegistrationSystem',
      name: 'Test system field',
      type: TYPE_CLASSIFICATION,
      isSystemField: true,
      open: true,
      options: [{ value: 'Test system', hits: ['item1'], ref: 'test system' }],
    };
    const { user } = renderComponent({ filteredAttributes: [systemAttribute] });
    await user.click(document.querySelector('.faceted-search-facets-item-title'));

    expect(screen.queryByText('Test system field')).not.toBeInTheDocument();
    expect(vi.mocked(api.get).mock.calls.filter(([endpoint]) => endpoint === 'all-search')).toHaveLength(0);
  });

  it('clears cached signed-in results if the page is opened after sign-out', async () => {
    vi.mocked(useAuth).mockReturnValue({ authenticated: false, getApiToken: () => 'stale-token' });
    const privateItem = {
      id: 'private-item',
      type: TYPE_CLASSIFICATION,
      name: 'Private cached result',
      attributes: {},
    };
    const { store } = renderComponent({
      dataAuthenticated: true,
      classifications: [privateItem],
      items: [privateItem],
      exportItems: [privateItem],
    });

    expect(screen.queryByText('Private cached result')).not.toBeInTheDocument();
    await waitFor(() => expect(store.getState().search.classifications).toEqual([]));
    expect(store.getState().search.exportItems).toEqual([]);
  });

  it('clears selected system filters and ignores a pending request on sign-out', async () => {
    const getApiToken = () => 'test-token';
    vi.mocked(useAuth).mockReturnValue({ authenticated: true, getApiToken });
    let resolveRequest;
    vi.mocked(api.get).mockImplementationOnce(
      () => new Promise((resolve) => { resolveRequest = resolve; }),
    );
    const systemAttribute = {
      key: 'RegistrationSystem',
      name: 'Test system field',
      type: TYPE_CLASSIFICATION,
      isSystemField: true,
      open: true,
      options: [{ value: 'Test system (SYS-1)', systemKey: 'SYS-1', hits: ['item1'], ref: 'test system' }],
    };
    const { user, rerender, store } = renderComponent({
      classifications: [{ id: 'item1', type: TYPE_CLASSIFICATION, name: 'Test classification', attributes: {} }],
      filteredAttributes: [systemAttribute],
    });
    await user.click(document.querySelector('.faceted-search-facets-item-title'));
    await user.click(screen.getByRole('button', { name: /Test system \(SYS-1\)/ }));
    expect(screen.getAllByText(/Test system field:/).length).toBeGreaterThan(0);

    vi.mocked(useAuth).mockReturnValue({ authenticated: false, getApiToken: () => undefined });
    rerender(<BrowserRouter><FacetedSearch /></BrowserRouter>);
    await waitFor(() => expect(screen.queryAllByText(/Test system field:/)).toHaveLength(0));
    await act(async () => {
      resolveRequest({
        ok: true,
        json: async () => ({ facet_filter_contract: 1, next: null, results: [{ id: 'item1', type: 1 }] }),
      });
    });

    expect(store.getState().search.items).toEqual([]);
    expect(screen.queryByText('Test classification')).not.toBeInTheDocument();
    expect(vi.mocked(api.get).mock.calls.filter(([endpoint]) => endpoint === 'all-search')).toHaveLength(1);
  });
});
