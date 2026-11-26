'use client';

import { useEffect, useRef, useState } from 'react';
import { request } from '../../lib/browser-api';
import { drywallLine } from '../../lib/drywall.mjs';
import { useLanguage } from '../language';

const blankBoard = { width: '4', length: '', thickness: '', rate: '' };
const dimensions = board => [board.width + ' × ' + board.length + ' ft', board.thickness && board.thickness + '″'].filter(Boolean).join(' · ');

export default function Drywall({ site, onClose }) {
  const { t, money, number, message } = useLanguage();
  const [boards, setBoards] = useState(null);
  const [lines, setLines] = useState([]);
  const [board, setBoard] = useState(blankBoard);
  const [selection, setSelection] = useState('');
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
      setLines((worksheet?.lines || []).map(line => ({ ...line, key: crypto.randomUUID() })));
    }).catch(error => {
      if (live) setError(error.message);
    });
    return () => { live = false; };
  }, [path]);

  const amounts = lines.map(drywallLine);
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
        setSelection('');
        setBoard(blankBoard);
      } else {
        await request(path, { lines: amounts });
      }
      setNotice(type);
    } catch (error) {
      setError(error.message);
    } finally {
      setBusy(false);
    }
  }

  function addLine() {
    const choice = { ...boards[Number(selection)], quantity: '' };
    setLines(previous => [...previous, { ...choice, key: crypto.randomUUID() }]);
    setSelection('');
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
      <form onSubmit={event => save(event, 'catalog')} className="stack">
        <h3>{t('Board catalog', 'Catálogo de placas')}</h3>
        <div className="fields">
          <label>{t('Width (ft)', 'Largura (pés)')}<input type="number" required min=".01" max="50" step=".01" value={board.width} onChange={e => setBoard({ ...board, width: e.target.value })} /></label>
          <label>{t('Length (ft)', 'Comprimento (pés)')}<input type="number" required min=".01" max="50" step=".01" value={board.length} onChange={e => setBoard({ ...board, length: e.target.value })} /></label>
          <label>{t('Thickness (in)', 'Espessura (polegadas)')}<input placeholder="1/2" maxLength={40} value={board.thickness} onChange={e => setBoard({ ...board, thickness: e.target.value })} /></label>
          <label>{t('Rate (CAD/ft²)', 'Tarifa (CAD/pé²)')}<input type="number" required min="0" max="1000" step=".0001" value={board.rate} onChange={e => setBoard({ ...board, rate: e.target.value })} /></label>
        </div>
        <div className="row"><button className="button secondary" disabled={busy || !drywallLine({ ...board, quantity: 1 })}>{t('Save board type', 'Salvar tipo de placa')}</button></div>
      </form>
      <form onSubmit={event => save(event, 'worksheet')} className="stack">
        <h3>{t('Boards counted at this job site', 'Placas contadas nesta obra')}</h3>
        <div className="row">
          <label>{t('Board type', 'Tipo de placa')}<select value={selection} onChange={e => setSelection(e.target.value)}>
            <option value="">{t('Select from catalog', 'Selecione no catálogo')}</option>
            {boards.map((item, index) => <option key={dimensions(item)} value={index}>{dimensions(item)} · {item.rate} CAD/ft²</option>)}
          </select></label>
          <button type="button" className="button secondary" disabled={busy || selection === '' || lines.length >= 100} onClick={addLine}>{t('Add board line', 'Adicionar linha de placas')}</button>
        </div>
        {lines.map((line, index) => <fieldset className="card fields" key={line.key} disabled={busy}>
          <legend>{dimensions(line)}</legend>
          <label>{t('Quantity', 'Quantidade')}<input type="number" required min="1" max="99999" step="1" value={line.quantity} onChange={e => {
            const quantity = e.target.value;
            setLines(previous => previous.map((item, i) => i === index ? { ...item, quantity } : item));
            setNotice('');
          }} /></label>
          <p>{number(amounts[index]?.area || 0)} ft² · {line.rate} CAD/ft²<br />
            {money(drywallLine({ ...line, quantity: 1 }).total)} {t('per board', 'por placa')} · <strong>{money(amounts[index]?.total || 0)}</strong>
          </p>
          <div><button type="button" className="button secondary" onClick={() => {
            setLines(previous => previous.filter((_, i) => i !== index));
            setNotice('');
          }}>{t('Remove line', 'Remover linha')}</button></div>
        </fieldset>)}
        <p>{t('Total area', 'Área total')} <strong>{number(area)} ft²</strong></p>
        <p>{t('Total receivable from contractor', 'Total a receber do contratante')} <strong>{money(total)}</strong></p>
        <div><button className="button" disabled={busy || !amounts.length || amounts.some(line => !line)}>{t('Save drywall worksheet', 'Salvar cálculo de drywall')}</button></div>
      </form>
    </>}
  </section>;
}
