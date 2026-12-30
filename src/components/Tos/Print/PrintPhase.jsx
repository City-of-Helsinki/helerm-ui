import PropTypes from 'prop-types';

import MetaDataTable from './MetaDataTable';
import PrintAction from './PrintAction';

const PrintPhase = ({ phase, getAttributeRows }) => {
  return (
    <section>
      <header>
        <h2>{phase.name}</h2>
      </header>
      <MetaDataTable rows={getAttributeRows(phase.attributes)} />
      {phase.actions.map((action) => (
        <PrintAction key={action.id} action={action} phaseName={phase.name} getAttributeRows={getAttributeRows} />
      ))}
    </section>
  );
};

const PhaseShape = PropTypes.shape({
  actions: PropTypes.arrayOf(PropTypes.object),
  attributes: PropTypes.object,
  id: PropTypes.string.isRequired,
  name: PropTypes.string.isRequired,
});

PrintPhase.propTypes = {
  getAttributeRows: PropTypes.func.isRequired,
  phase: PhaseShape,
};

export default PrintPhase;
