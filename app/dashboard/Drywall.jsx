'use client';

import { useEffect, useRef, useState } from 'react';
import { request } from '../../lib/browser-api';
import { drywallFloors, drywallLine, drywallLocation, drywallTypes } from '../../lib/drywall.mjs';
import { useLanguage } from '../language';

const blankBoard = { width: '4', length: '', thickness: '', rate: '', board_type: 'standard' };
const boardKey = board => JSON.stringify([board.board_type ?? 'standard', board.thickness, Number(board.width), Number(board.length)]);
const groupKey = board => JSON.stringify([board.board_type ?? 'standard', board.thickness, Number(board.width)]);

export default function Drywall({ site, onClose }) {
  const { t, money, number, message } = useLanguage();
  const [boards, setBoards] = useState(null);
  const [lines, setLines] = useState([]);
  const [board, setBoard] = useState(blankBoard);
  const [floor, setFloor] = useState('main');
  const [location, setLocation] = useState('');
  const [locations, setLocations] = useState([]);
  const [newLocation, setNewLocation] = useState(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const heading = useRef(null);
  const path = '/api/drywall?site=' + encodeURIComponent(site.id);
  const catalog = '/api/drywall/catalog';

  useEffect(() => {
    heading.current?.focus();
    let live = true;
    Promise.all([request(path), request(catalog)]).then(([{ worksheet }, { boards }]) => {
      if (!live) return;
      setBoards(boards);
      setLocations(worksheet?.locations || []);
      setLines((worksheet?.lines || []).map(line => ({ ...line, key: crypto.randomUUID() })));
    }).catch(error => {
      if (live) setError(error.message);
    });
    return () => { live = false; };
  }, [path]);

  const amounts = lines.filter(line => line.quantity !== '' && line.quantity !== '0').map(drywallLine);
  const floorNames = {
    main: t('Main floor', 'Térreo'), second: t('2nd floor', '2º andar'),
    third: t('3rd floor', '3º andar'), basement: t('Basement', 'Subsolo'),
  };
  const floorLocations = [...new Set([
    ...locations.filter(item => item.floor === floor).map(item => item.name),
    ...lines.filter(line => (line.floor ?? 'main') === floor && line.location).map(line => line.location),
  ])];
  const existing = lines.filter(line => (line.floor ?? 'main') === floor && (line.location ?? '') === location);
  const cells = [...existing, ...(boards || []).filter(board =>
    !existing.some(line => boardKey(line) === boardKey(board))
  ).map(board => ({ ...board, floor, location, quantity: '', key: boardKey(board) }))];
  const groups = new Map();
  for (const cell of cells.sort((a, b) => Number(a.length) - Number(b.length))) {
    const key = groupKey(cell);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(cell);
  }
  const typeName = type => type === 'standard' || !type ? t('Standard', 'Comum') : type;
  const count = amounts.reduce((sum, line) => sum + (line?.quantity || 0), 0);
  const area = amounts.reduce((sum, line) => sum + Math.round((line?.area || 0) * 10000), 0) / 10000;
  const total = amounts.reduce((sum, line) => sum + Math.round((line?.total || 0) * 100), 0) / 100;

  async function save(event, type) {
    event.preventDefault();
    setError('');
    setNotice('');
    setBusy(true);
    try {
      if (type === 'catalog') {
        const result = await request(catalog, board);
        setBoards(result.boards);
        setBoard(blankBoard);
      } else {
        await request(path, { lines: amounts, locations });
      }
      setNotice(type);
    } catch (error) {
      setError(error.message);
    } finally {
      setBusy(false);
    }
  }

  function setQuantity(cell, quantity) {
    setLines(previous => {
      const current = previous.find(line => line.key === cell.key && (line.floor ?? 'main') === floor && (line.location ?? '') === location);
      return current ? previous.map(line => line === current ? { ...line, quantity } : line) :
        [...previous, { ...cell, floor, location, quantity }];
    });
    setNotice('');
  }

  function addLocation() {
    const name = drywallLocation(newLocation);
    if (!name || locations.length >= 100) return;
    const match = floorLocations.find(item => item.toLowerCase() === name.toLowerCase());
    if (!match) setLocations(previous => [...previous, { floor, name }]);
    setLocation(match || name);
    setNewLocation(null);
    setNotice('');
  }

  return <section className="card stack">
    <div className="card-heading">
      <div><h2 ref={heading} tabIndex={-1}>Drywall · {site.name}</h2><p className="muted">{t('Calculate what the contractor owes for the boards counted at this job site.', 'Calcule o valor que o contratante deve pagar pelas placas contadas nesta obra.')}</p></div>
      <button type="button" className="button secondary" onClick={onClose}>{t('Close', 'Fechar')}</button>
    </div>
    {error && <p className="error" role="alert">{message(error)}</p>}
    {notice && <p role="status">{notice === 'catalog' ? t('Board type saved.', 'Tipo de placa salvo.') : t('Drywall worksheet saved.', 'Cálculo de drywall salvo.')}</p>}
    {boards === null && !error && <p role="status">{t('Loading…', 'Carregando…')}</p>}
    {boards !== null && <>
      <details>
        <summary>{t('Board catalog', 'Catálogo de placas')}</summary>
      <form onSubmit={event => save(event, 'catalog')} className="stack">
        <div className="fields">
          <label>{t('Board type', 'Tipo de placa')}<select value={board.board_type} onChange={e => setBoard({ ...board, board_type: e.target.value })}>
            {drywallTypes.map(type => <option key={type} value={type}>{typeName(type)}</option>)}
          </select></label>
          <label>{t('Width (ft)', 'Largura (pés)')}<input type="number" required min=".01" max="50" step=".01" value={board.width} onChange={e => setBoard({ ...board, width: e.target.value })} /></label>
          <label>{t('Length (ft)', 'Comprimento (pés)')}<input type="number" required min=".01" max="50" step=".01" value={board.length} onChange={e => setBoard({ ...board, length: e.target.value })} /></label>
          <label>{t('Thickness (in)', 'Espessura (polegadas)')}<input placeholder="1/2" maxLength={40} value={board.thickness} onChange={e => setBoard({ ...board, thickness: e.target.value })} /></label>
          <label>{t('Rate (CAD/ft²)', 'Tarifa (CAD/pé²)')}<input type="number" required min="0" max="1000" step=".0001" value={board.rate} onChange={e => setBoard({ ...board, rate: e.target.value })} /></label>
        </div>
        <div className="row"><button className="button secondary" disabled={busy || !drywallLine({ ...board, quantity: 1 })}>{t('Save board type', 'Salvar tipo de placa')}</button></div>
      </form>
      </details>
      <form onSubmit={event => save(event, 'worksheet')} className="stack">
        <h3>{t('Boards counted at this job site', 'Placas contadas nesta obra')}</h3>
        <div className="row" role="group" aria-label={t('Floor', 'Andar')}>
          {drywallFloors.map(value => <button key={value} type="button" className={'button' + (floor === value ? '' : ' secondary')}
            aria-pressed={floor === value} onClick={() => {
              setFloor(value);
              setLocation('');
              setNewLocation(null);
            }}>{floorNames[value]}</button>)}
        </div>
        <div className="row">
          {floorLocations.length > 0 && <label>{t('Location', 'Local')}
            <select value={location} onChange={event => setLocation(event.target.value)} disabled={busy}>
              <option value="">{t('General', 'Geral')}</option>
              {floorLocations.map(name => <option key={name}>{name}</option>)}
            </select>
          </label>}
          {newLocation === null && <button type="button" className="button secondary" disabled={busy || locations.length >= 100}
            onClick={() => setNewLocation('')}>+ {t('Location', 'Local')}</button>}
        </div>
        {newLocation !== null && <div className="row">
          <label>{t('Location name', 'Nome do local')}<input value={newLocation} placeholder={t('Room or store', 'Sala ou loja')}
            maxLength={60} disabled={busy} onChange={event => setNewLocation(event.target.value)} onKeyDown={event => {
              if (event.key === 'Enter') {
                event.preventDefault();
                addLocation();
              }
            }} /></label>
          <button type="button" className="button secondary" disabled={busy || !newLocation.trim()} onClick={addLocation}>{t('Add', 'Adicionar')}</button>
          <button type="button" className="button secondary" onClick={() => setNewLocation(null)}>{t('Cancel', 'Cancelar')}</button>
        </div>}
        {!cells.length && <p className="muted">{t('Add a board to the catalog to start counting.', 'Cadastre uma placa no catálogo para começar a contagem.')}</p>}
        {[...groups].map(([key, group]) => {
          const first = group[0];
          const legend = [typeName(first.board_type), first.thickness ? first.thickness + '″' : null,
            first.width + ' ' + t('ft wide', 'pés de largura')].filter(Boolean).join(' · ');
          return <fieldset key={key} className="card drywall-size-grid" disabled={busy}>
            <legend>{legend}</legend>
            {group.map(cell => <label key={cell.key}>{cell.length}′
              <input aria-label={legend + ' · ' + cell.length + '′ · ' + t('Quantity', 'Quantidade')}
                type="number" inputMode="numeric" min="0" max="99999" step="1"
                placeholder="0" value={cell.quantity} onChange={e => setQuantity(cell, e.target.value)} />
            </label>)}
          </fieldset>;
        })}
        <p>{t('Total boards', 'Total de placas')} <strong>{number(count)}</strong></p>
        <p>{t('Total area', 'Área total')} <strong>{number(area)} ft²</strong></p>
        <p>{t('Total receivable from contractor', 'Total a receber do contratante')} <strong>{money(total)}</strong></p>
        <div><button className="button" disabled={busy || (!lines.length && !locations.length) || amounts.length > 100 || amounts.some(line => !line)}>{t('Save drywall worksheet', 'Salvar cálculo de drywall')}</button></div>
      </form>
    </>}
  </section>;
}
