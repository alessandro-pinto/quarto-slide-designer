'use strict';

const {rebaseSource, diffHunks} = require('./sourceRebase');

// A panel can disappear while a save is running. Serialize custom-editor
// writes by file, including writes from the panel that replaces it.
const writes = new Map();
function pendingWrites(document) {
  return writes.get(document.uri.toString()) || Promise.resolve();
}

function queueWrite(document, operation) {
  const key = document.uri.toString();
  const result = pendingWrites(document).then(operation);
  const done = () => {
    if (writes.get(key) === tail) writes.delete(key);
  };
  const tail = result.then(done, done);
  writes.set(key, tail);
  return result;
}

function snapshot(document) {
  return {source: document.getText(), version: document.version, diskSaved: !document.isDirty};
}

async function saveDocument(vscode, document) {
  if (!await document.save()) throw new Error('VS Code did not save the .qmd document.');
  // Save participants may have formatted the document. Verify that revision,
  // and never report a newer dirty revision as saved.
  const saved = snapshot(document);
  if (saved.diskSaved && document.uri.scheme === 'file') {
    const bytes = await vscode.workspace.fs.readFile(document.uri);
    if (document.version !== saved.version || document.isDirty) return snapshot(document);
    const onDisk = Buffer.from(bytes).toString('utf8');
    if (onDisk !== saved.source && onDisk !== '\uFEFF' + saved.source)
      throw new Error('The on-disk .qmd differs from the saved VS Code document.');
  }
  return saved;
}

async function writeDesignerSource(vscode, document, message) {
  const {requestId, baseVersion} = message;
  const currentSource = document.getText();
  const eol = document.eol === 2 || (!document.eol && currentSource.includes('\r\n')) ? '\r\n' : '\n';
  const normalize = text => text.replace(/\r?\n/g, eol);
  const wantedSource = normalize(message.source);
  const baseSource = typeof message.baseSource === 'string' ? normalize(message.baseSource) : null;
  let nextSource = wantedSource, merged = false;
  try {
    if (baseSource !== null && baseSource !== currentSource) {
      const result = rebaseSource(baseSource, wantedSource, currentSource);
      nextSource = result.source;
      merged = result.merged;
    } else if (baseSource === null && document.version !== baseVersion && currentSource !== wantedSource) {
      throw new Error('The presentation changed before this draft could be saved.');
    }
  } catch (error) {
    return {type:'sourceConflict', requestId, ...snapshot(document), reason:error.message};
  }
  if (currentSource !== nextSource) {
    const edit = new vscode.WorkspaceEdit();
    for (const h of diffHunks(currentSource, nextSource)) {
      edit.replace(document.uri, new vscode.Range(document.positionAt(h.start), document.positionAt(h.end)), h.value);
    }
    if (!await vscode.workspace.applyEdit(edit) || document.getText() !== nextSource)
      throw new Error('VS Code could not confirm the edit. Retry Save Now.');
  }
  // The draft is now in the shared buffer. A disk error must not cause a
  // subsequent retry to reapply it or enter conflict recovery.
  try {
    return {type:'sourceAck', requestId, merged, ...await saveDocument(vscode, document)};
  } catch (error) {
    return {type:'sourceWriteFailed', requestId, applied:true, ...snapshot(document), error:error.message};
  }
}

function createDesignerWriter(vscode, document, reply) {
  let pending = null, timer = null, previousDraft = null;
  function flush() {
    clearTimeout(timer);
    timer = null;
    if (!pending) return;
    const message = pending;
    pending = null;
    return queueWrite(document, async () => {
      let live = document, response;
      try {
        if (document.isClosed) live = await vscode.workspace.openTextDocument(document.uri);
        // Typing continued before the webview received our previous reply.
        // Only a draft actually applied to VS Code can be the next ancestor.
        if (!message.continuation) previousDraft = null;
        if (previousDraft !== null) message.baseSource = previousDraft;
        response = await writeDesignerSource(vscode, live, message);
        if (response.type === 'sourceAck' || response.applied) previousDraft = message.source;
      } catch (error) {
        response = {type:'sourceWriteFailed', requestId:message.requestId, applied:false,
          ...snapshot(live), error:String(error.message || error)};
      }
      reply(response, message.source);
    });
  }
  function submit(message) {
    if (typeof message.source !== 'string' || !Number.isInteger(message.baseVersion)) return;
    // Coalesce typing in the extension host. Reopen With disposes the old
    // webview, so a timer inside it can lose the final keystrokes.
    if (!pending) pending = {...message};
    pending.source = message.source;
    pending.requestId = message.requestId;
    clearTimeout(timer);
    if (!message.debounce) return flush();
    timer = setTimeout(flush, 550);
  }
  return {submit, flush};
}

// Once a webview is gone there is no canvas left to hold a conflicting
// draft. Keep it in an untitled editor without overwriting the presentation.
async function openRecovery(vscode, content) {
  try {
    const draft = await vscode.workspace.openTextDocument({content, language:'markdown'});
    await vscode.window.showTextDocument(draft, {preview:false, viewColumn:vscode.ViewColumn.Beside});
  } catch (error) {
    vscode.window.showErrorMessage('Could not open the recovery draft. ' + error.message);
  }
}

module.exports = {pendingWrites, queueWrite, saveDocument, createDesignerWriter, openRecovery};
