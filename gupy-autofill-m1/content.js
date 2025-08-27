// ==============================
// Gupy Autofill - content.js
// Módulo 1: Experiência Acadêmica (v0.1.4)
// ==============================

console.log('[Gupy Autofill] content.js carregado');

// Ative logs verbosos no console definindo: window.GUPY_DEBUG = true;
const DEBUG = () => (typeof window !== 'undefined' && window.GUPY_DEBUG);

function log(...args){ if (DEBUG()) console.log('[Gupy Autofill]', ...args); }
function warn(...args){ if (DEBUG()) console.warn('[Gupy Autofill]', ...args); }

/* Utils ------------------------------------------------------------- */
function norm(s) {
  return (s ?? '').toString().normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim();
}
function qs(scope, sel) { return (scope && scope.querySelector) ? scope.querySelector(sel) : null; }
function qsa(scope, sel){ return (scope && scope.querySelectorAll) ? [...scope.querySelectorAll(sel)] : []; }

function highlight(el) {
  if (!el || !el.style) return;
  const old = el.style.outline;
  el.style.outline = '2px dotted #9c27b0';
  setTimeout(()=>{ el.style.outline = old || ''; }, 2000);
}

function fireInputEvents(el) {
  try {
    el.dispatchEvent(new Event('input',  { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    el.dispatchEvent(new Event('blur',   { bubbles: true }));
  } catch {}
}

// setter de value “nativo” (React detecta)
function setNativeValue(el, value) {
  const { set } = Object.getOwnPropertyDescriptor(el.__proto__, 'value') || {};
  const proto = el.__proto__ || HTMLElement.prototype;
  const desc = Object.getOwnPropertyDescriptor(proto, 'value');
  if (desc && desc.set) desc.set.call(el, value);
  else el.value = value;
}

/* Busca por label ---------------------------------------------------- */
function findInputByLabel(labelMatch, scope = document) {
  const wanted = norm(labelMatch);
  const labels = qsa(scope, 'label');

  for (const l of labels) {
    const txt = norm(l.textContent || '');
    if (!txt.includes(wanted)) continue;

    // 1) for/id
    const forId = l.getAttribute('for');
    if (forId) {
      try {
        const el = qs(scope, `#${CSS.escape(forId)}`);
        if (el) { log('label→for', labelMatch, el); return el; }
      } catch {}
    }

    // 2) input/select dentro do label
    const inLabel = qs(l, 'input, textarea, select, [role=combobox], [role=button]');
    if (inLabel) { log('label→child', labelMatch, inLabel); return inLabel; }

    // 3) controles “custom” associados via aria-labelledby
    const id = l.id;
    if (id) {
      const byAria = qs(scope, `[aria-labelledby~="${CSS.escape(id)}"]`);
      if (byAria) { log('label→aria-labelledby', labelMatch, byAria); return byAria; }
    }

    // 4) vizinhos (estrutura comum em MUI)
    const parent = l.parentElement;
    if (parent) {
      const sib = qs(parent, 'input, textarea, select, [role=combobox], [role=button]');
      if (sib) { log('label→sibling', labelMatch, sib); return sib; }
    }
  }
  warn('label não encontrado:', labelMatch);
  return null;
}

/* Setters para diferentes tipos ------------------------------------- */
function setValueOnInputLike(el, value) {
  if (!el) return;
  const tag = el.tagName;
  if (tag === 'SELECT') {
    const opts = [...el.options];
    const target =
      opts.find(o => norm(o.textContent) === norm(value)) ||
      opts.find(o => norm(o.textContent).includes(norm(value)));
    if (target) el.value = target.value;
    highlight(el); fireInputEvents(el); return;
  }
  // INPUT/TEXTAREA
  setNativeValue(el, String(value));
  highlight(el); fireInputEvents(el);
}

/**
 * Tenta selecionar opções em selects “custom” (ex.: Material-UI):
 * - Clica no controle para abrir o listbox
 * - Procura [role=option] cujo texto corresponda ao value
 * - Clica na opção
 */
async function setComboLike(el, value) {
  if (!el) return false;

  // Caso seja um SELECT nativo, trate como input-like
  if (el.tagName === 'SELECT') { setValueOnInputLike(el, value); return true; }

  // Controles MUI podem ser button/combobox/div com aria-haspopup="listbox"
  const isCombo = (el.getAttribute('role') === 'combobox')
               || (el.getAttribute('aria-haspopup') === 'listbox')
               || el.matches('div[role="button"],button');

  if (!isCombo) return false;

  el.click();
  await new Promise(r => setTimeout(r, 100)); // abrir dropdown

  // tenta achar o listbox globalmente (MUI renderiza em portal)
  const listboxes = qsa(document, '[role="listbox"]');
  const opts = listboxes.length ? qsa(listboxes[listboxes.length-1], '[role="option"]')
                                : qsa(document, '[role="option"]');
  const target = opts.find(o => norm(o.textContent || '') === norm(value)) ||
                 opts.find(o => norm(o.textContent || '').includes(norm(value)));

  if (target) {
    highlight(target);
    target.click();
    await new Promise(r => setTimeout(r, 50));
    fireInputEvents(el);
    return true;
  }
  warn('opção não encontrada no combo:', value);
  // fecha dropdown se ficou aberto (Esc)
  document.dispatchEvent(new KeyboardEvent('keydown', {key:'Escape', bubbles:true}));
  return false;
}

async function setField(label, value, scope) {
  if (value == null || value === '') return;
  const el = findInputByLabel(label, scope);
  if (!el) { warn('Campo não encontrado:', label); return; }

  // se for um combo custom, tenta via setComboLike
  const usedCombo = await setComboLike(el, value);
  if (!usedCombo) setValueOnInputLike(el, value);
}

/* Seção Acadêmica ---------------------------------------------------- */
function getAcademicBlocksRoot() {
  const headings = qsa(document, 'h1,h2,h3,h4');
  const acadHeader = headings.find(h =>
    /experi[êe]ncia acad[êe]mica|forma[çc][aã]o/i.test(h.textContent || '')
  );
  if (acadHeader) {
    let node = acadHeader.parentElement;
    for (let i = 0; i < 5 && node; i++) {
      if (node.querySelector && node.querySelector('label')) return node;
      node = node.parentElement;
    }
  }
  return document;
}

function getAcademicBlocks(root) {
  let blocks = qsa(root, 'section, fieldset, div').filter(b => qsa(b, 'label').length);
  blocks = blocks.filter(b => findInputByLabel('Curso', b) && findInputByLabel('Instituição', b));
  return blocks;
}

async function fillAcademicBlock(block, item) {
  await setField('Formação',    item.formacao,   block);
  await setField('Grau',        item.grau,       block);
  await setField('Status',      item.status,     block);
  await setField('Curso',       item.curso,      block);
  await setField('Instituição', item.instituicao,block);
  await setField('Início',      item.inicioMes,  block);
  await setField('Fim',         item.fimMes,     block);

  // Anos (tentativa best-effort: procura inputs com “ano” + “início/fim” no name/aria-label)
  const inputs = qsa(block, 'input');
  const inicioAnoEl = inputs.find(i => {
    const name = (i.name || '').toLowerCase();
    const aria = (i.getAttribute('aria-label') || '').toLowerCase();
    return (name.includes('ano') && (name.includes('inicio') || name.includes('início'))) ||
           (aria.includes('ano') && (aria.includes('inicio') || aria.includes('início')));
  });
  const fimAnoEl = inputs.find(i => {
    const name = (i.name || '').toLowerCase();
    const aria = (i.getAttribute('aria-label') || '').toLowerCase();
    return (name.includes('ano') && name.includes('fim')) ||
           (aria.includes('ano') && aria.includes('fim'));
  });
  if (inicioAnoEl && item.inicioAno != null) { setNativeValue(inicioAnoEl, String(item.inicioAno)); highlight(inicioAnoEl); fireInputEvents(inicioAnoEl); }
  if (fimAnoEl    && item.fimAno    != null) { setNativeValue(fimAnoEl,    String(item.fimAno));    highlight(fimAnoEl);    fireInputEvents(fimAnoEl);    }
}

async function fillAcademico(profile) {
  const list = profile?.experienciasAcademicas || [];
  if (!list.length) return { ok: false, err: 'Sem experienciasAcademicas no JSON.' };

  const root = getAcademicBlocksRoot();
  console.log('[Gupy Autofill] root encontrado?', !!root);

  for (let i = 0; i < list.length; i++) {
    const item = list[i];
    let blocks = getAcademicBlocks(root);
    let block = blocks[i];

    if (!block && i > 0) {
      const created = (()=> clickButtonLike('Adicionar outra formação', root)
                                || clickButtonLike('Adicionar outra', root))();
      if (created) {
        await new Promise(r => setTimeout(r, 600));
        blocks = getAcademicBlocks(root);
        block = blocks[i] || blocks[blocks.length - 1];
      }
    }

    await fillAcademicBlock(block || root, item);
  }

  clickButtonLike('Salvar', root);
  return { ok: true };
}

/* Click helper pelo texto aproximado */
function clickButtonLike(text, scope = document) {
  const t = norm(text);
  const btns = qsa(scope, 'button, [role=button], a, [aria-haspopup="listbox"]');
  const el = btns.find(b => norm(b.textContent || '').includes(t));
  if (el) { highlight(el); el.click(); return true; }
  return false;
}

/* Messaging ---------------------------------------------------------- */
chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.cmd === 'fill-academico') {
    (async () => {
      try {
        const { gupyProfile } = await chrome.storage.sync.get(['gupyProfile']);
        const res = await fillAcademico(gupyProfile);
        console.log('[Gupy Autofill] resultado:', res);
        sendResponse(res);
      } catch (e) {
        console.error('[Gupy Autofill] erro:', e);
        sendResponse({ ok: false, err: String(e?.message || e) });
      }
    })();
    return true; // async
  }
});
