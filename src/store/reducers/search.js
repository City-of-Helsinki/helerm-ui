/* eslint-disable sonarjs/no-nested-functions */
import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { cloneDeep, every, filter, findIndex, isEmpty, toLower, words } from 'lodash';

import {
  FACETED_SEARCH_DEFAULT_ATTRIBUTES,
  TYPE_ACTION,
  TYPE_CLASSIFICATION,
  TYPE_FUNCTION,
  TYPE_PHASE,
  TYPE_RECORD,
} from '../../constants';
import config from '../../config';
import api from '../../utils/api';
import { getAttributeDisplayText, getAttributeValueTexts } from '../../utils/attributeValue';

export const initialState = {
  actions: [],
  attributes: [],
  exportItems: [],
  metadata: {},
  classifications: [],
  filteredAttributes: [],
  functions: [],
  headers: {},
  isFetching: false,
  items: [],
  page: 1,
  phases: [],
  records: [],
  suggestions: [],
  terms: [],
};

const getFilteredHits = (filteredAttributes, type) => {
  const ids = filter(filteredAttributes, { type }).reduce((acc, attribute) => {
    const hits = attribute.options.reduce((optAcc, option) => {
      optAcc.push(...option.hits);
      return optAcc;
    }, []);
    acc.push(...hits);
    return acc;
  }, []);
  return [...new Set(ids)];
};

const getFacetHits = (facets) => {
  const byKeys = facets.reduce((acc, facet) => {
    if (Object.hasOwn(acc, facet.key)) {
      acc[facet.key].push(...facet.hits);
    } else {
      acc[facet.key] = [...facet.hits];
    }
    return acc;
  }, {});
  const ids = Object.keys(byKeys || {}).reduce((acc, key, index) => {
    const hits = [];
    if (Object.hasOwn(byKeys, key)) {
      byKeys[key].forEach((hit) => {
        if ((index === 0 && isEmpty(acc)) || acc.includes(hit)) {
          hits.push(hit);
        }
      });
    }
    return hits;
  }, []);
  return [...new Set(ids)];
};

const addFacetOption = (attribute, itemId, value) => {
  const index = findIndex(attribute.options, { value });
  if (index >= 0) {
    attribute.options[index].hits.push(itemId);
  } else {
    attribute.options.push({
      hits: [itemId],
      ref: toLower(value),
      value,
      selected: false,
    });
  }
};

const getFacetAttributesForType = (attributes, items, type) => {
  const typeAttributes = cloneDeep(filter(attributes, { type }));
  typeAttributes.forEach((attribute) => {
    items.forEach((item) => {
      if (
        item.attributes &&
        Object.hasOwn(item.attributes, attribute.key) &&
        !isEmpty(item.attributes[attribute.key])
      ) {
        const value = item.attributes[attribute.key];
        if (attribute.isSystemField) {
          // One option per system, identified by its display text
          new Set(getAttributeValueTexts(value)).forEach((text) => addFacetOption(attribute, item.id, text));
        } else {
          addFacetOption(attribute, item.id, value);
        }
      }
    });
  });
  return typeAttributes;
};

const getSearchTermsFilteredAttributes = (searchTerm, attributes, andTerms, orTerms, notTerms) => {
  if (!searchTerm) {
    return attributes;
  }

  return attributes.reduce((acc, attr) => {
    const options = filter(
      attr.options,
      (option) =>
        (isEmpty(andTerms) || every(andTerms, (st) => option.ref.includes(st))) &&
        (isEmpty(orTerms) || orTerms.some((st) => option.ref.includes(st))) &&
        (isEmpty(notTerms) || every(notTerms, (st) => !option.ref.includes(st))),
    );

    if (!isEmpty(options)) {
      acc.push({ ...attr, options, open: false, showAll: false });
    }

    return acc;
  }, []);
};

