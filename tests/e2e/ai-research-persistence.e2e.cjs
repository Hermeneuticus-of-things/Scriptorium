'use strict';

// Regresie dedicată pentru contractul AI/Research în Electron.
// Rulează doar cazurile reale de răspuns, persistență, notă, inserare și ștergere;
// MCP și CLI nu fac parte din această etapă.
process.env.PNEUMA_QA_DOMAINS = 'services';
process.env.PNEUMA_QA_CASE_IDS = [
  'research.ask.button',
  'research.persistence.reopen',
  'research.turn.note',
  'research.turn.insert-footnotes',
  'research.turn.delete',
].join(',');

require('./full-app-runner.cjs');
