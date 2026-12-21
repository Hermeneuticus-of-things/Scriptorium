import React, { useEffect, useMemo, useRef, useState } from 'react';
import { tabKeys } from '../lib/tabKeys.js';
import { styleCss, stylesOf } from '../lib/styles.js';
import { moveItem } from '../lib/projectSettings.js';
// The presets live in lib/compileFormats.cjs (used by the main process). The
// renderer has no Node and no eval, so it reads the JSON block from the source.
import formatsSource from '../../lib/compileFormats.cjs?raw';
import ExportPicker, { exportRows } from './ExportPicker.jsx';
import { t as tr, builtinName, uiLocale } from '../lib/i18n.js';
import { noneLabel, noneStatus } from '../lib/projectSettings.js';
import { collectionNodes, listKeywords } from '../lib/collections.js';
import { exportFormatFile, formatFileName, importFormatFile, FORMAT_FILE_EXT } from '../lib/compileFormatFile.js';
import { uiPrompt } from '../lib/uiPrompt.jsx';
import { registerDialogSurface, closeTopModal } from '../lib/focusDialogs.js';
import { Icon } from './Icons.jsx';
import CompileTitleProof from './CompileTitleProof.jsx';

function readPresets() {
  try {
    const m = /\/\* BEGIN_PRESETS_JSON \*\/([\s\S]*?)\/\* END_PRESETS_JSON \*\//.exec(formatsSource);
    return m ? JSON.parse(m[1]) : [];
  } catch {
    return [];
  }
}
const PRESETS = readPresets();

const labelFor = (ro, en) => uiLocale().startsWith('en') ? en : ro;
const OUTPUTS = () => ([
  ['docx', 'Word (.docx)'],
  ['pdf', 'PDF'],
  ['epub', labelFor('EPUB 3 · text adaptabil (.epub)', 'EPUB 3 · reflowable (.epub)')],
  ['epubtts', labelFor('EPUB 3 · lectură TTS cu Media Overlays (.epub)', 'EPUB 3 · TTS Media Overlays (.epub)')],
  ['daisy', 'DAISY 3 · textNCX (.zip)'],
  ['html', tr('ui.compileDialog.html_pagina_web')],
  ['rtf', 'RTF'],
  ['odt', 'OpenDocument (.odt)'],
  ['md', 'Markdown'],
  ['mmd', 'MultiMarkdown'],
  ['txt', tr('ui.compileDialog.text_simplu')],
  ['fountain', 'Fountain (scenariu)'],
  ['fdx', 'Final Draft (.fdx)'],
  ['tex', 'LaTeX'],
  ['print', tr('ui.compileDialog.tiparire_previzualizare')],
]);

const PAGE_SIZES = [
  ['A4', 'A4 (210 × 297 mm)'],
  ['A5', 'A5 (148 × 210 mm)'],
  ['Letter', 'Letter (8,5 × 11 in)'],
  ['6x9', '6 × 9 in (paperback)'],
  ['5x8', '5 × 8 in'],
  ['5.5x8.5', '5,5 × 8,5 in'],
];

const FONTS = ['Times New Roman', 'Georgia', 'Garamond', 'Palatino Linotype', 'Book Antiqua', 'Cambria', 'Arial', 'Helvetica', 'Calibri'];

// Right-hand column of the window: what goes in, how, and the book's metadata.
const TABS = () => ([
  ['continut', tr('ui.compileDialog.continut'), 'outline'],
  ['optiuni', tr('ui.compileDialog.optiuni'), 'sliders'],
  ['metadate', tr('ui.compileDialog.metadate'), 'info'],
  ['inlocuiri', tr('ui.compileDialog.inlocuiri'), 'swap'],
]);

// Tabs of the "Edit format…" sub-dialog: settings stored in the format itself.
const FORMAT_TABS = () => ([
  ['separatoare', tr('ui.compileDialog.separatoare')],
  ['inlocuiri', tr('ui.compileDialog.inlocuiri')],
  ['note', tr('ui.advancedSearchDialog.note')],
  ['stiluri', tr('ui.compileDialog.p23.stiluri')],
  ['pagina', tr('ui.compileDialog.pagina')],
]);

const LAYOUT_DEFAULTS = {
  showTitle: true,
  titlePrefix: '',
  titleSuffix: '',
  titleCase: 'normal',
  titleAlign: 'center',
  pageBreakBefore: false,
  showText: true,
  separatorBefore: 'auto',
};

// Decorative separator symbols (mirror of lib/compileLayouts.cjs DECORATIONS; the engine maps the key).
const SEP_DECOR = [['stars', '* * *'], ['star', '*'], ['asterism', '⁂'], ['dinkus', '• • •'], ['fleuron', '❦'], ['tilde', '~'], ['hash', '#'], ['line', '———']];

const clone = (x) => JSON.parse(JSON.stringify(x));

function walk(nodes, fn, depth = 0) {
  for (const n of nodes || []) {
    fn(n, depth);
    walk(n.children, fn, depth + 1);
  }
}

function folderOptions(tree) {
  const out = [];
  walk(tree, (n, depth) => {
    if (n.type === 'folder' && n.root !== 'trash') out.push({ id: n.id, title: `${'  '.repeat(depth)}${n.title}` });
  });
  return out;
}

function imageItems(tree) {
  const out = [];
  walk(tree, (n) => {
    if (n.type === 'file' && n.media && String(n.media.mime || '').startsWith('image/')) out.push(n);
  });
  return out;
}

async function toBase64Image(url) {
  const m = /^data:([^;,]+);base64,(.*)$/.exec(url || '');
  if (m) return { mime: m[1], data: m[2] };
  const res = await fetch(url);
  const blob = await res.blob();
  const buf = new Uint8Array(await blob.arrayBuffer());
  let bin = '';
  for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return { mime: blob.type || 'image/jpeg', data: btoa(bin) };
}

