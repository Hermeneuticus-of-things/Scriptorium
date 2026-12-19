// Read-only view over the same resolved document model as Compile. It deliberately
// stops before writers/packages, external PDF pagination and file-system writes.
const { createHash } = require('node:crypto');
const compile = require('./compile.cjs');
const { htmlToText } = require('./store.cjs');

const norm = text => String(text ?? '').normalize('NFC').replace(/\s+/gu, ' ').trim();
const same = (left, right) => norm(left) === norm(right);
const sha256 = content => createHash('sha256').update(content, 'utf8').digest('hex');
const h1AtStart = /^(\s*)(<h1(?:\s+(?:"[^"]*"|'[^']*'|[^>])*)?>)([\s\S]*?)<\/h1\s*>/iu;
function leadingHeading(html) {
  const match = h1AtStart.exec(html);
  return match ? { text: norm(htmlToText(match[3])), html: match[0].slice(match[1].length), offset: match[1].length } : null;
}

function binderPaths(tree) {
  const paths = new Map();
  function visit(nodes, ancestors) {
    for (const n of nodes || []) {
      if (!n) continue;
      const path = [...ancestors, { id: n.id, title: n.title || '' }];
      paths.set(n.id, path);
      visit(n.children, path);
    }
  }
  visit(tree, []);
  return paths;
}

function tocOf(model, project, format) {
  const entries = [];
  const settings = model.options.tocSettings;
  if (format === 'epub') {
    const { chapters } = compile.epubChapters(model, project);
    const files = new Map();
    chapters.forEach((c, i) => c.items.forEach(it => {
      if (it.kind === 'section' && it.title) files.set(it.id, 'ch' + (i + 1) + '.xhtml');
    }));
    return { mode: 'epub-navigation', title: settings.title || 'Cuprins', entries: compile.epubNavEntries(model, chapters, files) };
  }
  if (['fountain', 'fdx', 'tex'].includes(format)) return { mode: 'not-emitted-by-writer', title: null, entries };
  const block = model.items.find(it => it.kind === 'toc');
  return block && block.entries.length
    ? { mode: 'generated', title: settings.title, entries: block.entries.map(e => ({ ...e, pageIsEstimate: e.page != null })) }
    : { mode: block ? 'empty' : 'disabled', title: block ? settings.title : null, entries };
}

function inspectCompile(project, readDoc, format, options = {}) {
  const paths = binderPaths(project.tree);
  const original = new Map();
  const read = id => {
    if (!original.has(id)) original.set(id, String(readDoc(id) || ''));
    return original.get(id);
  };
  const compileProject = format === 'docx' ? compile.xmlSafeMeta(project) : project;
  const readForCompile = format === 'docx' && options.trackChanges
    ? id => require('./trackChanges.cjs').revisionsToSentinels(read(id))
    : read;
  const model = compile.buildDocument(compileProject, readForCompile, {
    ...compile.optionsForOutput(format, options),
    ...(format === 'print' || format === 'pdf' ? { target: 'pdf' } : {}),
    inspectManifest: true,
  });
  const toc = tocOf(model, compileProject, format);
  const bySection = new Map(toc.entries.filter(e => e.id).map(e => [e.id, e]));
  const units = model.items.filter(it => it.kind === 'section').map(it => {
    const docId = it.node.id;
    const binderPath = paths.get(docId) || [];
    const binderTitle = binderPath.at(-1)?.title || '';
    const raw = read(docId);
    const source = leadingHeading(raw);
    const sourceHeading = source ? {
      ...source,
      recognizedTitleEcho: it.sourceEcho,
      disposition: !it.showsBody ? 'body-hidden' : it.sourceEcho
        ? (it.projectsTitle ? 'superseded-by-generated-heading' : 'canonicalized-in-body')
        : 'not-canonicalized',
    } : null;
    const generatedTocEntry = bySection.get(it.id) || null;
    const exportHeading = it.title ? {
      text: ['fountain', 'fdx', 'tex'].includes(format) ? it.title.replace(/\n/g, ' ') : compile.caseText(it.title, it.titleCase),
      modelText: it.title,
      level: it.level,
    } : null;
    const differences = [];
    if (source && !same(source.text, binderTitle)) differences.push({
      code: 'SOURCE_H1_DIFFERS_FROM_BINDER', source: source.text, binder: binderTitle,
      disposition: sourceHeading.disposition,
    });
    if (exportHeading && !same(exportHeading.text, binderTitle)) differences.push({
      code: 'GENERATED_HEADING_DIFFERS_FROM_BINDER', compiled: exportHeading.text, binder: binderTitle,
    });
    if (generatedTocEntry && exportHeading && !same(generatedTocEntry.title, exportHeading.text)) differences.push({
      code: 'GENERATED_TOC_DIFFERS_FROM_HEADING', toc: generatedTocEntry.title, compiled: exportHeading.text,
    });
    return {
      docId, sectionId: it.id, binderPath, binderTitle, nodeType: it.node.type,
      matter: it.matter, depth: it.depth, headingLevel: it.level, sectionType: it.sectionType,
      sourceSha256: sha256(raw), sourceHeading, exportHeading,
      // A body H1 also appears in the model when the format hides generated titles.
      exportBodyHeading: leadingHeading(it.html)?.text ?? null,
      generatedTocEntry, differences,
    };
  });
  const o = model.options;
  const ids = new Set(units.map(u => u.docId));
  return {
    format, formatId: model.format.id || null,
    scope: {
      ids: o.ids || [], rootId: o.rootId || null, collectionId: o.collectionId || null,
      frontMatterId: o.frontMatterId || null, backMatterId: o.backMatterId || null,
      labels: o.labels || [], statuses: o.statuses || [], keywords: o.keywords || [],
      filterInvert: Boolean(o.filterInvert), titlePage: Boolean(o.titlePage), tocRequested: Boolean(o.toc),
      requestedIdsNotCompiled: (o.ids || []).filter(id => !ids.has(id)),
    },
    units,
    skipped: model.skipped.filter(s => !ids.has(s.docId)).map(s => ({ ...s, binderPath: paths.get(s.docId) || [] })),
    toc,
  };
}

module.exports = { inspectCompile };
