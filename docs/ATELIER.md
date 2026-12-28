# Atelier and Inspector

## Use

Open Settings on the toolbar. Type part of an option name, then choose a result to scroll to and highlight the corresponding control. Project results require an open project. Search never submits the control. For example, search for MCP permissions and choose the access mode manually. Sharing unsaved content is a separate choice.

In Inspector, open Notes. The first synopsis and image belong to the selected document. Expand Project synopsis for the shared summary and image. Existing projects can omit both new top-level properties, `synopsis` and `synopsisImage`. The image is a project media reference. The document card visibility switch applies only to document images.

## Native features and boundaries

- Bookmarks already have document and project scopes. Document references live on the node and shared references on the project. Use the existing scope buttons. Notes, comments, links, snapshots, keywords and document targets retain their native storage.
- Define reader question, closure proof, revision, sealed version and editorial state with project custom fields. Values belong to the document. No template or value is inserted automatically. For projects with the supported EC sealed-version field the banner compares the saved document hash with the recorded seal. A visible renderer acknowledgement requires a matching stable editor and saved revision. It does not certify editorial quality.
- Research, archive and trash markers derive from the tree. An archive is a named folder inside Research. Markers do not change compilation flags. For authorized file MCP, use read_document, write_document and move_item inside an existing archive folder, then read by stable ID. Read-only moves are rejected. Live MCP mode selection is separate. Its passive get_rendered_revision reports state without sending prose or requesting a save.
- Structural renumbering remains a separate design decision. Use stable IDs and draft order, preserve chapter zero, exclude research and archive, and agree on front matter and chapter counters before sharing one derived map across Binder and Compile. Existing Compile layout counters remain unchanged.

## Verification

Use the locked dependencies and run the repository test and build scripts. Run `node --test tests/update-handlers.integration.cjs` for the simulated installer checks. After the Windows directory build, run `node tests/e2e/atelier-package.cjs` on a test desktop. It launches the unpacked executable with a temporary profile, creates a synthetic project, navigates to MCP permissions, autosave and ISBN, checks unchanged project data during navigation, then saves and reads both summaries, images and five custom fields. The MCP fixture in tests/mcpFull.test.js separately checks archival, readback and scope retention.

## Release and recovery

The initial review build used 1.5.5. The updated package and lockfile use 1.5.6. The existing v1.5.5 release predates these changes. The unpacked test directory is only a development artifact. An equal version will not offer an upgrade.

For distribution, use a new approved numeric version in the package and lockfile, matching vX.Y.Z tag, and the Windows workflow. Verify PneumaSofer-Setup-X.Y.Z.exe, PneumaSofer-X.Y.Z-portabil.exe and SHA256SUMS on the official release. Installed builds select Setup and portable builds select the portable asset. Verify the digest from GitHub, SHA256SUMS or release notes. A missing or incorrect digest blocks installation. If installer launch fails the app stays open. Save work and retain a backup before retrying with a verified matching release asset from the canonical Releases page. No actual upgrade or rollback was performed by the fixture.
