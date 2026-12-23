import PropTypes from 'prop-types';

import MetaDataTable from './MetaDataTable';
import PrintRecord from './PrintRecord';

const PrintAction = ({ action, phaseName, getAttributeRows }) => (
  <section>
    <header>
      <div className='breadscrumbs'>{phaseName}</div>
      <h3>{action.name}</h3>
    </header>
    <MetaDataTable rows={getAttributeRows(action.attributes)} />
    {action.records
      ? action.records.map((record) => (
          <PrintRecord
            key={record.id}
            record={record}
            breadscrumbs={[phaseName, action.name].join(' » ')}
            getAttributeRows={getAttributeRows}
          />
        ))
      : null}
  </section>
);

PrintAction.propTypes = {
  action: PropTypes.object.isRequired,
  getAttributeRows: PropTypes.func.isRequired,
  phaseName: PropTypes.string,
};

export default PrintAction;
