import PropTypes from 'prop-types';
import upperFirst from 'lodash/upperFirst';

import MetaDataTable from './MetaDataTable';

const PrintRecord = ({ record, breadscrumbs, getAttributeRows }) => (
  <section>
    <header>
      <div className='breadscrumbs'>{breadscrumbs}</div>
      <h4>{upperFirst(record.name)}</h4>
    </header>
    <MetaDataTable rows={getAttributeRows(record.attributes)} />
  </section>
);

PrintRecord.propTypes = {
  breadscrumbs: PropTypes.string,
  getAttributeRows: PropTypes.func.isRequired,
  record: PropTypes.object.isRequired,
};

export default PrintRecord;
