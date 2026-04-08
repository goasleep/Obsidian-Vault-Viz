const BASE = './data';

let graphData = { nodes: [], links: [] };
let searchIndex = [];
let pageDataMap = {};
let allTags = new Set();
let activeTagSet = new Set();

let simulation = null;
let svg, g, link, node;
let activeNodeId = null;
let is3D = false;
let graph3D = null;
let hoverNode3D = null;

let timeMin = 0, timeMax = 100, timePlaying = false, timeTimer = null;
let searchSelectedIndex = -1;
let clusterEnabled = true;

const width = () => document.getElementById('graph-container').clientWidth;
const height = () => document.getElementById('graph-container').clientHeight;

const CALLOUT_TYPES = {
  note: { label: 'NOTE', icon: 'ℹ️', color: '#448aff' },
  abstract: { label: 'ABSTRACT', icon: '📄', color: '#00b0ff' },
  info: { label: 'INFO', icon: 'ℹ️', color: '#00b8d4' },
  todo: { label: 'TO DO', icon: '☑️', color: '#2e7d32' },
  tip: { label: 'TIP', icon: '💡', color: '#00bfa5' },
  success: { label: 'SUCCESS', icon: '✅', color: '#00c853' },
  question: { label: 'QUESTION', icon: '❓', color: '#64dd17' },
  warning: { label: 'WARNING', icon: '⚠️', color: '#ff9100' },
  failure: { label: 'FAILURE', icon: '❌', color: '#ff5252' },
  danger: { label: 'DANGER', icon: '⚡', color: '#ff1744' },
  bug: { label: 'BUG', icon: '🐛', color: '#f50057' },
  example: { label: 'EXAMPLE', icon: '📚', color: '#7c4dff' },
  quote: { label: 'QUOTE', icon: '💬', color: '#9e9e9e' },
};

// Configure marked: mermaid code blocks + GFM defaults
const renderer = new marked.Renderer();
renderer.code = ({ text, lang }) => {
  if (lang === 'mermaid') {
    return `<div class="mermaid">${escapeHtml(text)}</div>`;
  }
  return `<pre><code class="language-${lang || ''}">${escapeHtml(text)}</code></pre>`;
};
marked.use({ renderer, gfm: true });

async function init() {
  const [gRes, sRes] = await Promise.all([
    fetch(`${BASE}/graph.json`),
    fetch(`${BASE}/search-index.json`)
  ]);
  graphData = await gRes.json();
  searchIndex = await sRes.json();

  computeTimeRange();
  collectTags();

  setupGraph2D();
  setupSearch();
  setupTheme();
  setupDrawer();
  setupTagPanel();
  setupTimePanel();
  setupViewToggle();
  setupClusterToggle();
  setupKeyboard();
  setupHelpModal();

  if (typeof mermaid !== 'undefined') {
    mermaid.initialize({ startOnLoad: false, theme: document.documentElement.getAttribute('data-theme') === 'light' ? 'default' : 'dark' });
  }

  const params = new URLSearchParams(location.search);
  const initial = params.get('page');
  if (initial) openPage(initial);

  window.addEventListener('resize', () => {
    if (!svg) return;
    svg.attr('width', width()).attr('height', height());
    if (simulation) {
      simulation.force('center', d3.forceCenter(width() / 2, height() / 2));
      simulation.alpha(0.3).restart();
    }
  });
}

function computeTimeRange() {
  const dates = graphData.nodes
    .map(n => n.created || (pageDataMap[n.id] && pageDataMap[n.id].created))
    .filter(Boolean)
    .map(d => new Date(d))
    .filter(d => !isNaN(d));
  if (dates.length) {
    timeMin = Math.min(...dates);
    timeMax = Math.max(...dates);
  }
  const slider = document.getElementById('time-slider');
  if (slider) {
    slider.min = timeMin;
    slider.max = timeMax;
    slider.value = timeMax;
  }
  updateTimeDisplay(timeMax);
}

function collectTags() {
  graphData.nodes.forEach(n => {
    (n.tags || []).forEach(t => allTags.add(t));
  });
  allTags.forEach(t => activeTagSet.add(t));
}

