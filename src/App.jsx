import PanelHost from './components/PanelHost.jsx';
import { titleRenamePatch, projectDocumentBody } from '../lib/documentTitle.mjs';
import { isCommandApplicable } from './lib/commandApplicability.js';
import { commandItem, commandGroup } from './lib/commands.js';
import { addBacklinks, addedLinks, insertLinkedDoc } from './lib/backlinks.js';
import { uiPrompt } from './lib/uiPrompt.jsx';
import { getHTMLFromFragment } from '@tiptap/core';
import { keyFromEvent, shortcutFor } from './lib/commands.js';
import React, { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import Home, { orderRecent } from './components/Home.jsx';
import Binder from './components/Binder.jsx';
import Editor from './components/Editor.jsx';
import Scrivenings from './components/Scrivenings.jsx';
import Corkboard from './components/Corkboard.jsx';
import Outliner from './components/Outliner.jsx';
import Inspector from './components/Inspector.jsx';
import SnapshotManagerDialog from './components/SnapshotManagerDialog.jsx';
import ChangesPanel from './components/ChangesPanel.jsx';
import PassageAuditPanel from './components/PassageAuditPanel.jsx';
import { captureReviewReadingPosition, restoreReviewReadingPosition } from './editor/readingAnchor.js';
import AiPanel from './components/AiPanel.jsx';
import { buildEditorialContext } from './lib/editorialContext.js';
import EditorialPanel from './components/EditorialPanel.jsx';
import MediaView from './components/MediaView.jsx';
import ImportReport from './components/ImportReport.jsx';
import SimpleRepairsDialog from './components/SimpleRepairsDialog.jsx';
import SignalsDialog from './components/SignalsDialog.jsx';
import HelpFinderDialog from './components/HelpFinderDialog.jsx';
import CopyToProjectDialog from './components/CopyToProjectDialog.jsx';
import QuickRef from './components/QuickRef.jsx';
import DocumentOriginBadge from './components/DocumentOriginBadge.jsx';
import { documentDisplayKinds, hasDocumentMarker } from './lib/documentOrigin.js';
import ShortcutsDialog from './components/ShortcutsDialog.jsx';
import StylesDialog from './components/StylesDialog.jsx';
import UpdateDialog, { UpdateBanner } from './components/UpdateDialog.jsx';
import AboutDialog from './components/AboutDialog.jsx';
import GoToDialog from './components/GoToDialog.jsx';
import ProjectSettingsDialog from './components/ProjectSettingsDialog.jsx';
import { useCalibration } from './components/AdaptiveAudit.jsx';
import StatisticsDialog from './components/StatisticsDialog.jsx';
import TargetsDialog from './components/TargetsDialog.jsx';
import CollectionsBar, { SEARCH_RESULTS_TAB } from './components/CollectionsBar.jsx';
import KeywordsDialog from './components/KeywordsDialog.jsx';
import AdvancedSearchDialog from './components/AdvancedSearchDialog.jsx';
import QuickSearch from './components/QuickSearch.jsx';
import DialogueFocusDialog from './components/DialogueFocusDialog.jsx';
import FilterBar from './components/FilterBar.jsx';
import { addKeywordToDocs, addToCollection, collectionNodes, createCollection, removeFromCollection, ensureSearchResults, setLastSearch, SEARCH_RESULTS_ID } from './lib/collections.js';
import { replaceInFields, replaceSnapshotHtml, searchProject, buildTerms } from './lib/projectSearch.js';
import { filterContainer } from './lib/viewFilter.js';
import { profileFor } from './lib/editorial.js';
import { htmlToManuscript } from './lib/editorial.js';
import { diffParagraphs, journalRows, updateAuthorHashes } from './lib/authorText.js';
import { projectWords } from './editor/writing.js';
import { styleCss, stylesOf } from './lib/styles.js';
import CompileDialog from './components/CompileDialog.jsx';
import ExportDialog from './components/ExportDialog.jsx';
import { collectBookDocs, buildAlogenGlossary, buildReadingGlossary, buildPrintToc, findGlossaryDoc, glossaryEntryHtml, glossaryHasTerm } from './lib/glossary.js';
import { Icon, iconNames, AddIcon, BackIcon, BinderIcon, BookmarkIcon, ComposeIcon, CorkboardIcon, DocumentIcon, ForwardIcon, InspectorIcon, LockIcon, UnlockIcon, NotesIcon, OutlineIcon, ScriveningsIcon, SearchIcon, SnapshotIcon, SplitIcon } from './components/Icons.jsx';
import { TOP_ITEMS, topItemAvailable, toolbarPrefs, setFormatLayout } from './lib/toolbars.js';
import ToolbarCustomizeDialog from './components/ToolbarCustomizeDialog.jsx';
import { measure, mediaNode, opmlToNodes, targetCrossed } from './lib/panelsExtra.js';
import { timestampHtml, formatTimestamp, dragHasFiles } from './lib/researchMedia.js';
import { deadlinePlan, htmlToPlain, countText } from './lib/stats.js';
import { publishSession, unpublishSession, combinedSession, sessionDelta } from './lib/smallWindows.js';
import { captureLayout, upsertLayout, OUTLINER_COLUMNS_KEY } from './lib/layouts.js';
import { TextStatsPanel } from './components/StatisticsDialog.jsx';
import './smallWindows.css';
import SaveTemplateDialog from './components/SaveTemplateDialog.jsx';
import PageSetupDialog from './components/PageSetupDialog.jsx';
import PrintPreviewDialog from './components/PrintPreviewDialog.jsx';
import HelpWindow from './components/HelpWindow.jsx';
import ReportProblemDialog from './components/ReportProblemDialog.jsx';
import { errorKey, noteAction, onMemoryError } from './lib/reportProblem.js';
import ResearchPanel from './components/ResearchPanel.jsx';
import AiJobBar from './components/AiJobBar.jsx';
import LiveEditor from './components/LiveEditor.jsx';
import McpConnectDialog from './components/McpConnectDialog.jsx';
import ProjectAiSettingsDialog from './components/ProjectAiSettingsDialog.jsx';
import { buildMenuLayout, nativeMenuSpec, fileMenuAction, fileProjectItems, AI_ONLY_COMMANDS } from './lib/menuLayout.js';
import { editorMenus } from './lib/editorMenus.js';
import FloatingInspector from './components/FloatingInspector.jsx';
import CompositionBar from './components/CompositionBar.jsx';
import BookmarksPanel from './components/BookmarksPanel.jsx';
import ProjectNotesTabs from './components/ProjectNotesTabs.jsx';
import TimelineView from './components/TimelineView.jsx';
import RelationMap from './components/RelationMap.jsx';
import PacingView from './components/PacingView.jsx';
import NameGeneratorDialog from './components/NameGeneratorDialog.jsx';
import Scratchpad from './components/Scratchpad.jsx';
import { LinguisticFocusPanel, KeywordsHud, SpecialCharsDialog, AutoCompleteDialog } from './components/MissingWindows.jsx';
import { pageViewVars, wordBefore, completeFromList, completionSuffix, toggleKeywordOn } from './lib/missingWindows.js';
import MiniPlayer from './components/MiniPlayer.jsx';
import EditorFooter from './components/EditorFooter.jsx';
import PaneNav from './components/PaneNav.jsx';
import { jumpHistory, paneZoom, pushHistory, routeSelection, stepHistory, withPaneZoom } from './lib/panes.js';
import { SCRIPT_FORMAT_LIST } from './lib/scriptFormats.js';

const ZOOM_LEVELS = ['Maha', 'Macro', 'Mezzo', 'Micro', 'Nano'];
import { applySettingsCss, labelColorIn as labelColorInOf } from './lib/settingsDefaults.js';
import { hideCursorWhileTyping } from './lib/appearance.js';
import DialogA11y from './components/DialogA11y.jsx';
import { setLanguage, cmdLabel, groupLabel, builtinName, t as tr, uiLocale } from './lib/i18n.js';
import SettingsDialog from './components/SettingsDialog.jsx';
import {SettingsHub} from './components/SettingsSearch.jsx';
import FindDialog from './components/FindDialog.jsx';
import HistoryDialog from './components/HistoryDialog.jsx';
import BackupDialog from './components/BackupDialog.jsx';
import ImportDialog, { WebImportDialog } from './components/ImportDialog.jsx';
import Menu from './components/Menu.jsx';
import StatusBar from './components/StatusBar.jsx';
import { defaultTemplateFor, newNodeDefaults, nodeFromTemplate, resolveTemplatePlaceholders } from './lib/projectSettings.js';
import {
  findNode,
  findParent,
  flatten,
  inOrder,
  dropMany,
  insertNear,
  insertInside,
  keyMove,
  duplicateNode,
  convertNode,
  sortChildren,
  groupIntoFolder,
  ungroupFolder,
  docLink,
  siblingInOrder,
  moveNode,
  moveToTrash,
  emptyTrash,
  produce,
  updateNode,
  rootOf,
  restoreManyFromTrash,
  moveManyInto,
  moveTargets,
  ancestorIds,
  scriveningsList,
  appendHtml,
  keyMoveMany,
  selectionAfterRemoval,
  emptyHistory,
  historyPush,
  historyUndo,
  historyRedo,
} from './lib/tree.js';
import { listFixedPhrases } from './lib/fixedPhrases.js';
import { nextTarget, applyFocus } from './lib/focusNav.js';
import { startDrag, startResize as resizeFloatingPanel, snapRect, snapZone, defaultRect } from './lib/floatWindow.js';
import { importDestination } from './lib/importFolder.js';
import { listTemplates, cloneFromTemplate, templateTargetParent } from './lib/documentTemplates.js';
import { autoSynopsis, lookupUrl } from './lib/textTools.js';
import { LANG_NAMES, lookupGroups } from './lib/lookups.js';
import { applyTextEdits, replaceRangeText } from './lib/serviceApply.js';
import { mergeBibliography } from './lib/bibMerge.js';
import ContextMenu from './components/ContextMenu.jsx';
import ServiceResultDialog from './components/ServiceResultDialog.jsx';
import { PickNodeDialog, ImportSplitDialog } from './components/BatchADialogs.jsx';
import LayoutsDialog from './components/LayoutsDialog.jsx';
import { replaceInHtml } from './lib/search.js';
import { stripNotation, convertNotation } from './lib/notationOps.js';
import { learnCorrection } from './lib/learnCorrections.js';
import { htmlToText, newNode, textToHtml, wordCount } from './lib/text.js';
import { sumWords } from './lib/openAnchor.js';
import CodexPanel from './components/CodexPanel.jsx';
import { countMap } from './lib/countMap.js';
import useReader from './lib/useReader.js';
import { mergeProject } from './lib/projectMerge.js';
import { pullExternalDocs } from './lib/syncGuard.js';
import { mergeDoc, resolveMerge } from './lib/team.js';
import { useTeam } from './lib/useTeam.js';
import { useDictation } from './lib/useDictation.js';
import { createLocalSpeech } from './lib/localSpeech.js';
import { createFocusEngine } from './lib/focusEngine.js';
import { registerDialogSurface, closeTopModal, escapeThroughEngine, dialogSurfaceId } from './lib/focusDialogs.js';
import { VIEW_SURFACES, surfaceForView, registerViewSurfaces, syncViewSurface } from './lib/focusViews.js';
import { setDefaultFocusEngine, activeFocusEngine, runNativeMenuItem } from './lib/focusMenus.js';
import { registerSplitSurface, splitSurfaceId } from './lib/focusPanes.js';
import { editorSurfaceRegistration } from './lib/focusEditorState.js';
import { convertHtmlToDefault } from './lib/projectFormat.js';
import { alignmentTargets, formatDocuments } from './lib/paragraphAlignment.js';
import DocumentFormattingDialog from './components/DocumentFormattingDialog.jsx';
import { buildTocText } from './lib/toc.js';
import { AUDIO_EXT, transcriptHtml } from './lib/dictation.js';
import DictationBar from './components/DictationBar.jsx';
import TeamDialog from './components/TeamDialog.jsx';
import ConflictDialog from './components/ConflictDialog.jsx';

const SAVE_DELAY = 700;
const RETRY_DELAY = 15000; // offline queue: retry unwritten edits every 15 s
const queueKey = (dir) => `pneuma-queue:${dir}`;
function saveQueue(dir, items) {
  try {
    if (items && Object.keys(items).length) localStorage.setItem(queueKey(dir), JSON.stringify(items));
    else localStorage.removeItem(queueKey(dir));
  } catch { /* storage full or blocked: the in-memory queue still retries */ }
}
function loadQueue(dir) {
  try {
    const v = JSON.parse(localStorage.getItem(queueKey(dir)) || 'null');
    return v && typeof v === 'object' && Object.keys(v).length ? v : null;
  } catch {
    return null;
  }
}
const TYPED_COMMIT_DELAY = 400;
// I-EDIT: a run of hand edits is journaled (MODIFICARI_AUTOR) once the writer pauses this long,
// so autosave never writes one row per keystroke.
const AUTHOR_COMMIT_DELAY = 8000;
const HISTORY_DELAY = 5000;
// Lucrări care nu trebuie sincron pe traseul critic (deschiderea unei cărți mari):
// pe idle, cu timeout ca să nu amâne la infinit când fereastra e ocupată.
const deferIdle = (fn) => (typeof requestIdleCallback === 'function' ? requestIdleCallback(fn, { timeout: 4000 }) : setTimeout(fn, 250));

// Per-machine UI state (open document, view, panel widths) kept in localStorage.
function loadUi(dir) {
  try {
    return JSON.parse(localStorage.getItem(`pneuma-ui:${dir}`)) || {};
  } catch {
    return {};
  }
}
function saveUi(dir, ui) {
  try {
    localStorage.setItem(`pneuma-ui:${dir}`, JSON.stringify({ lastEdit: loadUi(dir).lastEdit, ...ui }));
  } catch {
    /* storage unavailable: not critical */
  }
}

// Native application menu for both Home and the open project. The spec is sent only when it
// actually changes (real dependency: its JSON), not after every render; the main process defers
// applying it while a native popup is open and updates enabled flags in place when the structure
// is unchanged. The layout changes when a project opens or closes.
function NativeMenuSync({ api, layout, actionsRef }) {
  const { spec, actions } = nativeMenuSpec(layout || []);
  actionsRef.current = actions; // fresh closures every render; ids are stable
  const json = JSON.stringify(spec);
  useEffect(() => {
    api.setAppMenu(JSON.parse(json)).catch(() => {});
  }, [api, json]);
  useEffect(() => () => {
    api.setAppMenu([]).catch(() => {});
  }, [api]);
  return null;
}

export default function App({ api: apiProp }) {
  // Text of each document as last read from or written to disk: the base of the three-way merge
  // when the same document changes on another computer (src/lib/team.js mergeDoc). Every write
  // of a document goes through this api, so no save path can leave the base stale.
  const diskDocs = useRef(new Map());
  const api = useMemo(() => {
    // defineProperty: the desktop api (contextBridge) has read-only properties, so plain
    // assignment over the inherited ones throws.
    return Object.create(apiProp, {
      writeDoc: {
        value: async (d, id, kind, html) => {
          const r = await apiProp.writeDoc(d, id, kind, html);
          if (kind !== 'notes') diskDocs.current.set(id, String(html ?? ''));
          return r;
        },
      },
      readDoc: {
        value: async (d, id, kind) => {
          const html = await apiProp.readDoc(d, id, kind);
          if (kind !== 'notes' && !diskDocs.current.has(id)) diskDocs.current.set(id, html);
          return html;
        },
      },
    });
  }, [apiProp]);
  const [settings, setSettings] = useState(null);
  const [serviceAvailability, setServiceAvailability] = useState({});
  useEffect(() => {
    let alive = true, timer;
    const refresh = async () => {
      const [data, auth, flags] = await Promise.all([api.servicesStatus?.().catch(() => null), api.nlmAuthStatus?.().catch(() => null), api.getSettings?.().catch(() => null)]);
      if (alive) { setServiceAvailability({ ...(data?.services || {}), notebookLm: { configured: auth?.loggedIn === true } }); if (flags) setSettings((s) => s ? { ...s, hasApiKey: flags.hasApiKey, hasKeys: flags.hasKeys } : s); }
    };
    const changed = () => { clearTimeout(timer); timer = setTimeout(refresh, 100); };
    refresh();
    window.addEventListener('pneuma-services-changed', changed);
    const off = api.onServicesChanged?.(changed);
    return () => { alive = false; clearTimeout(timer); off?.(); window.removeEventListener('pneuma-services-changed', changed); };
  }, []);
  const settingsRef = useRef(null);
  settingsRef.current = settings;
  const openResultRef = useRef(null);
  if (settings) setLanguage(settings.language || 'ro');
  useEffect(() => {
    if (settings) applySettingsCss(settings);
  }, [settings]);
  const [dir, setDir] = useState(null);
  const calibration = useCalibration(dir);
  const [project, setProject] = useState(null);
  const [docsState, setDocs] = useState({}); // id -> html cache (main text)
  const [reviewPanel, setReviewPanel] = useState(null);
  const [compactReview, setCompactReview] = useState(() => globalThis.matchMedia?.('(max-width: 1180px)').matches ?? false);
  useEffect(() => {
    const media = globalThis.matchMedia?.('(max-width: 1180px)');
    if (!media) return undefined;
    const update = () => setCompactReview(media.matches);
    media.addEventListener('change', update);
    update();
    return () => media.removeEventListener('change', update);
  }, []);
  const [reviewSelection, setReviewSelection] = useState(null);
  const [auditReturn, setAuditReturn] = useState(null);
  const auditReturnRef = useRef(null);
  const [reviewLoadError, setReviewLoadError] = useState('');
  const reviewRestoreBusy = useRef(new Set());
  const loadingDocs = useRef(new Map()); // id -> in-flight read; prevents duplicate IPC on fast navigation
  // Typing does not go through React state on every keystroke: re-rendering App (and every
  // project-wide derived value: word counts, auto-complete words, target checks, binder,
  // inspector) cost ~30 ms per key on a 50k-word document. The newest text of each edited
  // document waits here and is committed to `docsState` once typing pauses (or on flush).
  const typed = useRef(new Map());
  const typedTimer = useRef(null);
  const docsStateRef = useRef(docsState);
  docsStateRef.current = docsState;
  const commitTyped = useCallback(() => {
    clearTimeout(typedTimer.current);
    if (!typed.current.size) return;
    const t = Object.fromEntries(typed.current);
    typed.current.clear();
    setDocs((d) => ({ ...d, ...t }));
  }, []);
  const dropTyped = () => {
    clearTimeout(typedTimer.current);
    typed.current.clear();
  };
  // Every document's newest text, for handlers (the render-time `docs` can be a few keys behind).
  const docsNow = () => (typed.current.size ? { ...docsStateRef.current, ...Object.fromEntries(typed.current) } : docsStateRef.current);
  // Render-time view: state plus pending typing, with a stable identity while neither changes
  // so the memos below are not recomputed by unrelated re-renders.
  const mergedDocs = useRef({ base: null, out: null });
  const docs = (() => {
    const m = mergedDocs.current;
    if (!typed.current.size) return docsState;
    if (m.base === docsState && [...typed.current].every(([id, h]) => m.out[id] === h)) return m.out;
    mergedDocs.current = { base: docsState, out: docsNow() };
    return mergedDocs.current.out;
  })();
  useEffect(() => () => clearTimeout(typedTimer.current), []);
  const [selectedId, setSelectedId] = useState(null);
  const [selectedIds, setSelectedIds] = useState(new Set());
  useEffect(() => {
    if (!dir || !project || !selectedId || docsState[selectedId] !== undefined) return undefined;
    const node = findNode(project.tree, selectedId);
    if (!node || node.type !== 'text' || node.children) return undefined;
    if (loadingDocs.current.has(selectedId)) return undefined;
    // The read outlives re-renders of this effect: dropping its result on cleanup left the
    // document empty until it was selected again (no one restarted the read). Only a read
    // that belongs to another project is discarded.
    const read = Promise.resolve(api.readDoc(dir, selectedId, 'docs'))
      .then((html) => {
        if (dirNowRef.current !== dir) return;
        diskDocs.current.set(selectedId, String(html ?? ''));
        setDocs((d) => (d[selectedId] === undefined ? { ...d, [selectedId]: String(html ?? '') } : d));
      })
      .catch((error) => console.error('[pneuma] document lazy-load failed:', error));
    loadingDocs.current.set(selectedId, read);
    read.finally(() => loadingDocs.current.delete(selectedId));
    return undefined;
  }, [api, dir, project, selectedId, docsState]);
  const [conflict, setConflict] = useState(null); // { id, title, pieces, html } (ConflictDialog)
  const team = useTeam({ api, dir, settings, docId: selectedId });
  // D&TED dictation (text at the cursor, or replacing the selection) and audio transcription.
  // The built-in recogniser (default, desktop) or the separate D&TED program (Settings).
  // Nothing chosen yet: D&TED when it is installed (its eek model is the most accurate), otherwise
  // the built-in engine, which downloads itself once in the background.
  const [dtedInstalled, setDtedInstalled] = useState(false);
  useEffect(() => {
    if (!api.dtedStatus || settings?.speechEngine) return;
    api.dtedStatus().then((r) => setDtedInstalled(Boolean(r?.found)), () => {});
  }, [api, settings?.speechEngine]);
  const speechMode = settings?.speechEngine === 'dted' || !api.whisperStatus || (!settings?.speechEngine && dtedInstalled) ? 'dted' : 'local';
  const speechApi = useMemo(
    () => (speechMode === 'local' ? createLocalSpeech(api, { terms: () => settingsRef.current?.dtedTerms || '' }) : api),
    [api, speechMode],
  );
  // The previous engine's dictation ends with it (microphone released, bar cleared).
  useEffect(() => () => speechApi.dispose?.(), [speechApi]);
  const dict = useDictation({
    api: speechApi,
    engine: settings?.speechEngine === 'online' ? 'online' : 'local',
    onlineNotConfigured: tr('ui.dted.online_not_configured'),
    getEditor: () => activeHandle()?.editor,
    replacements: settings?.autoReplacements,
    switchedMessage: tr('ui.dted.oprita_la_schimbare'),
    onMessage: (m) => setToast(m),
    onTranscript: (r, job) => {
      const html = transcriptHtml(r, { timestamps: settings?.dtedTimestamps !== false });
      addResearchDocs([{ title: tr('ui.dted.titlu_transcriere', { title: job.title }), html }], '', { toImportFolder: true })
        .then((ids) => {
          if (ids[0]) go(ids[0]);
          setToast(tr('ui.dted.transcriere_gata', { title: job.title }));
        })
        .catch(report);
    },
  });
  // „Dictează de la cursor": o selecție se colapsează la începutul ei, ca prima bucată să intre la
  // cursor; fără selecție pornirea e directă (textul intră la cursor oricum).
  const dictateAtCursor = () => {
    const ed = activeHandle()?.editor;
    if (ed && !ed.isDestroyed && !ed.state.selection.empty) {
      const { from } = ed.state.selection;
      ed.commands.setTextSelection(from);
    }
    dict.start();
  };
  // Meniul nativ de clic dreapta (electron/main.cjs) citește asta ca să arate „Oprește dictarea"
  // doar cât timp dictează.
  useEffect(() => {
    window.__dictationActive = () => Boolean(dict.dictation);
    return () => { delete window.__dictationActive; };
  }, [dict.dictation]);
  // Update D&TED anunțat de fundal (verificarea de la pornire): toast discret, instalare doar din Setări.
  useEffect(() => {
    if (!api.onDtedEvent) return undefined;
    const off = api.onDtedEvent((ev) => {
      if (ev?.ev === 'update_disponibila') setToast(tr('ui.dted.update_disponibila', { v: ev.versiune }));
      if (ev?.ev === 'update_gata') setToast(tr('ui.dted.update_gata', { v: ev.versiune }));
    });
    return off;
  }, [api]);
  const [view, setView] = useState('editor');
  const [showInspector, setShowInspector] = useState(true);
  const [aiAway, setAiAway] = useState(false);
  const [showAi, setShowAi] = useState(false);
  const [aiPanelMode, setAiPanelMode] = useState(true); // true=andocat (coloană), false=flotant
  const [aiFloat, setAiFloat] = useState(null); // {x,y,w,h} pentru modul flotant
  const [aiDockPreview, setAiDockPreview] = useState(null); // 'right'|'left'|'top'|'bottom'
  // Panou AI flotant pe motorul unitar (lib/floatWindow.js): drag de antet, resize din colț,
  // previzualizare de andocare magnetică pe margini + comiterea dreptunghiului andocat.
  useEffect(() => {
    if (aiAway || aiPanelMode || !showAi) return;
    const el = aiFloatRef.current || document.querySelector('.ai-float');
    if (!el) return;
    const viewport = () => ({ innerWidth: window.innerWidth, innerHeight: window.innerHeight });
    const rect = () => aiFloat || defaultRect({ innerWidth: window.innerWidth, innerHeight: window.innerHeight }, [], 420, 560);
    const offDrag = startDrag({
      header: el.querySelector('.ai-float-head'),
      viewport, rect,
      setRect: (r) => setAiFloat(r),
      onPreview: (zone) => setAiDockPreview(zone),
      onEnd: ({ rect: finalRect }) => { setAiFloat(finalRect); setAiDockPreview(null); },
      magnet: 90,
    });
    const offResize = resizeFloatingPanel({
      grip: el.querySelector('.ai-float-resize'),
      viewport, rect,
      setRect: (r) => setAiFloat(r),
    });
    return () => { offDrag(); offResize(); };
  }, [aiPanelMode, showAi, aiFloat, aiAway]);

  // AI placement (ADL §4.2, directivă autor 2026-11-10): fereastră flotantă SAU panou lateral mare;
  // modul persistat în starea UI. aiScope = nivelul de lucru ales din meniul contextual.
  const [aiScope, setAiScope] = useState(null); // {nodeId, level: 'book'|'manuscript'|'chapter'|'section'|'selection'}
  // ADL §2: focus engine — per-window stacks, surface registration, Escape cascade.
  const focusEngine = useRef(createFocusEngine()).current;
  // ADL T5: captura/restaurarea reală a editorului citesc handle-ul LIVE la push/pop (panoul se
  // poate remonta sub același id); ref-ul se umple la fiecare randare, ca commandsRef mai jos.
  const editorHandleRef = useRef(null);
  useEffect(() => {
    const eng = focusEngine;
    const serviceClose = () => closeTopModal(document) || setServiceResult(null);
    // ADL §10: the core surface answers the command registry, so a command chosen from any
    // menu (engine.dispatch) reaches the active surface first and lands here when no transient
    // layer owns it. commandsRef fills after this effect runs — read through a lazy lookup.
    const coreCommands = new Proxy({}, { get: (_, cmd) => commandsRef.current?.[String(cmd)]?.run });
    // ADL T5: suprafața funcției de bază captează starea reală a editorului (caret, selecție,
    // scroll) la push-ul oricărui strat translucid peste ea și o restaurează la pop; handle-ul
    // se citește prin ref la momentul apelului, nu la mount.
    const un1 = eng.registerFocusableSurface({ id: 'editor.document.core', ...editorSurfaceRegistration(() => editorHandleRef.current?.(), coreCommands) });
    const un2 = eng.registerFocusableSurface({ id: 'settings.app', commands: {} });
    const un3 = eng.registerFocusableSurface({ id: 'popover.service', commands: { close: serviceClose, escape: serviceClose } });
    // ADL T7: the three main views (and the floating panels) are engine surfaces too. The row
    // delete action is read through a ref, so the command never captures stale selection state.
    const un4 = registerViewSurfaces(eng, { onDeleteRow: () => trashRef.current?.() });
    const un5 = eng.registerFocusableSurface({ id: 'panel.inspector', commands: {} });
    // ADL T4: Quick Reference panels register their own surfaces (quickref.<id>, in QuickRef.jsx);
    // the split editor pane registers in the effect below, on splitNode.
    eng.push('editor.document.core'); // the core function sits at the bottom of the stack
    setDefaultFocusEngine(eng); // menus anywhere in the tree (FormatBar) find the engine
    return () => {
      if (activeFocusEngine() === eng) setDefaultFocusEngine(null);
      eng.pop('editor.document.core');
      un4(); un5(); un1(); un2(); un3();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusEngine]);
  // ADL §2 focus ≠ selection: the ACTIVE surface is reactive, so a selection can be drawn in the
  // inactive colour while another surface (settings, inspector, quick-ref) owns the focus.
  const activeSurface = useSyncExternalStore(focusEngine.subscribe, focusEngine.top);
  // ADL T7: the visible view owns the active surface — Ctrl+1/2/3 (viewEditor / viewCorkboard /
  // viewOutline) switch it. Only the ACTIVE view is ever on the stack, so row commands can never
  // bubble to a hidden board while the user works (types) somewhere else.
  const viewSurfaceRef = useRef(VIEW_SURFACES.scrivenings);
  useEffect(() => {
    const id = surfaceForView(view);
    viewSurfaceRef.current = id;
    syncViewSurface(focusEngine, id);
  }, [view, focusEngine]);
  useEffect(() => () => {
    // unmount: take the view surface off the stack (whatever was pushed over it goes with it)
    const st = focusEngine.stack();
    const i = st.findIndex((s) => String(s).startsWith('view.'));
    if (i >= 0) focusEngine.pop(st[i]);
  }, [focusEngine]);
  // ADL §2: the Inspector is an intermediate surface too (§2 names it) — while the user works in
  // it, it owns the focus (the view underneath renders its selection inactive); leaving it hands
  // the active surface back to the visible view. mousedown heals the unmount-with-focus case
  // (the inspector disappearing fires no focusin), so the very next interaction re-syncs.
  useEffect(() => {
    const eng = focusEngine;
    const onAct = (e) => {
      if (e.target?.closest?.('.inspector')) eng.switchFocus('panel.inspector');
      else if (eng.top() === 'panel.inspector') eng.switchFocus(viewSurfaceRef.current);
    };
    document.addEventListener('focusin', onAct);
    document.addEventListener('mousedown', onAct);
    return () => {
      document.removeEventListener('focusin', onAct);
      document.removeEventListener('mousedown', onAct);
    };
  }, [focusEngine]);
  // ADL T4 §2: the same sibling model for the split editor pane and the Quick Reference panels —
  // the pane the user works in owns the focus. A click inside the split pane makes it the active
  // surface; a click anywhere else hands the active surface back to the visible view. The Quick
  // Reference panels switch themselves (QuickRef.jsx); the inspector has its own handler above.
  const splitSurfaceRef = useRef(null); // the split surface id while the pane exists (set below, on splitNode)
  useEffect(() => {
    const eng = focusEngine;
    const onAct = (e) => {
      const t = e.target;
      if (!t?.closest) return;
      if (t.closest('.inspector')) return; // the inspector's own switch (above)
      if (t.closest('.quickref')) return; // the panels switch themselves (QuickRef.jsx)
      if (t.closest('.media-view')) return; // ADL T8: the media viewer switches itself (MediaView.jsx)
      const sid = splitSurfaceRef.current;
      if (t.closest('.workspace .pane.second') && sid) { eng.switchFocus(sid); return; }
      const top = eng.top();
      // ADL T8: the media viewer (image.viewer.*, either pane) hands the focus back too — same
      // sibling model as the split pane and the Quick Reference panels.
      if ((sid && top === sid) || String(top).startsWith('quickref.') || String(top).startsWith('image.viewer.')) eng.switchFocus(viewSurfaceRef.current);
    };
    document.addEventListener('focusin', onAct);
    document.addEventListener('mousedown', onAct);
    return () => {
      document.removeEventListener('focusin', onAct);
      document.removeEventListener('mousedown', onAct);
    };
  }, [focusEngine]);
  const [editorCtx, setEditorCtx] = useState(null); // { x, y } in-app editor menu (browser build)
  const [aiRequest, setAiRequest] = useState(null);
  const [researchRequest, setResearchRequest] = useState(null); // { q, mode, n } run by ResearchPanel
  const [findSeed, setFindSeed] = useState('');
  const [serviceResult, setServiceResult] = useState(null); // { source, result, handle } from DeepL / Google / LanguageTool // { action, n } run by AiPanel
  useEffect(() => {
    if (serviceResult) focusEngine.push('popover.service');
    else if (focusEngine.top() === 'popover.service') focusEngine.pop('popover.service');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serviceResult]);
  const [showEditorial, setShowEditorial] = useState(false);
  const [editorialTabReq, setEditorialTabReq] = useState(null); // {tab, n}: AI › I-EDIT opens the panel on that tab
  const [importStats, setImportStats] = useState(null);
  const [toast, setToast] = useState('');
  // Split / reference panes: the pane last clicked or typed in is marked active (green border, see
  // styles.css), so it is clear which text a command or the keyboard goes to.
  useEffect(() => {
    const mark = (ev) => {
      const pane = ev.target?.closest?.('.workspace .pane');
      if (!pane || pane.hasAttribute('data-active')) return;
      for (const p of pane.parentElement?.querySelectorAll(':scope > .pane[data-active]') || []) p.removeAttribute('data-active');
      pane.setAttribute('data-active', '');
    };
    document.addEventListener('focusin', mark);
    document.addEventListener('mousedown', mark);
    return () => {
      document.removeEventListener('focusin', mark);
      document.removeEventListener('mousedown', mark);
    };
  }, []);
  // Help → Report a problem, and the discreet "send a report?" toast for a newly captured error.
  const [reportOpen, setReportOpen] = useState(false);
  // ADL §2: the report modal can open over any dialog (onError from inside it) — its own layer.
  useEffect(() => {
    if (!reportOpen) return undefined;
    return registerDialogSurface(focusEngine, 'dialog.report', {
      close: () => closeTopModal(document),
      fallback: () => setReportOpen(false),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reportOpen, focusEngine]);
  // Help → Check for updates, and the "new version" banner (once per new version; remembered in settings).
  const [updateOpen, setUpdateOpen] = useState(null); // null | { initial }
  // ADL §2: same for the update dialog (it can pop up over whatever is open).
  useEffect(() => {
    if (!updateOpen) return undefined;
    return registerDialogSurface(focusEngine, 'dialog.update', {
      close: () => closeTopModal(document),
      fallback: () => setUpdateOpen(null),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [updateOpen, focusEngine]);
  const [aboutOpen, setAboutOpen] = useState(false); // Help → About Pneuma Sofer
  const [updateBanner, setUpdateBanner] = useState(null);
  const bannerShown = useRef('');
  useEffect(() => {
    if (!api.onUpdateAvailable) return undefined;
    return api.onUpdateAvailable((info) => {
      if (!info?.newer || bannerShown.current === info.latest) return;
      // Once per new version: the shown version is remembered in settings (not shown again at the next check).
      if (settingsRef.current?.updateShown === info.latest) return;
      bannerShown.current = info.latest;
      setUpdateBanner(info);
      api.setSettings?.({ updateShown: info.latest }).catch(() => {});
    });
  }, [api]);
  const [errorPrompt, setErrorPrompt] = useState(false);
  const seenErrors = useRef(new Set());
  const [unsavedPrompt, setUnsavedPrompt] = useState(null);
  const unsavedDecision = useRef(null);
  const unsavedPromise = useRef(null);
  const hasUnsavedChanges = () => Boolean(pending.current.size || typed.current.size || authorBase.current.size || queuedRef.current);
  const askUnsavedDecision = () => {
    if (unsavedPromise.current) return unsavedPromise.current;
    if (!hasUnsavedChanges()) return Promise.resolve('discard');
    unsavedPromise.current = new Promise((resolve) => {
      unsavedDecision.current = resolve;
      setUnsavedPrompt({});
    });
    return unsavedPromise.current;
  };
  const resolveUnsavedDecision = useCallback((choice) => {
    const resolve = unsavedDecision.current;
    unsavedDecision.current = null;
    unsavedPromise.current = null;
    setUnsavedPrompt(null);
    resolve?.(choice);
  }, []);
  // The unsaved confirmation is a real top layer, including when opened over another dialog.
  useEffect(() => {
    if (!unsavedPrompt) return undefined;
    return registerDialogSurface(focusEngine, 'dialog.unsaved', {
      close: () => { resolveUnsavedDecision('cancel'); return true; },
    });
  }, [unsavedPrompt, focusEngine, resolveUnsavedDecision]);

  useEffect(() => {
    const onErr = (e) => {
      const k = errorKey(e || {});
      if (seenErrors.current.has(k)) return;
      seenErrors.current.add(k);
      setErrorPrompt(true);
    };
    return api.onAppError ? api.onAppError(onErr) : onMemoryError(onErr);
  }, [api]);
  // Learned corrections: a misspelled word fixed by hand becomes an auto-replacement (Settings →
  // Corrections), so the same typo is fixed while typing next time.
  const replacementsNow = useCallback(() => settingsRef.current?.autoReplacements || [], []);
  const learnPair = useCallback(async (from, to) => {
    const cur = settingsRef.current;
    if (!cur || cur.learnCorrections === false) return;
    const next = learnCorrection(cur.autoReplacements, from, to);
    if (!next) return;
    try {
      await api.setSettings({ autoReplacements: next });
      setSettings(await api.getSettings());
      setToast(tr('ui.app.corectura_invatata', { from, to }));
    } catch {
      /* settings not writable: nothing learned */
    }
  }, [api]);
  // Typed over a selected word: learn only when the spell checker flags the old word and accepts
  // the new one (without a checker, e.g. in the browser, nothing is learned from typing).
  const learnFromEdit = useCallback((from, to) => {
    if (!api.isMisspelled) return;
    Promise.resolve()
      .then(async () => (await api.isMisspelled(from)) && !(await api.isMisspelled(to)))
      .then((ok) => ok && learnPair(from, to))
      .catch(() => {});
  }, [api, learnPair]);
  useEffect(() => (api.onSpellReplaced ? api.onSpellReplaced(({ from, to }) => learnPair(from, to)) : undefined), [api, learnPair]);
  const [help, setHelp] = useState(null);
  // T1: ultima țintă de focus (ref, nu state — fără rerandare); ciclarea F6/Shift+F6.
  const focusTargetRef = useRef('editor');
  const aiFloatRef = useRef(null);
  const [helpFinder, setHelpFinder] = useState(false);
  const [copyToOpen, setCopyToOpen] = useState(false);
  const [showScratch, setShowScratch] = useState(false);
  const [showResearch, setShowResearch] = useState(false);
  const [settingsTab, setSettingsTab] = useState('');
  const [settingTarget,setSettingTarget]=useState(null);
  const [psTab, setPsTab] = useState(''); // Proiect › Setările proiectului… opened on a given tab (from the program Settings)
  const openSettings = (tab = '',target=null) => { setSettingTarget(target);setSettingsTab(typeof tab === 'string' ? tab : ''); setDialog('settings'); };
  const navigateSetting = r => {if(!r)return;if(r.scope==='app'){openSettings(r.tab,r.target||null);return;}if(r.scope==='project'){setSettingTarget(r.target||null);setPsTab(r.tab);setDialog('projectSettings');return;}if(r.scope==='projectAi'){setSettingTarget(r.target||null);setDialog('projectAi');return;}if(r.command){setDialog(null);commandsRef.current[r.command]?.run();}};
  const [revealId, setRevealId] = useState(null);
  const [showFloatInspector, setShowFloatInspector] = useState(false);
  const [floatNotes, setFloatNotes] = useState(null);
  const [aiReport, setAiReport] = useState(null);
  const [aiProgress, setAiProgress] = useState(null);
  const [showSpeech, setShowSpeech] = useState(false);
  const [activeCollectionId, setActiveCollectionId] = useState(null);
  const [searchResultIds, setSearchResultIds] = useState(null); // last project search, shown in the Search results tab
  // Notes of every item, loaded only while the active saved search looks in the Notes field.
  const [collectionNotes, setCollectionNotes] = useState({});
  useEffect(() => {
    const col = activeCollectionId && project ? (project.collections || []).find((c) => c.id === activeCollectionId) : null;
    const f = col?.type === 'search' ? col.search?.options?.fields : null;
    if (!col || col.type !== 'search' || (f && f.length && !f.includes('notes')) || !dir || !api.readDoc) return undefined;
    let alive = true;
    const ids = flatten(project.tree).filter((n) => !n.root).map((n) => n.id);
    Promise.all(ids.map((id) => api.readDoc(dir, id, 'notes').then((h) => [id, h || ''], () => [id, '']))).then((pairs) => {
      if (alive) setCollectionNotes(Object.fromEntries(pairs));
    });
    return () => {
      alive = false;
    };
  }, [activeCollectionId, project?.collections, project?.tree, dir, api]); // eslint-disable-line react-hooks/exhaustive-deps
  const [hideBinder, setHideBinder] = useState(false);
  const [quickRefs, setQuickRefs] = useState([]); // [{id, x, y}]
  // ADL T4 §2: every Quick Reference panel is its own engine surface — `quickref.<docId>`,
  // registered and pushed by the panel itself (QuickRef.jsx) and popped when it closes. What
  // stays here is the hand-back: while a panel owned the top, syncViewSurface refused view
  // switches, so when the last panel closes the visible view takes the active surface back.
  useEffect(() => {
    if (!quickRefs.length) syncViewSurface(focusEngine, surfaceForView(view));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quickRefs.length, view, focusEngine]);
  // Copyholder: a reference pane beside the editor (and the split), read-only unless toggled.
  const [copyholder, setCopyholder] = useState(null); // {id, editable} | null
  const copyScroll = useRef(new Map()); // doc id -> scrollTop of the copyholder pane
  const [searchSeed, setSearchSeed] = useState('');
  // View > Filter (aplicația de referință §11.4) over the corkboard / outliner; filterNotes
  // caches notes read for the text/notes option (notes are not kept in App state).
  const [viewFilter, setViewFilter] = useState({ open: false, query: '', regex: false, includeTextNotes: false, draftScope: 'any', compileScope: 'all', meta: { mode: 'any', field: 'label', value: '' } });
  const [filterNotes, setFilterNotes] = useState({});
  const [editorView, setEditorViewState] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('pneuma-editor-view')) || {};
    } catch {
      return {};
    }
  });
  const setEditorView = (v) => {
    setEditorViewState(v);
    try {
      localStorage.setItem('pneuma-editor-view', JSON.stringify(v));
    } catch {
      /* not critical */
    }
  };
  const [splitId, setSplitId] = useState(null);
  const [notesRev, setNotesRev] = useState(0); // bumped when notes change outside the Inspector (timestamps, PDF annotations)
  const [fileDrop, setFileDrop] = useState(false); // files from the system dragged over the binder
  // Panes of the split editor: which one was used last, "lock in place" per pane, history per pane.
  const [activePane, setActivePane] = useState('main');
  const activePaneRef = useRef('main');
  activePaneRef.current = activePane;
  const [paneLocks, setPaneLocks] = useState({}); // {main, split}
  // "Guided hint": briefly glow the control(s) a user needs when an action is blocked or something
  // isn't set up, so they see WHERE to act instead of just reading a toast. Any element marked
  // `data-hint="<name>"` glows for a couple of seconds. Adding a new tip is then trivial: mark the
  // control with data-hint and call showHint('<name>') where the action is blocked. See ROADMAP.
  const showHint = (name) => {
    requestAnimationFrame(() => {
      // Only visible controls (a hidden split-pane lock shouldn't glow); bring the first into view.
      const els = [...document.querySelectorAll(`[data-hint="${name}"]`)].filter((el) => el.offsetParent !== null);
      els.forEach((el, i) => {
        if (i === 0) try { el.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch { /* older engines */ }
        el.classList.remove('hint-glow');
        void el.offsetWidth; // restart the animation if it is still glowing
        el.classList.add('hint-glow');
        setTimeout(() => el.classList.remove('hint-glow'), 3600);
      });
    });
  };
  const showSelectionHint = () => {
    setToast(tr('ui.app.selecteaza_un_cuvant'));
    showHint('editor-selection');
  };
  const showServiceHint = (service) => {
    openSettings('accounts');
    // Settings mounts after the command returns; wait one frame before glowing its input.
    window.setTimeout(() => showHint(`service-key-${service}`), 120);
  };
  const [splitNav, setSplitNav] = useState({ stack: [], index: -1 });
  const [hoistId, setHoistId] = useState(null); // binder focused on one folder
  const [scrivList, setScrivList] = useState(null); // {title, ids}: Scrivenings over an arbitrary list
  const [dialog, setDialog] = useState(null);
  const [formatScope, setFormatScope] = useState('document'); // Formatare document / manuscris: domeniul ales în dialog
  // ADL §2: every dialog is a focus surface — push on open, pop on close; Escape cascade and
  // local 'close' commands go through the engine (innermost first, one per press).
  useEffect(() => {
    if (!dialog) return undefined;
    return registerDialogSurface(focusEngine, dialogSurfaceId(dialog), {
      close: () => closeTopModal(document),
      fallback: () => setDialog(null),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dialog, focusEngine]);
  // ADL §2: the engine answers Escape BEFORE the old document-level handler (DialogA11y): it
  // decides which layer closes; when no surface handles it, the old behavior stands untouched.
  useEffect(() => {
    const host = document.getElementById('root') || document;
    const onKey = (e) => {
      if (e.key === 'Escape' && !e.defaultPrevented && !e.isComposing) {
        const expanded = e.target.closest?.('.modal.text-expanded');
        if (expanded) {
          e.preventDefault();
          e.stopPropagation();
          expanded.querySelector(':scope > .text-grow')?.click();
          return;
        }
      }
      escapeThroughEngine(focusEngine, e);
    };
    host.addEventListener('keydown', onKey);
    return () => host.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusEngine]);
  const [floats, setFloats] = useState({ lf: false, kh: false, sc: false }); // audit 2 floating windows
  const toggleFloat = (k) => setFloats((f) => ({ ...f, [k]: !f[k] }));
  const [printOpts, setPrintOpts] = useState(null); // File > Print Preview: { ids, pageSetup? }
  const [composition, setComposition] = useState(false);
  // Composition: hide the mouse pointer while typing; full screen on the chosen monitor.
  useEffect(() => (composition ? hideCursorWhileTyping() : undefined), [composition]);
  useEffect(() => {
    if (composition && settings && Number(settings.compDisplay) >= 0) api.compositionDisplay?.(Number(settings.compDisplay)).catch(() => {});
  }, [composition]);
  const [error, setError] = useState('');
  const [saveState, setSaveStateRaw] = useState('salvat');
  // Called on every keystroke: setting the same value still made React re-render App each time.
  const saveStateRef = useRef('salvat');
  const setSaveState = useCallback((v) => {
    if (saveStateRef.current === v) return;
    saveStateRef.current = v;
    setSaveStateRaw(v);
  }, []);
  // Offline queue: edits that could not be written stay in `pending` and are retried by themselves
  // (every 15 s, at once when the folder or the network comes back). Shown in the status bar.
  const [offline, setOffline] = useState(false);
  const [queued, setQueued] = useState(0);
  const queuedRef = useRef(0);
  const retryTimer = useRef(null);
  const [sessionStart, setSessionStart] = useState(null); // {words, chars} at the session's start; null = take it now
  const [widths, setWidths] = useState({ binder: 260, side: 320, ai: 380 });
  const [nav, setNav] = useState({ stack: [], index: -1 });
  const editorRefs = useRef(new Map()); // id -> Editor handle (main, scrivenings, split)
  const activeId = useRef(null); // last focused document for AI / split
  const pending = useRef(new Map());
  const timer = useRef(null);
  const historyTimer = useRef(null);

  useEffect(() => {
    api
      .getSettings()
      .then(async (s) => {
        setSettings(s);
        const last = s?.reopenLastProject !== false && s?.recent?.[0]?.dir;
        if (last && openResultRef.current) {
          try {
            await openResultRef.current(await api.openProject(last));
          } catch {
            // The project moved or was deleted: stay on Home.
          }
        }
      })
      .catch((e) => setError(e.message));
  }, [api]);

  useEffect(() => {
    const theme = settings?.theme || 'system';
    document.documentElement.dataset.theme = theme;
    document.documentElement.dataset.ui = settings?.uiStyle || 'classic';
    document.documentElement.style.setProperty('--editor-font-size', `${settings?.fontSize || 18}px`);
    // S3-B.APP.43/44: marginile editorului, ca variabile CSS consumate de suprafața de scriere.
    document.documentElement.style.setProperty('--ed-pad-x', `${Math.max(0, Math.min(200, Number(settings?.editorPadX ?? 48)))}px`);
    document.documentElement.style.setProperty('--ed-pad-y', `${Math.max(0, Math.min(200, Number(settings?.editorPadY ?? 24)))}px`);
  }, [settings]);

  const report = useCallback((e) => setError(e?.message || String(e)), []);
  useEffect(() => {
    if (!api.onProjectInstanceConflict) return undefined;
    return api.onProjectInstanceConflict((info = {}) => {
      const version = info.version ? ` versiunea ${info.version}` : '';
      const pathText = info.execPath ? ` Executabil: ${info.execPath}` : '';
      setError(`Proiectul este deja deschis de altă instanță${version}.${pathText} Nu îl deschid din nou pentru a evita conflicte.`);
    });
  }, [api]);
  const prevTargetCounts = useRef({});
  useEffect(() => {
    if (!showFloatInspector || !selectedId || !dir) return;
    setFloatNotes(null);
    api.readDoc(dir, selectedId, 'notes').then((h) => setFloatNotes(h || '')).catch(report);
  }, [showFloatInspector, selectedId, dir]);
  useEffect(() => {
    if (!api.onAiProgress) return undefined;
    let timer;
    const off = api.onAiProgress((p) => {
      setAiProgress(`AI: ${p.done}/${p.total}${p.title ? ` · ${p.title}` : ''}`);
      clearTimeout(timer);
      timer = setTimeout(() => setAiProgress(null), 4000);
    });
    return () => { off(); clearTimeout(timer); };
  }, []);

  // Word counts per document; only documents whose HTML changed are counted again.
  const countCache = useRef(new Map());
  // Word counts per document: deferred on idle (state, not a synchronous memo) — at open the
  // cold count over every document of a big book dominated the open stall (profilat, ciclu 2).
  // Binder/totals/targets read `counts` as it fills in; countCache keeps later updates cheap.
  const [counts, setCounts] = useState({});
  useEffect(() => {
    let live = true;
    deferIdle(() => {
      if (live) setCounts(countMap(docs, countCache.current));
    });
    return () => {
      live = false;
    };
  }, [docs]);
  // Character counts, cached the same way (character targets, history): never the whole book again.
  const charCache = useRef(new Map());
  const charsOf = useCallback((id, html) => {
    const hit = charCache.current.get(id);
    if (hit && hit.html === html) return hit.n;
    const n = htmlToText(html || '').length;
    charCache.current.set(id, { html, n });
    return n;
  }, []);

  // Notification when a document reaches its target (Project Targets → notify documents).
  useEffect(() => {
    if (!project || project.targets?.notifyDocuments === false) return;
    for (const n of flatten(project.tree)) {
      if (!n.target || n.targetNotify === false) continue;
      const cur = n.targetType === 'Characters' ? charsOf(n.id, docs[n.id]) : counts[n.id] || 0;
      const prev = prevTargetCounts.current[n.id];
      if (prev != null && targetCrossed(prev, cur, n.target) && typeof Notification !== 'undefined') new Notification(tr('ui.app.tinta_atinsa'), { body: `„${n.title}”: ${n.target}` });
      prevTargetCounts.current[n.id] = cur;
    }
  }, [counts]);

  const totals = useMemo(() => {
    if (!project) return { draft: 0, total: 0 };
    const trash = project.tree.find((n) => n.root === 'trash');
    const trashIds = new Set(flatten(trash.children).map((n) => n.id));
    let total = 0;
    for (const [id, c] of Object.entries(counts)) if (!trashIds.has(id)) total += c;
    // Targets count the whole Manuscript, or only what goes into Compile (Project Targets option).
    const onlyCompiled = Boolean(project.targets?.countOnlyCompiled);
    const counted = onlyCompiled ? compiledNodes(project.tree[0]) : flatten(project.tree[0].children || []);
    const tWords = counted.reduce((s, n) => s + (counts[n.id] || 0), 0);
    const tChars = counted.reduce((s, n) => s + charsOf(n.id, docs[n.id]), 0);
    const bodies = flatten(project.tree[0].children || []).filter(n => n.type === 'text');
    const manuscript = bodies.every(n => counts[n.id] !== undefined && docs[n.id] !== undefined)
      ? bodies.reduce((sum,n) => sum + counts[n.id], 0) : null;
    return { manuscript, draft: sumWords(project.tree[0], counts), total, tWords, tChars, draftChars: tChars };
  }, [project, counts, docs, charsOf]);

  // Session start by the reset rule: at every open, at midnight (kept across opens the same day),
  // or by hand (kept until "Reset session" in Project Targets).
  const sessionKey = dir ? `pneuma-session:${dir}` : null;
  const resetSession = useCallback(() => {
    const base = { date: new Date().toDateString(), words: totals.tWords || 0, chars: totals.tChars || 0 };
    try {
      if (sessionKey) localStorage.setItem(sessionKey, JSON.stringify(base));
    } catch {
      /* storage off: the session lasts while the window is open */
    }
    notified.current.session = false;
    setSessionStart(base);
  }, [sessionKey, totals.tWords, totals.tChars]);
  useEffect(() => {
    if (!project || sessionStart) return;
    const mode = project.targets?.sessionReset || 'midnight';
    let stored = null;
    try {
      stored = JSON.parse(localStorage.getItem(sessionKey) || 'null');
    } catch {
      /* unreadable */
    }
    if (stored && (mode === 'manual' || (mode === 'midnight' && stored.date === new Date().toDateString()))) setSessionStart(stored);
    else resetSession();
  }, [project, sessionStart, sessionKey, resetSession]);
  useEffect(() => {
    if ((project?.targets?.sessionReset || 'midnight') !== 'midnight' || !sessionStart) return undefined;
    const timer = setInterval(() => {
      if (sessionStart.date && sessionStart.date !== new Date().toDateString()) resetSession();
    }, 60000);
    return () => clearInterval(timer);
  }, [project?.targets?.sessionReset, sessionStart, resetSession]);
  const tg = project?.targets || {};
  const wpp = Number(tg.wordsPerPage) || 250;
  const draftValue = measure({ words: totals.tWords || 0, chars: totals.tChars || 0 }, tg.draftType || 'Words', wpp);
  // Session: deletions count against it only when the author allows negative counts.
  const ownSessionValue = measure(
    { words: sessionDelta(totals.tWords, sessionStart?.words, tg.allowNegative), chars: sessionDelta(totals.tChars, sessionStart?.chars, tg.allowNegative) },
    tg.sessionType || 'Words',
    wpp,
  );
  // Text written in the projects open in other windows (published through localStorage).
  const [otherSessionTick, setOtherSessionTick] = useState(0);
  useEffect(() => {
    if (!dir || !sessionStart) return undefined;
    publishSession(localStorage, dir, ownSessionValue);
    return undefined;
  }, [dir, sessionStart, ownSessionValue]);
  useEffect(() => {
    if (!dir) return undefined;
    const beat = setInterval(() => { publishSession(localStorage, dir, ownSessionValueRef.current); setOtherSessionTick((n) => n + 1); }, 30000);
    const onStorage = (e) => e.key && e.key.startsWith('pneuma-session-live:') && setOtherSessionTick((n) => n + 1);
    window.addEventListener('storage', onStorage);
    return () => { clearInterval(beat); window.removeEventListener('storage', onStorage); unpublishSession(localStorage, dir); };
  }, [dir]);
  const ownSessionValueRef = useRef(0);
  ownSessionValueRef.current = ownSessionValue;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const sessionValue = useMemo(() => (tg.sessionAllProjects && dir ? combinedSession(localStorage, dir, ownSessionValue) : ownSessionValue), [tg.sessionAllProjects, dir, ownSessionValue, otherSessionTick]);
  // Session target: typed in, or the words a day still needed to meet the deadline.
  const sessionTargetValue = useMemo(() => {
    if (!tg.sessionFromDeadline || (tg.sessionType || 'Words') !== (tg.draftType || 'Words')) return Number(tg.session) || 0;
    const plan = deadlinePlan({ draft: Number(tg.draft) || 0, deadline: tg.deadline, writingDays: tg.writingDays }, draftValue);
    return plan ? plan.perDay : Number(tg.session) || 0;
  }, [tg.sessionFromDeadline, tg.session, tg.sessionType, tg.draftType, tg.draft, tg.deadline, tg.writingDays, draftValue]);
  const unitName = (type) => (type === 'Characters' ? tr('ui.inspector.caractere') : type === 'Pages' ? tr('ui.targetsDialog.pagini') : tr('ui.inspector.cuvinte'));

  const totalsRef = useRef(totals);
  totalsRef.current = totals;
  const projectRef = useRef(project);
  projectRef.current = project;

  // now = record at once (before showing the history), returns the write's promise.
  const recordHistory = useCallback((now = false) => {
    clearTimeout(historyTimer.current);
    const write = () => {
      if (!dir || !api.recordHistory) return Promise.resolve();
      const pj = projectRef.current;
      const ds = docsNow();
      const chars = (ids) => ids.reduce((n, id) => n + charsOf(id, ds[id]), 0);
      let extra = {};
      if (pj) {
        const trash = new Set(flatten(pj.tree.find((n) => n.root === 'trash').children).map((n) => n.id));
        extra = { draftChars: chars(flatten(pj.tree[0].children).map((n) => n.id)), totalChars: chars(Object.keys(ds).filter((id) => !trash.has(id))) };
      }
      return api.recordHistory(dir, { ...totalsRef.current, ...extra }).catch(() => {});
    };
    if (now === true) return write();
    historyTimer.current = setTimeout(write, HISTORY_DELAY);
    return undefined;
  }, [api, dir, charsOf]);

  const writesInFlight = useRef(0);
  const flush = useCallback(async () => {
    for (const h of editorRefs.current.values()) h.flush?.();
    commitTyped();
    clearTimeout(timer.current);
    const items = [...pending.current.entries()];
    pending.current.clear();
    if (!items.length) return;
    writesInFlight.current++;
    let i = 0;
    try {
      for (; i < items.length; i += 1) {
        const [id, kind] = items[i][0].split('|');
        await api.writeDoc(dir, id, kind, items[i][1]);
      }
      setSaveState('salvat');
      if (queuedRef.current) {
        queuedRef.current = 0;
        setQueued(0);
        saveQueue(dir, null);
      }
      recordHistory();
    } catch (e) {
      // Keep the unwritten edits queued (unless newer text replaced them) so the next save retries them.
      for (const [k, html] of items.slice(i)) if (!pending.current.has(k)) pending.current.set(k, html);
      setSaveState(tr('ui.app.eroare_la_salvare'));
      // Only the first failure is reported; the queue then retries quietly until it gets through.
      if (!queuedRef.current) report(e);
      queuedRef.current = pending.current.size;
      setQueued(pending.current.size);
      // Kept on this computer too: closing the app while the folder is away loses nothing.
      saveQueue(dir, queueEntries());
      clearTimeout(retryTimer.current);
      retryTimer.current = setTimeout(() => flushRef.current?.(), RETRY_DELAY);
    } finally { writesInFlight.current--; }
  }, [api, dir, report, recordHistory, commitTyped]);

  const flushRef = useRef(null);
  flushRef.current = flush;
  // What the queue stores: the text and the disk version it was written over (for merging later).
  const queueEntries = () =>
    Object.fromEntries([...pending.current].map(([k, html]) => [k, { html, base: k.endsWith('|docs') ? diskDocs.current.get(k.split('|')[0]) : undefined }]));
  // Leaving a project: its unsent edits stay stored under its own folder and never follow into
  // the next project.
  const parkQueue = (fromDir) => {
    if (fromDir && pending.current.size) saveQueue(fromDir, queueEntries());
    pending.current.clear();
    clearTimeout(retryTimer.current);
    queuedRef.current = 0;
    setQueued(0);
  };
  const dirNowRef = useRef(null);

  // Text cache supplies the current renderer revision. Hashes are calculated on the
  // raw HTML only while the audit drawer is open, with stale versions never reused.
  const [reviewVersions, setReviewVersions] = useState({});
  const reviewNodes = useMemo(() => reviewPanel && project
    ? flatten(project.tree.find(n => n.root === 'draft')?.children || []).filter(n => n.type === 'text') : [], [reviewPanel, project?.tree]);
  const reviewDocs = useMemo(() => reviewNodes.flatMap(n => {
    const html = docs[n.id];
    if (typeof html !== 'string') return [];
    const known = reviewVersions[n.id];
    return [{ id: n.id, title: n.title, html,
      text: reviewPanel === 'audit' ? htmlToText(projectDocumentBody(n, html).html) : '',
      version: known?.html === html ? known.hash : undefined,
      dirty: pending.current.has(n.id + '|docs') || typed.current.has(n.id) }];
  }), [docs, reviewNodes, reviewPanel, reviewVersions]);
  useEffect(() => {
    setReviewPanel(null); setReviewSelection(null); setReviewLoadError(''); setReviewVersions({});
    auditReturnRef.current = null; setAuditReturn(null);
  }, [dir]);
  useEffect(() => {
    if (reviewPanel !== 'audit' || !globalThis.crypto?.subtle) return undefined;
    let active = true;
    const need = reviewNodes.filter(n => typeof docs[n.id] === 'string').map(n => [n.id, docs[n.id]]);
    Promise.all(need.map(async ([id, html]) => {
      const known = reviewVersions[id];
      if (known?.html === html) return [id, known];
      const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(html));
      return [id, { html, hash: Array.from(new Uint8Array(bytes), x => x.toString(16).padStart(2, '0')).join('') }];
    })).then(values => { if (active) setReviewVersions(Object.fromEntries(values)); }).catch(() => {});
    return () => { active = false; };
  }, [reviewPanel, reviewNodes, docs]);

  dirNowRef.current = dir;
  useEffect(() => {
    const back = () => flushRef.current?.();
    window.addEventListener('online', back);
    return () => {
      window.removeEventListener('online', back);
      clearTimeout(retryTimer.current);
    };
  }, []);

  // Documents edited since the last manual save (Settings: snapshot them on Ctrl+S).
  const changedSinceSave = useRef(new Set());
  const queueWrite = useCallback(
    (id, kind, html) => {
      pending.current.set(`${id}|${kind}`, html);
      if (kind === 'docs') changedSinceSave.current.add(id);
      setSaveState(tr('ui.app.se_salveaza'));
      clearTimeout(timer.current);
      timer.current = setTimeout(flush, Math.max(0.2, Number(settingsRef.current?.autosaveSec) || SAVE_DELAY / 1000) * 1000);
    },
    [flush],
  );

  useEffect(() => {
    const onUnload = (event) => {
      // Electron intercepts the native close in main.cjs and asks the renderer through the
      // three-button dialog below. Blocking beforeunload here would prevent that handshake.
      if (hasUnsavedChanges() && !api.windowCloseResponse) {
        event.preventDefault();
        event.returnValue = '';
        return;
      }
      flush();
    };
    window.addEventListener('beforeunload', onUnload);
    return () => window.removeEventListener('beforeunload', onUnload);
  }, [flush]);

  useEffect(() => {
    if (!api.onWindowCloseRequest || !api.windowCloseResponse) return undefined;
    return api.onWindowCloseRequest(async () => {
      const choice = await askUnsavedDecision();
      if (choice === 'save') {
        await flush();
        return api.windowCloseResponse('close');
      }
      if (choice === 'discard') {
        pending.current.clear();
        dropTyped();
        changedSinceSave.current.clear();
        authorBase.current.clear();
      }
      return api.windowCloseResponse(choice === 'cancel' ? 'cancel' : 'close');
    });
  }, [api, flush]);

  // Reload documents changed outside the app (AI agents via MCP, sync clients, the same folder
  // open on another computer). A document with unsaved local edits keeps the local text; the
  // version that arrived is kept as a snapshot and the writer is told (src/lib/syncGuard.js).
  useEffect(() => {
    if (!dir || !api.onProjectChanged) return undefined;
    api.watchProject(dir).catch(() => {});
    return api.onProjectChanged(async ({ dir: changedDir, files, offline, online }) => {
      if (changedDir !== dir) return;
      if (offline) {
        setOffline(true);
        return setToast(tr('ui.app.folder_indisponibil'));
      }
      if (online) {
        setOffline(false);
        setToast(tr('ui.app.folder_din_nou_disponibil'));
        flushRef.current?.(); // send what was queued while the folder was away
      }
      try {
        let refreshedProject;
        if (files.some((f) => f === 'project.json')) {
          const before = projectRef.current;
          const res = await (api.reloadProject ? api.reloadProject(dir) : api.openProject(dir));
          refreshedProject = res.project;
          if (projectRef.current === before) setProject(res.project);
          // A binder edit made while reading: the reloaded version is now the merge base, so the
          // edit is merged onto it here (saving the older copy would undo the outside change).
          else saveProject(mergeProject(before, projectRef.current, res.project));
        }
        const ids = files.map((f) => /^docs\/([A-Za-z0-9-]+)\.html$/.exec(f)).filter(Boolean).map((m) => m[1]);
        if (!ids.length) return;
        // Typing an editor has not handed over yet counts as a local edit too.
        for (const id of ids) for (const k of [id, `split:${id}`, `copy:${id}`]) editorRefs.current.get(k)?.flush?.();
        const time = new Date().toLocaleTimeString(uiLocale(), { hour: '2-digit', minute: '2-digit' });
        const { updated, merged, theirs, conflicts, clashes } = await pullExternalDocs({
          api,
          dir,
          ids,
          hasLocal: (id) => pending.current.has(`${id}|docs`),
          localHtml: (id) => pending.current.get(`${id}|docs`),
          baseHtml: (id) => diskDocs.current.get(id),
          merge: mergeDoc,
          label: tr('ui.app.versiunea_de_pe_celalalt_calculator', { time }),
        });
        for (const [id, html] of Object.entries(theirs)) diskDocs.current.set(id, html);
        if (Object.keys(merged).length) {
          setDocs((d) => ({ ...d, ...merged }));
          for (const [id, html] of Object.entries(merged)) {
            setEditorHtml(id, html, refreshedProject ? findNode(refreshedProject.tree, id) : undefined);
            queueWrite(id, 'docs', html);
          }
          setSaveState(tr('ui.app.imbinat_cu_celalalt_calculator'));
        }
        if (Object.keys(updated).length) {
          setDocs((d) => ({ ...d, ...updated }));
          for (const [id, html] of Object.entries(updated)) setEditorHtml(id, html, refreshedProject ? findNode(refreshedProject.tree, id) : undefined);
          setSaveState(tr('ui.app.actualizat_din_exterior'));
        }
        if (conflicts.length) {
          const titles = conflicts.map((id) => findNode(projectRef.current.tree, id)?.title || id);
          // Paragraph-level clashes: the writer chooses in the dialog, one document at a time.
          const first = conflicts.find((id) => clashes?.[id]);
          setToast(tr('ui.app.editat_in_doua_locuri', { titles: titles.join(', '), time }) + (first ? ` ${tr('ui.conflict.alege_jos')}` : ''));
          // Not opened by itself: a window popping up would take the keyboard while you type.
          if (first) setConflict({ id: first, title: findNode(projectRef.current.tree, first)?.title || first, pieces: clashes[first], html: merged[first] ?? docsNow()[first] });
        }
      } catch (e) {
        report(e);
      }
    });
  }, [api, dir, report]);

  // Conflict copies left by the sync client (OneDrive, Dropbox…) are never loaded: tell the writer.
  useEffect(() => {
    if (!dir || !api.syncConflicts) return;
    api
      .syncConflicts(dir)
      .then((list) => list?.length && setToast(tr('ui.app.copii_in_conflict', { files: list.slice(0, 5).join(', ') + (list.length > 5 ? ', …' : '') })))
      .catch(() => {});
  }, [api, dir]);

  // "Notify when target is reached" (Project Targets): once per session and per target.
  const notified = useRef({});
  useEffect(() => {
    if (!project || project.targets?.notify === false) return;
    const t = project.targets || {};
    const checks = [
      ['session', sessionTargetValue, sessionValue, tr('ui.app.ai_atins_tinta_sesiunii'), t.sessionType],
      ['draft', t.draft, draftValue, tr('ui.app.ai_atins_tinta_cartii'), t.draftType],
    ];
    if (!sessionStart) return;
    for (const [key, target, value, msg, type] of checks) {
      if (target > 0 && value >= target && !notified.current[key]) {
        notified.current[key] = true;
        setToast(`${msg}: ${value.toLocaleString(uiLocale())} ${unitName(type)}.`);
      }
    }
  }, [project, draftValue, sessionValue, sessionStart, sessionTargetValue]);

  // Remember UI state per project.
  useEffect(() => {
    if (dir) saveUi(dir, { selectedId, view, widths, showInspector, aiPanelMode, aiFloat, splitId, copyholder, paneLocks });
  }, [dir, selectedId, view, widths, showInspector, aiPanelMode, aiFloat, splitId, copyholder, paneLocks]);

  const saveProject = useCallback(
    (next) => {
      // Handlers that save twice before the next render (I-EDIT author text, then the
      // editorial stamp) must build on this version, not on the render-time one.
      projectRef.current = next;
      setProject(next);
      api.saveProject(dir, next).catch(report);
    },
    [api, dir, report],
  );

  const setTree = useCallback((tree) => saveProject({ ...project, tree }), [project, saveProject]);
  // Binder structure changes (add, move, trash, restore) are undoable with Ctrl+Z while the
  // binder has focus, as in aplicația de referință. Metadata edits made in between are preserved.
  const binderHistory = useRef(emptyHistory());
  const [renameId, setRenameId] = useState(null);
  const setTreeU = (tree) => {
    if (tree === project.tree) return;
    binderHistory.current = historyPush(binderHistory.current, project.tree, tree);
    setTree(tree);
  };
  const undoBinder = (redo = false) => {
    const res = (redo ? historyRedo : historyUndo)(binderHistory.current, project.tree);
    if (!res) {
      if ((redo ? binderHistory.current.future : binderHistory.current.past).length) {
        binderHistory.current = emptyHistory();
        setToast(tr('ui.app.nu_se_mai_poate_anula'));
      }
      return;
    }
    binderHistory.current = res.history;
    setTree(res.tree);
    if (selectedId && !findNode(res.tree, selectedId)) {
      const first = res.tree[0];
      setSelectedId(first.id);
      setSelectedIds(new Set([first.id]));
    }
  };
  useEffect(() => {
    binderHistory.current = emptyHistory();
  }, [dir]);

  const openResult = useCallback(
    async (res) => {
      if (!res) return;
      setRenameId(null);
      if (res.stats) {
        setImportStats({ ...res.stats, source: res.project.importReport?.source });
        setDialog('importReport');
      }
      const all = flatten(res.project.tree).filter((n) => !n.root);
      const ui = loadUi(res.dir);
      const firstText = flatten(res.project.tree[0].children).find((n) => n.type === 'text');
      const resume = ui.lastEdit;
      const edited = resume && flatten(res.project.tree[0].children).find(n => n.type === 'text' && n.id === resume.id);
      const start = edited ? edited.id : ui.selectedId && findNode(res.project.tree, ui.selectedId) ? ui.selectedId : firstText ? firstText.id : res.project.tree[0].id;
      const initial = all.find((n) => n.id === start && n.type === 'text') || null;
      const entries = initial ? [[initial.id, await api.readDoc(res.dir, initial.id, 'docs')]] : [];
      const cache = Object.fromEntries(entries);
      dropTyped();
      diskDocs.current = new Map(entries);
      // A queue left from a session closed while the folder was away: shown and sent now.
      if (dirNowRef.current && dirNowRef.current !== res.dir) parkQueue(dirNowRef.current);
      const left = loadQueue(res.dir);
      if (left) {
        const queuedIds = [...new Set(Object.entries(left)
          .filter(([key]) => key.endsWith('|docs'))
          .map(([key]) => key.split('|')[0])
          .filter((id) => cache[id] === undefined))];
        if (queuedIds.length) {
          const queuedDisk = await Promise.all(queuedIds.map(async (id) => [id, await api.readDoc(res.dir, id, 'docs').catch(() => '')]));
          for (const [id, html] of queuedDisk) cache[id] = html || '';
        }
        const ids = new Set(all.map((n) => n.id));
        let n = 0;
        for (const [k, item] of Object.entries(left)) {
          const [id, kind] = k.split('|');
          if (!ids.has(id)) continue; // deleted meanwhile: not recreated
          let html = typeof item === 'string' ? item : item?.html;
          if (typeof html !== 'string') continue;
          const base = typeof item === 'object' ? item.base : undefined;
          if (kind === 'docs') {
            // Changed on disk since (another computer): merged, never overwritten blindly.
            const disk = cache[id] ?? '';
            if (base !== undefined && disk !== base && disk !== html) {
              const r = mergeDoc(base, html, disk);
              html = r.html;
              if (r.conflicts) api.takeSnapshot(res.dir, id, tr('ui.app.versiunea_de_pe_celalalt_calculator', { time: '' })).catch(() => {});
            }
            cache[id] = html;
          }
          pending.current.set(k, html);
          n++;
        }
        if (n) {
          queuedRef.current = n; // cleared (with the stored copy) once written
          setQueued(n);
          setToast(tr('ui.sync.recuperat', { n }));
          setTimeout(() => flushRef.current?.(), 0);
        } else saveQueue(res.dir, null);
      }
      setDocs(cache);
      setDir(res.dir);
      setProject(res.project);
      setSelectedId(start);
      setSelectedIds(new Set([start]));
      setNav({ stack: [start], index: 0 });
      setView(edited ? 'editor' : ui.view || settingsRef.current?.defaultView || 'editor');
      if (ui.widths) setWidths(ui.widths);
      if (ui.aiPanelMode !== undefined) setAiPanelMode(Boolean(ui.aiPanelMode));
      if (ui.aiFloat) setAiFloat(ui.aiFloat);
      if (ui.showInspector !== undefined) setShowInspector(ui.showInspector);
      setSplitId(ui.splitId && findNode(res.project.tree, ui.splitId) ? ui.splitId : null);
      setPaneLocks(ui.paneLocks && typeof ui.paneLocks === 'object' ? { main: Boolean(ui.paneLocks.main), split: Boolean(ui.paneLocks.split) } : {});
      setSplitNav({ stack: [], index: -1 });
      setCopyholder(ui.copyholder?.id && findNode(res.project.tree, ui.copyholder.id) ? { id: ui.copyholder.id, editable: Boolean(ui.copyholder.editable) } : null);
      setSessionStart(null); // set from the first totals (sessionBaseline), by the project's reset rule
      const sOpen = settingsRef.current?.sharingSync || {};
      if (res.project.syncFolder && (res.project.syncAuto || sOpen.syncOnOpen) && api.syncAuto) {
        api.syncAuto(res.dir, { ...res.project, syncAuto: true, syncFormat: res.project.syncFormat || sOpen.format || 'rtf' }, 'open').then((r) => r?.action === 'in' && setToast(tr('ui.app.sincronizare_automata_x_actualizate_x', { length: r.updated.length, length1: r.created.length }))).catch(() => {});
      }
      // Anchor today's history at the counts on open, so the first save of the day is measured
      // from here. Deferred off the open's critical path: counting every document of a big book
      // here dominated the open stall (profilat — CPU profiler). By idle time the counts memo
      // has warmed countCache, so this reuses cached numbers instead of re-reading everything.
      deferIdle(() => {
        if (entries.length !== all.filter((n) => n.type === 'text').length) return;
        const countsAtOpen = {};
        for (const [id, h] of entries) {
          const hit = countCache.current.get(id);
          countsAtOpen[id] = hit && hit.html === h ? hit.n : wordCount(h);
        }
        const draftAtOpen = sumWords(res.project.tree[0], countsAtOpen);
        const trashIds = new Set(flatten(res.project.tree.find((n) => n.root === 'trash').children).map((n) => n.id));
        const totalAtOpen = Object.entries(countsAtOpen).reduce((s, [id, c]) => s + (trashIds.has(id) ? 0 : c), 0);
        api.recordHistory?.(res.dir, { draft: draftAtOpen, total: totalAtOpen }).catch(() => {});
      });
    },
    [api],
  );
  openResultRef.current = openResult;

  const closeProject = async () => {
    const choice = await askUnsavedDecision();
    if (choice === 'cancel') return;
    if (choice === 'save') await flush();
    if (choice === 'discard') {
      pending.current.clear();
      dropTyped();
      changedSinceSave.current.clear();
      authorBase.current.clear();
    }
    parkQueue(dir);
    if (project?.syncFolder && (project.syncAuto || settings?.sharingSync?.syncOnClose)) await api.syncAuto?.(dir, { ...withSyncDefaults(project), syncAuto: true }, 'close').catch(() => {});
    api.releaseProject?.().catch(() => {});
    setRenameId(null);
    setActiveCollectionId(null);
    setProject(null);
    setDir(null);
    dropTyped();
    setDocs({});
    setSelectedId(null);
    setSplitId(null);
  };

  const selected = project && selectedId ? findNode(project.tree, selectedId) : null;
  const documentOriginMap = useMemo(() => documentDisplayKinds(project?.tree), [project?.tree]);
  useEffect(() => {
    if (splitId) setSplitNav((h) => pushHistory(h, splitId));
    else setActivePane('main');
  }, [splitId]);
  const splitStep = (dir) => {
    const r = stepHistory(splitNav, dir, (id) => Boolean(findNode(project.tree, id)));
    if (!r) return;
    setSplitNav(r.h);
    setSplitId(r.id);
  };
  const splitJump = (index) => {
    const r = jumpHistory(splitNav, index);
    if (!r || !findNode(project.tree, r.id)) return;
    setSplitNav(r.h);
    setSplitId(r.id);
  };
  const mainJump = (index) => {
    const r = jumpHistory(nav, index);
    if (!r || !findNode(project.tree, r.id)) return;
    setNav(r.h);
    go(r.id, { push: false });
  };
  const titleOfNode = (id) => { const n = project && findNode(project.tree, id); return n ? n.title : null; };
  const toggleLockPane = (pane = activePaneRef.current) => setPaneLocks((l) => ({ ...l, [pane]: !l[pane] }));

  // --- View > Filter (aplicația de referință §11.4): narrows the corkboard / outliner to a flat list ---
  // The container being filtered: the selected folder, or the parent of the selected item.
  const viewFilterContainer =
    project && (view === 'corkboard' || view === 'outline')
      ? selected && selected.children
        ? selected
        : view === 'corkboard'
          ? findParent(project.tree, selectedId) || project.tree[0]
          : project.tree[0]
      : null;
  const filterNodes = useMemo(() => {
    if (!viewFilterContainer || !viewFilter.open) return null;
    // Draft scope needs the root kind of nodes without their own `.root`.
    const rootKind = viewFilterContainer.root || (project.tree.find((r) => findNode([r], viewFilterContainer.id)) || {}).root || null;
    return filterContainer(viewFilterContainer.children || [], {
      query: viewFilter.query,
      regex: viewFilter.regex,
      includeTextNotes: viewFilter.includeTextNotes,
      docs,
      notesById: filterNotes,
      draftScope: viewFilter.draftScope,
      compileScope: viewFilter.compileScope,
      meta: viewFilter.meta,
      rootKind,
    });
  }, [viewFilterContainer, viewFilter, docs, filterNotes, project?.tree]);
  // Text/notes search needs the documents and notes in memory; the filter searches
  // whatever is loaded until then.
  const patchViewFilter = (patch) => {
    setViewFilter((f) => ({ ...f, ...patch }));
    if (patch.includeTextNotes) loadAllDocs().catch(report);
  };
  useEffect(() => {
    if (!viewFilter.open || !viewFilter.includeTextNotes || !viewFilterContainer || !dir) return undefined;
    const ids = flatten(viewFilterContainer.children || []).map((n) => n.id).filter((id) => !(id in filterNotes));
    if (!ids.length) return undefined;
    let alive = true;
    Promise.all(ids.map((id) => Promise.resolve(api.readDoc(dir, id, 'notes')).then((h) => [id, h || ''], () => [id, ''])))
      .then((pairs) => alive && setFilterNotes((m) => ({ ...m, ...Object.fromEntries(pairs) })));
    return () => {
      alive = false;
    };
  }, [viewFilter.open, viewFilter.includeTextNotes, viewFilterContainer, dir, filterNotes]);

  const go = async (id, { push = true } = {}) => {
    await flush();
    setScrivList(null);
    // ADL T8: a user navigation to a media document opens the media viewer — arm its real focus.
    const target = findNode(project.tree, id);
    if (target && target.type === 'file' && target.media) mediaFocusArmed.current = true;
    setSelectedId(id);
    setSelectedIds(new Set([id]));
    if (push) {
      setNav((n) => {
        if (n.stack[n.index] === id) return n;
        const stack = [...n.stack.slice(0, n.index + 1), id].slice(-100);
        return { stack, index: stack.length - 1 };
      });
    }
  };

  const back = () => {
    if (nav.index <= 0) return;
    const id = nav.stack[nav.index - 1];
    setNav((n) => ({ ...n, index: n.index - 1 }));
    if (findNode(project.tree, id)) go(id, { push: false });
  };
  const forward = () => {
    if (nav.index >= nav.stack.length - 1) return;
    const id = nav.stack[nav.index + 1];
    setNav((n) => ({ ...n, index: n.index + 1 }));
    if (findNode(project.tree, id)) go(id, { push: false });
  };

  const onBinderSelect = (id, { ctrl, shift, alt }) => {
    if (alt && shift) {
      openCopyholder(id);
      return;
    }
    if (alt) {
      const node = findNode(project.tree, id);
      if (node && !node.root) openSplit(id);
      return;
    }
    if (ctrl) {
      setSelectedIds((s) => {
        const next = new Set(s);
        if (next.has(id) && next.size > 1) next.delete(id);
        else next.add(id);
        return next;
      });
      setSelectedId(id);
      return;
    }
    if (shift && selectedId) {
      const order = flatten(project.tree).map((n) => n.id);
      const [a, b] = [order.indexOf(selectedId), order.indexOf(id)].sort((x, y) => x - y);
      setSelectedIds(new Set(order.slice(a, b + 1)));
      return;
    }
    // Split editor: the click opens in the pane used last, unless it is locked in place.
    const target = routeSelection({ active: activePaneRef.current, locks: paneLocks, hasSplit: Boolean(splitId) && view === 'editor' });
    // Every usable pane is locked (🔒). A plain click can't change a locked pane, so say why and
    // glow the lock, instead of doing nothing silently — otherwise the binder looks broken.
    if (!target) { setToast(tr('ui.app.panou_blocat')); showHint('paneLock'); return; }
    if (target === 'split') {
      const node = findNode(project.tree, id);
      if (node && !node.root) flush().then(() => openSplit(id));
      return;
    }
    go(id);
  };

  // I-EDIT author text: paragraphs the writer changes by hand. authorBase holds, per document,
  // the text before the current run of hand edits; commitAuthor() diffs it against the newest
  // text, journals one row per changed chunk and records the new paragraphs as author text
  // (node.authorHashes). Programmatic writes (AI proposals, merges, replace) are not author text.
  const authorBase = useRef(new Map());
  const authorTimer = useRef(null);
  const [authorEvent, setAuthorEvent] = useState({ seq: 0 });
  const commitAuthor = (only, extra = {}) => {
    const ids = only ? [only].filter((id) => authorBase.current.has(id) || extra[id]) : [...authorBase.current.keys()];
    if (!only) clearTimeout(authorTimer.current);
    if (!ids.length || !dir) return;
    const pj = projectRef.current;
    const now = docsNow();
    let tree = pj.tree;
    const events = [];
    for (const id of ids) {
      const node = findNode(tree, id);
      const x = extra[id];
      const base = x ? x.base : authorBase.current.get(id);
      const after = x ? x.after : now[id] || '';
      if (!x) authorBase.current.delete(id);
      if (!node || base === undefined || base === after) continue;
      const chunks = diffParagraphs(base, after);
      if (!chunks.length) continue;
      const rows = journalRows(id, node.title, chunks);
      api.appendAuthorJournal?.(dir, rows).catch(report);
      const prev = node.authorHashes || [];
      // Edited in the I-EDIT preview: the author's words are what differs from the model's proposal.
      const own = x && x.authorFrom !== undefined ? diffParagraphs(x.authorFrom, after) : chunks;
      const next = updateAuthorHashes(prev, after, own.flatMap((c) => c.newHashes));
      if (next.length !== prev.length || next.some((h, i) => h !== prev[i])) tree = updateNode(tree, id, { authorHashes: next });
      events.push({ id, title: node.title, rows, chunks });
    }
    team.record(events);
    if (tree !== pj.tree) saveProject({ ...pj, tree });
    if (events.length) setAuthorEvent((e) => ({ seq: e.seq + 1, events }));
  };
  const commitAuthorRef = useRef(commitAuthor);
  commitAuthorRef.current = commitAuthor;
  const noteHandEdit = (id) => {
    if (!authorBase.current.has(id)) authorBase.current.set(id, docsNow()[id] ?? '');
    clearTimeout(authorTimer.current);
    authorTimer.current = setTimeout(() => commitAuthorRef.current(), AUTHOR_COMMIT_DELAY);
  };
  useEffect(() => {
    const onUnload = () => commitAuthorRef.current();
    window.addEventListener('beforeunload', onUnload);
    return () => {
      window.removeEventListener('beforeunload', onUnload);
      commitAuthorRef.current();
    };
  }, [dir]);

  const writeDocNow = (id, html, { hand = false } = {}) => {
    // A programmatic write closes the run of hand edits first: they stay the writer's.
    if (!hand && authorBase.current.has(id)) commitAuthor(id);
    typed.current.set(id, html);
    queueWrite(id, 'docs', html);
    clearTimeout(typedTimer.current);
    typedTimer.current = setTimeout(commitTyped, TYPED_COMMIT_DELAY);
  };
  // Content changed outside the editors (replace all, merge, AI, snapshots…): push it into every
  // open editor of that document — the main/Scrivenings one and the split pane — otherwise a
  // stale pane writes the old text back on its next edit.
  const setEditorHtml = (id, html, titleNode) => {
    editorRefs.current.get(id)?.setHtml(html, titleNode);
    editorRefs.current.get(`split:${id}`)?.setHtml(html, titleNode);
    editorRefs.current.get(`copy:${id}`)?.setHtml(html, titleNode);
  };
  // Same document open in both panes: an edit in one is pushed into the other editor.
  const writeSynced = (id, html, from) => {
    if (settings?.autoBacklinks) {
      const added = addedLinks(docsNow()[id], html);
      const pj = projectRef.current;
      const tree = added.length ? addBacklinks(pj.tree, id, added) : pj.tree;
      if (tree !== pj.tree) saveProject({ ...pj, tree });
    }
    noteHandEdit(id);
    writeDocNow(id, html, { hand: true });
    const others = [from !== 'main' && editorRefs.current.get(id), from !== 'split' && id === splitId && editorRefs.current.get(`split:${id}`), from !== 'copy' && editorRefs.current.get(`copy:${id}`)];
    for (const other of others) if (other && other.getHtml() !== html) other.setHtml(html);
  };

  // New items go after the selection (inside it when it is a folder), are selected and put in
  // rename mode in the binder (aplicația de referință); Enter on the title then moves the cursor to the editor.
  // The folder a new item lands in (same rule as insertNear).
  const parentForNew = (anchorId) => {
    const sel = anchorId && findNode(project.tree, anchorId);
    if (!sel) return project.tree[0];
    return sel.children ? sel : findParent(project.tree, anchorId);
  };
  // Template sheet -> new item fields + text, placeholders (<$date>, <$n>…) resolved.
  const fromTemplate = (tpl, parent) => {
    const { fields, ctx } = nodeFromTemplate(tpl, { siblings: parent?.children || [], author: project.author || settings?.authorName || '' });
    const resolve = (h) => resolveTemplatePlaceholders(h, ctx);
    return { fields, resolve };
  };
  const addItem = (type, title, html, anchorId = selectedId, opts = {}) => {
    const node = Object.assign(newNode(type, title), newNodeDefaults(project));
    // Nesting as in aplicația de referință: { inside: true } creates the item inside the target document.
    const parent = opts.inside && anchorId ? (findNode(project.tree, anchorId) || parentForNew(anchorId)) : parentForNew(anchorId);
    const tpl = type === 'text' && html == null && !title ? defaultTemplateFor(project, parent) : null;
    let tplHtml = null;
    if (tpl) {
      const { fields, resolve } = fromTemplate(tpl, parent);
      Object.assign(node, fields);
      const cached = docsNow()[tpl.id];
      if (cached != null) tplHtml = resolve(cached);
      else api.readDoc(dir, tpl.id, 'docs').then((h) => {
        if (!h) return;
        const r = resolve(h);
        setDocs((d) => ({ ...d, [node.id]: r }));
        setEditorHtml(node.id, r);
        api.writeDoc(dir, node.id, 'docs', r).catch(report);
      }).catch(report);
      api.readDoc(dir, tpl.id, 'notes').then((n) => n && api.writeDoc(dir, node.id, 'notes', resolve(n))).catch(report);
    }
    setTreeU(opts.inside && anchorId ? insertInside(project.tree, anchorId, node) : insertNear(project.tree, anchorId, node));
    if (!title && !tpl && !hideBinder) setRenameId(node.id);
    const content = html ?? tplHtml ?? (type === 'text' ? '<p></p>' : '');
    setDocs((d) => ({ ...d, [node.id]: content }));
    if (content) api.writeDoc(dir, node.id, 'docs', content).catch(report);
    go(node.id);
    if (view !== 'corkboard') setView('editor');
    return node;
  };

  // Puts the cursor in the editor of a document once it is mounted (after go()).
  const focusEditor = (id, tries = 10) => {
    const h = id && editorRefs.current.get(id);
    if (h?.focus) h.focus();
    else if (tries > 0) setTimeout(() => focusEditor(id, tries - 1), 50);
  };
  // Scrolls to and selects the first occurrence of `phrase` in the editor of `id`
  // once it is mounted (after go()); same retry pattern as focusEditor. Used by
  // Quick Search for text hits (manual §11.5); the handle's findText does the work.
  const revealText = (id, phrase, tries = 10) => {
    const h = id && editorRefs.current.get(id);
    if (h?.findText) h.findText(phrase);
    else if (tries > 0) setTimeout(() => revealText(id, phrase, tries - 1), 50);
  };
  const patchNode = (id, patch) => setTree(updateNode(project.tree, id, patch));
  const renameCanonicalTitle = async (id, title) => {
    const node = findNode(projectRef.current?.tree || [], id);
    if (!node || node.title === title) return;
    try {
      const currentHtml = docsNow()[id] ?? (!node.children && node.type !== 'file' && dir
        ? await api.readDoc(dir, id, 'docs') : '');
      const pj = projectRef.current;
      const live = findNode(pj?.tree || [], id);
      // The title or project may have changed while an unopened document was read.
      if (!live || live.title !== node.title) return;
      const patch = titleRenamePatch(live, title, docsNow()[id] ?? currentHtml);
      saveProject({ ...pj, tree: updateNode(pj.tree, id, patch) });
    } catch (e) { report(e); }
  };

  // Research files in the editor pane: view state (page, zoom, position, annotations) on node.media.
  const patchMedia = (id, p) => {
    const pj = projectRef.current;
    const n = pj && findNode(pj.tree, id);
    if (!n || !n.media) return;
    saveProject({ ...pj, tree: updateNode(pj.tree, id, { media: { ...n.media, ...p } }) });
  };
  // Appends HTML to an item's notes (and reloads the notes shown in the Inspector).
  const appendNotes = async (id, html) => {
    await flush();
    const old = (await api.readDoc(dir, id, 'notes')) || '';
    await api.writeDoc(dir, id, 'notes', `${old}${html}`);
    setNotesRev((r) => r + 1);
    if (id === selectedId && floatNotes !== null) setFloatNotes(`${old}${html}`);
  };
  // Timestamp from a player: into the text in the other pane when there is one, else into the media's notes.
  const insertTimestamp = (mediaId, sec) => {
    const otherId = selectedId === mediaId ? splitId : selectedId;
    const other = otherId && otherId !== mediaId ? findNode(project.tree, otherId) : null;
    const html = timestampHtml(sec);
    if (other && other.type !== 'file' && !other.children) {
      const h = editorRefs.current.get(`split:${otherId}`) || editorRefs.current.get(otherId);
      if (h?.insertHtmlAfter && h.insertHtmlAfter(html) !== false) return setToast(tr('ui.rmedia.timp_inserat', { time: formatTimestamp(sec) }));
    }
    appendNotes(mediaId, html).then(() => setToast(tr('ui.rmedia.timp_inserat', { time: formatTimestamp(sec) })), report);
  };
  // Shows a research file next to the text: the file goes to the split pane, the text stays in the main one.
  const openBeside = (mediaId) => {
    if (splitId === mediaId) return;
    openSplit(mediaId);
    mediaFocusArmed.current = true; // ADL T8: a user open — the split viewer takes the real focus
  };
  // Files dropped from the system on the binder are copied into the project and added to Research.
  const MAX_DROP_MB = 200;
  const dropFilesToResearch = async (fileList) => {
    const files = [...(fileList || [])];
    if (!files.length || !api.addMediaData) return;
    const items = [];
    for (const f of files) {
      if (f.size > MAX_DROP_MB * 1024 * 1024) {
        setToast(tr('ui.rmedia.prea_mare', { name: f.name, mb: MAX_DROP_MB }));
        continue;
      }
      const bytes = new Uint8Array(await f.arrayBuffer());
      items.push(await api.addMediaData(dir, f.name, bytes));
    }
    if (!items.length) return;
    const pj = projectRef.current;
    // P2: Project Settings > Folders > import folder when valid, else Research.
    const dest = importDestination(pj);
    let tree = pj.tree;
    for (const it of items) {
      const node = mediaNode(newNode, it);
      if (/^image\//.test(it.media.mime)) node.synopsisImage = it.media.file;
      tree = insertNear(tree, dest, node);
    }
    saveProject({ ...pj, tree });
    setToast(tr('ui.rmedia.adaugate', { count: items.length }));
    go(items[0].id);
    setView('editor');
  };
  // Research > Archive a web page: a local copy (HTML with its images inside) kept in the project.
  const archiveWebPage = async () => {
    const url = await uiPrompt(tr('ui.researchChat.pagina_web_adresa'), 'https://');
    if (!url || url === 'https://') return;
    try {
      const it = await api.archiveWebPage(dir, url);
      const pj = projectRef.current;
      saveProject({ ...pj, tree: insertNear(pj.tree, importDestination(pj), mediaNode(newNode, it)) });
      go(it.id);
      setView('editor');
    } catch (e) {
      report(e);
    }
  };

  const trashSelection = (requestedIds) => {
    let tree = project.tree;
    const ids = [...(Array.isArray(requestedIds) ? requestedIds : selectedIds.size ? selectedIds : [selectedId])].filter((id) => {
      const n = findNode(tree, id);
      return n && !n.root && !inTrash(id);
    });
    if (!ids.length) {
      if (selectedId && inTrash(selectedId)) setToast(tr('ui.app.elementul_e_deja_in_cos'));
      return;
    }
    const nextSel = selectionAfterRemoval(tree, ids);
    for (const id of ids) tree = moveToTrash(tree, id);
    setTreeU(tree);
    // like aplicația de referință: the selection moves to the neighbour, not into the trash
    const sel = nextSel && findNode(tree, nextSel) ? nextSel : tree[0].id;
    setSelectedId(sel);
    setSelectedIds(new Set([sel]));
  };
  // ADL T7: the engine surfaces read the row-delete action through this ref, so the `delete`
  // command registered once at mount always runs with the current selection (no stale capture).
  const trashRef = useRef(null);
  trashRef.current = trashSelection;

  // --- Batch A: binder and document commands ---
  const selectionList = () => (selectedIds.size ? [...selectedIds] : selectedId ? [selectedId] : []).filter((id) => {
    const n = findNode(project.tree, id);
    return n && !n.root;
  });
  const restoreSelection = (requestedIds) => {
    const tree = restoreManyFromTrash(project.tree, Array.isArray(requestedIds) ? requestedIds : selectionList());
    if (tree !== project.tree) setTreeU(tree);
    else setToast(tr('ui.app.selectia_nu_e_in_cos'));
  };
  const moveSelectionTo = (targetId) => setTreeU(moveManyInto(project.tree, selectionList(), targetId));
  const toggleSeparator = () => {
    let tree = project.tree;
    for (const id of selectionList()) tree = updateNode(tree, id, { separator: !findNode(tree, id).separator });
    setTree(tree);
  };
  // A part of a snapshot copied into the document at the cursor (SnapshotsPane).
  useEffect(() => {
    const onInsert = (e) => {
      const ed = activeTipTap();
      if (!ed || ed.isDestroyed) return setToast(tr('ui.mw.sc_no_editor'));
      ed.chain().focus().insertContent(e.detail?.html || '').run();
      return undefined;
    };
    window.addEventListener('pneuma:insert-html', onInsert);
    return () => window.removeEventListener('pneuma:insert-html', onInsert);
  });
  // Scratchpad note → project: a new document in a folder, or appended to the selected document.
  const scratchToProject = ({ title, html, mode, folderId }) => {
    if (!project) return;
    if (mode === 'append') {
      const target = selected && !selected.children && !selected.root ? selected : null;
      if (!target) return setToast(tr('ui.p11.sp_no_doc'));
      const next = appendHtml(docs[target.id], html);
      writeDocNow(target.id, next);
      setEditorHtml(target.id, next);
      return setToast(tr('ui.p11.sp_appended', { title: target.title }));
    }
    const parent = (folderId && findNode(project.tree, folderId)) || findNode(project.tree, project.inboxFolder || '') || project.tree.find((n) => n.root === 'research');
    const node = newNode('text', title || tr('ui.app.din_scratchpad'));
    setTree(updateNode(project.tree, parent.id, { children: [...(parent.children || []), node] }));
    setDocs((d) => ({ ...d, [node.id]: html }));
    api.writeDoc(dir, node.id, 'docs', html).catch(report);
    return setToast(tr('ui.app.trimis_in_x', { title: parent.title }));
  };
  const scratchToProjectRef = useRef(scratchToProject);
  scratchToProjectRef.current = scratchToProject;
  useEffect(() => (api.onScratchReceive ? api.onScratchReceive((p) => scratchToProjectRef.current(p)) : undefined), [api]);
  // Quick text statistics: the editor's selection, or the whole current document.
  const [statsPassage,setStatsPassage] = useState('');
  const textStatsSource = useCallback(() => {
    const ed = activeTipTap();
    if (!ed || ed.isDestroyed) return { text: '', selection: false };
    const { from, to, empty } = ed.state.selection;
    return empty ? { text: ed.state.doc.textBetween(0, ed.state.doc.content.size, '\n\n'), selection: false } : { text: ed.state.doc.textBetween(from, to, '\n\n'), selection: true };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId]);
  // Linguistic Focus: highlight style colours the chosen words instead of fading the rest.
  useEffect(() => {
    const on = Boolean(editorView.posFocus) && editorView.posStyle === 'highlight';
    document.body.classList.toggle('lf-highlight', on);
    if (editorView.posColor) document.body.style.setProperty('--lf-color', editorView.posColor);
    else document.body.style.removeProperty('--lf-color');
  }, [editorView.posFocus, editorView.posStyle, editorView.posColor]);
  const revealInBinder = () => {
    if (!selectedId) return;
    setHideBinder(false);
    setActiveCollectionId(null);
    setRevealId(null);
    setTimeout(() => setRevealId(selectedId), 0);
  };
  const hoistSelection = () => {
    const n = selected && (selected.children ? selected : findParent(project.tree, selected.id));
    if (n) setHoistId(n.id);
  };
  const toggleFullScreen = () => (api.toggleFullScreen ? api.toggleFullScreen().catch(report) : document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.());
  const openMediaExternal = () => {
    const file = selected?.media?.file;
    if (file && api.openMediaExternal) api.openMediaExternal(dir, file).catch(report);
  };
  const selectionHtml = () => {
    const ed = (editorRefs.current.get(activeId.current) || editorRefs.current.get(selectedId))?.editor;
    if (!ed || ed.state.selection.empty) return '';
    return getHTMLFromFragment(ed.state.selection.content().content, ed.schema);
  };
  const appendSelectionTo = async (targetId) => {
    const html = selectionHtml();
    if (!html) return setToast(tr('ui.app.selecteaza_mai_intai_un_text'));
    await flush();
    const current = docsNow()[targetId] ?? (await api.readDoc(dir, targetId, 'docs'));
    const next = appendHtml(current, html);
    writeDocNow(targetId, next);
    setEditorHtml(targetId, next);
    setToast(tr('ui.app.selectia_a_fost_adaugata_la', { v0: findNode(project.tree, targetId)?.title }));
  };
  const openScrivenings = (title, ids) => {
    if (!ids.length) return setToast(tr('ui.app.nimic_de_afisat_in_scrivenings'));
    setScrivList({ title, ids });
    setView('editor');
  };
  const selectedText = () => (editorRefs.current.get(activeId.current) || editorRefs.current.get(selectedId))?.getSelectionText() || '';
  // Read aloud from the right-click menu (uses the local Mihai voice when installed, else system voices).
  // Motoarele online (directivă autor 2026-11-10): dictare cloud + voce Speechify, pentru
  // calculatoare slabe. Disponibile doar când serviciul e configurat (cheia în registry).
  const [speechReady, setSpeechReady] = useState({ speechify: false, stt: false });
  useEffect(() => {
    let alive = true;
    const check = () => api.servicesStatus?.().then((st) => { if (alive) setSpeechReady({ speechify: Boolean(st?.services?.speechify?.configured), stt: Boolean(st?.services?.stt?.configured) }); }).catch(() => {});
    check();
    const off = api.onServicesChanged?.(check);
    return () => { alive = false; off?.(); };
  }, [api]);
  const reader = useReader(api, { ttsEngine: settings?.ttsEngine || 'auto', speechifyReady: Boolean(speechReady.speechify), onMessage: (m) => setToast(m) });
  const wholeDocText = () => (editorRefs.current.get(activeId.current) || editorRefs.current.get(selectedId))?.getText?.() || '';
  const textFromCursor = () => {
    const ed = (editorRefs.current.get(activeId.current) || editorRefs.current.get(selectedId))?.editor;
    if (!ed) return wholeDocText();
    const seg = ed.state.doc.textBetween(ed.state.selection.to, ed.state.doc.content.size, '\n\n').trim();
    return seg || wholeDocText();
  };
  // Read-aloud scopes at the cursor: the current paragraph, and the sentence around the cursor.
  const paragraphAtCursor = () => {
    const ed = (editorRefs.current.get(activeId.current) || editorRefs.current.get(selectedId))?.editor;
    return ed ? String(ed.state.selection.$from.parent.textContent || '').trim() : '';
  };
  const sentenceAtCursor = () => {
    const ed = (editorRefs.current.get(activeId.current) || editorRefs.current.get(selectedId))?.editor;
    if (!ed) return '';
    const { $from } = ed.state.selection;
    const text = $from.parent.textBetween(0, $from.parent.content.size, '\n', '￼');
    const off = $from.parentOffset;
    for (const m of text.matchAll(/[^.!?…]+[.!?…]*/g)) if (off >= m.index && off <= m.index + m[0].length) return m[0].trim();
    return text.trim();
  };
  // The whole manuscript (every document set to Include in Compile), in order.
  const bookText = async () => (await manuscriptDocs()).map((d) => d.text || '').filter(Boolean).join('\n\n');
  const openWeb = (url) => (api.openLink ? api.openLink(url).catch(report) : window.open(url, '_blank', 'noopener'));
  // Word or phrase lookups; translation takes the whole selection, dictionaries a short phrase.
  const lookupWord = (kind) => {
    const text = selectedText().trim();
    if (!text) return showSelectionHint();
    const url = lookupUrl(kind, text, { from: settings.translateFrom || 'auto', to: settings.translateTo || 'ro' });
    if (!url) return setToast(tr('ui.app.selectie_prea_lunga'));
    return openWeb(url);
  };
  const aiOnSelection = (action) => {
    if (!aiEnabled) return setToast(tr('ui.app.ai_oprit'));
    setShowAi(true);
    setAiRequest((r) => ({ action, n: (r?.n || 0) + 1 }));
    return undefined;
  };
  // NotebookLM has no search link: the selection goes to the clipboard and the notebook opens.
  const askNotebookLm = async () => {
    const text = selectedText().trim();
    if (!text) return setToast(tr('ui.app.selecteaza_un_cuvant'));
    try {
      await navigator.clipboard.writeText(text);
      await api.nlmOpen();
      setToast(tr('ui.app.nlm_lipeste'));
    } catch (e) {
      report(e);
    }
    return undefined;
  };
  // NotebookLM follow-up interrogation (karma-nlm-doctrina style): ask the configured notebook
  // about the selected expression, letting it ask follow-ups until it has a usable answer, then
  // show that answer (with its citations) and copy it to the clipboard. Optional: only wired when
  // a notebook is configured and the notebooklm-mcp server is available.
  // NotebookLM pe tot documentul (directivă autor 2026-11-10): întreabă notebook-ul despre
  // documentul activ; răspunsul cu citări se salvează ca document nou în Cercetare.
  const askNotebookLmAboutDoc = async () => {
    if (!aiEnabled) return setToast(tr('ui.app.ai_oprit'));
    if (!api.nlmAsk) return undefined;
    const doc = editorRefs.current.get(activeId.current) || editorRefs.current.get(selectedId);
    const title = findNode(project.tree, activeId.current || selectedId)?.title || '';
    const text = doc?.getText?.() || '';
    if (!text.trim()) return setToast(tr('ui.aiPanel.documentul_e_gol_scrie_ceva'));
    setToast(tr('ui.app.nlm_intreb'));
    try {
      const question = tr('ui.app.nlm_intrebare_document', { title });
      const res = await api.nlmAsk(question);
      const answer = String(res?.answer || '').trim();
      if (!answer) return setToast(tr('ui.app.nlm_fara_raspuns'));
      const cites = (res.references || []).map((r) => `- ${r.title || r.id || 'sursă'}`).join('\n');
      const html = '<h1>' + title + ' — NotebookLM</h1><p><strong>Întrebare:</strong> ' + question.replace(/</g, '&lt;') + '</p>' + textToHtml(answer) + (cites ? '<p class="muted"><em>Citări:</em><br>' + cites.replace(/\n/g, '<br>') + '</p>' : '');
      const ids = await addResearchDocs([{ title: title + ' — NotebookLM', html }], '', { toImportFolder: false });
      if (ids[0]) { go(ids[0]); setToast(tr('ui.app.nlm_salvat_cercetare')); }
    } catch (e) { report(e); }
    return undefined;
  };
  // Studio NotebookLM: funcțiile cloud (Audio/Video/MindMap/Rapoarte/Slide/Live) rulează în
  // fereastra NotebookLM logged-in — deschidem fereastra; automatizarea UI Google rămâne manuală.
  const openNotebookStudio = (feature) => {
    if (!api.nlmOpen) return undefined;
    api.nlmOpen().then(() => setToast(tr('ui.app.nlm_studio', { feature }))).catch(report);
    return undefined;
  };
  const consultNotebookLm = async () => {
    if (!aiEnabled) return setToast(tr('ui.app.ai_oprit'));
    if (!api.nlmConsult) return undefined;
    const text = selectedText().trim();
    if (!text) return setToast(tr('ui.app.selecteaza_un_cuvant'));
    setToast(tr('ui.app.nlm_intreb'));
    try {
      const question = tr('ui.app.nlm_intrebare_doctrina', { term: text });
      const res = await api.nlmAsk(question);
      const answer = String(res?.answer || '').trim();
      if (!answer) return setToast(tr('ui.app.nlm_fara_raspuns'));
      try { await navigator.clipboard.writeText(answer); } catch { /* clipboard blocked */ }
      const n = (res.references || []).length;
      setToast(tr('ui.app.nlm_raspuns', { answer: answer.slice(0, 200), n }));
    } catch (e) {
      report(e);
    }
    return undefined;
  };
  // In-app translation (DeepL / Google) and grammar check (LanguageTool) of the selection; the
  // keys stay in the main process. The editor that held the selection receives the result.
  // The document range holding exactly `source` (the trimmed selection), so the result replaces
  // that text and not the spaces around it nor wherever the caret is when the user clicks Replace.
  const serviceRange = (ed, source) => {
    if (!ed) return null;
    let { from, to } = ed.state.selection;
    const text = (a, b) => ed.state.doc.textBetween(a, b, '\n\n'); // as Editor getSelectionText
    while (from < to && /^\s/.test(text(from, Math.min(from + 1, to)))) from += 1;
    while (to > from && /\s$/.test(text(Math.max(to - 1, from), to))) to -= 1;
    return text(from, to) === source ? { from, to } : null;
  };
  // Puts `text` in place of the range captured by runService (when it still holds the source).
  // One line keeps the formatting of the range; grammar `edits` change only the corrected spans.
  const applyServiceText = (sr, text, after = false, edits = null) => {
    const ed = sr.handle?.editor;
    if (!ed) return;
    const { range, source } = sr;
    const ok = range && range.to <= ed.state.doc.content.size && ed.state.doc.textBetween(range.from, range.to, '\n\n') === source;
    if (!ok) return setToast(tr('ui.app.textul_s_a_schimbat'));
    if (edits && applyTextEdits(ed, range, source, edits)) return undefined;
    if (!/[\r\n]/.test(text)) return void replaceRangeText(ed, range, text, after);
    const at = after ? { from: range.to, to: range.to } : range;
    ed.chain().focus().insertContentAt(at, textToHtml(text)).run();
    return undefined;
  };
  // Audit 2: Insert > Special Characters and Ctrl+Space completion from the project's list.
  const activeTipTap = () => (editorRefs.current.get(activeId.current) || editorRefs.current.get(selectedId))?.editor || null;
  const insertSpecialChar = (ch) => {
    const ed = activeTipTap();
    if (!ed || ed.isDestroyed) return setToast(tr('ui.mw.sc_no_editor'));
    ed.chain().focus().insertContent(ch).run();
    return undefined;
  };
  const autoCompleteWord = () => {
    const ed = activeTipTap();
    if (!ed || ed.isDestroyed) return setToast(tr('ui.mw.sc_no_editor'));
    const { from, empty, $from } = ed.state.selection;
    if (!empty) return undefined;
    const prefix = wordBefore($from.parent.textBetween(0, $from.parentOffset, undefined, '￼'));
    const matches = completeFromList(projectRef.current?.autoComplete || [], prefix);
    if (!prefix || !matches.length) return setToast(tr('ui.mw.ac_none', { w: prefix }));
    ed.chain().focus().insertContentAt(from, completionSuffix(matches[0], prefix)).run();
    return undefined;
  };
  const autoCompleteRef = useRef(autoCompleteWord);
  autoCompleteRef.current = autoCompleteWord;
  useEffect(() => {
    const onKey = (e) => {
      if (e.ctrlKey && !e.altKey && !e.metaKey && e.code === 'Space' && e.target.closest?.('.ProseMirror')) {
        e.preventDefault();
        autoCompleteRef.current();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);
  // Page View "setup" size follows File > Page Setup (paper, orientation, margins).
  useEffect(() => {
    const vars = pageViewVars(project?.pageSetup);
    for (const [k, v] of Object.entries(vars)) document.documentElement.style.setProperty(k, v);
  }, [project?.pageSetup]);
  const runService = async (kind, service) => {
    const handle = editorRefs.current.get(activeId.current) || editorRefs.current.get(selectedId);
    const source = (handle?.getSelectionText() || '').trim();
    if (!source) return showSelectionHint();
    const range = serviceRange(handle.editor, source);
    const label = kind === 'grammar' ? 'LanguageTool' : service === 'google' ? 'Google Translate' : 'DeepL';
    setToast(tr('ui.services.lucrez', { service: label }));
    try {
      const result = kind === 'grammar'
        ? { kind, ...(await api.checkGrammar({ text: source, language: settings.grammarLanguage || 'auto' })) }
        : { kind, ...(await api.translateText({ service, text: source })) };
      // Translation replaces the selection in place (like the DeepL plugins in VS Code / Obsidian);
      // Ctrl+Z undoes it. Grammar still opens the review popover so each correction can be checked.
      if (kind === 'translate' && result.text != null) {
        applyServiceText({ source, handle, range }, result.text);
        const msg = tr('ui.services.tradus', { service: label });
        setToast(msg);
        setTimeout(() => setToast((t) => (t === msg ? '' : t)), 2500);
      } else {
        // Ancorat în pagină: popoverul apare lângă selecție, nu ca fereastră modală.
        let pos = null;
        try {
          const dom = handle.editor.view.domAtPos(range.to);
          const el = dom.node.nodeType === 1 ? dom.node : dom.node.parentElement;
          const r = el.getBoundingClientRect();
          pos = { x: Math.min(r.left + 24, window.innerWidth - 420), y: Math.min(r.bottom + 8, window.innerHeight - 260) };
        } catch { pos = { x: 120, y: 140 }; }
        setServiceResult({ source, result, handle, range, anchored: true, pos });
        setToast('');
      }
    } catch (e) {
      setToast('');
      const msg = String(e?.message || '');
      if (/Pune cheia|cheia nu e acceptată|Setări.*Servicii|conectat cu Google/i.test(msg)) {
        setToast(msg);
        showServiceHint(service === 'google' ? 'googleTranslate' : kind === 'grammar' ? 'languagetool' : 'deepl');
      } else report(e);
    }
    return undefined;
  };
  // In-app synonyms (sinonimul.ro): fetch the word's synonyms and show them as chips; clicking one
  // replaces the selected word in place (same mechanism as the in-app translation).
  const synonymsInApp = async (word = null) => {
    const handle = editorRefs.current.get(activeId.current) || editorRefs.current.get(selectedId);
    const source = String(word || (handle?.getSelectionText() || '')).trim();
    if (!source) return showSelectionHint();
    if (word) {
      // Cuvinte apropiate din popover: re-căutare directă, fără selecție în editor.
      setToast(tr('ui.services.lucrez', { service: 'sinonimul.ro' }));
      try {
        const res = await api.fetchSynonyms(source);
        setServiceResult({ source, result: { kind: 'synonyms', word: res.word, synonyms: res.synonyms, related: res.related || [] }, handle, anchored: true, pos: serviceResult?.pos || { x: 140, y: 160 } });
        setToast('');
      } catch (e) {
        setServiceResult({ source, result: { kind: 'error', message: e.message }, handle, anchored: true, pos: serviceResult?.pos || { x: 140, y: 160 }, retry: () => synonymsInApp(source) });
        setToast('');
      }
      return undefined;
    }
    const range = serviceRange(handle.editor, source);
    setToast(tr('ui.services.lucrez', { service: 'sinonimul.ro' }));
    try {
      const res = await api.fetchSynonyms(source);
      let pos = null;
        try {
          const dom = handle.editor.view.domAtPos(range.to);
          const el = dom.node.nodeType === 1 ? dom.node : dom.node.parentElement;
          const r = el.getBoundingClientRect();
          pos = { x: Math.min(r.left + 24, window.innerWidth - 420), y: Math.min(r.bottom + 8, window.innerHeight - 260) };
        } catch { pos = { x: 120, y: 140 }; }
        setServiceResult({ source, result: { kind: 'synonyms', word: res.word, synonyms: res.synonyms, related: res.related || [] }, handle, range, anchored: true, pos });
      setToast('');
    } catch (e) {
      // ADL §12: eroarea LA CAUZĂ — popover ancorat cu mesaj și Reîncearcă.
      let pos = { x: 120, y: 140 };
      try {
        const dom = handle.editor.view.domAtPos(range.to);
        const el = dom.node.nodeType === 1 ? dom.node : dom.node.parentElement;
        const r = el.getBoundingClientRect();
        pos = { x: Math.min(r.left + 24, window.innerWidth - 420), y: Math.min(r.bottom + 8, window.innerHeight - 260) };
      } catch { pos = { x: 120, y: 140 }; }
      setServiceResult({ source, result: { kind: 'error', message: e.message }, handle, range, anchored: true, pos, retry: () => synonymsInApp() });
      setToast('');
    }
    return undefined;
  };
  const searchProjectFor = () => {
    const text = selectedText().trim();
    if (!text) return setToast(tr('ui.app.selecteaza_un_cuvant'));
    setFindSeed(text.slice(0, 200));
    setDialog('find');
    return undefined;
  };
  // Research panel: passages from the project's own documents and notes; with AI, an answer citing them.
  const researchSelection = (mode) => {
    const text = selectedText().trim();
    if (!text) return setToast(tr('ui.app.selecteaza_un_cuvant'));
    setShowResearch(true);
    setResearchRequest((r) => ({ q: text.slice(0, 500), mode, n: (r?.n || 0) + 1 }));
    return undefined;
  };
  // Translator's glossary: the term goes to the "Glosar…" research document (created when missing).
  const addToGlossary = async () => {
    const term = selectedText().trim().replace(/\s+/g, ' ');
    if (!term) return setToast(tr('ui.app.selecteaza_un_cuvant'));
    if (term.length > 120) return setToast(tr('ui.app.selectie_prea_lunga'));
    const found = findGlossaryDoc(project);
    const research = found.research;
    let node = found.node;
    const line = glossaryEntryHtml(term);
    try {
      if (node) {
        const html = docsNow()[node.id] ?? ((await api.readDoc(dir, node.id, 'docs')) || '');
        if (glossaryHasTerm(html, term)) return setToast(tr('ui.app.deja_in_glosar', { term }));
        const next = html + line;
        setDocs((d) => ({ ...d, [node.id]: next }));
        setEditorHtml(node.id, next);
        await api.writeDoc(dir, node.id, 'docs', next);
      } else {
        node = newNode('text', tr('ui.app.glosar'));
        setTree(updateNode(project.tree, research.id, { children: [...(research.children || []), node] }));
        setDocs((d) => ({ ...d, [node.id]: line }));
        await api.writeDoc(dir, node.id, 'docs', line);
      }
      setToast(tr('ui.app.adaugat_in_glosar', { term, title: node.title }));
    } catch (e) {
      report(e);
    }
    return undefined;
  };
  const autoSynopsisSelection = async () => {
    let tree = project.tree;
    let n = 0;
    for (const id of selectionList()) {
      const node = findNode(tree, id);
      if (node.type !== 'text') continue;
      const html = docsNow()[id] ?? (await api.readDoc(dir, id, 'docs'));
      const syn = autoSynopsis(htmlToText(html || ''));
      if (syn) {
        tree = updateNode(tree, id, { synopsis: syn });
        n += 1;
      }
    }
    setTree(tree);
    setToast(tr('ui.app.sinopsis_generat_pentru_x_documente', { n: n }));
  };
  const snapshotSelection = async (requestedIds) => {
    await flush();
    const stamp = `Snapshot ${new Date().toLocaleString(uiLocale())}`;
    const ids = (Array.isArray(requestedIds) ? requestedIds : selectionList()).filter((id) => findNode(project.tree, id)?.type === 'text' && !inTrash(id));
    for (const id of ids) await api.takeSnapshot(dir, id, stamp);
    setToast(tr('ui.app.snapshot_salvat_pentru_x_documente', { length: ids.length }));
    refreshSnapCounts();
  };
  // Snapshot counts per document (Binder mark, Snapshots Manager), refreshed after snapshot changes.
  const [snapCounts, setSnapCounts] = useState({});
  const snapRequest = useRef(0);
  useEffect(() => { setSnapCounts({}); snapRequest.current++; }, [dir]);
  const refreshSnapCounts = useCallback(async () => {
    const request = ++snapRequest.current;
    if (!dir || !project) return;
    try {
      if (api.snapshotCounts) {
        const counts = await api.snapshotCounts(dir);
        if (request === snapRequest.current && dirNowRef.current === dir) setSnapCounts(counts || {});
        return;
      }
      const out = {};
      for (const n of flatten(project.tree)) {
        if (n.type !== 'text') continue;
        const list = await api.listSnapshots(dir, n.id);
        if (list.length) out[n.id] = { count: list.length, last: list.reduce((m, x) => (x.date > m ? x.date : m), '') };
      }
      if (request === snapRequest.current && dirNowRef.current === dir) setSnapCounts(out);
    } catch {
      /* the mark is a hint only */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, dir, project?.tree]);
  // Automatic snapshots (split, merge, replace…) change the project too: refresh shortly after.
  useEffect(() => {
    const t = setTimeout(refreshSnapCounts, 600);
    return () => clearTimeout(t);
  }, [refreshSnapCounts]);
  const takeSnapshotOf = async (id, name) => {
    await flush();
    await api.takeSnapshot(dir, id, name).catch(report);
    setToast(tr('ui.snap.saved'));
    refreshSnapCounts();
  };
  const ensureSaved = async () => {
    await flush();
    if (pending.current.size || typed.current.size || writesInFlight.current) throw Error(tr('menu.fileSwitchPending'));
  };
  const saveCommand = async () => {
    const ids = [...changedSinceSave.current];
    await ensureSaved();
    changedSinceSave.current.clear();
    setToast((uiLocale().startsWith('en')?'Project saved · ':'Proiect salvat · ')+dir);
    if (!settings?.snapshotOnSave || !ids.length) return;
    const title = tr('ui.snap.manual_save');
    for (const id of ids) if (findNode(project.tree, id)?.type === 'text') await api.takeSnapshot(dir, id, title).catch(report);
    refreshSnapCounts();
  };
  const swapPanes = () => {
    if (!splitId || !selectedId) return;
    const a = selectedId;
    go(splitId);
    setSplitId(a);
  };
  // Layouts (Window > Saved layouts…, aplicația de referință §12.3): named window arrangements kept at
  // application level (settings.layouts), so they are offered in every project. The payload
  // captures only arrangement — never selectedId (project content, not layout); persistence of
  // the applied values continues through the existing saveUi effect.
  const saveLayouts = async (layouts) => {
    await api.setSettings({ layouts });
    setSettings(await api.getSettings());
  };
  const toggleView = (key) => setEditorView({ ...editorView, [key]: !editorView[key] });
  // Zoom of the pane used last (the split pane keeps its own).
  const zoomPane = () => (splitId ? activePaneRef.current : 'main');
  const setZoom = (z, pane = zoomPane()) => setEditorView(withPaneZoom(editorViewRef.current, pane, z));
  const curZoom = (pane = zoomPane()) => paneZoom(editorViewRef.current, pane);
  const editorViewRef = useRef(editorView);
  editorViewRef.current = editorView;
  // Ctrl + mouse wheel over the text: larger / smaller text (the page keeps its width).
  useEffect(() => {
    const onWheel = (e) => {
      if (!(e.ctrlKey || e.metaKey) || !e.target.closest?.('.page')) return;
      e.preventDefault();
      const pane = e.target.closest('.pane.second') ? 'split' : 'main';
      setZoom(curZoom(pane) + (e.deltaY < 0 ? 10 : -10), pane);
    };
    window.addEventListener('wheel', onWheel, { passive: false });
    return () => window.removeEventListener('wheel', onWheel);
  });

  // --- Split at cursor (Ctrl+K) and Merge (Ctrl+Shift+M) ---
  // Layouts (Window > Layouts): named combinations of views and panels.
  const saveLayout = async () => {
    const name = await uiPrompt(tr('ui.p11.ly_name'), `Layout ${(settings.layouts || []).length + 1}`);
    if (!name) return;
    const layout = captureLayout(name, currentLayoutState());
    const layouts = upsertLayout(settings.layouts, layout);
    await api.setSettings({ layouts });
    setSettings(await api.getSettings());
    setToast(`Layout „${name}” salvat.`);
  };
  // Everything a layout keeps: views, panels, widths, split, outliner columns, the board's mode.
  const currentLayoutState = () => {
    let outlinerColumns;
    try { outlinerColumns = JSON.parse(localStorage.getItem(OUTLINER_COLUMNS_KEY) || 'null') || undefined; } catch { /* none */ }
    const board = selected && selected.children ? selected : selectedId ? findParent(project.tree, selectedId) : null;
    return { view, showInspector, showAi, showEditorial, aiPanelMode, aiFloat, hideBinder, widths, editorView, splitId, copyholder, outlinerColumns, cork: board?.cork ? { folderId: board.id, ...board.cork } : undefined };
  };
  const [layoutRev, setLayoutRev] = useState(0);
  const applyLayout = (l) => {
    if (Array.isArray(l.outlinerColumns)) {
      try { localStorage.setItem(OUTLINER_COLUMNS_KEY, JSON.stringify(l.outlinerColumns)); } catch { /* not critical */ }
      setLayoutRev((n) => n + 1);
    }
    if (l.cork && l.cork.folderId && findNode(project.tree, l.cork.folderId)) {
      const { folderId, ...board } = l.cork;
      setTree(updateNode(project.tree, folderId, { cork: board }));
    }
    if (l.splitId && findNode(project.tree, l.splitId)) setSplitId(l.splitId);
    setView(l.view || 'editor');
    setShowInspector(l.showInspector !== false);
    setShowAi(Boolean(l.showAi));
    setShowEditorial(Boolean(l.showEditorial));
    setHideBinder(Boolean(l.hideBinder));
    if (l.aiPanelMode !== undefined) setAiPanelMode(Boolean(l.aiPanelMode));
    if (l.aiFloat) setAiFloat(l.aiFloat);
    if (l.widths) setWidths(l.widths);
    if (l.editorView) setEditorView(l.editorView);
    if (!l.split) setSplitId(null);
    setCopyholder(l.copyholder?.id && findNode(project.tree, l.copyholder.id) ? l.copyholder : null);
  };
  const openCopyholder = (id) => {
    const node = id && findNode(project.tree, id);
    if (node && !node.root && !node.children) setCopyholder((c) => ({ id, editable: c?.id === id ? c.editable : false }));
  };

  // Quick Reference: floating panels with another document (aplicația de referință: Open in Quick Reference).
  const openQuickRef = (id) =>
    setQuickRefs((q) => (q.some((x) => x.id === id) ? q : [...q, { id, x: 120 + q.length * 30, y: 90 + q.length * 30 }]));

  const goSibling = (dir) => {
    const id = selectedId && siblingInOrder(project.tree, selectedId, dir);
    if (id) go(id);
  };

  // New from Template (aplicația de referință §7.5): deep-clones the template (children included,
  // fresh ids, same title) into the target container, then copies the document contents
  // (docs/notes live outside the tree) for every cloned node.
  const newFromTemplate = async (tpl, targetParentId = null) => {
    await flush();
    const target = targetParentId || templateTargetParent(project.tree, selectedId);
    const { tree, newNode: node, pairs } = cloneFromTemplate(project.tree, tpl.id, target);
    if (!node) return;
    setTree(tree);
    for (const [oldId, newId] of pairs) {
      const html = docsNow()[oldId] ?? (await api.readDoc(dir, oldId, 'docs'));
      const notes = await api.readDoc(dir, oldId, 'notes');
      if (html) await api.writeDoc(dir, newId, 'docs', html);
      if (notes) await api.writeDoc(dir, newId, 'notes', notes);
      if (html) setDocs((d) => ({ ...d, [newId]: html }));
    }
    go(node.id);
    setView('editor');
  };

  // Images, PDFs, audio and video added to the Research folder.
  const addMediaToResearch = async () => {
    try {
      const items = await api.addMediaFiles(dir);
      if (!items || !items.length) return;
      const pj = projectRef.current;
      const dest = importDestination(pj);
      let tree = pj.tree;
      for (const it of items) {
        const node = mediaNode(newNode, it);
        if (/^image\//.test(it.media.mime)) node.synopsisImage = it.media.file;
        tree = insertNear(tree, dest, node);
      }
      setTree(tree);
      go(items[0].id);
      setView('editor');
    } catch (e) {
      report(e);
    }
  };

  // Alt-drag in the binder: copies the items (with children, text and notes) next to the target.
  const copyItems = async (ids, targetId, pos) => {
    await flush();
    let tree = projectRef.current.tree;
    const copies = {};
    for (const id of ids) {
      const res = duplicateNode(tree, id, { withChildren: true });
      if (!res.id) continue;
      tree = moveNode(res.tree, res.id, targetId, pos);
      for (const [from, to] of res.pairs) {
        const html = docsNow()[from] ?? (await api.readDoc(dir, from, 'docs'));
        const notes = await api.readDoc(dir, from, 'notes');
        if (html) {
          copies[to] = html;
          await api.writeDoc(dir, to, 'docs', html);
        }
        if (notes) await api.writeDoc(dir, to, 'notes', notes);
      }
    }
    binderHistory.current = historyPush(binderHistory.current, projectRef.current.tree, tree);
    saveProject({ ...projectRef.current, tree });
    setDocs((d) => ({ ...d, ...copies }));
  };

  // Duplicates the selected item (with its notes, synopsis and, optionally, children).
  const duplicateSelection = async (withChildren, targetId = selectedId) => {
    const node = targetId && findNode(project.tree, targetId);
    if (!node || node.root) return;
    await flush();
    const { tree, pairs, id } = duplicateNode(projectRef.current.tree, node.id, { withChildren });
    if (!id) return;
    saveProject({ ...projectRef.current, tree });
    const copies = {};
    for (const [from, to] of pairs) {
      const html = docsNow()[from] ?? (await api.readDoc(dir, from, 'docs'));
      const notes = await api.readDoc(dir, from, 'notes');
      if (html) {
        copies[to] = html;
        await api.writeDoc(dir, to, 'docs', html);
      }
      if (notes) await api.writeDoc(dir, to, 'notes', notes);
    }
    setDocs((d) => ({ ...d, ...copies }));
    go(id);
  };

  const splitDocument = async (useSelectionAsTitle = false) => {
    const id = activeId.current || selectedId;
    const node = findNode(project.tree, id);
    const handle = editorRefs.current.get(id);
    if (!node || node.type !== 'text' || !handle) return;
    const parts = handle.splitAtCursor(useSelectionAsTitle);
    if (!parts) return;
    await flush();
    await api.takeSnapshot(dir, id, tr('ui.app.automat_inainte_de_impartire')).catch(report);
    const second = newNode('text', parts.title || tr('ui.app.x_continuare', { title: node.title }));
    second.label = node.label;
    second.status = node.status;
    const tree = produce(projectRef.current.tree, (t) => {
      const parent = findParent(t, id);
      const list = parent ? parent.children : t;
      list.splice(list.findIndex((n) => n.id === id) + 1, 0, second);
    });
    saveProject({ ...projectRef.current, tree });
    setEditorHtml(id, parts.before);
    writeDocNow(id, parts.before);
    setDocs((d) => ({ ...d, [second.id]: parts.after }));
    await api.writeDoc(dir, second.id, 'docs', parts.after).catch(report);
    go(second.id);
    focusEditor(second.id); // aplicația de referință: the cursor continues in the new part
  };

  const mergeSelection = async () => {
    const nodes = inOrder(project.tree, [...selectedIds]).filter((n) => n.type === 'text' && !n.root);
    if (nodes.length < 2) {
      report(new Error(tr('ui.app.selecteaza_cel_putin_doua_documente')));
      return;
    }
    if (!window.confirm(tr('ui.app.unesti_x_documente_in_x', { length: nodes.length, title: nodes[0].title }))) return;
    await flush();
    const [first, ...rest] = nodes;
    await api.takeSnapshot(dir, first.id, tr('ui.app.automat_inainte_de_unire')).catch(report);
    // S3-B.GEN.15: separatorul de unire e configurabil (linie de pauză / rând liber / custom).
    const sepMode = settings.mergeSeparator || 'asterisks';
    const sep = sepMode === 'blank' ? '<p><br></p>' : sepMode === 'custom' ? `<p>${String(settings.mergeSeparatorCustom || '').slice(0, 40)}</p>` : '<p>* * *</p>';
    const html = nodes.map((n) => docsNow()[n.id] || '').join(sep);
    const notes = await Promise.all(nodes.map((n) => api.readDoc(dir, n.id, 'notes')));
    const synopsis = nodes.map((n) => n.synopsis).filter(Boolean).join('\n');
    const keywords = [...new Set(nodes.flatMap((n) => n.keywords || []))];
    let tree = updateNode(projectRef.current.tree, first.id, { synopsis, ...(keywords.length ? { keywords } : {}) });
    // Documents nested under a merged one stay in the book: they move under the first document.
    for (const n of rest) for (const c of findNode(tree, n.id)?.children || []) tree = moveNode(tree, c.id, first.id, 'inside');
    for (const n of rest) tree = moveToTrash(tree, n.id);
    saveProject({ ...projectRef.current, tree });
    writeDocNow(first.id, html);
    const mergedNotes = notes.filter((h) => htmlToText(h).trim()).join('<hr>');
    if (mergedNotes) queueWrite(first.id, 'notes', mergedNotes);
    setEditorHtml(first.id, html);
    go(first.id);
  };

  // Advanced search replace: text, notes, titles, synopses and custom metadata, with a snapshot of every changed document.
  const replaceAdvanced = async (criteria, replacement) => {
    await flush();
    const fields = (criteria.fields && criteria.fields.length ? criteria.fields : ['title', 'text', 'notes', 'synopsis']).filter((f) => ['title', 'text', 'notes', 'synopsis', 'custom'].includes(f));
    const notesById = {};
    if (fields.includes('notes')) for (const n of flatten(project.tree)) if (!n.root) notesById[n.id] = await api.readDoc(dir, n.id, 'notes');
    const terms = buildTerms(criteria);
    if (!terms || !terms.length) return 0;
    // aplicația de referință §11.3: archived snapshot text is replaced too — only when the text field is
    // ticked (a snapshot IS the document's text) and only if the api can both list and rewrite
    // snapshot html; no backend exposes a snapshot write yet, so the pass stays inert until one does.
    const rewriteSnapshots = Boolean(criteria.affectSnapshots) && fields.includes('text') && typeof api.updateSnapshotHtml === 'function';
    const docs = docsNow();
    const results = searchProject(project, docs, notesById, criteria);
    const nodeUpdates = [];
    const nextDocs = {};
    let total = 0;
    for (const { node } of results) {
      let docHtml = docs[node.id] || '';
      let notesHtml = notesById[node.id] || '';
      let current = node;
      let count = 0;
      for (const re of terms) {
        const r = replaceInFields(current, docHtml, notesHtml, re, replacement, fields);
        current = r.node;
        docHtml = r.docHtml;
        notesHtml = r.notesHtml;
        count += r.count;
      }
      if (!count) continue;
      // Existing snapshots are listed before the safety snapshot, so the fresh
      // „before replace" snapshot keeps the original text.
      const oldSnaps = rewriteSnapshots ? await api.listSnapshots(dir, node.id) : [];
      await api.takeSnapshot(dir, node.id, tr('ui.app.automat_inainte_de_inlocuire')).catch(report);
      if (docHtml !== (docs[node.id] || '')) {
        await api.writeDoc(dir, node.id, 'docs', docHtml);
        nextDocs[node.id] = docHtml;
      }
      if (fields.includes('notes') && notesHtml !== (notesById[node.id] || '')) await api.writeDoc(dir, node.id, 'notes', notesHtml);
      for (const s of oldSnaps) {
        if (typeof s?.html !== 'string' || !s.html) continue;
        let snapHtml = s.html;
        let snapCount = 0;
        for (const re of terms) {
          const r = replaceSnapshotHtml(snapHtml, re, replacement);
          snapHtml = r.html;
          snapCount += r.count;
        }
        if (snapCount) {
          await api.updateSnapshotHtml(dir, node.id, s.file, snapHtml);
          total += snapCount;
        }
      }
      const patch = { title: current.title, synopsis: current.synopsis };
      if (fields.includes('custom') && current.custom !== undefined) patch.custom = current.custom;
      nodeUpdates.push([node.id, patch]);
      total += count;
    }
    // Snapshots and writes above are awaited: build on the project as it is now, not as it was at the start.
    if (nodeUpdates.length) saveProject({ ...projectRef.current, tree: nodeUpdates.reduce((t, [id, patch]) => updateNode(t, id, patch), projectRef.current.tree) });
    setDocs((d) => ({ ...d, ...nextDocs }));
    for (const [id, html] of Object.entries(nextDocs)) setEditorHtml(id, html);
    recordHistory();
    return total;
  };

  const replaceAllInProject = async (ids, re, replacement) => {
    await flush();
    const docs = docsNow();
    let total = 0;
    const next = {};
    const nodeUpdates = [];
    for (const id of ids) {
      const node = findNode(projectRef.current.tree, id);
      if (!node || node.locked || team.lockOf(id)) continue; // locked documents are left as they are
      // Titles and synopses too: the dialog lists matches there.
      const r = replaceInFields(node, docs[id] || '', '', re, replacement, ['title', 'synopsis', 'text']);
      if (!r.count) continue;
      await api.takeSnapshot(dir, id, tr('ui.app.automat_inainte_de_inlocuire')).catch(report);
      if (r.docHtml !== (docs[id] || '')) {
        await api.writeDoc(dir, id, 'docs', r.docHtml);
        next[id] = r.docHtml;
      }
      if (r.node.title !== node.title || r.node.synopsis !== node.synopsis) nodeUpdates.push([id, { title: r.node.title, synopsis: r.node.synopsis }]);
      total += r.count;
    }
    if (nodeUpdates.length) saveProject({ ...projectRef.current, tree: nodeUpdates.reduce((t, [id, patch]) => updateNode(t, id, patch), projectRef.current.tree) });
    setDocs((d) => ({ ...d, ...next }));
    for (const [id, html] of Object.entries(next)) setEditorHtml(id, html);
    recordHistory();
    return total;
  };

  // --- notation strip / convert (aplicația de referință §18.4.1, §18.4.5) ----------------------------
  // Same flow as Replace All: flush, snapshot every changed document, write, mirror into
  // state and any open editor. The confirm shows exactly what will be removed.
  const NOTATION_KINDS = {
    annotations: 'x_adnotari_inline',
    comments: 'x_comentarii',
    footnotes: 'x_note_de_subsol_inline',
    linkedFootnotes: 'x_note_de_subsol_legate',
    revisions: 'x_marcaje_de_revizie',
  };
  const notationParts = (counts) =>
    Object.entries(NOTATION_KINDS).filter(([k]) => counts[k]).map(([k, key]) => tr(`ui.app.${key}`, { n: counts[k] })).join(' · ');
  const sumNotation = (c) => Object.keys(NOTATION_KINDS).reduce((s, k) => s + c[k], 0);

  const stripNotationInDoc = async () => {
    if (!selected || selected.root) return;
    await flush();
    const { html, counts } = stripNotation(docsNow()[selected.id] || '');
    const parts = notationParts(counts);
    if (!parts) return setToast(tr('ui.app.fara_notatii'));
    if (!window.confirm(tr('ui.app.elimini_notatiile_din_document_x', { title: selected.title, parts: parts }))) return;
    await api.takeSnapshot(dir, selected.id, tr('ui.app.automat_inainte_de_eliminarea_notatiilor')).catch(report);
    await api.writeDoc(dir, selected.id, 'docs', html);
    setDocs((d) => ({ ...d, [selected.id]: html }));
    editorRefs.current.get(selected.id)?.setHtml(html);
    recordHistory();
    setToast(tr('ui.app.eliminate_x', { parts: parts }));
  };

  // ROADMAP #40: „Convertește documentele existente la formatarea implicită" pe tot proiectul —
  // același reset ca din bara de format, rulat headless pe fiecare document, cu snapshot înainte.
  const convertFormatting = async (scope) => {
    await flush();
    const docs = docsNow();
    const trash = project.tree.find((n) => n.root === 'trash');
    const trashIds = new Set(flatten(trash ? trash.children : []).map((n) => n.id));
    const inScope = (n) => {
      if (n.root || trashIds.has(n.id) || n.type !== 'text') return false;
      if (scope === 'draft') {
        const draft = project.tree.find((r) => r.root === 'draft');
        return Boolean(draft && findNode([draft], n.id));
      }
      return true;
    };
    const defaults = project.defaultFormatting || {};
    const changed = [];
    for (const n of flatten(project.tree)) {
      if (!inScope(n)) continue;
      const { html, changed: did } = convertHtmlToDefault(docs[n.id] || '', buildExtensions, defaults);
      if (did) changed.push([n.id, html]);
    }
    if (!changed.length) return setToast(tr('ui.app.deja_implicit'));
    if (!window.confirm(tr('ui.app.conversie_confirma', { length: changed.length }))) return;
    for (const [id, html] of changed) {
      await api.takeSnapshot(dir, id, tr('ui.app.automat_inainte_de_conversie')).catch(report);
      await api.writeDoc(dir, id, 'docs', html);
    }
    setDocs((d) => ({ ...d, ...Object.fromEntries(changed) }));
    for (const [id, html] of changed) editorRefs.current.get(id)?.setHtml(html);
    recordHistory();
    setToast(tr('ui.app.conversie_gata', { length: changed.length }));
  };
  const convertFormattingDraft = () => convertFormatting('draft');
  const convertFormattingAll = () => convertFormatting('all');
  // Formatare document / manuscris (directivă autor 2026-11-10): se aplică doar proprietățile
  // bifate, cu snapshot înainte de fiecare document modificat, vizibil imediat în editor și citire.
  const formatContent = async ({ patch, signal, onProgress }) => {
    await flush();
    if (pending.current.size) throw new Error(tr('ui.justify.save_first'));
    const ids = alignmentTargets(projectRef.current.tree, formatScope, selectedId).map((n) => n.id);
    if (!ids.length) throw new Error(tr('ui.justify.no_documents'));
    const result = await formatDocuments({
      ids, patch, signal, onProgress,
      read: (id) => api.readDoc(dir, id, 'docs'),
      snapshot: (id) => api.takeSnapshot(dir, id, tr('ui.format.snapshot')),
      write: (id, html) => api.writeDoc(dir, id, 'docs', html),
      onSaved: (id, html) => {
        setDocs((d) => ({ ...d, [id]: html }));
        setEditorHtml(id, html);
      },
    });
    if (formatScope === 'draft' && !result.cancelled) {
      const next = { ...projectRef.current, defaultFormatting: { ...(projectRef.current.defaultFormatting || {}), ...patch } };
      try { await api.saveProject(dir, next); } catch (e) { e.alignmentResult = result; throw e; }
      projectRef.current = next;
      setProject(next);
    }
    refreshSnapCounts();
    setToast(tr('ui.format.done', { count: result.changed }));
    return result;
  };
  const openDocumentFormatting = (scope) => { setFormatScope(scope); setDialog('documentFormatting'); };
  const stripNotationInProject = async () => {
    await flush();
    const docs = docsNow();
    const trash = project.tree.find((n) => n.root === 'trash');
    const trashIds = new Set(flatten(trash ? trash.children : []).map((n) => n.id));
    const changed = [];
    const totals = { annotations: 0, comments: 0, footnotes: 0, linkedFootnotes: 0, revisions: 0 };
    for (const n of flatten(project.tree)) {
      if (n.root || trashIds.has(n.id)) continue;
      const { html, counts } = stripNotation(docs[n.id] || '');
      if (!sumNotation(counts)) continue;
      changed.push([n.id, html]);
      for (const k of Object.keys(NOTATION_KINDS)) totals[k] += counts[k];
    }
    const parts = notationParts(totals);
    if (!parts) return setToast(tr('ui.app.fara_notatii'));
    if (!window.confirm(tr('ui.app.elimini_notatiile_din_tot_proiectul', { length: changed.length, parts: parts }))) return;
    for (const [id, html] of changed) {
      await api.takeSnapshot(dir, id, tr('ui.app.automat_inainte_de_eliminarea_notatiilor')).catch(report);
      await api.writeDoc(dir, id, 'docs', html);
    }
    setDocs((d) => ({ ...d, ...Object.fromEntries(changed) }));
    for (const [id, html] of changed) editorRefs.current.get(id)?.setHtml(html);
    recordHistory();
    setToast(tr('ui.app.eliminate_x', { parts: parts }));
  };

  // Conversions apply to the current document only; unsupported pairs never reach here.
  const convertNotationInDoc = async (from, to) => {
    if (!selected || selected.root) return;
    await flush();
    const { html, count } = convertNotation(docsNow()[selected.id] || '', from, to);
    if (!count) return setToast(tr('ui.app.nimic_de_convers'));
    await api.takeSnapshot(dir, selected.id, tr('ui.app.automat_inainte_de_eliminarea_notatiilor')).catch(report);
    await api.writeDoc(dir, selected.id, 'docs', html);
    setDocs((d) => ({ ...d, [selected.id]: html }));
    editorRefs.current.get(selected.id)?.setHtml(html);
    recordHistory();
    setToast(tr('ui.app.convertite_x', { n: count }));
  };

  // baseTree: lets a caller that also adds other nodes save everything in one project write.
  // start: the project's import folder when valid (P2), else next to the binder selection.
  const importParts = (parts, baseTree = projectRef.current.tree, start = importDestination(projectRef.current, baseTree, selectedId)) => {
    let tree = baseTree;
    let anchor = start;
    const created = [];
    for (const p of parts) {
      const node = newNode('text', p.title);
      tree = insertNear(tree, anchor, node);
      if (findNode(tree, anchor)?.children === undefined) anchor = node.id;
      created.push([node.id, p.html || '<p></p>']);
    }
    saveProject({ ...projectRef.current, tree });
    setDocs((d) => ({ ...d, ...Object.fromEntries(created) }));
    Promise.all(created.map(([id, html]) => api.writeDoc(dir, id, 'docs', html))).catch(report);
    if (created.length) go(created[0][0]);
  };

  // OPML outline → binder items with synopsis, label and status names.
  const importOpmlOutline = async () => {
    const items = await api.importOpml();
    if (!items || !items.length) return;
    let tree = project.tree;
    let anchor = importDestination(project, tree, selectedId);
    for (const node of opmlToNodes(items, project, newNode, tr('ui.app.fara_titlu'))) {
      tree = insertNear(tree, anchor, node);
      anchor = node.id;
    }
    saveProject({ ...project, tree });
    setToast(`Import OPML: ${items.length} elemente de nivel superior.`);
  };
  const importWeb = async ({ url, title = '', asText = false } = {}) => {
    if (!url) return setDialog('importWeb');
    const page = await api.importWebPage(url, dir, { asText });
    // The page and its images (saved offline in media/) go in with a single project save.
    const node = newNode('text', title || page.title || url);
    // The download can take seconds; the binder may have changed meanwhile.
    const pj = projectRef.current;
    let tree = insertNear(pj.tree, importDestination(pj, pj.tree, selectedId), node);
    for (const m of page.media || []) tree = insertNear(tree, node.id, mediaNode(newNode, m));
    saveProject({ ...pj, tree });
    setDocs((d) => ({ ...d, [node.id]: page.html }));
    await api.writeDoc(dir, node.id, 'docs', page.html);
    go(node.id);
  };
  // Research chat: new documents appended to the Research folder (or a named subfolder of it).
  const addResearchDocs = async (items, folderTitle = '', opts = {}) => {
    const pj = projectRef.current;
    let tree = pj.tree;
    const research = tree.find((n) => n.root === 'research');
    if (!research) return [];
    let parentId = (opts.toImportFolder && !folderTitle && importDestination(pj, tree, research.id)) || research.id;
    if (folderTitle) {
      const existing = (research.children || []).find((n) => n.type === 'folder' && n.title === folderTitle);
      if (existing) parentId = existing.id;
      else {
        const folder = { ...newNode('folder', folderTitle), children: [] };
        tree = updateNode(tree, research.id, { children: [...(research.children || []), folder] });
        parentId = folder.id;
      }
    }
    const created = [];
    for (const it of items) {
      const node = newNode('text', it.title || tr('ui.app.fara_titlu'));
      const parent = findNode(tree, parentId);
      tree = updateNode(tree, parentId, { children: [...(parent.children || []), node] });
      for (const m of it.media || []) tree = insertNear(tree, node.id, mediaNode(newNode, m));
      created.push([node.id, it.html || '<p></p>']);
    }
    saveProject({ ...pj, tree });
    setDocs((d) => ({ ...d, ...Object.fromEntries(created) }));
    await Promise.all(created.map(([id, html]) => api.writeDoc(dir, id, 'docs', html)));
    // Index the new sources right away so the next question can use them.
    if (api.ragBuild) api.ragBuild(dir).catch(() => {});
    return created.map(([id]) => id);
  };
  const importWebSource = async () => {
    const url = await uiPrompt(tr('ui.researchChat.pagina_web_adresa'), 'https://');
    if (!url || url === 'https://') return false;
    await flush();
    const page = await api.importWebPage(url, dir);
    await addResearchDocs([{ title: page.title || url, html: page.html, media: page.media }]);
    return true;
  };
  const importFilesCmd = async (mode = 'none', separator = '#', opts = {}) => {
    const res = await api.importFiles(dir, mode, separator, opts);
    if (!res) return;
    // Media first, then the texts on top of that tree: two separate saves from the same
    // `project` snapshot made the second one drop the first one's items.
    const pj = projectRef.current;
    let tree = pj.tree;
    const dest = importDestination(pj, tree, selectedId);
    for (const m of res.media) {
      const node = mediaNode(newNode, m);
      tree = insertNear(tree, dest, node);
    }
    if (res.texts.length) importParts(res.texts, tree);
    else if (res.media.length) saveProject({ ...pj, tree });
  };
  const saveAs = async () => {
    const title = await uiPrompt(tr('ui.app.titlul_copiei'), tr('ui.app.x_copie', { title: project.title }));
    if (!title) return;
    await flush();
    if (pending.current.size || typed.current.size) throw new Error(tr('menu.fileSwitchPending'));
    const copy = await api.saveProjectAs(dir, title);
    if (copy) {
      // The copy operation writes the new project but does not give this window its native lock.
      const opened = await api.openProject(copy.dir);
      if (opened) {
        await openResult(opened);
        setToast((uiLocale().startsWith('en')?'Working in the copy · ':'Lucrezi în copie · ')+copy.dir);
      }
      setSettings(await api.getSettings());
    }
  };
  // File > Print Preview / Print: current document or selected binder documents, with the Page Setup.
  const openPrintPreview = (pageSetup) =>
    flush()
      .then(() => {
        setPrintOpts({ ids: selectionList(), ...(pageSetup ? { pageSetup } : {}) });
        setDialog('printPreview');
      })
      .catch(report);
  const printCurrent = () => {
    if (api.printDocuments && dir) {
      flush().then(() => api.printDocuments(dir, projectRef.current, { ids: selectionList() })).catch(report);
      return;
    }
    const html = docsNow()[selectedId];
    if (html == null) return;
    api.printDocument(`<h1>${(selected?.title || '').replace(/</g, '&lt;')}</h1>${html}`, selected?.title).catch(report);
  };

  // Auto-complete words (titles, keywords, capitalised words ≥3×): deferred on idle — at open
  // the cold capsOf scan over every document of a big book sat on the open's critical path
  // (profilat); after edits it is cheap per document (capsCache) and refreshed on idle.
  const [words, setWords] = useState([]);
  useEffect(() => {
    if (!project) {
      setWords([]);
      return undefined;
    }
    let live = true;
    deferIdle(() => {
      if (live) setWords(projectWords(project, docs));
    });
    return () => {
      live = false;
    };
  }, [project, docs]);
  // Character count for the status bar: htmlToText parses the whole document, so only redo it
  // when that document's text changes.
  const selectedHtml = selectedId ? docs[selectedId] || '' : '';
  // Words in the main editor's selection (footer "Words: 37 of 1,234"); reset with the document.
  const [selWords, setSelWords] = useState(0);
  useEffect(() => setSelWords(0), [selectedId]);
  // Caret on a paragraph with an identifiable style (named style or bare heading): enables the
  // Format › style navigation commands (aplicația de referință §17.4.1). Reported on transitions by Editor.
  const [stylePara, setStylePara] = useState(false);
  const statusChars = useMemo(() => countText(htmlToPlain(selectedHtml)).chars, [selectedHtml]);
  const projectStyles = stylesOf(project);

  const allKeywords = useMemo(() => {
    const set = new Set();
    if (project) for (const n of flatten(project.tree)) (n.keywords || []).forEach((k) => set.add(k));
    return [...set].sort((a, b) => a.localeCompare(b, 'ro'));
  }, [project]);

  const contextForAi = (request = {}) => {
    const context = buildEditorialContext(project, docsNow(), { ...request, documentId: request.documentId || activeId.current || selectedId });
    return request.documentId ? context : context.text;
  };

  // Propunerea AI inline (ciclul A): snapshot înainte, contextul editorial al documentului,
  // rezultatul (text) este randat în editor cu Accept/Respinge (undo simplu).
  const runInlineAi = async (action, selectedText) => {
    if (!api.runAi || !project) throw new Error('AI indisponibil.');
    const docId = activeId.current || selectedId;
    await api.takeSnapshot(dir, docId, 'Înainte de propunerea AI').catch(() => null);
    const ctx = contextForAi({ text: selectedText, documentId: docId });
    const res = await api.runAi({
      action,
      text: selectedText || '',
      runId: 'inline' + Date.now().toString(36),
      context: typeof ctx === 'string' ? ctx : ctx.text,
      dir,
      projectTitle: project.title,
      documentTitle: findNode(project.tree, docId)?.title || '',
      textScope: selectedText ? 'selection' : 'document',
    });
    return res.text;
  };
  // --- keyboard shortcuts: driven by the command registry (configurable in Settings) ---
  const commandsRef = useRef({});
  useEffect(() => {
    const onKey = (e) => {
      if (!project || e.defaultPrevented || e.isComposing) return;
      if (e.key === 'Escape' && composition) {
        // Esc closes only the top-most layer: a dialog, menu or find bar handles its own Esc
        // (the target may already be detached when the layer closed, closest() still works).
        const layer = e.target?.closest?.('.modal-backdrop, .modal, .menu-pop, .ctx-menu, .find-bar, .help-window, input, textarea, select');
        if (!layer) setComposition(false);
        return;
      }
      const reload = e.key === 'F5' || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'r');
      if (reload && hasUnsavedChanges()) {
        e.preventDefault();
        askUnsavedDecision().then(async (choice) => {
          if (choice === 'cancel') return;
          if (choice === 'save') await flush();
          if (choice === 'discard') {
            pending.current.clear();
            dropTyped();
            changedSinceSave.current.clear();
            authorBase.current.clear();
          }
          window.location.reload();
        });
        return;
      }
      let combo = keyFromEvent(e);
      if (!combo) return;
      // Ctrl and + on the number pad, or Ctrl+Shift+= on the main keys: the same as Ctrl+=.
      if (combo === 'Ctrl++' || combo === 'Ctrl+Shift++') combo = commandsRef.current.zoomIn?.key || combo;
      // A dialog is open: only Save still works behind it.
      const inDialog = document.querySelector('.modal-backdrop');
      if(!inDialog && project && combo==='Ctrl+Shift+P' && !Object.values(commandsRef.current).some(c=>c.key===combo&&!c.disabled)){e.preventDefault();setDialog('commandsHub');return;}
      // Typing in a field outside the editor: plain, Shift- or Alt-only keys belong to the field.
      const field = e.target?.closest?.('input, textarea, select, [contenteditable="true"]');
      const inField = field && !field.closest('.ProseMirror') && !(e.ctrlKey || e.metaKey) && !/^F\d+$/.test(e.key);
      for (const [id, cmd] of Object.entries(commandsRef.current)) {
        if ((inDialog && id !== 'save') || inField) continue;
        if (cmd.key && cmd.key === combo && !cmd.disabled) {
          e.preventDefault();
          if (!focusEngine.dispatch(id) && focusEngine.mayBubble(id)) cmd.run();
          return;
        }
      }
    };
    // Ctrl+Shift app shortcuts typed in the editor run before the editor sees the key, so it does
    // not also apply its own formatting on the same keys (Ctrl+Shift+E centring, +S strike…).
    const onEditorKey = (e) => {
      if (!project || !(e.ctrlKey || e.metaKey) || !e.shiftKey || !e.target?.closest?.('.ProseMirror')) return;
      if (document.querySelector('.modal-backdrop')) return;
      const combo = keyFromEvent(e);
      const cmd = combo && Object.values(commandsRef.current).find((c) => c.key === combo && !c.disabled);
      if (!cmd) return;
      e.preventDefault();
      e.stopPropagation();
      if (!focusEngine.dispatch(cmd.id) && focusEngine.mayBubble(cmd.id)) cmd.run();
    };
    window.addEventListener('keydown', onEditorKey, true);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onEditorKey, true);
      window.removeEventListener('keydown', onKey);
    };
  });
  // Format bar layout (customizable) is published for every FormatBar.
  useEffect(() => {
    if (settings) setFormatLayout(toolbarPrefs(settings.toolbars).format);
  }, [settings]);
  // Native application menu: send the menu built from the registry whenever it changes.
  // (sent by <NativeMenuSync>, on Home as well as in the editor).
  const menuLayoutRef = useRef(null);
  const menuActionsRef = useRef({});
  const fileSwitchBusy = useRef(false);
  // Native application menu: commands come back by id.
  useEffect(() => {
    if (!api.onMenuCommand) return undefined;
    const offOpen = api.onNativeMenuOpen?.(() => window.dispatchEvent(new Event('pneuma:closeMenus')));
    const offCmd = api.onMenuCommand((id) => {
      const command = commandsRef.current[id];
      if (command?.disabled || command?.hidden) return;
      return runNativeMenuItem(focusEngine, id, () => command ? command.run() : menuActionsRef.current[id]?.());
    });
    return () => {
      offCmd?.();
      offOpen?.();
    };
  }, [api, focusEngine]);

  // --- resizable panels ---
  const startResize = (which) => (e) => {
    e.preventDefault();
    const startX = e.clientX;
    const start = widths[which] ?? 380;
    const move = (ev) => {
      const dx = ev.clientX - startX;
      const w = which === 'binder' ? start + dx : start - dx;
      setWidths((ws) => ({ ...ws, [which]: Math.max(180, Math.min(which==='ai' ? window.innerWidth*0.75 : 600, w)) }));
    };
    const up = () => {
      window.removeEventListener('mousemove', move);
      window.removeEventListener('mouseup', up);
    };
    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', up);
  };

  // ADL T4 §2: the split editor pane is a surface of the core function at document level —
  // `editor.document.<id>:split` registered and pushed for as long as the pane exists
  // (view === 'editor'), popped + unregistered on every close path (button, command, Escape
  // through the engine, unmount). Opening it by hand takes the real focus into the pane (the
  // armed flag below, set by openSplit); when it comes back with the project (splitId persisted
  // in the UI state) or after a view switch, the focus stays where the user has it.
  // These hooks MUST stay above the `!settings` / `!project` early returns: a hook that only runs
  // once the project exists makes the home-screen render run fewer hooks than the next one —
  // React #310, „Rendered more hooks than during the previous render", right when a project is
  // created (39796d9 regression, fixed here).
  const splitNode = splitId && project ? findNode(project.tree, splitId) : null;
  const splitFocusArmed = useRef(false);
  // ADL T8: the media viewer's real focus is armed the same way — by a user open (go() to a media
  // document, „deschide alături"), never by the project restore (the persisted selection may be a
  // media file, and the viewer must not steal the focus at boot).
  const mediaFocusArmed = useRef(false);
  const openSplit = (id) => {
    if (id) splitFocusArmed.current = true; // a user open, not a restore
    setSplitId(id);
  };
  // Real focus into the split pane's editor: the handle may still be mounting (TipTap), so the
  // same retry pattern as focusEditor, preferring the `split:` key the pane registers under.
  const focusSplitEditor = (id, tries = 10) => {
    const h = editorRefs.current.get(`split:${id}`) || editorRefs.current.get(id);
    if (h?.editor && !h.editor.isDestroyed) { h.focus(); return; }
    if (tries > 0) setTimeout(() => focusSplitEditor(id, tries - 1), 50);
  };
  const splitSurface = splitNode && view === 'editor' ? splitSurfaceId(splitNode.id) : null;
  useEffect(() => {
    splitSurfaceRef.current = splitSurface;
    if (!splitSurface) {
      // The pane went away (closed, view switched, document deleted): the view may have changed
      // under it — re-sync the view surface (syncViewSurface refused while the pane owned the top).
      syncViewSurface(focusEngine, surfaceForView(view));
      return undefined;
    }
    return registerSplitSurface(focusEngine, splitNode.id, {
      close: () => setSplitId(null),
      focus: () => {
        if (!splitFocusArmed.current) return;
        splitFocusArmed.current = false;
        focusSplitEditor(splitNode.id);
      },
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [splitSurface, focusEngine]);

  if (!settings) {
    return (
      <main className="loading loading-screen" role="status" aria-live="polite">
        <div className="loading-brand" aria-hidden="true">P</div>
        <h1>Pneuma Sofer</h1>
        <p className="muted">{tr('ui.app.se_incarca')}</p>
        <div className="loading-skeleton" aria-hidden="true">
          <span />
          <span />
          <span />
        </div>
      </main>
    );
  }

  const switchProjectFromFile = async (load, prepare) => {
    if (fileSwitchBusy.current) return;
    fileSwitchBusy.current = true;
    try {
      const prepared = prepare && await prepare();
      if (prepare && !prepared) return;
      if (dir) {
        await flush();
        if (pending.current.size || typed.current.size) throw new Error(tr('menu.fileSwitchPending'));
      }
      const result = await load(prepared);
      if (result) {
        await openResult(result);
        setSettings(await api.getSettings());
      }
    } catch (error) {
      report(error);
    } finally {
      fileSwitchBusy.current = false;
    }
  };
  const convertScrivFromFile = () => switchProjectFromFile(() => api.importScriv());
  const fileProjectCommands = fileProjectItems({
    label: tr,
    recent: orderRecent(settings.recent || [], settings.recentPinned || []),
    currentDir: dir,
    onOpen: () => switchProjectFromFile(() => api.openProject()),
    onRecent: target => switchProjectFromFile(() => api.openProject(target)),
    onNew: () => switchProjectFromFile(async ({title,format}) => {
      const preset = settings.defaultTemplate || 'novel';
      if (api.listAllTemplates && api.newFromTemplate) {
        const templates = await api.listAllTemplates();
        if (templates?.some(t => t.id === preset && t.user)) {
          const result = await api.newFromTemplate(title, preset, format);
          return result ? api.openProject(result.dir) : null;
        }
      }
      return api.newProject(title, preset, format);
    }, () => uiPrompt(tr('menu.fileNewProject'), '', {newBook:true})),
  });
  const openHomeProject = async result => {
    if (!result) return;
    await openResult(result);
    setSettings(await api.getSettings());
  };

  if (!project) {
    commandsRef.current = {};
    const homeImport = [
      ...(api.importScriv ? [fileMenuAction('convertScrivProject', tr('menu.fileConvertScriv'), convertScrivFromFile)] : []),
      ...(api.isWeb && api.importBundle ? [fileMenuAction('fileOpenBundle', tr('cmd.importBundle'), () => switchProjectFromFile(() => api.importBundle()))] : []),
    ];
    const homeMenu = [
      { group: 'file', label: tr('group.file'), items: [...fileProjectCommands, ...(homeImport.length ? ['-', { label: tr('menu.import'), submenu: homeImport }] : [])] },
      { group: 'app', label: tr('group.app'), items: [fileMenuAction('fileHomeSettings', tr('cmd.settings'), () => setDialog('settings'))] },
      { group: 'help', label: tr('group.help'), items: [fileMenuAction('help', tr('cmd.help'), () => setHelp({ topic: null, tab: 'manual' })), fileMenuAction('fileHomeAbout', tr('cmd.about'), () => setAboutOpen(true))] },
    ];
    return (
      <>
        <DialogA11y />
        {api.setAppMenu ? <NativeMenuSync api={api} layout={homeMenu} actionsRef={menuActionsRef} /> : (
          <header className="toolbar">
            <nav className="menubar" aria-label={tr('ui.tb.menubar')}>
              {homeMenu.map(m => <Menu key={m.group} label={m.label} items={m.items} caret={false} engine={focusEngine} surfaceId={m.group} />)}
            </nav>
          </header>
        )}
        <Home
          api={api}
          settings={settings}
          onOpen={(res) => openHomeProject(res).catch(report)}
          onError={report}
          onSettings={() => setDialog('settingsHub')}
          onHelp={() => setHelp({ topic: null, tab: 'manual' })}
          onAbout={() => setAboutOpen(true)}
          onTutorial={api.newProject ? () => api.newProject('Tutorial Pneuma Sofer', 'tutorial').then(openResult).catch(report) : undefined}
        />
        {help && (
          <HelpWindow
            initialTopic={help.topic}
            initialTab={help.tab}
            settings={settings}
            onClose={() => setHelp(null)}
            onStartTutorial={() => {
              setHelp(null);
              api.newProject('Tutorial Pneuma Sofer', 'tutorial').then(openResult).catch(report);
            }}
          />
        )}
        {dialog === 'settingsHub' && <SettingsHub project={null} mode='settings' onPick={navigateSetting} onClose={()=>setDialog(null)}/>}
        {dialog === 'settings' && (
          <SettingsDialog key={settingsTab||'general'}
            onSaved={() => setToast(tr('ui.set.savedToast'))}
            speechReady={speechReady}
            initialTab={settingsTab}
            initialTarget={settingTarget}
            onSearchNavigate={navigateSetting}
            aiOnly={settingsTab === 'ai'}
            onShortcuts={project ? () => setDialog('shortcuts') : undefined}
            onCheckUpdates={api.updateCheck ? () => { setDialog(null); setUpdateOpen({ initial: null }); } : undefined}
            api={api}
            settings={settings}
            project={null}
            onClose={async () => {
              setDialog(null);
              setSettingsTab('');
              setSettings(await api.getSettings());
            }}
            onError={report}
          />
        )}
        <ReportUi api={api} open={reportOpen} setOpen={setReportOpen} prompt={errorPrompt} setPrompt={setErrorPrompt} onDone={setToast} />
        {/* UpdateUi was rendered twice on Home (double update dialog/banner); one copy kept (2026-10-27). */}
        <UpdateUi api={api} open={updateOpen} setOpen={setUpdateOpen} banner={updateBanner} setBanner={setUpdateBanner} beforeInstall={() => flush()} />
        {aboutOpen && <AboutDialog onClose={() => setAboutOpen(false)} />}
        <Toasts error={error} onCloseError={() => setError('')} toast={toast} onCloseToast={() => setToast('')} />
      </>
    );
  }

  const trashRoot = project.tree.find((n) => n.root === 'trash');
  const inTrash = (id) => rootOf(project.tree, id)?.id === trashRoot.id;
  const scrivListNodes = scrivList && view === 'editor' ? scriveningsList(project.tree, scrivList.ids) : null;
  const isFolderView = Boolean(scrivListNodes) || (selected && selected.children && view === 'editor');
  // A text container shows its own text first, then its sub-documents (aplicația de referință file group).
  const scrivSections = scrivListNodes || (isFolderView ? [...(selected.type === 'text' ? [selected] : []), ...flatten(selected.children).filter((n) => n.type === 'text')] : []);
  // Binder shows the hoisted folder only; separators are displayed as a rule.
  const hoistNode = hoistId ? findNode(project.tree, hoistId) : null;
  const binderProject = binderProjectOf(project, hoistNode);
  const editorAreaClass = `editor-area ${editorView.hideFormatBar ? 'hide-formatbar' : ''} ${editorView.hideComments ? 'hide-comments' : ''} ${editorView.hideRevisions ? 'hide-revisions' : ''}`;
  const activeCollection = activeCollectionId === SEARCH_RESULTS_TAB
    ? { id: SEARCH_RESULTS_TAB, title: tr('ui.collectionsBar.rezultatele_cautarii'), type: 'results' }
    : activeCollectionId ? (project.collections || []).find((c) => c.id === activeCollectionId) : null;
  const collectionIds = activeCollection?.type === 'results'
    ? (searchResultIds || []).filter((id) => findNode(project.tree, id))
    : activeCollection ? collectionNodes(project, activeCollection, docs, collectionNotes).map((n) => n.id) : null;
  const colorIn = labelColorInOf(settings);
  const dropKeyword = (ids, name) => saveProject(addKeywordToDocs(projectRef.current, ids, name));
  // T2+ (EDIT.31–34): mutarea selecției din tastatură.
  const moveSel = (dir) => {
    const node = selected && findNode(project.tree, selected.id);
    if (!node || node.root) return;
    const parent = findParent(project.tree, node.id);
    const list = parent ? parent.children : project.tree;
    const i = list.findIndex((x) => x.id === node.id);
    let tree = project.tree;
    if (dir === 'up' && i > 0) tree = moveNode(tree, node.id, list[i - 1].id, 'before');
    else if (dir === 'down' && i >= 0 && i < list.length - 1) tree = moveNode(tree, node.id, list[i + 1].id, 'after');
    else if (dir === 'left' && parent && parent.id !== project.tree[0]?.id) {
      const gp = findParent(project.tree, parent.id);
      if (gp) tree = moveNode(tree, node.id, gp.id, 'inside');
    } else if (dir === 'right' && node.children && node.children.length) {
      tree = moveNode(tree, node.id, node.children[0].id, 'before');
    }
    if (tree === project.tree) return;
    binderHistory.current = historyPush(binderHistory.current, project.tree, tree);
    setTreeU(tree);
    saveProject({ ...projectRef.current, tree });
  };
  const groupItems = (ids) => {
    const folder = newNode('folder', tr('ui.binder.grup_nou'));
    const tree = groupIntoFolder(project.tree, ids, folder);
    if (tree === project.tree) return;
    setTreeU(tree);
    setSelectedIds(new Set());
    setSelectedId(folder.id);
    setRenameId(folder.id);
  };
  const mainIds = new Set(isFolderView ? scrivSections.map((n) => n.id) : selected ? [selected.id] : []);
  const copyNode = copyholder ? findNode(project.tree, copyholder.id) : null;
  const registerRef = (id, r) => {
    if (r) editorRefs.current.set(id, r);
    else editorRefs.current.delete(id);
  };
  const smartQuotes = settings.smartQuotes !== false;
  const corrections = {
    smartDashes: settings.smartDashes !== false,
    smartEllipsis: settings.smartEllipsis !== false,
    smartFractions: Boolean(settings.smartFractions),
    autoCapitalize: Boolean(settings.autoCapitalize),
    // Read live: new or learned replacements apply without rebuilding the editors.
    getReplacements: replacementsNow,
    onLearn: settings.learnCorrections === false ? null : learnFromEdit,
  };
  const corrKey = JSON.stringify(corrections);
  const toolbars = toolbarPrefs(settings.toolbars);
  // AI is optional: with it off, every feature that needs Claude is hidden and nothing else changes.
  const aiEnabled = settings.aiEnabled !== false && settings.hasApiKey === true;
  // Loads every text document of the project into memory (views and AI jobs over the whole book).
  const loadSections = async (ids, active) => {
    const have = docsNow();
    const loaded = {};
    const failed = [];
    await Promise.all(ids.filter(id => have[id] === undefined).map(async id => {
      try {
        const html = await api.readDoc(dir, id, 'docs');
        if (typeof html !== 'string') throw Error('Invalid document response');
        loaded[id] = html;
      } catch { failed.push(id); }
    }));
    if (!active() || dirNowRef.current !== dir) return [];
    for (const [id, html] of Object.entries(loaded)) {
      if (docsNow()[id] === undefined) diskDocs.current.set(id, html);
    }
    if (Object.keys(loaded).length) setDocs(d => ({ ...loaded, ...d }));
    return failed;
  };
  const loadAllDocs = async () => {
    const loaded = {};
    const have = docsNow();
    for (const n of flatten(project.tree)) {
      if (n.type === 'text' && have[n.id] === undefined) loaded[n.id] = await api.readDoc(dir, n.id, 'docs');
    }
    // Merge, not replace: text typed while the documents were being read must not be lost.
    if (Object.keys(loaded).length) setDocs((d) => ({ ...loaded, ...d }));
    return { ...loaded, ...docsNow() };
  };

  const englishReview = String(settings.language || 'ro').startsWith('en');
  const labelChanges = tr('cmd.readingChanges');
  const labelAudit = tr('cmd.passageAudit');
  const captureReviewSelection = (id, value) => {
    if (reviewPanel !== 'audit') return;
    if (value) setReviewSelection({ id, anchor: value });
  };
  const openReviewPanel = async mode => {
    if (reviewPanel === mode) { setReviewPanel(null); return; }
    const reviewing = dir;
    setReviewPanel(mode);
    setReviewLoadError('');
    if (mode === 'audit') {
      const id = activeId.current || selectedId;
      const h = editorRefs.current.get(id) || editorRefs.current.get(selectedId);
      const selection = h?.getReviewSelection?.();
      setReviewSelection(selection ? { id, anchor: selection } : null);
    }
    try {
      // Only fetch manuscript documents for these panels, never research, trash or notes.
      const ids = flatten(project.tree.find(n => n.root === 'draft')?.children || []).filter(n => n.type === 'text').map(n => n.id);
      const loaded = {};
      for (let i = 0; i < ids.length; i += 6) {
        const batch = ids.slice(i, i + 6).filter(id => docsNow()[id] === undefined);
        const entries = await Promise.all(batch.map(async id => [id, await api.readDoc(reviewing, id, 'docs')]));
        if (dirNowRef.current !== reviewing) return;
        for (const [id, body] of entries) loaded[id] = body;
      }
      if (dirNowRef.current === reviewing && Object.keys(loaded).length) setDocs(d => ({ ...loaded, ...d }));
    } catch (e) { if (dirNowRef.current === reviewing) setReviewLoadError(e?.message || String(e)); }
  };
  const openReviewPassage = async ({ id, docId, anchor, quote, prefix, suffix }) => {
    const target = id || docId;
    if (!reviewNodes.some(n => n.id === target)) return;
    const reviewing = dir;
    setView('editor');
    await go(target);
    const targetAnchor = anchor?.text ? { quote: anchor.text } : quote ? { quote, prefix, suffix } : null;
    if (!targetAnchor) return;
    const tryOpen = (attempt = 0) => {
      if (dirNowRef.current !== reviewing) return;
      if (editorRefs.current.get(target)?.findReviewPassage?.(targetAnchor)) return;
      if (attempt < 12) setTimeout(() => tryOpen(attempt + 1), 60);
      else setToast(englishReview ? 'Passage changed or could not be located exactly.' : 'Pasajul s-a schimbat sau nu mai poate fi localizat exact.');
    };
    setTimeout(() => tryOpen(), 20);
  };
  const navigateAuditPassage = async (target) => {
    const from = selectedId;
    const targetId = target.id || target.docId;
    if (dir && from && reviewNodes.some(n => n.id === targetId) && auditReturnRef.current?.dir !== dir) {
      const cursor = captureReviewReadingPosition(editorRefs.current.get(from)?.editor);
      const point = { dir, id: from, cursor };
      auditReturnRef.current = point; setAuditReturn(point);
    }
    await openReviewPassage(target);
  };
  const returnFromAudit = async () => {
    const point = auditReturnRef.current;
    if (!point || point.dir !== dirNowRef.current) return;
    auditReturnRef.current = null; setAuditReturn(null);
    if (!reviewNodes.some(n => n.id === point.id)) return;
    setView('editor'); await go(point.id);
    if (!point.cursor) return;
    const restore = (attempt = 0) => {
      if (dirNowRef.current !== point.dir) return;
      const editor = editorRefs.current.get(point.id)?.editor;
      if (editor && !editor.isDestroyed && restoreReviewReadingPosition(editor, point.cursor)) return;
      if (attempt < 12) return setTimeout(() => restore(attempt + 1), 60);
      setToast(englishReview ? 'The reading position changed; the original document is open.' : 'Locul de lectură s-a schimbat; documentul inițial este deschis.');
    };
    setTimeout(restore, 20);
  };
  const restoreReviewPassage = async ({ id, expectedHtml, nextHtml }) => {
    const reviewing = dir;
    const p = projectRef.current;
    const node = findNode(p?.tree.find(n => n.root === 'draft')?.children || [], id);
    const denied = englishReview ? 'The passage changed or is still being edited. Refresh and retry.' : 'Pasajul s-a schimbat sau este în curs de editare. Actualizează lista și încearcă din nou.';
    if (!node || node.type !== 'text' || node.locked || team.lockOf(id) || !api.restoreReviewedPassage) return { ok:false, reason: denied };
    if (reviewRestoreBusy.current.has(id) || typed.current.has(id) || pending.current.has(id + '|docs') || docsNow()[id] !== expectedHtml) {
      return { ok:false, reason: denied };
    }
    const handles = [id, 'split:' + id, 'copy:' + id].map(k => editorRefs.current.get(k)).filter(Boolean);
    if (handles.some(h => h.getHtml?.() !== expectedHtml)) return { ok:false, reason: denied };
    reviewRestoreBusy.current.add(id);
    const editable = [...new Set(handles.map(h => h.editor).filter(e => e?.isEditable))];
    for (const e of editable) e.setEditable(false, false);
    try {
      const result = await api.restoreReviewedPassage(reviewing, id, expectedHtml, nextHtml);
      if (!result?.ok) return { ok:false, reason: denied };
      if (dirNowRef.current === reviewing) {
        const actual = await api.readDoc(reviewing, id, 'docs');
        if (dirNowRef.current !== reviewing) return { ok:true };
        if (actual !== nextHtml) return { ok:false, reason: denied };
        diskDocs.current.set(id, actual);
        setDocs(d => ({ ...d, [id]: actual }));
        setEditorHtml(id, actual);
      }
      return { ok:true };
    } catch (e) {
      return { ok:false, reason: e?.message || denied };
    } finally {
      reviewRestoreBusy.current.delete(id);
      for (const e of editable) if (!e.isDestroyed) e.setEditable(true, false);
    }
  };
  const updatePassageAudit = entries => {
    if (!Array.isArray(entries) || entries.length > 2000) throw new Error(englishReview ? 'Too many annotations.' : 'Prea multe observații.');
    const live = projectRef.current;
    if (!live || dirNowRef.current !== dir) throw new Error(englishReview ? 'Project changed.' : 'Proiectul s-a schimbat.');
    saveProject({ ...live, passageAudit: entries });
  };
  const auditActiveId = reviewSelection?.id || selectedId;

  const showWholeBook = (v) => loadAllDocs().then(() => setView(v)).catch(report);
  const manuscriptDocs = async () => {
    const all = await loadAllDocs();
    const draft = project.tree[0];
    const list = [];
    const walk = (nodes, chapter) => {
      for (const n of nodes || []) {
        if (n.type === 'text' && n.includeInCompile !== false) list.push({ id: n.id, title: n.title, text: htmlToText(all[n.id] || ''), synopsis: n.synopsis || '', chapter });
        walk(n.children, n.type === 'folder' ? n.title : chapter);
      }
    };
    walk(draft ? draft.children : [], draft?.title || '');
    return list;
  };
  const runBulkSynopsis = async () => {
    const list = (await manuscriptDocs()).filter((d) => !d.synopsis);
    if (!list.length) return setToast(tr('ui.app.toate_documentele_au_deja_sinopsis'));
    const res = await api.aiBulkSynopsis(dir, list);
    let tree = project.tree;
    for (const [id, syn] of Object.entries(res.results)) tree = updateNode(tree, id, { synopsis: String(syn).trim() });
    saveProject({ ...project, tree });
    setToast(tr('ui.app.xsinopsis_scris_pentru_x_documentex', { v0: res.cancelled ? tr('ui.app.anulat') : '', length: Object.keys(res.results).length, v2: Object.keys(res.errors).length ? tr('ui.app.x_erori', { n: Object.keys(res.errors).length }) : '' }));
  };
  const runConsistency = async () => {
    const res = await api.aiConsistency(dir, await manuscriptDocs(), project.livingSheets || null, '');
    saveProject({ ...project, livingSheets: res.sheets });
    setAiReport({ title: tr('ui.app.consistenta_pe_toata_carteax', { v0: res.cancelled ? tr('ui.app.anulata_fise_partiale') : '' }), findings: res.findings });
  };
  const runZoomReview = async (levels) => {
    const res = await api.aiZoomReview(dir, await manuscriptDocs(), levels, '');
    setAiReport({ title: tr('ui.app.revizie_pe_niveluri_de_zoomx', { v0: res.cancelled ? tr('ui.app.anulata_rezultate_partiale') : '' }), findings: res.findings });
  };
  const exportScrivCmd = async () => {
    await flush();
    const r = await api.exportScriv(dir, project);
    if (r) setToast(tr('ui.app.exportat_ca_proiect_scrivener_x', { dir: r.dir }));
  };
  // Project sync settings, falling back to Options → Sharing.
  const withSyncDefaults = (pj) => {
    const d = settings?.sharingSync || {};
    return {
      ...pj,
      syncFormat: pj.syncFormat || d.format || 'rtf',
      syncNotesFormat: pj.syncNotesFormat || (d.notesFormat && d.notesFormat !== 'same' ? d.notesFormat : undefined),
      syncIncludeNotes: pj.syncIncludeNotes ?? d.includeNotes !== false,
    };
  };
  const syncOutCmd = async () => {
    await flush();
    const sp = withSyncDefaults(project);
    const r = await api.syncOut(dir, sp, project.syncFolder, { format: sp.syncFormat, notesFormat: sp.syncNotesFormat, includeNotes: sp.syncIncludeNotes });
    if (r) saveProject({ ...project, syncFolder: r.folder });
  };
  const syncInCmd = async () => {
    await flush();
    const r = await api.syncIn(dir, project, project.syncFolder);
    if (!r) return;
    let tree = project.tree;
    const notesRoot = tree.find((n) => n.root === 'research') || tree[1];
    for (const c of r.created) {
      const node = { ...newNode('text', c.title), id: c.id };
      const parent = c.folder === 'draft' ? tree[0] : notesRoot;
      tree = updateNode(tree, parent.id, { children: [...(findNode(tree, parent.id).children || []), node] });
    }
    saveProject({ ...project, tree });
    const reload = {};
    for (const id of [...r.updated, ...r.created.map((c) => c.id)].map((x) => (typeof x === 'string' ? x : x.id))) reload[id] = await api.readDoc(dir, id, 'docs');
    setDocs((d) => ({ ...d, ...reload }));
    setToast(tr('ui.app.sincronizare_x_actualizate_x_conflicte', { length: r.updated.length, length1: r.conflicts.length, length2: r.created.length }));
  };
  // Glossaries and print TOC as documents in Research (replaced when generated again).
  const generateGlossaries = async () => {
    await flush();
    const book = await collectBookDocs(project, (id) => docsNow()[id] ?? api.readDoc(dir, id, 'docs'));
    const names = profileFor(project, settings).names;
    const alogen = buildAlogenGlossary(book, { title: names.foreign });
    const reading = buildReadingGlossary(book, { title: names.reading, exclude: alogen.terms.map((t) => t.term) });
    const toc = buildPrintToc(project, { docs: book, includeHeadings: true, title: names.toc });
    let tree = project.tree;
    const research = tree.find((n) => n.root === 'research');
    const written = {};
    for (const g of [alogen, reading, toc]) {
      const existing = flatten(research.children || []).find((n) => n.title === g.title && n.type === 'text');
      const id = existing ? existing.id : null;
      if (existing) {
        await api.takeSnapshot(dir, id, tr('ui.app.inainte_de_regenerare'));
        written[id] = g.html;
      } else {
        const node = newNode('text', g.title);
        tree = updateNode(tree, research.id, { children: [...(findNode(tree, research.id).children || []), node] });
        written[node.id] = g.html;
      }
    }
    saveProject({ ...project, tree });
    for (const [id, html] of Object.entries(written)) await api.writeDoc(dir, id, 'docs', html);
    setDocs((d) => ({ ...d, ...written }));
    for (const [id, html] of Object.entries(written)) setEditorHtml(id, html); // an open glossary shows the new text
    setToast(tr('ui.app.glosare_generate_in_cercetare_x', { length: alogen.terms.length, v1: reading.terms?.length ?? 0, length2: toc.entries.length }));
  };
  const helpContext = () => (composition ? 'composition' : view === 'editor' && selected?.children ? 'scrivenings' : dialog || view);
  const startTutorial = () => {
    setHelp(null);
    flush()
      .then(() => api.newProject('Tutorial Pneuma Sofer', 'tutorial'))
      .then(openResult)
      .catch(report);
  };
  // Format > Mod scenariu belongs to the BOOK, not the program (owner decision 2026-10-27):
  // stored as project.scriptFormat (null = off). Projects saved before the move have no key yet and
  // keep showing the old global settings.scriptFormat until a mode is picked for them (migration on
  // first choice). The global key stays in settings (not deleted) and is only written with no project open.
  const scriptFormat = project && project.scriptFormat !== undefined ? project.scriptFormat || null : settings?.scriptFormat || null;
  const setScriptFormat = async (f) => {
    const cur = projectRef.current || project;
    if (cur) {
      saveProject({ ...cur, scriptFormat: f || null });
      return;
    }
    await api.setSettings({ scriptFormat: f });
    setSettings(await api.getSettings());
  };
  const speechText = () => {
    const h = activeHandle();
    return h?.getSelectionText() || h?.getText?.() || '';
  };
  const exportScript = async (fmt) => {
    const h = activeHandle();
    if (!h || !api.exportScript) return;
    await api.exportScript(fmt, h.getHtml(), selected?.title || 'Scenariu');
  };
  const activeHandle = () => editorRefs.current.get(activeId.current) || editorRefs.current.get(selectedId);
  // T1 — navigarea din tastatură între panouri (docs/audit/scrivener3, Anexa A.6).
  const reviewTakesSide = Boolean(compactReview && reviewPanel && !composition);
  const openInspector = () => {
    if (reviewTakesSide) setReviewPanel(null);
    setShowInspector(true);
  };
  const toggleInspector = () => {
    if (reviewTakesSide) openInspector();
    else setShowInspector(value => !value);
  };
  const focusState = () => ({ hideBinder, splitOpen: Boolean(splitId), showInspector: !reviewTakesSide && (showInspector || (showResearch && dir)), showAi: showAi && aiEnabled });
  const focusPane = (target) => {
    if (target === 'binder' && hideBinder) setHideBinder(false);
    if (target === 'inspector' && (reviewTakesSide || (!showInspector && !(showResearch && dir)))) {
      openInspector();
      focusTargetRef.current = target;
      requestAnimationFrame(() => applyFocus(target, { root: document }));
      return;
    }
    if (target === 'ai' && !showAi) setShowAi(true);
    if (target === 'split' && !splitId) return; // split inexistent → fără efect (nu-l inventăm)
    focusTargetRef.current = target;
    applyFocus(target, {
      root: document,
      focusEditor: () => (target === 'split' ? editorRefs.current.get(`split:${splitId}`) : activeHandle())?.editor?.commands?.focus?.(),
    });
  };
  // Nivelul AI ales din meniul contextual are prioritate; altfel documentul activ.
  const scopedAiNode = aiScope ? findNode(project.tree, aiScope.nodeId) : null;
  const aiNode = scopedAiNode || (activeId.current && findNode(project.tree, activeId.current)) || selected;
  const aiContainerScope = Boolean(aiScope && ['book', 'manuscript', 'chapter'].includes(aiScope.level));
  const aiScopeLabel = !aiScope ? '' : aiScope.level === 'book' ? tr('ui.aiWorkspace.levelBook')
    : aiScope.level === 'manuscript' ? tr('ui.aiWorkspace.levelManuscript')
    : aiScope.level === 'chapter' ? tr('ui.aiWorkspace.levelChapter', { title: aiNode?.title || '' })
    : aiScope.level === 'selection' ? tr('ui.aiWorkspace.levelSelection')
    : tr('ui.aiWorkspace.levelSection', { title: aiNode?.title || '' });
  // AI din meniurile contextuale: panou andocat în pagină (nu fereastră) — ADL §4.3.
  const openAiFor = (scope, {panel=false}={}) => {
    if (panel && !aiAway) setAiPanelMode(true);
    setAiScope(scope);
    setShowEditorial(false);
    setShowAi(true);
  };
  // Props partajate: același asistent în fereastra flotantă ȘI în panoul lateral (un singur model).
  const aiPanelProps = {
    projectTitle: project.title,
    bookType: project?.bookType || '',
    containerScope: aiContainerScope,
    scopeLabel: aiScopeLabel,
    onOpenProjectSettings: () => setDialog('projectAi'),
    onOpenFormatting: () => { setSelectedId(aiNode.id); openDocumentFormatting('document'); },
    onRequestHandled: () => setAiRequest(null),
    projectDir: dir,
    api,
    hasKey: settings.hasApiKey,
    aiLabel: settings.aiLabel,
    aiModel: settings.aiModel,
    getHandle: activeHandle,
    node: aiNode,
    getText: () => {
      if (aiContainerScope && aiNode) {
        const ids = flatten(aiNode.children || []).filter((n) => n.type === 'text' && !n.locked).map((n) => n.id);
        if (aiNode.type === 'text') ids.unshift(aiNode.id);
        return ids.map((id) => htmlToText(docsNow()[id] || '')).filter((t) => t.trim()).join('\\n\\n');
      }
      return activeHandle()?.getSelectionText() || htmlToText(docsNow()[aiNode.id] || '');
    },
    hasSelection: () => Boolean(activeHandle()?.getSelectionText()),
    getContext: (args) => contextForAi({ ...args, wholeBook: aiScope?.level === 'book' }),
    onInsert: (text) => activeHandle()?.insertText(text),
    onReplace: (text) => activeHandle()?.replaceSelection(text),
    onReplaceAll: (text) => {
      const html = textToHtml(text);
      setEditorHtml(aiNode.id, html);
      writeDocNow(aiNode.id, html);
    },
    onSynopsis: (text) => patchNode(aiNode.id, { synopsis: text }),
    // Semnalele (măsură, fără AI) au propria suprafață — invocabile de aici, dar nu stau în AI.
    onOpenSignals: () => { flush().then(() => setDialog('signals')); },
    // Garda frazelor fixate (pachetul cărții): propunerea AI nu le schimbă fără confirmare.
    fixedPhrases: listFixedPhrases(project?.editorialProfile?.fixedPhrases || ''),
    onOpenSettings: openSettings,
    translateTo: LANG_NAMES[settings.translateTo || 'ro'] || settings.translateTo,
    request: aiRequest,
  };
  const editorialNode = aiNode && aiNode.type === 'text' ? aiNode : scrivSections[0] || null;
  // Look of the selection in the active editor, for "Redefine style from selection".
  const currentLook = () => {
    const ed = activeHandle()?.editor;
    if (!ed) return null;
    const align = ['center', 'right', 'justify'].find((a) => ed.isActive({ textAlign: a })) || '';
    return { bold: ed.isActive('bold'), italic: ed.isActive('italic'), underline: ed.isActive('underline'), align };
  };
  const linkTargets = flatten(project.tree)
    .filter((n) => !n.root && n.type !== 'folder' && !inTrash(n.id))
    .map((n) => ({ id: n.id, title: n.title }));
  // [[New title]] → new document (same folder as the current one, or the chosen folder, which is
  // remembered per project as the default).
  const linkFolders = flatten(project.tree)
    .filter((n) => n.children && !inTrash(n.id) && n.root !== 'trash')
    .map((n) => ({ id: n.id, title: n.title }));
  const createLinkedDoc = (fromId) => (label, folderId) => {
    const node = newNode('text', label);
    const pj = projectRef.current;
    const tree = insertLinkedDoc(pj.tree, fromId, folderId, node);
    binderHistory.current = historyPush(binderHistory.current, pj.tree, tree);
    saveProject({ ...pj, tree, newLinkFolderId: folderId || '' });
    setDocs((d) => ({ ...d, [node.id]: '<p></p>' }));
    api.writeDoc(dir, node.id, 'docs', projectRef.current.defaultDocHtml || '<p></p>').catch(report);
    return node;
  };
  const openLink = (id) => {
    if (findNode(project.tree, id)) {
      go(id);
      setView('editor');
    } else report(new Error(tr('ui.app.documentul_legat_nu_mai_exista')));
  };
  const chapterFolder = selected && selected.children ? selected : findParent(project.tree, selectedId) || project.tree[0];
  const chapterDocs = flatten(chapterFolder.children || [])
    .filter((n) => n.type === 'text' && !inTrash(n.id))
    .map((n) => ({ id: n.id, title: n.title, html: docs[n.id] || '' }));

  const templateFolder = project.templateFolder ? findNode(project.tree, project.templateFolder) : null;
  const docTemplates = listTemplates(project);
  const favorites = flatten(project.tree).filter((n) => n.favorite && !inTrash(n.id));
  const canContain = selected && !selected.root && selected.type !== 'file';

  // „Copy Documents as ToC" (aplicația de referință §22.2, P1 #28): selecția din binder ca cuprins static
  // cu tab-uri, gata de lipit în draft — dosar selectat aduce întregul subarbore, document
  // text doar pe el; titlurile documentelor text poartă `<$p>`, completat la compilare.
  const copyAsToCCommand = async () => {
    const ids = selectionList();
    if (!ids.length) return;
    const text = buildTocText(project.tree, { ids });
    if (!text) return;
    await navigator.clipboard.writeText(text);
    setToast(tr('ui.app.toc_copiat', { n: text.split('\n').length }));
  };

  const documentMenu = [
    { label: tr('cmd.splitTitle'), shortcut: 'Ctrl+Shift+K', action: () => splitDocument(true) },
    { label: tr('cmd.merge'), shortcut: 'Ctrl+Shift+M', action: mergeSelection },
    '-',
    { label: tr('cmd.stripNotationDoc'), action: () => stripNotationInDoc().catch(report), disabled: !selected || selected.root },
    { label: tr('cmd.stripNotationProject'), action: () => stripNotationInProject().catch(report) },
    { label: tr('cmd.convertAnnotToComment'), action: () => convertNotationInDoc('inline-annotation', 'comment').catch(report), disabled: !selected || selected.root },
    { label: tr('cmd.convertCommentToAnnot'), action: () => convertNotationInDoc('comment', 'inline-annotation').catch(report), disabled: !selected || selected.root },
    { label: tr('cmd.convertFootnoteToLinked'), action: () => convertNotationInDoc('inline-footnote', 'linked-footnote').catch(report), disabled: !selected || selected.root },
    { label: tr('cmd.convertLinkedToFootnote'), action: () => convertNotationInDoc('linked-footnote', 'inline-footnote').catch(report), disabled: !selected || selected.root },
    '-',
    { label: tr('ui.app.converteste_in_dosar'), action: () => setTree(convertNode(project.tree, selectedId, 'folder')), disabled: !canContain || selected.type === 'folder' },
    { label: tr('ui.app.converteste_in_document_text'), action: () => setTree(convertNode(project.tree, selectedId, 'text')), disabled: !canContain || selected.type === 'text' },
    { label: tr('ui.app.sorteaza_continutul_a_z'), action: () => setTree(sortChildren(project.tree, selectedId, 'title')), disabled: !selected?.children },
    { label: tr('ui.app.sorteaza_continutul_z_a'), action: () => setTree(sortChildren(project.tree, selectedId, 'title', true)), disabled: !selected?.children },
    { label: tr('ui.app.sorteaza_dupa_data_crearii'), action: () => setTree(sortChildren(project.tree, selectedId, 'created')), disabled: !selected?.children },
    '-',
    ...(templateFolder && templateFolder.children && templateFolder.children.length
      ? templateFolder.children.map((t) => ({ label: tr('ui.app.nou_din_sablon_x', { title: t.title }), action: () => newFromTemplate(t) }))
      : [{ label: tr('ui.app.nou_din_sablon_alege_dosarul'), action: () => {}, disabled: true }]),
    { label: tr('ui.app.adauga_fisiere_in_cercetare_imagini'), action: addMediaToResearch, disabled: !api.addMediaFiles },
    { label: tr('ui.rmedia.arhiveaza_web'), action: archiveWebPage, disabled: !api.archiveWebPage },
  ];

  const navigateMenu = [
    { label: tr('cmd.goto'), shortcut: shortcutFor('goto', settings), action: () => setDialog('goto') },
    { label: tr('cmd.prevDoc'), shortcut: 'Ctrl+Alt+↑', action: () => goSibling(-1) },
    { label: tr('cmd.nextDoc'), shortcut: 'Ctrl+Alt+↓', action: () => goSibling(1) },
    { label: tr('ui.app.dosarul_parinte'), action: () => {
      const parent = selectedId && findParent(project.tree, selectedId);
      if (parent) go(parent.id);
    } },
    { label: tr('cmd.back'), shortcut: 'Alt+←', action: back },
    { label: tr('cmd.forward'), shortcut: 'Alt+→', action: forward },
    // Favorites are listed first in Navigate › Go To; this line only explains how to add one.
    ...(favorites.length ? [] : ['-', { label: tr('ui.app.niciun_favorit_bifeaza_favorit_in'), action: () => {}, disabled: true }]),
  ];

  const openProjectStatistics = async () => {
    const source = textStatsSource();
    setStatsPassage(source.selection ? source.text : '');
    const currentDir = dir;
    try {
      const known = docsNow();
      const roots = project.tree.filter(n => n.root !== 'trash');
      const ids = flatten(roots).filter(n => n.type === 'text' && known[n.id] === undefined).map(n => n.id);
      const loaded = {};
      for (let i = 0; i < ids.length; i += 8) {
        const batch = await Promise.all(ids.slice(i, i + 8).map(async id => [id, await api.readDoc(currentDir, id, 'docs')]));
        if (dirNowRef.current !== currentDir) return;
        for (const [id, html] of batch) loaded[id] = String(html ?? '');
      }
      if (dirNowRef.current !== currentDir) return;
      if (Object.keys(loaded).length) setDocs(d => ({ ...loaded, ...d }));
      setDialog('stats');
    } catch (e) {
      if (dirNowRef.current === currentDir) report(e);
    }
  };
  const projectMenu = [
    // P9 2026-10-31 (owner X5): cross-menu duplicates removed from Proiect — find/advSearch live in Editare, import/backups/compile in Fișier, styles in Format.
    { label: tr('cmd.keywords'), action: () => setDialog('keywords') },
    '-',
    { label: tr('cmd.history'), action: () => setDialog('history'), disabled: !api.getHistory },
    '-',
    // D1 2026-10-27 — duplicate removed; door remains cmd.projectSettings via commandList.
    { label: tr('cmd.targets'), action: () => setFloats((f) => ({ ...f, targets: !f.targets })) },
    // Program "Setări…" removed from the Proiect menu (duplicate door; PROGRAM settings reorg 2026-10-27).
    // The program settings door is Unelte › Setări… (tools/settings); project and program never share a menu.
    // { label: tr('cmd.settings'), action: () => setDialog('settings') },
  ];

  // View > Filter (aplicația de referință §11.4): opens only over a corkboard or outliner.
  const openViewFilter = () => {
    if (view !== 'corkboard' && view !== 'outline') return;
    setViewFilter((f) => ({ ...f, open: true }));
  };

  // Command registry: every command has an id, a label, a menu group and a
  // configurable shortcut. Used by the keyboard handler, the native menu and Settings.
  const editorHandle = () => editorRefs.current.get(activeId.current) || editorRefs.current.get(selectedId);
  editorHandleRef.current = editorHandle; // ADL T5: captura/restaurarea citesc handle-ul curent, nu cel de la mount
  const commandList = [
    ['file', 'save', tr('cmd.save'), () => saveCommand().then(() => dir && api.backupOnSave?.(dir)).catch(report)],
    ['file', 'saveAs', tr('cmd.saveAs'), () => saveAs().catch(report), !api.saveProjectAs],
    ['file', 'compile', tr('cmd.compile'), () => ensureSaved().then(() => setDialog('compile')).catch(report)],
    ['file', 'import', tr('cmd.import'), () => setDialog('import')],
    ['file', 'importFiles', tr('cmd.importFiles'), () => setDialog('importSplit'), !api.importFiles],
    ['file', 'importOpml', tr('cmd.importOpml'), () => importOpmlOutline().catch(report), !api.importOpml],
    ['file', 'importWeb', tr('cmd.importWeb'), () => importWeb().catch(report), !api.importWebPage],
    ['file', 'transcribeAudio', tr('cmd.transcribeAudio'), async () => {
      const file = await speechApi.dtedPickAudio();
      if (file) dict.transcribe({ title: file.split(/[\\/]/).pop() }, (id) => speechApi.dtedTranscribe(file, id));
    }, !speechApi.dtedTranscribe],
    ['document', 'transcribeMedia', tr('cmd.transcribeMedia'), () => dict.transcribe({ title: selected.title }, (id) => speechApi.dtedTranscribeMedia(dir, selected.media, id)), !speechApi.dtedTranscribeMedia || !selected || selected.type !== 'file' || !AUDIO_EXT.test(selected.media || '')],
    ['tools', 'dictate', tr('cmd.dictate'), () => (dict.dictation ? dict.stop() : dict.start()), !dict.available],
    ['file', 'exportFiles', tr('cmd.exportFiles'), () => ensureSaved().then(() => setDialog('export')).catch(report)],
    ...(api.importScriv ? [['file', 'convertScrivProject', tr('menu.fileConvertScriv'), convertScrivFromFile]] : []),
    ['file', 'print', tr('cmd.print'), printCurrent, !api.printDocument && !api.printDocuments],
    ['file', 'backups', tr('cmd.backups'), () => setDialog('backup'), !api.listBackups],
    ['file', 'backupNow', tr('cmd.backupNow'), () => ensureSaved().then(() => api.backupNow(dir)).then((f) => f && setToast(tr('ui.g4.backupFacut', { file: f }))).catch(report), !api.backupNow],
    ['file', 'backupTo', tr('cmd.backupTo'), () => ensureSaved().then(() => api.backupTo(dir)).then((f) => f && setToast(tr('ui.g4.backupFacut', { file: f }))).catch(report), !api.backupTo],
    ['file', 'closeProject', tr('cmd.closeProject'), closeProject],
    ['edit', 'findDoc', tr('cmd.findDoc'), () => (view==='corkboard'||view==='outline') ? setViewFilter(f=>({...f,open:true})) : editorHandle()?.openFind()],
    ['edit', 'findNext', tr('cmd.findNext'), () => { const h = editorHandle(); if (h && !h.findAgain(1)) h.openFind(); }],
    ['edit', 'findPrev', tr('cmd.findPrev'), () => { const h = editorHandle(); if (h && !h.findAgain(-1)) h.openFind(); }],
    ['edit', 'findUseSel', tr('cmd.findUseSel'), () => editorHandle()?.useSelectionForFind()],
    ['edit', 'findProject', tr('cmd.findProject'), () => { setFindSeed(''); setDialog('find'); }],
    ['edit', 'findFormat', tr('cmd.findFormat'), () => editorHandle()?.openFormatFind()],
    ['edit', 'advSearch', tr('cmd.advSearch'), () => { setSearchSeed(''); setDialog('advsearch'); }],
    ['edit', 'quickSearch', tr('cmd.quickSearch'), () => setDialog('quicksearch')],
    ['edit', 'viewFilter', tr('cmd.viewFilter'), openViewFilter, !(view === 'corkboard' || view === 'outline')],
    ['view', 'viewEditor', 'Editor', () => setView('editor')],
    ['view', 'viewCorkboard', 'Corkboard', () => setView('corkboard')],
    ['view', 'viewOutline', 'Outline', () => setView('outline')],
    ['view', 'zoomIn', tr('cmd.zoomIn'), () => setZoom(curZoom() + 10)],
    ['view', 'zoomOut', tr('cmd.zoomOut'), () => setZoom(curZoom() - 10)],
    ['view', 'lineNumbers', tr('cmd.lineNumbers'), () => toggleView('lineNumbers')],
    ['view', 'lockInPlace', tr('cmd.lockInPlace'), () => toggleLockPane()],
    ['insert', 'equation', tr('cmd.equation'), () => editorHandle()?.insertEquation?.()],
    ['format', 'stylesPanel', tr('cmd.stylesPanel'), () => toggleView('stylesPanel')],
    ['view', 'zoomReset', tr('cmd.zoomReset'), () => setZoom(100)],
    ['view', 'pageFull', tr('cmd.pageFull'), () => setEditorView({ ...editorView, fullWidth: !editorView.fullWidth })],
    ['view', 'composition', tr('cmd.composition'), () => { setView('editor'); setComposition((c) => !c); }],
    ['view', 'toggleInspector', tr('cmd.toggleInspector'), toggleInspector],
    ['view', 'toggleBinder', tr('cmd.toggleBinder'), () => setHideBinder((v) => !v)],
    ['document', 'split', tr('cmd.split'), () => splitDocument(false)],
    ['view', 'quickRef', tr('cmd.quickRef'), () => selected && !selected.root && openQuickRef(selected.id)],
    ['nav', 'goto', tr('cmd.goto'), () => setDialog('goto')],
    // T1 (Anexa A — Move Focus To): navigarea panourilor din tastatură; panoul închis se deschide.
    ['nav', 'focusCycle', tr('cmd.focusCycle'), () => focusPane(nextTarget(focusTargetRef.current, focusState(), 1))],
    ['nav', 'focusCycleBack', tr('cmd.focusCycleBack'), () => focusPane(nextTarget(focusTargetRef.current, focusState(), -1))],
    ['nav', 'focusEditor', tr('cmd.focusEditor'), () => focusPane('editor'), !selected],
    ['nav', 'focusBinder', tr('cmd.focusBinder'), () => focusPane('binder')],
    ['nav', 'focusInspector', tr('cmd.focusInspector'), () => focusPane('inspector'), !selected],
    ['nav', 'focusAi', tr('cmd.focusAi'), () => focusPane('ai'), !aiEnabled],
    ['nav', 'searchResults', tr('cmd.searchResults'), () => {
      if (!(project.collections || []).some((c) => c.id === SEARCH_RESULTS_ID)) saveProject(ensureSearchResults(project));
      setActiveCollectionId(SEARCH_RESULTS_ID);
    }],
    ['nav', 'prevDoc', tr('cmd.prevDoc'), () => goSibling(-1)],
    ['nav', 'nextDoc', tr('cmd.nextDoc'), () => goSibling(1)],
    ['nav', 'back', tr('cmd.back'), back],
    ['nav', 'forward', tr('cmd.forward'), forward],
    ['project', 'newText', tr('cmd.newText'), () => addItem('text')],
    ['project', 'newFolder', tr('cmd.newFolder'), () => addItem('folder')],
    ['project', 'projectSettings', tr('cmd.projectSettings'), () => setDialog('projectSettings')],
    ['project', 'targets', tr('cmd.targets'), () => setFloats((f) => ({ ...f, targets: !f.targets }))],
    ['tools', 'stats', tr('cmd.stats'), () => openProjectStatistics()],
    // P10 2026-10-31 (owner X6): textStats unified into Statistici… — the live selection window opens from the dialog.
    ['project', 'keywords', tr('cmd.keywords'), () => setDialog('keywords')],
    ['project', 'history', tr('cmd.history'), async () => {
      await flush();
      await recordHistory(true);
      setDialog('history');
    }, !api.getHistory],
    ['project', 'team', tr('cmd.team'), () => setDialog('team'), !api.teamFiles],
    ['document', 'splitTitle', tr('cmd.splitTitle'), () => splitDocument(true)],
    ['document', 'merge', tr('cmd.merge'), mergeSelection],
    // T2 (Anexa A — goluri P1/P2): organizare la alegerea curentă, din meniu, nu doar din meniul contextual.
    ['document', 'moveToTrash', tr('cmd.moveToTrash'), () => trashSelection(), !selected || Boolean(selected.root) || inTrash(selectedId)],
    ['document', 'groupDocuments', tr('cmd.groupDocuments'), () => groupItems(selectionList()), selectedIds.size < 1],
    ['document', 'ungroup', tr('cmd.ungroup'), () => {
      const next = ungroupFolder(project.tree, selectedId);
      if (next === project.tree) return;
      setTreeU(next);
      setToast(tr('ui.app.dosar_degrupat'));
    }, !selected || selected.type !== 'folder' || !(selected.children || []).length || Boolean(selected.root)],
    ['document', 'copyTo', tr('cmd.copyTo'), () => setDialog('copyTo'), !selected || Boolean(selected.root)],
    ['document', 'copyToProject', tr('cmd.copyToProject'), () => setCopyToOpen(true), !selected || Boolean(selected.root)],
    ['document', 'setSelTextAsTitle', tr('cmd.setSelTextAsTitle'), () => {
      const t = (activeHandle()?.getSelectionText() || '').trim();
      if (!t) return;
      patchNode(selectedId, { title: t.slice(0, 200) });
    }, !selected || !(activeHandle()?.getSelectionText() || '').trim()],
    ['document', 'clearTitle', tr('cmd.clearTitle'), () => patchNode(selectedId, { title: '' }), !selected || Boolean(selected.root)],
    ['edit', 'selectWithSubdocs', tr('cmd.selectWithSubdocs'), () => {
      const all = [selectedId, ...flatten(findNode(project.tree, selectedId)?.children || []).map((n) => n.id)];
      setSelectedIds(new Set(all));
      setSelectedId(selectedId);
    }, !selected || Boolean(selected.root)],
    ['edit', 'copyTextOfDocs', tr('cmd.copyTextOfDocs'), async () => {
      const text = selectionList().map((id) => htmlToText(docsNow()[id] || '')).filter((x) => x.trim()).join('\n\n');
      await navigator.clipboard?.writeText(text);
      setToast(tr('ui.app.text_copiat'));
    }, selectedIds.size < 1],
    ['nav', 'revealDraft', tr('cmd.revealDraft'), () => { const r = project.tree.find((x) => x.root === 'draft'); if (r) go(r.id); }, !project?.tree?.length],
    ['view', 'expandAll', tr('cmd.expandAll'), () => window.dispatchEvent(new CustomEvent('pneuma:binder-set-all-collapsed', { detail: { collapsed: false } }))],
    ['view', 'collapseAll', tr('cmd.collapseAll'), () => window.dispatchEvent(new CustomEvent('pneuma:binder-set-all-collapsed', { detail: { collapsed: true } }))],
    ['document', 'copyAsToC', tr('cmd.copyAsToC'), () => copyAsToCCommand().catch(report), !selectedId],
    ['document', 'duplicate', tr('cmd.duplicate'), (payload) => selectedIds.size > 1 ? copyItems(selectionList(), selectionList().at(-1), 'after').catch(report) : duplicateSelection(payload?.includeChildren !== false)],
    ['document', 'snapshot', tr('cmd.snapshot'), async () => {
      if (!selected || selected.root) return;
      await takeSnapshotOf(selected.id, `Snapshot ${new Date().toLocaleString(uiLocale())}`);
    }],
    ['document', 'snapshotTitled', tr('cmd.snapshotTitled'), async () => {
      if (!selected || selected.root) return;
      const name = await uiPrompt(tr('ui.inspector.titlul_snapshot_ului'), 'Snapshot');
      if (name === null) return;
      await takeSnapshotOf(selected.id, name.trim() || 'Snapshot');
    }],
    ['document', 'snapshotManager', tr('cmd.snapshotManager'), () => flush().then(() => { refreshSnapCounts(); setDialog('snapshotManager'); })],
    ['format', 'formatDocument', tr('cmd.formatDocument'), () => openDocumentFormatting('document'), !alignmentTargets(project?.tree, 'document', selectedId).length],
    ['format', 'formatManuscript', tr('cmd.formatManuscript'), () => openDocumentFormatting('draft'), !alignmentTargets(project?.tree, 'draft').length],
    ['format', 'styles', tr('cmd.styles'), () => setDialog('styles')],
    // Style navigation (aplicația de referință §17.4.1, P1 #27): the Editor handle re-reads the caret at
    // click time and returns false on an unstyled paragraph — the disabled flag below only
    // mirrors that state for the menus (reported on transitions via onSelectionStyle).
    ['format', 'selectStyleRange', tr('cmd.selectStyleRange'), () => activeHandle()?.selectStyleRange(), !stylePara],
    ['format', 'nextInSameStyle', tr('cmd.nextInSameStyle'), () => activeHandle()?.nextInSameStyle(), !stylePara],
    ['format', 'prevInSameStyle', tr('cmd.prevInSameStyle'), () => activeHandle()?.prevInSameStyle(), !stylePara],
    ['format', 'selectAllWithStyle', tr('cmd.selectAllWithStyle'), () => activeHandle()?.selectAllWithStyle(), !stylePara],
    ['format', 'toggleRuler', tr('cmd.toggleRuler'), () => toggleView('ruler')],
    ['format', 'preserveFormat', tr('cmd.preserveFormat'), () => activeHandle()?.editor?.chain().focus().togglePreserveFormat().run()],
    ['format', 'resetIndents', tr('cmd.resetIndents'), () => activeHandle()?.editor?.chain().focus().setParagraphFormat({ indentLeft: null, firstIndent: null }).run()],
    ['format', 'smallCaps', tr('cmd.smallCaps'), () => activeHandle()?.editor?.chain().focus().toggleSmallCaps().run()],
    ['format', 'smallCapsOff', tr('cmd.smallCapsOff'), () => activeHandle()?.editor?.chain().focus().toggleSmallCaps().toggleSmallCaps().run()],
    ['format', 'convertDefaultDraft', tr('cmd.convertDefaultDraft'), () => convertFormattingDraft().catch(report), !project],
    ['format', 'convertDefaultAll', tr('cmd.convertDefaultAll'), () => convertFormattingAll().catch(report), !project],
    ['view', 'dialogueFocus', tr('cmd.dialogueFocus'), () => setDialog('dialoguefocus')],
    ['view', 'fullWidth', tr('cmd.fullWidth'), () => setEditorView({ ...editorViewRef.current, fullWidth: !editorViewRef.current.fullWidth, pageView: false }), !selected],
    ['ai', 'irep', aiEnabled ? 'I-REP / I-EDIT' : 'I-REP', () => { setShowEditorial((v) => !v); setShowAi(true); }],
    ['ai', 'iedit', tr('cmd.iedit'), () => { setShowEditorial(true); setShowAi(true); setEditorialTabReq({ tab: 'edit', n: Date.now() }); }, !aiEnabled],
    ['ai', 'aiCancelJob', tr('cmd.aiCancelJob'), () => api.cancelAi().catch(report), !api.cancelAi],
    ['ai', 'ai', tr('ui.aiWorkspace.title'), () => setShowAi((v) => !v), !aiEnabled],
    // Two separate AI doors (owner decision 2026-10-27): program AI (global) and project AI (open book).
    ['ai', 'aiSettings', tr('cmd.aiSettings'), () => openSettings('ai')],
    ['ai', 'aiProjectSettings', tr('cmd.aiProjectSettings'), () => setDialog('projectAi'), !project],
    ['ai', 'mcpConnect', tr('cmd.mcpConnect'), () => setDialog('mcp'), !api.mcpConnectInfo],
    ['app', 'customizeToolbar', tr('cmd.customizeToolbar'), () => setDialog('toolbars')],
    ['view', 'copyholder', tr('cmd.copyholder'), () => openCopyholder(selected?.id), !selected || Boolean(selected.root) || Boolean(selected.children)],
    ['view', 'copyholderClose', tr('cmd.copyholderClose'), () => setCopyholder(null), !copyholder],
    ['view', 'splitEditor', tr('cmd.splitEditor'), () => openSplit(splitId ? null : selected && !selected.root ? selected.id : null)],
    ['view', 'floatInspector', tr('cmd.floatInspector'), () => setShowFloatInspector((v) => !v), !composition],
    ['view', 'viewTimeline', 'Cronologie', () => showWholeBook('timeline')],
    ['view', 'viewRelations', tr('cmd.viewRelations'), () => showWholeBook('relations')],
    ['view', 'viewPacing', tr('cmd.viewPacing'), () => showWholeBook('pacing')],
    // Focus lingvistic: acces EXCLUSIV prin Vizualizare → Lectură (readingLensItems — directivă
    // autor 23.11). Tuple-urile posNouns/posVerbs/posOff au fost eliminate din registru — apareau
    // ca duplicate direct în meniul Vizualizare lângă submeniul Lectură.
    ['project', 'bookmarks', tr('cmd.bookmarks'), () => setDialog('bookmarks')],
    ['project', 'bookmarkAdd', tr('cmd.bookmarkAdd'), () => !(project.bookmarks || []).some((b) => b.id === selectedId) && saveProject({ ...project, bookmarks: [...(project.bookmarks || []), { id: selectedId, title: selected?.title }] }), !selectedId],
    ['project', 'projectNotes', tr('cmd.projectNotes'), () => setDialog('projectNotes')],
    ['file', 'exportScriv', tr('cmd.exportScriv'), () => exportScrivCmd().catch(report), !api.exportScriv],
    ['file', 'syncOut', tr('cmd.syncOut'), () => syncOutCmd().catch(report), !api.syncOut],
    ['file', 'syncIn', tr('cmd.syncIn'), () => syncInCmd().catch(report), !api.syncIn || !project?.syncFolder],
    ['file', 'importZotero', tr('cmd.importZotero'), () => api.importZotero({}).then((r) => {
      const merged = mergeBibliography(project.bibliography || [], r.entries || []);
      saveProject({ ...project, bibliography: merged });
      setToast(tr('ui.app.zotero_importat', { n: (r.entries || []).length }));
    }).catch(report), !api.importZotero],
    ['file', 'importBib', tr('cmd.importBib'), () => api.importBibliography().then((r) => r && saveProject({ ...project, bibliography: r.entries })).catch(report), !api.importBibliography],
    ['file', 'exportLatex', tr('cmd.exportLatex'), () => flush().then(() => api.exportLatex(dir, project)).catch(report), !api.exportLatex],
    ['file', 'exportPandoc', tr('cmd.exportPandoc'), () => flush().then(() => api.exportPandoc(dir, project)).catch(report), !api.exportPandoc],
    ['file', 'exportMmd', tr('cmd.exportMmd'), () => flush().then(() => api.exportPandoc(dir, project, { flavor: 'mmd' })).catch(report), !api.exportPandoc],
    ['ai', 'aiBulkSynopsis', tr('cmd.aiBulkSynopsis'), () => runBulkSynopsis().catch(report), !aiEnabled || !api.aiBulkSynopsis],
    ['ai', 'aiConsistency', tr('cmd.aiConsistency'), () => runConsistency().catch(report), !aiEnabled || !api.aiConsistency],
    ['ai', 'aiZoomReview', tr('cmd.aiZoomReview'), () => runZoomReview(ZOOM_LEVELS).catch(report), !aiEnabled || !api.aiZoomReview],
    ['ai', 'nlmExport', tr('cmd.nlmExport'), () => flush().then(() => api.nlmExport(dir)).then((r) => r && setToast(tr('ui.app.notebooklm_x_surse_in_x', { length: r.files.length, dir: r.dir, v2: r.warnings.length ? ` ${r.warnings.join(' ')}` : '' }))).catch(report), !dir || !api.nlmExport],
    ['ai', 'nlmOpen', tr('cmd.nlmOpen'), () => api.nlmOpen().catch(report), !api.nlmOpen],
    ['window', 'newWindow', tr('cmd.newWindow'), () => api.newWindow().catch(report), !api.newWindow],
    ['file', 'exportBundle', tr('cmd.exportBundle'), () => ensureSaved().then(() => api.exportBundle(dir)).catch(report), !api.exportBundle],
    ['file', 'importBundle', tr('cmd.importBundle'), () => api.importBundle().then(openResult).catch(report), !api.importBundle],
    ['tools', 'research', tr('cmd.research'), () => setShowResearch((v) => !v), !api.ragQuery],
    // Reparații simple (directivă autor): deterministe, fără AI — casă proprie în Unelte, nu în fereastra AI.
    ['tools', 'simpleRepairs', tr('cmd.simpleRepairs'), () => flush().then(() => setDialog('simpleRepairs')), !selected || selected.type !== 'text'],
    // Panou de semnale (directivă autor): măsură deterministă (ritm + semnale de limbă), fără AI.
    ['tools', 'signals', tr('cmd.signals'), () => flush().then(() => setDialog('signals')), !selected || selected.type !== 'text'],
    ['tools', 'glossaries', tr('cmd.glossaries'), () => generateGlossaries().catch(report)],
    ['file', 'editorPackage', tr('cmd.editorPackage'), () => flush().then(() => api.editorPackage(dir, project)).then((r) => r && setToast(tr('ui.app.pachet_creat_in_x_x', { dir: r.dir, length: r.files.length }))).catch(report), !api.editorPackage],
    ['file', 'saveTemplate', tr('cmd.saveTemplate'), () => flush().then(() => setDialog('saveTemplate')), !api.saveAsTemplate],
    ['file', 'pageSetup', tr('cmd.pageSetup'), () => setDialog('pageSetup'), !api.getPageSetup],
    ['file', 'printPreview', tr('cmd.printPreview'), () => openPrintPreview(), !api.printPreview],
    ['help', 'helpFinder', tr('cmd.helpFinder'), () => setHelpFinder(true)],
    ['help', 'help', 'Manualul Pneuma Sofer', () => setHelp({ topic: null, tab: 'manual' })],
    ['help', 'helpContext', tr('cmd.helpContext'), () => setHelp({ topic: helpContext(), tab: 'manual' })],
    ['help', 'helpShortcuts', tr('cmd.helpShortcuts'), () => setHelp({ topic: null, tab: 'shortcuts' })],
    ['help', 'helpPlaceholders', tr('cmd.helpPlaceholders'), () => setHelp({ topic: null, tab: 'placeholders' })],
    ['help', 'helpSyntax', tr('cmd.helpSyntax'), () => setHelp({ topic: null, tab: 'syntax' })],
    ['help', 'tutorial', 'Tutorial interactiv', startTutorial, !api.newProject],
    ['help', 'reportIssue', tr('cmd.reportIssue'), () => setReportOpen(true)],
    ['help', 'checkUpdates', tr('cmd.checkUpdates'), () => setUpdateOpen({ initial: null }), !api.updateCheck],
    ['help', 'about', tr('cmd.about'), () => setAboutOpen(true)],
    ['tools', 'nameGen', tr('cmd.nameGen'), () => setDialog('names')],
    ['tools', 'scratchpad', 'Ciorne (Scratchpad)', () => setShowScratch((v) => !v)],
    ['tools', 'readingChanges', tr('cmd.readingChanges'), () => openReviewPanel('changes')],
    ['tools', 'passageAudit', tr('cmd.passageAudit'), () => openReviewPanel('audit')],
    ['tools', 'speech', tr('cmd.speech'), () => setShowSpeech((v) => !v)],
    ['format', 'scriptOff', tr('cmd.scriptOff'), () => setScriptFormat(null).catch(report), !scriptFormat],
    ...SCRIPT_FORMAT_LIST.map((f) => ['format', `script_${f.id}`, tr('ui.app.mod_scenariu_x', { label: tr(`ui.scriptFormat.${f.id}`) }), () => setScriptFormat(f.id).catch(report), scriptFormat === f.id]),
    ['file', 'exportFdx', tr('cmd.exportFdx'), () => flush().then(() => exportScript('fdx')).catch(report), !api.exportScript || !scriptFormat],
    ['file', 'exportFountain', tr('cmd.exportFountain'), () => flush().then(() => exportScript('fountain')).catch(report), !api.exportScript || !scriptFormat],
    ['app', 'settings', tr('cmd.settings'), () => setDialog('settings')],
    ['app', 'shortcuts', tr('cmd.shortcuts'), () => setDialog('shortcuts')],
    ['window', 'saveLayout', tr('cmd.saveLayout'), saveLayout],
    ['window', 'manageLayouts', tr('cmd.manageLayouts'), () => setDialog('layouts')],
    ['view', 'pageViewSetup', tr('cmd.pageViewSetup'), () => setEditorView({ ...editorView, pageView: !(editorView.pageView && editorView.pageSize === 'setup'), pageSize: 'setup' })],
    ['view', 'linguisticFocus', tr('cmd.linguisticFocus'), () => toggleFloat('lf')],
    ['project', 'keywordsHud', tr('cmd.keywordsHud'), () => toggleFloat('kh')],
    ['project', 'codex', tr('cmd.codex'), () => setDialog('codex'), !project],
    ['format', 'specialChars', tr('cmd.specialChars'), () => toggleFloat('sc')],
    ['project', 'autoCompleteList', tr('cmd.autoCompleteList'), () => setDialog('autoComplete')],
    ['edit', 'autoComplete', tr('cmd.autoComplete'), () => autoCompleteWord()],
    ['window', 'fullScreen', 'Ecran complet', toggleFullScreen],
    ['document', 'moveTo', tr('cmd.moveTo'),
    // T2+ (Anexa A, EDIT.31–34): mutarea selecției din tastatură — Sus/Jos = ordine în părinte;
    // Stânga = la părintele părintelui (înăuntru e prin drag/Move To), Dreapta = în primul copil-vecin.
    ['document', 'moveUp', tr('cmd.moveUp'), () => moveSel('up'), !selected || Boolean(selected.root)],
    ['document', 'moveDown', tr('cmd.moveDown'), () => moveSel('down'), !selected || Boolean(selected.root)],
    ['document', 'moveLeft', tr('cmd.moveLeft'), () => moveSel('left'), !selected || Boolean(selected.root)],
    ['document', 'moveRight', tr('cmd.moveRight'), () => moveSel('right'), !selected || Boolean(selected.root)], () => setDialog('moveTo'), !selectionList().length],
    ['document', 'toggleSeparator', tr('cmd.toggleSeparator'), toggleSeparator, !selectionList().length],
    ['document', 'restoreTrash', tr('cmd.restoreTrash'), restoreSelection, !selectionList().some((id) => inTrash(id))],
    ['edit', 'appendSelection', tr('cmd.appendSelection'), () => setDialog('appendTo')],
    ['document', 'openExternal', tr('cmd.openExternal'), openMediaExternal, !selected?.media?.file || !api.openMediaExternal],
    ['document', 'autoSynopsis', tr('cmd.autoSynopsis'), () => autoSynopsisSelection().catch(report), !selectionList().length],
    ['document', 'snapshotSelection', tr('cmd.snapshotSelection'), () => snapshotSelection().catch(report), !selectionList().length],
    ['document', 'stripNotationDoc', tr('cmd.stripNotationDoc'), () => stripNotationInDoc().catch(report), !selected || selected.root],
    ['document', 'stripNotationProject', tr('cmd.stripNotationProject'), () => stripNotationInProject().catch(report)],
    ['document', 'convertAnnotToComment', tr('cmd.convertAnnotToComment'), () => convertNotationInDoc('inline-annotation', 'comment').catch(report), !selected || selected.root],
    ['document', 'convertCommentToAnnot', tr('cmd.convertCommentToAnnot'), () => convertNotationInDoc('comment', 'inline-annotation').catch(report), !selected || selected.root],
    ['document', 'convertFootnoteToLinked', tr('cmd.convertFootnoteToLinked'), () => convertNotationInDoc('inline-footnote', 'linked-footnote').catch(report), !selected || selected.root],
    ['document', 'convertLinkedToFootnote', tr('cmd.convertLinkedToFootnote'), () => convertNotationInDoc('linked-footnote', 'inline-footnote').catch(report), !selected || selected.root],
    ['nav', 'revealBinder', tr('cmd.revealBinder'), revealInBinder, !selectedId],
    ['nav', 'hoist', tr('cmd.hoist'), hoistSelection, !selected],
    ['nav', 'unhoist', tr('cmd.unhoist'), () => setHoistId(null), !hoistId],
    ['view', 'scrivSelection', tr('cmd.scrivSelection'), () => openScrivenings(tr('ui.app.x_documente_selectate', { length: selectionList().length }), selectionList())],
    ['view', 'scrivCollection', tr('cmd.scrivCollection'), () => openScrivenings(activeCollection?.title || '', collectionIds || []), !activeCollection],
    ['view', 'scrivTitles', tr('cmd.scrivTitles'), () => toggleView('scrivShowTitles')],
    ['view', 'scrivSeparators', tr('cmd.scrivSeparators'), () => toggleView('scrivHideSeparators')],
    ['view', 'toggleFormatBar', tr('cmd.toggleFormatBar'), () => toggleView('hideFormatBar')],
    ['view', 'toggleComments', tr('cmd.toggleComments'), () => toggleView('hideComments')],
    ['view', 'toggleRevisions', 'Aspect text: culorile reviziilor', () => toggleView('hideRevisions')],
    ['view', 'splitHorizontal', tr('cmd.splitHorizontal'), () => toggleView('splitHorizontal')],
    ['view', 'swapPanes', tr('cmd.swapPanes'), swapPanes, !splitId],
    ['tools', 'lookupDict', tr('cmd.lookupDict'), () => lookupWord('dictionary')],
    ['tools', 'lookupSyn', tr('cmd.lookupSyn'), () => lookupWord('synonyms')],
    ['tools', 'lookupWiki', tr('cmd.lookupWiki'), () => lookupWord('wikipedia')],
    ['tools', 'lookupGoogle', tr('cmd.lookupGoogle'), () => lookupWord('google')],
    ['edit', 'selectWord', tr('cmd.selectWord'), () => activeHandle()?.selectAround('word')],
    ['edit', 'selectSentence', tr('cmd.selectSentence'), () => activeHandle()?.selectAround('sentence')],
    ['edit', 'selectParagraph', tr('cmd.selectParagraph'), () => activeHandle()?.selectAround('paragraph')],
    ['tools', 'selDeepl', tr('cmd.selDeepl'), () => lookupWord('deepl')],
    ['tools', 'selGoogleTranslate', tr('cmd.selGoogleTranslate'), () => lookupWord('googleTranslate')],
    ['tools', 'selLinguee', tr('cmd.selLinguee'), () => lookupWord('linguee')],
    ['tools', 'selIate', tr('cmd.selIate'), () => lookupWord('iate')],
    ['tools', 'selWiktionary', tr('cmd.selWiktionary'), () => lookupWord('wiktionary')],
    ['tools', 'selScholar', tr('cmd.selScholar'), () => lookupWord('scholar')],
    ['ai', 'aiResearchSel', tr('cmd.aiResearchSel'), () => aiOnSelection('research'), !aiEnabled],
    ['ai', 'aiDefineSel', tr('cmd.aiDefineSel'), () => aiOnSelection('define'), !aiEnabled],
    ['ai', 'aiTranslateSel', tr('cmd.aiTranslateSel'), () => aiOnSelection('translate'), !aiEnabled],
    ['ai', 'aiProofreadSel', tr('cmd.aiProofreadSel'), () => aiOnSelection('proofread'), !aiEnabled],
    ['tools', 'findSel', tr('cmd.findSel'), searchProjectFor],
    ['tools', 'researchSel', tr('cmd.researchSel'), () => researchSelection('search'), !api.ragQuery],
    ['ai', 'researchAskSel', tr('cmd.researchAskSel'), () => researchSelection('ask'), !api.ragAsk || !aiEnabled],
    ['tools', 'glossaryAdd', tr('cmd.glossaryAdd'), addToGlossary],
    ['tools', 'deeplInApp', tr('cmd.deeplInApp'), () => runService('translate', 'deepl'), !api.translateText],
    ['tools', 'googleInApp', tr('cmd.googleInApp'), () => runService('translate', 'google'), !api.translateText],
    ['tools', 'synonymsInApp', tr('cmd.synonymsInApp'), () => synonymsInApp(), !api.fetchSynonyms],
    // Read aloud (built-in voice) — also reachable from the native right-click menu via menu:command.
    ['tools', 'readSel', tr('cmd.readSel'), () => reader.read(selectedText()), !reader.canRead],
    ['tools', 'readHere', tr('cmd.readHere'), () => reader.read(textFromCursor()), !reader.canRead],
    ['tools', 'readSentence', tr('cmd.readSentence'), () => reader.read(sentenceAtCursor()), !reader.canRead],
    ['tools', 'readParagraph', tr('cmd.readParagraph'), () => reader.read(paragraphAtCursor()), !reader.canRead],
    ['tools', 'readAll', tr('cmd.readAll'), () => reader.read(wholeDocText()), !reader.canRead],
    ['tools', 'readBook', tr('cmd.readBook'), () => bookText().then((t) => reader.read(t)).catch(report), !reader.canRead],
    ['tools', 'stopRead', tr('cmd.stopRead'), () => reader.stop()],
    // Dictarea — și din meniul contextual (nativul trimite menu:command; cel in-app o apelează direct).
    ['tools', 'dictateHere', tr('cmd.dictateHere'), dictateAtCursor, !dict.available],
    ['tools', 'dictateSel', tr('cmd.dictateSel'), () => dict.start(), !dict.available],
    ['tools', 'dictateStop', tr('cmd.dictateStop'), () => dict.stop(), !dict.dictation],
    ['tools', 'grammarSel', tr('cmd.grammarSel'), () => runService('grammar'), !api.checkGrammar],
    ['ai', 'nlmAskSel', tr('cmd.nlmAskSel'), askNotebookLm, !api.nlmOpen],
    ['ai', 'nlmConsultSel', tr('cmd.nlmConsultSel'), consultNotebookLm, !aiEnabled || !api.nlmConsult],
    ['ai', 'nlmAskDoc', tr('cmd.nlmAskDoc'), askNotebookLmAboutDoc, !aiEnabled || !api.nlmAsk],
    ['ai', 'nlmStudio', tr('cmd.nlmStudio'), () => openNotebookStudio(tr('ui.app.nlm_studio_studio')), !api.nlmOpen],
    ['ai', 'nlmExport', tr('cmd.nlmExport'), () => flush().then(() => api.nlmExport(dir)).then((r) => r && setToast(tr('ui.app.notebooklm_x_surse_in_x', { length: r.files.length, dir: r.dir, v2: r.warnings.length ? ` ${r.warnings.join(' ')}` : '' }))).catch(report), !dir || !api.nlmExport],
    ['tools', 'checkSpelling', tr('cmd.checkSpelling'), () => api.recheckSpelling().catch(report), !api.recheckSpelling],
    ...(settings.layouts || []).map((l, i) => ['window', `layout:${i}`, `Layout: ${l.name}`, () => applyLayout(l)]),
  ];
  // AI off: every command that needs Claude is left out (menus, shortcuts, native menu); I-REP stays.
  // MCP needs the desktop app (browser mode has no api.mcpConnectInfo).
  const activeCommands = commandList.filter(([, id]) => (aiEnabled || !AI_ONLY_COMMANDS.has(id)) && (id !== 'mcpConnect' || api.mcpConnectInfo));
  const applicability = {
    node: selected && { ...selected, inTrash: inTrash(selected.id) },
    nodes: selectionList().map((id) => ({ ...findNode(project.tree, id), inTrash: inTrash(id) })),
    textSelection: selectedText().trim(), reading: reader.reading,
    services: serviceAvailability, canRead: reader.canRead, canDictate: dict.available, dictating: dict.dictation,
  };
  const commands = Object.fromEntries(
    activeCommands.map(([group, id, label, run, disabled]) => [id, { group, id, label: id === 'irep' ? label : cmdLabel(id, label), run: (...a) => { if (commandsRef.current[id]?.disabled) return; noteAction(id); return run(...a); }, disabled: Boolean(disabled) || !isCommandApplicable(id, applicability), hidden: !isCommandApplicable(id, applicability), key: shortcutFor(id, settings) }]),
  );
  commandsRef.current = commands;
  // The native context menu uses the same capability decisions, not its own guesses.
  window.__commandAvailability = (id) => Boolean(document.querySelector('.binder') && commandsRef.current[id] && !commandsRef.current[id].hidden && !commandsRef.current[id].disabled);
  // Menu bar (in-app menus and the native application menu share this layout).
  const menuItem = (id) => {
    const c = commands[id];
    if (id === 'duplicate' && selected?.children?.length && selectedIds.size <= 1 && !selected.root && !inTrash(selected.id)) {
      return commandGroup('document.duplicate', c.label, [
        commandItem('duplicate', { label: tr('ui.binder.duplicateWithChildren'), payload: { includeChildren: true }, action: () => duplicateSelection(true), shortcut: c.key }),
        commandItem('duplicate', { label: tr('ui.binder.duplicateOnlyItem'), payload: { includeChildren: false }, action: () => duplicateSelection(false) }),
      ]);
    }
    return c && commandItem(id, { label: c.label, action: c.run, disabled: c.disabled, hidden: c.hidden, shortcut: c.key });
  };
  const edMenus = editorMenus({
    t: tr,
    handle: editorHandle,
    view: editorView,
    setView: setEditorView,
    settings,
    setSettings: (patch) => { setSettings((s) => ({ ...s, ...patch })); api.setSettings(patch).catch(report); },
    styles: projectStyles,
    styleName: (st) => builtinName('style', st),
    run: (id) => commandsRef.current[id]?.run(),
    desktop: Boolean(api.setAppMenu),
    setZoom: (z) => setZoom(z),
    curZoom: () => curZoom(),
  });
  // Selection lookups remain in the editor context menu and command palette.
  const contextOnly = new Set(['findSel','researchSel','glossaryAdd','selDeepl','selGoogleTranslate','selLinguee','selIate','selWiktionary','selScholar']);
  const menuLayout = buildMenuLayout(Object.fromEntries(Object.entries(commands).filter(([id])=>!contextOnly.has(id))), {
    extras: { file: fileProjectCommands, document: documentMenu, nav: navigateMenu, project: projectMenu, edit: edMenus.edit, insert: edMenus.insert, format: edMenus.format, view: edMenus.view, window: edMenus.window },
    after: { edit: [...edMenus.editAfter].filter(Boolean) },
    goto: { tree: project.tree, go: (id) => { go(id); setView('editor'); }, skip: (n) => n.root === 'trash' },
    append: edMenus.append,
    label: (k) => tr(k),
    item: menuItem,
  });
  const helpMenu = menuLayout.find(m => m.group === 'help');
  const englishMenu = settings.language === 'en';
  helpMenu?.items.unshift(
    fileMenuAction('openCommandsHub', englishMenu ? 'Commands…' : 'Comenzi…', () => setDialog('commandsHub')),
    fileMenuAction('openSettingsHub', englishMenu ? 'Settings…' : 'Setări…', () => setDialog('settingsHub')),
    '-',
  );
  const searchLabel = englishMenu ? '🔍 Search' : '🔍 Caută';
  menuLayout.push({ group: 'programSearch', label: searchLabel,
    items: [fileMenuAction('programSearch', searchLabel, () => setHelpFinder(true))] });
  menuLayoutRef.current = menuLayout;

  // Top toolbar from the customizable registry (src/lib/toolbars.js).
  const TB_ICONS = { back: BackIcon, forward: ForwardIcon, compose: ComposeIcon, inspector: InspectorIcon, split: SplitIcon, binder: BinderIcon, search: SearchIcon, add: AddIcon, snapshot: SnapshotIcon, bookmark: BookmarkIcon, notes: NotesIcon };
  const tbOn = { inspector: showInspector && !reviewTakesSide, binder: !hideBinder, splitEditor: Boolean(splitId), composition };
  const tbDisabled = { back: nav.index <= 0, forward: nav.index >= nav.stack.length - 1 };
  const renderTopItem = (id, i) => {
    if (id === 'sep') return <span key={`sep${i}`} className="tb-sep" role="separator" />;
    if (id === 'space') return <span key={`sp${i}`} className="spacer" />;
    const it = TOP_ITEMS.find((x) => x.id === id);
    if (!it || !topItemAvailable(it, { aiEnabled, desktop: Boolean(api.setAppMenu) })) return null;
    if (it.kind === 'title') return <strong key={id} className="project-title" title={project.title}>{project.title}</strong>;
    if (it.kind === 'views') {
      return (
        <div key={id} className="seg" role="group" aria-label={tr('ui.tb.views')}>
          {[['editor', 'Editor', ScriveningsIcon, 'Editor / Scrivenings (Ctrl+1)'], ['corkboard', 'Corkboard', CorkboardIcon, 'Corkboard (Ctrl+2)'], ['outline', 'Outline', OutlineIcon, 'Outline (Ctrl+3)']].map(([v, l, Ic, t]) => (
            <button key={v} data-command-id={{ editor: 'viewEditor', corkboard: 'viewCorkboard', outline: 'viewOutline' }[v]} aria-pressed={view === v} className={view === v ? 'on' : ''} onClick={() => setView(v)} title={t} aria-label={l}>
              <span className="sc-ico">{toolbars.display !== 'text' && <Ic />}{toolbars.display !== 'icon' && <span className="tb-label">{l}</span>}</span>
            </button>
          ))}
        </div>
      );
    }
    const cmd = commands[it.command];
    if (!cmd || cmd.hidden || cmd.disabled) return null;
    const Ic = it.icon && TB_ICONS[it.icon];
    const icon = Ic ? <Ic /> : it.icon && iconNames.includes(it.icon) ? <Icon name={it.icon} /> : it.glyph ? <span className="tb-glyph" aria-hidden="true">{it.glyph}</span> : null;
    const text = it.text ? (it.text.includes('.') ? tr(it.text) : it.text) : '';
    const showText = toolbars.display === 'text' || (toolbars.display === 'iconText' && text) || !icon;
    return (
      <button key={id} data-tb={id} data-command-id={it.command} className={tbOn[id] ? 'on' : ''} disabled={tbDisabled[id] || cmd.disabled} onClick={cmd.run} title={cmd.key ? `${cmd.label} (${cmd.key})` : cmd.label} aria-label={cmd.label}>
        <span className="sc-ico">
          {toolbars.display !== 'text' && icon}
          {showText && <span className="tb-label">{text || cmd.label}</span>}
        </span>
      </button>
    );
  };

  // Browser build: the desktop app shows the same actions in the native menu (electron/main.cjs).
  function onEditorContextMenu(e) {
    if (window.api || e.shiftKey || !e.target.closest?.('.ProseMirror')) return; // Shift: the browser's own menu (paste, spelling)
    e.preventDefault();
    setEditorCtx({ x: e.clientX, y: e.clientY });
  }
  const editorCtxItems = () => {
    const text = selectedText().trim();
    const run = (id) => () => commands[id]?.run();
    const items = [];
    const sep = () => { if (items.length && items[items.length - 1] !== '-') items.push('-'); };

    // Citire cu voce: mereu disponibilă, direct din meniu (fără să deschizi mini-playerul).
    if (reader.canRead) {
      const r = [];
      if (text) r.push({ label: tr('ui.ctx.citeste_selectia'), action: () => reader.read(text) });
      r.push({ label: tr('ui.ctx.citeste_aici'), action: () => reader.read(textFromCursor()) });
      r.push({ label: tr('ui.ctx.citeste_fraza'), action: () => reader.read(sentenceAtCursor()) });
      r.push({ label: tr('ui.ctx.citeste_paragraful'), action: () => reader.read(paragraphAtCursor()) });
      r.push({ label: tr('ui.ctx.citeste_tot'), action: () => reader.read(wholeDocText()) });
      r.push({ label: tr('ui.ctx.citeste_cartea'), action: () => bookText().then((t) => reader.read(t)).catch(report) });
      if (reader.reading) r.push('-', { label: tr('ui.ctx.opreste_citirea'), action: reader.stop });
      items.push({ label: tr('ui.ctx.citeste'), submenu: r });
    }

    // AI pe niveluri (directivă 2026-11-10): paragrafele selectate sau secțiunea curentă.
    if (aiEnabled && api.runAi) {
      const aiTarget = activeId.current || selectedId;
      const a = [];
      if (text) a.push({ label: tr('ui.aiWorkspace.levelSelection'), action: () => openAiFor({ nodeId: aiTarget, level: 'selection' }, { panel: true }) });
      a.push({ label: tr('ui.aiWorkspace.levelSection'), action: () => openAiFor({ nodeId: aiTarget, level: 'section' }, { panel: true }) });
      sep();
      items.push({ label: tr('ui.binder.ai'), submenu: a });
    }

    // Dictarea: de la cursor sau peste selecție, ca redarea audio.
    if (dict.available) {
      const d = [{ label: tr('cmd.dictateHere'), action: run('dictateHere') }];
      if (text) d.push({ label: tr('cmd.dictateSel'), action: run('dictateSel') });
      if (dict.dictation) d.push('-', { label: tr('cmd.dictateStop'), action: run('dictateStop') });
      items.push({ label: tr('ui.ctx.dictare'), submenu: d });
    }

    // Clipboard: cele mai folosite, sus.
    if (text) {
      sep();
      items.push({ label: tr('ui.ctx.taie'), action: () => { activeHandle()?.editor?.commands.focus(); document.execCommand('cut'); } });
      items.push({ label: tr('ui.ctx.copiaza'), action: () => navigator.clipboard?.writeText(text) });

      // Limbă și căutare pe selecție.
      const g = lookupGroups(text, { from: settings.translateFrom || 'auto', to: settings.translateTo || 'ro', lang: settings.language || 'ro' });
      const links = (list) => list.map((l) => ({ label: l.label, action: () => openWeb(l.url) }));
      const inApp = api.translateText ? [{ label: tr('cmd.deeplInApp'), action: run('deeplInApp') }, { label: tr('cmd.googleInApp'), action: run('googleInApp') }, '-'] : [];
      sep();
      // Decizia autorului: traducerea se vede în pagină (in-app), nu trimite la site-uri externe.
      if (inApp.length) items.push({ label: tr('ui.ctx.traduce'), submenu: inApp.filter((x) => x !== '-') });
      if (api.checkGrammar) items.push({ label: tr('cmd.grammarSel'), action: run('grammarSel') });
      // Dicționarele se deschid în popoverul ancorat (în pagină), nu ca submeniu de linkuri externe.
      if (g.dict.length) {
        const dhandle = editorRefs.current.get(activeId.current) || editorRefs.current.get(selectedId);
        items.push({
          label: tr('ui.ctx.dictionare'),
          action: () => {
            let pos = { x: 120, y: 140 };
            try {
              const range = dhandle ? serviceRange(dhandle.editor, source) : null;
              const dom = range && dhandle.editor.view.domAtPos(range.to);
              const el = dom && (dom.node.nodeType === 1 ? dom.node : dom.node.parentElement);
              const r = el ? el.getBoundingClientRect() : null;
              pos = r ? { x: Math.min(r.left + 24, window.innerWidth - 420), y: Math.min(r.bottom + 8, window.innerHeight - 260) } : pos;
            } catch { /* fallback la poziția implicită */ }
            setServiceResult({ source, result: { kind: 'dict', word: source, entries: g.dict.map((l) => ({ label: l.label, url: l.url })) }, handle: dhandle, anchored: true, pos });
          },
        });
      } else if (api.fetchSynonyms) {
        items.push({ label: tr('cmd.synonymsInApp'), action: run('synonymsInApp') });
      }
      items.push({ label: tr('ui.ctx.cercetare_web'), submenu: links(g.research) });

      // Proiect. AI isolation (2026-10-27): AI, NotebookLM and „Întreabă AI-ul” live only in the AI menu.
      sep();
      items.push({
        label: tr('ui.ctx.in_proiect'),
        submenu: [
          { label: tr('cmd.findSel'), action: run('findSel') },
          ...(api.ragQuery ? [{ label: tr('cmd.researchSel'), action: run('researchSel') }] : []),
          { label: tr('cmd.glossaryAdd'), action: run('glossaryAdd') },
        ],
      });
    }

    // Selecție.
    sep();
    items.push({ label: tr('ui.ctx.extinde'), submenu: [{ label: tr('cmd.selectSentence'), action: run('selectSentence') }, { label: tr('cmd.selectParagraph'), action: run('selectParagraph') }] });

    if (items[items.length - 1] === '-') items.pop();
    return items;
  };

  return (
    <div
      className={`app ${composition ? 'composition' : ''} ${composition && settings.compPaper !== false ? 'comp-paper' : ''} ${composition && settings.compBgImage ? 'has-bg-image' : ''}`}
      data-fit={settings.compBgImageFit || 'cover'}
      data-comp-align={composition ? settings.compAlign || 'center' : undefined}
      onContextMenu={onEditorContextMenu}
      style={
        composition
          ? {
              '--comp-bg': settings.compBg || undefined,
              '--comp-width': `${settings.compWidth || 40}em`,
              '--comp-fade': (settings.compFade ?? 100) / 100,
              '--comp-bg-image': settings.compBgImage ? `url("${/^(data:|https?:|file:)/.test(settings.compBgImage) ? settings.compBgImage : encodeURI(`file:///${settings.compBgImage.replace(/\\/g, '/').replace(/^\//, '')}`)}")` : undefined,
            }
          : undefined
      }
    >
      <style>{styleCss(projectStyles)}</style>
      <header className={`toolbar tb-${toolbars.display}`}>
        {/* Browser: the full menu bar lives here; desktop: the native menu has it (AI can stay in-app via the toolbar). */}
        {!api.setAppMenu && (
          <nav className="menubar" aria-label={tr('ui.tb.menubar')}>
            {/* ADL §2/§10: each menu bar menu registers as menu.<group> on the focus engine while open. */}
            {menuLayout.map((m) => m.group === 'programSearch'
              ? <button type="button" key={m.group} onClick={m.items[0].action}>{m.label}</button>
              : <Menu key={m.group} label={m.label} items={m.items} caret={false} className={m.group === 'ai' ? 'menu-ai' : ''} engine={focusEngine} surfaceId={m.group} />)}
          </nav>
        )}
        {toolbars.top.map((id, i) => renderTopItem(id, i))}
        {/* AI status on the bar: green when AI is on with a working key, red otherwise; the box turns it on/off. */}
        <label hidden={settings.hasApiKey !== true}
          className={`ai-status ${aiEnabled && settings.hasApiKey ? 'on' : 'off'}`}
          data-hint="aiToggle"
          title={aiEnabled ? (settings.hasApiKey ? tr('ui.app.ai_activ') : tr('ui.app.ai_fara_cheie')) : tr('ui.app.ai_oprit')}
        >
          <input
            type="checkbox"
            checked={aiEnabled}
            aria-label={tr('ui.app.ai_pornit_oprit')}
            onChange={(e) => { const v = e.target.checked; setSettings((s) => ({ ...s, aiEnabled: v })); api.setSettings({ aiEnabled: v }).catch(report); }}
          />
          <span className="ai-dot" aria-hidden="true" />
          <span className="ai-status-label">AI</span>
        </label>
      </header>

      <div className="main" data-compact-review={reviewTakesSide || undefined}>
        {!hideBinder && !composition && (<>
        <div
          className={`binder-col ${fileDrop ? 'file-drop' : ''}`}
          data-focus-pane="binder" tabIndex={-1}
          style={{ width: widths.binder }}
          onDragOver={(e) => {
            if (!dragHasFiles(e.dataTransfer) || !api.addMediaData) return;
            e.preventDefault();
            e.dataTransfer.dropEffect = 'copy';
            if (!fileDrop) setFileDrop(true);
          }}
          onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setFileDrop(false); }}
          onDrop={(e) => {
            if (!dragHasFiles(e.dataTransfer) || !api.addMediaData) return;
            e.preventDefault();
            e.stopPropagation();
            setFileDrop(false);
            dropFilesToResearch(e.dataTransfer.files).catch(report);
          }}
        >
        {fileDrop && <div className="file-drop-hint" role="status">{tr('ui.rmedia.lasa_aici')}</div>}
        <CollectionsBar
          project={project}
          active={activeCollectionId}
          onSelect={(id) => {
            // The system tab creates the collection on first use.
            if (id === SEARCH_RESULTS_ID && !(project.collections || []).some((c) => c.id === SEARCH_RESULTS_ID)) {
              saveProject(ensureSearchResults(project));
            }
            setActiveCollectionId(id);
          }}
          onChange={saveProject}
          selectedIds={[...selectedIds]}
          searchResultIds={searchResultIds}
        />
        {hoistNode && (
          <div className="hoist-bar">
            <span>Focus: {hoistNode.title}</span>
            <button className="link" onClick={() => setHoistId(null)}>{tr('cmd.unhoist')}</button>
          </div>
        )}
        <Binder
          docTextFor={(id) => docs[id] || ''}
          binderEnter={settings.binderEnter}
          binderDoubleClick={settings.binderDoubleClick}
          snapCounts={snapCounts}
          onOpenItem={(id) => onBinderSelect(id, {})}
          onQuickRef={openQuickRef}
          project={binderProject}
          revealId={revealId}
          onCopy={(ids, targetId, pos) => copyItems(ids, targetId, pos).catch(report)}
          onPatchItems={(ids, patch) => setTree(ids.reduce((t, id) => updateNode(t, id, patch), project.tree))}
          onSetTemplateFolder={(id) => saveProject({ ...project, templateFolder: id || null })}
          templates={docTemplates}
          onNewFromTemplate={(templateId, targetParentId) => {
            const tpl = findNode(project.tree, templateId);
            if (tpl) newFromTemplate(tpl, targetParentId).catch(report);
          }}
          filterIds={collectionIds}
          filterTitle={activeCollection?.title}
          labelColorIn={colorIn}
          collections={project.collections || []}
          activeCollectionId={activeCollectionId}
          onAddToCollection={(cid, ids) => saveProject(addToCollection(project, cid, ids))}
          onNewCollection={async (ids) => {
            const title = await uiPrompt(tr('ui.advancedSearchDialog.numele_colectiei'), tr('ui.collectionsBar.colectie_noua'));
            if (!title || !title.trim()) return;
            const r = createCollection(project, { title: title.trim(), type: 'manual', ids });
            saveProject(r.project);
          }}
          onRemoveFromCollection={(cid, ids) => saveProject(removeFromCollection(project, cid, ids))}
          onConvert={(ids, type) => setTreeU(ids.reduce((t, id) => convertNode(t, id, type), project.tree))}
          onSortChildren={(id, desc) => setTreeU(sortChildren(project.tree, id, 'title', desc))}
          onGroup={groupItems}
          onCopyLink={(id) => navigator.clipboard?.writeText(docLink(id)).catch(report)}
          onSnapshot={(ids) => snapshotSelection(ids).catch(report)}
          onDuplicate={(id, withChildren) => duplicateSelection(withChildren, id).catch(report)}
          onDropKeyword={dropKeyword}
          docs={docs}
          width={widths.binder}
          selectedId={selectedId}
          selectedIds={selectedIds}
          onSelect={onBinderSelect}
          onAdd={addItem}
          onAi={aiEnabled ? openAiFor : undefined}
          onAddInside={(type, targetId) => addItem(type, null, null, targetId, { inside: true })}
          onRename={renameCanonicalTitle}
          onMove={(id, targetId, pos) => setTreeU(dropMany(project.tree, [id], targetId, pos))}
          onMoveMany={(ids, targetId, pos) => setTreeU(dropMany(project.tree, [...ids], targetId, pos))}
          onKeyMove={(dir2) => selectedId && setTreeU(keyMoveMany(project.tree, selectedIds.size ? [...selectedIds] : [selectedId], dir2))}
          onUndo={undoBinder}
          renameId={renameId}
          onRenameDone={(id, committed) => {
            setRenameId(null);
            if (committed && findNode(project.tree, id)?.type === 'text') focusEditor(id);
          }}
          onFocusEditor={() => focusEditor(selectedId)}
          onRangeSelect={(ids, id) => {
            setSelectedIds(new Set(ids));
            if (id) setSelectedId(id);
          }}
          onTrash={trashSelection}
          onRestore={restoreSelection}
          onEmptyTrash={() => {
            const trash = project.tree.find((n) => n.root === 'trash');
            if (!trash || !(trash.children || []).length) return;
            if (!window.confirm(tr('ui.app.golesti_cosul_documentele_din_cos'))) return;
            const gone = new Set(flatten(trash.children).map((n) => n.id));
            setTree(emptyTrash(project.tree));
            if (gone.has(selectedId)) setSelectedId(project.tree[0].id); // not a blank editor
          }}
        />
        </div>
        <div className="resizer" onMouseDown={startResize('binder')} role="separator" aria-label={tr('ui.app.latime_binder')} />
        </>)}

        <section className={`workspace ${(splitNode || copyNode) && view === 'editor' ? 'split' : ''} ${copyNode && view === 'editor' ? 'has-copyholder' : ''} ${editorView.splitHorizontal ? 'split-h' : ''}`}>
          <div className={`pane ${editorAreaClass}`}>
            {view === 'editor' && selected && !composition && !editorView.hideHeaderBar && (
              <div className="sc-header-bar">
                <PaneNav pane="main" history={nav} titleOf={titleOfNode} onBack={back} onForward={forward} onJump={mainJump} />
                <DocumentIcon />
                <strong style={{ flex: 1 }}>{selected.title}</strong>
                <DocumentOriginBadge origin={documentOriginMap.get(selected.id)} />
                {selected.locked && <LockIcon title={tr('ui.app.blocat')} />}
                {team.live.filter((p) => p.doc === selected.id).map((p) => (
                  <span key={p.machine} className="team-chip" style={{ borderColor: p.color }} title={tr('ui.team.lucreaza_acum', { name: p.who })}>
                    <span className="team-dot" style={{ background: p.color }} /> {p.who}
                  </span>
                ))}
                {team.lockOf(selected.id) && (
                  <span className="team-chip locked" style={{ borderColor: team.lockOf(selected.id).color }}>
                    <LockIcon /> {tr('ui.team.blocat_de', { name: team.lockOf(selected.id).who })}
                  </span>
                )}
                {team.who && !selected.root && (team.myLocks.includes(selected.id) || !team.lockOf(selected.id)) && (
                  <button
                    className={team.myLocks.includes(selected.id) ? 'primary' : ''}
                    onClick={() => team.toggleLock(selected.id)}
                    title={team.myLocks.includes(selected.id) ? tr('ui.team.deblocheaza') : tr('ui.team.blocheaza')}
                    aria-label={team.myLocks.includes(selected.id) ? tr('ui.team.deblocheaza') : tr('ui.team.blocheaza')}
                    aria-pressed={team.myLocks.includes(selected.id)}
                  >
                    <LockIcon />
                  </button>
                )}
                <button className="hdr-arrow" onClick={() => goSibling(-1)} title={tr('cmd.prevDoc')} aria-label={tr('cmd.prevDoc')}>▲</button>
                <button className="hdr-arrow" onClick={() => goSibling(1)} title={tr('cmd.nextDoc')} aria-label={tr('cmd.nextDoc')}>▼</button>
                <button data-hint="paneLock" className={`pane-lock ${paneLocks.main ? 'on' : ''}`} onClick={() => toggleLockPane('main')} aria-pressed={Boolean(paneLocks.main)} title={paneLocks.main ? tr('ui.g5.deblocheazaPanou') : tr('ui.g5.fixeazaPeLoc')} aria-label={tr('ui.g5.fixeazaPeLoc')}>{paneLocks.main ? <LockIcon /> : <UnlockIcon />}</button>
                <button className="split-btn" onClick={() => openSplit(splitId ? null : !selected.root ? selected.id : null)} title={tr('ui.common.split_editor')} aria-label={tr('ui.common.split_editor')}><SplitIcon /></button>
              </div>
            )}
            {view === 'editor' && selected && (composition || editorView.hideHeaderBar) && hasDocumentMarker(documentOriginMap.get(selected.id)) && <div className="document-origin-strip"><DocumentOriginBadge origin={documentOriginMap.get(selected.id)} /></div>}
            {view === 'editor' && !scrivListNodes && selected && selected.type === 'file' && !selected.children && (
              <MediaView
                api={api}
                dir={dir}
                node={selected}
                onError={report}
                onPatch={(p) => patchMedia(selected.id, p)}
                onInsertTimestamp={(sec) => insertTimestamp(selected.id, sec)}
                onAppendNotes={(html) => appendNotes(selected.id, html).catch(report)}
                onOpenBeside={splitId === selected.id ? null : () => openBeside(selected.id)}
                focusArmed={mediaFocusArmed}
              />
            )}
            {view === 'editor' && !scrivListNodes && selected && selected.type !== 'file' && !selected.children && (
              <Editor
                aiEnabled={aiEnabled}
                onAiPropose={runInlineAi}
                onAiError={report}
                scriptFormat={scriptFormat}
                key={`${selected.id}-${docsState[selected.id] === undefined ? 'loading' : 'ready'}-${smartQuotes}-${Boolean(selected.locked)}-${Boolean(team.lockOf(selected.id))}-${corrKey}`}
                historyKey={selected.id}
                resumeDir={dir}
                corrections={corrections}
                defaultFormatting={project.defaultFormatting}
                showInvisibles={settings.showInvisibles}
                onToggleInvisibles={() => {
                  const v = !settings.showInvisibles;
                  setSettings((s) => ({ ...s, showInvisibles: v }));
                  api.setSettings({ showInvisibles: v }).catch(report);
                }}
                ref={(r) => registerRef(selected.id, r)}
                onReviewSelection={reviewPanel === 'audit' ? anchor => captureReviewSelection(selected.id, anchor) : null}
                reviewAnnotations={reviewPanel === 'audit' ? (project.passageAudit || []).filter(note => note.docId === selected.id) : undefined}
                html={docs[selected.id] || ''}
                canonicalTitleNode={selected}
                title={selected.title}
                readOnly={inTrash(selected.id) || Boolean(selected.locked) || Boolean(team.lockOf(selected.id))}
                typewriter={settings.typewriter || (composition && settings.compTypewriter)}
                smartQuotes={smartQuotes}
                onFocus={() => { activeId.current = selected.id; setActivePane('main'); }}
                onChange={(html) => writeSynced(selected.id, html, 'main')}
                showStylesPanel={Boolean(editorView.stylesPanel)}
                onCloseStylesPanel={() => setEditorView({ ...editorViewRef.current, stylesPanel: false })}
                onStylesChange={(styles) => saveProject({ ...project, styles })}
                linkTargets={linkTargets}
                onCreateLinkedDoc={createLinkedDoc(selected.id)}
                linkFolders={linkFolders}
                linkFolderDefault={project.newLinkFolderId || ''}
                onOpenLink={openLink}
                words={words}
                styles={projectStyles}
                view={editorView}
                onViewChange={setEditorView}
                onManageStyles={() => setDialog('styles')}
                commentColor={settings.commentColor || ''}
                authorName={settings.authorName || project.author || ''}
                onSelectionWords={setSelWords}
                onSelectionStyle={setStylePara}
                focusEngine={focusEngine}
              />
            )}
            {view === 'editor' && selected && !isFolderView && selected.type !== 'file' && !composition && !editorView.hideFooterBar && (
              <EditorFooter
                node={selected}
                words={counts[selected.id] || 0}
                selectedWords={selWords}
                onStatistics={() => commandsRef.current.stats?.run()}
                chars={statusChars}
                zoom={paneZoom(editorView, 'main')}
                onZoom={(z) => setZoom(z, 'main')}
                onPatch={selected.root || selected.locked ? null : (patch) => patchNode(selected.id, patch)}
              />
            )}
            {isFolderView && (
              <Scrivenings
                key={`${dir}-${scrivList ? scrivList.ids.join(',') : selected?.id}-${smartQuotes}-${corrKey}`}
                loadSections={loadSections}
                corrections={corrections}
                styles={projectStyles}
                defaultFormatting={project.defaultFormatting}
                linkTargets={linkTargets}
                onOpenLink={openLink}
                title={scrivList ? scrivList.title : selected?.title}
                sections={scrivSections}
                origins={documentOriginMap}
                docs={docs}
                settings={settings}
                readOnlyIds={new Set(scrivSections.filter((n) => inTrash(n.id) || n.locked || team.lockOf(n.id)).map((n) => n.id))}
                registerRef={registerRef}
                onFocusSection={(id) => (activeId.current = id)}
                onChange={(id, html) => writeSynced(id, html, 'main')}
                showTitles={Boolean(editorView.scrivShowTitles)}
                showSeparators={!editorView.scrivHideSeparators}
                onClose={scrivList ? () => setScrivList(null) : undefined}
                onOpen={(id) => go(id)}
              />
            )}
            {view === 'timeline' && <TimelineView project={project} onOpen={(id) => { go(id); setView('editor'); }} onClose={() => setView('editor')} />}
            {view === 'relations' && <RelationMap project={project} docs={docs} onOpen={(id) => { go(id); setView('editor'); }} onClose={() => setView('editor')} />}
            {view === 'pacing' && <PacingView project={project} docs={docs} onOpen={(id) => { go(id); setView('editor'); }} onClose={() => setView('editor')} />}
            {(view === 'corkboard' || view === 'outline') && viewFilter.open && (
              <FilterBar
                project={project}
                filter={viewFilter}
                matches={filterNodes ? filterNodes.length : null}
                onChange={patchViewFilter}
                onDone={() => setViewFilter((f) => ({ ...f, open: false }))}
              />
            )}
            {view === 'corkboard' && (
              <Corkboard
                project={project}
                filterNodes={selectedIds.size > 1 ? null : filterNodes}
                folders={selectedIds.size > 1 ? [...selectedIds].map((id) => findNode(project.tree, id)).filter((n) => n && n.children) : undefined}
                onAddTo={(folderId) => {
                  const f = findNode(project.tree, folderId);
                  const node = newNode('text');
                  setTree(updateNode(project.tree, folderId, { children: [...(f.children || []), node] }));
                  setDocs((d) => ({ ...d, [node.id]: '<p></p>' }));
                  api.writeDoc(dir, node.id, 'docs', projectRef.current.defaultDocHtml || '<p></p>').catch(report);
                }}
                folder={selected && selected.children ? selected : findParent(project.tree, selectedId) || project.tree[0]}
                onOpen={(id) => {
                  go(id);
                  setView('editor');
                  focusEditor(id);
                }}
                onPatch={patchNode}
                onAdd={(afterId) => {
                  const node = addItem('text', undefined, undefined, typeof afterId === 'string' ? afterId : selectedId);
                  setRenameId(null); // the card's own title goes into edit mode instead
                  return node;
                }}
                onRename={renameCanonicalTitle}
                onMove={(id, targetId, pos) => setTreeU(moveNode(project.tree, id, targetId, pos))}
                onReorder={(folderId, ids) =>
                  setTree(
                    produce(project.tree, (t) => {
                      const f = findNode(t, folderId);
                      f.children.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
                    }),
                  )
                }
                readMedia={api.readMedia ? (file) => api.readMedia(dir, file) : null}
                labelColorIn={colorIn}
                selectedIds={selectedIds}
                onDropKeyword={dropKeyword}
                surfaceActive={activeSurface === VIEW_SURFACES.corkboard}
              />
            )}
            {view === 'outline' && (
              <Outliner
                key={`outliner-${layoutRev}`}
                project={project}
                docs={docs}
                root={selected && selected.children ? selected : project.tree[0]}
                counts={counts}
                filterNodes={filterNodes}
                onOpen={(id) => {
                  go(id);
                  setView('editor');
                  focusEditor(id);
                }}
                onPatch={patchNode}
                onMove={(id, targetId, pos) => setTreeU(moveNode(project.tree, id, targetId, pos))}
                labelColorIn={colorIn}
                surfaceActive={activeSurface === VIEW_SURFACES.outliner}
              />
            )}
          </div>
          {splitNode && view === 'editor' && (
            <div className={`pane second ${editorAreaClass}`} data-focus-pane="split" tabIndex={-1}>
              <div className="pane-head">
                <PaneNav pane="split" history={splitNav} titleOf={titleOfNode} onBack={() => splitStep(-1)} onForward={() => splitStep(1)} onJump={splitJump} />
                <span className="pane-title" title={splitNode.title}>{splitNode.title}</span>
                <DocumentOriginBadge origin={documentOriginMap.get(splitNode.id)} />
                <button data-hint="paneLock" className={`pane-lock ${paneLocks.split ? 'on' : ''}`} onClick={() => toggleLockPane('split')} aria-pressed={Boolean(paneLocks.split)} title={paneLocks.split ? tr('ui.g5.deblocheazaPanou') : tr('ui.g5.fixeazaPeLoc')} aria-label={tr('ui.g5.fixeazaPeLocPanou2')}>{paneLocks.split ? <LockIcon /> : <UnlockIcon />}</button>
                <button className="link" onClick={() => toggleView('splitHorizontal')}>{editorView.splitHorizontal ? tr('ui.app.split_vertical') : tr('ui.app.split_orizontal')}</button>
                <button className="link" onClick={swapPanes}>{tr('ui.app.inverseaza')}</button>
                <button className="link" onClick={() => go(splitNode.id)}>{tr('ui.app.deschide_in_principal')}</button>
                <button className="link" onClick={() => setSplitId(null)}>{tr('btn.close')}</button>
              </div>
              {splitNode.children ? (
                <p className="hint">{tr('ui.app.alege_un_document_cu_alt')}</p>
              ) : splitNode.type === 'file' ? (
                <MediaView
                  key={`split-media-${splitNode.id}`}
                  api={api}
                  dir={dir}
                  node={splitNode}
                  onError={report}
                  onPatch={(p) => patchMedia(splitNode.id, p)}
                  onInsertTimestamp={(sec) => insertTimestamp(splitNode.id, sec)}
                  onAppendNotes={(html) => appendNotes(splitNode.id, html).catch(report)}
                  onClose={() => setSplitId(null)}
                  pane="split"
                  focusArmed={mediaFocusArmed}
                />
              ) : (
                <Editor
                aiEnabled={aiEnabled}
                onAiPropose={runInlineAi}
                onAiError={report}
                  scriptFormat={scriptFormat}
                  key={`split-${splitNode.id}-${smartQuotes}-${Boolean(team.lockOf(splitNode.id))}-${corrKey}`}
                  corrections={corrections}
                  defaultFormatting={project.defaultFormatting}
                  showInvisibles={settings.showInvisibles}
                  onToggleInvisibles={() => {
                    const v = !settings.showInvisibles;
                    setSettings((s) => ({ ...s, showInvisibles: v }));
                    api.setSettings({ showInvisibles: v }).catch(report);
                  }}
                  commentColor={settings.commentColor || ''}
                  authorName={settings.authorName || project.author || ''}
                  ref={(r) => registerRef(mainIds.has(splitNode.id) ? `split:${splitNode.id}` : splitNode.id, r)}
                onReviewSelection={reviewPanel === 'audit' ? anchor => captureReviewSelection(splitNode.id, anchor) : null}
                reviewAnnotations={reviewPanel === 'audit' ? (project.passageAudit || []).filter(note => note.docId === splitNode.id) : undefined}
                  html={docs[splitNode.id] || ''}
                  canonicalTitleNode={splitNode}
                  title={splitNode.title}
                  readOnly={inTrash(splitNode.id) || Boolean(splitNode.locked) || Boolean(team.lockOf(splitNode.id))}
                  smartQuotes={smartQuotes}
                  onFocus={() => { activeId.current = splitNode.id; setActivePane('split'); }}
                  onChange={(html) => writeSynced(splitNode.id, html, 'split')}
                  linkTargets={linkTargets}
                  onOpenLink={openLink}
                  words={words}
                  styles={projectStyles}
                  view={{ ...editorView, zoom: paneZoom(editorView, 'split') }}
                  onViewChange={(v) => setEditorView({ ...v, zoom: editorViewRef.current.zoom, zoom2: v.zoom })}
                  onManageStyles={() => setDialog('styles')}
                  onSelectionStyle={setStylePara}
                  focusEngine={focusEngine}
                />
              )}
              {!splitNode.children && !editorView.hideFooterBar && (
                <EditorFooter
                  node={splitNode}
                  words={counts[splitNode.id] || 0}
                  chars={(docs[splitNode.id] || '').replace(/<[^>]+>/g, '').length}
                  zoom={paneZoom(editorView, 'split')}
                  onZoom={(z) => setZoom(z, 'split')}
                  onPatch={splitNode.root || splitNode.locked ? null : (patch) => patchNode(splitNode.id, patch)}
                />
              )}
            </div>
          )}
          {copyNode && view === 'editor' && (
            <div
              className="pane copyholder"
              ref={(el) => {
                if (el && el.dataset.doc !== copyNode.id) {
                  el.dataset.doc = copyNode.id;
                  el.scrollTop = copyScroll.current.get(copyNode.id) || 0;
                }
              }}
              onScroll={(e) => copyScroll.current.set(copyNode.id, e.currentTarget.scrollTop)}
            >
              <div className="pane-head">
                <span title={copyNode.title}>{tr('ui.app.copyholderTitle', { title: copyNode.title })}</span>
                <DocumentOriginBadge origin={documentOriginMap.get(copyNode.id)} />
                <label className="check">
                  <input type="checkbox" checked={Boolean(copyholder.editable)} onChange={(e) => setCopyholder((c) => ({ ...c, editable: e.target.checked }))} /> {tr('ui.app.copyholderEditable')}
                </label>
                <button className="link" onClick={() => go(copyNode.id)}>{tr('ui.app.deschide_in_principal')}</button>
                <button className="link" onClick={() => setCopyholder(null)}>{tr('btn.close')}</button>
              </div>
              <Editor
                key={`copy-${copyNode.id}-${Boolean(copyholder.editable)}-${Boolean(team.lockOf(copyNode.id))}-${smartQuotes}-${corrKey}`}
                compact
                corrections={corrections}
                defaultFormatting={project.defaultFormatting}
                ref={(r) => registerRef(`copy:${copyNode.id}`, r)}
                onReviewSelection={reviewPanel === 'audit' ? anchor => captureReviewSelection(copyNode.id, anchor) : null}
                reviewAnnotations={reviewPanel === 'audit' ? (project.passageAudit || []).filter(note => note.docId === copyNode.id) : undefined}
                html={docs[copyNode.id] || ''}
                canonicalTitleNode={copyNode}
                title={copyNode.title}
                readOnly={!copyholder.editable || inTrash(copyNode.id) || Boolean(copyNode.locked) || Boolean(team.lockOf(copyNode.id))}
                smartQuotes={smartQuotes}
                onChange={(html) => writeSynced(copyNode.id, html, 'copy')}
                linkTargets={linkTargets}
                onOpenLink={openLink}
                words={words}
                styles={projectStyles}
                focusEngine={focusEngine}
              />
            </div>
          )}
        </section>


        {reviewPanel && !composition && (
          <aside className="editorial-review-drawer" data-editorial-review-drawer={reviewPanel}
            aria-label={reviewPanel === 'changes' ? labelChanges : labelAudit} key={dir + ':' + reviewPanel}>
            <div className="editorial-review-heading">
              <strong>{reviewPanel === 'changes' ? labelChanges : labelAudit}</strong>
              <button type="button" onClick={() => setReviewPanel(null)} aria-label={englishReview ? 'Close review panel' : 'Închide panoul de revizie'}>×</button>
            </div>
            {reviewLoadError && <p role="alert">{reviewLoadError}</p>}
            {reviewPanel === 'changes'
              ? <ChangesPanel projectKey={dir} documents={reviewDocs} ready={!reviewLoadError && reviewDocs.length === reviewNodes.length}
                  onOpen={openReviewPassage} onRestore={api.restoreReviewedPassage ? restoreReviewPassage : undefined} language={settings.language} />
              : <PassageAuditPanel entries={project.passageAudit || []} documents={reviewDocs} activeDocumentId={auditActiveId}
                  selection={reviewSelection?.anchor} onNavigate={navigateAuditPassage} onChange={updatePassageAudit} language={settings.language}
                  ready={!reviewLoadError && reviewDocs.length === reviewNodes.length} canReturn={auditReturn?.dir === dir} onReturn={returnFromAudit} />}
          </aside>
        )}

        {/* Only panels that will actually render open the side column (Research alone; no empty column when AI is off).
            Directiva autor: Inspectorul este Inspector — AI-ul are propria fereastră (.ai-window), niciodată coloana Inspectorului. */}
        {(showInspector || (showResearch && dir)) && selected && !composition && (
          <>
            <div className="resizer" onMouseDown={startResize('side')} role="separator" aria-label={tr('ui.app.latime_panou_lateral')} />
            <div className="side" data-focus-pane="inspector" tabIndex={-1} style={{ width: widths.side }}>
              {showInspector && (
                <Inspector
                  isLocallyDirty={id => Boolean(offline || conflict || queuedRef.current || writesInFlight.current || pending.current.has(id+'|docs') || typed.current.has(id) || authorBase.current.has(id))}
                  key={`insp-${selected.id}-${notesRev}`}
                  teamLockOf={team.lockOf}
                  api={api}
                  dir={dir}
                  project={project}
                  node={selected}
                  html={docs[selected.id] || ''}
                  words={counts[selected.id] || 0}
                  allKeywords={allKeywords}
                  linkTargets={linkTargets}
                  onOpen={openLink}
                  onPatch={(patch) => patchNode(selected.id, patch)}
                  onPatchMulti={selectedIds.size > 1 ? (patch) => { for (const id of selectionList()) patchNode(id, patch); } : null}
                  onNotesChange={(html) => queueWrite(selected.id, 'notes', html)}
                  onProjectNotesChange={(html) => queueWrite('project-notes', 'notes', html)}
                  onRestore={(html) => {
                    writeDocNow(selected.id, html);
                    setEditorHtml(selected.id, html);
                  }}
                  onError={report}
                  flush={flush}
                  onSnapshotsChanged={refreshSnapCounts}
                  docs={docs}
                  counts={counts}
                  onPatchNode={patchNode}
                  onNotesChangeFor={(id, html) => queueWrite(id, 'notes', html)}
                  authorName={settings.authorName || project.author || ''}
                  onHtmlChange={(html, id) => {
                    writeDocNow(id, html);
                    setEditorHtml(id, html);
                  }}
                  latestHtml={(id) => docsNow()[id]}
                  onProjectSynopsisChange={(patch) => saveProject({ ...project, ...patch })}
                  onProjectBookmarksChange={(bookmarks) => saveProject({ ...project, bookmarks })}
                  onProjectNoteChange={(id, html) => queueWrite(id, 'notes', html)}
                  onProjectNoteTabsChange={(projectNotes) => saveProject({ ...project, projectNotes })}
                  onAddAnnotation={(kind, id) => {
                    const h = editorRefs.current.get(id);
                    if (!h) return false;
                    return kind === 'comment' ? h.addComment?.('') : h.addFootnote?.('');
                  }}
                  onJumpToFootnote={(index, id) => {
                    go(id);
                    setView('editor');
                    setTimeout(() => editorRefs.current.get(id)?.selectFootnote?.(index), 80);
                  }}
                  onJumpToComment={(index, c, id) => {
                    go(id);
                    setView('editor');
                    // after the editor shows that document: select the comment's text
                    setTimeout(() => editorRefs.current.get(id)?.selectComment?.(index), 80);
                  }}
                />
              )}
              {showResearch && dir && (
                <ResearchPanel
                  request={researchRequest}
                  api={api}
                  dir={dir}
                  project={project}
                  aiEnabled={aiEnabled}
                  aiLabel={settings.aiLabel}
                  onOpen={(id) => go(id)}
                  onClose={() => setShowResearch(false)}
                  onSaveNote={async ({ title, html }) => {
                    await flush();
                    await addResearchDocs([{ title, html }], tr('ui.researchChat.note_folder'));
                  }}
                  onInsert={(html) => {
                    const h = activeHandle();
                    if (!h || !h.insertHtmlAfter) return false;
                    return h.insertHtmlAfter(html) !== false;
                  }}
                  onAddSources={async (list) => {
                    await flush();
                    await addResearchDocs(list);
                  }}
                  onImportWeb={api.importWebPage ? importWebSource : undefined}
                />
              )}
            </div>
          </>
        )}

        {/* Fereastra AI: container propriu, separat de coloana Inspectorului (directivă autor). Doar AI — reparațiile
            deterministe (fără AI) stau în Unelte › Reparații simple…. */}
        {(showAi && aiEnabled && aiNode) && selected && !composition && (
          <>
            {aiPanelMode && !aiAway && <div className="resizer" onMouseDown={startResize('ai')} role="separator" aria-label={tr('ui.app.latime_fereastra_ai')} />}
            <div ref={aiFloatRef} className={aiAway?'ai-away':aiPanelMode?'ai-window':'ai-float'} data-focus-pane="ai" tabIndex={-1}
              style={aiAway?{display:'none'}:aiPanelMode?{ width: widths.ai || 380 }:{ left: aiFloat?.x ?? 120, top: aiFloat?.y ?? 90, width: aiFloat?.w ?? 420, height: aiFloat?.h ?? 560 }}>
              <PanelHost key={dir} name="ai" title={tr('ui.aiWorkspace.title')} onDetached={setAiAway}>
              <section className="side-ai" aria-label={tr('ui.aiWorkspace.title')}>
                <div className={aiPanelMode?'side-ai-head':'side-ai-head ai-float-head'}>
                  <strong>{tr('ui.aiWorkspace.title')}</strong>
                  <div className="side-ai-actions">
                    <button type="button" hidden={aiAway} onClick={() => setAiPanelMode(!aiPanelMode)} aria-label={tr(aiPanelMode?'ui.aiWorkspace.float':'ui.aiWorkspace.dock')} title={tr(aiPanelMode?'ui.aiWorkspace.float':'ui.aiWorkspace.dock')}>
                      <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="8" width="18" height="11" rx="2" fill="none" stroke="currentColor" strokeWidth="2"/><path d="M8 4h11" fill="none" stroke="currentColor" strokeWidth="2"/></svg>
                    </button>
                    <button type="button" hidden={aiAway} onClick={() => setShowAi(false)} aria-label={tr('btn.close')} title={tr('btn.close')}>
                      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" strokeWidth="2" /></svg>
                    </button>
                  </div>
                </div>
                {(showEditorial && editorialNode) ? (
                  <>
                    <div className="ai-ws-tabs" role="tablist" aria-label={tr('ui.aiWorkspace.spate')}>
                      <button role="tab" aria-selected="false" onClick={() => setShowEditorial(false)}>{tr('ui.aiWorkspace.tabAsistent')}</button>
                      <button role="tab" aria-selected="true" onClick={() => setShowEditorial(true)}>{tr('ui.aiWorkspace.tabEditorial')}</button>
                    </div>
                    <EditorialPanel
                      project={project}
                      dir={dir}
                      aiEnabled={aiEnabled}
                      key={'ed-side-' + editorialNode.id}
                      api={api}
                      hasKey={settings.hasApiKey}
                      aiLabel={settings.aiLabel}
                      aiModel={settings.aiModel}
                      profile={profileFor(project)}
                      node={editorialNode}
                      html={docs[editorialNode.id] || ''}
                      chapter={chapterDocs}
                      editorialTabReq={editorialTabReq}
                      onError={report}
                      onClose={() => { setShowEditorial(false); setEditorialTabReq(null); }}
                    />
                  </>
                ) : (
                <AiPanel {...aiPanelProps} />
                )}
              </section>
              </PanelHost>
              {!aiPanelMode && <div className="ai-float-resize" />}
            </div>
          </>
        )}

        {aiDockPreview && (() => { const pr = snapRect(aiDockPreview, { innerWidth: window.innerWidth, innerHeight: window.innerHeight }); return (
          <div className="ai-dock-preview" style={{ left: pr.x, top: pr.y, width: pr.w, height: pr.h }} aria-hidden="true" />
        ); })()}

      </div>

      <DictationBar dict={dict} />
      <StatusBar
        node={selected}
        words={selected ? (isFolderView ? scrivSections.reduce((s, n) => s + (counts[n.id] || 0), 0) : counts[selected.id] || 0) : 0}
        chars={selected && !isFolderView ? statusChars : 0}
        selectionCount={selectedIds.size}
        totalDraft={draftValue}
        manuscript={totals.manuscript}
        onStats={openProjectStatistics}
        draftTarget={project.targets?.draft || 0}
        sessionWords={sessionValue}
        sessionTarget={sessionTargetValue}
        saveState={saveState}
        onSync={() => conflict && setConflict((c) => c && { ...c, open: true })}
        sync={conflict ? { state: 'conflict' } : offline || queued ? { state: 'pending', n: queued } : team.who ? { state: 'ok' } : null}
        team={team.who ? team : null}
        onTeam={() => setDialog('team')}
      />

      {composition && (
        <CompositionBar
          settings={settings}
          onSettings={async (patch) => { setSettings((s) => ({ ...s, ...patch })); await api.setSettings(patch); }}
          zoom={settings.compZoom || editorView.zoom || 100}
          onZoom={(z) => (settings.compZoom ? (setSettings((x) => ({ ...x, compZoom: z })), api.setSettings({ compZoom: z })) : setEditorView({ ...editorView, zoom: z }))}
          words={selected ? counts[selected.id] || 0 : 0}
          chars={selected ? statusChars : 0}
          inspectorOn={showFloatInspector}
          onInspector={() => setShowFloatInspector((v) => !v)}
          onGoto={() => setDialog('goto')}
          onPrev={() => goSibling(-1)}
          onNext={() => goSibling(1)}
          onKeywords={() => setFloats((f) => ({ ...f, kh: !f.kh }))}
          keywordsOn={Boolean(floats.kh)}
          target={selected?.target || 0}
          sessionValue={sessionValue}
          sessionTarget={settings.compShowTargets ? 0 : sessionTargetValue}
          onExit={() => setComposition(false)}
          onError={(e) => setToast(e.message)}
        />
      )}
      {composition && settings.compShowTargets && selected && (
        <div className="comp-targets">
          <span>{tr('ui.statusBar.document')}: {counts[selected.id] || 0}{selected.target ? ` / ${selected.target}` : ''}</span>
          <span>{tr('ui.statusBar.session')}: {sessionValue}{sessionTargetValue ? ` / ${sessionTargetValue}` : ''}</span>
        </div>
      )}

      {composition && showFloatInspector && selected && floatNotes !== null && (
        <FloatingInspector
          node={selected}
          project={project}
          notesHtml={floatNotes}
          onPatch={(p) => patchNode(selected.id, p)}
          onNotesChange={(h) => queueWrite(selected.id, 'notes', h)}
          onClose={() => setShowFloatInspector(false)}
        />
      )}
      {dialog === 'codex' && (
        <div className="modal-backdrop" onClick={() => setDialog(null)}>
          <div className="modal wide" onClick={(e) => e.stopPropagation()}>
            <CodexPanel
              codex={project.codex || []}
              onChange={(next) => saveProject({ ...project, codex: next })}
              onClose={() => setDialog(null)}
            />
          </div>
        </div>
      )}
      {dialog === 'bookmarks' && (
        <div className="modal-backdrop" onClick={() => setDialog(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <BookmarksPanel
              bookmarks={project.bookmarks || []}
              currentId={selectedId}
              nodeTitle={(id) => findNode(project.tree, id)?.title}
              readDoc={(id) => api.readDoc(dir, id, 'docs')}
              onChange={(bookmarks) => saveProject({ ...project, bookmarks })}
              onOpen={(id) => { go(id); setDialog(null); }}
              onError={report}
            />
          </div>
        </div>
      )}
      {dialog === 'projectNotes' && (
        <div className="modal-backdrop" onClick={() => setDialog(null)}>
          <div className="modal wide" onClick={(e) => e.stopPropagation()}>
            <ProjectNotesTabs
              tabs={project.projectNotes}
              readNote={(id) => api.readDoc(dir, id, 'notes')}
              onNoteChange={(id, html) => queueWrite(id, 'notes', html)}
              onTabsChange={(projectNotes) => saveProject({ ...project, projectNotes })}
              onError={report}
            />
          </div>
        </div>
      )}
      {aiEnabled && <AiJobBar api={api} />}
      {aiReport && (
        <div className="modal-backdrop" onClick={() => setAiReport(null)}>
          <div className="modal wide" role="dialog" aria-label={aiReport.title} onClick={(e) => e.stopPropagation()}>
            <h2>{aiReport.title}</h2>
            {!aiReport.findings.length && <p>{tr('ui.app.nicio_problema_gasita')}</p>}
            <div className="ai-findings">
              {aiReport.findings.map((f, i) => (
                <div key={i} className={`finding sev-${f.severity}`}>
                  <strong>{f.severity}</strong> {f.level ? `[${f.level}] ` : ''}{f.title || f.character || ''}
                  {f.quote && <blockquote>{f.quote}</blockquote>}
                  <p>{f.issue}</p>
                  {f.suggestion && <p className="muted">{f.suggestion}</p>}
                  {f.docId && <button className="link" onClick={() => { go(f.docId); setAiReport(null); }}>{tr('ui.app.deschide')}</button>}
                </div>
              ))}
            </div>
            <div className="actions"><span className="spacer" /><button onClick={() => setAiReport(null)}>{tr('btn.close')}</button></div>
          </div>
        </div>
      )}
      {helpFinder && (
        <HelpFinderDialog
          commands={[...Object.values(commands).filter((c) => !c.hidden).filter(c => c.id !== 'helpFinder'),
            ...helpMenu.items.slice(0, 2).map(item => ({id:item.commandId, label:item.label, group:'help', run:item.action}))]}
          onClose={() => setHelpFinder(false)}
          onRunCommand={(c) => { if (!c.disabled) c.run(); }}
        />
      )}
      {help && <HelpWindow initialTopic={help.topic} initialTab={help.tab} settings={settings} onClose={() => setHelp(null)} onStartTutorial={startTutorial} />}
      {dialog === 'saveTemplate' && <SaveTemplateDialog api={api} dir={dir} project={project} onSaved={(t) => setToast(tr('ui.app.sablon_salvat_x', { title: t.title }))} onClose={() => setDialog(null)} onError={report} />}
      {dialog === 'pageSetup' && (
        <PageSetupDialog
          api={api}
          project={project}
          onSave={(pageSetup) => saveProject({ ...projectRef.current, pageSetup })}
          onPreview={dir ? (pageSetup) => openPrintPreview(pageSetup) : null}
          onClose={() => setDialog(null)}
          onError={report}
        />
      )}
      {dialog === 'printPreview' && printOpts && <PrintPreviewDialog api={api} dir={dir} project={project} options={printOpts} onClose={() => setDialog(null)} onError={report} />}
      {dialog === 'toolbars' && (
        <ToolbarCustomizeDialog
          api={api}
          settings={settings}
          aiEnabled={aiEnabled}
          desktop={Boolean(api.setAppMenu)}
          onClose={async () => {
            setDialog(null);
            setSettings(await api.getSettings());
          }}
          onError={report}
        />
      )}
      {conflict?.open && (
        <ConflictDialog
          conflict={conflict}
          onClose={() => setConflict(null)}
          onApply={(choices) => {
            const now = docsNow()[conflict.id];
            setConflict(null);
            // Typed on meanwhile: the choice would overwrite it; their version is in the snapshots.
            if (now !== undefined && now !== conflict.html) return setToast(tr('ui.conflict.schimbat_intre_timp'));
            const html = resolveMerge(conflict.pieces, choices);
            setDocs((d) => ({ ...d, [conflict.id]: html }));
            setEditorHtml(conflict.id, html);
            queueWrite(conflict.id, 'docs', html);
          }}
        />
      )}
      {dialog === 'team' && (
        <TeamDialog
          team={team}
          currentId={selected && !selected.root && !selected.children ? selected.id : ''}
          titleOf={(id) => findNode(project.tree, id)?.title}
          onOpenDoc={(id) => {
            if (!findNode(project.tree, id)) return;
            setDialog(null);
            go(id);
            setView('editor');
          }}
          onSettings={() => {
            setDialog(null);
            openSettings('sharing');
          }}
          onClose={() => setDialog(null)}
        />
      )}
      {dir && project && api.onLiveRequest && <LiveEditor key={dir} api={api} dir={dir} project={project} selectedId={selectedId} view={view}
        english={settings.language==='en'} editorRefs={editorRefs} saved={id=>diskDocs.current.get(id)}
        dirty={id => Boolean(offline || conflict || queuedRef.current || writesInFlight.current ||
          (id ? pending.current.has(id+'|docs') || typed.current.has(id) || authorBase.current.has(id) : hasUnsavedChanges()))}
        apply={(id,html)=>{
          if(dirNowRef.current!==dir)return;
          diskDocs.current.set(id,html);
          setEditorHtml(id,html);
          setDocs(d=>({...d,[id]:html}));
        }}/>}
      {dialog === 'mcp' && api.mcpConnectInfo && <McpConnectDialog english={settings.language==='en'} api={api} dir={dir} onClose={() => setDialog(null)} />}
      {dialog === 'names' && <NameGeneratorDialog onClose={() => setDialog(null)} onInsert={(t) => activeHandle()?.replaceSelection(t)} customLists={settings.nameLists || []} onCustomLists={(nameLists) => { setSettings((s) => ({ ...s, nameLists })); api.setSettings({ nameLists }).catch(report); }} />}
      {showScratch && (
        <Scratchpad
          api={api}
          onSendToProject={scratchToProject}
          folders={flatten(project.tree).filter((n) => Array.isArray(n.children) && n.type !== 'text').map((n) => ({ id: n.id, title: n.title }))}
          canAppend={Boolean(selected && !selected.children && !selected.root)}
          load={() => settings.scratchpad || []}
          save={(notes) => api.setSettings({ scratchpad: notes }).catch(report)}
          onClose={() => setShowScratch(false)}
        />
      )}
      {serviceResult && (
        <ServiceResultDialog
          source={serviceResult.source}
          result={serviceResult.result}
          onReplace={(text, edits) => { applyServiceText(serviceResult, text, false, edits); setServiceResult(null); }}
          onInsertAfter={(text) => { applyServiceText(serviceResult, text, true); setServiceResult(null); }}
          onOpenUrl={(u) => openWeb(u)}
          onSearch={(w) => synonymsInApp(w)}
          onRetry={serviceResult.retry}
          anchored={Boolean(serviceResult.anchored)}
          pos={serviceResult.pos}
          onClose={() => setServiceResult(null)}
        />
      )}
      {editorCtx && <ContextMenu x={editorCtx.x} y={editorCtx.y} items={editorCtxItems()} onClose={() => setEditorCtx(null)} />}
      {showSpeech && <MiniPlayer api={api} dict={dict} getText={speechText} onClose={() => setShowSpeech(false)} />}
      {dialog === 'export' && <ExportDialog api={api} dir={dir} project={project} selectionIds={[...selectedIds]} onClose={() => setDialog(null)} onError={report} />}
      {dialog === 'compile' && <CompileDialog api={api} dir={dir} project={project} selectionIds={[...selectedIds]} onProjectChange={saveProject} onClose={() => setDialog(null)} onError={report} focusEngine={focusEngine} onOpenNode={(id) => { setDialog(null); void go(id).catch(report); }} />}
      {(dialog === 'settingsHub'||dialog === 'commandsHub') && <SettingsHub project={project} commands={commands} mode={dialog==='commandsHub'?'commands':'settings'} onPick={navigateSetting} onClose={()=>setDialog(null)}/>}
      {dialog === 'settings' && (
        <SettingsDialog key={settingsTab||'general'}
          onSaved={() => setToast(tr('ui.set.savedToast'))}
          speechReady={speechReady}
            initialTab={settingsTab}
            initialTarget={settingTarget}
            onSearchNavigate={navigateSetting}
            aiOnly={settingsTab === 'ai'}
            onShortcuts={project ? () => setDialog('shortcuts') : undefined}
            onCheckUpdates={api.updateCheck ? () => { setDialog(null); setUpdateOpen({ initial: null }); } : undefined}
          api={api}
          settings={settings}
          project={project}
          dir={dir}
          onProjectChange={saveProject}
          onProjectSettings={(tab) => { setSettingsTab(''); setSettingTarget(null); setPsTab(tab || ''); setDialog('projectSettings'); api.getSettings().then(setSettings).catch(() => {}); }}
          onProjectAi={() => { setSettingsTab(''); setDialog('projectAi'); api.getSettings().then(setSettings).catch(() => {}); }}
          onClose={async () => {
            setDialog(null);
            setSettingsTab('');
            setSettings(await api.getSettings());
          }}
          onError={report}
        />
      )}
      {dialog === 'find' && (
        <FindDialog
          initialQuery={findSeed}
          project={project}
          docs={docs}
          onOpen={(id) => {
            go(id);
            setView('editor');
          }}
          onReplaceAll={replaceAllInProject}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === 'history' && <HistoryDialog api={api} dir={dir} onClose={() => setDialog(null)} onError={report} />}
      {dialog === 'snapshotManager' && (
        <SnapshotManagerDialog
          api={api}
          dir={dir}
          project={project}
          onChanged={refreshSnapCounts}
          onOpen={(id) => go(id)}
          onReveal={(id) => {
            go(id);
            setHideBinder(false);
            setActiveCollectionId(null);
            if (hoistId && hoistId !== id && !ancestorIds(project.tree, id).includes(hoistId)) setHoistId(null);
            setRevealId(null);
            setTimeout(() => setRevealId(id), 0);
          }}
          onError={report}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === 'documentFormatting' && (
        <DocumentFormattingDialog
          defaults={project.defaultFormatting || {}}
          scope={formatScope}
          count={alignmentTargets(project.tree, formatScope, selectedId).length}
          onApply={formatContent}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === 'backup' && (
        <BackupDialog
          api={api}
          flush={flush}
          dir={dir}
          onOpenProject={async (res) => {
            await flush();
            await openResult(res);
          }}
          onClose={() => setDialog(null)}
          onError={report}
        />
      )}
      {dialog === 'keywords' && (
        <KeywordsDialog
          project={project}
          onSave={(next) => saveProject(next)}
          onClose={() => setDialog(null)}
          onSearchKeyword={(name) => {
            setSearchSeed(name);
            setDialog('advsearch');
          }}
        />
      )}
      {dialog === 'advsearch' && (
        <AdvancedSearchDialog
          project={project}
          docs={docs}
          selectionIds={[...selectedIds]}
          api={api}
          initialQuery={searchSeed}
          readNotes={(id) => api.readDoc(dir, id, 'notes')}
          onOpen={(id) => {
            go(id);
            setView('editor');
          }}
          onReplace={replaceAdvanced}
          onResults={setSearchResultIds}
          onLastSearch={(criteria) => saveProject(setLastSearch(project, criteria))}
          onSaveAsCollection={(title, criteria) => {
            const { query, ...options } = criteria;
            const r = createCollection(project, { title, type: 'search', search: { query, options } });
            saveProject(r.project);
            setActiveCollectionId(r.id);
          }}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === 'quicksearch' && (
        <QuickSearch
          variant="popover"
          anchor={{ x: Math.max(24, Math.round((window.innerWidth || 1200) / 2 - 280)), y: 56 }}
          project={project}
          docs={docs}
          currentTitle={findNode(project.tree, selectedId)?.title || ''}
          onOpen={(id, q, { mode = 'normal', reveal = null } = {}) => {
            // Modifier opens (manual §11.5, p. 235): Shift = Quick Reference panel
            // (same floating panels as the quickRef command), Alt = the other editor
            // split (same openSplit as Alt+click in the binder).
            if (mode === 'quickRef') {
              openQuickRef(id);
              return;
            }
            if (mode === 'split') {
              openSplit(id);
              setView('editor');
              return;
            }
            if (q) setFindSeed(q);
            go(id);
            setView('editor');
            // A text hit jumps to and selects the first occurrence once the editor mounts.
            if (reveal) revealText(id, reveal);
          }}
          onFullSearch={(criteria) => {
            setSearchSeed(criteria.query || '');
            setDialog('advsearch');
          }}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === 'dialoguefocus' && (
        <DialogueFocusDialog
          project={project}
          docs={docs}
          onOpen={(id) => {
            go(id);
            setView('editor');
            setDialog(null);
          }}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === 'goto' && (
        <GoToDialog
          variant="popover"
          anchor={{ x: Math.max(24, Math.round((window.innerWidth || 1200) / 2 - 230)), y: 56 }}
          items={flatten(project.tree)
            .filter((n) => !n.root && !inTrash(n.id))
            .map((n) => {
              const parts = [];
              let p = findParent(project.tree, n.id);
              while (p) {
                parts.unshift(p.title);
                p = findParent(project.tree, p.id);
              }
              return { id: n.id, title: n.title, path: parts.join(' / '), favorite: n.favorite };
            })}
          onGo={(id) => {
            go(id);
            setView('editor');
          }}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === 'projectAi' && project && (
        <ProjectAiSettingsDialog initialTarget={settingTarget}
          api={api}
          dir={dir}
          project={project}
          onSave={(next) => { saveProject(next); setDialog(null); setToast(tr('ui.set.savedToast')); }}
          onClose={() => setDialog(null)}
          onError={report}
        />
      )}
      {dialog === 'projectSettings' && (
        <ProjectSettingsDialog
          api={api}
          dir={dir}
          project={project}
          initialTab={psTab || undefined} initialTarget={settingTarget}
          folders={flatten(project.tree)
            .filter((n) => n.children && n.type !== 'file')
            .map((n) => ({ id: n.id, title: n.title, path: n.title }))}
          onSave={(next) => {
            saveProject(next);
            setDialog(null);
            setPsTab('');
          }}
          onClose={() => { setDialog(null); setPsTab(''); }}
        />
      )}
      {dialog === 'stats' && <StatisticsDialog key={dir} calibration={calibration} passage={statsPassage} currentId={selectedId} project={project} docs={docs} selectionIds={[...selectedIds]} onClose={() => setDialog(null)} onLiveText={() => { setDialog(null); setFloats((f) => ({ ...f, ts: true })); }} />}
      {floats.targets && (
        <TargetsDialog
          project={project}
          draftWords={totals.tWords}
          draftChars={totals.draftChars}
          draftValue={draftValue}
          sessionValue={sessionValue}
          onResetSession={resetSession}
          onSave={(targets) => saveProject({ ...project, targets })}
          onClose={() => setFloats((f) => ({ ...f, targets: false }))}
        />
      )}
      {dialog === 'styles' && (
        <StylesDialog
          api={api}
          project={project}
          currentLook={currentLook()}
          onSave={(styles) => {
            saveProject({ ...project, styles });
            setDialog(null);
          }}
          onClose={() => setDialog(null)}
          onError={report}
        />
      )}
      {dialog === 'importReport' && importStats && <ImportReport report={importStats} onClose={() => setDialog(null)} />}
      {dialog === 'importWeb' && <WebImportDialog onImport={(o) => importWeb(o).catch(report)} onClose={() => setDialog(null)} />}
      {dialog === 'simpleRepairs' && selected && selected.type === 'text' && (
        <SimpleRepairsDialog
          node={selected}
          html={docs[selected.id] || ''}
          onApply={(html) => {
            api.takeSnapshot?.(dir, selected.id, tr('ui.simpleRepairs.snapshot')).finally(() => {
              setEditorHtml(selected.id, html);
              writeDocNow(selected.id, html);
              setDialog(null);
              setToast(tr('ui.simpleRepairs.done'));
            }).catch(report);
          }}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === 'signals' && selected && selected.type === 'text' && (
        <SignalsDialog node={selected} html={docs[selected.id] || ''} onClose={() => setDialog(null)} />
      )}
      {dialog === 'import' && <ImportDialog api={api} target={findNode(project.tree, importDestination(project, project.tree, null) || '')?.title || selected?.title || ''} onImported={importParts} onClose={() => setDialog(null)} onError={report} />}
      {quickRefs.map((q) => {
        const n = findNode(project.tree, q.id);
        if (!n) return null;
        return (
          <QuickRef
            key={q.id}
            node={n}
            origin={documentOriginMap.get(n.id)}
            html={docs[q.id] || ''}
            x={q.x}
            y={q.y}
            readOnly={inTrash(q.id) || Boolean(n.locked) || mainIds.has(q.id) || n.type !== 'text'}
            smartQuotes={smartQuotes}
            onChange={(html) => writeDocNow(q.id, html)}
            onMove={(x, y) => setQuickRefs((all) => all.map((r) => (r.id === q.id ? { ...r, x, y } : r)))}
            onClose={() => setQuickRefs((all) => all.filter((r) => r.id !== q.id))}
            onOpen={() => {
              setQuickRefs((all) => all.filter((r) => r.id !== q.id));
              go(q.id);
              setView('editor');
            }}
          />
        );
      })}
      {copyToOpen && (
        <CopyToProjectDialog
          recent={(settings.recent || [])}
          currentDir={dir}
          count={selectionList().length}
          onCopy={async (target) => {
            const r = await api.copyIntoProject(dir, target, selectionList());
            setCopyToOpen(false);
            setToast(tr('ui.copyToProject.done', { n: r.count, f: r.files }));
          }}
          onClose={() => setCopyToOpen(false)}
          onError={report}
        />
      )}
      {dialog === 'copyTo' && (
        <PickNodeDialog
          variant="popover"
          anchor={{ x: Math.max(24, Math.round((window.innerWidth || 1200) / 2 - 230)), y: 56 }}
          title={tr('ui.app.copiaza_selectia_in')}
          items={moveTargets(project.tree, selectionList())}
          onPick={(id) => copyItems(selectionList(), id, 'inside').catch(report)}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === 'moveTo' && (
        <PickNodeDialog
          variant="popover"
          anchor={{ x: Math.max(24, Math.round((window.innerWidth || 1200) / 2 - 230)), y: 56 }}
          title={tr('ui.app.muta_selectia_in')}
          items={moveTargets(project.tree, selectionList())}
          onPick={moveSelectionTo}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === 'appendTo' && (
        <PickNodeDialog
          variant="popover"
          anchor={{ x: Math.max(24, Math.round((window.innerWidth || 1200) / 2 - 230)), y: 56 }}
          title={tr('ui.app.adauga_selectia_la_sfarsitul_documentului')}
          items={flatten(project.tree)
            .filter((n) => n.type === 'text' && !inTrash(n.id) && !n.locked)
            .map((n) => ({ id: n.id, title: n.title, depth: ancestorIds(project.tree, n.id).length - 1 }))}
          onPick={(id) => appendSelectionTo(id).catch(report)}
          onClose={() => setDialog(null)}
          emptyText={tr('ui.app.niciun_document')}
        />
      )}
      {dialog === 'importSplit' && <ImportSplitDialog onImport={(mode, sep, opts) => importFilesCmd(mode, sep, opts).catch(report)} onClose={() => setDialog(null)} />}
      {floats.ts && (
        <TextStatsPanel
          getText={textStatsSource}
          onClose={() => setFloats((f) => ({ ...f, ts: false }))}
        />
      )}
      {floats.lf && <LinguisticFocusPanel view={editorView} setView={(patch) => setEditorView({ ...editorView, ...patch })} onClose={() => setFloats((f) => ({ ...f, lf: false }))} />}
      {floats.kh && project && (
        <KeywordsHud
          project={project}
          selectedIds={selectionList()}
          onToggle={(name) => setTree(toggleKeywordOn(project.tree, selectionList(), name))}
          onClose={() => setFloats((f) => ({ ...f, kh: false }))}
        />
      )}
      {floats.sc && <SpecialCharsDialog onInsert={insertSpecialChar} onClose={() => setFloats((f) => ({ ...f, sc: false }))} />}
      {dialog === 'autoComplete' && project && <AutoCompleteDialog list={project.autoComplete || []} onSave={(list) => saveProject({ ...projectRef.current, autoComplete: list })} onClose={() => setDialog(null)} />}
      {dialog === 'layouts' && (
        <LayoutsDialog layouts={settings.layouts || []} onChange={(l) => saveLayouts(l).catch(report)} onApply={applyLayout} onError={report} onClose={() => setDialog(null)} />
      )}
      {dialog === 'shortcuts' && (
        <ShortcutsDialog
          commands={activeCommands.map(([group, id, label]) => ({ group, id, label: cmdLabel(id, label) }))}
          settings={settings}
          onSave={async (shortcuts) => {
            await api.setSettings({ shortcuts });
            setSettings(await api.getSettings());
            setDialog(null);
          }}
          onClose={() => setDialog(null)}
        />
      )}
      {api.setAppMenu && <NativeMenuSync api={api} layout={menuLayout} actionsRef={menuActionsRef} />}
      <DialogA11y />
      <ReportUi api={api} open={reportOpen} setOpen={setReportOpen} prompt={errorPrompt} setPrompt={setErrorPrompt} onDone={setToast} />
      <UpdateUi api={api} open={updateOpen} setOpen={setUpdateOpen} banner={updateBanner} setBanner={setUpdateBanner} beforeInstall={() => flush()} />
      {aboutOpen && <AboutDialog onClose={() => setAboutOpen(false)} />}
      {unsavedPrompt && (
        <UnsavedChangesDialog
          onSave={() => resolveUnsavedDecision('save')}
          onDiscard={() => resolveUnsavedDecision('discard')}
          onCancel={() => resolveUnsavedDecision('cancel')}
        />
      )}
      <Toasts error={error} onCloseError={() => setError('')} toast={toast} onCloseToast={() => setToast('')} />
    </div>
  );
}

// Live regions stay in the DOM all the time so screen readers announce the messages that
// appear in them (a region inserted together with its text is often not read).
function UpdateUi({ api, open, setOpen, banner, setBanner, beforeInstall }) {
  return (
    <>
      {banner && !open && (
        <UpdateBanner
          info={banner}
          onOpen={() => {
            setOpen({ initial: banner });
            setBanner(null);
          }}
          onDismiss={() => {
            setBanner(null);
          }}
        />
      )}
      {open && <UpdateDialog api={api} initial={open.initial} beforeInstall={beforeInstall} onClose={() => setOpen(null)} />}
    </>
  );
}

function ReportUi({ api, open, setOpen, prompt, setPrompt, onDone }) {
  return (
    <>
      {prompt && !open && (
        <div className="report-toast" role="status">
          <span>{tr('ui.report.toast')}</span>
          <button
            className="primary"
            onClick={() => {
              setPrompt(false);
              setOpen(true);
            }}
          >
            {tr('ui.report.toastSend')}
          </button>
          <button onClick={() => setPrompt(false)} aria-label={tr('btn.close')}>×</button>
        </div>
      )}
      {open && (
        <ReportProblemDialog
          api={api}
          onClose={() => setOpen(false)}
          onDone={(m) => {
            setOpen(false);
            onDone(m);
          }}
        />
      )}
    </>
  );
}

function UnsavedChangesDialog({ onSave, onDiscard, onCancel }) {
  return (
    <div className="modal-backdrop unsaved-backdrop" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) onCancel(); }}>
      <div className="modal unsaved-dialog" role="alertdialog" aria-modal="true" aria-labelledby="unsaved-title" aria-describedby="unsaved-description">
        <h2 id="unsaved-title">{tr('ui.unsaved.title')}</h2>
        <p id="unsaved-description">{tr('ui.unsaved.question')}</p>
        <div className="actions">
          <button data-initial-focus onClick={onCancel}>{tr('btn.cancel')}</button>
          <button className="danger" onClick={onDiscard}>{tr('ui.unsaved.discard')}</button>
          <button className="primary" onClick={onSave}>{tr('btn.save')}</button>
        </div>
      </div>
    </div>
  );
}

function Toasts({ error, onCloseError, toast, onCloseToast }) {
  return (
    <>
      <div className="live-region" role="alert" aria-live="assertive" aria-atomic="true">
        {error && (
          <div className="toast">
            <span>{error}</span>
            <button onClick={onCloseError} aria-label={tr('btn.close')}>×</button>
          </div>
        )}
      </div>
      <div className="live-region" role="status" aria-live="polite" aria-atomic="true">
        {toast && (
          <div className="toast ok-toast">
            <span>{toast}</span>
            <button onClick={onCloseToast} aria-label={tr('btn.close')}>×</button>
          </div>
        )}
      </div>
    </>
  );
}

// Items of a container that go into Compile (an excluded folder excludes what is inside it).
function compiledNodes(node, out = []) {
  for (const c of node.children || []) {
    if (!c.includeInCompile) continue;
    out.push(c);
    compiledNodes(c, out);
  }
  return out;
}


// Binder view of the project, hoisted to one folder when focus is on.
function binderProjectOf(project, hoistNode) {
  return hoistNode ? { ...project, tree: [hoistNode] } : project;
}
