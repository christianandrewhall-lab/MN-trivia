import { project, unproject } from './core/geo.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

function svgElement(tag, attributes = {}, text) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
  if (text) node.textContent = text;
  return node;
}

function labelGroup(className, labels, projection, markerRadius) {
  const group = svgElement('g', { class: `labels ${className}` });
  for (const label of labels) {
    const { x, y } = project(label, projection);
    const anchorEnd = label.anchor === 'end';
    if (markerRadius) group.append(svgElement('circle', { cx: x, cy: y, r: markerRadius, class: 'label-dot' }));
    group.append(svgElement('text', {
      x: x + (anchorEnd ? -8 : 8), y: y + 7, 'text-anchor': anchorEnd ? 'end' : 'start',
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

const TREE_SPACING = 24; // map units between pines along the border

// Pines planted along the state outline; CSS shows them only in the Northwoods theme.
function plantTreeline(svg, statePath) {
  const defs = svgElement('defs');
  const pine = svgElement('g', { id: 'pine' });
  pine.append(
    svgElement('rect', { x: -1.5, y: -4, width: 3, height: 5, fill: '#5a3e22', stroke: 'none' }),
    svgElement('polygon', { points: '0,-26 -6,-14 6,-14' }),
    svgElement('polygon', { points: '0,-20 -8,-9 8,-9' }),
    svgElement('polygon', { points: '0,-14 -10,-3 10,-3' }),
  );
  defs.append(pine);
  const treeline = svgElement('g', { class: 'treeline' });
  const totalLength = statePath.getTotalLength();
  for (let i = 0, distance = 0; distance < totalLength; i++, distance += TREE_SPACING) {
    const { x, y } = statePath.getPointAtLength(distance);
    // Deterministic size jitter so the line looks like a forest, not a fence.
    const scale = (0.95 + 0.4 * Math.abs(Math.sin(i * 12.9898))).toFixed(2);
    treeline.append(svgElement('use', { href: '#pine', transform: `translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${scale})` }));
  }
  svg.insertBefore(defs, svg.firstChild);
  return treeline;
}

// Renders an unlabeled Minnesota map; labels exist but are hidden until toggled on.
export function createMap(container, mapData, labels, onPick) {
  const { projection } = mapData;
  const svg = svgElement('svg', {
    viewBox: mapData.viewBox.join(' '), class: 'mn-map', role: 'img', 'aria-label': 'Map of Minnesota',
  });
  const counties = svgElement('g', { class: 'counties' });
  for (const county of mapData.counties) counties.append(svgElement('path', { d: county.d }));
  const cityLabels = labelGroup('cities', labels.cities, projection, 4);
  const landmarkLabels = labelGroup('landmarks', labels.landmarks, projection, 0);
  const marks = svgElement('g', { class: 'marks' });
  const crosshair = createCrosshair(mapData.viewBox);
  const statePath = svgElement('path', { d: mapData.state, class: 'state' });
  svg.append(counties, statePath, landmarkLabels, cityLabels, marks, crosshair.group);
  container.replaceChildren(svg);
  // Needs the path in the document to measure it; trees sit under labels and pins.
  statePath.after(plantTreeline(svg, statePath));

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

  return {
    setLabels({ cities, landmarks }) {
      cityLabels.classList.toggle('visible', cities);
      landmarkLabels.classList.toggle('visible', landmarks);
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
        marks.append(line(guess, answer), pin(guess, 'guess'), pin(answer, 'answer'));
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