const getSelectedItemsForType = (attributes, type, items) => {
  const ids = filter(attributes, { type }).reduce((acc, attribute) => {
    const attrHits = attribute.options.reduce((valAcc, val) => {
      if (val.selected) {
        valAcc.push(...val.hits);
      }
      return valAcc;
    }, []);
    acc.push(...attrHits);
    return acc;
  }, []);
  const uniqIds = new Set(ids);
  return filter(items, (item) => uniqIds.has(item.id));
};

const parseTerms = (searchTerm) => {
  const TERM_AND = 'AND';
  const TERM_NOT = 'NOT';
  const TERM_OR = 'OR';
  const terms = words(searchTerm, /[^, ]+/g);

  return terms.reduce(
    (acc, term, index) => {
      const isOperator = [TERM_AND, TERM_NOT, TERM_OR].includes(term);
      if (!isOperator) {
        acc.terms.push(toLower(term).trim());
      }
      if (isOperator || index + 1 === terms.length) {
        if (term === TERM_OR || acc.lastOperator === TERM_OR) {
          acc.orTerms.push(acc.terms.join(' '));
          acc.terms = [];
        } else if (acc.lastOperator === TERM_NOT) {
          acc.notTerms.push(acc.terms.join(' '));
          acc.terms = [];
        } else {
          acc.andTerms.push(acc.terms.join(' '));
          acc.terms = [];
        }
      }
      if (isOperator) {
        acc.lastOperator = term;
      }
      return acc;
    },
    {
      andTerms: [],
      notTerms: [],
      orTerms: [],
      terms: [],
      lastOperator: null,
    },
  );
};

let isFetchingClassifications = false;
let currentAbortController = null;
let paginationCompletedSuccessfully = false;
let currentSessionId = null;
let activePaginationPages = new Set();

const shouldCancelFetch = (sessionId) => {
  if (currentAbortController?.signal.aborted || (currentSessionId && currentSessionId !== sessionId)) {
    // Clean up if this is an old session
    if (sessionId !== currentSessionId) {
      isFetchingClassifications = false;
      activePaginationPages.clear();
    }
    return true;
  }
  return false;
};

const initializeFetch = (page, dispatch, sessionId) => {
  if (page === 1) {
    isFetchingClassifications = true;
    currentSessionId = sessionId;
    activePaginationPages.clear();
    dispatch(requestClassifications());
  }
  activePaginationPages.add(page);
};

const finalizeFetch = (page, dispatch) => {
  dispatch(classificationsReady());
  isFetchingClassifications = false;
  paginationCompletedSuccessfully = true;
  activePaginationPages.clear();
};

const handleFetchError = (page, dispatch, error, sessionId) => {
  // Clean up state for any error in the current session
  if (sessionId === currentSessionId) {
    isFetchingClassifications = false;
    activePaginationPages.clear();
  } else {
    activePaginationPages.delete(page);
  }
  dispatch(classificationsError());
  return { error: error instanceof Error ? error.message : 'Failed to fetch classifications' };
};

const createNewAbortController = () => {
  // Abort any existing controller
  if (currentAbortController && !currentAbortController.signal.aborted) {
    currentAbortController.abort();
  }
  currentAbortController = new AbortController();
};

const initializeNewSession = (sessionId) => {
  currentSessionId = sessionId;
  isFetchingClassifications = false;
  paginationCompletedSuccessfully = false;
  activePaginationPages.clear();
};

const validateSessionForFetch = (page, sessionId) => {
  if (page === 1) {
    // New search session - always valid
    createNewAbortController();
    initializeNewSession(sessionId);
    return true;
  }

  // For pagination pages, validate session state
  return !(!currentAbortController || currentAbortController.signal.aborted || currentSessionId !== sessionId);
};

