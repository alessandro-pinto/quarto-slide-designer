// Quarto Slide Designer runtime helpers.
// V4.1.3: align fixed-height textbox paragraphs with Designer.
// V4.1.2: built-in template-independent palette colors for QSD cards and text.
// V4.1.1: classic card styles now live in qsd.css, independent of template custom.css.
// V4.1.0: card templates and mathematical blocks rely on updated qsd.css.
// V3.9.0: runtime compatible with V3.8 shapes/palettes; editor-only fidelity changes require no source migration.
// V3.8.0: shrink-to-fit plus compact .qsd-arrow and .qsd-shape rendering.
(function () {
  function fits(el) {
    return el.scrollHeight <= el.clientHeight + 1 && el.scrollWidth <= el.clientWidth + 1;
  }

  function fit(el) {
    const computed = getComputedStyle(el);
    const maximum = parseFloat(el.dataset.fitMax || computed.fontSize || '24');
    const minimum = parseFloat(el.dataset.fitMin || '10');
    let low = minimum;
    let high = maximum;
    let best = minimum;

    el.style.fontSize = `${maximum}px`;
    if (fits(el)) return;

    for (let i = 0; i < 12; i++) {
      const mid = (low + high) / 2;
      el.style.fontSize = `${mid}px`;
      if (fits(el)) {
        best = mid;
        low = mid;
      } else {
        high = mid;
      }
    }
    el.style.fontSize = `${Math.floor(best * 10) / 10}px`;
  }

  function fitAll() {
    document.querySelectorAll('.reveal .slides section .fit-text').forEach(fit);
  }

  function numberData(el, name, fallback) {
    const value = Number(el.dataset[name]);
    return Number.isFinite(value) ? value : fallback;
  }

  function arrowHeadPoints(tipX, tipY, otherX, otherY, width) {
    let dx = tipX - otherX;
    let dy = tipY - otherY;
    const len = Math.hypot(dx, dy) || 1;
    dx /= len;
    dy /= len;
    const px = -dy;
    const py = dx;
    const size = 12 + Math.min(10, width * 2);
    const wing = size * 0.48;
    const bx = tipX - dx * size;
    const by = tipY - dy * size;
    return `${tipX},${tipY} ${bx + px * wing},${by + py * wing} ${bx - px * wing},${by - py * wing}`;
  }

  function arrowPoints(x1, y1, x2, y2, connectorType) {
    if (connectorType === 'elbow-h') {
      const mx = (x1 + x2) / 2;
      return [{x:x1,y:y1},{x:mx,y:y1},{x:mx,y:y2},{x:x2,y:y2}];
    }
    if (connectorType === 'elbow-v') {
      const my = (y1 + y2) / 2;
      return [{x:x1,y:y1},{x:x1,y:my},{x:x2,y:my},{x:x2,y:y2}];
    }
    return [{x:x1,y:y1},{x:x2,y:y2}];
  }

  function pointsToPath(points) {
    return points.map((p, i) => `${i ? 'L' : 'M'} ${p.x} ${p.y}`).join(' ');
  }

  function paletteColor(el, className, fallback) {
    if (!className) return fallback;
    const probe = document.createElement('span');
    probe.className = className;
    probe.textContent = 'x';
    probe.style.position = 'absolute';
    probe.style.visibility = 'hidden';
    el.appendChild(probe);
    const value = getComputedStyle(probe).color || fallback;
    probe.remove();
    return value;
  }

  function renderArrow(el) {
    if (el.dataset.qsdRendered === 'true') return;
    const x1 = numberData(el, 'x1', 220);
    const y1 = numberData(el, 'y1', 300);
    const x2 = numberData(el, 'x2', 620);
    const y2 = numberData(el, 'y2', 300);
    const width = Math.max(1, numberData(el, 'strokeWidth', 3));
    const color = paletteColor(el, el.dataset.strokePalette || '', el.dataset.strokeColor || '#333333');
    const startHead = el.dataset.startHead === 'arrow';
    const endHead = el.dataset.endHead !== 'none';
    const connectorType = ['elbow-h','elbow-v'].includes(el.dataset.connectorType) ? el.dataset.connectorType : 'straight';
    const lineStyle = el.dataset.lineStyle === 'dashed' ? 'dashed' : 'solid';
    const points = arrowPoints(x1, y1, x2, y2, connectorType);

    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 1280 720');
    svg.setAttribute('preserveAspectRatio', 'none');
    svg.setAttribute('aria-hidden', 'true');
    svg.style.opacity = String(Math.max(0, Math.min(100, numberData(el, 'opacity', 100))) / 100);

    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', pointsToPath(points));
    path.setAttribute('fill', 'none');
    path.setAttribute('stroke', color); path.setAttribute('stroke-width', width);
    path.setAttribute('stroke-linecap', 'round'); path.setAttribute('stroke-linejoin', 'round');
    if (lineStyle === 'dashed') path.setAttribute('stroke-dasharray', `${Math.max(6, width * 3)} ${Math.max(4, width * 2)}`);
    svg.appendChild(path);

    function addHead(tip, other) {
      const polygon = document.createElementNS('http://www.w3.org/2000/svg', 'polygon');
      polygon.setAttribute('points', arrowHeadPoints(tip.x, tip.y, other.x, other.y, width));
      polygon.setAttribute('fill', color);
      svg.appendChild(polygon);
    }
    if (startHead) addHead(points[0], points[1]);
    if (endHead) addHead(points.at(-1), points.at(-2));

    el.replaceChildren(svg);
    el.dataset.qsdRendered = 'true';
  }

  function renderArrows() {
    document.querySelectorAll('.reveal .slides section .qsd-arrow').forEach(renderArrow);
  }

  function colorData(el, name, fallback) {
    const value = String(el.dataset[name] || '').trim();
    if (value.toLowerCase() === 'none') return 'none';
    return /^#[0-9a-f]{6}$/i.test(value) ? value : fallback;
  }

  function renderShape(el) {
    if (el.dataset.qsdRendered === 'true') return;
    const type = ['roundrect','ellipse'].includes(el.dataset.shape) ? el.dataset.shape : 'rectangle';
    const width = Math.max(1, el.clientWidth || parseFloat(getComputedStyle(el).width) || 100);
    const height = Math.max(1, el.clientHeight || parseFloat(getComputedStyle(el).height) || 100);
    const fillRaw = colorData(el, 'fill', '#ffffff');
    const strokeRaw = colorData(el, 'stroke', '#333333');
    const fill = fillRaw === 'none' ? 'none' : paletteColor(el, el.dataset.fillPalette || '', fillRaw);
    const stroke = strokeRaw === 'none' ? 'none' : paletteColor(el, el.dataset.strokePalette || '', strokeRaw);
    const sw = stroke === 'none' ? 0 : Math.max(0, Math.min(12, numberData(el, 'strokeWidth', 2)));
    const opacity = Math.max(0, Math.min(100, numberData(el, 'opacity', 100))) / 100;

    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    svg.setAttribute('preserveAspectRatio', 'none');
    svg.setAttribute('aria-hidden', 'true');
    svg.style.opacity = String(opacity);

    let shape;
    if (type === 'ellipse') {
      shape = document.createElementNS('http://www.w3.org/2000/svg', 'ellipse');
      shape.setAttribute('cx', width / 2); shape.setAttribute('cy', height / 2);
      shape.setAttribute('rx', Math.max(0, width / 2 - sw / 2));
      shape.setAttribute('ry', Math.max(0, height / 2 - sw / 2));
    } else {
      shape = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      shape.setAttribute('x', sw / 2); shape.setAttribute('y', sw / 2);
      shape.setAttribute('width', Math.max(0, width - sw)); shape.setAttribute('height', Math.max(0, height - sw));
      if (type === 'roundrect') {
        const radius = Math.min(24, width / 5, height / 5);
        shape.setAttribute('rx', radius); shape.setAttribute('ry', radius);
      }
    }
    shape.setAttribute('fill', fill);
    shape.setAttribute('stroke', stroke);
    shape.setAttribute('stroke-width', sw);
    svg.appendChild(shape);
    el.replaceChildren(svg);
    el.dataset.qsdRendered = 'true';
  }

  function renderShapes() {
    document.querySelectorAll('.reveal .slides section .qsd-shape').forEach(renderShape);
  }

  function applyCardPalettes() {
    document.querySelectorAll('.reveal .slides section .card[data-background-palette], .reveal .slides section .card[data-heading-palette]').forEach(card => {
      if (card.dataset.backgroundPalette) card.style.backgroundColor = paletteColor(card, card.dataset.backgroundPalette, getComputedStyle(card).backgroundColor);
      if (card.dataset.headingPalette) {
        const color = paletteColor(card, card.dataset.headingPalette, '');
        if (color) card.querySelectorAll('.card-heading').forEach(node => { node.style.color = color; });
      }
    });
  }

  function refresh() {
    renderArrows();
    renderShapes();
    applyCardPalettes();
    fitAll();
  }

  window.addEventListener('load', refresh);
  window.addEventListener('resize', fitAll);

  if (window.Reveal && typeof window.Reveal.on === 'function') {
    window.Reveal.on('ready', refresh);
    window.Reveal.on('slidechanged', refresh);
  }
})();