// ================= 2D Graph =================
function setupGraph2D() {
  getVisibleNodes();
  const visibleNodes = graphData.nodes.filter(isNodeVisible);
  const visibleLinks = getVisibleLinks();

  const firstTime = !svg;
  if (firstTime) {
    d3.select('#graph-container').selectAll('*').remove();
    svg = d3.select('#graph-container').append('svg')
      .attr('width', width())
      .attr('height', height());
    svg.call(d3.zoom()
      .extent([[0, 0], [width(), height()]])
      .scaleExtent([0.2, 4])
      .on('zoom', (e) => g.attr('transform', e.transform)));
    g = svg.append('g');
  }

  if (simulation) simulation.stop();

  const largeGraph = visibleNodes.length > 800;
  const chargeStrength = visibleNodes.length > 500 ? (visibleNodes.length > 1200 ? -60 : -150) : -280;
  const collideRadius = largeGraph ? 2 : d => (d.r || 8) + 4;
  const linkDistance = largeGraph ? 30 : 90;

  simulation = d3.forceSimulation(visibleNodes)
    .alphaDecay(0.02)
    .velocityDecay(0.3)
    .force('link', d3.forceLink(visibleLinks).id(d => d.id).distance(linkDistance))
    .force('charge', d3.forceManyBody().strength(chargeStrength))
    .force('center', d3.forceCenter(width() / 2, height() / 2))
    .force('collide', d3.forceCollide(collideRadius));

  if (clusterEnabled) {
    const centers = computeFolderCenters(visibleNodes);
    simulation
      .force('clusterX', d3.forceX(d => centers[d.folder]?.x || width() / 2).strength(0.1))
      .force('clusterY', d3.forceY(d => centers[d.folder]?.y || height() / 2).strength(0.1));
  } else {
    simulation.force('clusterX', null).force('clusterY', null);
  }

  if (!link) link = g.append('g').attr('class', 'links').selectAll('line');
  link = link.data(visibleLinks, d => {
    const s = d.source.id || d.source;
    const t = d.target.id || d.target;
    return `${s}-${t}`;
  });
  link.exit().remove();
  link = link.enter().append('line').attr('class', 'link').merge(link);

  if (!node) node = g.append('g').attr('class', 'nodes').selectAll('g');
  node = node.data(visibleNodes, d => d.id);
  node.exit().remove();

  const nodeEnter = node.enter().append('g')
    .attr('class', 'node')
    .call(d3.drag()
      .on('start', dragstarted)
      .on('drag', dragged)
      .on('end', dragended));

  nodeEnter.append('circle')
    .attr('r', d => d.type === 'default' ? 6 : 8)
    .attr('fill', d => d.color)
    .on('click', (_, d) => { openPage(d.id); })
    .on('mouseover', (_, d) => highlight(d.id, true))
    .on('mouseout', (_, d) => highlight(d.id, false));

  node = nodeEnter.merge(node);

  const showLabels = visibleNodes.length <= 400;
  const labelCount = node.selectAll('text').size();
  if (showLabels && labelCount === 0) {
    node.append('text')
      .attr('dx', 10)
      .attr('dy', 3)
      .text(d => d.title);
  } else if (!showLabels && labelCount > 0) {
    node.selectAll('text').remove();
  }

  simulation.on('tick', () => {
    link
      .attr('x1', d => d.source.x)
      .attr('y1', d => d.source.y)
      .attr('x2', d => d.target.x)
      .attr('y2', d => d.target.y);
    node.attr('transform', d => `translate(${d.x},${d.y})`);
  });
}

function dragstarted(event, d) {
  if (!event.active) simulation.alphaTarget(0.3).restart();
  d.fx = d.x; d.fy = d.y;
}
function dragged(event, d) {
  d.fx = event.x; d.fy = event.y;
}
function dragended(event, d) {
  if (!event.active) simulation.alphaTarget(0);
  d.fx = null; d.fy = null;
}

function highlight(nodeId, on) {
  const neighbor = new Set();
  graphData.links.forEach(l => {
    const s = typeof l.source === 'object' ? l.source.id : l.source;
    const t = typeof l.target === 'object' ? l.target.id : l.target;
    if (s === nodeId) neighbor.add(t);
    if (t === nodeId) neighbor.add(s);
  });
  neighbor.add(nodeId);

  node.selectAll('circle')
    .attr('opacity', d => on ? (neighbor.has(d.id) ? 1 : 0) : filterOpacity(d))
    .attr('stroke', d => {
      if (!on) return 'var(--bg)';
      if (d.id === nodeId) return '#ffffff';
      if (neighbor.has(d.id)) return d.color;
      return 'transparent';
    })
    .attr('stroke-width', d => on ? (d.id === nodeId ? 3 : (neighbor.has(d.id) ? 2.5 : 2)) : 2);

  node.selectAll('text')
    .attr('opacity', d => on ? (neighbor.has(d.id) ? 1 : 0) : filterOpacity(d));

  link.attr('stroke-opacity', d => on ? ((d.source.id === nodeId || d.target.id === nodeId) ? 1 : 0) : .35)
      .attr('stroke-width', d => on ? ((d.source.id === nodeId || d.target.id === nodeId) ? 2.5 : 1) : 1);
}

