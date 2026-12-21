let tabsEl = document.getElementById('tabs');
let defaultEl = document.getElementById('default');
let statusEl = document.getElementById('status');
let hideEmptyEl = document.getElementById('hide-empty');
let onDemandEl = document.getElementById('on-demand');
let backgroundEl = document.getElementById('background');
let parallelEl = document.getElementById('parallel');

function addTab(tab) {
  let box = document.createElement('div');
  box.className = 'tab';

  let row = document.createElement('div');
  row.className = 'row';
  let label = document.createElement('input');
  label.placeholder = 'Tab label';
  label.value = tab.label;
  label.className = 'label';
  row.append(label);
  for (let [text, action] of [['Up', 'up'], ['Down', 'down'], ['Delete', 'delete']]) {
    let btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = text;
    btn.dataset.action = action;
    row.append(btn);
  }

  let area = document.createElement('textarea');
  area.className = 'patterns';
  area.value = tab.patterns.join('\n');
  area.spellcheck = false;

  box.append(row, area);
  tabsEl.append(box);
}

function refreshDefaults(selected) {
  let current = selected;
  if (current === undefined) {
    current = defaultEl.value;
  }
  defaultEl.textContent = '';
  let all = new Option('All', '');
  defaultEl.append(all);
  for (let box of tabsEl.children) {
    let label = box.querySelector('.label').value.trim();
    if (label) {
      defaultEl.append(new Option(label, label));
    }
  }
  defaultEl.value = current;
}

function show(config) {
  tabsEl.textContent = '';
  for (let tab of config.tabs) {
    addTab(tab);
  }
  refreshDefaults(config.defaultTab || '');
  hideEmptyEl.checked = config.hideEmptyTabs !== false;
  onDemandEl.checked = config.experiments.onDemandDiffs;
  backgroundEl.checked = config.experiments.backgroundLoad;
  parallelEl.checked = config.experiments.parallelLoad;
}

function read() {
  let tabs = [];
  for (let box of tabsEl.children) {
    let label = box.querySelector('.label').value.trim();
    let patterns = box.querySelector('.patterns').value.split('\n').map((p) => p.trim()).filter(Boolean);
    if (label) {
      tabs.push({ label, patterns });
    }
  }
  let experiments = { onDemandDiffs: onDemandEl.checked, backgroundLoad: backgroundEl.checked, parallelLoad: parallelEl.checked };
  return { tabs, defaultTab: defaultEl.value, hideEmptyTabs: hideEmptyEl.checked, experiments };
}

function flash(text) {
  statusEl.textContent = text;
  setTimeout(() => { statusEl.textContent = ''; }, 2500);
}

function probe() {
  let path = document.getElementById('probe').value.trim();
  let result = document.getElementById('result');
  if (!path) {
    result.textContent = '';
    return;
  }
  let config = read();
  let held = SIFT.classify(SIFT.compileConfig(config), path);
  let labels = [...held].map((i) => config.tabs[i].label);
  result.textContent = '→ ' + (labels.join(', ') || 'no tab (only shown under All)');
}

tabsEl.addEventListener('click', function (event) {
  let btn = event.target.closest('button[data-action]');
  if (!btn) {
    return;
  }
  let box = btn.closest('.tab');
  if (btn.dataset.action === 'delete') {
    box.remove();
  }
  if (btn.dataset.action === 'up' && box.previousElementSibling) {
    box.previousElementSibling.before(box);
  }
  if (btn.dataset.action === 'down' && box.nextElementSibling) {
    box.nextElementSibling.after(box);
  }
  refreshDefaults();
  probe();
});

tabsEl.addEventListener('input', function () {
  refreshDefaults();
  probe();
});
document.getElementById('probe').addEventListener('input', probe);

document.getElementById('add').addEventListener('click', function () {
  addTab({ label: '', patterns: [] });
});

document.getElementById('save').addEventListener('click', async function () {
  let config = read();
  let invalid = [];
  for (let tab of config.tabs) {
    for (let pattern of tab.patterns) {
      // Comments are fine; a pattern that matches nothing (e.g. a bare "!" or "/") is not.
      if (!pattern.startsWith('#') && !SIFT.compile(pattern.replace(/^!/, ''))) {
        invalid.push(pattern);
      }
    }
  }
  if (invalid.length > 0) {
    flash('Invalid pattern: ' + invalid[0]);
    return;
  }
  await chrome.storage.sync.set({ config });
  flash('Saved');
});

document.getElementById('reset').addEventListener('click', async function () {
  await chrome.storage.sync.remove('config');
  show(SIFT.DEFAULTS);
  flash('Reset');
});

let jsonEl = document.getElementById('json');

document.getElementById('export').addEventListener('click', async function () {
  let text = JSON.stringify(read(), null, 2);
  jsonEl.value = text;
  try {
    await navigator.clipboard.writeText(text);
    flash('Copied JSON');
  } catch (e) {
    jsonEl.select();
    flash('JSON ready below');
  }
});

document.getElementById('import').addEventListener('click', async function () {
  let parsed;
  try {
    parsed = JSON.parse(jsonEl.value);
  } catch (e) {
    flash('Invalid JSON');
    return;
  }
  if (!parsed || !Array.isArray(parsed.tabs)) {
    flash('Invalid config: missing tabs');
    return;
  }
  let config = {
    hideEmptyTabs: SIFT.DEFAULTS.hideEmptyTabs,
    ...parsed,
    experiments: { ...SIFT.DEFAULTS.experiments, ...parsed.experiments }
  };
  await chrome.storage.sync.set({ config });
  show(config);
  flash('Imported & Saved');
});

SIFT.load().then(show);
