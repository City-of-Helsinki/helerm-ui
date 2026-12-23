const getSystemText = ({ key, name, logical_name: logicalName }) =>
  name && key ? `${name} (${key})` : name || logicalName || '';

const getSingleText = (value) => {
  if (typeof value === 'string') {
    return value;
  }

  if (typeof value === 'number') {
    return String(value);
  }

  if (value && typeof value === 'object' && !Array.isArray(value)) {
    if ('value' in value) {
      return typeof value.value === 'string' ? value.value : '';
    }

    return getSystemText(value);
  }

  return '';
};

/**
 * Turns a metadata value into display texts, one per item, in the saved order.
 * Handles text, `{ value }` and a list of selected-system objects. Any other form gives no texts.
 * @param {*} value
 * @returns {string[]}
 */
export const getAttributeValueTexts = (value) =>
  (Array.isArray(value) ? value : [value]).map(getSingleText).filter(Boolean);

/**
 * @param {*} value
 * @returns {string} the texts of the value joined with ", "
 */
export const getAttributeDisplayText = (value) => getAttributeValueTexts(value).join(', ');