const handleSuccessfulFetch = async (json, page, token, dispatch, sessionId) => {
  dispatch(receiveClassifications({ items: json.results, page }));
  activePaginationPages.delete(page);

  // Handle pagination or completion
  if (json.next && !currentAbortController?.signal.aborted && currentSessionId === sessionId) {
    const nextPage = page + 1;
    // Prevent duplicate requests for the same page
    if (!activePaginationPages.has(nextPage)) {
      return dispatch(fetchClassificationsThunk({ page: nextPage, token, sessionId }));
    }
  }

  finalizeFetch(page, dispatch);
  return { complete: true, page };
};

export const fetchClassificationsThunk = createAsyncThunk(
  'search/fetchClassifications',
  async ({ page = 1, token = null, sessionId = null } = {}, { dispatch, getState }) => {
    const isInitialPage = page === 1;
    // Generate session ID for new searches
    const currentSession = sessionId || (isInitialPage ? Date.now().toString() : currentSessionId);

    // Prevent duplicate requests for the same page in the same session
    if (activePaginationPages.has(page) && currentSession === currentSessionId) {
      return { skipped: true, reason: 'duplicate-page' };
    }

    if (!validateSessionForFetch(page, currentSession)) {
      return { cancelled: true, reason: 'invalid-session' };
    }

    if (shouldCancelFetch(currentSession)) {
      return { cancelled: true, reason: 'aborted' };
    }

    if (isFetchingClassifications && isInitialPage) {
      return { skipped: true, reason: 'already-fetching' };
    }

    try {
      initializeFetch(page, dispatch, currentSession);

      const pageSize = config.SEARCH_PAGE_SIZE;

      if (isInitialPage) {
        await dispatch(updateAttributeTypesThunk(getState().ui.attributeTypes));
      }

      // Check cancellation before API call
      if (shouldCancelFetch(currentSession)) {
        return { cancelled: true, reason: 'aborted-before-api' };
      }

      const requestOptions = currentAbortController?.signal ? { signal: currentAbortController.signal } : {};

      const response = await api.get(
        'classification',
        {
          include_related: true,
          page_size: pageSize,
          page,
        },
        requestOptions,
        token,
      );

      const json = await response.json();

      // Check cancellation before processing results
      if (shouldCancelFetch(currentSession)) {
        return { cancelled: true, reason: 'aborted-after-api' };
      }

      return await handleSuccessfulFetch(json, page, token, dispatch, currentSession);
    } catch (error) {
      return handleFetchError(page, dispatch, error, currentSession);
    }
  },
);

export const updateAttributeTypesThunk = createAsyncThunk(
  'search/updateAttributeTypes',
  async (attributeTypes, { dispatch }) => {
    const attributes = Object.keys(attributeTypes || {}).reduce((acc, key) => {
      if (Object.hasOwn(attributeTypes, key)) {
        const attr = attributeTypes[key];
        attr.allowedIn.forEach((type) => {
          acc.push({
            key,
            name: attr.name,
            type,
            isSystemField: !!attr.isSystemField,
          });
        });
      }
      return acc;
    }, []);

    const metadata = FACETED_SEARCH_DEFAULT_ATTRIBUTES.reduce(
      (acc, attr) => {
        acc[attr.key] = {
          name: attr.name,
        };
        return acc;
      },
      { ...attributeTypes },
    );

    const allAttributes = [...FACETED_SEARCH_DEFAULT_ATTRIBUTES, ...attributes].map((attr) => ({
      ...attr,
      open: false,
      showAll: false,
      options: [],
    }));

    dispatch(
      setAttributeTypes({
        attributes: allAttributes,
        metadata,
      }),
    );

    return {
      attributes: allAttributes,
      metadata,
    };
  },
);

