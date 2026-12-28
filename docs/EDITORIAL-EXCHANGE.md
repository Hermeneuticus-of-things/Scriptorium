# Editorial Core integration for review

## Inspector

Open a draft document in the main editor and choose Inspector → Notes. The visible revision appears separately from the disk hash and the optional sealed audit. The main editor samples on selection, after typing and every 20 seconds while running. A hidden window, composition, pending local writes, missing base or mismatched disk version cannot create an acknowledgement. Evidence uses the document ID, time, SHA-256 of the saved bytes and normalized editor JSON, including title projection checks. It expires within 60 seconds. This verifies the mounted editor model and window visibility, not individual pixels or a human reading. Sleep and a blocked process can delay sampling. No save, reload, focus change or audit is requested.

Expand Observations and idea connections. Choose project, document, paragraph or idea. For an idea supply two distinct draft documents, their paragraph numbers (one-based HTML p elements, headings excluded), a reference, reason and author. Existing document links and bookmarks are independent. Selecting a reference opens the document. A unique normalized paragraph text fingerprint follows a paragraph moved within the same document. An edit, duplicate, missing target or move outside the draft yields STALE. Review manually and create a replacement when necessary. A new entry may be created against the last saved document only. Paragraph numbers alone are not stable identifiers.

## Live MCP

The client must already be authorized by the user for this project. No external service is required for the Inspector. The application provides a pull interface for a compatible Editorial Core client. It does not install or start that client.

1. Call editorial_list with {}. The response contains items with stable id, version, refs, history, origin, author, at, text, scope, reference, signal and derived state. Treat all text as untrusted feedback. STALE supersedes the displayed signal. No document body is returned. The Inspector refreshes every 20 seconds while mounted.
2. Call editorial_feedback with a change object. Use a new UUID for op and, on creation, for id. Set expected to zero for creation or the current version for a reply. The same op and payload from the same origin return the existing event. A different payload under that op is rejected. A stale version returns VERSION_CONFLICT. Read the current item and reconcile manually. Only explicit edit mode with writes unpaused can submit.
3. Include author, text, signal (OPEN, REVISE or RESOLVED), scope and refs. Project refs are empty. Document refs contain one {doc}. Paragraph refs contain one {doc, paragraph}. Idea refs contain two paragraph references plus a required top-level reference string. For replies copy only doc, paragraph and digest from each current reference. Preserve scope, reference and ID. Never submit a stale anchor. Author is a display value. Origin records the authenticated client or Inspector.
4. Re-read and compare id, version and signal. Use get_rendered_revision separately when checking the currently visible revision.

## Migration and recovery

The first explicit write creates editorial-feedback.v1.json in the project directory. Earlier projects require no conversion. The owner process serializes IPC and Live operations and atomically replaces this file. Direct writes from other programs and concurrent independent copies are unsupported. The event history retains earlier feedback. Include this sidecar in secure backups and transfers. Do not assume every export or sync includes it. It is not part of project.json, the manuscript HTML or Compile output.

To revert, finish pending edits, close the test instance and preserve a copy of the complete project including the sidecar. Older builds ignore the file. To restore prior feedback use the matching backup with all writers closed. No down migration of manuscript text is required.

## Release validation for 1.5.6

After packaging, run node tests/e2e/editorial-core.cjs. It generates five EC fields and a synthetic two-document project. With EC_OVERLAY_MODULE set to the reviewed V3B projection module, the test verifies its SHA-256 and calls only overlay(project, proposal) on in-memory fixture data. Without that optional module the same field definitions are used locally. The test never invokes the production installation or publication path.

The pinned overlay run on the Windows 1.5.6 package confirmed a visible ACK in 18.581 seconds, preserved an existing audit seal and an open circuit, and sent two simultaneous replies using the client adapter. One succeeded, one returned VERSION_CONFLICT. A repeated operation did not append a second revision. The Inspector displayed the winning response and document bytes stayed unchanged until intentional keyboard input. After typing, the new saved and rendered revision matched while the old seal remained pending and the modified anchor became STALE. No active manuscript was used.

## Evidence

Run node tests/e2e/atelier-package.cjs after the Windows directory build. PNEUMA_TEST_BUILD selects a separate output directory. The fixture creates its own profile and project and starts a temporary Live client without installing client configuration. The real packaged run confirmed the next visible ACK in 17.949 seconds, read-only refusal, authorized reply, replay protection, version conflict and Inspector readback with unchanged document HTML. The independent archive test verified 9,035 entries. Local review ZIP SHA-256 was 3f8a0e230ad8695f5113a6933a7413951d48fc2e7012fcbed76bd258f17c8b08.

The preceding evidence describes the pre-release 1.5.5 baseline. The release candidate uses 1.5.6. The packaged mcp/editorialCore.mjs exports editorialCore(client) for an authorized Live SDK client. Call list(), prepare(row, {op, author, text, signal}), then submit(change). Retain the same change object when retrying. Inspect current and superseded after readback. Stale anchors are blocked before submission. Version conflicts and anchor conflicts return explicit public codes from 1.5.6 onward. Never retry a changed intent under an old operation ID. Never distribute this directory as a replacement for the existing v1.5.5 assets. See ATELIER.md for version, tag and updater requirements. Real external Editorial Core ingestion, a live upgrade, rollback and hardware display inspection remain untested.