function newCustomId(prefix = 'custom') {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export default function CompileDialog({ api, dir, project, selectionIds = [], onProjectChange, onClose, onError, focusEngine, onOpenNode }) {
  const pc = project.compile || {};
  const [formats, setFormats] = useState(() => (Array.isArray(pc.formats) ? clone(pc.formats) : []));
  // Global formats (userData/compile-formats.json), shared by all projects.
  const [globals, setGlobals] = useState([]);
  const [globalsLoaded, setGlobalsLoaded] = useState(!api.listGlobalFormats);
  useEffect(() => {
    if (!api.listGlobalFormats) return;
    api
      .listGlobalFormats()
      .then((l) => setGlobals(Array.isArray(l) ? l : []))
      .catch(onError)
      .finally(() => setGlobalsLoaded(true));
  }, [api, onError]);
  const all = useMemo(() => [...PRESETS, ...globals.filter((g) => !formats.some((f) => f.id === g.id)), ...formats], [formats, globals]);
  const [formatId, setFormatId] = useState(() => (pc.formatId || (PRESETS[0] || {}).id));
  const format = all.find((f) => f.id === formatId) || PRESETS[0] || null;
  const isGlobal = Boolean(format && format.global && !formats.some((f) => f.id === format.id));
  const editable = Boolean(format && !format.builtin);
  useEffect(() => {
    if (globalsLoaded && !all.some((f) => f.id === formatId)) setFormatId((PRESETS[0] || {}).id);
  }, [globalsLoaded, all, formatId]);
  const [collectionId, setCollectionId] = useState(pc.collectionId || '');
  const [trackChanges, setTrackChanges] = useState(Boolean(pc.trackChanges));
  // Project-level replacements (aplicația de referință §23.4.4): one list per project, shared by
  // every format; the engine applies it before the format's own replacements.
  const [projReps, setProjReps] = useState(() => (Array.isArray(project.replacements) ? clone(project.replacements) : []));
  // Manual collections and saved searches (their documents are found when compiling).
  const collections = (project.collections || []).filter((c) => Array.isArray(c.ids) || c.type === 'search');

  const [output, setOutput] = useState(pc.output || 'docx');
  const [scope, setScope] = useState(pc.scope || 'draft');

  const [picked, setPicked] = useState([]);
  const [custom, setCustom] = useState(false);
  const [mode, setMode] = useState('body');
  const rows = useMemo(()=>exportRows(project.tree),[project.tree]);
  const invalid = custom ? !picked.length : (scope==='selection' && !selectionIds.length);
  const [bookNotes, setBookNotes] = useState(pc.bookNotes !== false);
  const [layoutView, setLayoutView] = useState(false);
  const [previewKey, setPreviewKey] = useState(null);
  const [rootId, setRootId] = useState(pc.rootId || '');
  const [frontMatterId, setFront] = useState(pc.frontMatterId || '');
  const [backMatterId, setBack] = useState(pc.backMatterId || '');
  const [titlePage, setTitlePage] = useState(pc.titlePage ?? null);
  const [toc, setToc] = useState(pc.toc ?? null);
  const [labels, setLabels] = useState(pc.labels || []);
  const [statuses, setStatuses] = useState(pc.statuses || []);
  const [keywords, setKeywords] = useState(pc.keywords || []);
  const [filterInvert, setFilterInvert] = useState(Boolean(pc.filterInvert));
  // View filter of the Contents list (aplicația de referință §23.4.1, P1 #29): by item type and by label.
  const [contentFilter, setContentFilter] = useState(pc.contentFilter || 'all');
  const [contentLabel, setContentLabel] = useState(pc.contentLabel || '');
  // Front/back matter per output: {pdf: id | '-'}; missing = the general choice above.
  const [frontByOut, setFrontByOut] = useState(pc.frontMatterByOutput || {});
  const [backByOut, setBackByOut] = useState(pc.backMatterByOutput || {});
  const [tocSettings, setTocSettings] = useState(pc.tocSettings || {});
  const [openAfter, setOpenAfter] = useState(Boolean(pc.openAfter));
  const [frontRoman, setFrontRoman] = useState(pc.frontRoman ?? null);
  const [flow, setFlow] = useState(pc.flow || {});
  const [fonts, setFonts] = useState(Array.isArray(pc.fonts) ? pc.fonts : []);
  const [notice, setNotice] = useState('');
  const [epub, setEpub] = useState({ language: 'ro', ...(pc.epub || {}) });
  const [coverId, setCoverId] = useState(pc.coverId || '');
  const [tab, setTab] = useState('continut');
  const [editing, setEditing] = useState(false); // "Edit format…" sub-dialog
  // ADL §2: each sub-dialog drawn over this window is its own focus layer — Esc closes only the
  // top layer (engine cascade), then the Compile window itself, then back to the core function.
  useEffect(() => {
    if (!editing || !focusEngine) return undefined;
    return registerDialogSurface(focusEngine, 'dialog.compile.editing', {
      close: () => closeTopModal(document),
      fallback: () => setEditing(false),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing, focusEngine]);
  const [editLayout, setEditLayout] = useState(null); // section type whose layout detail is open
  const [fmtTab, setFmtTab] = useState('separatoare');
  const [assigning, setAssigning] = useState(false); // "Assign layouts…" sub-dialog
  useEffect(() => {
    if (!assigning || !focusEngine) return undefined;
    return registerDialogSurface(focusEngine, 'dialog.compile.assigning', {
      close: () => closeTopModal(document),
      fallback: () => setAssigning(false),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assigning, focusEngine]);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState('');
  const [previewHtml, setPreview] = useState(null);
  const previewBox = useRef(null);
  // Previzualizarea nu mai lățește dialogul: panou propriu, scroll propriu, zoom cu «potrivire».
  const [previewZoom, setPreviewZoom] = useState(0);
    const fitPreview = () => {
    if (previewZoom) return; // zoom manual: nu rescriem scala
    const box = previewBox.current?.querySelector('.cd-preview-scroll');
    const frame = box?.querySelector('iframe');
    if (!box || !frame) return;
    try {
      const doc = frame.contentDocument;
      const w = Math.max(doc?.documentElement?.scrollWidth || 0, doc?.body?.scrollWidth || 0);
      if (w > 0 && w > box.clientWidth) {
        frame.style.width = `${w}px`;
        frame.style.transform = `scale(${box.clientWidth / w})`;
        frame.style.transformOrigin = '0 0';
        frame.style.height = `${(box.clientHeight || box.clientWidth * 1.5) / (box.clientWidth / w)}px`;
      } else { frame.style.width = '100%'; frame.style.transform = ''; }
    } catch { /* sandbox: fără acces — rămâne 100% */ }
  };

  const folders = useMemo(() => folderOptions(project.tree), [project.tree]);
  const images = useMemo(() => imageItems(project.tree), [project.tree]);
  const labelNames = (project.labels || []).map((l) => (typeof l === 'string' ? l : l.name));
  const statusNames = (project.statuses || []).map((s) => (typeof s === 'string' ? s : s.name));
  const keywordNames = useMemo(() => listKeywords(project).map((k) => k.name), [project]);
  const draftFolders = folders.filter((f) => f.id !== (project.tree[1] && project.tree[1].id));

  useEffect(() => {
    if (scope === 'folder' && !rootId && project.tree[0]) setRootId(project.tree[0].id);
  }, [scope, rootId, project.tree]);

  // --- format editing -------------------------------------------------------------
  const saveGlobals = async (list) => {
    const saved = await api.saveGlobalFormats(list);
    setGlobals(Array.isArray(saved) ? saved : list);
  };
  const patchFormat = (fn) => {
    if (!editable) return;
    if (isGlobal) {
      saveGlobals(globals.map((f) => (f.id === formatId ? fn(clone(f)) : f))).catch(onError);
      return;
    }
    setFormats((list) => list.map((f) => (f.id === formatId ? fn(clone(f)) : f)));
  };
  // Copies the current format into the global list (or back into the project).
  const makeGlobal = async () => {
    if (!format || !api.saveGlobalFormats) return;
    try {
      const copy = clone(format);
      delete copy.builtin;
      copy.basedOn = format.basedOn || format.id;
      copy.id = newCustomId();
      copy.global = true;
      copy.name = await uiPrompt('Numele formatului global', format.name) || format.name;
      await saveGlobals([...globals, copy]);
      setFormatId(copy.id);
    } catch (e) {
      onError(e);
    }
  };
  const setIn = (path, value) =>
    patchFormat((f) => {
      let o = f;
      for (let i = 0; i < path.length - 1; i++) {
        if (o[path[i]] == null || typeof o[path[i]] !== 'object') o[path[i]] = {};
        o = o[path[i]];
      }
      o[path[path.length - 1]] = value;
      return f;
    });

  const duplicate = () => {
    if (!format) return;
    const copy = clone(format);
    delete copy.builtin;
    copy.basedOn = format.basedOn || format.id;
    copy.id = newCustomId();
    copy.name = tr('ui.compileDialog.x_copie', { name: format.name });
    setFormats((l) => [...l, copy]);
    setFormatId(copy.id);
  };
  const rename = async () => {
    if (!editable) return;
    const name = await uiPrompt('Numele formatului', format.name);
    if (name && name.trim()) setIn(['name'], name.trim());
  };
  // Format as a file (.scribcompile): export the selected one, import as a new project format.
  const exportFormat = async () => {
    if (!format) return;
    const text = exportFormatFile(format);
    try {
      if (api.exportCompileFormat) {
        const file = await api.exportCompileFormat(formatFileName(format), text);
        if (file) setNotice(file);
        return;
      }
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
      a.download = formatFileName(format);
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    } catch (e) {
      onError(e);
    }
  };
  const importFormat = async (file) => {
    if (!file) return;
    try {
      const f = importFormatFile(await file.text(), all.map((x) => x.name), newCustomId);
      setFormats((l) => [...l, f]);
      setFormatId(f.id);
      setNotice(tr('ui.compileDialog.p1.format_importat', { name: f.name }));
    } catch {
      onError(new Error(tr('ui.compileDialog.p1.fisier_invalid')));
    }
  };
  const addFont = async (file) => {
    if (!file) return;
    if (file.size > 8 * 1024 * 1024) {
      onError(new Error(tr('ui.compileDialog.p1.font_prea_mare')));
      return;
    }
    const buf = new Uint8Array(await file.arrayBuffer());
    let bin = '';
    for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
    const ext = (/\.([a-z0-9]+)$/i.exec(file.name) || [])[1] || 'ttf';
    const family = file.name.replace(/\.[^.]+$/, '').replace(/[-_](regular|bold|italic|book|roman)$/i, '').replace(/[-_]+/g, ' ').trim();
    setFonts((l) => [...l, { family: family || (format && format.typography && format.typography.fontFamily) || 'Font', ext: ext.toLowerCase(), name: file.name, data: btoa(bin) }]);
  };

  const remove = () => {
    if (!editable || !window.confirm(tr('ui.compileDialog.stergi_formatul_x', { name: format.name }))) return;
    if (isGlobal) saveGlobals(globals.filter((f) => f.id !== formatId)).catch(onError);
    else setFormats((l) => l.filter((f) => f.id !== formatId));
    setFormatId((PRESETS[0] || {}).id);
  };

  // --- settings / options ------------------------------------------------------------
  const settings = () => ({
    ...pc,
    formatId,
    formats,
    output,
    scope, bookNotes,
    rootId: scope === 'folder' ? rootId : '',
    frontMatterId,
    backMatterId,
    titlePage,
    toc,
    labels,
    statuses,
    keywords,
    filterInvert,
    contentFilter,
    contentLabel,
    frontMatterByOutput: frontByOut,
    backMatterByOutput: backByOut,
    tocSettings,
    openAfter,
    frontRoman,
    flow,
    fonts,
    epub,
    coverId,
    collectionId,
    trackChanges,
  });

  const persist = () => {
    const next = { ...project, compile: settings() };
    // An empty list stays absent on the project, so project.json keeps "feature off".
    if (projReps.length) next.replacements = projReps;
    else delete next.replacements;
    onProjectChange(next);
    return next;
  };

  const buildOptions = async (next) => {
    const styles = stylesOf(next);
    const opts = {
      output: output === 'print' ? 'pdf' : output,
      bookNotes, rootId: null, ids: null, collectionId: '', collectionIds: null,
      format: clone(format),
      formatId,
      frontMatterId: frontMatterId || null,
      backMatterId: backMatterId || null,
      labels,
      statuses,
      keywords,
      filterInvert,
      frontMatterByOutput: frontByOut,
      backMatterByOutput: backByOut,
      tocSettings,
      openAfter,
      flow,
      fonts,
      epub,
      styles,
      styleCss: styleCss(styles, 'body'),
      projectDir: dir, // <$img:Name> placeholders read images from the project's media
    };
    if (custom) {
      if (!picked.length) throw Error(labelFor('Bifează cel puțin un document.', 'Select a document.'));
      return { ...opts, ids:picked, includeChildren:false, selectionContent:mode,
        bookNotes:mode==='body', labels:[], statuses:[], keywords:[], filterInvert:false,
        frontMatterId:null, backMatterId:null, frontMatterByOutput:{}, backMatterByOutput:{},
        titlePage:false, toc:false, coverId:'', coverImage:null };
    }
    if (frontRoman !== null) opts.frontRoman = frontRoman;
    const col = collections.find((c) => c.id === collectionId);
    if (col && col.type === 'search') {
      // A saved search: its documents now (text read from disk), as an explicit id list.
      const docs = {};
      const ids = [];
      walk(next.tree, (n) => n.type !== 'file' && !n.root && ids.push(n.id));
      for (const id of ids) docs[id] = (await api.readDoc(dir, id)) || '';
      opts.collectionIds = collectionNodes(next, col, docs).map((n) => n.id);
    } else if (collectionId) opts.collectionId = collectionId;
    if (output === 'docx' && trackChanges) {
      opts.trackChanges = true;
      opts.trackAuthor = next.author || '';
    }
    if (titlePage !== null) opts.titlePage = titlePage;
    if (toc !== null) opts.toc = toc;
    if (scope === 'folder' && rootId) opts.rootId = rootId;
    if (scope === 'selection' && selectionIds.length) opts.ids = [...selectionIds];
    if (['epub','epubtts', 'pdf', 'docx'].includes(output) && coverId && api.readMedia) {
      const node = images.find((n) => n.id === coverId);
      if (node) opts.coverImage = await toBase64Image(await api.readMedia(dir, node.media.file));
    }
    return opts;
  };

  const run = async () => {
    setBusy(true);
    setDone('');
    try {
      const next = { ...project, compile:settings(), replacements:projReps };
      if (output === 'print') {
        if (!api.printPreview) throw new Error(tr('ui.compileDialog.previzualizarea_tiparirii_nu_este_disponibila'));
        await api.printPreview(dir, next, { ...(await buildOptions(next)), compiled: true });
        return;
      }
      const file = await api.exportCompiled(dir, next, output, await buildOptions(next));
      if (file) {
        if (!custom) persist();
        setDone(file);
      }
    } catch (e) {
      onError(e);
    } finally {
      setBusy(false);
    }
  };

  // Bind the proof to the options visible when it was requested. Show no stale rows after edits.
  const proofKey = JSON.stringify([project, selectionIds, settings(), format, projReps, custom, picked, mode]);
  useEffect(()=>{setDone('');}, [output, picked, mode, scope, frontByOut, backByOut, bookNotes]);
  const preview = previewKey === proofKey ? previewHtml : null;
  const [proofResult, setProofResult] = useState(null);
  const showProof = async () => {
    setPreview(null);
    setBusy(true);
    try {
      const current = { ...project, compile: settings(), replacements: projReps };
      const opts = await buildOptions(current);
      setProofResult({ key: proofKey, data: await api.compileTitleProof(dir, current, output, opts) });
    } catch (e) {
      onError(e);
    } finally {
      setBusy(false);
    }
  };
  const proof = proofResult?.key === proofKey ? proofResult.data : null;

  const showPreview = async () => {
    setProofResult(null);
    setPreview(null);
    setPreviewKey(proofKey);
    setBusy(true);
    try {
      const current = { ...project, compile: settings(), replacements: projReps };
      const opts = await buildOptions(current);
      if (api.previewCompiled) {
        setPreview(await api.previewCompiled(dir, current, opts));
      } else {
        // Simple fallback when the main process has no preview handler.
        const parts = [];
        const visit = async (nodes) => {
          for (const n of nodes || []) {
            if (n.includeInCompile === false || n.type === 'file') continue;
            if (n.type === 'folder') parts.push(`<h2>${n.title.replace(/</g, '&lt;')}</h2>`);
            parts.push((await api.readDoc(dir, n.id)) || '');
            await visit(n.children);
          }
        };
        await visit(project.tree[0].children);
        setPreview(tr('ui.compileDialog.doctype_html_meta_charset_utf', { styleCss: opts.styleCss, v1: parts.join('') }));
      }
    } catch (e) {
      onError(e);
    } finally {
      setBusy(false);
    }
  };

  // --- section types --------------------------------------------------------------------
  const typeTitles = useMemo(() => {
    const set = new Set((project.sectionTypes || []).map((t) => t.title));
    Object.keys((format && format.layouts) || {}).forEach((k) => !k.startsWith('@') && set.add(k));
    return [...set];
  }, [project.sectionTypes, format]);
  const layoutOf = (t) => ({ ...LAYOUT_DEFAULTS, ...((format && format.layouts && format.layouts[t]) || {}) });
  const setLayout = (t, key, value) => setIn(['layouts', t], { ...layoutOf(t), [key]: value });

  if (!format) return null;
  const outKey = output === 'print' ? 'pdf' : output;
  const effectiveFolder = (map, base) => {
    const id = map[outKey] || base;
    if (!id || id === '-') return null;
    let folder;
    walk(project.tree, n => { if (n.id === id) folder = n; });
    return folder;
  };
  const front = effectiveFolder(frontByOut, frontMatterId);
  const back = effectiveFolder(backByOut, backMatterId);
  const extras = [front, back].filter(Boolean);
  const manuscriptOnly = () => {
    setCustom(false);
    setScope('draft');
    setFrontByOut(m => ({...m, [outKey]: '-'}));
    setBackByOut(m => ({...m, [outKey]: '-'}));
    setTitlePage(false);
    setToc(false);
    setCoverId('');
    setBookNotes(false);
    setLabels([]); setStatuses([]); setKeywords([]); setFilterInvert(false); setCollectionId('');
    setLayoutView(false); setTab('continut');
    setPreview(null); setProofResult(null);
  };
  const outputLabel = (OUTPUTS().find(([id]) => id === outKey) || [])[1] || outKey;
  const tocBase = { title: 'Cuprins', depth: 2, leaders: true, pageNumbers: true, ...(format.tocSettings || {}), ...tocSettings };
  const tocCfg = { ...tocBase, depth: Math.max(1, Math.min(3, Number(tocBase.depth) || 2)) };
  const flowCfg = { widows: 2, orphans: 2, keepWithNext: true, ...(format.flow || {}), ...flow };
  const xf = format.transforms || {};
  const ty = format.typography || {};
  const page = format.page;
  const sep = format.separators || {};
  const projStyles = stylesOf(project);
  const ovr = format.styleOverrides || {};
  const setOverride = (st, patch) => setIn(['styleOverrides', st.id], { ...(ovr[st.id] || ovr[st.name] || {}), ...patch });
  const reps = format.replacements || [];

  const toggleIn = (list, setList, v) => setList(list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  const num = (path, def = 0) => (e) => setIn(path, e.target.value === '' ? def : Number(e.target.value));

  const sepEditor = (key, label) => {
    const s = sep[key] || { kind: 'none', text: '' };
    return (
      <div className="row">
        <label>
          {label}
          <select value={s.kind} onChange={(e) => setIn(['separators', key], { ...s, kind: e.target.value })}>
            <option value="text">{tr('ui.compileDialog.lit.text')}</option>
            <option value="decorative">{tr('ui.compileDialog.p23.decorativ')}</option>
            <option value="page">{tr('ui.compileDialog.pagina_noua')}</option>
            <option value="space">{tr('ui.compileDialog.rand_gol')}</option>
            <option value="none">{tr('ui.compileDialog.nimic')}</option>
          </select>
        </label>
        {s.kind === 'text' && (
          <label>
            Text
            <input value={s.text || ''} onChange={(e) => setIn(['separators', key], { ...s, text: e.target.value })} />
          </label>
        )}
        {s.kind === 'decorative' && (
          <label>
            {tr('ui.compileDialog.p23.simbol')}
            <select value={s.symbol || 'stars'} onChange={(e) => setIn(['separators', key], { ...s, symbol: e.target.value })}>
              {SEP_DECOR.map(([k, sym]) => (
                <option key={k} value={k}>{sym}</option>
              ))}
            </select>
          </label>
        )}
      </div>
    );
  };

  const hfEditor = (key, label) => (
    <div className="row">
      <span className="cd-hf-label">{label}</span>
      {['left', 'center', 'right'].map((pos) => (
        <input
          key={pos}
          aria-label={`${label} ${pos === 'left' ? tr('ui.compileDialog.stanga') : pos === 'center' ? 'centru' : 'dreapta'}`}
          placeholder={pos === 'left' ? tr('ui.compileDialog.stanga') : pos === 'center' ? 'centru' : 'dreapta'}
          value={(page && page[key] && page[key][pos]) || ''}
          onChange={(e) => setIn(['page', key, pos], e.target.value)}
        />
      ))}
    </div>
  );

  // --- binder items for the Contents tab --------------------------------------------
  function flattenMatter(nodes, blocked=false) {
    return (nodes || []).filter(n=>n.type!=='file' && n.root!=='trash' && n.id!==project.templateFolder)
      .flatMap(node=>[{node,blocked}, ...flattenMatter(node.children,blocked || node.includeInCompile===false)]);
  }
  const contentRoots = () => {
    if (scope === 'folder' && rootId) {
      let found = null;
      walk(project.tree, (n) => {
        if (n.id === rootId) found = n;
      });
      return found ? [found] : [];
    }
    return (project.tree[0] && project.tree[0].children) || [];
  };
  const contentItems = [];
  // View filter (P1 #29): by type (toate / doar text / text+foldere) and by label. The rows
  // hidden here are only hidden from the list — the compile itself follows the Include checkbox.
  const typeAllowed = (n) =>
    contentFilter === 'all' ||
    (contentFilter === 'text' ? n.type === 'text' : n.type === 'text' || n.type === 'folder');
  // In the default scope (whole manuscript) the compile skips an excluded folder together with
  // all its children (buildDocument); the list shows that cascade. An explicit scope (folder or
  // selection) compiles exactly what it was given, so nothing is dimmed there.
  const collectRows = (nodes, depth, parentExcluded) => {
    for (const n of nodes || []) {
      const own = n.includeInCompile !== false;
      const belowExcluded = scope === 'draft' && (parentExcluded || !own);
      if (
        (scope !== 'selection' || selectionIds.includes(n.id)) &&
        typeAllowed(n) &&
        (!contentLabel || (n.label || 'Fără') === contentLabel)
      ) {
        contentItems.push({ n, depth, cascade: scope === 'draft' && parentExcluded });
      }
      collectRows(n.children, depth + 1, belowExcluded);
    }
  };
  collectRows(contentRoots(), 0, false);
  // A field of one binder item, changed from the Contents list (undefined removes it).
  const setNodeField = (id, patch) => {
    const apply = (n) => {
      const out = { ...n, ...patch };
      for (const k of Object.keys(patch)) if (patch[k] === undefined) delete out[k];
      return out;
    };
    const mapTree = (nodes) => (nodes || []).map((n) => (n.id === id ? apply(n) : n.children ? { ...n, children: mapTree(n.children) } : n));
    onProjectChange({ ...project, tree: mapTree(project.tree), compile: settings() });
  };
  const setIncluded = (id, on) => setNodeField(id, { includeInCompile: on });
  // Section types: the project's own (stored by id) plus the format's layouts (stored by title).
  const sectionTypeOptions = (() => {
    const out = (project.sectionTypes || []).map((t) => ({ value: t.id || t.title, label: t.title }));
    for (const k of Object.keys((format && format.layouts) || {})) if (!k.startsWith('@') && !out.some((o) => o.label === k)) out.push({ value: k, label: k });
    return out;
  })();
  const sectionTypeValue = (n) => {
    if (!n.sectionType) return '';
    const hit = sectionTypeOptions.find((o) => o.value === n.sectionType || o.label === n.sectionType);
    return hit ? hit.value : '';
  };
  const layoutSummary = (l) =>
    [l.showTitle ? tr('ui.compileDialog.arata_titlul') : null, l.showText ? tr('ui.compileDialog.arata_textul') : null, l.pageBreakBefore ? tr('ui.compileDialog.pagina_noua') : null]
      .filter(Boolean)
      .join(' · ') || tr('ui.compileDialog.nimic');

  // A dialog drawn on top of the Compile window; Esc / its backdrop close only this layer.
  const subDialog = (label, onDone, children, cls = '') => (
    <div
      className="modal-backdrop cd-sub-backdrop"
      onClick={(e) => {
        e.stopPropagation();
        onDone();
      }}
    >
      <div className={`modal wide cd-sub ${cls}`} role="dialog" aria-label={label} onClick={(e) => e.stopPropagation()}>
        <h3>{label}</h3>
        {children}
        <div className="actions">
          <button type="button" className="primary" onClick={onDone}>{tr('btn.close')}</button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className={`modal wide compile-dialog long-text-window`} data-view={preview !== null ? 'preview' : proof ? 'proof' : layoutView ? 'layouts' : custom ? 'picker' : 'contents'} role="dialog" aria-label={tr('ui.compileDialog.compileaza')} onClick={(e) => e.stopPropagation()}>
        <style>{CSS}</style>
        <h2>{labelFor('Compilează cartea într-un singur fișier', 'Compile book to one file')}</h2>
        <div className="cd-top">
          <label className="cd-compile-for">
            <span>{tr('ui.compileDialog.compileaza_pentru')}</span>
            <select value={output} disabled={busy} onChange={(e) => { setOutput(e.target.value); setPreview(null); setProofResult(null); }}>
              {OUTPUTS().map(([id, label]) => (
                <option key={id} value={id}>{label}</option>
              ))}
            </select>
          </label>
          <button type="button" className="cd-choose" aria-pressed={custom && !layoutView && !proof && preview===null} disabled={busy} onClick={()=>{
            setCustom(true); setLayoutView(false); setPreview(null); setProofResult(null);
          }}>{labelFor('Aleg dosare și documente','Choose folders and documents')}</button>
          <button type="button" className="cd-only" disabled={busy} onClick={manuscriptOnly}>{labelFor('Doar manuscrisul', 'Manuscript only')}</button>
          <button type="button" onClick={()=>{setCustom(false);setLayoutView(false);setProofResult(null);setPreview(null);}} aria-pressed={!custom && !layoutView && !proof && preview === null}>{labelFor('Conținut și opțiuni','Contents and options')}</button>
          <button type="button" onClick={()=>{setLayoutView(true);setProofResult(null);setPreview(null);}} aria-pressed={layoutView && !proof && preview === null}>{labelFor('Aspect','Layout')} · {builtinName('format',format)}</button>
        </div>
        <div className="cd-summary" role="status">
          {output === 'daisy' && <span>{labelFor('Text și navigare pentru cititor DAISY. Dezarhivează și deschide book.opf. Imaginile sunt înlocuite prin descrieri, dacă există.', 'Text and navigation for DAISY readers. Extract and open book.opf. Images use alternative text where available.')}</span>}
          {['epub','epubtts'].includes(output) && <span>{labelFor('Vocea și evidențierea depind de cititorul TTS.', 'Voice and highlighting depend on the TTS reader.')}</span>}
          {custom ? <><strong>{outputLabel} · {picked.length} {picked.length===1 ? labelFor('element bifat','selected item') : labelFor('elemente bifate','selected items')}</strong>
            <span>{({body:labelFor('Text și note de subsol','Text with footnotes'),text:labelFor('Text fără note de subsol','Text without footnotes'),footnotes:labelFor('Doar note de subsol și de final','Footnotes and endnotes only'),inspector:labelFor('Doar note din Inspector','Inspector notes only')})[mode]}</span>
            <span>{invalid ? labelFor('Bifează cel puțin un document.','Select a document.') : labelFor('Fără pagini adăugate automat','No automatic extra pages')}</span></> : <>
          <strong>{outputLabel} · {scope === 'draft' ? labelFor('Manuscris · documentele bifate','Manuscript · checked documents') : scope === 'folder' ? draftFolders.find(f=>f.id===rootId)?.title : labelFor('Selecție','Selection') + ' ('+selectionIds.length+')'}</strong>
          {(labels.length || statuses.length || keywords.length || collectionId) ? <b>{labelFor('Filtre active','Filters active')}</b> : null}
          <span>{labelFor('Început','Front')} · {front?.title || tr('ui.app.fara')}</span>
          <span>{labelFor('Final','Back')} · {back?.title || tr('ui.app.fara')}</span>
          <span>{bookNotes ? labelFor('Cu note de subsol sau de final','With footnotes or endnotes') : labelFor('Fără note de subsol sau de final','Without footnotes or endnotes')}</span>
          {(titlePage ?? format.titlePage) && <span>{labelFor('Pagină de titlu','Title page')}</span>}
          {(toc ?? format.toc) && <span>{labelFor('Cuprins generat','Generated contents')}</span>}
          {coverId && ['epub','epubtts','docx','pdf'].includes(output) && <span>{labelFor('Copertă','Cover')}</span>}
          </>}
        </div>
        <div className="cd-body">
          <ExportPicker rows={rows} picked={picked} setPicked={setPicked} mode={mode} setMode={setMode} selection={selectionIds} l={labelFor}/>
          <aside className="cd-formats">
            <h3>{tr('ui.compileDialog.formate')}</h3>
            <ul>
              {all.map((f) => (
                <li key={f.id}>
                  <button
                    type="button"
                    className={f.id === formatId ? 'active' : ''}
                    onClick={() => setFormatId(f.id)}
                    onDoubleClick={() => {
                      setFormatId(f.id);
                      setEditing(true);
                    }}
                  >
                    {builtinName('format', f)}
                    {!f.builtin && <span className="cd-format-tag">{f.global && !formats.some((x) => x.id === f.id) ? tr('ui.compileDialog.tag_global') : tr('ui.compileDialog.tag_proiect')}</span>}
                  </button>
                </li>
              ))}
            </ul>
            <div className="cd-format-actions">
              <button type="button" onClick={() => setEditing(true)}>{tr('ui.compileDialog.editeaza_formatul')}</button>
              <button type="button" onClick={duplicate}>{tr('cmd.duplicate')}</button>
              <button type="button" onClick={rename} disabled={!editable}>{tr('set.binderDbl.rename')}</button>
              <button type="button" onClick={remove} disabled={!editable}>{tr('btn.delete')}</button>
              {api.saveGlobalFormats && (
                <button type="button" onClick={makeGlobal} title={tr('ui.compileDialog.salveaza_o_copie_disponibila_in')}>
                  {tr('ui.compileDialog.salveaza_global')}
                </button>
              )}
            </div>
            <div className="cd-format-actions">
              <button type="button" onClick={exportFormat}>{tr('ui.compileDialog.p1.exporta_format')}</button>
              <label className="cd-file-btn">
                {tr('ui.compileDialog.p1.importa_format')}
                <input
                  type="file"
                  accept={`.${FORMAT_FILE_EXT},.json`}
                  onChange={(e) => {
                    importFormat(e.target.files && e.target.files[0]);
                    e.target.value = '';
                  }}
                />
              </label>
            </div>
            {format.preferredOutput && <p className="muted small">{tr('ui.compileDialog.p1.gandit_pentru', { out: (OUTPUTS().find(([id]) => id === format.preferredOutput) || [])[1] || format.preferredOutput })}</p>}
            {notice && <p className="ok small">{notice}</p>}
            {isGlobal && <p className="muted small">{tr('ui.compileDialog.format_global_modificarile_se_salveaza')}</p>}
            {!editable && <p className="muted small">{tr('ui.compileDialog.formatele_predefinite_nu_se_modifica')}</p>}
          </aside>

          <section className="cd-layouts" aria-label={tr('ui.compileDialog.asezari_sectiuni')}>
            <h3>{tr('ui.compileDialog.asezari_sectiuni')}</h3>
            <ul className="cd-layout-cards">
              {typeTitles.map((t) => {
                const l = layoutOf(t);
                return (
                  <li key={t} className="cd-layout-card">
                    <button type="button" className="cd-layout-cardbtn" disabled={!editable} onClick={() => setEditLayout(t)} aria-label={`${tr('ui.compileDialog.p23.editeazaAsezarea')}: ${t}`}>
                      <div className={`cd-layout-thumb${l.pageBreakBefore ? ' pb' : ''}`} aria-hidden="true" style={{ textAlign: l.titleAlign || 'center' }}>
                        {l.showTitle && (
                          <span className={`cd-thumb-title ${l.titleCase}`}>
                            {(l.titlePrefix || '').replace(/\n/g, ' ')}
                            {t}
                            {(l.titleSuffix || '').replace(/\n/g, ' ')}
                          </span>
                        )}
                        {l.showText && <span className="cd-thumb-lines" />}
                      </div>
                      <div className="cd-layout-name">{t}</div>
                      <div className="muted small">{layoutSummary(l)}</div>
                    </button>
                  </li>
                );
              })}
            </ul>
            <button type="button" onClick={() => setAssigning(true)}>{tr('ui.compileDialog.atribuie_asezari')}</button>
            {editLayout && (() => {
              const t = editLayout; const l = layoutOf(t);
              return (
                <div className="cd-layout-detail" role="group" aria-label={`${tr('ui.compileDialog.p23.editeazaAsezarea')}: ${t}`}>
                  <div className="row cd-layout-detail-head">
                    <strong>{t}</strong>
                    <button type="button" onClick={() => setEditLayout(null)}>{tr('btn.close')}</button>
                  </div>
                  <fieldset disabled={!editable}>
                    <legend>{tr('ui.compileDialog.p23.titluTipografie')}</legend>
                    <label>{tr('ui.formatBar.font')}<input value={l.titleFont || ''} placeholder={tr('ui.compileDialog.p23.implicit')} onChange={(e) => setLayout(t, 'titleFont', e.target.value)} /></label>
                    <label>{tr('ui.compileDialog.marime_pt')}<input type="number" min="0" max="72" style={{ width: '4.5em' }} value={l.titleSizePt || 0} onChange={(e) => setLayout(t, 'titleSizePt', Math.max(0, Number(e.target.value) || 0))} /></label>
                    <label>{tr('ui.formatBar.bold')}
                      <select value={l.titleBold === true ? 'bold' : l.titleBold === false ? 'normal' : ''} onChange={(e) => setLayout(t, 'titleBold', e.target.value === '' ? null : e.target.value === 'bold')}>
                        <option value="">{tr('ui.compileDialog.p23.implicit')}</option>
                        <option value="bold">{tr('ui.formatBar.bold')}</option>
                        <option value="normal">{tr('ui.compileDialog.p23.fiMostenit')}</option>
                      </select>
                    </label>
                    <label className="check"><input type="checkbox" checked={Boolean(l.titleItalic)} onChange={(e) => setLayout(t, 'titleItalic', e.target.checked)} /> {tr('ui.formatBar.italic')}</label>
                  </fieldset>
                  <fieldset disabled={!editable}>
                    <legend>{tr('ui.compileDialog.p23.prefixTipografie')}</legend>
                    <label>{tr('ui.compileDialog.p23.caz')}
                      <select value={l.prefixCase || 'normal'} onChange={(e) => setLayout(t, 'prefixCase', e.target.value)}>
                        <option value="normal">{tr('ui.compileDialog.p23.fiMostenit')}</option>
                        <option value="upper">{tr('ui.compileDialog.p23.majuscule')}</option>
                        <option value="smallcaps">{tr('ui.compileDialog.majuscule_mici')}</option>
                      </select>
                    </label>
                    <label>{tr('ui.compileDialog.p23.aliniere')}
                      <select value={l.prefixAlign || ''} onChange={(e) => setLayout(t, 'prefixAlign', e.target.value)}>
                        <option value="">{tr('ui.compileDialog.p23.caTitlul')}</option>
                        <option value="left">{tr('ui.compileDialog.stanga_2')}</option>
                        <option value="center">{tr('ui.compileDialog.centru')}</option>
                        <option value="right">{tr('ui.compileDialog.dreapta')}</option>
                      </select>
                    </label>
                  </fieldset>
                  <fieldset disabled={!editable}>
                    <legend>{tr('ui.compileDialog.pagina')}</legend>
                    <label className="check"><input type="checkbox" checked={Boolean(l.startRecto)} onChange={(e) => setLayout(t, 'startRecto', e.target.checked)} /> {tr('ui.compileDialog.p23.startRecto')}</label>
                    <label className="check"><input type="checkbox" checked={Boolean(l.pageBreakAfter)} onChange={(e) => setLayout(t, 'pageBreakAfter', e.target.checked)} /> {tr('ui.compileDialog.p23.pageBreakAfter')}</label>
                  </fieldset>
                  <fieldset disabled={!editable}>
                    <legend>{tr('ui.compileDialog.p23.metaInclude')}</legend>
                    {['label', 'status', 'keywords'].map((mk) => (
                      <label key={mk} className="check">
                        <input type="checkbox" checked={Array.isArray(l.meta) && l.meta.includes(mk)} onChange={(e) => {
                          const cur = Array.isArray(l.meta) ? l.meta : [];
                          setLayout(t, 'meta', e.target.checked ? [...cur, mk] : cur.filter((x) => x !== mk));
                        }} /> {tr(`ui.compileDialog.p23.meta_${mk}`)}
                      </label>
                    ))}
                  </fieldset>
                </div>
              );
            })()}
          </section>

          <section className="cd-main">
            <nav className="cd-tabs cd-icon-tabs" role="tablist" onKeyDown={tabKeys(TABS().map(([id]) => id), tab, setTab)}>
              {TABS().map(([id, label, icon]) => (
                <button key={id} type="button" role="tab" aria-selected={tab === id} tabIndex={tab === id ? 0 : -1} className={tab === id ? 'active' : ''} onClick={() => setTab(id)}>
                  <span className="cd-tab-icon" aria-hidden="true"><Icon name={icon} size={18} /></span>
                  <span>{label}</span>
                </button>
              ))}
            </nav>

            <div className="cd-panel">
              {tab === 'continut' && (
                <div>
                  <fieldset>
                    <legend>{tr('ui.compileDialog.ce_se_compileaza')}</legend>
                    <label className="check">
                      <input type="radio" checked={scope === 'draft'} onChange={() => setScope('draft')} /> {tr('ui.compileDialog.tot_manuscrisul')}{project.tree[0].title}”)
                    </label>
                    <label className="check">
                      <input type="radio" checked={scope === 'folder'} onChange={() => setScope('folder')} /> {tr('ui.compileDialog.un_dosar')}
                    </label>
                    {scope === 'folder' && (
                      <select value={rootId} onChange={(e) => setRootId(e.target.value)} aria-label={tr('ui.compileDialog.dosar')}>
                        {draftFolders.map((f) => (
                          <option key={f.id} value={f.id}>{f.title}</option>
                        ))}
                      </select>
                    )}
                    <label className="check">
                      <input type="radio" checked={scope === 'selection'} disabled={!selectionIds.length} onChange={() => setScope('selection')} /> {tr('ui.compileDialog.selectia_n', { n: selectionIds.length })}
                    </label>
                  </fieldset>
                  <label className="check"><input type="checkbox" checked={bookNotes} onChange={e=>setBookNotes(e.target.checked)} />{labelFor('Include notele de subsol și de final din text','Include footnotes and endnotes in the text')}</label>
                  <p className="small">{labelFor('Notele de lucru din Inspector rămân în proiect. „Doar manuscrisul” păstrează imaginile din text și documentele bifate.','Inspector notes stay in the project. Manuscript only keeps inline images and checked documents.')}</p>
                  {extras.map((folder,index) => <fieldset key={index}>
                    <legend>{folder.title}</legend>
                    {flattenMatter(folder.children).map(({node,blocked})=><label key={node.id} className="check">
                      <input type="checkbox" disabled={blocked} checked={!blocked && node.includeInCompile!==false} onChange={e=>setNodeField(node.id,{includeInCompile:e.target.checked})}/>{node.title}
                    </label>)}
                  </fieldset>)}
                  <details className="cd-document-list">
                  <summary>{labelFor('Documente și secțiuni','Documents and sections')} · {contentItems.length} {labelFor('afișate după filtrare','shown by filter')}</summary>
                  <p className="muted small">{tr('ui.compileDialog.p1.continut_coloane')}</p>
                  <div className="cd-content-filter">
                    <span className="muted small">{tr('ui.compileDialog.p29.arata')}</span>
                    <div className="seg" role="group" aria-label={tr('ui.compileDialog.p29.arata')}>
                      {[
                        ['all', tr('ui.compileDialog.p29.toate')],
                        ['text', tr('ui.compileDialog.p29.doar_text')],
                        ['text-folders', tr('ui.compileDialog.p29.text_foldere')],
                      ].map(([v, l]) => (
                        <button key={v} type="button" className={contentFilter === v ? 'on' : ''} aria-pressed={contentFilter === v} onClick={() => setContentFilter(v)}>
                          {l}
                        </button>
                      ))}
                    </div>
                    <select value={contentLabel} onChange={(e) => setContentLabel(e.target.value)} aria-label={tr('ui.compileDialog.p29.eticheta')}>
                      <option value="">{tr('ui.compileDialog.p29.toate_etichetele')}</option>
                      {labelNames.map((l) => (
                        <option key={l} value={l}>{l}</option>
                      ))}
                    </select>
                  </div>
                  <table className="cd-table cd-contents" aria-label={tr('ui.compileDialog.elemente_incluse')}>
                    <thead>
                      <tr>
                        <th>{tr('ui.compileDialog.p1.include')}</th>
                        <th>{tr('ui.compileDialog.p1.document')}</th>
                        <th>{tr('ui.compileDialog.p1.pagina_noua_rand')}</th>
                        <th>{tr('ui.compileDialog.p1.tip_sectiune_rand')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {contentItems.map(({ n, depth, cascade }) => (
                        <tr key={n.id} className={n.includeInCompile === false || cascade ? 'cd-excluded' : ''}>
                          <td>
                            <input
                              type="checkbox"
                              aria-label={`${tr('ui.compileDialog.p1.include')}: ${n.title}`}
                              title={cascade ? tr('ui.compileDialog.p29.dosar_exclus') : undefined}
                              checked={!cascade && n.includeInCompile !== false}
                              disabled={cascade}
                              onChange={(e) => setIncluded(n.id, e.target.checked)}
                            />
                          </td>
                          <td style={{ paddingLeft: `${0.3 + depth * 1.1}em` }}>
                            <span className="cd-item-icon" aria-hidden="true"><Icon name={n.type === 'folder' ? 'folderLine' : 'docLine'} size={13} /></span> {n.title}
                          </td>
                          <td>
                            <select
                              aria-label={`${tr('ui.compileDialog.p1.pagina_noua_rand')}: ${n.title}`}
                              value={typeof n.compilePageBreak === 'boolean' ? String(n.compilePageBreak) : ''}
                              onChange={(e) => setNodeField(n.id, { compilePageBreak: e.target.value === '' ? undefined : e.target.value === 'true' })}
                            >
                              <option value="">{tr('ui.compileDialog.p1.dupa_asezare')}</option>
                              <option value="true">{tr('ui.compileDialog.p1.da')}</option>
                              <option value="false">{tr('ui.compileDialog.p1.nu')}</option>
                            </select>
                          </td>
                          <td>
                            <select aria-label={`${tr('ui.compileDialog.p1.tip_sectiune_rand')}: ${n.title}`} value={sectionTypeValue(n)} onChange={(e) => setNodeField(n.id, { sectionType: e.target.value || undefined })}>
                              <option value="">{tr('ui.compileDialog.p1.tip_implicit')}</option>
                              {sectionTypeOptions.map((t) => (
                                <option key={t.value} value={t.value}>{t.label}</option>
                              ))}
                            </select>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  </details>
                </div>
              )}

              {tab === 'optiuni' && (
                <div>
                  <details><summary>{labelFor('Valori implicite pentru toate formatele','Defaults for all formats')}</summary><div className="row">
                    <label>
                      {tr('ui.compileDialog.materie_de_inceput_front_matter')}
                      <select value={frontMatterId} onChange={(e) => setFront(e.target.value)}>
                        <option value="">{tr('ui.app.fara')}</option>
                        {folders.map((f) => (
                          <option key={f.id} value={f.id}>{f.title}</option>
                        ))}
                      </select>
                    </label>
                    <label>
                      {tr('ui.compileDialog.p1.materie_de_final')}
                      <select value={backMatterId} onChange={(e) => setBack(e.target.value)}>
                        <option value="">{tr('ui.app.fara')}</option>
                        {folders.map((f) => (
                          <option key={f.id} value={f.id}>{f.title}</option>
                        ))}
                      </select>
                    </label>
                  </div></details>
                  {(
                    <div className="row cd-per-output">
                      {[
                        [tr('ui.compileDialog.materie_de_inceput_front_matter'), frontByOut, setFrontByOut],
                        [tr('ui.compileDialog.p1.materie_de_final'), backByOut, setBackByOut],
                      ].map(([label, map, setMap]) => (
                        <label key={label}>
                          {label} · {tr('ui.compileDialog.p1.doar_pentru_x', { out: outputLabel })}
                          <select
                            value={map[outKey] || ''}
                            onChange={(e) => {
                              const next = { ...map };
                              if (e.target.value) next[outKey] = e.target.value;
                              else delete next[outKey];
                              setMap(next);
                            }}
                          >
                            <option value="">{labelFor('Implicit','Default')} · {folders.find(f=>f.id===(map===frontByOut?frontMatterId:backMatterId))?.title || tr('ui.app.fara')}</option>
                            <option value="-">{tr('ui.compileDialog.p1.niciuna')}</option>
                            {folders.map((f) => (
                              <option key={f.id} value={f.id}>{f.title}</option>
                            ))}
                          </select>
                        </label>
                      ))}
                    </div>
                  )}
                  <label className="check">
                    <input type="checkbox" checked={titlePage ?? Boolean(format.titlePage)} onChange={(e) => setTitlePage(e.target.checked)} /> {tr('ui.compileDialog.pagina_de_titlu_automata_titlu')}
                  </label>
                  {(output === 'pdf' || output === 'docx') && images.length > 0 && (
                    <label>
                      {tr('ui.compileDialog.coperta_prima_pagina')}
                      <select value={coverId} onChange={(e) => setCoverId(e.target.value)}>
                        <option value="">{tr('ui.compileDialog.fara_coperta')}</option>
                        {images.map((n) => (
                          <option key={n.id} value={n.id}>{n.title}</option>
                        ))}
                      </select>
                    </label>
                  )}
                  <label className="check">
                    <input type="checkbox" checked={toc ?? Boolean(format.toc)} onChange={(e) => setToc(e.target.checked)} /> {tr('ui.compileDialog.cuprins')}
                    {['epub','epubtts'].includes(output) && <span className="muted"> {tr('ui.compileDialog.in_epub_cuprinsul_de_navigare')}</span>}
                  </label>
                  {(toc ?? Boolean(format.toc)) && (
                    <div className="row cd-toc">
                      <label>
                        {tr('ui.compileDialog.p1.cuprins_titlu')}
                        <input value={tocCfg.title} onChange={(e) => setTocSettings({ ...tocSettings, title: e.target.value })} />
                      </label>
                      <label>
                        {tr('ui.compileDialog.p1.cuprins_adancime')}
                        <select value={tocCfg.depth} onChange={(e) => setTocSettings({ ...tocSettings, depth: Number(e.target.value) })}>
                          {[1, 2, 3].map((d) => (
                            <option key={d} value={d}>{d}</option>
                          ))}
                        </select>
                      </label>
                      <label className="check">
                        <input type="checkbox" checked={tocCfg.pageNumbers} onChange={(e) => setTocSettings({ ...tocSettings, pageNumbers: e.target.checked })} /> {tr('ui.compileDialog.p1.cuprins_pagini')}
                      </label>
                      <label className="check">
                        <input type="checkbox" checked={tocCfg.leaders} disabled={!tocCfg.pageNumbers} onChange={(e) => setTocSettings({ ...tocSettings, leaders: e.target.checked })} /> {tr('ui.compileDialog.p1.cuprins_puncte')}
                      </label>
                    </div>
                  )}
                  {['pdf', 'print', 'docx'].includes(output) && format.page && (
                    <fieldset className="cd-pages">
                      <legend>{tr('ui.compileDialog.p1.pagini_pdf')}</legend>
                      <label className="check">
                        <input type="checkbox" checked={frontRoman ?? Boolean(format.page.frontRoman)} onChange={(e) => setFrontRoman(e.target.checked)} /> {tr('ui.compileDialog.p1.cifre_romane')}
                      </label>
                      <div className="row">
                        <label>
                          {tr('ui.compileDialog.p1.vaduve')}
                          <input type="number" min="1" max="9" value={flowCfg.widows} onChange={(e) => setFlow({ ...flow, widows: Number(e.target.value) || 1 })} />
                        </label>
                        <label>
                          {tr('ui.compileDialog.p1.orfane')}
                          <input type="number" min="1" max="9" value={flowCfg.orphans} onChange={(e) => setFlow({ ...flow, orphans: Number(e.target.value) || 1 })} />
                        </label>
                      </div>
                      <label className="check">
                        <input type="checkbox" checked={flowCfg.keepWithNext} onChange={(e) => setFlow({ ...flow, keepWithNext: e.target.checked })} /> {tr('ui.compileDialog.p1.titlu_cu_textul')}
                      </label>
                    </fieldset>
                  )}
                  {['pdf', 'print', 'docx', 'epub', 'epubtts', 'html'].includes(output) && (
                    <fieldset className="cd-fonts">
                      <legend>{tr('ui.compileDialog.p1.fonturi')}</legend>
                      <p className="muted small">{tr('ui.compileDialog.p1.fonturi_nota')}</p>
                      <ul className="cd-font-list">
                        {fonts.map((f, i) => (
                          <li key={`${f.name}-${i}`}>
                            <input aria-label={tr('ui.compileDialog.p1.font_familie')} value={f.family} onChange={(e) => setFonts(fonts.map((x, j) => (j === i ? { ...x, family: e.target.value } : x)))} />
                            <span className="muted small"> {f.name}</span>
                            <button type="button" onClick={() => setFonts(fonts.filter((_, j) => j !== i))}>{tr('ui.compileDialog.p1.elimina')}</button>
                          </li>
                        ))}
                      </ul>
                      <label className="cd-file-btn">
                        {tr('ui.compileDialog.p1.adauga_font')}
                        <input
                          type="file"
                          accept=".ttf,.otf,.woff,.woff2"
                          onChange={(e) => {
                            addFont(e.target.files && e.target.files[0]).catch(onError);
                            e.target.value = '';
                          }}
                        />
                      </label>
                    </fieldset>
                  )}
                  {output !== 'print' && api.exportCompiled && (
                    <label className="check">
                      <input type="checkbox" checked={openAfter} onChange={(e) => setOpenAfter(e.target.checked)} /> {tr('ui.compileDialog.p1.deschide_dupa')}
                    </label>
                  )}
                  {output === 'docx' && (
                    <label className="check">
                      <input type="checkbox" checked={trackChanges} onChange={(e) => setTrackChanges(e.target.checked)} /> {tr('ui.compileDialog.reviziile_ca_modificari_urmarite_word')}
                    </label>
                  )}
                  <fieldset>
                    <legend>{tr('ui.compileDialog.filtre_gol_toate')}</legend>
                    <div className="cd-chips">
                      <span className="muted">{tr('ui.compileDialog.etichete')}</span>
                      {labelNames.map((l) => (
                        <label key={l} className="check">
                          <input type="checkbox" checked={labels.includes(l)} onChange={() => toggleIn(labels, setLabels, l)} /> {noneLabel(l, tr)}
                        </label>
                      ))}
                    </div>
                    {collections.length > 0 && (
                      <label>
                        {tr('ui.compileDialog.colectie')}
                        <select value={collectionId} onChange={(e) => setCollectionId(e.target.value)}>
                          <option value="">{tr('ui.compileDialog.toate_documentele')}</option>
                          {collections.map((c) => (
                            <option key={c.id} value={c.id}>{c.title}{c.type === 'search' ? ` ${tr('ui.compileDialog.p1.cautare_salvata')}` : ''}</option>
                          ))}
                        </select>
                      </label>
                    )}
                    <div className="cd-chips">
                      <span className="muted">{tr('ui.compileDialog.stari')}</span>
                      {statusNames.map((s) => (
                        <label key={s} className="check">
                          <input type="checkbox" checked={statuses.includes(s)} onChange={() => toggleIn(statuses, setStatuses, s)} /> {noneStatus(s, tr)}
                        </label>
                      ))}
                    </div>
                    {keywordNames.length > 0 && (
                      <div className="cd-chips">
                        <span className="muted">{tr('ui.compileDialog.p1.cuvinte_cheie')}</span>
                        {keywordNames.map((k) => (
                          <label key={k} className="check">
                            <input type="checkbox" checked={keywords.includes(k)} onChange={() => toggleIn(keywords, setKeywords, k)} /> {k}
                          </label>
                        ))}
                      </div>
                    )}
                    <label className="check">
                      <input type="checkbox" checked={filterInvert} onChange={(e) => setFilterInvert(e.target.checked)} /> {tr('ui.compileDialog.p1.exclude_potrivite')}
                    </label>
                  </fieldset>
                </div>
              )}

              {tab === 'metadate' && (
                <div>
                                  <div>
                  <p className="muted small">{tr('ui.compileDialog.pentru_epub_titlul_si_autorul')}</p>
                  <div className="row">
                    <label>
                      {tr('ui.advancedSearchDialog.titlu')}
                      <input value={epub.title || ''} placeholder={project.title} onChange={(e) => setEpub({ ...epub, title: e.target.value })} />
                    </label>
                    <label>
                      Autor
                      <input value={epub.author || ''} placeholder={project.author} onChange={(e) => setEpub({ ...epub, author: e.target.value })} />
                    </label>
                    <label>
                      {tr('set.tab.language')}
                      <input value={epub.language || ''} placeholder="ro" onChange={(e) => setEpub({ ...epub, language: e.target.value })} />
                    </label>
                  </div>
                  <div className="row">
                    <label>
                      {tr('ui.compileDialog.editura')}
                      <input value={epub.publisher || ''} onChange={(e) => setEpub({ ...epub, publisher: e.target.value })} />
                    </label>
                    <label>
                      ISBN
                      <input value={epub.isbn || ''} onChange={(e) => setEpub({ ...epub, isbn: e.target.value })} />
                    </label>
                    <label>
                      {tr('ui.compileDialog.identificator_daca_nu_exista_isbn')}
                      <input value={epub.identifier || ''} onChange={(e) => setEpub({ ...epub, identifier: e.target.value })} />
                    </label>
                  </div>
                  <label>
                    Descriere
                    <textarea rows="3" value={epub.description || ''} onChange={(e) => setEpub({ ...epub, description: e.target.value })} />
                  </label>
                  <label>
                    {tr('ui.compileDialog.subiecte_separate_prin_virgula')}
                    <input value={Array.isArray(epub.subjects) ? epub.subjects.join(', ') : epub.subjects || ''} onChange={(e) => setEpub({ ...epub, subjects: e.target.value })} />
                  </label>
                  <label>
                    {tr('ui.compileDialog.coperta_imagine_din_cercetare')}
                    <select value={coverId} onChange={(e) => setCoverId(e.target.value)}>
                      <option value="">{tr('ui.compileDialog.fara_coperta')}</option>
                      {images.map((n) => (
                        <option key={n.id} value={n.id}>{n.title}</option>
                      ))}
                    </select>
                  </label>
                                  </div>
                </div>
              )}
              {tab === 'inlocuiri' && (
                <fieldset>
                  <legend>{tr('ui.projectReplacements.title')}</legend>
                  <p className="muted small">{tr('ui.projectReplacements.orderNote')}</p>
                  <table className="cd-table">
                    <thead>
                      <tr>
                        <th>{tr('ui.projectReplacements.enabled')}</th>
                        <th>{tr('ui.projectReplacements.find')}</th>
                        <th>{tr('ui.projectReplacements.replace')}</th>
                        <th>{tr('ui.compileDialog.lit.regex')}</th>
                        <th>{tr('ui.compileDialog.cuvant_intreg')}</th>
                        <th>{tr('ui.compileDialog.lit.matchCase')}</th>
                        <th />
                      </tr>
                    </thead>
                    <tbody>
                      {projReps.map((r, i) => {
                        const set = (k, v) => setProjReps(projReps.map((x, j) => (j === i ? { ...x, [k]: v } : x)));
                        return (
                          <tr key={r.id || i}>
                            <td><input type="checkbox" aria-label={tr('ui.projectReplacements.enabled')} checked={r.enabled !== false} onChange={(e) => set('enabled', e.target.checked)} /></td>
                            <td><input aria-label={tr('ui.projectReplacements.find')} value={r.find || ''} onChange={(e) => set('find', e.target.value)} /></td>
                            <td><input aria-label={tr('ui.projectReplacements.replace')} value={r.replace || ''} onChange={(e) => set('replace', e.target.value)} /></td>
                            <td><input type="checkbox" aria-label="Regex" checked={Boolean(r.regex)} onChange={(e) => set('regex', e.target.checked)} /></td>
                            <td><input type="checkbox" aria-label={tr('ui.compileDialog.cuvant_intreg')} checked={Boolean(r.wholeWord)} onChange={(e) => set('wholeWord', e.target.checked)} /></td>
                            <td><input type="checkbox" aria-label={tr('ui.compileDialog.tine_cont_de_majuscule')} checked={Boolean(r.caseSensitive)} onChange={(e) => set('caseSensitive', e.target.checked)} /></td>
                            <td>
                              <button type="button" title={tr('ui.projectReplacements.up')} disabled={i === 0} onClick={() => setProjReps(moveItem(projReps, i, -1))}>↑</button>
                              <button type="button" title={tr('ui.projectReplacements.down')} disabled={i === projReps.length - 1} onClick={() => setProjReps(moveItem(projReps, i, 1))}>↓</button>
                              <button type="button" title={tr('ui.projectReplacements.delete')} onClick={() => setProjReps(projReps.filter((_, j) => j !== i))}>✕</button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                  <button type="button" onClick={() => setProjReps([...projReps, { id: newCustomId('rep'), find: '', replace: '', regex: false, wholeWord: false, caseSensitive: false, enabled: true }])}>
                    {tr('ui.projectReplacements.add')}
                  </button>
                </fieldset>
              )}
            </div>
          </section>
                  {preview !== null && (
            <div className="cd-preview" ref={previewBox} aria-label={tr('ui.common.previzualizare')}>
              <div className="row cd-preview-head">
                <strong>{labelFor('Previzualizare conținut · paginarea poate diferi','Content preview · pagination may vary')}</strong>
                <label className="small">
                  {tr('ui.compileDialog.zoom_previzualizare')}
                  <select value={previewZoom} onChange={(e) => setPreviewZoom(Number(e.target.value))} aria-label={tr('ui.compileDialog.zoom_previzualizare')}>
                    <option value={0}>{tr('ui.compileDialog.zoom_potrivire')}</option>
                    <option value={50}>50%</option>
                    <option value={75}>75%</option>
                    <option value={100}>100%</option>
                    <option value={150}>150%</option>
                  </select>
                </label>
                <button type="button" onClick={() => setPreview(null)}>{tr('ui.compileDialog.inchide_previzualizarea')}</button>
              </div>
              <div className="cd-preview-scroll">
                {/* «Potrivire»: pagina compilată se scalată la lățimea panoului, nu lățește dialogul. */}
                <iframe
                  title={tr('ui.common.previzualizare')} sandbox="" srcDoc={preview}
                  style={previewZoom ? { width: `${10000 / previewZoom}%`, maxWidth: 'none', transform: `scale(${previewZoom / 100})`, transformOrigin: '0 0' } : { width: '100%' }}
                  onLoad={fitPreview}
                />
              </div>
            </div>
        )}
        </div>



        {proof && <CompileTitleProof proof={proof} onClose={() => setProofResult(null)} onOpenNode={onOpenNode} />}
        {done && <p className="ok" role="status">{labelFor('Fișier exportat','File exported')} · {done}</p>}
        <div className="actions cd-actions">
          <button type="button" onClick={onClose}>{tr('btn.close')}</button>
          {!custom && <button type="button" onClick={persist}>{labelFor('Salvează setările în proiect','Save settings to project')}</button>}
          <button type="button" disabled={busy || invalid} onClick={showPreview}>{tr('ui.common.previzualizare')}</button>
          {api.compileTitleProof && <button type="button" disabled={busy || invalid} onClick={showProof}>{tr('ui.compileProof.open')}</button>}
          <button type="button" className="primary" disabled={busy || invalid} onClick={run}>{busy ? tr('ui.compileDialog.se_compileaza') : output==='print' ? outputLabel : labelFor('Compilează în ', 'Compile to ') + outputLabel + '…'}</button>
        </div>

        {assigning &&
          subDialog(
            tr('ui.compileDialog.atribuie_asezari'),
            () => setAssigning(false),
            <div className="cd-panel">
              <fieldset disabled={!editable}>
                              <fieldset disabled={!editable}>
              <p className="muted small">
                {tr('ui.compileDialog.fiecare_tip_de_sectiune_primeste')}
              </p>
              <div className="row">
                {[['folder', tr('ui.compileDialog.dosare')], ['container', tr('ui.compileDialog.documente_cu_subdocumente')], ['file', tr('group.document')]].map(([k, label]) => (
                  <label key={k}>
                    {label}
                    <select value={(format.defaultLayouts || {})[k] || ''} onChange={(e) => setIn(['defaultLayouts', k], e.target.value)}>
                      {typeTitles.map((t) => (
                        <option key={t} value={t}>{t}</option>
                      ))}
                    </select>
                  </label>
                ))}
              </div>
              <table className="cd-table">
                <thead>
                  <tr>
                    <th>{tr('ui.compileDialog.tip_de_sectiune')}</th>
                    <th>{tr('ui.advancedSearchDialog.titlu')}</th>
                    <th>{tr('ui.compileDialog.lit.prefix')}</th>
                    <th>{tr('ui.compileDialog.lit.suffix')}</th>
                    <th>{tr('ui.compileDialog.lit.letterCase')}</th>
                    <th>{tr('ui.compileDialog.lit.align')}</th>
                    <th>{tr('ui.compileDialog.pagina_noua')}</th>
                    <th>{tr('ui.compileDialog.lit.text')}</th>
                    <th>{tr('ui.compileDialog.separator_inainte')}</th>
                    <th>{tr('ui.compileDialog.p23.dropCap')}</th>
                    <th>{tr('ui.compileDialog.p23.leadCaps')}</th>
                    <th>{tr('ui.compileDialog.p23.columns')}</th>
                    <th>{tr('ui.compileDialog.p23.firstIndent')}</th>
                    <th>{tr('ui.compileDialog.p23.synopsis')}</th>
                    <th>{tr('ui.compileDialog.p23.layoutNotes')}</th>
                  </tr>
                </thead>
                <tbody>
                  {typeTitles.map((t) => {
                    const l = layoutOf(t);
                    return (
                      <tr key={t}>
                        <td>{t}</td>
                        <td><input type="checkbox" aria-label={tr('ui.compileDialog.arata_titlul')} checked={l.showTitle} onChange={(e) => setLayout(t, 'showTitle', e.target.checked)} /></td>
                        <td><input aria-label={tr('ui.compileDialog.lit.prefix')} value={l.titlePrefix.replace(/\n/g, '\\n')} onChange={(e) => setLayout(t, 'titlePrefix', e.target.value.replace(/\\n/g, '\n'))} /></td>
                        <td><input aria-label={tr('ui.compileDialog.lit.suffix')} value={l.titleSuffix.replace(/\n/g, '\\n')} onChange={(e) => setLayout(t, 'titleSuffix', e.target.value.replace(/\\n/g, '\n'))} /></td>
                        <td>
                          <select aria-label={tr('ui.compileDialog.lit.letterCase')} value={l.titleCase} onChange={(e) => setLayout(t, 'titleCase', e.target.value)}>
                            <option value="normal">{tr('ui.compileDialog.lit.caseNormal')}</option>
                            <option value="upper">{tr('ui.compileDialog.lit.caseUpper')}</option>
                            <option value="smallcaps">{tr('ui.compileDialog.majuscule_mici')}</option>
                          </select>
                        </td>
                        <td>
                          <select aria-label={tr('ui.compileDialog.lit.align')} value={l.titleAlign || 'center'} onChange={(e) => setLayout(t, 'titleAlign', e.target.value)}>
                            <option value="center">{tr('ui.compileDialog.centru')}</option>
                            <option value="left">{tr('ui.compileDialog.stanga_2')}</option>
                            <option value="right">{tr('ui.compileDialog.dreapta')}</option>
                          </select>
                        </td>
                        <td><input type="checkbox" aria-label={tr('ui.compileDialog.pagina_noua')} checked={Boolean(l.pageBreakBefore)} onChange={(e) => setLayout(t, 'pageBreakBefore', e.target.checked)} /></td>
                        <td><input type="checkbox" aria-label={tr('ui.compileDialog.arata_textul')} checked={l.showText} onChange={(e) => setLayout(t, 'showText', e.target.checked)} /></td>
                        <td>
                          <select aria-label={tr('ui.compileDialog.separator_inainte')} value={l.separatorBefore} onChange={(e) => setLayout(t, 'separatorBefore', e.target.value)}>
                            <option value="auto">{tr('ui.compileDialog.automat')}</option>
                            <option value="none">{tr('ui.compileDialog.nimic')}</option>
                            <option value="text">{tr('ui.compileDialog.lit.text')}</option>
                            <option value="page">{tr('ui.compileDialog.pagina_noua')}</option>
                          </select>
                        </td>
                        <td><input type="checkbox" aria-label={tr('ui.compileDialog.p23.dropCap')} checked={Boolean(l.dropCap)} onChange={(e) => setLayout(t, 'dropCap', e.target.checked)} /></td>
                        <td><input type="number" min="0" max="20" style={{ width: '3.5em' }} aria-label={tr('ui.compileDialog.p23.leadCaps')} value={l.firstWordsSmallCaps || 0} onChange={(e) => setLayout(t, 'firstWordsSmallCaps', Math.max(0, Number(e.target.value) || 0))} /></td>
                        <td><input type="number" min="1" max="3" style={{ width: '3.5em' }} aria-label={tr('ui.compileDialog.p23.columns')} value={l.columns || 1} onChange={(e) => setLayout(t, 'columns', Math.min(3, Math.max(1, Number(e.target.value) || 1)))} /></td>
                        <td>
                          <select aria-label={tr('ui.compileDialog.p23.firstIndent')} value={l.firstIndent || 'inherit'} onChange={(e) => setLayout(t, 'firstIndent', e.target.value)}>
                            <option value="inherit">{tr('ui.compileDialog.p23.fiMostenit')}</option>
                            <option value="none">{tr('ui.compileDialog.p23.fiNone')}</option>
                            <option value="indent">{tr('ui.compileDialog.p23.fiIndent')}</option>
                          </select>
                        </td>
                        <td>
                          <select aria-label={tr('ui.compileDialog.p23.synopsis')} value={l.synopsis || 'none'} onChange={(e) => setLayout(t, 'synopsis', e.target.value)}>
                            <option value="none">{tr('ui.compileDialog.nimic')}</option>
                            <option value="before">{tr('ui.compileDialog.p23.inainte')}</option>
                            <option value="after">{tr('ui.compileDialog.p23.dupa')}</option>
                          </select>
                        </td>
                        <td>
                          <select aria-label={tr('ui.compileDialog.p23.layoutNotes')} value={l.notes || 'none'} onChange={(e) => setLayout(t, 'notes', e.target.value)}>
                            <option value="none">{tr('ui.compileDialog.nimic')}</option>
                            <option value="before">{tr('ui.compileDialog.p23.inainte')}</option>
                            <option value="after">{tr('ui.compileDialog.p23.dupa')}</option>
                          </select>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
                              </fieldset>
              </fieldset>
            </div>,
            'cd-assign',
          )}

        {editing &&
          subDialog(
            tr('ui.compileDialog.editeaza_format_x', { name: builtinName('format', format) }),
            () => setEditing(false),
            <>
              {!editable && <p className="muted small">{tr('ui.compileDialog.formatele_predefinite_nu_se_modifica')}</p>}
              <nav className="cd-tabs" role="tablist" onKeyDown={tabKeys(FORMAT_TABS().map(([id]) => id), fmtTab, setFmtTab)}>
                {FORMAT_TABS().map(([id, label]) => (
                  <button key={id} type="button" role="tab" aria-selected={fmtTab === id} tabIndex={fmtTab === id ? 0 : -1} className={fmtTab === id ? 'active' : ''} onClick={() => setFmtTab(id)}>
                    {label}
                  </button>
                ))}
              </nav>
              <div className="cd-panel">
                {fmtTab === 'separatoare' && (
                  <fieldset disabled={!editable}>
                                  <fieldset disabled={!editable}>
                  {sepEditor('sameType', tr('ui.compileDialog.intre_sectiuni_de_acelasi_tip'))}
                  {sepEditor('differentType', tr('ui.compileDialog.intre_sectiuni_de_tipuri_diferite'))}
                  <p className="muted small">{tr('ui.compileDialog.o_sectiune_care_incepe_pe')}</p>
                                  </fieldset>
                  </fieldset>
                )}
                {fmtTab === 'inlocuiri' && (
                  <fieldset disabled={!editable}>
                                  <fieldset disabled={!editable}>
                  <legend>{tr('ui.compileDialog.transformari')}</legend>
                  {[
                    ['smartQuotes', 'Ghilimele drepte → „…”'],
                    ['dashes', tr('ui.compileDialog.doua_cratime_linie_de_dialog')],
                    ['removeHighlights', tr('ui.compileDialog.elimina_evidentierile')],
                    ['removeColors', tr('ui.compileDialog.elimina_culorile_textului')],
                    ['linksToText', tr('ui.compileDialog.legaturile_interne_devin_text_simplu')],
                    ['criticMarkup', tr('ui.compileDialog.critic_markup')],
                    ['italicToUnderline', tr('ui.compileDialog.italic_subliniere')],
                  ].map(([k, label]) => (
                    <label key={k} className="check">
                      <input type="checkbox" checked={Boolean(xf[k])} onChange={(e) => setIn(['transforms', k], e.target.checked)} /> {label}
                    </label>
                  ))}
                  <h4>{tr('ui.compileDialog.inlocuiri_doar_in_text')}</h4>
                  <table className="cd-table">
                    <thead>
                      <tr>
                        <th>{tr('ui.advancedSearchDialog.cauta')}</th>
                        <th>{tr('ui.advancedSearchDialog.inlocuieste_cu')}</th>
                        <th>{tr('ui.compileDialog.lit.regex')}</th>
                        <th>{tr('ui.compileDialog.cuvant_intreg')}</th>
                        <th>{tr('ui.compileDialog.lit.matchCase')}</th>
                        <th />
                      </tr>
                    </thead>
                    <tbody>
                      {reps.map((r, i) => {
                        const set = (k, v) => setIn(['replacements'], reps.map((x, j) => (j === i ? { ...x, [k]: v } : x)));
                        return (
                          <tr key={i}>
                            <td><input aria-label={tr('ui.advancedSearchDialog.cauta')} value={r.find || ''} onChange={(e) => set('find', e.target.value)} /></td>
                            <td><input aria-label={tr('ui.advancedSearchDialog.inlocuieste_cu')} value={r.replace || ''} onChange={(e) => set('replace', e.target.value)} /></td>
                            <td><input type="checkbox" aria-label="Regex" checked={Boolean(r.regex)} onChange={(e) => set('regex', e.target.checked)} /></td>
                            <td><input type="checkbox" aria-label={tr('ui.compileDialog.cuvant_intreg')} checked={Boolean(r.wholeWord)} onChange={(e) => set('wholeWord', e.target.checked)} /></td>
                            <td><input type="checkbox" aria-label={tr('ui.compileDialog.tine_cont_de_majuscule')} checked={Boolean(r.caseSensitive)} onChange={(e) => set('caseSensitive', e.target.checked)} /></td>
                            <td><button type="button" title={tr('btn.delete')} onClick={() => setIn(['replacements'], reps.filter((_, j) => j !== i))}>✕</button></td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                  <button type="button" onClick={() => setIn(['replacements'], [...reps, { find: '', replace: '', regex: false, wholeWord: false, caseSensitive: false }])}>
                    {tr('ui.compileDialog.adauga_inlocuire')}
                  </button>
                                  </fieldset>
                  </fieldset>
                )}
                {fmtTab === 'note' && (
                  <fieldset disabled={!editable}>
                                  <fieldset disabled={!editable}>
                  <label>
                    Notele de subsol
                    <select value={xf.notes || 'footnotes'} onChange={(e) => setIn(['transforms', 'notes'], e.target.value)}>
                      <option value="footnotes">{tr('ui.compileDialog.note_de_subsol')}</option>
                      <option value="endnotes-chapter">{tr('ui.compileDialog.note_la_finalul_fiecarui_capitol')}</option>
                      <option value="endnotes-book">{tr('ui.compileDialog.note_la_finalul_cartii')}</option>
                    </select>
                  </label>
                  <label>
                    {tr('ui.compileDialog.noteNumbering')}
                    <select value={xf.noteNumbering || 'arabic'} onChange={(e) => setIn(['transforms', 'noteNumbering'], e.target.value)}>
                      {['arabic', 'roman', 'alpha', 'symbols'].map((k) => (
                        <option key={k} value={k}>{tr(`ui.compileDialog.noteNumbering.${k}`)}</option>
                      ))}
                    </select>
                  </label>
                  <label className="check">
                    <input type="checkbox" checked={Boolean(xf.noteRestart)} onChange={(e) => setIn(['transforms', 'noteRestart'], e.target.checked)} /> {tr('ui.compileDialog.noteRestart')}
                  </label>
                  <label>
                    Comentarii
                    <select value={xf.comments || 'strip'} onChange={(e) => setIn(['transforms', 'comments'], e.target.value)}>
                      <option value="strip">{tr('ui.compileDialog.se_elimina')}</option>
                      <option value="export">{tr('ui.compileDialog.comentarii_word_doar_docx')}</option>
                      <option value="footnotes">{tr('ui.compileDialog.p23.comToFootnotes')}</option>
                      <option value="inline">{tr('ui.compileDialog.p23.comInline')}</option>
                    </select>
                  </label>
                  <p className="muted small">{tr('ui.compileDialog.adnotarile_din_text_nu_ajung')}</p>
                                  </fieldset>
                  </fieldset>
                )}
                {fmtTab === 'stiluri' && (
                  <fieldset disabled={!editable}>
                    <legend>{tr('ui.compileDialog.p23.stiluri')}</legend>
                    {!projStyles.length && <p className="muted small">{tr('ui.compileDialog.p23.faraStiluri')}</p>}
                    {projStyles.length > 0 && (
                      <table className="cd-table">
                        <thead>
                          <tr>
                            <th>{tr('ui.advancedSearchDialog.titlu')}</th>
                            <th>{tr('ui.compileDialog.p23.elimina')}</th>
                            <th>%</th>
                            <th>B</th>
                            <th>I</th>
                            <th>{tr('ui.compileDialog.p23.culoare')}</th>
                          </tr>
                        </thead>
                        <tbody>
                          {projStyles.map((st) => {
                            const o = ovr[st.id] || ovr[st.name] || {};
                            return (
                              <tr key={st.id}>
                                <td>{st.name}</td>
                                <td><input type="checkbox" aria-label={`${tr('ui.compileDialog.p23.elimina')}: ${st.name}`} checked={Boolean(o.remove)} onChange={(e) => setOverride(st, { remove: e.target.checked })} /></td>
                                <td><input type="number" min="10" max="400" step="5" style={{ width: '4em' }} aria-label={`% ${st.name}`} value={o.sizePct || 100} disabled={o.remove} onChange={(e) => setOverride(st, { sizePct: Math.max(10, Number(e.target.value) || 100) })} /></td>
                                <td><input type="checkbox" aria-label={`B ${st.name}`} checked={o.bold === true} disabled={o.remove} onChange={(e) => setOverride(st, { bold: e.target.checked })} /></td>
                                <td><input type="checkbox" aria-label={`I ${st.name}`} checked={o.italic === true} disabled={o.remove} onChange={(e) => setOverride(st, { italic: e.target.checked })} /></td>
                                <td><input type="color" aria-label={`${tr('ui.compileDialog.p23.culoare')} ${st.name}`} value={o.color || '#000000'} disabled={o.remove} onChange={(e) => setOverride(st, { color: e.target.value })} /></td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    )}
                    <p className="muted small">{tr('ui.compileDialog.p23.stiluriInfo')}</p>
                  </fieldset>
                )}
                {fmtTab === 'pagina' && (
                  <fieldset disabled={!editable}>
                                  <fieldset disabled={!editable}>
                  <legend>{tr('ui.compileDialog.lit.text')}</legend>
                  <div className="row">
                    <label>
                      Font
                      <select value={ty.fontFamily} onChange={(e) => setIn(['typography', 'fontFamily'], e.target.value)}>
                        {[...new Set([ty.fontFamily, ...FONTS])].map((f) => (
                          <option key={f}>{f}</option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Font titluri
                      <select value={ty.headingFont || ''} onChange={(e) => setIn(['typography', 'headingFont'], e.target.value)}>
                        <option value="">{tr('ui.compileDialog.acelasi')}</option>
                        {FONTS.map((f) => (
                          <option key={f}>{f}</option>
                        ))}
                      </select>
                    </label>
                    <label>
                      {tr('ui.compileDialog.marime_pt')}
                      <input type="number" min="7" max="24" step="0.5" value={ty.fontSizePt} onChange={num(['typography', 'fontSizePt'], 12)} />
                    </label>
                    <label>
                      {tr('ui.compileDialog.spatiere_randuri')}
                      <select value={ty.lineSpacing} onChange={num(['typography', 'lineSpacing'], 1.5)}>
                        {[1, 1.15, 1.2, 1.4, 1.5, 2].map((v) => (
                          <option key={v} value={v}>{String(v).replace('.', ',')}</option>
                        ))}
                      </select>
                    </label>
                  </div>
                  <div className="row">
                    <label>
                      Alineat (in)
                      <input type="number" min="0" max="2" step="0.05" value={ty.firstLineIndentIn} onChange={num(['typography', 'firstLineIndentIn'])} />
                    </label>
                    <label>
                      {tr('ui.compileDialog.spatiu_dupa_paragraf_pt')}
                      <input type="number" min="0" max="24" value={ty.paragraphSpacingPt} onChange={num(['typography', 'paragraphSpacingPt'])} />
                    </label>
                    <label className="check">
                      <input type="checkbox" checked={ty.noIndentAfterHeading !== false} onChange={(e) => setIn(['typography', 'noIndentAfterHeading'], e.target.checked)} /> {tr('ui.compileDialog.fara_alineat_dupa_titluri')}
                    </label>
                  </div>
                  <legend>{tr('ui.compileDialog.pagina_docx_pdf_rtf_odt')}</legend>
                  {!page ? (
                    <div>
                      <p className="muted">{tr('ui.compileDialog.formatul_nu_are_setari_de')}</p>
                      <button type="button" onClick={() => setIn(['page'], { size: 'A4', margins: { top: 1, bottom: 1, inner: 1, outer: 1 }, mirrored: false, header: {}, footer: { center: '<$p>' }, differentFirstPage: true, pageNumbers: true })}>
                        {tr('ui.compileDialog.adauga_setari_de_pagina')}
                      </button>
                    </div>
                  ) : (
                    <div>
                      <div className="row">
                        <label>
                          Dimensiune
                          <select value={PAGE_SIZES.some(([k]) => k === page.size) ? page.size : 'custom'} onChange={(e) => setIn(['page', 'size'], e.target.value)}>
                            {PAGE_SIZES.map(([k, label]) => (
                              <option key={k} value={k}>{label}</option>
                            ))}
                            <option value="custom">{tr('ui.compileDialog.personalizata')}</option>
                          </select>
                        </label>
                        {page.size === 'custom' && (
                          <>
                            <label>
                              {tr('ui.compileDialog.latime_in')}
                              <input type="number" step="0.01" value={page.widthIn || ''} onChange={num(['page', 'widthIn'], 6)} />
                            </label>
                            <label>
                              {tr('ui.compileDialog.inaltime_in')}
                              <input type="number" step="0.01" value={page.heightIn || ''} onChange={num(['page', 'heightIn'], 9)} />
                            </label>
                          </>
                        )}
                      </div>
                      <div className="row">
                        {[['top', tr('ui.compileDialog.sus')], ['bottom', tr('ui.compileDialog.jos')], ['inner', page.mirrored ? 'Interior' : tr('ui.compileDialog.stanga_2')], ['outer', page.mirrored ? 'Exterior' : tr('ui.compileDialog.dreapta')]].map(([k, label]) => (
                          <label key={k}>
                            {label} (in)
                            <input type="number" min="0" max="3" step="0.05" value={(page.margins || {})[k] ?? 1} onChange={num(['page', 'margins', k], 1)} />
                          </label>
                        ))}
                      </div>
                      <label className="check">
                        <input type="checkbox" checked={Boolean(page.mirrored)} onChange={(e) => setIn(['page', 'mirrored'], e.target.checked)} /> {tr('ui.compileDialog.margini_in_oglinda_pagini_fata')}
                      </label>
                      <label className="check">
                        <input type="checkbox" checked={Boolean(page.differentFirstPage)} onChange={(e) => setIn(['page', 'differentFirstPage'], e.target.checked)} /> {tr('ui.compileDialog.prima_pagina_fara_antet_si')}
                      </label>
                      <p className="muted small">{tr('ui.compileDialog.antet_si_subsol_p_numarul')}</p>
                      {hfEditor('header', 'Antet')}
                      {hfEditor('footer', 'Subsol')}
                      <button type="button" onClick={() => setIn(['page'], null)}>{tr('ui.compileDialog.fara_setari_de_pagina')}</button>
                    </div>
                  )}
                                  </fieldset>
                  <fieldset disabled={!editable}>
                    <legend>{tr('ui.compileDialog.p23.cssTitlu')}</legend>
                    <textarea
                      className="cd-css"
                      rows={5}
                      spellCheck={false}
                      aria-label={tr('ui.compileDialog.p23.cssTitlu')}
                      placeholder={'.synopsis { font-style: italic; }'}
                      value={(format.html && format.html.css) || (format.ebook && format.ebook.css) || ''}
                      onChange={(e) => {
                        const css = e.target.value;
                        patchFormat((f) => {
                          (f.html || (f.html = {})).css = css;
                          (f.ebook || (f.ebook = {})).css = css;
                          return f;
                        });
                      }}
                    />
                    <p className="muted small">{tr('ui.compileDialog.p23.cssInfo')}</p>
                  </fieldset>
                  </fieldset>
                )}
              </div>
            </>,
            'cd-format-editor',
          )}
      </div>
    </div>
  );
}

const CSS = `
.modal.compile-dialog.wide {
  display:flex; flex-direction:column; box-sizing:border-box; overflow:hidden;
  width:min(var(--compile-content-width,1100px),calc(100vw - var(--window-gutter,32px))); height:min(860px,92vh); max-height:96vh; gap:.55rem;
  container-type:inline-size;
}
.modal.compile-dialog.wide > :is(h2,.cd-top,.cd-summary,.cd-actions,.ok){flex:none;margin:0}
.modal.compile-dialog.wide .cd-top{max-height:20vh;overflow:auto}
.modal.compile-dialog.wide .cd-top,.modal.compile-dialog.wide .cd-actions{flex-wrap:wrap;gap:.45rem}
.modal.compile-dialog.wide > .text-grow{position:absolute;top:8px;right:55px;width:34px}
.modal.compile-dialog.wide h2{padding-right:100px}
.modal.compile-dialog.wide .cd-top button[aria-pressed=true]{border-color:var(--accent);font-weight:bold}
.modal.compile-dialog.wide .cd-top button{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%}
.modal.compile-dialog.wide .cd-summary{display:flex;flex-wrap:wrap;gap:.25rem 1rem;overflow-wrap:anywhere;overflow:auto;max-height:14vh;background:var(--panel);padding:.55rem;border:1px solid var(--line);font-size:.94em}
.modal.compile-dialog.wide .cd-body{display:flex;flex:1 1 0;min-height:0;min-width:0;overflow:hidden}
.modal.compile-dialog.wide .cd-body > :is(.cd-formats,.cd-layouts,.cd-main){min-width:0;min-height:0;flex:1;overflow:auto}
.modal.compile-dialog.wide:not([data-view=layouts]) .cd-body > :is(.cd-formats,.cd-layouts){display:none}
.modal.compile-dialog.wide:not([data-view=picker]) .export-picker{display:none}
.cd-document-list > summary,.cd-main details > summary{cursor:pointer;padding:.6rem;font-weight:600;background:var(--panel);border:1px solid var(--line);margin:.5rem 0}
.export-picker{display:flex;flex-direction:column;flex:1;min-width:0;gap:.45rem;overflow:auto}
.export-picker p{margin:.25rem 0}
.picker-list{flex:1;min-height:110px;overflow:auto;border:1px solid var(--line);padding:.5rem}
.picker-item,.picker-tools{display:flex;flex-wrap:wrap;align-items:center;gap:.4rem 1rem}
.picker-tools input[type=search]{flex:1;min-width:12em}
.picker-item{justify-content:space-between;padding:.35rem;border-bottom:1px solid var(--line)}
.modal.compile-dialog.wide .picker-tools label:has(input[type=checkbox]),.modal.compile-dialog.wide .picker-item label{display:flex;flex-direction:row;align-items:center;justify-content:flex-start;gap:.45rem;margin:0;}
.modal.compile-dialog.wide .picker-item label{display:flex;align-items:center;gap:.45rem;overflow-wrap:anywhere;flex:1;cursor:pointer}
.modal.compile-dialog.wide:is([data-view=picker],[data-view=layouts],[data-view=preview]) .cd-body > .cd-main,
.modal.compile-dialog.wide[data-view=proof] > .cd-body{display:none}
.modal.compile-dialog.wide .cd-main > .cd-panel,.modal.compile-dialog.wide > .cd-title-proof{flex:1;min-height:0;max-height:none!important;overflow:auto}
.modal.compile-dialog.wide .cd-title-proof table{width:100%;table-layout:fixed;overflow-wrap:anywhere}
.modal.compile-dialog.wide .cd-main .row,.modal.compile-dialog.wide .cd-content-filter{flex-wrap:wrap}
.modal.compile-dialog.wide .cd-main :is(label,fieldset,select,input,textarea,.row){min-width:0;max-width:100%;box-sizing:border-box}
.modal.compile-dialog.wide .cd-main label{overflow-wrap:anywhere}
.modal.compile-dialog.wide .cd-per-output label{flex:1 1 17rem}
.modal.compile-dialog.wide .cd-body .cd-preview{position:static;height:auto;flex:1;min-width:0}
.modal.compile-dialog.wide .cd-preview-head{flex-wrap:wrap}
.modal.compile-dialog.wide .cd-preview iframe{min-height:0;display:block}
.modal.compile-dialog.wide > .cd-actions{position:static;margin:0;padding:.6rem 0 0;display:flex;justify-content:flex-end}
.modal.compile-dialog.wide > .ok{overflow-wrap:anywhere;max-height:8vh;overflow:auto}
@container(max-width:650px){
 .modal.compile-dialog.wide[data-view=layouts] .cd-body{flex-direction:column}
 .modal.compile-dialog.wide .cd-title-proof table{min-width:670px}
 .modal.compile-dialog.wide .cd-main .cd-tabs button{min-width:auto}
}

.compile-dialog .cd-contents td,.compile-dialog .cd-contents th{padding:.15em .4em;text-align:left}
.compile-dialog .cd-contents select{font-size:.9em}
.compile-dialog .cd-contents tr.cd-excluded td:nth-child(2){opacity:.55;text-decoration:line-through}
.compile-dialog .cd-content-filter{display:flex;gap:.6em;align-items:center;margin:.1em 0 .5em}
.compile-dialog .cd-content-filter .seg button{font-size:.85em;padding:.15em .5em}
.compile-dialog .cd-content-filter select{font-size:.9em;max-width:12em}
.compile-dialog .cd-file-btn{position:relative;display:inline-block;cursor:pointer;border:1px solid var(--line,#ccc);border-radius:4px;padding:.15em .6em}
.compile-dialog .cd-file-btn input[type=file]{position:absolute;width:1px;height:1px;opacity:0}
.compile-dialog .cd-font-list{list-style:none;padding:0;margin:.3em 0}
.compile-dialog .cd-font-list li{display:flex;gap:.4em;align-items:center;margin:.2em 0}
.compile-dialog{max-width:1100px;width:95vw}
.compile-dialog .cd-body{min-height:420px}
.compile-dialog .cd-formats{border-right:1px solid var(--line,#ddd);padding-right:.8em}
.compile-dialog .cd-formats ul{list-style:none;margin:0;padding:0}
.compile-dialog .cd-formats li button{width:100%;text-align:left;margin:1px 0}
.compile-dialog .cd-formats li button.active,.compile-dialog .cd-tabs button.active{font-weight:700;outline:2px solid var(--accent,#4a7)}
.compile-dialog .cd-format-actions{display:flex;flex-wrap:wrap;gap:.3em;margin-top:.6em}
.compile-dialog .cd-main{flex:1;min-width:0;display:flex;flex-direction:column}
.compile-dialog .cd-tabs{display:flex;flex-wrap:wrap;gap:.3em;margin:.5em 0}
.compile-dialog .cd-panel{flex:1;overflow:auto;max-height:55vh;padding-right:.3em}
.compile-dialog fieldset{border:none;padding:0;margin:0 0 .8em}
.compile-dialog .row{display:flex;flex-wrap:wrap;gap:.6em;align-items:flex-end}
.compile-dialog .cd-table{border-collapse:collapse;width:100%;font-size:.9em}
.compile-dialog .cd-table td,.compile-dialog .cd-table th{padding:2px 4px;text-align:left}
.compile-dialog .cd-table input:not([type=checkbox]){width:100%;min-width:5em}
.compile-dialog .cd-chips{display:flex;flex-wrap:wrap;gap:.6em;align-items:center;margin:.3em 0}
.compile-dialog .cd-hf-label{min-width:4em}
.compile-dialog .cd-preview{border:1px solid var(--line,#ddd);border-radius:var(--radius,6px);display:flex;flex-direction:column;min-height:0}
.compile-dialog .cd-preview-head{gap:.8em;align-items:center;padding:.4em .6em;border-bottom:1px solid var(--line,#ddd);background:var(--panel,transparent)}
.compile-dialog .cd-preview-scroll{flex:1;min-height:0;overflow:auto;background:#fff}
.compile-dialog .cd-preview iframe{width:100%;height:100%;min-height:320px;border:0;background:#fff}
.compile-dialog .cd-actions{position:sticky;bottom:calc(-20px);margin:0 -24px -20px;padding:10px 24px;background:var(--paper,#fff);border-top:1px solid var(--line,#ddd);border-radius:0 0 var(--radius-lg,8px) var(--radius-lg,8px);z-index:2}
/* Cu preview deschis: formularul și previzualizarea unul lângă altul pe ecrane late; panoul de preview nu lățește dialogul. */

.compile-dialog .small{font-size:.85em}
`;