function filterOpacity(d) {
  const visible = isNodeVisible(d);
  return visible ? 1 : 0.08;
}

function getVisibleNodes() {
  const currentThreshold = parseFloat(document.getElementById('time-slider').value || timeMax);
  return graphData.nodes.map(n => {
    const created = n.created || '';
    const dateValid = created ? new Date(created).getTime() <= currentThreshold : true;
    const tags = n.tags || [];
    const tagMatch = tags.length === 0 || tags.some(t => activeTagSet.has(t));
    n._visible = dateValid && tagMatch;
    return n;
  });
}

function isNodeVisible(d) {
  return d._visible !== false;
}

function getVisibleLinks() {
  const ids = new Set(graphData.nodes.filter(isNodeVisible).map(n => n.id));
  return graphData.links.filter(l => ids.has(l.source) && ids.has(l.target))
    .map(l => ({ source: l.source, target: l.target }));
}

function refresh2D() {
  if (is3D) return;
  setupGraph2D();
}

function computeFolderCenters(nodes) {
  const folders = Array.from(new Set(nodes.map(n => n.folder)));
  const cx = width() / 2;
  const cy = height() / 2;
  const radius = Math.min(cx, cy) * 0.55;
  const map = {};
  folders.forEach((f, i) => {
    const angle = (2 * Math.PI * i) / folders.length - Math.PI / 2;
    map[f] = { x: cx + radius * Math.cos(angle), y: cy + radius * Math.sin(angle) };
  });
  return map;
}

function setupClusterToggle() {
  const btn = document.getElementById('cluster-toggle');
  if (!btn) return;
  btn.addEventListener('click', () => {
    clusterEnabled = !clusterEnabled;
    btn.classList.toggle('active', clusterEnabled);
    refresh2D();
  });
}

// ================= 3D Graph =================
function setupGraph3D() {
  if (typeof ForceGraph3D === 'undefined') {
    alert('3D 库加载失败，请检查网络');
    return;
  }
  const elem = document.getElementById('galaxy-container');
  elem.innerHTML = '';
  const visibleNodes = getVisibleNodes().filter(isNodeVisible);
  const ids = new Set(visibleNodes.map(n => n.id));
  const visibleLinks = graphData.links
    .filter(l => ids.has(l.source) && ids.has(l.target))
    .map(l => ({ source: l.source, target: l.target }));

  const gData = {
    nodes: visibleNodes.map(n => ({ ...n })),
    links: visibleLinks.map(l => ({ source: l.source, target: l.target }))
  };

  graph3D = ForceGraph3D()(elem)
    .graphData(gData)
    .backgroundColor(getComputedStyle(document.documentElement).getPropertyValue('--bg').trim() || '#0b0c10')
    .nodeLabel('title')
    .nodeColor(d => d === hoverNode3D ? '#ffffff' : d.color)
    .nodeRelSize(6)
    .linkOpacity(0.35)
    .onNodeHover(node => { hoverNode3D = node || null; elem.style.cursor = node ? 'pointer' : 'default'; })
    .onNodeClick(node => openPage(node.id))
    .enableNodeDrag(true)
    .showNavInfo(false);

  bindGraph3DClick();
}

function bindGraph3DClick() {
  const canvas = graph3D.renderer().domElement;
  let downPos = null;
  canvas.addEventListener('pointerdown', e => { downPos = { x: e.clientX, y: e.clientY }; }, { passive: true });
  canvas.addEventListener('pointerup', e => {
    if (!downPos) return;
    const dist = Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y);
    downPos = null;
    if (dist > 12) return;
    const rect = canvas.getBoundingClientRect();
    const mouse = new THREE.Vector2(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1
    );
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(mouse, graph3D.camera());
    const nodeMeshes = [];
    graph3D.scene().traverse(obj => { if (obj.__graphObjType === 'node') nodeMeshes.push(obj); });
    const intersects = raycaster.intersectObjects(nodeMeshes, true);
    if (intersects.length) {
      const node = intersects[0].object.__data;
      if (node && node.id) openPage(node.id);
    }
  }, { passive: true });
}

