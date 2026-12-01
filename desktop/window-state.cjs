'use strict';
// Remembers where the window was. Pure apart from the two small file helpers
// (tests/desktop-shell.test.ts covers fitBounds).
const fs = require('node:fs');

const DEFAULT_SIZE = { width: 1440, height: 900 };
const MIN_SIZE = { width: 960, height: 640 };
const VISIBLE_MARGIN = 120;

/**
 * The bounds to open with. A saved position is used only while enough of the window would
 * still be on one of the screens (`workAreas`: {x, y, width, height}); otherwise the window
 * opens centred at its saved size, shrunk to fit the largest screen.
 */
function fitBounds(saved, workAreas = []) {
  const state = saved && typeof saved === 'object' ? saved : {};
  const number = value => (Number.isFinite(value) ? Math.round(value) : null);
  const largest = workAreas.reduce((best, area) => (!best || area.width * area.height > best.width * best.height ? area : best), null);
  const limit = largest || { width: Infinity, height: Infinity };
  const width = Math.max(MIN_SIZE.width, Math.min(number(state.width) || DEFAULT_SIZE.width, limit.width));
  const height = Math.max(MIN_SIZE.height, Math.min(number(state.height) || DEFAULT_SIZE.height, limit.height));
  const bounds = { width, height, maximized: state.maximized === true };
  const x = number(state.x), y = number(state.y);
  if (x === null || y === null) return bounds;
  const onScreen = workAreas.some(area => (
    x + width >= area.x + VISIBLE_MARGIN && x <= area.x + area.width - VISIBLE_MARGIN
    && y >= area.y - 8 && y <= area.y + area.height - VISIBLE_MARGIN
  ));
  return onScreen ? { ...bounds, x, y } : bounds;
}

function readWindowState(file) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; }
}

function writeWindowState(file, state) {
  try { fs.writeFileSync(file, JSON.stringify(state)); } catch { /* the next start simply opens centred */ }
}

module.exports = { DEFAULT_SIZE, MIN_SIZE, fitBounds, readWindowState, writeWindowState };