export const searchItemsThunk = createAsyncThunk(
  'search/searchItems',
  async ({ searchTerm, type, isSuggestionsOnly = false }, { dispatch, getState }) => {
    const { attributes } = getState().search;
    const parsed = parseTerms(searchTerm);
    const { andTerms, notTerms, orTerms } = parsed;

    const filteredAttributes = getSearchTermsFilteredAttributes(searchTerm, attributes, andTerms, orTerms, notTerms);

    const classifications = getFilteredHits(filteredAttributes, TYPE_CLASSIFICATION);

    const functions = getFilteredHits(filteredAttributes, TYPE_FUNCTION);
    const phases = getFilteredHits(filteredAttributes, TYPE_PHASE);
    const actions = getFilteredHits(filteredAttributes, TYPE_ACTION);
    const records = getFilteredHits(filteredAttributes, TYPE_RECORD);

    const suggestions = [
      {
        type: TYPE_CLASSIFICATION,
        hits: classifications,
      },
      {
        type: TYPE_FUNCTION,
        hits: functions,
      },
      {
        type: TYPE_PHASE,
        hits: phases,
      },
      {
        type: TYPE_ACTION,
        hits: actions,
      },
      {
        type: TYPE_RECORD,
        hits: records,
      },
    ];

    if (isSuggestionsOnly) {
      dispatch(searchSuggestionsAction(suggestions));
      return { suggestions };
    }

    dispatch(
      searchItemsAction({
        classifications: !type || type === TYPE_CLASSIFICATION ? classifications : [],
        filteredAttributes,
        functions: type === TYPE_FUNCTION || (!type && isEmpty(classifications)) ? functions : [],
        phases: type === TYPE_PHASE || (!type && isEmpty(classifications) && isEmpty(functions)) ? phases : [],
        actions:
          type === TYPE_ACTION || (!type && isEmpty(classifications) && isEmpty(functions) && isEmpty(phases))
            ? actions
            : [],
        records:
          type === TYPE_RECORD ||
          (!type && isEmpty(classifications) && isEmpty(functions) && isEmpty(phases) && isEmpty(actions))
            ? records
            : [],
        suggestions: [],
        terms: [...andTerms, ...orTerms],
      }),
    );

    return {
      classifications,
      functions,
      phases,
      actions,
      records,
      filteredAttributes,
    };
  },
);

export const filterItemsThunk = createAsyncThunk(
  'search/filterItems',
  async (selectedFacets, { dispatch, getState }) => {
    if (
      !isEmpty(selectedFacets[TYPE_CLASSIFICATION]) ||
      !isEmpty(selectedFacets[TYPE_FUNCTION]) ||
      !isEmpty(selectedFacets[TYPE_PHASE]) ||
      !isEmpty(selectedFacets[TYPE_ACTION]) ||
      !isEmpty(selectedFacets[TYPE_RECORD])
    ) {
      const classifications = getFacetHits(selectedFacets[TYPE_CLASSIFICATION]);
      const functions = getFacetHits(selectedFacets[TYPE_FUNCTION]);
      const phases = getFacetHits(selectedFacets[TYPE_PHASE]);
      const actions = getFacetHits(selectedFacets[TYPE_ACTION]);
      const records = getFacetHits(selectedFacets[TYPE_RECORD]);

      dispatch(
        searchItemsAction({
          classifications,
          functions,
          phases,
          actions,
          records,
        }),
      );
      return {
        classifications,
        functions,
        phases,
        actions,
        records,
      };
    }

    const { filteredAttributes } = getState().search;
    const classifications = getFilteredHits(filteredAttributes, TYPE_CLASSIFICATION);
    const functions = isEmpty(classifications) ? getFilteredHits(filteredAttributes, TYPE_FUNCTION) : [];
    const phases =
      isEmpty(classifications) && isEmpty(functions) ? getFilteredHits(filteredAttributes, TYPE_PHASE) : [];
    const actions =
      isEmpty(classifications) && isEmpty(functions) && isEmpty(phases)
        ? getFilteredHits(filteredAttributes, TYPE_ACTION)
        : [];
    const records =
      isEmpty(classifications) && isEmpty(functions) && isEmpty(phases) && isEmpty(actions)
        ? getFilteredHits(filteredAttributes, TYPE_RECORD)
        : [];

    dispatch(
      searchItemsAction({
        classifications,
        functions,
        phases,
        actions,
        records,
      }),
    );

    return {
      classifications,
      functions,
      phases,
      actions,
      records,
    };
  },
);