// ================= View Toggle =================
function setupViewToggle() {
  const btn2D = document.getElementById('view-toggle');
  btn2D.addEventListener('click', () => {
    is3D = !is3D;
    document.getElementById('graph-container').style.display = is3D ? 'none' : 'block';
    document.getElementById('galaxy-container').style.display = is3D ? 'block' : 'none';
    btn2D.textContent = is3D ? '2D' : '3D';
    btn2D.classList.toggle('active', is3D);
    if (is3D) {
      if (simulation) simulation.stop();
      setupGraph3D();
    } else {
      if (graph3D) graph3D._destructor && graph3D._destructor();
      refresh2D();
    }
    const clusterBtn = document.getElementById('cluster-toggle');
    if (clusterBtn) clusterBtn.style.display = is3D ? 'none' : 'inline-grid';
  });
}

// ================= Page Drawer =================
async function openPage(id) {
  activeNodeId = id;
  const pData = pageDataMap[id];
  if (!pData) {
    const res = await fetch(`${BASE}/pages/${id}.json`);
    if (!res.ok) return;
    pageDataMap[id] = await res.json();
  }
  const data = pageDataMap[id];

  const drawer = document.getElementById('drawer');
  const content = document.getElementById('drawer-content');

  let html = marked.parse(data.content || '');
  html = transformCallouts(html);
  const meta = Object.entries(data.frontmatter || {})
    .filter(([k]) => !k.startsWith('_'))
    .map(([k, v]) => `${k}: ${v}`).join(' · ') || `类型: ${data.type}`;

  const linksChips = (data.links || []).length
    ? `<div style="margin-top:18px"><h2>出链</h2><div class="related">${data.links.map(lid => chipFor(lid)).join('')}</div></div>`
    : '';
  const backChips = (data.backlinks || []).length
    ? `<div style="margin-top:18px"><h2>反链</h2><div class="related">${data.backlinks.map(lid => chipFor(lid)).join('')}</div></div>`
    : '';

  content.innerHTML = `
    <h1>${escapeHtml(data.title)}</h1>
    <div class="meta">${escapeHtml(meta)}</div>
    ${(data.tags || []).length ? `<div class="tags">${data.tags.map(t => `<span class="tag">#${escapeHtml(t)}</span>`).join('')}</div>` : ''}
    <hr>
    <div class="markdown-body">${html}</div>
    ${linksChips}
    ${backChips}
  `;

  drawer.classList.add('open');
  history.replaceState(null, '', `?page=${encodeURIComponent(id)}`);

  content.querySelectorAll('.related-chip').forEach(el => {
    el.addEventListener('click', () => openPage(el.dataset.id));
  });

  if (!is3D) {
    node.selectAll('circle').attr('stroke', d => d.id === id ? '#ffffff' : 'var(--bg)').attr('stroke-width', d => d.id === id ? 3 : 2);
  }

  // Render mermaid diagrams after DOM insertion
  if (typeof mermaid !== 'undefined') {
    try {
      mermaid.run({ querySelector: '.mermaid' });
    } catch (e) {
      // fallback for older mermaid versions
      mermaid.init(undefined, content.querySelectorAll('.mermaid'));
    }
  }
}

function chipFor(id) {
  const info = graphData.nodes.find(n => n.id === id);
  const label = info ? info.title : id;
  const color = info ? info.color : '#94a3b8';
  return `<span class="related-chip" data-id="${escapeHtml(id)}" style="border-color:${color}40;background:${color}15">${escapeHtml(label)}</span>`;
}

function setupDrawer() {
  document.getElementById('drawer-close').addEventListener('click', () => {
    document.getElementById('drawer').classList.remove('open');
    activeNodeId = null;
    if (!is3D) node.selectAll('circle').attr('stroke', 'var(--bg)').attr('stroke-width', 2);
    history.replaceState(null, '', location.pathname);
  });
}

