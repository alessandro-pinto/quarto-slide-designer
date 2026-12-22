const vscode = require('vscode');
const path = require('path');
const { spawn } = require('child_process');
const { citationOccurrences, indexBibliography } = require('./citationSupport');
const { starterDrawioSvg, managedDrawioPath, isDrawioReferenced } = require('./drawioSupport');
const chartSupport = require('./chartSupport');
const chartCrypto = require('node:crypto');
const {registerSlashCommands}=require('./composerCommands');
const {openSlideOverview}=require('./composerOverview');
const {CellEditorProvider}=require('./composerCellEditor');
const {pendingWrites, queueWrite, saveDocument, createDesignerWriter, openRecovery} = require('./documentSync');

const IMAGE_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg']);
const QSD_VERSION = require('./package.json').version;
const QSD_RUNTIME_VERSION = '4.1.3';
const previewProcesses = new Map();
let quartoOutputChannel = null;
const citationPreviewCache = new Map();
const bibliographyIndexCache = new Map();
const dotPreviewCache = new Map();

class QuartoSlideDesignerProvider {
  static viewType = 'quartoSlideDesigner.v3.editor';

  constructor(context) {
    this.context = context;
  }

  async resolveCustomTextEditor(document, webviewPanel) {
    const documentDir = vscode.Uri.joinPath(document.uri, '..');
    const projectRoot = await findProjectRoot(document.uri);
    webviewPanel.webview.options = {
      enableScripts: true,
      localResourceRoots: [
        vscode.Uri.joinPath(this.context.extensionUri, 'media'),
        documentDir,
        projectRoot
      ]
    };

    webviewPanel.webview.html = this.getHtml(webviewPanel.webview);
    const resourceBase = webviewPanel.webview.asWebviewUri(documentDir).toString();
    let citationRequestSerial = 0;
    let sourcePostSerial = 0;
    let disposed = false;
    let unresolvedDraft = null;
    const writer = createDesignerWriter(vscode, document, (response, draft) => {
      if (!disposed) {
        unresolvedDraft = response.type === 'sourceAck' || response.applied ? null : draft;
        webviewPanel.webview.postMessage(response);
      } else if (response.type !== 'sourceAck') {
        // Reopen With already destroyed the canvas. Keep an uncommitted
        // draft available if the final flush encountered a real conflict.
        vscode.window.showErrorMessage('Slide Designer could not save ' + path.basename(document.uri.fsPath)
          + '. ' + (response.reason || response.error));
        if (!response.applied) void openRecovery(vscode, draft);
      }
    });

    const postSource = async () => {
      const serial = ++sourcePostSerial;
      // Reopen With can mount this panel before the outgoing edit finishes.
      await pendingWrites(document);
      if (disposed || serial !== sourcePostSerial) return;
      const previewTheme = await readPreviewTheme(document, documentDir);
      if (disposed || serial !== sourcePostSerial) return;
      const previewCss = await readPresentationCss(document, documentDir, projectRoot, webviewPanel.webview);
      if (disposed || serial !== sourcePostSerial) return; // ignore stale asynchronous theme reads
      const currentSource = document.getText();
      webviewPanel.webview.postMessage({
        type: 'source',
        source: currentSource,
        version: document.version,
        diskSaved: !document.isDirty,
        resourceBase,
        previewTheme,
        previewCss
      });
      // Citation formatting can involve launching Quarto/Pandoc, so keep it
      // off the critical source-update path. Cached citations return quickly.
      const citationRequest = ++citationRequestSerial;
      void resolveCitationData(document, projectRoot, currentSource).then(data => {
        if (citationRequest !== citationRequestSerial) return;
        webviewPanel.webview.postMessage({type:'citationData', ...data});
      }).catch(error => {
        if (citationRequest === citationRequestSerial) webviewPanel.webview.postMessage({type:'citationData', citationMap:{}, entries:[], warnings:[String(error.message || error)], style:'', missing:[]});
      });
    };

    const viewSubscription = webviewPanel.onDidChangeViewState(() => {
      if (!webviewPanel.active) void writer.flush();
      else void postSource();
    });
    const saveSubscription = vscode.workspace.onDidSaveTextDocument((savedDocument) => {
      if (savedDocument.uri.toString() !== document.uri.toString()) return;
      webviewPanel.webview.postMessage({type:'documentSaved', source:savedDocument.getText(), version:savedDocument.version, diskSaved:!savedDocument.isDirty});
    });
    const changeSubscription = vscode.workspace.onDidChangeTextDocument((event) => {
      if (event.document.uri.toString() !== document.uri.toString()) return;
      void postSource();
    });

    const projectPattern = projectRoot.scheme === 'file'
      ? new vscode.RelativePattern(projectRoot.fsPath, '**/*.{css,scss,yml,yaml,bib,csl}')
      : null;
    const styleWatcher = projectPattern ? vscode.workspace.createFileSystemWatcher(projectPattern) : null;
    if (styleWatcher) {
      styleWatcher.onDidChange(() => void postSource());
      styleWatcher.onDidCreate(() => void postSource());
      styleWatcher.onDidDelete(() => void postSource());
    }

    // Draw.io's .drawio.svg files are ordinary local SVG images. Watch image
    // writes separately from .qmd text changes so saving a diagram updates the
    // canvas/thumbnails without reparsing or editing the user's presentation.
    const imagePattern = projectRoot.scheme === 'file'
      ? new vscode.RelativePattern(projectRoot.fsPath, '**/*.{png,jpg,jpeg,gif,webp,svg}')
      : null;
    const imageWatcher = imagePattern ? vscode.workspace.createFileSystemWatcher(imagePattern) : null;
    // Regenerate linked chart SVGs when a JSON specification is saved in VS Code.
    const chartWatcher = projectRoot.scheme === 'file'
      ? vscode.workspace.createFileSystemWatcher(new vscode.RelativePattern(documentDir.fsPath, 'charts/*.chart.json')) : null;
    const chartTimers = new Map();
    const chartUpdateFromFile = uri => {
      if (document.uri.scheme !== 'file') return;
      const relative = path.posix.join('charts', path.basename(uri.fsPath));
      if (!chartSupport.safeChartPath(relative)) return;
      clearTimeout(chartTimers.get(relative));
      chartTimers.set(relative,setTimeout(async()=>{
        chartTimers.delete(relative);
        try {
          const raw = await vscode.workspace.fs.readFile(uri);
          const spec = chartSupport.safeParse(Buffer.from(raw).toString('utf8'));
          const svg = chartSupport.svgFor(spec);
          const imgUri = vscode.Uri.joinPath(documentDir,'figures',path.basename(chartSupport.svgPathFor(relative)));
          await vscode.workspace.fs.createDirectory(vscode.Uri.joinPath(documentDir,'figures'));
          await vscode.workspace.fs.writeFile(imgUri,Buffer.from(svg,'utf8'));
        } catch(error){
          vscode.window.showWarningMessage(`Chart preview not updated (${relative}): ${error.message||error}`);
        }
      },200));
    };
    chartWatcher?.onDidChange(chartUpdateFromFile);
    chartWatcher?.onDidCreate(chartUpdateFromFile);
    const imageTimers = new Map();
    let imageRevision = 0;
    const notifyImageChanged = uri => {
      if (!IMAGE_EXTENSIONS.has(path.extname(uri.path).toLowerCase())) return;
      const key = uri.toString();
      clearTimeout(imageTimers.get(key));
      // Editors can save with an atomic rename (delete/create) or a sequence of
      // writes. Coalesce these into one refresh once the file has settled.
      imageTimers.set(key, setTimeout(() => {
        imageTimers.delete(key);
        webviewPanel.webview.postMessage({
          type: 'imageChanged',
          resourceUrl: webviewPanel.webview.asWebviewUri(uri).toString(),
          revision: ++imageRevision
        });
      }, 180));
    };
    if (imageWatcher) {
      imageWatcher.onDidChange(notifyImageChanged);
      imageWatcher.onDidCreate(notifyImageChanged);
      imageWatcher.onDidDelete(notifyImageChanged);
    }

    webviewPanel.onDidDispose(() => {
      disposed = true;
      ++citationRequestSerial;
      void writer.flush();
      if (unresolvedDraft !== null) void openRecovery(vscode, unresolvedDraft);
      viewSubscription.dispose();
      changeSubscription.dispose();
      saveSubscription.dispose();
      styleWatcher?.dispose();
      imageWatcher?.dispose();
      chartWatcher?.dispose();
      for (const timer of chartTimers.values()) clearTimeout(timer);
      for (const timer of imageTimers.values()) clearTimeout(timer);
      imageTimers.clear();
      stopPreviewProcess(document.uri.toString(), null, false);
    });

    const importExternalImage = async (imageUri) => {
      if (!imageUri) return null;
      if (document.uri.scheme !== 'file' || imageUri.scheme !== 'file') {
        vscode.window.showErrorMessage('Quarto Slide Designer image import currently requires local files.');
        return null;
      }

      const ext = path.extname(imageUri.fsPath).toLowerCase();
      if (!IMAGE_EXTENSIONS.has(ext)) {
        vscode.window.showErrorMessage('Choose a PNG, JPEG, GIF, WebP, or SVG image.');
        return null;
      }

      const docDirPath = path.dirname(document.uri.fsPath);
      let rel = path.relative(docDirPath, imageUri.fsPath);
      const alreadyInside = rel === '' || (!rel.startsWith('..' + path.sep) && rel !== '..' && !path.isAbsolute(rel));
      if (alreadyInside && rel) return rel.split(path.sep).join('/');

      const figuresDir = vscode.Uri.joinPath(documentDir, 'figures');
      await vscode.workspace.fs.createDirectory(figuresDir);
      const target = await uniqueTargetUri(figuresDir, path.basename(imageUri.fsPath));
      await vscode.workspace.fs.copy(imageUri, target, { overwrite: false });
      return `figures/${path.basename(target.fsPath)}`;
    };

    const approvedDrawioDeletions = new Map();
    const uniqueDrawioFile = async () => {
      const dir = vscode.Uri.joinPath(documentDir, 'figures');
      await vscode.workspace.fs.createDirectory(dir);
      let n = 1, uri;
      do { uri = vscode.Uri.joinPath(dir, `${n === 1 ? 'diagram' : `diagram-${n}`}.drawio.svg`); n++; } while (await uriExists(uri));
      return { uri, relative: `figures/${path.basename(uri.fsPath)}` };
    };
    const openDrawioEditor = async relative => {
      const safe = managedDrawioPath(relative);
      if (!safe) throw new Error('Only .drawio.svg files directly under figures/ may be opened through this action.');
      const fileUri = vscode.Uri.joinPath(documentDir, ...safe.split('/'));
      await vscode.workspace.fs.stat(fileUri);
      const installed = vscode.extensions.getExtension('hediet.vscode-drawio');
      if (!installed) {
        const response = await vscode.window.showWarningMessage('Install the Draw.io Integration extension to edit this drawing visually.', 'Open as text', 'View extension');
        if (response === 'View extension') await vscode.commands.executeCommand('workbench.extensions.search', '@id:hediet.vscode-drawio');
        else if (response === 'Open as text') await vscode.window.showTextDocument(fileUri, { viewColumn: vscode.ViewColumn.Beside, preview: false });
        return;
      }
      await vscode.commands.executeCommand('vscode.openWith', fileUri, 'hediet.vscode-drawio-text', vscode.ViewColumn.Beside);
    };
    const assetUsedByOtherTalk = async relative => {
      const basename = path.posix.basename(relative);
      if (isDrawioReferenced(document.getText(), basename)) return true;
      // Search other .qmd talks in the same project, including currently open
      // unsaved buffers. On uncertainty, keep the file instead of deleting it.
      const others = await vscode.workspace.findFiles(new vscode.RelativePattern(projectRoot, '**/*.qmd'), '**/{node_modules,_site,.git}/**', 300);
      if (others.length === 300) return true;
      for (const other of others) {
        if (other.toString() === document.uri.toString()) continue;
        const openDocument = vscode.workspace.textDocuments.find(d => d.uri.toString() === other.toString());
        const text = openDocument ? openDocument.getText() : Buffer.from(await vscode.workspace.fs.readFile(other)).toString('utf8');
        if (isDrawioReferenced(text, basename)) return true;
      }
      return false;
    };
    // Chart assets are always created under this presentation, never from user-supplied absolute paths.
    const chartAssetUri = relative => {
      const safe = chartSupport.safeChartPath(relative);
      if (!safe) throw new Error('Invalid chart source path; expected charts/name.chart.json.');
      return vscode.Uri.joinPath(documentDir,'charts',path.basename(safe));
    };
    const chartHash = raw => chartCrypto.createHash('sha256').update(raw).digest('hex');
    const uniqueChartStem = async () => {
      for (let n=1;n<10000;n++) {
        const stem=`chart-${n}`;
        const spec=vscode.Uri.joinPath(documentDir,'charts',`${stem}.chart.json`);
        const svg=vscode.Uri.joinPath(documentDir,'figures',`${stem}.svg`);
        if (!await uriExists(spec) && !await uriExists(svg)) return stem;
      }
      throw new Error('Could not allocate a chart filename.');
    };
    const createChartAsset = async chartType => {
      if(document.uri.scheme!=='file') throw new Error('Charts require a local Quarto presentation.');
      const spec=chartSupport.makeExample(chartType);
      const raw=JSON.stringify(spec,null,2)+'\n';
      const svg=chartSupport.svgFor(spec);
      const stem=await uniqueChartStem();
      await vscode.workspace.fs.createDirectory(vscode.Uri.joinPath(documentDir,'charts'));
      await vscode.workspace.fs.createDirectory(vscode.Uri.joinPath(documentDir,'figures'));
      const specUri=vscode.Uri.joinPath(documentDir,'charts',`${stem}.chart.json`);
      const svgUri=vscode.Uri.joinPath(documentDir,'figures',`${stem}.svg`);
      await vscode.workspace.fs.writeFile(specUri,Buffer.from(raw));
      await vscode.workspace.fs.writeFile(svgUri,Buffer.from(svg));
      return {path:`figures/${stem}.svg`,specPath:`charts/${stem}.chart.json`,sha256:chartHash(raw)};
    };
    webviewPanel.webview.onDidReceiveMessage(async (message) => {
      switch (message.type) {
        case 'createChart': {
          try {
            if(!chartSupport.TYPES.includes(message.chartType))throw new Error('Unsupported chart type.');
            const asset=await createChartAsset(message.chartType);
            webviewPanel.webview.postMessage({type:'chartCreated',...asset});
          }catch(error){webviewPanel.webview.postMessage({type:'showError',message:`Chart creation failed: ${error.message||error}`});}
          break;
        }
        case 'loadChart': {
          try {
            const uri=chartAssetUri(message.specPath);
            const raw=Buffer.from(await vscode.workspace.fs.readFile(uri)).toString('utf8');
            const spec=chartSupport.safeParse(raw);
            webviewPanel.webview.postMessage({type:'chartLoaded',specPath:message.specPath,spec,sha256:chartHash(raw)});
          }catch(error){webviewPanel.webview.postMessage({type:'showError',message:`Cannot read chart: ${error.message||error}`});}
          break;
        }
        case 'saveChart': {
          try {
            if(!chartSupport.safeChartPath(message.specPath))throw new Error('Invalid chart path.');
            const uri=chartAssetUri(message.specPath);
            const before=Buffer.from(await vscode.workspace.fs.readFile(uri)).toString('utf8');
            if(chartHash(before)!==message.expectedSha256)throw new Error('Chart was modified outside this editor. Reopen the chart rather than overwriting those changes.');
            const spec=chartSupport.validate(message.spec);
            const svg=chartSupport.svgFor(spec);
            const raw=JSON.stringify(spec,null,2)+'\n';
            const imgUri=vscode.Uri.joinPath(documentDir,'figures',path.basename(chartSupport.svgPathFor(message.specPath)));
            const check=Buffer.from(await vscode.workspace.fs.readFile(uri)).toString('utf8');
            if(chartHash(check)!==message.expectedSha256)throw new Error('Chart changed while saving. No changes were written.');
            await vscode.workspace.fs.writeFile(uri,Buffer.from(raw,'utf8'));
            await vscode.workspace.fs.writeFile(imgUri,Buffer.from(svg,'utf8'));
            webviewPanel.webview.postMessage({type:'chartSaved',specPath:message.specPath,sha256:chartHash(raw)});
          }catch(error){webviewPanel.webview.postMessage({type:'showError',message:`Chart save failed: ${error.message||error}`});}
          break;
        }
        case 'createScientificLayout': {
          try {
            const types={chart_metrics:['line'],metric_columns:['bar','bar'],outcomes_evidence:['stacked_bar']};
            if(!types[message.layout])throw new Error('Unsupported scientific layout.');
            const assets=[];
            for(const type of types[message.layout])assets.push(await createChartAsset(type));
            webviewPanel.webview.postMessage({type:'scientificLayoutCreated',layout:message.layout,assets});
          }catch(error){webviewPanel.webview.postMessage({type:'showError',message:`Cannot create layout: ${error.message||error}`});}
          break;
        }
        case 'createDrawio': {
          try {
            if (document.uri.scheme !== 'file') throw new Error('Draw.io objects require a local .qmd presentation.');
            const { uri, relative } = await uniqueDrawioFile();
            await vscode.workspace.fs.writeFile(uri, Buffer.from(starterDrawioSvg(), 'utf8'));
            webviewPanel.webview.postMessage({type:'drawioCreated', path:relative});
            // Open beside the slide editor; do not interfere with its selection.
            await openDrawioEditor(relative);
          } catch (error) {
            webviewPanel.webview.postMessage({type:'showError',message:`Cannot create Draw.io diagram: ${error.message || error}`});
          }
          break;
        }
        case 'openDrawio': {
          try { await openDrawioEditor(message.path); }
          catch (error) { vscode.window.showErrorMessage(`Cannot open Draw.io diagram: ${error.message || error}`); }
          break;
        }
        case 'requestDeleteDrawio': {
          const targets = Array.isArray(message.targets) ? message.targets : [];
          const managed = targets.filter(t => t && t.managed === true && managedDrawioPath(t.path));
          const choices = managed.length
            ? ['Remove object and move unused drawing to Trash', 'Remove object only', 'Cancel']
            : ['Remove object only', 'Cancel'];
          const decision = await vscode.window.showWarningMessage(
            managed.length
              ? `Delete ${targets.length} selected object(s)? ${managed.length} Slide Designer drawing(s) can be moved to Trash after the slide is saved, but shared drawings will be kept.`
              : `Remove ${targets.length} selected object(s)? Linked files will be kept.`,
            { modal: true }, ...choices
          );
          const mode = decision === choices[0] && managed.length ? 'trash' : decision === 'Remove object only' ? 'keep' : 'cancel';
          if (mode === 'trash' && Number.isSafeInteger(message.requestId)) {
            // Only paths explicitly approved in this modal may be removed later.
            approvedDrawioDeletions.set(message.requestId, [...new Set(managed.map(t => t.path))]);
          }
          webviewPanel.webview.postMessage({type:'drawioDeleteDecision', requestId:message.requestId, mode});
          break;
        }
        case 'finalizeDrawioDelete': {
          const approvedPaths = approvedDrawioDeletions.get(message.requestId);
          approvedDrawioDeletions.delete(message.requestId);
          if (!approvedPaths?.length) break;
          try {
            // Never discard an image while a stale, dirty, or conflicting
            // Markdown document could still refer to it.
            if (message.baseVersion !== document.version || document.getText() !== message.source) throw new Error('Slide source changed; drawing was kept.');
            if (!await document.save()) throw new Error('Could not save the slide source; drawing was kept.');
            for (const rawPath of approvedPaths) {
              const relative = managedDrawioPath(rawPath);
              if (!relative) continue;
              if (await assetUsedByOtherTalk(relative)) {
                vscode.window.showInformationMessage(`Kept ${relative}: it is referenced elsewhere.`);
                continue;
              }
              const uri = vscode.Uri.joinPath(documentDir, ...relative.split('/'));
              const openDiagram = vscode.workspace.textDocuments.find(d => d.uri.toString() === uri.toString());
              if (openDiagram?.isDirty) {
                vscode.window.showWarningMessage(`Kept ${relative}: save or discard unsaved Draw.io edits before removing its file.`);
                continue;
              }
              try {
                await vscode.workspace.fs.delete(uri, {useTrash:true});
                vscode.window.showInformationMessage(`Moved ${relative} to Trash.`);
              } catch (error) {
                vscode.window.showWarningMessage(`Could not move ${relative} to Trash: ${error.message || error}`);
              }
            }
          } catch(error) {
            vscode.window.showWarningMessage(error.message || String(error));
          }
          break;
        }
        case 'ready': {
          void postSource();
          const installed = await runtimeInstalled(document);
          if (disposed) return;
          webviewPanel.webview.postMessage({ type: 'runtimeStatus', installed, version: QSD_RUNTIME_VERSION });
          webviewPanel.webview.postMessage({ type: 'previewStatus', running: previewProcesses.has(document.uri.toString()) });
          break;

        }
        case 'keepDraft':
          if (typeof message.source === 'string') unresolvedDraft = message.source;
          break;
        case 'updateSource':
          unresolvedDraft = null;
          await writer.submit(message);
          break;
        case 'flushSource':
          await writer.flush();
          break;

        case 'resolveDesignerConflict': {
          if (typeof message.draft !== 'string' || !message.draft.trim()) break;
          const choice=await vscode.window.showWarningMessage(
            'Designer and another editor modified overlapping source. Preserve the Designer draft in a separate file and reload the latest .qmd?',
            {modal:true},'Save recovery and reload','Discard Designer draft and reload'
          );
          if (!choice) break;
          try {
            let recoveryPath='';
            if (choice==='Save recovery and reload') {
              const name=path.basename(document.uri.fsPath,path.extname(document.uri.fsPath));
              const target=await uniqueTargetUri(documentDir,`${name}-designer-recovery.qmd`);
              await vscode.workspace.fs.writeFile(target,Buffer.from(message.draft,'utf8'));
              const verified=Buffer.from(await vscode.workspace.fs.readFile(target)).toString('utf8');
              if (verified!==message.draft)throw new Error('Recovery draft could not be verified.');
              recoveryPath=target.fsPath;
            }
            unresolvedDraft = null;
            webviewPanel.webview.postMessage({type:'sourceReload',source:document.getText(),
              version:document.version,diskSaved:!document.isDirty,recoveryPath});
          }catch(error){
            vscode.window.showErrorMessage('Conflict recovery failed: '+String(error.message||error));
          }
          break;
        }
        case 'saveCurrentDocument': {
          try {
            void writer.flush();
            const result = await queueWrite(document, () => saveDocument(vscode, document));
            if (!disposed) webviewPanel.webview.postMessage({type:'documentSaved',...result,explicit:true});
          } catch(err) {
            if (!disposed) webviewPanel.webview.postMessage({type:'documentSaveFailed',error:String(err.message||err)});
          }
          break;
        }
        case 'saveDraftAs': {
          try {
            if (typeof message.source !== 'string' || !message.source.trim()) throw new Error('No draft source received.');
            const current = path.basename(document.uri.fsPath, path.extname(document.uri.fsPath));
            const suggested = vscode.Uri.joinPath(documentDir, `${current}-recovered.qmd`);
            const target = await vscode.window.showSaveDialog({
              defaultUri: suggested, saveLabel:'Save recovered Slide Designer draft',
              filters:{ 'Quarto Markdown':['qmd'] }
            });
            if (!target) { webviewPanel.webview.postMessage({type:'draftSaveCancelled'}); break; }
            if (target.toString() === document.uri.toString()) throw new Error('Choose a different filename to protect the original presentation.');
            await vscode.workspace.fs.writeFile(target, Buffer.from(message.source,'utf8'));
            const verify = Buffer.from(await vscode.workspace.fs.readFile(target)).toString('utf8');
            if (verify !== message.source) throw new Error('Recovery file did not verify correctly.');
            if (unresolvedDraft === message.source) unresolvedDraft = null;
            webviewPanel.webview.postMessage({type:'draftSaved',path:target.fsPath});
            vscode.window.showInformationMessage(`Recovered presentation saved to ${target.fsPath}.`);
          } catch(err) {
            webviewPanel.webview.postMessage({type:'draftSaveFailed',error:String(err.message || err)});
            vscode.window.showErrorMessage(`Could not save recovery draft: ${err.message || err}`);
          }
          break;
        }
        case 'copySlideClipboard': {
          try {
            const transfer = { format: 'qsd-slide-v1', sourcePath: document.uri.fsPath, slide: message.slide };
            await vscode.env.clipboard.writeText('QSD_SLIDE_V1:' + JSON.stringify(transfer));
            webviewPanel.webview.postMessage({type:'showInfo', message:'Slide copied. Open the destination presentation and paste with Cmd/Ctrl+V.'});
          } catch (err) { vscode.window.showErrorMessage(`Copy slide: ${err.message || err}`); }
          break;
        }
        case 'pasteSlideClipboard': {
          try {
            const text = await vscode.env.clipboard.readText();
            if (!text.startsWith('QSD_SLIDE_V1:')) {
              webviewPanel.webview.postMessage({type:'showError',message:'Clipboard does not contain a Slide Designer slide. Select the slide thumbnail and copy it first.'});
              break;
            }
            const transfer = JSON.parse(text.slice('QSD_SLIDE_V1:'.length));
            if (transfer.format !== 'qsd-slide-v1' || !transfer.slide || !Array.isArray(transfer.slide.objects)) throw new Error('Invalid copied slide');
            webviewPanel.webview.postMessage({type:'pasteSlideData', ...transfer});
          } catch (err) { vscode.window.showErrorMessage(`Paste slide: ${err.message || err}`); }
          break;
        }
        case 'importSlide': {
          try {
            if (document.uri.scheme !== 'file') throw new Error('Slide import requires a local QMD file.');
            const files = await vscode.window.showOpenDialog({ canSelectMany: false, filters: { 'Quarto Markdown': ['qmd'] }, openLabel: 'Select source presentation' });
            if (!files?.length) break;
            const sourceUri = files[0];
            if (sourceUri.scheme !== 'file') throw new Error('Local source presentation required.');
            const sourceText = Buffer.from(await vscode.workspace.fs.readFile(sourceUri)).toString('utf8');
            const thumbnails = {};
            // Small local assets may be embedded in picker previews. Large files
            // stay as placeholders to avoid flooding the webview message channel.
            const sourceDir = path.dirname(sourceUri.fsPath);
            const candidates = [...new Set([...sourceText.matchAll(/!\[[^\]]*\]\(([^)]+)\)/g)].map(m => m[1].trim().replace(/^['"]|['"]$/g,'')))].slice(0,60);
            for (const rel of candidates) {
              if (/^(?:[a-z]+:|\/|\\|#)/i.test(rel)) continue;
              const clean = rel.split(/[?#]/)[0];
              const full = path.resolve(sourceDir, clean);
              if (!full.startsWith(sourceDir + path.sep)) continue;
              const ext = path.extname(full).toLowerCase();
              if (!IMAGE_EXTENSIONS.has(ext)) continue;
              const info = await vscode.workspace.fs.stat(vscode.Uri.file(full)).catch(() => null);
              if (!info || !(info.type & vscode.FileType.File) || info.size > 512 * 1024) continue;
              const mime = ({'.jpg':'image/jpeg','.jpeg':'image/jpeg','.png':'image/png','.gif':'image/gif','.webp':'image/webp','.svg':'image/svg+xml'})[ext];
              thumbnails[rel] = `data:${mime};base64,${Buffer.from(await vscode.workspace.fs.readFile(vscode.Uri.file(full))).toString('base64')}`;
            }
            webviewPanel.webview.postMessage({ type: 'importSource', source: sourceText, sourcePath: sourceUri.fsPath, thumbnails });
          } catch (err) { vscode.window.showErrorMessage(`Slide import: ${err.message || err}`); }
          break;
        }
        case 'importSlideAssets': {
          try {
            if (document.uri.scheme !== 'file' || typeof message.sourcePath !== 'string') throw new Error('Local files required.');
            const sourcePath = path.resolve(message.sourcePath);
            if (path.extname(sourcePath).toLowerCase() !== '.qmd') throw new Error('Source must be a local .qmd presentation.');
            const sourceDir = path.dirname(sourcePath);
            const destDir = path.dirname(document.uri.fsPath);
            const mappings = {};
            const importedCharts = (Array.isArray(message.slide?.objects)?message.slide.objects:[])
              .filter(o=>o?.type==='chart' && chartSupport.safeChartPath(o.chartSpec) && typeof o.content==='string');
            for (const raw of [...new Set(Array.isArray(message.paths) ? message.paths : [])].slice(0, 100)) {
              const linkedChart=importedCharts.find(o=>o.content===raw);
              if(linkedChart) {
                const relative=chartSupport.safeChartPath(linkedChart.chartSpec);
                const chartSource=path.resolve(sourceDir,relative);
                if(!chartSource.startsWith(sourceDir+path.sep))throw new Error('Imported chart points outside the source talk.');
                const rawChart=Buffer.from(await vscode.workspace.fs.readFile(vscode.Uri.file(chartSource))).toString('utf8');
                const spec=chartSupport.safeParse(rawChart);
                const svgText=chartSupport.svgFor(spec);
                const stem=await uniqueChartStem();
                await vscode.workspace.fs.createDirectory(vscode.Uri.joinPath(documentDir,'charts'));
                await vscode.workspace.fs.createDirectory(vscode.Uri.joinPath(documentDir,'figures'));
                const toSpec=vscode.Uri.joinPath(documentDir,'charts',`${stem}.chart.json`);
                const toSvg=vscode.Uri.joinPath(documentDir,'figures',`${stem}.svg`);
                await vscode.workspace.fs.writeFile(toSpec,Buffer.from(JSON.stringify(spec,null,2)+'\n'));
                await vscode.workspace.fs.writeFile(toSvg,Buffer.from(svgText));
                mappings[raw]=`figures/${stem}.svg`;
                mappings[linkedChart.chartSpec]=`charts/${stem}.chart.json`;
                continue;
              }
              if (typeof raw !== 'string' || !raw || /^(?:[a-z]+:|\/|\\|#)/i.test(raw)) continue;
              const decoded = decodeURIComponent(raw.split(/[?#]/)[0]);
              const absolute = path.resolve(sourceDir, decoded);
              if (!absolute.startsWith(sourceDir + path.sep)) continue;
              const stat = await vscode.workspace.fs.stat(vscode.Uri.file(absolute)).catch(() => null);
              if (!stat || !(stat.type & vscode.FileType.File) || stat.size > 30 * 1024 * 1024) continue;
              const figures = vscode.Uri.file(path.join(destDir, 'figures'));
              await vscode.workspace.fs.createDirectory(figures);
              const target = await uniqueTargetUri(figures, path.basename(absolute));
              await vscode.workspace.fs.copy(vscode.Uri.file(absolute), target, {overwrite:false});
              mappings[raw] = `figures/${path.basename(target.fsPath)}`;
            }
            webviewPanel.webview.postMessage({ type: 'importAssetsDone', mappings, slide: message.slide });
          } catch (err) { webviewPanel.webview.postMessage({ type: 'importAssetsError', error: String(err.message || err) }); }
          break;
        }
        case 'pickImage': {
          const chosen = await vscode.window.showOpenDialog({
            canSelectMany: false,
            canSelectFiles: true,
            canSelectFolders: false,
            openLabel: 'Insert Image',
            filters: { Images: ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg'] }
          });
          if (!chosen?.length) return;
          try {
            const relativePath = await importExternalImage(chosen[0]);
            if (relativePath) {
              webviewPanel.webview.postMessage({
                type: 'imageImported',
                path: relativePath,
                x: Number.isFinite(message.x) ? message.x : null,
                y: Number.isFinite(message.y) ? message.y : null,
                mode: message.mode || 'add',
                objectId: message.objectId || null
              });
            }
          } catch (err) {
            vscode.window.showErrorMessage(`Could not import image: ${err.message || err}`);
          }
          break;
        }

        case 'importDroppedImage': {
          try {
            if (typeof message.name !== 'string' || typeof message.dataBase64 !== 'string') return;
            const ext = path.extname(message.name).toLowerCase();
            if (!IMAGE_EXTENSIONS.has(ext)) {
              vscode.window.showErrorMessage('Dropped file is not a supported image.');
              return;
            }
            const bytes = Buffer.from(message.dataBase64, 'base64');
            if (bytes.length > 30 * 1024 * 1024) {
              vscode.window.showErrorMessage('Dropped image is larger than the 30 MB V3.9.2 import limit.');
              return;
            }
            const figuresDir = vscode.Uri.joinPath(documentDir, 'figures');
            await vscode.workspace.fs.createDirectory(figuresDir);
            const target = await uniqueTargetUri(figuresDir, path.basename(message.name));
            await vscode.workspace.fs.writeFile(target, bytes);
            webviewPanel.webview.postMessage({
              type: 'imageImported',
              path: `figures/${path.basename(target.fsPath)}`,
              x: Number.isFinite(message.x) ? message.x : null,
              y: Number.isFinite(message.y) ? message.y : null
            });
          } catch (err) {
            vscode.window.showErrorMessage(`Could not import dropped image: ${err.message || err}`);
          }
          break;
        }

        case 'importDroppedUris': {
          try {
            const uris = parseUriList(message.uriList);
            const imageUri = uris.find(uri => uri.scheme === 'file' && IMAGE_EXTENSIONS.has(path.extname(uri.fsPath).toLowerCase()));
            if (!imageUri) {
              vscode.window.showInformationMessage('No supported image was found in the VS Code Explorer drop. Hold Shift while dropping from Explorer.');
              return;
            }
            const relativePath = await importExternalImage(imageUri);
            if (relativePath) {
              webviewPanel.webview.postMessage({
                type: 'imageImported',
                path: relativePath,
                x: Number.isFinite(message.x) ? message.x : null,
                y: Number.isFinite(message.y) ? message.y : null
              });
            }
          } catch (err) {
            vscode.window.showErrorMessage(`Could not import Explorer image: ${err.message || err}`);
          }
          break;
        }

        case 'installRuntime': {
          try {
            const result = await installOrUpdateRuntime(document, this.context);
            webviewPanel.webview.postMessage({ type: 'runtimeStatus', installed: true, version: QSD_RUNTIME_VERSION });
            vscode.window.showInformationMessage(result);
          } catch (err) {
            vscode.window.showErrorMessage(`Could not install QSD runtime: ${err.message || err}`);
          }
          break;
        }

        case 'togglePreview':
          try {
            await toggleQuartoPreview(document, webviewPanel.webview);
          } catch (err) {
            webviewPanel.webview.postMessage({ type: 'previewStatus', running: false });
            vscode.window.showErrorMessage(`Could not toggle Quarto preview: ${err.message || err}`);
          }
          break;

        case 'renderTalk':
          try {
            await renderQuartoTalk(document, webviewPanel.webview);
          } catch (err) {
            webviewPanel.webview.postMessage({ type: 'renderStatus', running: false, success: false });
            vscode.window.showErrorMessage(`Could not render Quarto talk: ${err.message || err}`);
          }
          break;

        case 'renderDotPreview': {
          const key = String(message.key || '');
          const dotSource = String(message.source || '');
          if (!key || !dotSource.trim()) return;
          try {
            const cacheKey = `${projectRoot.fsPath}|${dotSource}`;
            let svgBase64 = dotPreviewCache.get(cacheKey);
            if (!svgBase64) {
              const svg = await renderDotSvg(dotSource, projectRoot.fsPath);
              svgBase64 = Buffer.from(svg, 'utf8').toString('base64');
              dotPreviewCache.set(cacheKey, svgBase64);
            }
            webviewPanel.webview.postMessage({ type: 'dotPreview', key, svgBase64 });
          } catch (err) {
            webviewPanel.webview.postMessage({ type: 'dotPreview', key, error: String(err?.message || err || 'DOT preview unavailable') });
          }
          break;
        }

        case 'openTextEditor': {
          const editor = await vscode.window.showTextDocument(document, {
            viewColumn: vscode.ViewColumn.Beside,
            preserveFocus: false,
            preview: false
          });
          const slideIndex = Number.isFinite(message.slideIndex) ? Math.max(0, Math.floor(message.slideIndex)) : 0;
          const offset = findSlideHeadingOffset(document.getText(), slideIndex);
          const position = document.positionAt(offset);
          editor.selection = new vscode.Selection(position, position);
          editor.revealRange(new vscode.Range(position, position), vscode.TextEditorRevealType.InCenterIfOutsideViewport);
          break;
        }

        case 'showInfo':
          vscode.window.showInformationMessage(String(message.message || 'Quarto Slide Designer'));
          break;

        case 'showError':
          vscode.window.showErrorMessage(String(message.message || 'Quarto Slide Designer error'));
          break;
      }
    });
  }

  getHtml(webview) {
    const cssUri = webview.asWebviewUri(vscode.Uri.joinPath(this.context.extensionUri, 'media', 'designer.css'));
    const jsUri = webview.asWebviewUri(vscode.Uri.joinPath(this.context.extensionUri, 'media', 'designer.js'));
    const mathjaxUri = webview.asWebviewUri(vscode.Uri.joinPath(this.context.extensionUri, 'media', 'mathjax', 'tex-svg-full.js'));
    const nonce = getNonce();

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src ${webview.cspSource} data:; style-src ${webview.cspSource} 'unsafe-inline'; script-src 'nonce-${nonce}';">
  <link rel="stylesheet" href="${cssUri}">
  <style id="themeFallbackStyle"></style>
  <style id="presentationStyle"></style>
  <title>Quarto Slide Designer</title>
</head>
<body>
  <div id="app">
    <header class="toolbar">
      <div class="brand"><span class="brand-mark" aria-hidden="true">▦</span><span class="brand-copy">Slide Designer <small>V${QSD_VERSION}</small></span></div>
      <div class="toolbar-group">
        <button id="addSlideBtn" class="qsd-primary-action" title="Add ordinary ## slide">＋ New Slide</button>
        <button id="addSectionBtn" title="Add Quarto # section slide">＋ Section</button>
      </div>
      <div class="toolbar-divider"></div>
      <div class="toolbar-group authoring-actions">
        <button id="previewBtn" title="Start Quarto live preview">Live Preview</button>
        <button id="renderBtn" title="Render once. Any QSD Live Preview watcher is stopped first.">Render Once</button>
      </div>
      <div class="toolbar-spacer"></div>
      <div class="pane-controls" title="Show or hide editor side panes">
        <button id="leftPaneToggle" class="active" aria-pressed="true" title="Hide slide navigator">Slides</button>
        <button id="rightPaneToggle" class="active" aria-pressed="true" title="Hide properties pane">Right Pane</button>
      </div>
      <div class="toolbar-divider"></div>
      <div class="zoom-controls" title="Zoom only the slide canvas">
        <button id="zoomOutBtn" title="Zoom out">−</button>
        <button id="zoomFitBtn" title="Fit slide to editor">Fit</button>
        <span id="zoomLabel" class="zoom-label">Fit</span>
        <button id="zoomInBtn" title="Zoom in">+</button>
      </div>
      <div class="toolbar-divider"></div>
      <label class="toggle"><input id="gridToggle" type="checkbox" checked> Draft grid</label>
      <label class="toggle"><input id="snapToggle" type="checkbox" checked> Snap 20px</label>
      <button id="runtimeBtn" title="Set up or update the QSD support files in this presentation">Setup</button>
      <button id="saveNowBtn" class="qsd-save-action" title="Save the current design to the .qmd file (Cmd/Ctrl+S)">Save Now</button>
      <button id="saveDraftAsBtn" title="Emergency recovery: save the current design to a separate .qmd file">Save Draft As…</button>
      <button id="resolveConflictBtn" disabled title="Save a recovery draft and reopen the latest .qmd source">Resolve Conflict…</button>
      <button id="sourceBtn" title="Open native Quarto Markdown source">⌘ Source</button>
    </header>

    <main id="layoutRoot" class="layout">
      <aside id="slidesPane" class="slides-pane">
        <div class="left-tabs" role="tablist" aria-label="Presentation navigator">
          <button id="slidesTabBtn" class="active" role="tab" aria-selected="true">Slides</button>
          <button id="todosTabBtn" role="tab" aria-selected="false">TODOs <span id="todoCountBadge" class="tab-count">0</span></button>
        </div>
        <div id="slidesTabContent" class="left-tab-content">
          <div class="slide-action-bar" aria-label="Navigator actions">
            <button id="moveSlideUpBtn" title="Move selected slide or section up">↑</button>
            <button id="moveSlideDownBtn" title="Move selected slide or section down">↓</button>
            <button id="duplicateSlideBtn" title="Duplicate selected slide">Duplicate</button>
            <button id="importSlideBtn" title="Import slides from another Quarto presentation">↧ Import Slides</button>
            <button id="visibilityBtn" title="Cycle visible, hidden, uncounted">Visible</button>
            <button id="deleteSlideBtn" title="Delete selected slide">Delete</button>
          </div>
          <div id="slideList" class="slide-list"></div>
        </div>
        <div id="todosTabContent" class="left-tab-content hidden">
          <div id="todoSummary" class="todo-summary">No slide TODOs.</div>
          <div id="todoList" class="todo-list"></div>
        </div>
      </aside>
      <div id="leftPaneSplitter" class="pane-splitter left-splitter" role="separator" aria-label="Resize slide navigator" aria-orientation="vertical" aria-valuemin="195" aria-valuemax="1600" tabindex="0" title="Drag to resize navigator up to half the workspace; double-click to reset"></div>

      <section class="stage-pane">
        <div class="stage-heading">
          <div class="stage-heading-title"><span class="stage-eyebrow">EDITING</span><strong id="stageSlideLabel">Slide</strong><span id="stageSlideMeta">Slide 1</span></div>
          <button id="editStageContentBtn" class="hidden" title="Legacy editor shortcut (replaced by the Properties content editor)">✎ Edit content</button>
        </div>
        <div id="stageViewport" class="stage-viewport">
          <div id="stageSizer" class="stage-sizer">
            <section id="slideCanvas" class="slide-canvas reveal draft-grid" title="Drop an image file here to insert it">
              <div class="center-guides"></div>
              <div id="slideTitle" class="slide-title"></div>
              <div id="flowLayer" class="flow-layer" title="Double-click to edit normal slide content"></div>
              <div id="objectsLayer" class="objects-layer"></div>
              <div id="selectionMarquee" class="selection-marquee" hidden></div>
              <div id="commentBadge" class="comment-badge" hidden title="This slide has a QSD comment">COMMENT</div>
              <div id="dropOverlay" class="drop-overlay" hidden>Drop image to insert</div>
              <div id="preservedBadge" class="unsupported-badge" hidden></div>
            </section>
          </div>
        </div>
        <div id="contentEditorPane" class="content-editor-pane hidden" role="dialog" aria-modal="false" aria-labelledby="contentEditorTitle">
          <div class="content-editor-header">
            <div><strong>Content</strong><span id="contentEditorTitle">Slide body</span></div>
            <button id="closeContentEditorBtn" title="Close content editor">×</button>
          </div>
          <textarea id="contentEditorTextarea" spellcheck="false" placeholder="Select a text-bearing object or slide body to edit Markdown."></textarea>
          <div id="contentEditorHint" class="content-editor-hint">Markdown is written directly to the QMD source and previewed live on the slide.</div>
        </div>
      </section>

      <div id="rightPaneSplitter" class="pane-splitter right-splitter" role="separator" aria-label="Resize properties pane" aria-orientation="vertical" aria-valuemin="240" aria-valuemax="560" tabindex="0" title="Drag to resize properties; double-click to reset"></div>
      <aside id="propertiesPane" class="properties-pane">
        <div class="property-tabs" role="tablist" aria-label="Right pane mode">
          <button id="propertiesTabBtn" class="active" role="tab" aria-selected="true">Properties</button>
          <button id="drawTabBtn" role="tab" aria-selected="false">Draw</button>
          <button id="notesTabBtn" role="tab" aria-selected="false">Notes</button>
        </div>

        <div id="propertiesTabContent" class="tab-content">
        <section id="slidePropertiesSection" class="slide-properties-section" aria-label="Slide properties">
          <div class="properties-section-heading">Slide properties</div>
        <div class="field">
          <label for="slideTypeInput">Heading type</label>
          <select id="slideTypeInput">
            <option value="2">Slide (##)</option>
            <option value="1">Section (#)</option>
          </select>
        </div>

        <div class="field">
          <label id="slideTitleLabel" for="slideTitleInput">Slide title</label>
          <input id="slideTitleInput" type="text">
        </div>

        <div class="field comment-field">
          <label for="slideCommentInput">Slide comment / TODO (not rendered)</label>
          <textarea id="slideCommentInput" rows="3" placeholder="e.g. Replace this figure; tighten argument"></textarea>
        </div>

        </section>

        <div id="normalProperties" class="normal-properties">
          <div class="property-separator"></div>
          <div class="object-type-row"><span>Editing</span><strong>Normal slide content</strong></div>
          <div class="quick-insert">
            <button id="insertColumnsBtn" title="Append a standard two-column Quarto block">2 Columns</button>
            <button id="insertBulletBtn" title="Append a bullet list">Bullets</button>
            <button id="insertTableFlowBtn" title="Append a native Markdown table">Table</button>
            <button id="insertEquationFlowBtn" title="Append a display equation">Equation</button>
            <button id="insertCodeFlowBtn" title="Append a code block">Code</button>
            <button id="insertCitationFlowBtn" title="Search your bibliography and insert a citation">Cite…</button>
          </div>
          <div class="two-field-grid">
            <label>Body font<select id="bodyFontSizeModeInput"><option value="inherit">Inherit / Default</option><option value="custom">Custom</option></select></label>
            <label>Size (px)<input id="bodyFontSizeInput" type="number" min="8" max="96" step="1" value="30"></label>
          </div>
          <button id="editNormalContentBtn" class="edit-content-btn hidden">Edit slide content…</button>
          <label for="normalContentInput" class="properties-section-heading content-heading">Slide Markdown content</label>
          <textarea id="normalContentInput" class="inline-markdown-editor" rows="12" wrap="soft" spellcheck="false" aria-label="Slide Markdown content"></textarea>
          <p class="hint">Editable Quarto Markdown directly beneath the slide heading. Right-click selected text to change its color.</p>
        </div>

        <div id="multiProperties" class="multi-properties hidden">
          <div class="property-separator"></div>
          <div class="object-type-row"><span>Selected</span><strong id="multiSelectionCount">2 objects</strong></div>
          <p class="hint">Shift-click objects to add/remove them from the selection. Drag any selected object to move the selection together.</p>
          <div class="alignment-grid">
            <button id="alignLeftBtn" title="Align left edges">Left</button>
            <button id="alignCenterBtn" title="Align horizontal centers">Center</button>
            <button id="alignRightBtn" title="Align right edges">Right</button>
            <button id="alignTopBtn" title="Align top edges">Top</button>
            <button id="alignMiddleBtn" title="Align vertical centers">Middle</button>
            <button id="alignBottomBtn" title="Align bottom edges">Bottom</button>
            <button id="distributeHBtn" title="Distribute horizontally">Distribute H</button>
            <button id="distributeVBtn" title="Distribute vertically">Distribute V</button>
          </div>
          <div class="property-separator"></div>
          <div class="draw-section-title">Common properties</div>
          <label class="toggle block-toggle"><input id="multiFragmentInput" type="checkbox"> Reveal as fragment</label>
          <div class="two-field-grid">
            <label>Fragment order<input id="multiFragmentIndexInput" type="number" min="0" step="1" placeholder="—"></label>
            <label>Effect<select id="multiFragmentEffectInput">
              <option value="__mixed__" disabled>Mixed</option>
              <option value="">Fade in</option>
              <option value="fade-up">Fade up</option><option value="fade-down">Fade down</option>
              <option value="fade-left">Fade left</option><option value="fade-right">Fade right</option>
              <option value="fade-out">Fade out</option><option value="fade-in-then-out">Fade in then out</option><option value="fade-in-then-semi-out">Fade in then semi-out</option><option value="grow">Grow</option><option value="shrink">Shrink</option>
              <option value="semi-fade-out">Semi fade out</option><option value="strike">Strike</option>
              <option value="highlight-red">Highlight red</option><option value="highlight-green">Highlight green</option><option value="highlight-blue">Highlight blue</option>
            </select></label>
          </div>
          <div class="two-field-grid">
            <label>Opacity (%)<input id="multiOpacityInput" type="number" min="0" max="100" step="5" placeholder="—"></label>
            <label id="multiFontSizeField">Font size (px)<input id="multiFontSizeInput" type="number" min="8" max="80" step="1" placeholder="—"></label>
          </div>
          <div class="fragment-sequence-row">
            <input id="multiSequenceStartInput" type="number" min="0" step="1" value="1" title="First fragment index">
            <button id="multiSequenceBtn" title="Assign consecutive fragment indices in slide/source object order">Sequence fragments</button>
          </div>
          <div class="object-actions">
            <button id="duplicateSelectionBtn">Duplicate</button>
            <button id="deleteSelectionBtn">Delete</button>
          </div>
        </div>

        <div id="objectProperties" class="object-properties hidden">
          <div class="property-separator"></div>
          <div class="object-type-row">
            <span>Selected</span><strong id="selectedType">—</strong>
          </div>

          <div class="geometry-grid">
            <label><span id="xLabel">X</span><input id="xInput" type="number" step="1"></label>
            <label><span id="yLabel">Y</span><input id="yInput" type="number" step="1"></label>
            <label><span id="wLabel">W</span><input id="wInput" type="number" step="1"></label>
            <label><span id="hLabel">H</span><input id="hInput" type="number" step="1"></label>
          </div>

          <div id="fontSizeField" class="field">
            <label for="fontSizeInput">Font size (px)</label>
            <input id="fontSizeInput" type="number" min="8" max="80" step="1">
          </div>

          <label id="fitTextField" class="toggle block-toggle"><input id="fitTextInput" type="checkbox"> Shrink text to fit</label>

          <div id="opacityField" class="field">
            <label for="opacityInput">Opacity (%)</label>
            <input id="opacityInput" type="number" min="0" max="100" step="5" value="100">
          </div>

          <div id="languageField" class="field hidden">
            <label for="languageInput">Code language</label>
            <input id="languageInput" type="text" placeholder="python">
          </div>

          <div id="arrowFields" class="arrow-fields hidden">
            <div class="field">
              <label for="arrowWidthInput">Line width (px)</label>
              <input id="arrowWidthInput" type="number" min="1" max="12" step="1">
            </div>
            <div class="field">
              <label for="arrowPaletteInput">Arrow color</label>
              <select id="arrowPaletteInput"><option value="custom">Custom color…</option></select>
            </div>
            <div class="field"><input id="arrowColorInput" type="color" value="#333333"></div>
            <div class="two-field-grid">
              <label>Start<select id="arrowStartInput"><option value="none">None</option><option value="arrow">Arrow</option></select></label>
              <label>End<select id="arrowEndInput"><option value="arrow">Arrow</option><option value="none">None</option></select></label>
            </div>
            <div class="two-field-grid">
              <label>Connector<select id="arrowConnectorInput"><option value="straight">Straight</option><option value="elbow-h">Elbow H</option><option value="elbow-v">Elbow V</option></select></label>
              <label>Line<select id="arrowStyleInput"><option value="solid">Solid</option><option value="dashed">Dashed</option></select></label>
            </div>
            <p id="arrowAttachHint" class="hint">Drag an endpoint near a card, textbox, image, equation, or code box to attach it. Attached arrows follow the box when it moves.</p>
          </div>

          <div id="shapeFields" class="shape-fields hidden">
            <div class="field">
              <label for="shapeTypeInput">Shape</label>
              <select id="shapeTypeInput">
                <option value="rectangle">Rectangle</option>
                <option value="roundrect">Rounded rectangle</option>
                <option value="ellipse">Ellipse / circle</option>
              </select>
            </div>
            <div class="two-field-grid">
              <label>Fill<select id="shapeFillModeInput"><option value="color">Color</option><option value="none">None / no fill</option></select></label>
              <label>Line<select id="shapeStrokeModeInput"><option value="color">Color</option><option value="none">None / no line</option></select></label>
            </div>
            <div class="two-field-grid">
              <label>Fill color<select id="shapeFillPaletteInput"><option value="custom">Custom color…</option></select></label>
              <label>Line color<select id="shapeStrokePaletteInput"><option value="custom">Custom color…</option></select></label>
            </div>
            <div class="two-field-grid">
              <label>Custom fill<input id="shapeFillInput" type="color" value="#ffffff"></label>
              <label>Custom line<input id="shapeStrokeInput" type="color" value="#333333"></label>
            </div>
            <div class="two-field-grid">
              <label>Line width<input id="shapeStrokeWidthInput" type="number" min="0" max="12" step="1" value="2"></label>
              <label>Opacity<input id="shapeOpacityInput" type="number" min="0" max="100" step="5" value="100"></label>
            </div>
          </div>

          <div id="cardFields" class="card-fields hidden">
            <div class="property-separator"></div>
            <div class="draw-section-title">Card appearance</div>
            <div class="field"><label for="cardTemplateInput">Template</label>
              <select id="cardTemplateInput">
                <option value="classic">Classic Card</option><option value="insight">Key Insight</option>
                <option value="metric">Metric</option><option value="claim">Claim &amp; Evidence</option>
                <option value="comparison">Comparison</option><option value="process">Process</option>
                <option value="figure">Figure &amp; Caption</option><option value="quote">Quote</option>
              </select>
            </div>
            <div class="field hidden" id="comparisonLayoutField">
              <label for="comparisonLayoutInput">Comparison layout</label>
              <select id="comparisonLayoutInput">
                <option value="side-by-side">Left / right</option>
                <option value="stacked">Top / bottom</option>
              </select>
            </div>
            <div class="field">
              <label for="cardBackgroundPaletteInput">Background</label>
              <select id="cardBackgroundPaletteInput"><option value="default">Template default</option><option value="custom">Custom color…</option></select>
            </div>
            <div class="field"><input id="cardBackgroundInput" type="color" value="#f5f5f5"></div>
            <div class="field">
              <label for="cardHeadingPaletteInput">Heading color</label>
              <select id="cardHeadingPaletteInput"><option value="default">Template default</option><option value="custom">Custom color…</option></select>
            </div>
            <div class="field"><input id="cardHeadingColorInput" type="color" value="#8b0000"></div>
          </div>

          <div id="mathBlockFields" class="math-fields hidden">
            <div class="property-separator"></div>
            <div class="draw-section-title">Native Quarto math block</div>
            <div class="field"><label for="mathTypeInput">Environment</label>
              <select id="mathTypeInput">
                <option value="theorem">Theorem</option><option value="lemma">Lemma</option>
                <option value="proposition">Proposition</option><option value="corollary">Corollary</option>
                <option value="definition">Definition</option><option value="conjecture">Conjecture</option>
                <option value="example">Example</option><option value="exercise">Exercise</option>
                <option value="remark">Remark</option><option value="solution">Solution</option>
                <option value="proof">Proof (unnumbered)</option>
              </select>
            </div>
            <div class="field"><label for="mathTitleInput">Title / name</label><input id="mathTitleInput" type="text" placeholder="Optional theorem name"></div>
            <div class="field"><label for="mathLabelInput">Cross-reference ID</label><input id="mathLabelInput" type="text" spellcheck="false" placeholder="thm-safety"></div>
            <p class="hint" id="mathLabelHint">Native labels can be referenced with @thm-...</p>
          </div>

          <div id="calloutFields" class="callout-fields hidden">
            <div class="field">
              <label for="calloutTypeInput">Callout type</label>
              <select id="calloutTypeInput">
                <option value="note">Note</option>
                <option value="tip">Tip</option>
                <option value="important">Important</option>
                <option value="warning">Warning</option>
                <option value="caution">Caution</option>
              </select>
            </div>
            <div class="field">
              <label for="calloutTitleInput">Title (blank = Quarto default)</label>
              <input id="calloutTitleInput" type="text" placeholder="Optional title">
            </div>
            <div class="field">
              <label for="calloutAppearanceInput">Appearance</label>
              <select id="calloutAppearanceInput">
                <option value="default">Default</option>
                <option value="simple">Simple</option>
                <option value="minimal">Minimal</option>
              </select>
            </div>
            <label class="toggle block-toggle"><input id="calloutIconInput" type="checkbox" checked> Show standard icon</label>
            <p class="hint">Serialized as a native Quarto <code>.callout-*</code> fenced div with positioning added by QSD.</p>
          </div>

          <div id="fragmentFields" class="fragment-fields">
            <label class="toggle block-toggle"><input id="fragmentInput" type="checkbox"> Reveal as fragment</label>
            <div id="fragmentDetails" class="fragment-details hidden">
              <div class="two-field-grid">
                <label>Order<input id="fragmentIndexInput" type="number" min="0" step="1" placeholder="auto"></label>
                <label>Effect<select id="fragmentEffectInput">
                  <option value="">Fade in</option>
                  <option value="fade-up">Fade up</option>
                  <option value="fade-down">Fade down</option>
                  <option value="fade-left">Fade left</option>
                  <option value="fade-right">Fade right</option>
                  <option value="fade-out">Fade out</option>
                  <option value="fade-in-then-out">Fade in then out</option>
                  <option value="fade-in-then-semi-out">Fade in then semi-out</option>
                  <option value="grow">Grow</option>
                  <option value="shrink">Shrink</option>
                  <option value="semi-fade-out">Semi fade out</option>
                  <option value="strike">Strike</option>
                  <option value="highlight-red">Highlight red</option>
                  <option value="highlight-green">Highlight green</option>
                  <option value="highlight-blue">Highlight blue</option>
                </select></label>
              </div>
              <p class="hint">Order uses Quarto/Reveal <code>fragment-index</code>. Equal indices appear together.</p>
            </div>
          </div>

          <div id="contentField" class="field">
            <label id="contentLabel" for="contentInput">Markdown content</label>
            <button id="editObjectContentBtn" class="edit-content-btn hidden">Edit content…</button>
            <div class="qsd-inline-editor-actions"><button id="insertCitationObjectBtn" type="button" title="Insert a bibliographic citation at the caret">⌕ Insert citation…</button></div>
            <textarea id="contentInput" class="inline-markdown-editor" rows="12" wrap="soft" spellcheck="false" aria-label="Selected object content"></textarea>
          </div>
          <p id="contentHint" class="hint">Edit the selected object's source directly. Right-click selected text to change its color where Markdown colors are supported.</p>

          <div id="imageActions" class="object-actions hidden">
            <button id="pickImageBtn">Choose Image…</button>
          </div>
          <div id="drawioActions" class="object-actions hidden">
            <button id="openDrawioBtn" title="Open the linked editable .drawio.svg diagram in VS Code">Edit in Draw.io…</button>
          </div>
          <div id="chartActions" class="object-actions hidden">
            <button id="editChartBtn" title="Edit source data, chart type, labels and series">Edit chart data…</button>
            <p class="hint">Native editable chart: JSON data in charts/ and vector SVG in figures/. Changes refresh this slide automatically.</p>
          </div>

          <div class="object-actions">
            <button id="duplicateBtn">Duplicate</button>
            <button id="deleteBtn">Delete</button>
          </div>
        </div>

        <details id="textColorTools" class="text-color-tools hidden">
          <summary>Text color · alternate controls</summary>
          <p class="hint">Select text in the editor and right-click for the color menu. These controls provide a keyboard-friendly alternative.</p>
          <div class="field compact-field">
            <select id="textPaletteInput" title="Template colors discovered from .qsd-color-* classes">
              <option value="custom">Custom color…</option>
            </select>
          </div>
          <div class="inline-tools">
            <input id="textColorInput" type="color" value="#275cd7" title="Choose custom text color">
            <button id="applyTextColorBtn" title="Apply the selected template or custom color to selected Markdown text">Apply to selection</button>
          </div>
        </details>


        <div class="source-drawer">
          <button id="sourceDrawerToggle" class="source-drawer-toggle">Source snapshot ▸</button>
          <div id="sourceDrawerBody" class="source-drawer-body hidden">
            <textarea id="sourceSnapshot" spellcheck="false"></textarea>
            <button id="applySourceBtn">Apply source</button>
          </div>
        </div>
        </div>

        <div id="drawTabContent" class="tab-content draw-tab-content hidden">
          <div class="draw-section">
            <div class="draw-section-title">Content</div>
            <div class="draw-grid">
              <button id="addTextBtn" title="Add positioned textbox">Text</button>
              <button id="addCardBtn" title="Open the visual Card Gallery">Card Gallery</button>
              <button id="addCalloutBtn" title="Add positioned native Quarto callout">Callout</button>
              <button id="addMathBlockBtn" title="Insert a native Quarto theorem, definition, lemma, or proof">Math Blocks</button>
              <button id="addImageBtn" title="Choose and add an image">Image</button>
              <button id="addDrawioBtn" title="Create an editable Draw.io SVG, insert it on this slide, and open its VS Code editor">Draw.io</button>
              <button id="addChartBtn" title="Insert an editable chart: line, scatter, bar, histogram, stacked outcomes, box plot or heatmap">Chart Gallery</button>
              <button id="scientificLayoutsBtn" title="Insert a chart-rich scientific slide layout with editable components">Scientific Layouts</button>
              <button id="addEquationBtn" title="Add positioned equation">Equation</button>
              <button id="addCodeBtn" title="Add positioned code block">Code</button>
              <button id="addTableBtn" title="Add positioned native Markdown table">Table</button>
              <button id="editTableBtn" title="Edit table cells, rows, columns and alignment">Edit Table</button>
              <button id="addDotBtn" title="Add positioned editable Graphviz DOT object">DOT</button>
              <button id="addMermaidBtn" title="Add positioned editable Mermaid diagram source">Mermaid</button>
            </div>
          </div>
          <div class="draw-section">
            <div class="draw-section-title">Shapes</div>
            <p class="hint draw-hint">Choose a shape, then drag on the slide. The tool resets after one object.</p>
            <div class="draw-grid shape-grid">
              <button id="drawRectBtn" data-draw-tool="rectangle" title="Draw rectangle"><span class="shape-icon rect-icon"></span>Rectangle</button>
              <button id="drawRoundRectBtn" data-draw-tool="roundrect" title="Draw rounded rectangle"><span class="shape-icon roundrect-icon"></span>Rounded</button>
              <button id="drawEllipseBtn" data-draw-tool="ellipse" title="Draw ellipse or circle"><span class="shape-icon ellipse-icon"></span>Ellipse</button>
              <button id="drawLineBtn" data-draw-tool="line" title="Draw line"><span class="shape-icon line-icon"></span>Line</button>
              <button id="addArrowBtn" data-draw-tool="arrow" title="Draw arrow"><span class="shape-icon arrow-icon"></span>Arrow</button>
            </div>
          </div>
          <p id="drawToolStatus" class="draw-tool-status">Select a drawing tool.</p>
        </div>

        <div id="notesTabContent" class="tab-content notes-tab-content hidden">
          <div class="draw-section-title">Speaker notes</div>
          <p class="hint">Stored as a native Quarto <code>::: {.notes}</code> block on the selected slide. Notes appear in Reveal speaker view, not on the slide.</p>
          <div class="field grow-field">
            <label for="speakerNotesInput">Notes for this slide</label>
            <textarea id="speakerNotesInput" spellcheck="true" placeholder="What do you want to say while presenting this slide?"></textarea>
          </div>
        </div>
      </aside>
    </main>

    <div id="galleryOverlay" class="qsd-template-overlay hidden" role="dialog" aria-modal="true" aria-labelledby="galleryTitle">
      <div class="qsd-template-dialog">
        <header><div><div class="qsd-gallery-eyebrow">INSERT ON SLIDE</div><h2 id="galleryTitle">Card Gallery</h2><p>Choose a template. Its content remains editable Markdown.</p></div><button id="galleryCloseBtn" type="button" aria-label="Close gallery">×</button></header>
        <div id="galleryItems" class="qsd-template-grid"></div>
      </div>
    </div>

    <div id="chartGalleryOverlay" class="qsd-template-overlay hidden" role="dialog" aria-modal="true" aria-label="Chart Gallery">
      <div class="qsd-template-dialog"><header><h2>Chart Gallery</h2><button id="chartGalleryCloseBtn" type="button" aria-label="Close">×</button></header>
        <p class="hint">Choose a chart. An editable JSON specification and SVG are created in this talk. Sample numbers are placeholders.</p><div id="chartGalleryItems" class="qsd-template-grid"></div></div>
    </div>
    <div id="scientificLayoutOverlay" class="qsd-template-overlay hidden" role="dialog" aria-modal="true" aria-label="Scientific Layouts">
      <div class="qsd-template-dialog"><header><h2>Scientific Slide Layouts</h2><button id="scientificLayoutCloseBtn" type="button" aria-label="Close">×</button></header>
        <p class="hint">Insert a new slide with editable charts, typography, metrics and a takeaway. Replace all example data before presenting.</p><div id="scientificLayoutItems" class="qsd-template-grid"></div></div>
    </div>
    <div id="chartEditorOverlay" class="qsd-template-overlay hidden" role="dialog" aria-modal="true" aria-label="Chart Editor">
      <div class="qsd-template-dialog qsd-chart-dialog">
        <header><h2>Edit Scientific Chart</h2><button id="chartEditorCloseBtn" type="button" aria-label="Close">×</button></header>
        <div class="qsd-chart-editor-body">
        <p class="hint">Paste CSV data below, or enable Advanced JSON. Changes regenerate the linked SVG without modifying the slide.</p>
        <div class="qsd-chart-fields">
          <label>Title <input id="chartEditorTitle" type="text" /></label>
          <label>Chart type <select id="chartEditorType"><option value="line">Line</option><option value="scatter">Scatter</option><option value="bar">Horizontal bar</option><option value="grouped_bar">Grouped bar</option><option value="stacked_bar">Stacked bar</option><option value="histogram">Histogram</option><option value="boxplot">Box plot</option><option value="heatmap">Heatmap</option></select></label>
          <label>X-axis label <input id="chartEditorXLabel" type="text" /></label>
          <label>Y-axis label <input id="chartEditorYLabel" type="text" /></label>
          <label>Category/X column <input id="chartEditorXKey" type="text" /></label>
          <label>Value column <input id="chartEditorValueKey" type="text" /></label>
          <label>Group/row column <input id="chartEditorGroupKey" type="text" /></label>
          <label>Histogram bins <input id="chartEditorBins" type="number" min="2" max="50" /></label>
        </div>
        <fieldset class="qsd-chart-typography">
          <legend>Numeric axis limits <span class="hint">Leave blank for automatic scaling; bins only change histogram resolution.</span></legend>
          <div class="qsd-chart-font-grid">
            <label>X minimum <input id="chartXMin" type="number" step="any" placeholder="Auto" /></label>
            <label>X maximum <input id="chartXMax" type="number" step="any" placeholder="Auto" /></label>
            <label>Y minimum <input id="chartYMin" type="number" step="any" placeholder="Auto" /></label>
            <label>Y maximum <input id="chartYMax" type="number" step="any" placeholder="Auto" /></label>
          </div>
          <p class="hint">Line/scatter: numeric X and Y. Histograms: X sets the binning window (observations outside it are excluded), Y sets frequency limits. Horizontal bars/box plots: X is the numeric value axis; Y is categorical. Heatmaps have categorical axes.</p>
        </fieldset>
        <fieldset class="qsd-chart-typography">
          <legend>Typography <span class="hint">SVG pixels — applied to slide, HTML and PDF</span></legend>
          <div class="qsd-chart-font-grid">
            <label>Chart title <input id="chartFontTitle" type="number" min="10" max="64" step="1" /></label>
            <label>Subtitle <input id="chartFontSubtitle" type="number" min="10" max="64" step="1" /></label>
            <label>Axis labels <input id="chartFontAxis" type="number" min="10" max="64" step="1" /></label>
            <label>Tick / category labels <input id="chartFontTick" type="number" min="10" max="64" step="1" /></label>
            <label>Legend <input id="chartFontLegend" type="number" min="10" max="64" step="1" /></label>
            <label>Data labels <input id="chartFontValue" type="number" min="10" max="64" step="1" /></label>
          </div>
        </fieldset>
        <fieldset class="qsd-chart-typography">
          <legend>Chart layout <span class="hint">Auto adapts to font sizes and labels; override only if needed.</span></legend>
          <div class="qsd-chart-font-grid">
            <label>Category label width <input id="chartLayoutCategoryWidth" type="number" min="120" max="480" step="1" placeholder="Auto" /></label>
            <label>Legend columns <input id="chartLayoutLegendColumns" type="number" min="1" max="8" step="1" placeholder="Auto" /></label>
          </div>
          <p class="hint">Long category labels wrap inside the reserved space. Legends automatically use available width and can wrap to additional rows. Values are in source SVG pixels (1100×620).</p>
        </fieldset>
        <label for="chartEditorSeries">Series (JSON: key, name, optional color)</label>
        <textarea id="chartEditorSeries" rows="3" spellcheck="false"></textarea>
        <label class="qsd-chart-advanced"><input id="chartEditorAdvancedToggle" type="checkbox"/> Edit complete JSON specification instead of CSV</label>
        <label for="chartEditorData">Data (CSV)</label>
        <textarea id="chartEditorData" rows="10" spellcheck="false"></textarea>
        <textarea id="chartEditorJson" rows="12" spellcheck="false" class="hidden"></textarea>
        <div class="qsd-chart-actions"><span id="chartEditorError" role="status"></span><button id="chartEditorSaveBtn" type="button">Save chart</button></div>
        </div>
      </div>
    </div>

    <div id="citationOverlay" class="qsd-citation-overlay hidden" role="dialog" aria-modal="true" aria-labelledby="citationTitle">
      <div class="qsd-citation-dialog">
        <header class="qsd-citation-header"><div><h2 id="citationTitle">Insert citation</h2><p id="citationStyleLabel">Bibliography</p></div><button type="button" id="citationCloseBtn" aria-label="Close citation picker">×</button></header>
        <input id="citationSearchInput" type="search" autocomplete="off" placeholder="Search title, author, year, or citation key…" aria-label="Search bibliography">
        <div id="citationWarnings" class="qsd-citation-warnings hidden" role="status"></div>
        <div id="citationResults" class="qsd-citation-results" role="listbox" aria-label="Bibliography entries"></div>
        <footer><span id="citationSelectionCount">Select one or more references</span><button id="citationInsertBtn" type="button" disabled>Insert citation</button></footer>
      </div>
    </div>

    <div id="textColorContextMenu" class="text-color-context-menu hidden" role="menu" aria-label="Apply text color">
      <div class="text-color-context-title">Color selected text</div>
      <div id="textColorContextSwatches" class="text-color-context-swatches"></div>
      <div class="text-color-context-custom"><label for="contextColorCustomInput">Custom</label><input id="contextColorCustomInput" type="color" value="#275cd7"><button id="contextColorApplyBtn" type="button">Apply</button></div>
    </div>

    <footer class="statusbar">
      <span id="saveIndicator" role="status" aria-live="polite">Loading…</span><span id="statusText">Loading…</span>
      <span>Canvas: 1280 × 720</span>
    </footer>
  </div>

  <script nonce="${nonce}">
    window.MathJax = {
      tex: { inlineMath: [['$', '$']], displayMath: [['$$', '$$']], processEscapes: true },
      svg: { fontCache: 'local' },
      startup: { typeset: false }
    };
  </script>
  <script nonce="${nonce}" src="${mathjaxUri}"></script>
  <script nonce="${nonce}" src="${jsUri}"></script>
</body>
</html>`;
  }
}


async function readPreviewTheme(document, documentDir) {
  const source = document.getText();
  const candidates = [];
  for (const match of source.matchAll(/([A-Za-z0-9_./-]+\.scss)\b/g)) candidates.push(match[1]);
  candidates.push('custom.scss');
  let scss = '';
  for (const candidate of [...new Set(candidates)]) {
    try {
      const uri = vscode.Uri.joinPath(documentDir, ...candidate.replace(/^\.\//, '').split('/'));
      scss = Buffer.from(await vscode.workspace.fs.readFile(uri)).toString('utf8');
      if (scss) break;
    } catch { /* try next */ }
  }
  if (!scss) return {};
  const value = (name) => {
    const m = scss.match(new RegExp(`\\$${name}\\s*:\\s*([^;]+);`));
    return m ? m[1].trim() : '';
  };
  const px = (name) => {
    const m = value(name).match(/^([0-9.]+)px$/);
    return m ? Number(m[1]) : null;
  };
  const num = (name) => {
    const n = Number(value(name));
    return Number.isFinite(n) ? n : null;
  };
  return {
    fontSizeRoot: px('presentation-font-size-root'),
    lineHeight: num('presentation-line-height'),
    fontFamily: value('font-family-sans-serif') || null,
    bodyBg: value('body-bg') || null,
    bodyColor: value('body-color') || null,
    headingColor: value('presentation-heading-color') || null,
    codeBlockFontSize: (() => {
      const raw = value('code-block-font-size');
      let m = raw.match(/^([0-9.]+)em$/);
      if (m) return Number(m[1]);
      m = raw.match(/^([0-9.]+)%$/);
      if (m) return Number(m[1]) / 100;
      m = raw.match(/^([0-9.]+)px$/);
      const root = px('presentation-font-size-root') || 30;
      if (m) return Number(m[1]) / root;
      return 0.55;
    })(),
    codeBlockLineHeight: 1.2
  };
}


async function findProjectRoot(fileUri) {
  if (!fileUri || fileUri.scheme !== 'file') return vscode.Uri.joinPath(fileUri, '..');
  let current = path.dirname(fileUri.fsPath);
  const workspace = vscode.workspace.getWorkspaceFolder(fileUri);
  const workspaceRoot = workspace?.uri?.scheme === 'file' ? workspace.uri.fsPath : null;
  while (true) {
    const currentUri = vscode.Uri.file(current);
    if (await uriExists(vscode.Uri.joinPath(currentUri, '_quarto.yml')) ||
        await uriExists(vscode.Uri.joinPath(currentUri, '_quarto.yaml'))) return currentUri;
    if (workspaceRoot && path.resolve(current) === path.resolve(workspaceRoot)) break;
    const parent = path.dirname(current);
    if (parent === current) break;
    current = parent;
  }
  return vscode.Uri.file(path.dirname(fileUri.fsPath));
}

function frontMatterText(source) {
  const normalized = String(source || '').replace(/\r\n/g, '\n');
  if (!normalized.startsWith('---\n')) return '';
  const end = normalized.indexOf('\n---', 4);
  return end >= 0 ? normalized.slice(4, end) : '';
}

function extractYamlListValues(text, key) {
  const lines = String(text || '').replace(/\r\n/g, '\n').split('\n');
  const values = [];
  const keyRe = new RegExp(`^(\\s*)${escapeRegex(key)}:\\s*(.*)$`);
  for (let i = 0; i < lines.length; i++) {
    const match = lines[i].match(keyRe);
    if (!match) continue;
    const indent = match[1].length;
    const scalar = match[2].trim();
    if (scalar) {
      if (scalar.startsWith('[') && scalar.endsWith(']')) {
        scalar.slice(1, -1).split(',').map(v => v.trim()).filter(Boolean).forEach(v => values.push(stripYamlQuotes(v)));
      } else values.push(stripYamlQuotes(scalar));
      continue;
    }
    for (let j = i + 1; j < lines.length; j++) {
      const line = lines[j];
      if (line.trim() && indentOf(line) <= indent) break;
      const item = line.match(/^\s*-\s*(.+?)\s*$/);
      if (item) values.push(stripYamlQuotes(item[1]));
    }
  }
  return values.filter(Boolean);
}

function stripYamlQuotes(value) {
  const s = String(value || '').trim();
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) return s.slice(1, -1);
  return s;
}

async function readPresentationCss(document, documentDir, projectRoot, webview) {
  const refs = [];
  const addRefs = (text, base) => {
    for (const ref of extractYamlListValues(text, 'css')) {
      if (!/\.css$/i.test(ref) || /(?:^|\/)\.qsd\/qsd\.css$/i.test(ref) || /(?:^|\/)qsd\.css$/i.test(ref)) continue;
      refs.push({ ref, base });
    }
  };

  const projectYaml = await firstExisting([
    vscode.Uri.joinPath(projectRoot, '_quarto.yml'),
    vscode.Uri.joinPath(projectRoot, '_quarto.yaml')
  ]);
  if (projectYaml) {
    try { addRefs(Buffer.from(await vscode.workspace.fs.readFile(projectYaml)).toString('utf8'), projectRoot); } catch {}
  }
  addRefs(frontMatterText(document.getText()), documentDir);

  if (!refs.length) {
    for (const base of [documentDir, projectRoot]) {
      const candidate = vscode.Uri.joinPath(base, 'custom.css');
      if (await uriExists(candidate)) { refs.push({ ref: 'custom.css', base }); break; }
    }
  }

  const chunks = [];
  const seen = new Set();
  for (const entry of refs) {
    try {
      const uri = entry.ref.startsWith('/')
        ? vscode.Uri.file(entry.ref)
        : vscode.Uri.joinPath(entry.base, ...entry.ref.replace(/^\.\//, '').split('/'));
      const key = uri.toString();
      if (seen.has(key)) continue;
      seen.add(key);
      let css = Buffer.from(await vscode.workspace.fs.readFile(uri)).toString('utf8');
      css = rewriteCssUrls(css, vscode.Uri.joinPath(uri, '..'), webview);
      chunks.push(`/* ${entry.ref} */\n${css}`);
    } catch { /* missing CSS is reflected by the rendered Quarto build too */ }
  }
  return chunks.join('\n\n');
}

function rewriteCssUrls(css, cssDir, webview) {
  return String(css || '').replace(/url\((['"]?)([^)'"\s]+)\1\)/g, (full, quote, value) => {
    if (/^(?:data:|https?:|vscode-webview:|#|var\()/i.test(value)) return full;
    try {
      const uri = value.startsWith('/') ? vscode.Uri.file(value) : vscode.Uri.joinPath(cssDir, ...value.split('/'));
      return `url("${webview.asWebviewUri(uri).toString()}")`;
    } catch { return full; }
  });
}

async function firstExisting(uris) {
  for (const uri of uris) if (await uriExists(uri)) return uri;
  return null;
}

function parseUriList(value) {
  if (typeof value !== 'string') return [];
  return value.split(/\r?\n/)
    .map(line => line.trim())
    .filter(line => line && !line.startsWith('#'))
    .map(line => {
      try { return vscode.Uri.parse(line); } catch { return null; }
    })
    .filter(Boolean);
}

async function runtimeInstalled(document) {
  if (document.uri.scheme !== 'file') return false;
  const root = await findProjectRoot(document.uri);
  const jsUri = vscode.Uri.joinPath(root, '.qsd', 'qsd.js');
  const cssUri = vscode.Uri.joinPath(root, '.qsd', 'qsd.css');
  const htmlUri = vscode.Uri.joinPath(root, '.qsd', 'qsd-after-body.html');
  if (!await uriExists(jsUri) || !await uriExists(cssUri) || !await uriExists(htmlUri)) return false;
  try {
    const text = Buffer.from(await vscode.workspace.fs.readFile(jsUri)).toString('utf8');
    return text.includes(`V${QSD_RUNTIME_VERSION}`);
  } catch {
    return false;
  }
}

async function installOrUpdateRuntime(document, context) {
  if (document.uri.scheme !== 'file') throw new Error('Talk setup currently requires a local .qmd file.');
  const projectRoot = await findProjectRoot(document.uri);
  await installRuntimeFiles(projectRoot, context);

  const projectYaml = await firstExisting([
    vscode.Uri.joinPath(projectRoot, '_quarto.yml'),
    vscode.Uri.joinPath(projectRoot, '_quarto.yaml')
  ]);

  if (projectYaml) {
    const current = Buffer.from(await vscode.workspace.fs.readFile(projectYaml)).toString('utf8');
    const updated = ensureRuntimeProjectYaml(current);
    if (updated !== current) await vscode.workspace.fs.writeFile(projectYaml, Buffer.from(updated, 'utf8'));
  } else {
    const current = document.getText();
    const updated = ensureRuntimeYaml(current);
    if (updated !== current) {
      const edit = new vscode.WorkspaceEdit();
      const fullRange = new vscode.Range(document.positionAt(0), document.positionAt(current.length));
      edit.replace(document.uri, fullRange, updated);
      const ok = await vscode.workspace.applyEdit(edit);
      if (!ok) throw new Error('VS Code could not update the YAML header.');
    }
  }
  return `QSD ${QSD_RUNTIME_VERSION} support files installed/updated in .qsd/ and Quarto configuration checked.`;
}

async function installRuntimeFiles(projectRoot, context) {
  const targetDir = vscode.Uri.joinPath(projectRoot, '.qsd');
  await vscode.workspace.fs.createDirectory(targetDir);
  for (const name of ['qsd.css', 'qsd.js', 'qsd-after-body.html']) {
    const source = vscode.Uri.joinPath(context.extensionUri, 'runtime', name);
    const target = vscode.Uri.joinPath(targetDir, name);
    await vscode.workspace.fs.copy(source, target, { overwrite: true });
  }
}

function ensureRuntimeProjectYaml(source) {
  const normalized = String(source || '').replace(/\r\n/g, '\n').replace(/\n+$/, '');
  const wrapped = `---\n${normalized}\n---\n`;
  const updated = ensureRuntimeYaml(wrapped);
  const lines = updated.split('\n');
  if (lines[0]?.trim() !== '---') return source;
  const end = lines.lastIndexOf('---');
  if (end <= 0) return source;
  return lines.slice(1, end).join('\n').replace(/\n+$/, '') + '\n';
}

function ensureRuntimeYaml(source) {
  const lines = source.split(/\r?\n/);
  let start = 0;
  let end = -1;
  if (lines[0]?.trim() === '---') {
    start = 1;
    for (let i = 1; i < lines.length; i++) {
      if (lines[i].trim() === '---') { end = i; break; }
    }
  } else {
    // Quarto also permits an unfenced YAML-style header in some workflows; do not
    // guess at rewriting it. Runtime files are still installed and the user can
    // invoke the command after adding standard --- front matter.
    return source;
  }
  if (end < 0) return source;

  const yaml = lines.slice(start, end);
  const formatIndex = yaml.findIndex(line => /^format:\s*$/.test(line));
  if (formatIndex < 0) return source;
  const formatIndent = indentOf(yaml[formatIndex]);
  let revealIndex = -1;
  for (let i = formatIndex + 1; i < yaml.length; i++) {
    if (yaml[i].trim() && indentOf(yaml[i]) <= formatIndent) break;
    if (/^\s*revealjs:\s*$/.test(yaml[i])) { revealIndex = i; break; }
  }
  if (revealIndex < 0) return source;
  const revealIndent = indentOf(yaml[revealIndex]);
  const childIndent = revealIndent + 2;
  let revealEnd = yaml.length;
  for (let i = revealIndex + 1; i < yaml.length; i++) {
    if (yaml[i].trim() && indentOf(yaml[i]) <= revealIndent) { revealEnd = i; break; }
  }

  ensureYamlFileEntry(yaml, revealIndex + 1, () => revealEnd, childIndent, 'css', '.qsd/qsd.css', true);
  // recompute end after possible insertions
  revealEnd = yaml.length;
  for (let i = revealIndex + 1; i < yaml.length; i++) {
    if (yaml[i].trim() && indentOf(yaml[i]) <= revealIndent) { revealEnd = i; break; }
  }
  ensureYamlFileEntry(yaml, revealIndex + 1, () => revealEnd, childIndent, 'include-after-body', '.qsd/qsd-after-body.html', true);

  return [...lines.slice(0, start), ...yaml, ...lines.slice(end)].join('\n');
}

function ensureYamlFileEntry(lines, searchStart, getSearchEnd, indent, key, wanted, replaceOldQsd = false) {
  const pad = ' '.repeat(indent);
  const keyRe = new RegExp(`^\\s{${indent}}${escapeRegex(key)}:\\s*(.*)$`);
  let end = getSearchEnd();
  let index = -1;
  for (let i = searchStart; i < end; i++) {
    if (keyRe.test(lines[i])) { index = i; break; }
  }
  if (index < 0) {
    lines.splice(end, 0, `${pad}${key}:`, `${pad}  - ${wanted}`);
    return;
  }

  const match = lines[index].match(keyRe);
  const scalar = (match?.[1] || '').trim();
  if (scalar) {
    const scalarClean = scalar.replace(/^['\"]|['\"]$/g, '');
    if (scalarClean === wanted) return;
    if (replaceOldQsd && /(?:^|\/)qsd(?:-after-body)?\.(?:css|html)$/.test(scalarClean)) {
      lines[index] = `${pad}${key}: ${wanted}`;
      return;
    }
    lines.splice(index, 1, `${pad}${key}:`, `${pad}  - ${scalar}`, `${pad}  - ${wanted}`);
    return;
  }

  let blockEnd = index + 1;
  while (blockEnd < lines.length && (!lines[blockEnd].trim() || indentOf(lines[blockEnd]) > indent)) blockEnd++;
  let found = false;
  for (let i = index + 1; i < blockEnd; i++) {
    const trimmed = lines[i].trim().replace(/^[-]\s*/, '').replace(/^['\"]|['\"]$/g, '');
    if (trimmed === wanted) found = true;
    if (replaceOldQsd && /(?:^|\/)qsd(?:-after-body)?\.(?:css|html)$/.test(trimmed)) {
      lines[i] = `${pad}  - ${wanted}`;
      found = true;
    }
  }
  if (!found) lines.splice(blockEnd, 0, `${pad}  - ${wanted}`);
}

function indentOf(line) {
  const m = line.match(/^\s*/);
  return m ? m[0].length : 0;
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}



function findSlideHeadingOffset(source, wantedIndex) {
  const text = String(source || '').replace(/\r\n/g, '\n');
  const lines = text.split('\n');
  let codeFence = null;
  let htmlComment = false;
  let divDepth = 0;
  let inFrontMatter = lines[0]?.trim() === '---';
  let slideIndex = 0;
  let offset = 0;
  for (let lineNumber = 0; lineNumber < lines.length; lineNumber++) {
    const line = lines[lineNumber];
    if (inFrontMatter) {
      if (lineNumber > 0 && line.trim() === '---') inFrontMatter = false;
      offset += line.length + 1;
      continue;
    }
    if (codeFence === null) {
      if (htmlComment) {
        if (line.includes('-->')) htmlComment = false;
        offset += line.length + 1;
        continue;
      }
      if (line.includes('<!--')) {
        if (!line.includes('-->') || line.indexOf('-->') < line.indexOf('<!--')) htmlComment = true;
        offset += line.length + 1;
        continue;
      }
    }
    const fence = line.match(/^\s*(`{3,}|~{3,})/);
    if (fence) {
      const token = fence[1][0];
      if (codeFence === null) codeFence = token;
      else if (codeFence === token) codeFence = null;
      offset += line.length + 1;
      continue;
    }
    if (codeFence === null) {
      if (/^\s*:{3,}\s*\{[^}]*\}\s*$/.test(line)) { divDepth++; offset += line.length + 1; continue; }
      if (/^\s*:{3,}\s*$/.test(line) && divDepth > 0) { divDepth--; offset += line.length + 1; continue; }
      if (divDepth === 0 && /^#{1,2}\s+/.test(line)) {
        if (slideIndex === wantedIndex) return offset;
        slideIndex += 1;
      }
    }
    offset += line.length + 1;
  }
  return 0;
}

function citationClustersFromSource(source) {
  // Retained as a compatibility entry point for earlier parser harnesses.
  return [...new Set(citationOccurrences(source).map(entry => entry.raw))];
}

function extractYamlScalarValue(text, key) {
  const lines = String(text || '').replace(/\r\n/g, '\n').split('\n');
  const keyRe = new RegExp(`^\\s*${escapeRegex(key)}:\\s*(.*?)\\s*$`);
  for (const line of lines) {
    const m = line.match(keyRe);
    if (m && m[1]) return stripYamlQuotes(m[1]);
  }
  return '';
}

async function citationConfiguration(document, projectRoot) {
  const documentDir = vscode.Uri.joinPath(document.uri, '..');
  let projectText = '';
  const projectYaml = await firstExisting([
    vscode.Uri.joinPath(projectRoot, '_quarto.yml'),
    vscode.Uri.joinPath(projectRoot, '_quarto.yaml')
  ]);
  if (projectYaml) {
    try { projectText = Buffer.from(await vscode.workspace.fs.readFile(projectYaml)).toString('utf8'); } catch {}
  }
  const front = frontMatterText(document.getText());
  const refs = [
    ...extractYamlListValues(projectText, 'bibliography').map(ref => ({ ref, base: projectRoot })),
    ...extractYamlListValues(front, 'bibliography').map(ref => ({ ref, base: documentDir }))
  ];
  const cslFromFront = extractYamlScalarValue(front, 'csl');
  const cslFromProject = extractYamlScalarValue(projectText, 'csl');
  const cslEntry = cslFromFront ? {ref:cslFromFront,base:documentDir} : (cslFromProject ? {ref:cslFromProject,base:projectRoot} : null);
  const files = [], stamps = [], warnings = [], seen = new Set();
  for (const entry of refs) {
    // Pandoc bibliographies may be file paths or HTTP URLs. The picker indexes
    // local bibliography files; Quarto remains responsible for remote ones.
    if (/^https?:\/\//i.test(entry.ref)) { warnings.push(`Remote bibliography is not indexed in the picker: ${entry.ref}`); continue; }
    const uri = path.isAbsolute(entry.ref) ? vscode.Uri.file(entry.ref) : vscode.Uri.joinPath(entry.base, ...entry.ref.replace(/^\.\//, '').split('/'));
    if (seen.has(uri.fsPath)) continue;
    seen.add(uri.fsPath);
    if (!await uriExists(uri)) { warnings.push(`Missing bibliography: ${entry.ref}`); continue; }
    files.push(uri.fsPath);
    try { const stat = await vscode.workspace.fs.stat(uri); stamps.push(`${uri.fsPath}:${stat.mtime}:${stat.size}`); } catch { stamps.push(uri.fsPath); }
  }
  let csl = '', style = cslEntry?.ref || 'default (author–date)';
  if (cslEntry) {
    const ref = cslEntry.ref.trim();
    // Ship an offline IEEE style for the common Zotero CSL URL / short name.
    // Other CSL styles are delegated to Pandoc unchanged.
    if (/^(?:https?:\/\/(?:www\.)?zotero\.org\/styles\/)?ieee\/?$/i.test(ref)) {
      csl = path.join(__dirname,'media','csl','ieee.csl');
      style = 'IEEE';
    } else if (/^https?:\/\//i.test(ref)) {
      csl = ref;
    } else {
      const uri = path.isAbsolute(ref) ? vscode.Uri.file(ref) : vscode.Uri.joinPath(cslEntry.base, ...ref.replace(/^\.\//, '').split('/'));
      if (await uriExists(uri)) {
        csl = uri.fsPath;
        try {const stat = await vscode.workspace.fs.stat(uri);stamps.push(`${uri.fsPath}:${stat.mtime}:${stat.size}`);} catch {stamps.push(uri.fsPath);}
      } else {
        warnings.push(`CSL style not found: ${ref}. Preview is unformatted until the style is available.`);
        csl = null; // Do not silently render a wrong author–date style.
      }
    }
  }
  return { bibliography:files, csl, style, warnings, cwd:projectRoot.fsPath, signature:stamps.join('|') };
}

async function buildBibliographyIndex(config) {
  const signature = `${config.signature}|${config.bibliography.join('|')}`;
  if (bibliographyIndexCache.has(signature)) return bibliographyIndexCache.get(signature);
  const inputs = [], warnings = [...config.warnings];
  for (const filename of config.bibliography) {
    try {
      if (!/\.(bib|bibtex|json)$/i.test(filename)) {
        warnings.push(`Picker cannot index ${path.basename(filename)}; use a .bib or CSL JSON bibliography.`);
        continue;
      }
      inputs.push({name:path.basename(filename), content:Buffer.from(await vscode.workspace.fs.readFile(vscode.Uri.file(filename))).toString('utf8')});
    } catch (error) { warnings.push(`Could not read ${path.basename(filename)}: ${error.message}`); }
  }
  const index = indexBibliography(inputs);
  if (index.duplicates.length) warnings.push(`Duplicate citation keys: ${index.duplicates.join(', ')}`);
  const response = {...index, warnings};
  if (bibliographyIndexCache.size > 30) bibliographyIndexCache.clear();
  bibliographyIndexCache.set(signature,response);
  return response;
}

function runProcessWithInput(executable, args, cwd, input, timeoutMs = 12000) {
  return new Promise((resolve, reject) => {
    const child = spawn(executable, args, { cwd, env: process.env, stdio: ['pipe', 'pipe', 'pipe'] });
    let stdout = '', stderr = '', settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      try { child.kill('SIGTERM'); } catch {}
      reject(new Error('citation preview timed out'));
    }, timeoutMs);
    child.stdout.on('data', d => { stdout += String(d); });
    child.stderr.on('data', d => { stderr += String(d); });
    child.on('error', err => { if (!settled) { settled = true; clearTimeout(timer); reject(err); } });
    child.on('close', code => {
      if (settled) return;
      settled = true; clearTimeout(timer);
      if (code === 0) resolve(stdout);
      else reject(new Error(stderr || `process exited ${code}`));
    });
    child.stdin.end(input);
  });
}

async function runPandocCitationPreview(args, cwd, input) {
  // Prefer Quarto's bundled Pandoc, so VS Code need not expose pandoc on PATH.
  try {return await runProcessWithInput(quartoExecutable(), ['pandoc',...args], cwd, input, 20000);}
  catch (firstError) {
    // Support installations where Pandoc is on PATH independently of Quarto.
    try {return await runProcessWithInput('pandoc', args, cwd, input, 20000);}
    catch (secondError) {throw new Error(`Pandoc citeproc unavailable: ${secondError.message || firstError.message}`);}
  }
}

async function resolveCitationData(document, projectRoot, source) {
  const config = await citationConfiguration(document,projectRoot);
  const bibliography = await buildBibliographyIndex(config);
  const occurrences = citationOccurrences(source).slice(0,500);
  const known = new Set(bibliography.entries.map(entry=>entry.key));
  const cited = [...new Set(occurrences.flatMap(occ => occ.keys).filter(k => known.has(k)))];
  const missing = [...new Set(occurrences.flatMap(occ => occ.keys).filter(k => !known.has(k) && !/^(?:fig|tbl|eq|sec|thm|lem|prp|cor|def|cnj|exm|exr|rem|sol)-/.test(k)))];
  const warnings = [...bibliography.warnings];
  if (missing.length) warnings.push(`Unresolved citation keys: ${missing.join(', ')}`);
  const data = {entries:bibliography.entries, cited, missing, warnings, style:config.style, citationMap:{}};
  if (!config.bibliography.length || !occurrences.length || config.csl === null) return data;
  // Include *all* citation occurrences in document order in a single citeproc
  // run. Rendering distinct clusters separately breaks numeric numbering when
  // citations repeat, and does not honor CSL sort/collapse behavior.
  const signature = `${config.signature}|${config.bibliography.join('|')}|${config.csl}|${source}`;
  if (citationPreviewCache.has(signature)) {data.citationMap=citationPreviewCache.get(signature);return data;}
  const valid = occurrences.filter(occ=>occ.keys.length && occ.keys.every(k=>known.has(k)));
  if (!valid.length) return data;
  const input = valid.map((occ,i)=>`QSDCITE${i}START ${occ.raw} QSDCITE${i}END`).join('\n\n');
  const args = ['--from=markdown', '--to=plain', '--citeproc'];
  for (const bib of config.bibliography) args.push(`--bibliography=${bib}`);
  if (config.csl) args.push(`--csl=${config.csl}`);
  try {
    const output = await runPandocCitationPreview(args, config.cwd, input);
    for (let i=0;i<valid.length;i++) {
      const start = `QSDCITE${i}START`, end=`QSDCITE${i}END`;
      const a=output.indexOf(start), b=output.indexOf(end,a+start.length);
      if (a<0 || b<0) continue;
      const formatted=output.slice(a+start.length,b).replace(/\s+/g,' ').trim();
      if (formatted) data.citationMap[valid[i].raw] = formatted;
    }
    if (citationPreviewCache.size>30) citationPreviewCache.clear();
    citationPreviewCache.set(signature, data.citationMap);
  } catch (error) { data.warnings.push(`CSL preview unavailable (${error.message}). Quarto rendering remains authoritative.`); }
  return data;
}

async function renderDotSvg(source, cwd) {
  return new Promise((resolve, reject) => {
    const child = spawn('dot', ['-Tsvg'], { cwd, env: process.env, stdio: ['pipe', 'pipe', 'pipe'] });
    let stdout = '', stderr = '', settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      try { child.kill('SIGTERM'); } catch {}
      reject(new Error('DOT preview timed out after 10 seconds.'));
    }, 10000);
    child.stdout.on('data', data => { stdout += String(data); });
    child.stderr.on('data', data => { stderr += String(data); });
    child.on('error', err => {
      if (settled) return;
      settled = true; clearTimeout(timer);
      if (err?.code === 'ENOENT') reject(new Error('Graphviz “dot” was not found on the VS Code extension-host PATH. Quarto render remains authoritative.'));
      else reject(err);
    });
    child.on('close', code => {
      if (settled) return;
      settled = true; clearTimeout(timer);
      if (code === 0 && stdout.trim()) resolve(stdout);
      else reject(new Error(stderr.trim() || `Graphviz dot exited with code ${code}.`));
    });
    child.stdin.end(String(source || ''));
  });
}

function quartoOutput() {
  if (!quartoOutputChannel) quartoOutputChannel = vscode.window.createOutputChannel('QSD / Quarto');
  return quartoOutputChannel;
}

function quartoExecutable() {
  return vscode.workspace.getConfiguration('quartoSlideDesigner').get('quartoPath', 'quarto') || 'quarto';
}

function appendQuartoOutput(prefix, data) {
  const text = String(data ?? '');
  if (!text) return;
  const out = quartoOutput();
  for (const line of text.replace(/\r\n/g, '\n').split('\n')) {
    if (line.length) out.appendLine(`${prefix}${line}`);
  }
}

async function quartoTarget(document) {
  if (!document?.uri || document.uri.scheme !== 'file') throw new Error('Quarto Preview/Render currently requires a local .qmd file.');
  await document.save();
  const root = await findProjectRoot(document.uri);
  const cwd = root.fsPath;
  const rel = path.relative(cwd, document.uri.fsPath).split(path.sep).join('/');
  return { cwd, rel: rel || path.basename(document.uri.fsPath) };
}

function terminateProcessTree(child) {
  if (!child || !child.pid) return;
  if (process.platform === 'win32') {
    try {
      const killer = spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], {
        windowsHide: true,
        stdio: 'ignore'
      });
      killer.unref();
    } catch {
      try { child.kill('SIGTERM'); } catch {}
    }
    return;
  }
  // Live preview is spawned as its own process group. Killing the group also
  // terminates Quarto's server/watcher children, which otherwise can survive
  // the parent process on macOS/Linux.
  try { process.kill(-child.pid, 'SIGTERM'); }
  catch {
    try { child.kill('SIGTERM'); } catch {}
  }
}

function stopPreviewProcess(key, webview, notify = true) {
  const entry = previewProcesses.get(key);
  if (!entry) {
    webview?.postMessage({ type: 'previewStatus', running: false });
    return false;
  }
  previewProcesses.delete(key);
  terminateProcessTree(entry.process);
  webview?.postMessage({ type: 'previewStatus', running: false });
  if (notify) vscode.window.showInformationMessage('Quarto live preview stopped.');
  return true;
}

async function toggleQuartoPreview(document, webview) {
  const key = document.uri.toString();
  if (stopPreviewProcess(key, webview, false)) {
    vscode.window.showInformationMessage('Quarto live preview stopped.');
    return;
  }
  const { cwd, rel } = await quartoTarget(document);
  const out = quartoOutput();
  out.clear(); out.show(true);
  out.appendLine(`$ quarto preview ${rel}`);
  const child = spawn(quartoExecutable(), ['preview', rel], { cwd, env: process.env, detached: process.platform !== 'win32' });
  previewProcesses.set(key, { process: child, webview });
  webview?.postMessage({ type: 'previewStatus', running: true });
  child.stdout.on('data', data => appendQuartoOutput('', data));
  child.stderr.on('data', data => appendQuartoOutput('', data));
  child.on('error', err => {
    previewProcesses.delete(key);
    webview?.postMessage({ type: 'previewStatus', running: false });
    vscode.window.showErrorMessage(`Could not start Quarto preview: ${err.message || err}`);
  });
  child.on('close', code => {
    const current = previewProcesses.get(key);
    if (current?.process === child) previewProcesses.delete(key);
    webview?.postMessage({ type: 'previewStatus', running: false });
    if (code && code !== 0) {
      out.show(true);
      vscode.window.showErrorMessage(`Quarto preview exited with code ${code}. See “QSD / Quarto” output.`);
    }
  });
}

async function renderQuartoTalk(document, webview) {
  // Render is deliberately one-shot. If a live-preview watcher is active for
  // this document, stop it *before* saving/rendering so the save cannot trigger
  // another preview render.
  const key = document.uri.toString();
  const hadPreview = stopPreviewProcess(key, webview, false);
  if (hadPreview) vscode.window.showInformationMessage('Stopped Live Preview; rendering once.');
  const { cwd, rel } = await quartoTarget(document);
  const out = quartoOutput();
  out.clear(); out.show(true);
  out.appendLine(`$ quarto render ${rel}`);
  webview?.postMessage({ type: 'renderStatus', running: true });
  await new Promise((resolve) => {
    const child = spawn(quartoExecutable(), ['render', rel], { cwd, env: process.env });
    child.stdout.on('data', data => appendQuartoOutput('', data));
    child.stderr.on('data', data => appendQuartoOutput('', data));
    let settled = false;
    const finish = () => { if (!settled) { settled = true; resolve(); } };
    child.on('error', err => {
      webview?.postMessage({ type: 'renderStatus', running: false, success: false });
      vscode.window.showErrorMessage(`Could not run Quarto render: ${err.message || err}`);
      finish();
    });
    child.on('close', code => {
      const success = code === 0;
      webview?.postMessage({ type: 'renderStatus', running: false, success });
      if (success) vscode.window.showInformationMessage('Quarto render complete.');
      else {
        out.show(true);
        vscode.window.showErrorMessage(`Quarto render failed with code ${code}. See “QSD / Quarto” output.`);
      }
      finish();
    });
  });
}

async function uniqueTargetUri(directoryUri, requestedName) {
  const parsed = path.parse(requestedName || 'image.png');
  const safeStem = (parsed.name || 'image').replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '') || 'image';
  const ext = (parsed.ext || '.png').toLowerCase();
  let candidate = vscode.Uri.joinPath(directoryUri, `${safeStem}${ext}`);
  let index = 2;
  while (await uriExists(candidate)) {
    candidate = vscode.Uri.joinPath(directoryUri, `${safeStem}-${index}${ext}`);
    index++;
  }
  return candidate;
}

async function uriExists(uri) {
  try {
    await vscode.workspace.fs.stat(uri);
    return true;
  } catch {
    return false;
  }
}


async function discoverTemplates() {
  const configured = vscode.workspace.getConfiguration('quartoSlideDesigner').get('templateFolders', []);
  const templates = [];
  const seen = new Set();
  for (const raw of configured) {
    if (typeof raw !== 'string' || !raw.trim()) continue;
    const root = vscode.Uri.file(raw.trim());
    await collectTemplateAt(root, templates, seen);
    try {
      const entries = await vscode.workspace.fs.readDirectory(root);
      for (const [name, type] of entries) {
        if (!(type & vscode.FileType.Directory)) continue;
        await collectTemplateAt(vscode.Uri.joinPath(root, name), templates, seen);
      }
    } catch { /* invalid configured path is ignored until user edits settings */ }
  }
  templates.sort((a,b) => a.name.localeCompare(b.name));
  return templates;
}

async function collectTemplateAt(folder, templates, seen) {
  const manifestUri = vscode.Uri.joinPath(folder, 'template.json');
  if (!await uriExists(manifestUri)) return;
  try {
    const manifest = JSON.parse(Buffer.from(await vscode.workspace.fs.readFile(manifestUri)).toString('utf8'));
    const key = folder.toString();
    if (seen.has(key)) return;
    seen.add(key);
    templates.push({
      id: String(manifest.id || path.basename(folder.fsPath)),
      name: String(manifest.name || manifest.id || path.basename(folder.fsPath)),
      description: String(manifest.description || ''),
      defaultFile: String(manifest.defaultFile || 'talk.qmd'),
      version: String(manifest.version || manifest.templateVersion || '1'),
      slideCss: Array.isArray(manifest.slideCss) ? manifest.slideCss.map(String) : [],
      folder,
      manifest
    });
  } catch (err) {
    console.warn(`QSD: invalid template manifest ${manifestUri.fsPath}:`, err);
  }
}

async function addTemplateFolder() {
  const picked = await vscode.window.showOpenDialog({
    canSelectFiles: false,
    canSelectFolders: true,
    canSelectMany: false,
    openLabel: 'Add QSD Template Folder',
    title: 'Choose a template folder or a parent folder containing QSD templates'
  });
  if (!picked?.length) return null;
  const folder = picked[0].fsPath;
  const config = vscode.workspace.getConfiguration('quartoSlideDesigner');
  const existing = config.get('templateFolders', []);
  const next = [...new Set([...existing, folder])];
  await config.update('templateFolders', next, vscode.ConfigurationTarget.Global);
  return folder;
}

async function createQuartoTalk(context) {
  let templates = await discoverTemplates();
  if (!templates.length) {
    const choice = await vscode.window.showInformationMessage(
      'No external Quarto Slide Designer templates are registered yet.',
      'Add Template Folder', 'Cancel'
    );
    if (choice !== 'Add Template Folder') return;
    const added = await addTemplateFolder();
    if (!added) return;
    templates = await discoverTemplates();
  }
  if (!templates.length) {
    vscode.window.showErrorMessage('No valid QSD templates were found. A template folder must contain template.json.');
    return;
  }

  const pickedTemplate = await vscode.window.showQuickPick(
    templates.map(t => ({ label: t.name, description: t.description, detail: t.folder.fsPath, template: t })),
    { placeHolder: 'Choose a Quarto talk template', title: 'Create Quarto Talk' }
  );
  if (!pickedTemplate) return;

  const parentPick = await vscode.window.showOpenDialog({
    canSelectFiles: false, canSelectFolders: true, canSelectMany: false,
    openLabel: 'Create Talk Here', title: 'Choose the parent folder for the new talk'
  });
  if (!parentPick?.length) return;

  const suggested = sanitizeFolderName(pickedTemplate.template.id === 'jpl' ? 'jpl-talk' : 'quarto-talk');
  const projectName = await vscode.window.showInputBox({
    prompt: 'Folder name for the new Quarto talk', value: suggested,
    validateInput: value => {
      const clean = sanitizeFolderName(value);
      return clean && clean === value.trim() ? null : 'Use a simple folder name containing letters, numbers, spaces, dots, underscores, or hyphens.';
    }
  });
  if (!projectName) return;

  const targetRoot = vscode.Uri.joinPath(parentPick[0], projectName.trim());
  if (await uriExists(targetRoot)) {
    try {
      const contents = await vscode.workspace.fs.readDirectory(targetRoot);
      if (contents.length) throw new Error(`Destination is not empty: ${targetRoot.fsPath}`);
    } catch (err) {
      if (String(err.message || err).startsWith('Destination')) throw err;
    }
  }
  await vscode.workspace.fs.createDirectory(targetRoot);
  await copyTemplateContents(pickedTemplate.template.folder, targetRoot, true);
  await installRuntimeFiles(targetRoot, context);

  const qy = await firstExisting([vscode.Uri.joinPath(targetRoot, '_quarto.yml'), vscode.Uri.joinPath(targetRoot, '_quarto.yaml')]);
  if (qy) {
    const text = Buffer.from(await vscode.workspace.fs.readFile(qy)).toString('utf8');
    const updated = ensureRuntimeProjectYaml(text);
    if (updated !== text) await vscode.workspace.fs.writeFile(qy, Buffer.from(updated, 'utf8'));
  }

  const metaDir = vscode.Uri.joinPath(targetRoot, '.qsd');
  await vscode.workspace.fs.createDirectory(metaDir);
  const provenance = {
    template: pickedTemplate.template.id,
    templateName: pickedTemplate.template.name,
    templateVersion: pickedTemplate.template.version,
    qsdVersion: QSD_VERSION,
    sourceTemplate: pickedTemplate.template.folder.fsPath
  };
  await vscode.workspace.fs.writeFile(vscode.Uri.joinPath(metaDir, 'template.json'), Buffer.from(JSON.stringify(provenance, null, 2) + '\n', 'utf8'));

  // The talk is a standalone Quarto project. Always open it in its own VS Code
  // window so the source workspace (and any unsaved edits there) remains open.
  // Do not rely on a modal "Open Talk / Open Folder" prompt for this step.
  try {
    await vscode.commands.executeCommand('vscode.openFolder', targetRoot, { forceNewWindow: true });
  } catch (err) {
    // The talk has already been created successfully. If window creation fails,
    // leave all files in place and tell the user where to open them manually.
    vscode.window.showErrorMessage(
      `Created ${pickedTemplate.template.name} talk in ${targetRoot.fsPath}, but could not open a new VS Code window: ${err.message || err}`
    );
  }
}

function sanitizeFolderName(value) {
  return String(value || '').trim().replace(/[^A-Za-z0-9._ -]+/g, '-').replace(/\s+/g, '-').replace(/^-+|-+$/g, '');
}

async function copyTemplateContents(sourceDir, targetDir, isRoot = false) {
  const entries = await vscode.workspace.fs.readDirectory(sourceDir);
  for (const [name, type] of entries) {
    if (isRoot && name === 'template.json') continue;
    if (name === '.git' || name === '.DS_Store') continue;
    const src = vscode.Uri.joinPath(sourceDir, name);
    const dst = vscode.Uri.joinPath(targetDir, name);
    if (type & vscode.FileType.Directory) {
      await vscode.workspace.fs.createDirectory(dst);
      await copyTemplateContents(src, dst, false);
    } else if (type & vscode.FileType.File) {
      await vscode.workspace.fs.copy(src, dst, { overwrite: true });
    }
  }
}

async function firstQmdIn(root) {
  try {
    const entries = await vscode.workspace.fs.readDirectory(root);
    for (const [name, type] of entries) if ((type & vscode.FileType.File) && /\.qmd$/i.test(name)) return vscode.Uri.joinPath(root, name);
  } catch {}
  return null;
}

async function configureQsdMcp(context) {
  if (!vscode.workspace.isTrusted) {
    throw new Error('Trust the talk workspace before enabling local LLM authoring tools.');
  }
  const folders = vscode.workspace.workspaceFolders || [];
  if (!folders.length) throw new Error('Open the talk folder as a VS Code workspace before configuring MCP.');
  const activeFolder = vscode.window.activeTextEditor ? vscode.workspace.getWorkspaceFolder(vscode.window.activeTextEditor.document.uri) : null;
  let chosen = activeFolder || folders[0];
  if (folders.length > 1 && !activeFolder) {
    const pick = await vscode.window.showQuickPick(folders.map(f => ({label:f.name,description:f.uri.fsPath, folder:f})), {title:'Configure Slide Designer LLM Authoring',placeHolder:'Choose talk workspace'});
    if (!pick) return;
    chosen = pick.folder;
  }
  if (chosen.uri.scheme !== 'file') throw new Error('The QSD MCP server requires a local filesystem talk workspace.');
  // Native VS Code Copilot / Claude-compatible workspace MCP configuration.
  // The older .vscode/mcp.json with `servers` is deprecated.
  const configUri = vscode.Uri.joinPath(chosen.uri, '.mcp.json');
  let config = {mcpServers:{}};
  if (await uriExists(configUri)) {
    const contents = Buffer.from(await vscode.workspace.fs.readFile(configUri)).toString('utf8');
    try { config = JSON.parse(contents); }
    catch { throw new Error('Existing .mcp.json is invalid JSON. Fix it first; no changes were made.'); }
    if (!config || typeof config !== 'object' || Array.isArray(config)) throw new Error('Invalid MCP configuration object.');
    if (config.mcpServers !== undefined && (typeof config.mcpServers !== 'object' || !config.mcpServers || Array.isArray(config.mcpServers))) throw new Error('Existing MCP server definitions are not an object.');
  }
  config.mcpServers ||= {};
  const key = 'quarto-slide-designer';
  if (config.mcpServers[key]) {
    const choice = await vscode.window.showWarningMessage('This talk already defines a Quarto Slide Designer MCP server. Replace only that entry?', {modal:true}, 'Update QSD MCP');
    if (choice !== 'Update QSD MCP') return;
  }
  config.mcpServers[key] = {
    type:'stdio',
    command:'node',
    args:[path.join(context.extensionPath, 'mcp','server.js')],
    env:{QSD_PROJECT_ROOT:chosen.uri.fsPath},
    tools:['*']
  };
  // Preserve other MCP servers and settings. Do not enable a server without
  // an explicit user invocation of this command; the workspace owns config.
  await vscode.workspace.fs.writeFile(configUri, Buffer.from(JSON.stringify(config,null,2)+'\n','utf8'));
  const choice = await vscode.window.showInformationMessage('Slide Designer MCP tools configured for this talk. Open Chat: Open Customizations → MCP Servers to enable the server and verify a tool call. Requires Node.js on PATH.', 'Open MCP config');
  if (choice === 'Open MCP config') await vscode.window.showTextDocument(configUri,{preview:false});
}

function activate(context) {
  const cellsProvider=new CellEditorProvider(vscode,context);
  registerSlashCommands(vscode,context,(uri,column)=>cellsProvider.open(uri,{overview:true,column})
    .catch(async error=>{
      // If a custom editor cannot be opened, preserve the v4.3.0 standalone
      // Overview instead of removing slide navigation entirely.
      await openSlideOverview(vscode,context,uri,column).catch(()=>vscode.window.showErrorMessage(`Slide Overview: ${error.message||error}`));
    }));
  context.subscriptions.push(vscode.window.registerCustomEditorProvider(
    CellEditorProvider.viewType,cellsProvider,
    {webviewOptions:{retainContextWhenHidden:true},supportsMultipleEditorsPerDocument:false}
  ));
  context.subscriptions.push(vscode.commands.registerCommand('quartoSlideDesigner.v3.cells',async uri=>{
    try{
      const target=uri||vscode.window.activeTextEditor?.document?.uri;
      await cellsProvider.open(target,{column:vscode.ViewColumn.Active});
    }catch(error){vscode.window.showErrorMessage(`Slide Cells: ${error.message||error}`);}
  }));
  const provider = new QuartoSlideDesignerProvider(context);
  context.subscriptions.push(
    vscode.window.registerCustomEditorProvider(
      QuartoSlideDesignerProvider.viewType,
      provider,
      {
        webviewOptions: { retainContextWhenHidden: true },
        supportsMultipleEditorsPerDocument: false
      }
    )
  );

  context.subscriptions.push(
    vscode.commands.registerCommand('quartoSlideDesigner.v3.open', async () => {
      const editor = vscode.window.activeTextEditor;
      if (!editor) {
        vscode.window.showInformationMessage('Open a .qmd file first.');
        return;
      }
      await vscode.commands.executeCommand(
        'vscode.openWith',
        editor.document.uri,
        QuartoSlideDesignerProvider.viewType,
        vscode.ViewColumn.Active
      );
    })
  );


  context.subscriptions.push(
    vscode.commands.registerCommand('quartoSlideDesigner.v3.runtime', async () => {
      const editor = vscode.window.activeTextEditor;
      if (!editor || !editor.document.fileName.toLowerCase().endsWith('.qmd')) {
        vscode.window.showInformationMessage('Open a local .qmd file in the text editor first, or use the Setup button inside the designer.');
        return;
      }
      try {
        const result = await installOrUpdateRuntime(editor.document, context);
        vscode.window.showInformationMessage(result);
      } catch (err) {
        vscode.window.showErrorMessage(`Could not set up QSD support files: ${err.message || err}`);
      }
    })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand('quartoSlideDesigner.v3.addTemplateFolder', async () => {
      const folder = await addTemplateFolder();
      if (folder) vscode.window.showInformationMessage(`Added QSD template folder: ${folder}`);
    })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand('quartoSlideDesigner.v3.reloadTemplates', async () => {
      const templates = await discoverTemplates();
      vscode.window.showInformationMessage(`QSD found ${templates.length} external template${templates.length === 1 ? '' : 's'}.`);
    })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand('quartoSlideDesigner.v3.createTalk', async () => {
      try {
        await createQuartoTalk(context);
      } catch (err) {
        vscode.window.showErrorMessage(`Could not create Quarto talk: ${err.message || err}`);
      }
    })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand('quartoSlideDesigner.v3.configureMcp', async () => {
      try { await configureQsdMcp(context); }
      catch (err) { vscode.window.showErrorMessage(`Could not configure QSD MCP: ${err.message || err}`); }
    })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand('quartoSlideDesigner.v3.preview', async () => {
      const editor = vscode.window.activeTextEditor;
      if (!editor || !editor.document.fileName.toLowerCase().endsWith('.qmd')) {
        vscode.window.showInformationMessage('Open a local .qmd file in the text editor first, or use Preview inside the designer.');
        return;
      }
      try { await toggleQuartoPreview(editor.document, null); }
      catch (err) { vscode.window.showErrorMessage(`Could not toggle Quarto preview: ${err.message || err}`); }
    })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand('quartoSlideDesigner.v3.render', async () => {
      const editor = vscode.window.activeTextEditor;
      if (!editor || !editor.document.fileName.toLowerCase().endsWith('.qmd')) {
        vscode.window.showInformationMessage('Open a local .qmd file in the text editor first, or use Render inside the designer.');
        return;
      }
      try { await renderQuartoTalk(editor.document, null); }
      catch (err) { vscode.window.showErrorMessage(`Could not render Quarto talk: ${err.message || err}`); }
    })
  );
}

function deactivate() {}

function getNonce() {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let result = '';
  for (let i = 0; i < 32; i++) result += chars.charAt(Math.floor(Math.random() * chars.length));
  return result;
}

module.exports = { activate, deactivate };