export const resetSuggestionsThunk = createAsyncThunk('search/resetSuggestions', async (_, { dispatch }) => {
  dispatch(searchSuggestionsAction([]));
});

const searchSlice = createSlice({
  name: 'search',
  initialState,
  reducers: {
    classificationsError: (state) => {
      state.isFetching = false;
      state.items = [];
    },
    classificationsReady: (state) => {
      state.isFetching = false;
    },
    requestClassifications: (state) => {
      state.isFetching = true;
    },
    cancelClassificationFetch: (state) => {
      // The actual cancellation is handled by aborting the module-level controller
      // This action is kept for component interface compatibility
      if (currentAbortController) {
        currentAbortController.abort();
      }
      // Only clear data if pagination was incomplete - preserve completed results
      if (!paginationCompletedSuccessfully) {
        state.classifications = [];
        state.items = [];
      }
      state.isFetching = false;
    },
    receiveClassifications: (state, action) => {
      const { items, page } = action.payload;
      const isAdd = page > 1;

      const data = items.reduce(
        (acc, item) => {
          const name = `${item.code} ${item.title}`;
          const parent = item.parent ? acc.headers[item.parent.id] || state.headers[item.parent.id] : null;
          const path = parent ? [...parent.path, name] : [name];
          const parents = parent ? [...parent.parents, item.parent.id] : [];
          acc.headers[item.id] = { name, parents, path };
          acc.classifications.push({
            ...item,
            attributes: {
              additional_information: item.additional_information,
              name,
              description: item.description,
              related_classification: item.related_classification,
              description_internal: item.description_internal,
            },
            classification: item.id,
            function: item.function || null,
            name,
            parents,
            path: parent ? parent.path : [],
            type: TYPE_CLASSIFICATION,
          });
          if (item.function) {
            parents.push(item.id);
            acc.functions.push({
              attributes: {
                ...item.function_attributes,
                function_state: item.function_state,
                function_valid_from: item.function_valid_from,
                function_valid_to: item.function_valid_to,
              },
              children: null,
              classification: item.id,
              function: item.function,
              id: item.function,
              name,
              parents,
              path,
              type: TYPE_FUNCTION,
            });
          }
          if (item.phases) {
            item.phases.forEach((phase) => {
              acc.phases.push({
                attributes: phase.attributes,
                classification: item.id,
                function: item.function,
                id: phase.id,
                name: phase.name || '',
                parents: [...parents, phase.function],
                path,
                type: TYPE_PHASE,
              });
              if (phase.actions) {
                phase.actions.forEach((action) => {
                  acc.actions.push({
                    attributes: action.attributes,
                    classification: item.id,
                    function: item.function,
                    id: action.id,
                    name: action.name || '',
                    parents: [...parents, phase.function, phase.id],
                    path,
                    type: TYPE_ACTION,
                  });
                  if (action.records) {
                    action.records.forEach((record) => {
                      acc.records.push({
                        attributes: record.attributes,
                        classification: item.id,
                        function: item.function,
                        id: record.id,
                        name: record.name || '',
                        parents: [...parents, phase.function, phase.id, action.id],
                        path,
                        type: TYPE_RECORD,
                      });
                    });
                  }
                });
              }
            });
          }
          return acc;
        },
        {
          actions: [],
          classifications: [],
          functions: [],
          headers: {},
          phases: [],
          records: [],
        },
      );

      const { actions, classifications, functions, headers, phases, records } = data;

      const classificationAttr = getFacetAttributesForType(state.attributes, classifications, TYPE_CLASSIFICATION);
      const functionAttr = getFacetAttributesForType(state.attributes, functions, TYPE_FUNCTION);
      const phaseAttr = getFacetAttributesForType(state.attributes, phases, TYPE_PHASE);
      const actionAttr = getFacetAttributesForType(state.attributes, actions, TYPE_ACTION);
      const recordAttr = getFacetAttributesForType(state.attributes, records, TYPE_RECORD);
      const filteredAttributes = [...classificationAttr, ...functionAttr, ...phaseAttr, ...actionAttr, ...recordAttr];

      // Preserve UI state (open/showAll) from existing filteredAttributes
      filteredAttributes.forEach((attr) => {
        const existing = state.filteredAttributes.find((a) => a.key === attr.key && a.type === attr.type);
        if (existing) {
          attr.open = existing.open;
          attr.showAll = existing.showAll;
        }
      });

      if (isAdd) {
        state.actions.push(...actions);
        state.classifications.push(...classifications);
        state.functions.push(...functions);
        state.phases.push(...phases);
        state.records.push(...records);
        state.items.push(...classifications);
        state.exportItems.push(...classifications);
      } else {
        state.actions = actions;
        state.classifications = classifications;
        state.functions = functions;
        state.phases = phases;
        state.records = records;
        state.items = classifications;
        state.exportItems = [...state.exportItems, ...classifications];
      }

      state.attributes = filteredAttributes;
      state.filteredAttributes = filteredAttributes;
      Object.assign(state.headers, headers);
      state.page = page;
    },
    setAttributeTypes: (state, action) => {
      state.attributes = action.payload.attributes;
      state.metadata = action.payload.metadata;
      // Only reset filteredAttributes if there are no current search results
      if (isEmpty(state.items)) {
        state.filteredAttributes = action.payload.attributes;
      }
    },
    searchItemsAction: (state, action) => {
      const { classifications, functions, phases, actions, records } = state;
      const { filteredAttributes } = action.payload;
      const terms = action.payload.terms || state.terms;

      if (
        isEmpty(action.payload.classifications) &&
        isEmpty(action.payload.functions) &&
        isEmpty(action.payload.phases) &&
        isEmpty(action.payload.actions) &&
        isEmpty(action.payload.records)
      ) {
        state.exportItems = !filteredAttributes ? functions : [];
        state.filteredAttributes = filteredAttributes || state.filteredAttributes;
        state.items = [];
        state.suggestions = [];
        state.terms = terms;
        return;
      }

      const filteredItems = [
        {
          facet: action.payload.classifications,
          items: classifications,
        },
        {
          facet: action.payload.functions,
          items: functions,
        },
        {
          facet: action.payload.phases,
          items: phases,
        },
        {
          facet: action.payload.actions,
          items: actions,
        },
        {
          facet: action.payload.records,
          items: records,
        },
      ].reduce((acc, current) => {
        if (!isEmpty(current.facet)) {
          return filter(
            current.items,
            (item) =>
              current.facet.includes(item.id) &&
              (isEmpty(acc) || (!isEmpty(acc) && acc.some((a) => (item.parents || []).includes(a.id)))),
          );
        }
        return acc;
      }, []);

      const items = filteredItems.map((item) => {
        if (!isEmpty(terms)) {
          const matchedAttributes = Object.keys(item.attributes || {}).reduce((acc, key) => {
            if (Object.hasOwn(item.attributes, key) && key !== 'name') {
              const attrValue = getAttributeDisplayText(item.attributes[key]);
              const isHit = terms.some((term) => new RegExp(term, 'gi').test(attrValue));
              if (isHit) {
                const value = terms.reduce(
                  (valAcc, term) => valAcc.replace(new RegExp(term, 'gi'), (match) => `<mark>${match}</mark>`),
                  attrValue,
                );
                acc.push({ key, value });
              }
            }
            return acc;
          }, []);
          return {
            ...item,
            matchedAttributes,
            matchedName: isEmpty(terms)
              ? item.name
              : terms.reduce(
                  (acc, term) => acc.replace(new RegExp(term, 'gi'), (match) => `<mark>${match}</mark>`),
                  item.name || '',
                ),
          };
        }
        return item;
      });

      const exportItems = items.reduce((acc, item) => {
        const accClass = item.classification ? acc.find((a) => a.classification === item.classification) : null;
        if (!accClass) {
          if (item.type === TYPE_CLASSIFICATION) {
            acc.push(item);
          } else {
            const classification = classifications.find((c) => c.id === item.classification);
            if (classification) {
              acc.push(classification);
            }
          }
        }
        return acc;
      }, []);

      state.filteredAttributes = filteredAttributes || state.filteredAttributes;
      state.exportItems = exportItems;
      state.items = items;
      state.suggestions = [];
      state.terms = action.payload.terms || terms;
    },
    searchSuggestionsAction: (state, action) => {
      state.suggestions = action.payload;
    },
    toggleAttribute: (state, action) => {
      const { key, open, showAll, type } = action.payload;
      const index = findIndex(state.filteredAttributes, { key, type });

      if (index >= 0) {
        state.filteredAttributes[index].open = !open;
        state.filteredAttributes[index].showAll = !open ? false : showAll;
      }
    },
    toggleAttributeOption: (state, action) => {
      const { key, type, options } = action.payload.attribute;
      const { selected, value } = action.payload.option;
      const attributeIndex = findIndex(state.filteredAttributes, { key, type });
      const valueIndex = findIndex(options, { value });

      if (attributeIndex >= 0 && valueIndex >= 0) {
        state.filteredAttributes[attributeIndex].options[valueIndex].selected = !selected;

        const classificationItems = getSelectedItemsForType(
          state.filteredAttributes,
          TYPE_CLASSIFICATION,
          state.classifications,
        );
        const functionItems = getSelectedItemsForType(state.filteredAttributes, TYPE_FUNCTION, state.functions);
        const phaseItems = getSelectedItemsForType(state.filteredAttributes, TYPE_PHASE, state.phases);
        const actionItems = getSelectedItemsForType(state.filteredAttributes, TYPE_ACTION, state.actions);
        const recordItems = getSelectedItemsForType(state.filteredAttributes, TYPE_RECORD, state.records);

        state.items = [...classificationItems, ...functionItems, ...phaseItems, ...actionItems, ...recordItems];
      }
    },
    toggleShowAllAttributeOptions: (state, action) => {
      const { key, showAll, type } = action.payload;
      const index = findIndex(state.filteredAttributes, { key, type });

      if (index >= 0) {
        state.filteredAttributes[index].showAll = !showAll;
      }
    },
  },
});

export const {
  classificationsError,
  classificationsReady,
  requestClassifications,
  receiveClassifications,
  setAttributeTypes,
  searchItemsAction,
  searchSuggestionsAction,
  toggleAttribute,
  toggleAttributeOption,
  toggleShowAllAttributeOptions,
  cancelClassificationFetch,
} = searchSlice.actions;

export const attributesSelector = (state) => state.search.attributes;
export const classificationsSelector = (state) => state.search.classifications;
export const filteredAttributesSelector = (state) => state.search.filteredAttributes;
export const itemsSelector = (state) => state.search.items;
export const suggestionsSelector = (state) => state.search.suggestions;
export const termsSelector = (state) => state.search.terms;
export const isFetchingSelector = (state) => state.search.isFetching;
export const exportItemsSelector = (state) => state.search.exportItems;
export const metadataSelector = (state) => state.search.metadata;
export const functionsSelector = (state) => state.search.functions;
export const phasesSelector = (state) => state.search.phases;
export const actionsSelector = (state) => state.search.actions;
export const recordsSelector = (state) => state.search.records;

export default searchSlice.reducer;