// ================= Search =================
function setupSearch() {
  const input = document.getElementById('search-input');
  const results = document.getElementById('search-results');

  input.addEventListener('input', () => {
    const q = input.value.trim().toLowerCase();
    if (!q) { results.classList.remove('active'); results.innerHTML = ''; return; }
    const matches = searchIndex.filter(p => p.title.toLowerCase().includes(q) || (p.content || '').toLowerCase().includes(q)).slice(0, 8);
    searchSelectedIndex = -1;
    results.innerHTML = matches.map(m => {
      const snippet = (m.content || '').replace(/\s+/g, ' ').slice(0, 70) + '…';
      return `<div class="search-item" data-id="${escapeHtml(m.id)}"><div>${escapeHtml(m.title)}</div><small>${escapeHtml(snippet)}</small></div>`;
    }).join('') || '<div class="search-item">无结果</div>';
    results.classList.add('active');
    results.querySelectorAll('.search-item[data-id]').forEach(el => {
      el.addEventListener('click', () => { openPage(el.dataset.id); results.classList.remove('active'); input.value = ''; searchSelectedIndex = -1; });
    });
  });

  document.addEventListener('click', e => {
    if (!document.querySelector('.search-wrap').contains(e.target)) results.classList.remove('active');
  });
}

// ================= Tag Panel =================
function setupTagPanel() {
  const btn = document.getElementById('tag-filter-btn');
  const panel = document.getElementById('tag-panel');
  const close = document.getElementById('tag-panel-close');
  const list = document.getElementById('tag-list');
  const selAll = document.getElementById('tag-select-all');
  const selNone = document.getElementById('tag-select-none');

  function renderTags() {
    const tags = Array.from(allTags).sort();
    if (tags.length === 0) {
      list.innerHTML = '<div style="color:var(--muted);font-size:12px;padding:4px 0">当前 Vault 暂无标签</div>';
      return;
    }
    list.innerHTML = tags.map(t => {
      const active = activeTagSet.has(t);
      return `<span class="tag-chip ${active ? '' : 'inactive'}" data-tag="${escapeHtml(t)}">#${escapeHtml(t)}</span>`;
    }).join('');
    list.querySelectorAll('.tag-chip').forEach(el => {
      el.addEventListener('click', () => {
        const tag = el.dataset.tag;
        if (activeTagSet.has(tag)) activeTagSet.delete(tag); else activeTagSet.add(tag);
        renderTags();
        refreshView();
      });
    });
  }

  renderTags();

  btn.addEventListener('click', () => panel.classList.toggle('open'));
  close.addEventListener('click', () => panel.classList.remove('open'));
  selAll.addEventListener('click', () => { allTags.forEach(t => activeTagSet.add(t)); renderTags(); refreshView(); });
  selNone.addEventListener('click', () => { activeTagSet.clear(); renderTags(); refreshView(); });
}

// ================= Time Panel =================
function setupTimePanel() {
  const slider = document.getElementById('time-slider');
  const playBtn = document.getElementById('time-play');
  const resetBtn = document.getElementById('time-reset');

  slider.addEventListener('input', () => {
    updateTimeDisplay(parseFloat(slider.value));
    refreshView();
  });

  playBtn.addEventListener('click', () => {
    if (timePlaying) {
      clearInterval(timeTimer);
      timePlaying = false;
      playBtn.textContent = '▶ 播放';
    } else {
      let val = parseFloat(slider.value);
      if (val >= timeMax) val = timeMin;
      slider.value = val;
      updateTimeDisplay(val);
      refreshView();
      timePlaying = true;
      playBtn.textContent = '⏸ 暂停';
      timeTimer = setInterval(() => {
        val += (timeMax - timeMin) / 40; // 40 steps to finish
        if (val >= timeMax) { val = timeMax; clearInterval(timeTimer); timePlaying = false; playBtn.textContent = '▶ 播放'; }
        slider.value = val;
        updateTimeDisplay(val);
        refreshView();
      }, 120);
    }
  });

  resetBtn.addEventListener('click', () => {
    clearInterval(timeTimer);
    timePlaying = false;
    playBtn.textContent = '▶ 播放';
    slider.value = timeMax;
    updateTimeDisplay(timeMax);
    refreshView();
  });
}

function updateTimeDisplay(ts) {
  const d = new Date(ts);
  const str = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  document.getElementById('time-current').textContent = str;
}

function refreshView() {
  if (is3D) {
    setupGraph3D();
  } else {
    refresh2D();
  }
}

// ================= Theme =================
function setupTheme() {
  const btn = document.getElementById('theme-toggle');
  const saved = localStorage.getItem('obsidian-vault-viz-theme');
  if (saved) document.documentElement.setAttribute('data-theme', saved);
  btn.addEventListener('click', () => {
    const curr = document.documentElement.getAttribute('data-theme') || 'dark';
    const next = curr === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    localStorage.setItem('obsidian-vault-viz-theme', next);
    if (is3D && graph3D) {
      graph3D.backgroundColor(getComputedStyle(document.documentElement).getPropertyValue('--bg').trim() || (next === 'dark' ? '#0b0c10' : '#f7f8fa'));
    }
  });
}

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

