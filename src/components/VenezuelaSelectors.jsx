import { useState, useEffect } from 'react';
import venezuelaData from '../data/venezuela.json';

export default function VenezuelaSelectors({
  stateValue = 'Miranda',
  municipalityValue = 'Sucre',
  parishValue = 'Petare',
  onChange
}) {
  const [selectedState, setSelectedState] = useState(stateValue || 'Miranda');
  const [selectedMunicipality, setSelectedMunicipality] = useState(municipalityValue || 'Sucre');
  const [selectedParish, setSelectedParish] = useState(parishValue || 'Petare');

  // Find the current state data
  const stateData = venezuelaData.find(s => s.name === selectedState) || venezuelaData.find(s => s.name === 'Miranda') || venezuelaData[0];
  
  // Find the current municipality data
  const municipalities = stateData ? stateData.municipios : [];
  const municipalityData = municipalities.find(m => m.name === selectedMunicipality) || municipalities[0];
  
  const parishes = municipalityData ? municipalityData.parroquias : [];

  // Update internal states when props change (e.g. during edit)
  useEffect(() => {
    if (stateValue && stateValue !== selectedState) {
      setSelectedState(stateValue);
    }
  }, [stateValue]);

  useEffect(() => {
    if (municipalityValue && municipalityValue !== selectedMunicipality) {
      setSelectedMunicipality(municipalityValue);
    }
  }, [municipalityValue]);

  useEffect(() => {
    if (parishValue && parishValue !== selectedParish) {
      setSelectedParish(parishValue);
    }
  }, [parishValue]);

  const handleStateChange = (e) => {
    const newState = e.target.value;
    const newStateData = venezuelaData.find(s => s.name === newState);
    const newMunList = newStateData ? newStateData.municipios : [];
    const newMun = newMunList.length > 0 ? newMunList[0].name : '';
    const newMunData = newMunList.find(m => m.name === newMun);
    const newParList = newMunData ? newMunData.parroquias : [];
    const newPar = newParList.length > 0 ? newParList[0] : '';

    setSelectedState(newState);
    setSelectedMunicipality(newMun);
    setSelectedParish(newPar);

    onChange({
      state: newState,
      municipality: newMun,
      parish: newPar
    });
  };

  const handleMunicipalityChange = (e) => {
    const newMun = e.target.value;
    const newMunData = municipalities.find(m => m.name === newMun);
    const newParList = newMunData ? newMunData.parroquias : [];
    const newPar = newParList.length > 0 ? newParList[0] : '';

    setSelectedMunicipality(newMun);
    setSelectedParish(newPar);

    onChange({
      state: selectedState,
      municipality: newMun,
      parish: newPar
    });
  };

  const handleParishChange = (e) => {
    const newPar = e.target.value;
    setSelectedParish(newPar);
    onChange({
      state: selectedState,
      municipality: selectedMunicipality,
      parish: newPar
    });
  };

  return (
    <>
      <div className="field">
        <label>Estado</label>
        <select value={selectedState} onChange={handleStateChange}>
          {venezuelaData.map(s => (
            <option key={s.id} value={s.name}>{s.name}</option>
          ))}
        </select>
      </div>
      <div className="field">
        <label>Municipio</label>
        <select value={selectedMunicipality} onChange={handleMunicipalityChange}>
          {municipalities.map(m => (
            <option key={m.id} value={m.name}>{m.name}</option>
          ))}
        </select>
      </div>
      <div className="field">
        <label>Parroquia</label>
        <select value={selectedParish} onChange={handleParishChange}>
          {parishes.map(p => (
            <option key={p} value={p}>{p}</option>
          ))}
        </select>
      </div>
    </>
  );
}
