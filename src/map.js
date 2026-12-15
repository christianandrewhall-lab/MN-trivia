import { project, unproject, milesBetween } from './core/geo.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const MAX_ZOOM = 6;
const BUTTON_ZOOM_STEP = 1.6;
const DRAG_THRESHOLD_PX = 6; // movement beyond this is a pan, not a pick
const LABEL_FONT_PX = 22; // matches .labels text font-size at 1x; offsets below are expressed in em of it

function svgElement(tag, attributes = {}, text) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
  if (text) node.textContent = text;
  return node;
}

// Offsets in em so they shrink with the text when the map is zoomed (text stays a fixed screen size).
const em = (mapPx, fontPx = LABEL_FONT_PX) => `${(mapPx / fontPx).toFixed(3)}em`;

// Circles that keep a fixed on-screen size: data-r holds the 1x radius, applyView divides by zoom.
const sizedCircle = (attributes, baseRadius, zoom) =>
  svgElement('circle', { ...attributes, r: baseRadius / zoom, 'data-r': baseRadius });

// Cities: dot + text beside it (anchor start/end). Landmarks: text centred on the feature
// (anchor middle by default). Optional dx/dy (map px) nudge a label clear of its neighbours.
function labelGroup(className, labels, projection, markerRadius, defaultAnchor) {
  const group = svgElement('g', { class: `labels ${className}` });
  for (const label of labels) {
    const { x, y } = project(label, projection);
    const anchor = label.anchor ?? defaultAnchor;
    const gap = anchor === 'end' ? -8 : anchor === 'start' ? 8 : 0;
    if (markerRadius) group.append(sizedCircle({ cx: x, cy: y, class: 'label-dot' }, markerRadius, 1));
    group.append(svgElement('text', {
      x, y, dx: em(gap + (label.dx ?? 0)), dy: em(7 + (label.dy ?? 0)), 'text-anchor': anchor,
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
  const ring = sizedCircle({}, 14, 1);
  const readout = svgElement('text');
  const group = svgElement('g', { class: 'crosshair' });
  group.append(horizontal, vertical, ring, readout);

  return {
    group,
    // view = the visible window, so the readout flips against what the player actually sees.
    moveTo({ x, y }, latLon, view) {
      const unit = 1 / view.zoom;
      horizontal.setAttribute('y1', y);
      horizontal.setAttribute('y2', y);
      vertical.setAttribute('x1', x);
      vertical.setAttribute('x2', x);
      ring.setAttribute('cx', x);
      ring.setAttribute('cy', y);
      // Flip the readout to the left side near the right edge so it stays on the map.
      const nearRightEdge = x > view.x + view.width * 0.62;
      readout.setAttribute('x', nearRightEdge ? x - 20 * unit : x + 20 * unit);
      readout.setAttribute('y', y > view.y + 40 * unit ? y - 20 * unit : y + 34 * unit);
      readout.setAttribute('text-anchor', nearRightEdge ? 'end' : 'start');
      readout.textContent = formatCoordinate(latLon);
      group.classList.add('visible');
    },
    hide() {
      group.classList.remove('visible');
    },
  };
}

// Zoom/pan by moving the SVG viewBox; picking keeps working because it reads getScreenCTM().
function createViewport(svg, [baseX, baseY, baseWidth, baseHeight], onChange) {
  const view = { x: baseX, y: baseY, width: baseWidth, height: baseHeight, zoom: 1 };
  const clamp = (value, low, high) => Math.min(Math.max(value, low), high);

  // Scale the view by `factor` (>1 zooms in) keeping map point `anchor` fixed on screen.
  function zoomAt(anchor, factor) {
    const zoom = clamp(view.zoom * factor, 1, MAX_ZOOM);
    const ratio = view.zoom / zoom;
    view.x = anchor.x - (anchor.x - view.x) * ratio;
    view.y = anchor.y - (anchor.y - view.y) * ratio;
    view.zoom = zoom;
    view.width = baseWidth / zoom;
    view.height = baseHeight / zoom;
    apply();
  }
  function panBy(dx, dy) {
    view.x += dx;
    view.y += dy;
    apply();
  }
  // Keep the window inside the map so the state can never be dragged off-screen.
  function apply() {
    view.x = clamp(view.x, baseX, baseX + baseWidth - view.width);
    view.y = clamp(view.y, baseY, baseY + baseHeight - view.height);
    svg.setAttribute('viewBox', `${view.x} ${view.y} ${view.width} ${view.height}`);
    svg.style.setProperty('--zoom', view.zoom);
    svg.classList.toggle('zoomed', view.zoom > 1);
    onChange(view);
  }
  const center = () => ({ x: view.x + view.width / 2, y: view.y + view.height / 2 });

  return {
    view,
    zoomAt,
    panBy,
    zoomIn: () => zoomAt(center(), BUTTON_ZOOM_STEP),
    zoomOut: () => zoomAt(center(), 1 / BUTTON_ZOOM_STEP),
    reset: () => zoomAt(center(), 1 / MAX_ZOOM),
  };
}

function zoomButtons(viewport) {
  const button = (label, title, onclick) => {
    const node = document.createElement('button');
    node.type = 'button';
    node.textContent = label;
    node.title = title;
    node.setAttribute('aria-label', title);
    node.addEventListener('click', onclick);
    return node;
  };
  const controls = document.createElement('div');
  controls.className = 'zoom-controls';
  controls.append(
    button('+', 'Zoom in', viewport.zoomIn),
    button('−', 'Zoom out', viewport.zoomOut),
    button('⟲', 'Reset view', viewport.reset),
  );
  return controls;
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

  const viewport = createViewport(svg, mapData.viewBox, ({ zoom }) => {
    for (const circle of svg.querySelectorAll('circle[data-r]')) circle.setAttribute('r', circle.dataset.r / zoom);
    crosshair.hide(); // its readout offsets were sized for the old zoom
  });
  container.replaceChildren(svg, zoomButtons(viewport));

  const toMapPoint = (event) => {
    const point = svg.createSVGPoint();
    point.x = event.clientX;
    point.y = event.clientY;
    return point.matrixTransform(svg.getScreenCTM().inverse());
  };

  let interactive = true;

  svg.addEventListener('wheel', (event) => {
    event.preventDefault();
    viewport.zoomAt(toMapPoint(event), Math.exp(-event.deltaY * 0.002));
  }, { passive: false });

  // Active pointers by id; one pointer pans, two pinch-zoom around their midpoint.
  const pointers = new Map();
  let dragged = false; // set once a gesture passes the threshold, so its trailing click is not a pick
  let gestureStart = null;
  const midpoint = () => {
    const [a, b] = [...pointers.values()];
    return { clientX: (a.clientX + b.clientX) / 2, clientY: (a.clientY + b.clientY) / 2 };
  };
  const spread = () => {
    const [a, b] = [...pointers.values()];
    return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
  };

  svg.addEventListener('pointerdown', (event) => {
    if (pointers.size === 0) {
      dragged = false;
      gestureStart = { clientX: event.clientX, clientY: event.clientY };
    }
    pointers.set(event.pointerId, { clientX: event.clientX, clientY: event.clientY });
    svg.setPointerCapture(event.pointerId);
  });

  svg.addEventListener('pointermove', (event) => {
    const previous = pointers.get(event.pointerId);
    if (previous) {
      const beforeMid = pointers.size === 2 ? midpoint() : null;
      const beforeSpread = pointers.size === 2 ? spread() : 0;
      pointers.set(event.pointerId, { clientX: event.clientX, clientY: event.clientY });
      if (Math.hypot(event.clientX - gestureStart.clientX, event.clientY - gestureStart.clientY) > DRAG_THRESHOLD_PX) {
        dragged = true;
      }
      if (pointers.size === 2) {
        dragged = true;
        const afterMid = midpoint();
        viewport.zoomAt(toMapPoint(afterMid), spread() / beforeSpread);
        const unitsPerPixel = 1 / svg.getScreenCTM().a;
        viewport.panBy((beforeMid.clientX - afterMid.clientX) * unitsPerPixel, (beforeMid.clientY - afterMid.clientY) * unitsPerPixel);
      } else if (pointers.size === 1 && dragged) {
        const unitsPerPixel = 1 / svg.getScreenCTM().a;
        viewport.panBy((previous.clientX - event.clientX) * unitsPerPixel, (previous.clientY - event.clientY) * unitsPerPixel);
        svg.classList.add('panning');
      }
      if (dragged) return crosshair.hide();
    }
    // Crosshairs are mouse-only; touch has no hover, so taps just drop the pin.
    if (!interactive || event.pointerType !== 'mouse') return crosshair.hide();
    const local = toMapPoint(event);
    crosshair.moveTo(local, unproject(local, projection), viewport.view);
  });

  const releasePointer = (event) => {
    pointers.delete(event.pointerId);
    if (pointers.size === 0) svg.classList.remove('panning');
  };
  svg.addEventListener('pointerup', releasePointer);
  svg.addEventListener('pointercancel', releasePointer);
  svg.addEventListener('pointerleave', () => crosshair.hide());

  svg.addEventListener('click', (event) => {
    if (!interactive || dragged) return;
    onPick(unproject(toMapPoint(event), projection));
  });

  const pin = (latLon, className) => {
    const { x, y } = project(latLon, projection);
    return sizedCircle({ cx: x, cy: y, class: `pin ${className}` }, 10, viewport.view.zoom);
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
    return svgElement('text', { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, dy: em(-8, 20), class: 'distance-label', 'text-anchor': 'middle' },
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
    resetView() {
      viewport.reset();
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
          marks.append(svgElement('text', { x, y, dx: em(14), dy: em(-10), class: 'answer-label' }, answerName));
        }
      }
    },
    clearMarks() {
      marks.replaceChildren();
    },
  };
}