function transformCallouts(html) {
  const parser = new DOMParser();
  const doc = parser.parseFromString(html, 'text/html');
  doc.querySelectorAll('blockquote').forEach(bq => {
    const firstP = bq.querySelector('p');
    if (!firstP) return;
    const text = firstP.textContent.trim();
    const m = text.match(/^\[!(\w+)\](?:\s+(.*))?$/);
    if (!m) return;
    const typeKey = m[1].toLowerCase();
    const meta = CALLOUT_TYPES[typeKey] || { label: typeKey.toUpperCase(), icon: '📌', color: '#94a3b8' };
    const customTitle = m[2] ? m[2].trim() : '';
    const title = customTitle || meta.label;

    firstP.remove();

    const wrap = document.createElement('div');
    wrap.className = `callout callout-${typeKey}`;
    wrap.style.borderColor = `${meta.color}40`;
    wrap.style.background = `${meta.color}12`;

    const titleEl = document.createElement('div');
    titleEl.className = 'callout-title';
    titleEl.style.color = meta.color;
    titleEl.innerHTML = `<span class="callout-icon">${meta.icon}</span> <span class="callout-text">${escapeHtml(title)}</span>`;

    const contentEl = document.createElement('div');
    contentEl.className = 'callout-content';
    while (bq.firstChild) {
      contentEl.appendChild(bq.firstChild);
    }

    wrap.appendChild(titleEl);
    wrap.appendChild(contentEl);
    bq.replaceWith(wrap);
  });
  return doc.body.innerHTML;
}

// ================= Keyboard Shortcuts =================
function setupKeyboard() {
  document.addEventListener('keydown', (e) => {
    const activeTag = document.activeElement?.tagName;
    const isTyping = activeTag === 'INPUT' || activeTag === 'TEXTAREA';
    const drawerOpen = document.getElementById('drawer').classList.contains('open');
    const helpOpen = document.getElementById('help-modal').classList.contains('open');
    const results = document.getElementById('search-results');
    const resultsActive = results.classList.contains('active');

    if (e.key === 'Escape') {
      if (helpOpen) {
        document.getElementById('help-modal').classList.remove('open');
        return;
      }
      if (drawerOpen) {
        document.getElementById('drawer').classList.remove('open');
        activeNodeId = null;
        if (!is3D) node.selectAll('circle').attr('stroke', 'var(--bg)').attr('stroke-width', 2);
        history.replaceState(null, '', location.pathname);
        return;
      }
      if (resultsActive) {
        results.classList.remove('active');
        searchSelectedIndex = -1;
        return;
      }
      document.getElementById('tag-panel').classList.remove('open');
      return;
    }

    if (e.key === '/' && !isTyping && !helpOpen) {
      e.preventDefault();
      document.getElementById('search-input').focus();
      return;
    }

    if ((e.key === '?' || (e.shiftKey && e.key === '/')) && !isTyping && !helpOpen) {
      e.preventDefault();
      document.getElementById('help-modal').classList.add('open');
      return;
    }

    if (resultsActive && ['ArrowDown', 'ArrowUp', 'Enter'].includes(e.key)) {
      const items = Array.from(results.querySelectorAll('.search-item[data-id]'));
      if (!items.length) return;
      e.preventDefault();
      if (e.key === 'ArrowDown') {
        searchSelectedIndex = (searchSelectedIndex + 1) % items.length;
      } else if (e.key === 'ArrowUp') {
        searchSelectedIndex = (searchSelectedIndex - 1 + items.length) % items.length;
      } else if (e.key === 'Enter') {
        if (searchSelectedIndex >= 0 && searchSelectedIndex < items.length) {
          openPage(items[searchSelectedIndex].dataset.id);
          results.classList.remove('active');
          document.getElementById('search-input').value = '';
          searchSelectedIndex = -1;
        }
        return;
      }
      items.forEach((el, i) => {
        el.classList.toggle('selected', i === searchSelectedIndex);
        if (i === searchSelectedIndex) el.scrollIntoView({ block: 'nearest' });
      });
      return;
    }
  });
}

function setupHelpModal() {
  document.getElementById('help-close').addEventListener('click', () => {
    document.getElementById('help-modal').classList.remove('open');
  });
  document.getElementById('help-modal').addEventListener('click', (e) => {
    if (e.target.id === 'help-modal') document.getElementById('help-modal').classList.remove('open');
  });
}

init();
