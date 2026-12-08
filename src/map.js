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
  svg.append(counties, svgElement('path', { d: mapData.state, class: 'state' }), landmarkLabels, cityLabels, marks);
  container.replaceChildren(svg);

  let interactive = true;
  svg.addEventListener('click', (event) => {
    if (!interactive) return;
    const point = svg.createSVGPoint();
    point.x = event.clientX;
    point.y = event.clientY;
    const local = point.matrixTransform(svg.getScreenCTM().inverse());
    onPick(unproject(local, projection));
  });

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
