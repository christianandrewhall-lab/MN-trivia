import { project, unproject, milesBetween } from './core/geo.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

function svgElement(tag, attributes = {}, text) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
  if (text) node.textContent = text;
  return node;
}

// Cities: dot + text beside it (anchor start/end). Landmarks: text centred on the feature
// (anchor middle by default). Optional dx/dy (map px) nudge a label clear of its neighbours.
function labelGroup(className, labels, projection, markerRadius, defaultAnchor) {
  const group = svgElement('g', { class: `labels ${className}` });
  for (const label of labels) {
    const { x, y } = project(label, projection);
    const anchor = label.anchor ?? defaultAnchor;
    const gap = anchor === 'end' ? -8 : anchor === 'start' ? 8 : 0;
    if (markerRadius) group.append(svgElement('circle', { cx: x, cy: y, r: markerRadius, class: 'label-dot' }));
    group.append(svgElement('text', {
      x: x + gap + (label.dx ?? 0), y: y + 7 + (label.dy ?? 0), 'text-anchor': anchor,
    }, label.name));
  }
  return group;
}

const formatCoordinate = ({ lat, lon }) =>
  `${Math.abs(lat).toFixed(2)}° N  ${Math.abs(lon).toFixed(2)}° W`;

// Full-width/height guide lines plus a lat/lon readout that follows the mouse.
function createCrosshair([left, top, width, height]) {
  const horizontal = svgElement('line', { x1: left, x2: left + width });
  const vertical = svgElement('line', { y1: top, y2: top + height });
  const ring = svgElement('circle', { r: 14 });
  const readout = svgElement('text');
  const group = svgElement('g', { class: 'crosshair' });
  group.append(horizontal, vertical, ring, readout);

  return {
    group,
    moveTo({ x, y }, latLon) {
      horizontal.setAttribute('y1', y);
      horizontal.setAttribute('y2', y);
      vertical.setAttribute('x1', x);
      vertical.setAttribute('x2', x);
      ring.setAttribute('cx', x);
      ring.setAttribute('cy', y);
      // Flip the readout to the left side near the right edge so it stays on the map.
      const nearRightEdge = x > left + width * 0.62;
      readout.setAttribute('x', nearRightEdge ? x - 20 : x + 20);
      readout.setAttribute('y', y > top + 40 ? y - 20 : y + 34);
      readout.setAttribute('text-anchor', nearRightEdge ? 'end' : 'start');
      readout.textContent = formatCoordinate(latLon);
      group.classList.add('visible');
    },
    hide() {
      group.classList.remove('visible');
    },
  };
}

// Renders an unlabeled Minnesota map; labels exist but are hidden until toggled on.
export function createMap(container, mapData, labels, onPick) {
  const { projection } = mapData;
  const svg = svgElement('svg', {
    viewBox: mapData.viewBox.join(' '), class: 'mn-map', role: 'img', 'aria-label': 'Map of Minnesota',
  });
  const counties = svgElement('g', { class: 'counties' });
  for (const county of mapData.counties) counties.append(svgElement('path', { d: county.d }));
  // Lakes and rivers appear with landmark labels; clipped so border waters stop at the state line.
  const water = svgElement('g', { class: 'water', 'clip-path': 'url(#state-clip)' });
  const clip = svgElement('clipPath', { id: 'state-clip' });
  clip.append(svgElement('path', { d: mapData.state }));
  if (mapData.lakes) water.append(svgElement('path', { d: mapData.lakes, class: 'lakes' }));
  if (mapData.rivers) water.append(svgElement('path', { d: mapData.rivers, class: 'rivers' }));
  const cityLabels = labelGroup('cities', labels.cities, projection, 4, 'start');
  const landmarkLabels = labelGroup('landmarks', labels.landmarks, projection, 0, 'middle');
  const marks = svgElement('g', { class: 'marks' });
  const crosshair = createCrosshair(mapData.viewBox);
  // Border lakes sit on the state line, so they are drawn over it and not clipped.
  const borderWater = svgElement('g', { class: 'water' });
  if (mapData.borderLakes) borderWater.append(svgElement('path', { d: mapData.borderLakes, class: 'lakes' }));
  const defs = svgElement('defs');
  defs.append(clip);
  svg.append(defs, counties, water, svgElement('path', { d: mapData.state, class: 'state' }), borderWater,
    landmarkLabels, cityLabels, marks, crosshair.group);
  container.replaceChildren(svg);

  const toMapPoint = (event) => {
    const point = svg.createSVGPoint();
    point.x = event.clientX;
    point.y = event.clientY;
    return point.matrixTransform(svg.getScreenCTM().inverse());
  };

  let interactive = true;
  svg.addEventListener('click', (event) => {
    if (!interactive) return;
    onPick(unproject(toMapPoint(event), projection));
  });
  // Crosshairs are mouse-only; touch has no hover, so taps just drop the pin.
  svg.addEventListener('pointermove', (event) => {
    if (!interactive || event.pointerType !== 'mouse') return crosshair.hide();
    const local = toMapPoint(event);
    crosshair.moveTo(local, unproject(local, projection));
  });
  svg.addEventListener('pointerleave', () => crosshair.hide());

  const pin = (latLon, className) => {
    const { x, y } = project(latLon, projection);
    return svgElement('circle', { cx: x, cy: y, r: 10, class: `pin ${className}` });
  };
  const line = (from, to) => {
    const a = project(from, projection);
    const b = project(to, projection);
    return svgElement('line', { x1: a.x, y1: a.y, x2: b.x, y2: b.y, class: 'guess-line' });
  };
  // Miles written at the line's midpoint so the gap reads at a glance.
  const distanceLabel = (from, to) => {
    const a = project(from, projection);
    const b = project(to, projection);
    const miles = Math.round(milesBetween(from, to));
    return svgElement('text', { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 - 8, class: 'distance-label', 'text-anchor': 'middle' },
      `${miles.toLocaleString('en-US')} mi`);
  };

  return {
    setLabels({ cities, landmarks }) {
      cityLabels.classList.toggle('visible', cities);
      landmarkLabels.classList.toggle('visible', landmarks);
      water.classList.toggle('visible', landmarks);
      borderWater.classList.toggle('visible', landmarks);
    },
    setInteractive(value) {
      interactive = value;
      svg.classList.toggle('interactive', value);
      if (!value) crosshair.hide();
    },
    showGuess(latLon) {
      marks.replaceChildren(pin(latLon, 'guess'));
    },
    // Each result: { guess, answer, answerName? }. Used for one reveal or the end-of-day overview.
    showResults(results) {
      marks.replaceChildren();
      for (const { guess, answer, answerName } of results) {
        if (guess.lat === null) marks.append(pin(answer, 'answer')); // clock ran out, no pin
        else {
          marks.append(line(guess, answer), pin(guess, 'guess'), pin(answer, 'answer'));
          if (milesBetween(guess, answer) >= 10) marks.append(distanceLabel(guess, answer));
        }
        if (answerName) {
          const { x, y } = project(answer, projection);
          marks.append(svgElement('text', { x: x + 14, y: y - 10, class: 'answer-label' }, answerName));
        }
      }
    },
    clearMarks() {
      marks.replaceChildren();
    },
  };
}
