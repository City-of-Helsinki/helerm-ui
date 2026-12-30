import PropTypes from 'prop-types';
import classnames from 'classnames';
import DOMPurify from 'dompurify';

import { TYPE_LABELS } from '../../../constants';
import { getAttributeDisplayText } from '../../../utils/attributeValue';

import './FacetedSearchResults.scss';

const renderSystemAttributes = (item, metadata, authenticated) => {
  if (!authenticated) {
    return null;
  }
  const matchedKeys = new Set((item.matchedAttributes || []).map((attr) => attr.key));
  return Object.entries(item.attributes || {}).flatMap(([key, rawValue]) => {
    if (!metadata[key]?.isSystemField || matchedKeys.has(key)) {
      return [];
    }
    const value = getAttributeDisplayText(rawValue);
    return value
      ? [
          <div className='faceted-search-results-item-attribute' key={`${item.id}-${key}`}>
            {metadata[key].name || key}: {value}
          </div>,
        ]
      : [];
  });
};

const FacetedSearchResults = ({ items, highlightedId, metadata, onSelectItem, authenticated = false }) => {
  const validItems = items.filter((item) => item?.id);

  return (
    <div className='faceted-search-results'>
      <div className='faceted-search-results-size'>Hakutulokset ({validItems.length})</div>
      {validItems.map((item, index) => (
        <button
          type='button'
          className={classnames('unstyled-button', 'faceted-search-results-item', {
            'faceted-search-results-item-selected': item.id === highlightedId,
          })}
          // eslint-disable-next-line @eslint-react/no-array-index-key
          key={`${item.type}-${item.id}-${index}`}
          onClick={() => onSelectItem(item)}
        >
          <div className='faceted-search-results-item-info'>
            <div className='faceted-search-results-item-type'>{TYPE_LABELS[item.type]}</div>
            <div
              className='faceted-search-results-item-title'
              // eslint-disable-next-line @eslint-react/dom/no-dangerously-set-innerhtml
              dangerouslySetInnerHTML={{
                __html: DOMPurify.sanitize(item.matchedName || item.name, { ALLOWED_TAGS: ['mark'] }),
              }}
            />
            <div className='faceted-search-results-item-path'>{item.path ? item.path.join(' > ') : ''}</div>
            {(item.matchedAttributes || []).map((attr) => (
              <div
                className='faceted-search-results-item-attribute'
                key={`${item.id}-${attr.key}`}
                // eslint-disable-next-line @eslint-react/dom/no-dangerously-set-innerhtml
                dangerouslySetInnerHTML={{
                  __html: DOMPurify.sanitize(
                    `${metadata[attr.key] ? metadata[attr.key].name : attr.key}: ${attr.value}`,
                    { ALLOWED_TAGS: ['mark'] },
                  ),
                }}
              />
            ))}
            {renderSystemAttributes(item, metadata, authenticated)}
          </div>
          <div className='faceted-search-results-item-link'>
            <i
              className={classnames('fa', {
                'fa-angle-right': item.id !== highlightedId,
                'fa-angle-left': item.id === highlightedId,
              })}
            />
          </div>
        </button>
      ))}
    </div>
  );
};

FacetedSearchResults.propTypes = {
  highlightedId: PropTypes.string,
  items: PropTypes.array.isRequired,
  metadata: PropTypes.object.isRequired,
  onSelectItem: PropTypes.func.isRequired,
  authenticated: PropTypes.bool,
};

export default FacetedSearchResults;
