(() => {
  const vscode = acquireVsCodeApi();
  const CANVAS_W = 1280;
  const CANVAS_H = 720;
  const SNAP = 20;
  const CARD_TEMPLATES = [
    { id:'classic', title:'Classic Card', description:'Clean heading and body', glyph:'▤', content:'[Card heading]{.card-heading}\n\nDouble-click to edit this card.' },
    { id:'insight', title:'Key Insight', description:'Accent header for an important idea', glyph:'✦', content:'[Key Insight]{.card-heading}\n\nA concise observation with a clear implication.' },
    { id:'metric', title:'Metric', description:'Large result with supporting context', glyph:'↗', content:'[2.4×]{.card-heading}\n\n**Performance improvement**\n\nCompared with the baseline.' },
    { id:'claim', title:'Claim & Evidence', description:'Argument with supporting evidence', glyph:'◇', content:'[Assurance Claim]{.card-heading}\n\nThe controller never issues an unsafe command.\n\n**Evidence:** formal verification and tests.' },
    { id:'comparison', title:'Comparison', description:'Two aligned columns or stacked panels', glyph:'⇄', content:'[Comparison]{.card-heading}\n\n| Before | After |\n|:-------|:------|\n| Periodic communication | Event-triggered communication |' },
    { id:'process', title:'Process', description:'A short numbered workflow', glyph:'⑴', content:'[Verification Workflow]{.card-heading}\n\n1. Model\n2. Analyze\n3. Validate' },
    { id:'figure', title:'Figure & Caption', description:'Visual with a concise explanation', glyph:'▧', content:'[Figure / Result]{.card-heading}\n\n![Replace with your image](figures/your-figure.png)\n\n*Replace the path above with an image in your project, then describe what it demonstrates.*' },
    { id:'quote', title:'Quote', description:'Short quotation or cited statement', glyph:'❝', content:'[Research Observation]{.card-heading}\n\n> A system must be evaluated against its safety claims.\n\n— Attribution' }
  ];
  const BUILTIN_PALETTE = [
    { className:'qsd-color-red', hex:'#c80000', label:'Red' },
    { className:'qsd-color-dark-red', hex:'#8b0000', label:'Dark Red' },
    { className:'qsd-color-blue', hex:'#275cd7', label:'Blue' },
    { className:'qsd-color-dark-blue', hex:'#1f4e79', label:'Dark Blue' },
    { className:'qsd-color-teal', hex:'#0f766e', label:'Teal' },
    { className:'qsd-color-green', hex:'#147e3b', label:'Green' },
    { className:'qsd-color-orange', hex:'#d97706', label:'Orange' },
    { className:'qsd-color-gold', hex:'#b8860b', label:'Gold' },
    { className:'qsd-color-purple', hex:'#7c3aed', label:'Purple' },
    { className:'qsd-color-gray', hex:'#6b7280', label:'Gray' },
    { className:'qsd-color-dark-gray', hex:'#374151', label:'Dark Gray' },
    { className:'qsd-color-black', hex:'#111827', label:'Black' },
    { className:'qsd-color-white', hex:'#ffffff', label:'White' },
    { className:'qsd-color-light-gray', hex:'#f1f5f9', label:'Light Gray' },
    { className:'qsd-color-light-blue', hex:'#e8f2fe', label:'Light Blue' },
    { className:'qsd-color-light-green', hex:'#eaf7ef', label:'Light Green' },
    { className:'qsd-color-light-gold', hex:'#fff6db', label:'Light Gold' }
  ];
  const MATH_BLOCK_TYPES = {
    theorem:{label:'Theorem',prefix:'thm'}, lemma:{label:'Lemma',prefix:'lem'},
    proposition:{label:'Proposition',prefix:'prp'}, corollary:{label:'Corollary',prefix:'cor'},
    definition:{label:'Definition',prefix:'def'}, conjecture:{label:'Conjecture',prefix:'cnj'},
    example:{label:'Example',prefix:'exm'}, exercise:{label:'Exercise',prefix:'exr'},
    remark:{label:'Remark',prefix:'rem'}, solution:{label:'Solution',prefix:'sol'},
    proof:{label:'Proof',prefix:''}
  };
  function mathKindFromLabel(label, classes = []) {
    if (classes.includes('proof')) return 'proof';
    const prefix = String(label || '').replace(/^#/, '').split('-')[0];
    return Object.keys(MATH_BLOCK_TYPES).find(key => MATH_BLOCK_TYPES[key].prefix === prefix && prefix) || '';
  }
  function safeMathSlug(value) {
    return String(value || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'')
      .replace(/[^a-z0-9-]+/g,'-').replace(/-+/g,'-').replace(/^-|-$/g,'').slice(0,70) || 'result';
  }

  const FRAGMENT_EFFECTS = ['fade-up','fade-down','fade-left','fade-right','fade-out','fade-in-then-out','fade-in-then-semi-out','grow','shrink','semi-fade-out','strike','highlight-red','highlight-green','highlight-blue'];

  const els = Object.fromEntries([
    'themeFallbackStyle','presentationStyle','layoutRoot','slidesPane','propertiesPane','leftPaneSplitter','rightPaneSplitter','contentEditorPane','contentEditorTitle','contentEditorTextarea','contentEditorHint','closeContentEditorBtn','slidesTabBtn','todosTabBtn','todoCountBadge','slidesTabContent','todosTabContent','todoSummary','todoList','slideList','stageSlideLabel','stageSlideMeta','editStageContentBtn','stageViewport','stageSizer','slideCanvas','slideTitle','flowLayer','objectsLayer','selectionMarquee','preservedBadge','commentBadge','dropOverlay',
    'propertiesTabBtn','drawTabBtn','notesTabBtn','propertiesTabContent','drawTabContent','notesTabContent','speakerNotesInput','drawToolStatus',
    'slidePropertiesSection','textColorContextMenu','textColorContextSwatches','contextColorCustomInput','contextColorApplyBtn','slideTypeInput','slideTitleLabel','slideTitleInput','slideCommentInput','bodyFontSizeModeInput','bodyFontSizeInput','editNormalContentBtn','editObjectContentBtn','textColorTools','textPaletteInput','textColorInput','applyTextColorBtn','normalProperties','normalContentInput','multiProperties','multiSelectionCount','multiFragmentInput','multiFragmentIndexInput','multiFragmentEffectInput','multiOpacityInput','multiFontSizeField','multiFontSizeInput','multiSequenceStartInput','multiSequenceBtn','objectProperties','selectedType','xInput','yInput','wInput','hInput','xLabel','yLabel','wLabel','hLabel',
    'fontSizeField','fontSizeInput','fitTextField','fitTextInput','opacityField','opacityInput','languageField','languageInput','contentField','contentLabel','contentInput','contentHint','imageActions','pickImageBtn','drawioActions','openDrawioBtn','chartActions','editChartBtn',
    'arrowFields','arrowWidthInput','arrowPaletteInput','arrowColorInput','arrowStartInput','arrowEndInput','arrowConnectorInput','arrowStyleInput','arrowAttachHint','shapeFields','shapeTypeInput','shapeFillModeInput','shapeStrokeModeInput','shapeFillPaletteInput','shapeStrokePaletteInput','shapeFillInput','shapeStrokeInput','shapeStrokeWidthInput','shapeOpacityInput','galleryOverlay','galleryTitle','galleryItems','galleryCloseBtn','addMathBlockBtn','cardTemplateInput','comparisonLayoutField','comparisonLayoutInput','mathBlockFields','mathTypeInput','mathTitleInput','mathLabelInput','mathLabelHint','cardFields','cardBackgroundPaletteInput','cardBackgroundInput','cardHeadingPaletteInput','cardHeadingColorInput','calloutFields','calloutTypeInput','calloutTitleInput','calloutAppearanceInput','calloutIconInput','fragmentFields','fragmentInput','fragmentDetails','fragmentIndexInput','fragmentEffectInput',
    'gridToggle','snapToggle','leftPaneToggle','rightPaneToggle','zoomOutBtn','zoomFitBtn','zoomLabel','zoomInBtn','addSlideBtn','addSectionBtn','moveSlideUpBtn','moveSlideDownBtn','duplicateSlideBtn','deleteSlideBtn','importSlideBtn','visibilityBtn','previewBtn','renderBtn','addTextBtn','addCardBtn','addCalloutBtn','addImageBtn','addDrawioBtn','addChartBtn','scientificLayoutsBtn','addArrowBtn','addEquationBtn','addCodeBtn','addTableBtn','editTableBtn','addDotBtn','addMermaidBtn','drawRectBtn','drawRoundRectBtn','drawEllipseBtn','drawLineBtn',
    'duplicateBtn','deleteBtn','duplicateSelectionBtn','deleteSelectionBtn','alignLeftBtn','alignCenterBtn','alignRightBtn','alignTopBtn','alignMiddleBtn','alignBottomBtn','distributeHBtn','distributeVBtn','runtimeBtn','sourceBtn','insertColumnsBtn','insertBulletBtn','insertTableFlowBtn','insertEquationFlowBtn','insertCodeFlowBtn',
    'sourceDrawerToggle','sourceDrawerBody','sourceSnapshot','applySourceBtn','statusText','saveIndicator','saveNowBtn','saveDraftAsBtn','resolveConflictBtn',
    'chartGalleryOverlay','chartGalleryItems','chartGalleryCloseBtn','scientificLayoutOverlay','scientificLayoutItems','scientificLayoutCloseBtn','chartEditorOverlay','chartEditorCloseBtn','chartEditorTitle','chartEditorType','chartEditorXLabel','chartEditorYLabel','chartEditorXKey','chartEditorValueKey','chartEditorGroupKey','chartEditorSeries','chartEditorBins','chartXMin','chartXMax','chartYMin','chartYMax','chartEditorData','chartEditorJson','chartFontTitle','chartFontSubtitle','chartFontAxis','chartFontTick','chartFontLegend','chartFontValue','chartLayoutCategoryWidth','chartLayoutLegendColumns','chartEditorAdvancedToggle','chartEditorError','chartEditorSaveBtn','insertCitationFlowBtn','insertCitationObjectBtn','citationOverlay','citationStyleLabel','citationCloseBtn','citationSearchInput','citationWarnings','citationResults','citationSelectionCount','citationInsertBtn'
  ].map(id => [id, document.getElementById(id)]));

  let resourceBase = '';
  // Keep file revisions outside the QMD model: image saves never mutate source.
  const imageRevisions = new Map();
  let previewTheme = {};
  let previewCss = '';
  let model = emptyModel();
  let selectedSlideIndex = 0;
  let selectedObjectId = null;
  let selectedObjectIds = new Set();
  let scale = 1;
  let zoomMode = 'fit';
  let zoomPercent = 100;
  let leftPaneVisible = true;
  let rightPaneVisible = true;
  let leftPaneWidth = 250;
  let rightPaneWidth = 320;
  let rightPaneMode = 'properties';
  let leftPaneMode = 'slides';
  let citationMap = {};
  let bibliographyEntries = [];
  let citationWarnings = [];
  let citationCitedKeys = new Set();
  let citationStyle = '';
  let citationPickerTarget = null;
  let recentCitationEditor = null;
  let selectedCitationKeys = new Set();
  let pendingDrawioDelete = null;
  let currentChartEditor = null;
  let chartEditAdvanced = false;
  let pendingDrawioTrash = null;
  let drawioDeleteSequence = 0;
  let templateColors = [];
  const collapsedSections = new Set();
  let drawTool = null;
  let previewRunning = false;
  let renderRunning = false;
  let externalVersion = -1;
  let hostBaseSource = null;
  let modelBaseline = null;
  let diskSaved = false;
  let inFlightWrite = null;
  let deferredSource = null;
  let sourceConflict = false;
  let writeSerial = 0;
  let draftSaveError = '';
  let draftSaveInProgress = false;
  let nextId = 1;
  let contentEditorOpen = false;
  let contentEditorTargetKey = '';
  // Object nodes are rebuilt when selection changes. Relying on the browser's
  // native dblclick event therefore fails because the first click can destroy
  // the event target before the second click arrives. Keep a tiny model-level
  // double-activation tracker instead.
  let lastObjectActivationId = '';
  let lastObjectActivationAt = 0;
  const DOUBLE_ACTIVATION_MS = 500;
  const dotPreviewState = new Map();
  const dotSourceByKey = new Map();

  const saved = vscode.getState() || {};
  let recoveryDraft = saved.recoveryDraft;
  els.gridToggle.checked = saved.grid !== false;
  els.snapToggle.checked = saved.snap !== false;
  zoomMode = saved.zoomMode === 'manual' ? 'manual' : 'fit';
  zoomPercent = clamp(numberOr(saved.zoomPercent, 100), 25, 250);
  leftPaneVisible = saved.leftPaneVisible !== false;
  rightPaneVisible = saved.rightPaneVisible !== false;
  leftPaneWidth = clamp(numberOr(saved.leftPaneWidth, 250), 195, 1600);
  rightPaneWidth = clamp(numberOr(saved.rightPaneWidth, 320), 240, 560);
  applyPaneWidths();
  rightPaneMode = ['draw','notes'].includes(saved.rightPaneMode) ? saved.rightPaneMode : 'properties';
  leftPaneMode = saved.leftPaneMode === 'todos' ? 'todos' : 'slides';
  contentEditorOpen = false; // Content lives in the Properties panel since V4.1.1.
  updateGridClass();
  updatePaneVisibility(false);
  setRightPaneMode(rightPaneMode, false, false);
  setLeftPaneMode(leftPaneMode, false);
  updateContentEditorVisibility(false);

  window.addEventListener('message', (event) => {
    const message = event.data;

    if (message.type === 'importSource') {
      const parsed = parseDocument(message.source || '');
      if (!parsed.slides.length) { vscode.postMessage({type:'showError', message:'No slides found'}); return; }
      showImportPicker(parsed.slides, message.sourcePath, message.thumbnails || {});
      return;
    }
    if (message.type === 'pasteSlideData') {
      importSlideData(message.slide, message.sourcePath);
      return;
    }
    if (message.type === 'importAssetsError') { vscode.postMessage({type:'showError', message:message.error}); return; }
    if (message.type === 'importAssetsDone') {
      const slide = message.slide;
      if (!slide || !Array.isArray(slide.objects)) return;
      // Replace only image URLs, never arbitrary source text.
      const replacePaths = value => String(value || '').replace(/!\[([^\]]*)\]\(([^)]+)\)/g, (full, alt, path) =>
        `![${alt}](${message.mappings?.[path] || path})`);
      slide.flowContent = replacePaths(slide.flowContent);
      slide.objects.forEach(o => {
        if (o.type === 'image' || o.type === 'drawio' || o.type === 'chart') {
          o.content = message.mappings?.[o.content] || o.content;
          if(o.type==='chart') o.chartSpec=message.mappings?.[o.chartSpec] || o.chartSpec;
        }
        else if (typeof o.content === 'string') o.content = replacePaths(o.content);
        o.id = `obj-${nextId++}`;
      });
      slide.objects.filter(o=>o.type==='mathblock' && o.mathKind !== 'proof').forEach(o=>{o.mathLabel=uniqueMathLabel(o.mathKind,o.mathLabel || o.mathTitle, o.id);});
      // Cross-object attachment IDs should not point at objects in the destination.
      slide.objects.filter(o => o.type === 'arrow').forEach(o => {o.startAttach=null; o.endAttach=null;});
      model.slides.splice(selectedSlideIndex + 1, 0, slide);
      selectedSlideIndex++; clearSelection(); renderAll(); syncNow();
      return;
    }
    if (message.type === 'chartCreated' && typeof message.path === 'string') {
      addObject('chart',{path:message.path,specPath:message.specPath});
      vscode.postMessage({type:'loadChart',specPath:message.specPath});
      return;
    }
    if (message.type === 'chartLoaded') {openChartEditor(message);return;}
    if (message.type === 'chartSaved') {closeChartEditor();return;}
    if (message.type === 'scientificLayoutCreated') {insertScientificLayout(message.layout,message.assets);return;}
    if (message.type === 'drawioCreated' && typeof message.path === 'string') {
      addObject('drawio', {path:message.path});
      return;
    }
    if (message.type === 'drawioDeleteDecision') {
      if (!pendingDrawioDelete || message.requestId !== pendingDrawioDelete.requestId) return;
      const {slide, ids, assets} = pendingDrawioDelete;
      pendingDrawioDelete = null;
      if (message.mode === 'cancel' || !['trash','keep'].includes(message.mode)) return;
      if (slide !== currentSlide()) {
        vscode.postMessage({type:'showError',message:'Slide changed during deletion; no objects removed.'});
        return;
      }
      const stillThere = new Set(slide.objects.map(o => o.id));
      if (ids.some(id => !stillThere.has(id))) return;
      if (message.mode === 'trash') pendingDrawioTrash = [...(pendingDrawioTrash || []), {requestId:message.requestId}];
      removeSelectedObjectsByIds(new Set(ids));
      return;
    }
    if (message.type === 'imageImported'  && typeof message.path === 'string') {
      addImportedImage(message.path, message.x, message.y, message.mode, message.objectId);
      return;
    }
    if (message.type === 'imageChanged' && typeof message.resourceUrl === 'string') {
      refreshChangedImage(message.resourceUrl, message.revision);
      return;
    }

    if (message.type === 'runtimeStatus') {
      els.runtimeBtn.textContent = message.installed ? `Setup ✓ ${message.version || ''}`.trim() : 'Setup';
      els.runtimeBtn.classList.toggle('runtime-missing', !message.installed);
      return;
    }

    if (message.type === 'previewStatus') {
      previewRunning = !!message.running;
      els.previewBtn.textContent = previewRunning ? 'Stop Preview' : 'Live Preview';
      els.previewBtn.classList.toggle('active-process', previewRunning);
      els.previewBtn.disabled = false;
      return;
    }

    if (message.type === 'renderStatus') {
      renderRunning = !!message.running;
      els.renderBtn.textContent = renderRunning ? 'Rendering…' : 'Render Once';
      els.renderBtn.disabled = renderRunning;
      return;
    }

    if (message.type === 'dotPreview') {
      const key = String(message.key || '');
      if (key) {
        dotPreviewState.set(key, message.error ? { error: String(message.error) } : { svgBase64: String(message.svgBase64 || '') });
        applyDotPreviewResult(key);
      }
      return;
    }

    if (message.type === 'citationData' || message.type === 'citationMap') {
      citationMap = message.citationMap || {};
      if (message.type === 'citationData') {
        bibliographyEntries = Array.isArray(message.entries) ? message.entries : [];
        citationWarnings = Array.isArray(message.warnings) ? message.warnings : [];
        citationCitedKeys = new Set(message.cited || []);
        citationStyle = message.style || '';
        if (!els.citationOverlay.classList.contains('hidden')) renderCitationPicker();
      }
      renderFlow();
      renderSlideList(); // Citation style changes also refresh the miniature slide previews.
      for (const obj of currentSlide()?.objects || []) refreshObjectPreview(obj);
      return;
    }

    if (message.type === 'sourceAck' || message.type === 'sourceWriteFailed' || message.type === 'sourceConflict') {
      // The host can coalesce several keystrokes into a single disk write.
      // Only the reply for the newest submitted canvas can settle this view.
      if (!inFlightWrite || message.requestId !== inFlightWrite.requestId) return;
      const writtenDraft = inFlightWrite.source;
      inFlightWrite = null;
      const latest = deferredSource && deferredSource.version > message.version ? deferredSource : message;
      deferredSource = null;

      if (message.type !== 'sourceAck') {
        pendingDrawioTrash = null;
        sourceConflict = message.type === 'sourceConflict';
        draftSaveError = message.reason || message.error || 'Saving failed';
        if (!message.applied) {
          // The draft is still private. Retry against its original ancestor,
          // or preserve both versions for a genuine overlapping edit.
          els.sourceSnapshot.value = writtenDraft;
          els.sourceDrawerBody.classList.remove('hidden');
          els.sourceDrawerToggle.textContent = 'Source snapshot ▾';
          updateStatus();
          vscode.postMessage({type:'showError',message:sourceConflict
            ? 'Overlapping edits need review. Use Resolve Conflict to keep a copy and reload.'
            : draftSaveError + ' Use Save Now to retry.'});
          return;
        }
        vscode.postMessage({type:'showError',message:draftSaveError + ' Use Save Now to retry.'});
      } else {
        draftSaveError = '';
      }
      acceptSnapshot(latest, writtenDraft);
      if (message.type === 'sourceAck' && latest === message && message.diskSaved &&
          pendingDrawioTrash?.length && sameText(message.source, writtenDraft)) {
        for (const pending of pendingDrawioTrash) {
          vscode.postMessage({type:'finalizeDrawioDelete', requestId:pending.requestId, baseVersion:message.version, source:message.source});
        }
        pendingDrawioTrash = null;
      }
      return;
    }
    if (message.type === 'documentSaved') {
      if (!sourceConflict && !inFlightWrite && message.version >= externalVersion &&
          hostBaseSource !== null && serializeDocument(model) === modelBaseline) {
        draftSaveError = '';
        acceptSnapshot({...message, diskSaved:message.diskSaved !== false});
      }
      if (message.explicit && message.diskSaved && !inFlightWrite)
        vscode.postMessage({type:'showInfo',message:'Presentation saved to disk.'});
      return;
    }
    if (message.type === 'documentSaveFailed') {
      draftSaveError = message.error || 'Could not save presentation';
      vscode.postMessage({type:'showError',message:draftSaveError});
      updateStatus();
      return;
    }
    if (message.type === 'draftSaved') {
      draftSaveInProgress = false;
      vscode.postMessage({type:'showInfo',message:`Recovery draft saved: ${message.path}. The original .qmd was not overwritten.`});
      updateStatus();
      return;
    }
    if (message.type === 'draftSaveCancelled' || message.type === 'draftSaveFailed') {
      draftSaveInProgress = false;
      updateStatus();
      return;
    }
    if (message.type === 'sourceReload') {
      inFlightWrite = null;
      deferredSource = null;
      sourceConflict = false;
      draftSaveError = '';
      hostBaseSource = null;
      acceptSnapshot(message);
      if (message.recoveryPath) vscode.postMessage({type:'showInfo',message:'Recovered Designer draft: '+message.recoveryPath});
      return;
    }
    if (message.type !== 'source' || typeof message.source !== 'string') return;
    if (message.version < externalVersion) return;
    resourceBase = message.resourceBase || resourceBase;
    previewTheme = message.previewTheme || previewTheme || {};
    previewCss = typeof message.previewCss === 'string' ? message.previewCss : previewCss;
    applyPresentationCss();
    applyPreviewTheme();
    requestAnimationFrame(updateTemplatePalette);

    if (sourceConflict) return;
    if (inFlightWrite) {
      if (!deferredSource || message.version >= deferredSource.version) deferredSource = message;
      return;
    }
    if (draftSaveError && serializeDocument(model) !== modelBaseline) return;
    acceptSnapshot(message);
  });

  function sameText(a, b) {
    return a === b || a.replace(/\r\n/g, '\n') === b.replace(/\r\n/g, '\n');
  }

  function acceptSnapshot(message, writtenDraft = null) {
    const previous = hostBaseSource;
    hostBaseSource = message.source;
    externalVersion = message.version;
    diskSaved = message.diskSaved;
    // An echo of our own write must leave the selection and caret alone.
    if (writtenDraft !== null && sameText(message.source, writtenDraft)) {
      modelBaseline = writtenDraft;
      updateStatus();
      return;
    }
    if (writtenDraft === null && previous === message.source) {
      updateStatus();
      return;
    }
    const oldTitle = model.slides[selectedSlideIndex]?.title;
    model = parseDocument(message.source);
    // Calculate connector positions before taking the baseline so visiting
    // another slide with attached arrows cannot create a private draft.
    for (const slide of model.slides) refreshAttachedArrows(slide);
    // The visual serializer may normalize Markdown or assign object IDs.
    // Its output is a comparison baseline, never evidence of a local edit.
    modelBaseline = serializeDocument(model);
    if (recoveryDraft) {
      // Consume once, including when a write finished during a webview reload.
      const draft = recoveryDraft;
      recoveryDraft = null;
      if (!sameText(draft, message.source) && !sameText(draft, modelBaseline)) {
        vscode.postMessage({type:'keepDraft',source:draft});
        model = parseDocument(draft);
        sourceConflict = true;
        draftSaveError = 'Previous unsaved draft restored — use Save Draft As';
        els.sourceDrawerBody.classList.remove('hidden');
        els.sourceDrawerToggle.textContent = 'Source snapshot ▾';
        vscode.postMessage({type:'showError',message:'Recovered an unsaved design. Use Resolve Conflict to save a copy and reload the latest presentation.'});
      }
    }
    selectedSlideIndex = Math.min(selectedSlideIndex, Math.max(0, model.slides.length - 1));
    if (oldTitle) {
      const same = model.slides.findIndex(s => s.title === oldTitle);
      if (same >= 0) selectedSlideIndex = same;
    }
    clearSelection();
    renderAll();
  }

  window.addEventListener('blur', () => {
    if (inFlightWrite) vscode.postMessage({type:'flushSource'});
  });
  vscode.postMessage({ type: 'ready' });
  new ResizeObserver(() => updateScale(false)).observe(els.stageViewport);
  new ResizeObserver(() => updateThumbnailScales()).observe(els.slideList);
  initPaneSplitters();

  els.gridToggle.addEventListener('change', () => { updateGridClass(); persistUiState(); });
  els.snapToggle.addEventListener('change', persistUiState);
  els.leftPaneToggle.addEventListener('click', () => { leftPaneVisible = !leftPaneVisible; updatePaneVisibility(true); persistUiState(); });
  els.rightPaneToggle.addEventListener('click', () => { rightPaneVisible = !rightPaneVisible; updatePaneVisibility(true); persistUiState(); });
  els.slidesTabBtn.addEventListener('click', () => setLeftPaneMode('slides'));
  els.todosTabBtn.addEventListener('click', () => setLeftPaneMode('todos'));
  els.propertiesTabBtn.addEventListener('click', () => setRightPaneMode('properties'));
  els.drawTabBtn.addEventListener('click', () => setRightPaneMode('draw'));
  els.notesTabBtn.addEventListener('click', () => setRightPaneMode('notes'));
  els.closeContentEditorBtn.addEventListener('click', closeContentEditor);
  els.editNormalContentBtn.addEventListener('click', () => { clearSelection(); renderCanvas(); renderProperties(); openContentEditor(); });
  els.editStageContentBtn.addEventListener('click', () => { clearSelection(); renderCanvas(); renderProperties(); openContentEditor(); });
  els.editObjectContentBtn.addEventListener('click', openContentEditor);
  els.zoomOutBtn.addEventListener('click', () => zoomBy(-10));
  els.zoomInBtn.addEventListener('click', () => zoomBy(10));
  els.zoomFitBtn.addEventListener('click', () => { zoomMode = 'fit'; updateScale(true); persistUiState(); });

  els.alignLeftBtn.addEventListener('click', () => alignSelection('left'));
  els.alignCenterBtn.addEventListener('click', () => alignSelection('center'));
  els.alignRightBtn.addEventListener('click', () => alignSelection('right'));
  els.alignTopBtn.addEventListener('click', () => alignSelection('top'));
  els.alignMiddleBtn.addEventListener('click', () => alignSelection('middle'));
  els.alignBottomBtn.addEventListener('click', () => alignSelection('bottom'));
  els.distributeHBtn.addEventListener('click', () => distributeSelection('horizontal'));
  els.distributeVBtn.addEventListener('click', () => distributeSelection('vertical'));
  els.multiFragmentInput.addEventListener('change', applyMultiFragmentEnabled);
  els.multiFragmentIndexInput.addEventListener('change', applyMultiFragmentIndex);
  els.multiFragmentEffectInput.addEventListener('change', applyMultiFragmentEffect);
  els.multiOpacityInput.addEventListener('change', applyMultiOpacity);
  els.multiFontSizeInput.addEventListener('change', applyMultiFontSize);
  els.multiSequenceBtn.addEventListener('click', sequenceSelectedFragments);
  els.previewBtn.addEventListener('click', () => { els.previewBtn.disabled = true; vscode.postMessage({ type: 'togglePreview' }); });
  els.renderBtn.addEventListener('click', () => { if (!renderRunning) vscode.postMessage({ type: 'renderTalk' }); });
  els.addSlideBtn.addEventListener('click', addSlide);
  els.addSectionBtn.addEventListener('click', addSection);
  els.moveSlideUpBtn.addEventListener('click', () => moveSlide(-1));
  els.moveSlideDownBtn.addEventListener('click', () => moveSlide(1));
  els.duplicateSlideBtn.addEventListener('click', duplicateSlide);
  els.deleteSlideBtn.addEventListener('click', deleteSlide);
  els.importSlideBtn.addEventListener('click', () => vscode.postMessage({ type: 'importSlide' }));
  els.visibilityBtn.addEventListener('click', cycleSlideVisibility);
  els.addTextBtn.addEventListener('click', () => addObject('textbox'));
  els.addCardBtn.addEventListener('click', () => openTemplateGallery('card'));
  els.addMathBlockBtn.addEventListener('click', () => openTemplateGallery('mathblock'));
  els.galleryCloseBtn.addEventListener('click', closeTemplateGallery);
  els.galleryOverlay.addEventListener('pointerdown', e => { if (e.target === els.galleryOverlay) closeTemplateGallery(); });
  els.cardTemplateInput.addEventListener('change', () => {
    const obj = selectedObject(); if (!obj || obj.type !== 'card') return;
    obj.cardTemplate = CARD_TEMPLATES.some(t => t.id === els.cardTemplateInput.value) ? els.cardTemplateInput.value : 'classic';
    renderCanvas(); renderProperties(); scheduleSync();
  });
  els.comparisonLayoutInput.addEventListener('change', () => {
    const obj = selectedObject();
    if (!obj || obj.type !== 'card' || obj.cardTemplate !== 'comparison') return;
    obj.comparisonLayout = els.comparisonLayoutInput.value === 'stacked' ? 'stacked' : 'side-by-side';
    renderCanvas(); renderProperties(); scheduleSync();
  });
  els.mathTypeInput.addEventListener('change', () => {
    const obj = selectedObject(); if (!obj || obj.type !== 'mathblock') return;
    const kind = els.mathTypeInput.value;
    if (!MATH_BLOCK_TYPES[kind]) return;
    obj.mathKind = kind;
    obj.mathLabel = kind === 'proof' ? '' : uniqueMathLabel(kind, obj.mathTitle || 'result', obj.id);
    renderCanvas(); renderProperties(); scheduleSync();
  });
  els.mathTitleInput.addEventListener('input', () => {
    const obj = selectedObject(); if (!obj || obj.type !== 'mathblock') return;
    obj.mathTitle = els.mathTitleInput.value;
    refreshObjectPreview(obj); scheduleSync();
  });
  els.mathLabelInput.addEventListener('change', () => {
    const obj = selectedObject(); if (!obj || obj.type !== 'mathblock' || obj.mathKind === 'proof') return;
    const candidate = els.mathLabelInput.value.trim().replace(/^#/, '').toLowerCase();
    const prefix = MATH_BLOCK_TYPES[obj.mathKind].prefix + '-';
    const legal = new RegExp('^' + prefix + '[a-z0-9][a-z0-9-]*$').test(candidate);
    obj.mathLabel = legal && !mathLabelInUse(candidate, obj.id)
      ? candidate : uniqueMathLabel(obj.mathKind, candidate.startsWith(prefix) ? candidate.slice(prefix.length) : (obj.mathTitle || 'result'), obj.id);
    renderCanvas(); renderProperties(); scheduleSync();
  });
  els.addCalloutBtn.addEventListener('click', () => addObject('callout'));
  els.addImageBtn.addEventListener('click', () => vscode.postMessage({ type: 'pickImage', mode: 'add' }));
  els.addDrawioBtn.addEventListener('click', () => vscode.postMessage({type:'createDrawio'}));
  els.addChartBtn.addEventListener('click', showChartGallery);
  els.scientificLayoutsBtn.addEventListener('click', showScientificLayoutGallery);
  els.chartGalleryCloseBtn.addEventListener('click',()=>els.chartGalleryOverlay.classList.add('hidden'));
  els.scientificLayoutCloseBtn.addEventListener('click',()=>els.scientificLayoutOverlay.classList.add('hidden'));
  els.editChartBtn.addEventListener('click',()=>{ const o=selectedObject(); if(o?.type==='chart') vscode.postMessage({type:'loadChart',specPath:o.chartSpec}); });
  els.chartEditorCloseBtn.addEventListener('click',closeChartEditor);
  els.chartEditorType.addEventListener('change',updateChartAxisControls);
  els.chartEditorAdvancedToggle.addEventListener('change',()=>{chartEditAdvanced=els.chartEditorAdvancedToggle.checked;els.chartEditorJson.classList.toggle('hidden',!chartEditAdvanced);els.chartEditorData.classList.toggle('hidden',chartEditAdvanced);});
  els.chartEditorSaveBtn.addEventListener('click',saveChartEditor);
  els.openDrawioBtn.addEventListener('click', () => { const obj=selectedObject(); if(obj?.type==='drawio') vscode.postMessage({type:'openDrawio',path:obj.content}); });
  els.addArrowBtn.addEventListener('click', () => setDrawTool('arrow'));
  els.drawLineBtn.addEventListener('click', () => setDrawTool('line'));
  els.drawRectBtn.addEventListener('click', () => setDrawTool('rectangle'));
  els.drawRoundRectBtn.addEventListener('click', () => setDrawTool('roundrect'));
  els.drawEllipseBtn.addEventListener('click', () => setDrawTool('ellipse'));
  els.addEquationBtn.addEventListener('click', () => addObject('equation'));
  els.addCodeBtn.addEventListener('click', () => addObject('code'));
  els.addTableBtn.addEventListener('click', () => { addObject('table'); openContentEditor(); });
  els.editTableBtn.addEventListener('click', editTableGrid);
  els.addDotBtn.addEventListener('click', () => {
    addObject('code'); const o=selectedObject(); if(!o) return;
    o.language='dot'; o.content='digraph G {\n  A -> B;\n}'; renderAll(); syncNow(); openContentEditor();
  });
  els.addMermaidBtn.addEventListener('click', () => {
    addObject('code'); const o=selectedObject(); if(!o) return;
    o.language='mermaid'; o.content='flowchart LR\n  A --> B'; renderAll(); syncNow(); openContentEditor();
  });
  els.duplicateBtn.addEventListener('click', duplicateSelectedObject);
  els.deleteBtn.addEventListener('click', deleteSelectedObject);
  els.duplicateSelectionBtn.addEventListener('click', duplicateSelection);
  els.deleteSelectionBtn.addEventListener('click', deleteSelection);
  els.runtimeBtn.addEventListener('click', () => vscode.postMessage({ type: 'installRuntime' }));
  els.sourceBtn.addEventListener('click', () => vscode.postMessage({ type: 'openTextEditor', slideIndex: selectedSlideIndex }));
  els.saveNowBtn.addEventListener('click', saveNow);
  els.resolveConflictBtn.addEventListener('click',()=>{
    if(sourceConflict)vscode.postMessage({type:'resolveDesignerConflict',draft:serializeDocument(model)});
  });
  els.saveDraftAsBtn.addEventListener('click', saveDraftAs);
  document.addEventListener('keydown', event => {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's' && !event.shiftKey) {
      event.preventDefault(); event.stopPropagation(); saveNow();
    }
  }, true);
  els.pickImageBtn.addEventListener('click', () => vscode.postMessage({ type: 'pickImage', mode: 'replace', objectId: selectedObjectId }));

  els.slideTypeInput.addEventListener('change', () => {
    const slide = currentSlide();
    if (!slide) return;
    slide.level = Number(els.slideTypeInput.value) === 1 ? 1 : 2;
    renderSlideTitle();
    renderFlow();
    renderSlideList();
    renderProperties();
    scheduleSync();
  });

  els.slideTitleInput.addEventListener('input', () => {
    const slide = currentSlide();
    if (!slide) return;
    slide.title = els.slideTitleInput.value;
    renderSlideTitle();
    renderSlideList();
    scheduleSync();
  });

  els.slideCommentInput.addEventListener('input', () => {
    const slide = currentSlide();
    if (!slide) return;
    slide.comment = els.slideCommentInput.value;
    renderCommentBadge();
    renderSlideList();
    scheduleSync();
  });

  els.speakerNotesInput.addEventListener('input', () => {
    const slide = currentSlide();
    if (!slide) return;
    slide.notes = els.speakerNotesInput.value;
    renderSlideList(); // Update the speaker-note badge immediately.
    scheduleSync();
  });

  els.textPaletteInput.addEventListener('change', () => {
    const entry = templateColors.find(c => c.className === els.textPaletteInput.value);
    if (entry?.hex) els.textColorInput.value = entry.hex;
  });
  els.applyTextColorBtn.addEventListener('click', applySelectedTextColor);

  els.normalContentInput.addEventListener('input', () => {
    const slide = currentSlide();
    if (!slide) return;
    slide.flowContent = els.normalContentInput.value;
    renderFlow();
    refreshCurrentSlideThumbnail();
    scheduleSync();
  });

  els.bodyFontSizeModeInput.addEventListener('change', applyBodyFontSizeInputs);
  els.bodyFontSizeInput.addEventListener('change', applyBodyFontSizeInputs);
  els.contentEditorTextarea.addEventListener('input', applyContentEditorInput);

  els.insertColumnsBtn.addEventListener('click', () => appendNormal(`:::: {.columns}\n\n::: {.column width="48%"}\n\nLeft column.\n\n:::\n\n::: {.column width="48%"}\n\nRight column.\n\n:::\n\n::::`));
  els.insertBulletBtn.addEventListener('click', () => appendNormal(`- First point\n- Second point\n- Third point`));
  els.insertTableFlowBtn.addEventListener('click', () => appendNormal(`| Column 1 | Column 2 | Column 3 |\n|:---------|:--------:|---------:|\n| Value 1  | Value 2  | Value 3  |\n| Value 4  | Value 5  | Value 6  |`));
  els.insertEquationFlowBtn.addEventListener('click', () => appendNormal(`$$\nE = mc^2\n$$`));
  els.insertCodeFlowBtn.addEventListener('click', () => appendNormal('```python\n# code\nprint("hello")\n```'));
  els.insertCitationFlowBtn.addEventListener('click', () => openCitationPicker(els.normalContentInput));
  els.insertCitationObjectBtn.addEventListener('click', () => openCitationPicker(els.contentInput));

  for (const input of [els.xInput, els.yInput, els.wInput, els.hInput, els.fontSizeInput]) {
    input.addEventListener('change', applyGeometryInputs);
  }
  els.fitTextInput.addEventListener('change', () => {
    const obj = selectedObject();
    if (!obj) return;
    obj.fitText = els.fitTextInput.checked;
    renderCanvas();
    scheduleSync();
  });
  els.opacityInput.addEventListener('change', () => {
    const obj = selectedObject(); if (!obj) return;
    obj.opacity = clamp(numberOr(els.opacityInput.value, obj.opacity ?? 100), 0, 100);
    obj.opacityExplicit = true;
    renderCanvas(); renderProperties(); scheduleSync();
  });
  els.languageInput.addEventListener('input', () => {
    const obj = selectedObject();
    if (!obj || obj.type !== 'code') return;
    obj.language = els.languageInput.value.trim();
    refreshObjectPreview(obj);
    scheduleSync();
  });
  els.contentInput.addEventListener('input', () => {
    const obj = selectedObject();
    if (!obj) return;
    obj.content = els.contentInput.value;

    // Keep typing entirely local: update only the selected object's preview.
    // Rebuilding the whole canvas here would recreate DOM nodes and can disturb
    // focus/caret state in the properties pane.
    refreshObjectPreview(obj);
    refreshCurrentSlideThumbnail();
    scheduleSync();
  });

  els.fragmentInput.addEventListener('change', () => {
    const obj = selectedObject(); if (!obj) return;
    obj.fragment = els.fragmentInput.checked;
    if (obj.fragment && obj.fragmentIndex == null) obj.fragmentIndex = nextFragmentIndex(currentSlide(), obj);
    renderCanvas(); renderProperties(); scheduleSync();
  });
  els.fragmentIndexInput.addEventListener('change', () => {
    const obj = selectedObject(); if (!obj) return;
    const raw = els.fragmentIndexInput.value.trim();
    obj.fragmentIndex = raw === '' ? null : Math.max(0, Math.round(numberOr(raw, 0)));
    renderCanvas(); renderProperties(); scheduleSync();
  });
  els.fragmentEffectInput.addEventListener('change', () => {
    const obj = selectedObject(); if (!obj) return;
    obj.fragmentEffect = els.fragmentEffectInput.value;
    renderCanvas(); renderProperties(); scheduleSync();
  });

  els.arrowPaletteInput.addEventListener('change', applyArrowInputs);
  els.arrowColorInput.addEventListener('input', () => { els.arrowPaletteInput.value = 'custom'; applyArrowInputs(); });
  for (const input of [els.arrowWidthInput, els.arrowStartInput, els.arrowEndInput, els.arrowConnectorInput, els.arrowStyleInput]) {
    input.addEventListener('input', applyArrowInputs);
    input.addEventListener('change', applyArrowInputs);
  }
  for (const input of [els.shapeFillPaletteInput, els.shapeStrokePaletteInput]) input.addEventListener('change', applyShapeInputs);
  els.shapeFillInput.addEventListener('input', () => { els.shapeFillPaletteInput.value = 'custom'; applyShapeInputs(); });
  els.shapeStrokeInput.addEventListener('input', () => { els.shapeStrokePaletteInput.value = 'custom'; applyShapeInputs(); });
  for (const input of [els.shapeTypeInput, els.shapeFillModeInput, els.shapeStrokeModeInput, els.shapeStrokeWidthInput, els.shapeOpacityInput]) {
    input.addEventListener('input', applyShapeInputs);
    input.addEventListener('change', applyShapeInputs);
  }
  for (const input of [els.cardBackgroundPaletteInput, els.cardHeadingPaletteInput]) {
    input.addEventListener('change', applyCardAppearanceInputs);
  }
  for (const input of [els.cardBackgroundInput, els.cardHeadingColorInput]) {
    input.addEventListener('input', () => {
      if (input === els.cardBackgroundInput) els.cardBackgroundPaletteInput.value = 'custom';
      if (input === els.cardHeadingColorInput) els.cardHeadingPaletteInput.value = 'custom';
      applyCardAppearanceInputs();
    });
  }

  els.calloutTitleInput.addEventListener('input', () => {
    const obj = selectedObject(); if (!obj || obj.type !== 'callout') return;
    obj.calloutTitle = els.calloutTitleInput.value;
    refreshObjectPreview(obj);
    scheduleSync();
  });
  for (const input of [els.calloutTypeInput, els.calloutAppearanceInput, els.calloutIconInput]) {
    input.addEventListener('change', applyCalloutInputs);
  }

  installImageDrop();
  installImagePaste();

  els.sourceDrawerToggle.addEventListener('click', () => {
    const hidden = els.sourceDrawerBody.classList.toggle('hidden');
    els.sourceDrawerToggle.textContent = hidden ? 'Source snapshot ▸' : 'Source snapshot ▾';
    if (!hidden) els.sourceSnapshot.value = serializeDocument(model);
  });
  els.applySourceBtn.addEventListener('click', () => {
    const candidate = els.sourceSnapshot.value;
    try {
      model = parseDocument(candidate);
      selectedSlideIndex = Math.min(selectedSlideIndex, Math.max(0, model.slides.length - 1));
      clearSelection();
      renderAll();
      syncNow();
    } catch (err) {
      vscode.postMessage({ type: 'showError', message: err.message || String(err) });
    }
  });

  window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !els.galleryOverlay.classList.contains('hidden')) { event.preventDefault(); closeTemplateGallery(); return; }
    if (event.key === 'Escape' && contentEditorOpen) {
      event.preventDefault(); closeContentEditor(); return;
    }
    const tag = document.activeElement?.tagName?.toLowerCase();
    if (tag === 'input' || tag === 'textarea') return;
    if (event.key === 'Escape' && drawTool) {
      event.preventDefault(); clearDrawTool(); return;
    }
    if ((event.metaKey || event.ctrlKey) && !event.altKey && event.key.toLowerCase() === 'c' && !selectedObjects().length) {
      event.preventDefault(); copyCurrentSlide(); return;
    }
    if ((event.metaKey || event.ctrlKey) && !event.altKey && event.key.toLowerCase() === 'v') {
      event.preventDefault(); vscode.postMessage({type:'pasteSlideClipboard'}); return;
    }
    const objects = selectedObjects();
    if (!objects.length) return;
    if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault();
      deleteSelection();
      return;
    }
    if (!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key)) return;
    event.preventDefault();
    const step = event.shiftKey ? 20 : 1;
    let dx = 0, dy = 0;
    if (event.key === 'ArrowLeft') dx = -step;
    if (event.key === 'ArrowRight') dx = step;
    if (event.key === 'ArrowUp') dy = -step;
    if (event.key === 'ArrowDown') dy = step;
    const bounds = selectionBounds(objects);
    dx = clamp(dx, -bounds.x, CANVAS_W - bounds.right);
    dy = clamp(dy, -bounds.y, CANVAS_H - bounds.bottom);
    for (const obj of objects) translateObject(obj, dx, dy);
    refreshAttachedArrows(currentSlide());
    renderCanvas(); renderProperties(); renderSlideList(); scheduleSync();
  });

  function emptyModel() { return { frontMatter: '', preamble: '', slides: [] }; }

  function parseDocument(text) {
    const normalized = text.replace(/\r\n/g, '\n');
    const { frontMatter, body } = splitFrontMatter(normalized);
    const lines = body.split('\n');
    const slideStarts = [];
    let codeFence = null;
    let htmlComment = false;
    let divDepth = 0;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (codeFence === null) {
        if (htmlComment) {
          if (line.includes('-->')) htmlComment = false;
          continue;
        }
        if (line.includes('<!--')) {
          if (!line.includes('-->') || line.indexOf('-->') < line.indexOf('<!--')) htmlComment = true;
          continue;
        }
      }
      const fence = line.match(/^\s*(`{3,}|~{3,})/);
      if (fence) {
        const token = fence[1][0];
        if (codeFence === null) codeFence = token;
        else if (codeFence === token) codeFence = null;
        continue;
      }
      if (codeFence === null) {
        if (/^\s*:{3,}\s*\{[^}]*\}\s*$/.test(line)) { divDepth++; continue; }
        if (/^\s*:{3,}\s*$/.test(line) && divDepth > 0) { divDepth--; continue; }
        if (divDepth === 0 && /^#{1,2}\s+/.test(line)) slideStarts.push(i);
      }
    }

    if (slideStarts.length === 0) {
      return { frontMatter, preamble: body, slides: [{ level: 2, title: 'Slide 1', headingAttrs: '', bodyFontSize: null, comment: '', notes: '', flowContent: '', objects: [] }] };
    }

    const preamble = lines.slice(0, slideStarts[0]).join('\n').replace(/\n+$/, '');
    const slides = slideStarts.map((start, idx) => {
      const end = idx + 1 < slideStarts.length ? slideStarts[idx + 1] : lines.length;
      return parseSlide(lines.slice(start, end));
    });
    return { frontMatter, preamble, slides };
  }

  function splitFrontMatter(text) {
    if (!text.startsWith('---\n')) return { frontMatter: '', body: text };
    const lines = text.split('\n');
    let close = -1;
    for (let i = 1; i < lines.length; i++) {
      if (lines[i].trim() === '---') { close = i; break; }
    }
    if (close < 0) return { frontMatter: '', body: text };
    return {
      frontMatter: lines.slice(0, close + 1).join('\n'),
      body: lines.slice(close + 1).join('\n').replace(/^\n/, '')
    };
  }

  function parseSlide(lines) {
    const heading = lines[0] || '## Slide';
    const headingMatch = heading.match(/^(#{1,2})\s+(.*?)(\s+\{.*\})?\s*$/);
    const level = headingMatch ? headingMatch[1].length : 2;
    const title = headingMatch ? headingMatch[2] : heading.replace(/^#{1,2}\s*/, '');
    const headingAttrs = headingMatch?.[3] || '';
    const contentLines = lines.slice(1);
    const objects = [];
    const flow = [];
    const divStack = [];
    let comment = '';
    let notes = '';

    for (let i = 0; i < contentLines.length;) {
      const line = contentLines[i];

      if (line.trim() === '<!-- QSD-COMMENT') {
        const note = [];
        let j = i + 1;
        for (; j < contentLines.length && contentLines[j].trim() !== '-->'; j++) note.push(contentLines[j]);
        if (j < contentLines.length) {
          comment = note.join('\n').trim();
          i = j + 1;
          continue;
        }
      }
      const singleComment = line.match(/^\s*<!--\s*QSD-COMMENT:\s*(.*?)\s*-->\s*$/);
      if (singleComment) { comment = singleComment[1]; i++; continue; }

      const notesOpen = line.match(/^(:{3,})\s*\{[^}]*\.notes(?:\s|[^}]*)\}\s*$/);
      if (notesOpen && divStack.length === 0) {
        const fence = notesOpen[1];
        let close = i + 1;
        let nested = 0;
        for (; close < contentLines.length; close++) {
          const innerOpen = contentLines[close].match(/^(:{3,})\s*\{[^}]*\}\s*$/);
          const innerClose = contentLines[close].match(/^(:{3,})\s*$/);
          if (innerOpen) nested++;
          else if (innerClose) {
            if (nested > 0) nested--;
            else if (innerClose[1].length >= fence.length) break;
          }
        }
        if (close < contentLines.length) {
          notes = contentLines.slice(i + 1, close).join('\n').replace(/^\n+|\n+$/g, '');
          i = close + 1;
          continue;
        }
      }

      const open = line.match(/^(:{3,})\s*\{([^}]*)\}\s*$/);
      const closeFence = line.match(/^(:{3,})\s*$/);

      // Only top-level QSD containers are interpreted as positioned objects.
      // A .card inside ordinary Quarto columns remains part of normal flow content.
      if (open && divStack.length === 0) {
        const fence = open[1];
        const attrs = open[2];
        const type = objectTypeFromAttrs(attrs);
        if (type) {
          let close = i + 1;
          let nested = 0;
          for (; close < contentLines.length; close++) {
            const innerOpen = contentLines[close].match(/^(:{3,})\s*\{[^}]*\}\s*$/);
            const innerClose = contentLines[close].match(/^(:{3,})\s*$/);
            if (innerOpen) nested++;
            else if (innerClose) {
              if (nested > 0) nested--;
              else if (innerClose[1].length >= fence.length) break;
            }
          }
          if (close < contentLines.length) {
            let inner = contentLines.slice(i + 1, close);
            if (inner[0] === '') inner = inner.slice(1);
            if (inner[inner.length - 1] === '') inner = inner.slice(0, -1);
            objects.push(parseObject(attrs, inner.join('\n'), type));
            i = close + 1;
            continue;
          }
        }
      }

      if (open) {
        divStack.push(open[1].length);
      } else if (closeFence && divStack.length && closeFence[1].length >= divStack[divStack.length - 1]) {
        divStack.pop();
      }
      flow.push(line);
      i++;
    }

    return {
      level,
      title,
      headingAttrs,
      bodyFontSize: bodyFontSizeFromHeadingAttrs(headingAttrs),
      comment,
      notes,
      flowContent: flow.join('\n').replace(/^\n+|\n+$/g, ''),
      objects
    };
  }

  function objectTypeFromAttrs(attrs) {
    if (hasClass(attrs, 'qsd-mathblock')) return 'mathblock';
    if (hasClass(attrs, 'card')) {
      const style = attrValue(attrs, 'style') || '';
      if (/position\s*:\s*absolute|(?:^|;)\s*(?:left|top)\s*:/i.test(style)) return 'card';
      return null;
    }
    if (hasClass(attrs, 'qsd-textbox') || hasClass(attrs, 'textbox')) return 'textbox';
    if (hasClass(attrs, 'qsd-chart')) return 'chart';
    if (hasClass(attrs, 'qsd-drawio')) return 'drawio';
    if (hasClass(attrs, 'qsd-image')) return 'image';
    if (hasClass(attrs, 'qsd-equation')) return 'equation';
    if (hasClass(attrs, 'qsd-code')) return 'code';
    if (hasClass(attrs, 'qsd-table')) return 'table';
    if (hasClass(attrs, 'qsd-arrow')) return 'arrow';
    if (hasClass(attrs, 'qsd-shape')) return 'shape';
    const calloutClass = ['note','tip','warning','important','caution'].find(kind => hasClass(attrs, `callout-${kind}`));
    if (calloutClass) {
      const style = attrValue(attrs, 'style') || '';
      if (/position\s*:\s*absolute|(?:^|;)\s*(?:left|top)\s*:/i.test(style)) return 'callout';
      return null;
    }
    return null;
  }

  function classNamesFromAttrs(attrs) {
    const withoutValues = String(attrs || '').replace(/\b[A-Za-z0-9_-]+\s*=\s*"[^"]*"/g, ' ');
    return [...withoutValues.matchAll(/(?:^|\s)\.([A-Za-z_][A-Za-z0-9_-]*)/g)].map(m => m[1]);
  }

  function hasClass(attrs, cls) {
    return classNamesFromAttrs(attrs).includes(cls);
  }


  function objectIdFromAttrs(attrs) {
    const existing = attrValue(attrs, 'data-qsd-id');
    if (existing) {
      const match = existing.match(/^obj-(\d+)$/);
      if (match) nextId = Math.max(nextId, Number(match[1]) + 1);
      return existing;
    }
    return `obj-${nextId++}`;
  }

  function parseObject(attrs, inner, type) {
    const style = attrValue(attrs, 'style') || '';
    const classes = classNamesFromAttrs(attrs);
    const defaults = {
      mathblock: { x: 100, y: 155, w: 650, h: 270, fontSize: 24 },
      card: { x: 100, y: 160, w: 420, h: 220, fontSize: 22 },
      callout: { x: 100, y: 160, w: 480, h: 220, fontSize: 22 },
      textbox: { x: 100, y: 160, w: 460, h: 140, fontSize: 24 },
      image: { x: 100, y: 160, w: 480, h: 300, fontSize: 20 },
      drawio: { x: 100, y: 160, w: 500, h: 300, fontSize: 20 },
      chart: { x: 100, y: 160, w: 600, h: 340, fontSize: 20 },
      equation: { x: 160, y: 200, w: 520, h: 120, fontSize: 30 },
      code: { x: 100, y: 180, w: 620, h: 300, fontSize: 20 },
      table: { x: 100, y: 170, w: 720, h: 260, fontSize: 22 },
      arrow: { x1: 220, y1: 300, x2: 620, y2: 300, fontSize: 20 },
      shape: { x: 160, y: 180, w: 300, h: 180, fontSize: 20 }
    }[type];

    const fragment = classes.includes('fragment');
    const fragmentEffect = FRAGMENT_EFFECTS.find(effect => classes.includes(effect)) || '';
    const fragmentIndexRaw = attrValue(attrs, 'fragment-index');
    const fragmentIndex = fragmentIndexRaw === '' ? null : Math.max(0, Math.round(numberOr(fragmentIndexRaw, 0)));

    if (type === 'mathblock') {
      const native = inner.match(/^:{3,}\s*\{([^}]*)\}\s*\n([\s\S]*?)\n:{3,}\s*$/);
      const nativeAttrs = native ? native[1] : '';
      const nativeClasses = classNamesFromAttrs(nativeAttrs);
      const nativeLabel = (nativeAttrs.match(/(?:^|\s)#([a-z0-9-]+)/) || [])[1] || '';
      const mathKind = mathKindFromLabel(nativeLabel, nativeClasses) || 'theorem';
      const nativeBody = native ? native[2].replace(/^\n+|\n+$/g,'') : inner;
      const titleMatch = nativeBody.match(/^##\s+([^\n]+)\n?/);
      const mathTitle = titleMatch ? titleMatch[1].trim() : (attrValue(nativeAttrs, 'name') || '');
      const mathBody = titleMatch ? nativeBody.slice(titleMatch[0].length).replace(/^\n+/, '') : nativeBody;
      const known = ['qsd-mathblock','fit-text','fragment',...FRAGMENT_EFFECTS];
      return {
        id: objectIdFromAttrs(attrs), type, mathKind, mathTitle,
        mathLabel: mathKind === 'proof' ? '' : nativeLabel,
        x:pxStyle(style,'left',defaults.x),y:pxStyle(style,'top',defaults.y),
        w:pxStyle(style,'width',defaults.w),h:pxStyle(style,'height',defaults.h),
        fontSize:pxStyle(style,'font-size',defaults.fontSize),
        opacity:opacityPercentFromStyle(style,100),opacityExplicit:styleValue(style,'opacity') !== '',
        fitText:classes.includes('fit-text'), fragment,fragmentIndex,fragmentEffect,
        content:mathBody,language:'',extraClasses:classes.filter(c => !known.includes(c))
      };
    }
    if (type === 'arrow') {
      const known = ['qsd-arrow','fragment',...FRAGMENT_EFFECTS];
      return {
        id: objectIdFromAttrs(attrs),
        type,
        x1: numberAttr(attrs, 'data-x1', defaults.x1),
        y1: numberAttr(attrs, 'data-y1', defaults.y1),
        x2: numberAttr(attrs, 'data-x2', defaults.x2),
        y2: numberAttr(attrs, 'data-y2', defaults.y2),
        strokeWidth: numberAttr(attrs, 'data-stroke-width', 3),
        strokeColor: attrValue(attrs, 'data-stroke-color') || '#333333',
        strokePalette: attrValue(attrs, 'data-stroke-palette') || '',
        opacity: clamp(numberAttr(attrs, 'data-opacity', 100), 0, 100),
        opacityExplicit: attrValue(attrs, 'data-opacity') !== '',
        startHead: attrValue(attrs, 'data-start-head') === 'arrow' ? 'arrow' : 'none',
        endHead: attrValue(attrs, 'data-end-head') === 'none' ? 'none' : 'arrow',
        connectorType: ['elbow-h','elbow-v'].includes(attrValue(attrs, 'data-connector-type')) ? attrValue(attrs, 'data-connector-type') : 'straight',
        lineStyle: attrValue(attrs, 'data-line-style') === 'dashed' ? 'dashed' : 'solid',
        startAttach: parseAttachment(attrs, 'start'),
        endAttach: parseAttachment(attrs, 'end'),
        fragment,
        fragmentIndex,
        fragmentEffect,
        content: '', language: '', fontSize: 20, fitText: false,
        extraClasses: classes.filter(c => !known.includes(c))
      };
    }

    if (type === 'shape') {
      const known = ['qsd-shape','fragment',...FRAGMENT_EFFECTS];
      const shapeType = ['rectangle','roundrect','ellipse'].includes(attrValue(attrs, 'data-shape')) ? attrValue(attrs, 'data-shape') : 'rectangle';
      return {
        id: objectIdFromAttrs(attrs), type,
        shapeType,
        x: pxStyle(style, 'left', defaults.x), y: pxStyle(style, 'top', defaults.y),
        w: pxStyle(style, 'width', defaults.w), h: pxStyle(style, 'height', defaults.h),
        fillColor: normalizePaint(attrValue(attrs, 'data-fill'), '#ffffff'),
        strokeColor: normalizePaint(attrValue(attrs, 'data-stroke'), '#333333'),
        fillPalette: attrValue(attrs, 'data-fill-palette') || '',
        strokePalette: attrValue(attrs, 'data-stroke-palette') || '',
        strokeWidth: clamp(numberAttr(attrs, 'data-stroke-width', 2), 0, 12),
        opacity: clamp(numberAttr(attrs, 'data-opacity', 100), 0, 100),
        opacityExplicit: attrValue(attrs, 'data-opacity') !== '',
        fragment, fragmentIndex, fragmentEffect,
        content:'', language:'', fontSize:20, fitText:false,
        extraClasses: classes.filter(c => !known.includes(c))
      };
    }

    if (type === 'callout') {
      const calloutType = ['note','tip','warning','important','caution'].find(kind => classes.includes(`callout-${kind}`)) || 'note';
      const appearanceRaw = attrValue(attrs, 'appearance');
      const appearance = ['simple','minimal'].includes(appearanceRaw) ? appearanceRaw : 'default';
      const iconRaw = attrValue(attrs, 'icon').toLowerCase();
      const known = ['callout-note','callout-tip','callout-warning','callout-important','callout-caution','fit-text','fragment',...FRAGMENT_EFFECTS];
      return {
        id: objectIdFromAttrs(attrs), type,
        calloutType,
        calloutTitle: attrValue(attrs, 'title') || '',
        calloutAppearance: appearance,
        calloutIcon: iconRaw !== 'false',
        x: pxStyle(style, 'left', defaults.x), y: pxStyle(style, 'top', defaults.y),
        w: pxStyle(style, 'width', defaults.w), h: pxStyle(style, 'height', defaults.h),
        fontSize: pxStyle(style, 'font-size', defaults.fontSize),
        opacity: opacityPercentFromStyle(style, 100),
        opacityExplicit: styleValue(style, 'opacity') !== '',
        fitText: classes.includes('fit-text'),
        fragment, fragmentIndex, fragmentEffect,
        content: inner, language:'',
        extraClasses: classes.filter(c => !known.includes(c))
      };
    }

    let content = inner;
    let language = '';
    if (type === 'image' || type === 'drawio' || type === 'chart') {
      const m = inner.match(/!\[[^\]]*\]\(([^)]+)\)/);
      content = m ? m[1].trim() : inner.trim();
    } else if (type === 'equation') {
      content = inner.replace(/^\s*\$\$\s*\n?/, '').replace(/\n?\s*\$\$\s*$/, '').trim();
    } else if (type === 'code') {
      const m = inner.match(/^```([^\n]*)\n([\s\S]*?)\n```\s*$/);
      if (m) { language = m[1].trim(); content = m[2]; }
    }

    const known = ['card','qsd-textbox','textbox','qsd-image','qsd-drawio','qsd-chart','qsd-equation','qsd-code','qsd-table','qsd-shape','fit-text','fragment',...FRAGMENT_EFFECTS];
    return {
      id: objectIdFromAttrs(attrs),
      type,
      x: pxStyle(style, 'left', defaults.x),
      y: pxStyle(style, 'top', defaults.y),
      w: pxStyle(style, 'width', defaults.w),
      h: pxStyle(style, 'height', defaults.h),
      fontSize: pxStyle(style, 'font-size', defaults.fontSize),
      opacity: opacityPercentFromStyle(style, 100),
      opacityExplicit: styleValue(style, 'opacity') !== '',
      cardTemplate: type === 'card' ? (['classic','insight','metric','claim','comparison','process','figure','quote'].includes(attrValue(attrs, 'data-qsd-card-template')) ? attrValue(attrs, 'data-qsd-card-template') : 'classic') : '',
      comparisonLayout: type === 'card' && attrValue(attrs, 'data-qsd-compare-layout') === 'stacked' ? 'stacked' : 'side-by-side',
      cardBackground: type === 'card' ? normalizeOptionalHex(styleValue(style, 'background-color')) : '',
      cardHeadingColor: type === 'card' ? normalizeOptionalHex(styleValue(style, '--qsd-card-heading-color')) : '',
      cardBackgroundPalette: type === 'card' ? (attrValue(attrs, 'data-background-palette') || '') : '',
      cardHeadingPalette: type === 'card' ? (attrValue(attrs, 'data-heading-palette') || '') : '',
      fitText: classes.includes('fit-text'),
      fragment,
      fragmentIndex,
      fragmentEffect,
      content,
      language,
      drawioManaged: type === 'drawio' && attrValue(attrs, 'data-qsd-managed') === 'true',
      chartSpec: type === 'chart' ? attrValue(attrs,'data-qsd-chart-spec') : '',
      extraClasses: classes.filter(c => !known.includes(c))
    };
  }

  function parseAttachment(attrs, endpoint) {
    const objectId = attrValue(attrs, `data-${endpoint}-object`);
    const anchor = attrValue(attrs, `data-${endpoint}-anchor`);
    return objectId && anchor ? { objectId, anchor } : null;
  }

  function numberAttr(attrs, name, fallback) {
    const raw = attrValue(attrs, name);
    if (raw == null || String(raw).trim() === '') return fallback;
    const value = Number(raw);
    return Number.isFinite(value) ? value : fallback;
  }

  function attrValue(attrs, name) {
    const quoted = attrs.match(new RegExp(`${name}\\s*=\\s*"([^"]*)"`));
    if (quoted) return quoted[1];
    const bare = attrs.match(new RegExp(`${name}\\s*=\\s*([^\\s}]+)`));
    return bare ? bare[1] : '';
  }

  function pxStyle(style, prop, fallback) {
    const m = style.match(new RegExp(`(?:^|;)\\s*${prop}\\s*:\\s*(-?\\d+(?:\\.\\d+)?)px`, 'i'));
    return m ? Number(m[1]) : fallback;
  }

  function styleValue(style, prop) {
    const escaped = String(prop).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const m = String(style || '').match(new RegExp(`(?:^|;)\\s*${escaped}\\s*:\\s*([^;]+)`, 'i'));
    return m ? m[1].trim() : '';
  }

  function bodyFontSizeFromHeadingAttrs(attrs) {
    const style = attrValue(String(attrs || ''), 'style') || '';
    const value = styleValue(style, 'font-size');
    const match = String(value || '').match(/^([0-9.]+)px$/i);
    return match ? Number(match[1]) : null;
  }

  function setStyleProperty(style, prop, value) {
    const parts = String(style || '').split(';').map(part => part.trim()).filter(Boolean);
    const lower = String(prop).toLowerCase();
    const kept = parts.filter(part => part.split(':',1)[0].trim().toLowerCase() !== lower);
    if (value != null && String(value).trim() !== '') kept.push(`${prop}: ${String(value).trim()}`);
    return kept.length ? kept.join('; ') + ';' : '';
  }

  function headingAttrsWithBodyFontSize(attrs, bodyFontSize) {
    const raw = String(attrs || '').trim();
    let inner = raw.startsWith('{') && raw.endsWith('}') ? raw.slice(1, -1).trim() : raw;
    const existingStyle = attrValue(inner, 'style') || '';
    const nextStyle = setStyleProperty(existingStyle, 'font-size', bodyFontSize == null ? null : `${round1(bodyFontSize)}px`);
    if (/\bstyle\s*=\s*"[^"]*"/.test(inner)) {
      inner = inner.replace(/\bstyle\s*=\s*"[^"]*"/, nextStyle ? `style="${escapeAttributeValue(nextStyle)}"` : '').trim();
    } else if (nextStyle) {
      inner = `${inner}${inner ? ' ' : ''}style="${escapeAttributeValue(nextStyle)}"`;
    }
    inner = inner.replace(/\s+/g, ' ').trim();
    return inner ? ` {${inner}}` : '';
  }

  function opacityPercentFromStyle(style, fallback = 100) {
    const token = styleValue(style, 'opacity');
    if (token === '') return fallback;
    const raw = Number(token);
    return Number.isFinite(raw) ? clamp(raw * 100, 0, 100) : fallback;
  }

  function normalizeOptionalHex(value) {
    const v = String(value || '').trim();
    return /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : '';
  }

  function normalizePaint(value, fallback) {
    const v = String(value || '').trim();
    if (v.toLowerCase() === 'none') return 'none';
    return /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : fallback;
  }

  function serializeDocument(doc) {
    const parts = [];
    if (doc.frontMatter) parts.push(doc.frontMatter.trimEnd());
    if (doc.preamble) parts.push(doc.preamble.trimEnd());
    for (const slide of doc.slides) parts.push(serializeSlide(slide));
    return parts.filter(Boolean).join('\n\n') + '\n';
  }

  function serializeSlide(slide) {
    const marks = slide.level === 1 ? '#' : '##';
    const headingAttrs = headingAttrsWithBodyFontSize(slide.headingAttrs || '', slide.bodyFontSize);
    const out = [`${marks} ${slide.title || 'Untitled'}${headingAttrs}`];
    const comment = String(slide.comment || '').trim();
    if (comment) out.push(`<!-- QSD-COMMENT\n${comment.replace(/-->/g, '-- >')}\n-->`);
    const flow = (slide.flowContent || '').replace(/^\n+|\n+$/g, '');
    if (flow) out.push(flow);
    for (const obj of slide.objects) out.push(serializeObject(obj));
    const notes = String(slide.notes || '').replace(/^\n+|\n+$/g, '');
    if (notes) out.push(`::: {.notes}\n${notes}\n:::`);
    return out.join('\n\n');
  }

  function serializeObject(obj) {
    if (obj.type === 'mathblock') {
      const info = MATH_BLOCK_TYPES[obj.mathKind] || MATH_BLOCK_TYPES.theorem;
      const kind = MATH_BLOCK_TYPES[obj.mathKind] ? obj.mathKind : 'theorem';
      const nativeAttrs = kind === 'proof' ? '.proof' : `#${obj.mathLabel || uniqueMathLabel(kind, obj.mathTitle || 'result', obj.id)}`;
      const styleParts = [
        'position: absolute', `left: ${round1(obj.x)}px`, `top: ${round1(obj.y)}px`,
        `width: ${round1(obj.w)}px`, `height: ${round1(obj.h)}px`, `font-size: ${round1(obj.fontSize)}px`
      ];
      if (obj.opacityExplicit !== false) styleParts.push(`opacity: ${round3(clamp(numberOr(obj.opacity,100),0,100)/100)}`);
      const classes = ['.qsd-mathblock'];
      if (obj.fitText) classes.push('.fit-text');
      if (obj.fragment) { classes.push('.fragment'); if (obj.fragmentEffect) classes.push(`.${obj.fragmentEffect}`); }
      for (const cls of obj.extraClasses || []) classes.push(`.${cls}`);
      const attrs = [`data-qsd-id="${escapeAttributeValue(obj.id)}"`, `data-math-kind="${kind}"`];
      if (obj.fragment && obj.fragmentIndex != null) attrs.push(`fragment-index="${Math.max(0,Math.round(obj.fragmentIndex))}"`);
      const heading = String(obj.mathTitle || '').trim() ? `## ${String(obj.mathTitle).replace(/\n/g,' ').trim()}\n\n` : '';
      return `:::: {${classes.join(' ')} style="${styleParts.join('; ')};" ${attrs.join(' ')}}\n\n::: {${nativeAttrs}}\n${heading}${obj.content || ''}\n:::\n\n::::`;
    }
    const classMap = {
      card: '.card', callout: `.callout-${obj.calloutType || 'note'}`, textbox: '.qsd-textbox', image: '.qsd-image', drawio: '.qsd-drawio', chart: '.qsd-chart', equation: '.qsd-equation', code: '.qsd-code', table: '.qsd-table', arrow: '.qsd-arrow', shape: '.qsd-shape'
    };
    const classes = [classMap[obj.type]];
    // Use the established runtime image stylesheet; no Setup/Update Talk is needed.
    if (obj.type === 'drawio' || obj.type === 'chart') classes.push('.qsd-image');
    if (obj.fitText && ['card','callout','mathblock','textbox','equation','code','table'].includes(obj.type)) classes.push('.fit-text');
    if (obj.fragment) {
      classes.push('.fragment');
      if (obj.fragmentEffect) classes.push(`.${obj.fragmentEffect}`);
    }
    for (const cls of obj.extraClasses || []) classes.push(`.${cls}`);

    const extraAttrs = [`data-qsd-id=\"${escapeAttributeValue(obj.id)}\"`];
    if (obj.fragment && obj.fragmentIndex != null) extraAttrs.push(`fragment-index="${Math.max(0, Math.round(obj.fragmentIndex))}"`);

    if (obj.type === 'arrow') {
      extraAttrs.push(
        `data-x1="${round1(obj.x1)}"`, `data-y1="${round1(obj.y1)}"`,
        `data-x2="${round1(obj.x2)}"`, `data-y2="${round1(obj.y2)}"`,
        `data-stroke-width="${round1(obj.strokeWidth || 3)}"`,
        `data-stroke-color="${escapeAttributeValue(obj.strokeColor || '#333333')}"`,
        `data-start-head="${obj.startHead === 'arrow' ? 'arrow' : 'none'}"`,
        `data-end-head="${obj.endHead === 'none' ? 'none' : 'arrow'}"`,
        `data-connector-type="${['elbow-h','elbow-v'].includes(obj.connectorType) ? obj.connectorType : 'straight'}"`,
        `data-line-style="${obj.lineStyle === 'dashed' ? 'dashed' : 'solid'}"`
      );
      if (obj.opacityExplicit !== false) extraAttrs.push(`data-opacity="${round1(clamp(numberOr(obj.opacity, 100), 0, 100))}"`);
      if (obj.strokePalette) extraAttrs.push(`data-stroke-palette="${escapeAttributeValue(obj.strokePalette)}"`);
      if (obj.startAttach) extraAttrs.push(`data-start-object="${escapeAttributeValue(obj.startAttach.objectId)}"`, `data-start-anchor="${escapeAttributeValue(obj.startAttach.anchor)}"`);
      if (obj.endAttach) extraAttrs.push(`data-end-object="${escapeAttributeValue(obj.endAttach.objectId)}"`, `data-end-anchor="${escapeAttributeValue(obj.endAttach.anchor)}"`);
      return `::: {${classes.join(' ')} ${extraAttrs.join(' ')}}\n\n:::`;
    }

    if (obj.type === 'shape') {
      const style = [
        'position: absolute', `left: ${round1(obj.x)}px`, `top: ${round1(obj.y)}px`,
        `width: ${round1(obj.w)}px`, `height: ${round1(obj.h)}px`
      ].join('; ') + ';';
      extraAttrs.push(
        `data-shape="${['roundrect','ellipse'].includes(obj.shapeType) ? obj.shapeType : 'rectangle'}"`,
        `data-fill="${escapeAttributeValue(normalizePaint(obj.fillColor, '#ffffff'))}"`,
        `data-stroke="${escapeAttributeValue(normalizePaint(obj.strokeColor, '#333333'))}"`,
        `data-stroke-width="${round1(clamp(numberOr(obj.strokeWidth, 2), 0, 12))}"`
      );
      if (obj.opacityExplicit !== false) extraAttrs.push(`data-opacity="${round1(clamp(numberOr(obj.opacity, 100), 0, 100))}"`);
      if (obj.fillPalette && obj.fillColor !== 'none') extraAttrs.push(`data-fill-palette="${escapeAttributeValue(obj.fillPalette)}"`);
      if (obj.strokePalette && obj.strokeColor !== 'none') extraAttrs.push(`data-stroke-palette="${escapeAttributeValue(obj.strokePalette)}"`);
      const attrs = `${classes.join(' ')} style="${style}" ${extraAttrs.join(' ')}`;
      return `::: {${attrs}}

:::`;
    }

    if (obj.type === 'callout') {
      const styleParts = [
        'position: absolute', `left: ${round1(obj.x)}px`, `top: ${round1(obj.y)}px`,
        `width: ${round1(obj.w)}px`, `height: ${round1(obj.h)}px`, `font-size: ${round1(obj.fontSize)}px`
      ];
      if (obj.opacityExplicit !== false) styleParts.push(`opacity: ${round3(clamp(numberOr(obj.opacity, 100), 0, 100) / 100)}`);
      const style = styleParts.join('; ') + ';';
      const appearance = ['simple','minimal'].includes(obj.calloutAppearance) ? obj.calloutAppearance : 'default';
      if ((obj.calloutTitle || '').trim()) extraAttrs.push(`title="${escapeAttributeValue(obj.calloutTitle.trim())}"`);
      if (appearance !== 'default') extraAttrs.push(`appearance="${appearance}"`);
      if (obj.calloutIcon === false) extraAttrs.push('icon=false');
      const attrs = `${classes.join(' ')} style="${style}"${extraAttrs.length ? ' ' + extraAttrs.join(' ') : ''}`;
      return `::: {${attrs}}

${obj.content || ''}

:::`;
    }

    const styleParts = [
      'position: absolute', `left: ${round1(obj.x)}px`, `top: ${round1(obj.y)}px`,
      `width: ${round1(obj.w)}px`, `height: ${round1(obj.h)}px`
    ];
    if (obj.type !== 'image' && obj.type !== 'drawio' && obj.type !== 'chart' && obj.type !== 'chart') styleParts.push(`font-size: ${round1(obj.fontSize)}px`);
    if (obj.opacityExplicit !== false) styleParts.push(`opacity: ${round3(clamp(numberOr(obj.opacity, 100), 0, 100) / 100)}`);
    if (obj.type === 'card') {
      if (obj.cardTemplate && obj.cardTemplate !== 'classic') extraAttrs.push(`data-qsd-card-template="${escapeAttributeValue(obj.cardTemplate)}"`);
      if (obj.cardTemplate === 'comparison') extraAttrs.push(`data-qsd-compare-layout="${obj.comparisonLayout === 'stacked' ? 'stacked' : 'side-by-side'}"`);
      if (obj.cardBackground) styleParts.push(`background-color: ${normalizeHexColor(obj.cardBackground)}`);
      if (obj.cardHeadingColor) styleParts.push(`--qsd-card-heading-color: ${normalizeHexColor(obj.cardHeadingColor)}`);
      if (obj.cardBackgroundPalette) extraAttrs.push(`data-background-palette="${escapeAttributeValue(obj.cardBackgroundPalette)}"`);
      if (obj.cardHeadingPalette) extraAttrs.push(`data-heading-palette="${escapeAttributeValue(obj.cardHeadingPalette)}"`);
    }
    const style = styleParts.join('; ') + ';';

    let content = obj.content || '';
    if (obj.type === 'chart' && obj.chartSpec) extraAttrs.push(`data-qsd-chart-spec="${escapeAttributeValue(obj.chartSpec)}"`);
    if (obj.type === 'image' || obj.type === 'drawio' || obj.type === 'chart') content = `![](${content.trim() || 'figures/image.png'})`;
    if (obj.type === 'drawio' && obj.drawioManaged) extraAttrs.push('data-qsd-managed="true"');
    if (obj.type === 'equation') content = `$$\n${content.trim() || 'E = mc^2'}\n$$`;
    if (obj.type === 'code') content = `\`\`\`${obj.language || ''}\n${content}\n\`\`\``;
    const attrs = `${classes.join(' ')} style="${style}"${extraAttrs.length ? ' ' + extraAttrs.join(' ') : ''}`;
    return `::: {${attrs}}\n\n${content}\n\n:::`;
  }

  function escapeAttributeValue(value) {
    return String(value).replace(/&/g, '&amp;').replace(/"/g, '&quot;');
  }

  function round1(n) { return Math.round(n * 10) / 10; }
  function round3(n) { return Math.round(n * 1000) / 1000; }
  function currentSlide() { return model.slides[selectedSlideIndex] || null; }
  function selectedObject() { return currentSlide()?.objects.find(o => o.id === selectedObjectId) || null; }
  function selectedObjects() {
    const slide = currentSlide();
    if (!slide) return [];
    return slide.objects.filter(o => selectedObjectIds.has(o.id));
  }
  function selectionCount() { return selectedObjectIds.size; }
  function clearSelection() {
    if (document.activeElement === els.contentInput) els.contentInput.blur();
    selectedObjectId = null;
    selectedObjectIds.clear();
  }
  function setSingleSelection(id) {
    if ((id || null) !== selectedObjectId) {
      const active = document.activeElement;
      if (active && typeof active.blur === 'function') active.blur();
    }
    selectedObjectId = id || null;
    selectedObjectIds.clear();
    if (id) selectedObjectIds.add(id);
  }

  function applyPresentationCss() {
    if (els.presentationStyle) els.presentationStyle.textContent = previewCss || '';
  }

  function applyPreviewTheme() {
    const root = Number.isFinite(Number(previewTheme.fontSizeRoot)) ? Number(previewTheme.fontSizeRoot) : 30;
    const lineHeight = Number.isFinite(Number(previewTheme.lineHeight)) ? Number(previewTheme.lineHeight) : 1.25;
    const rules = [];
    const rootDecl = [];
    if (previewTheme.fontFamily) rootDecl.push(`font-family: ${previewTheme.fontFamily};`);
    rootDecl.push(`font-size: ${root}px;`, `line-height: ${lineHeight};`);
    rootDecl.push(`--qsd-code-font-size: ${Number.isFinite(Number(previewTheme.codeBlockFontSize)) ? Number(previewTheme.codeBlockFontSize) : 0.55}em;`);
    rootDecl.push(`--qsd-code-line-height: ${Number.isFinite(Number(previewTheme.codeBlockLineHeight)) ? Number(previewTheme.codeBlockLineHeight) : 1.2};`);
    if (previewTheme.bodyBg) rootDecl.push(`background-color: ${previewTheme.bodyBg};`);
    if (previewTheme.bodyColor) rootDecl.push(`color: ${previewTheme.bodyColor};`);
    rules.push(`:where(#slideCanvas.reveal, .thumb-slide-surface.reveal) { ${rootDecl.join(' ')} }`);
    rules.push(`:where(#slideCanvas.reveal, .thumb-slide-surface.reveal) p, :where(#slideCanvas.reveal, .thumb-slide-surface.reveal) li { line-height: ${lineHeight}; }`);
    const headingDecl = [`font-size: ${root * 1.6}px;`, 'line-height: 1.2;'];
    if (previewTheme.headingColor) headingDecl.push(`color: ${previewTheme.headingColor};`);
    rules.push(`:where(#slideCanvas.reveal, .thumb-slide-surface.reveal) h2 { ${headingDecl.join(' ')} }`);
    const h1Decl = [`font-size: ${root * 2.0}px;`, 'line-height: 1.15;'];
    if (previewTheme.headingColor) h1Decl.push(`color: ${previewTheme.headingColor};`);
    rules.push(`:where(#slideCanvas.reveal, .thumb-slide-surface.reveal) h1 { ${h1Decl.join(' ')} }`);
    if (els.themeFallbackStyle) els.themeFallbackStyle.textContent = rules.join('\n');
    requestAnimationFrame(positionFlowFromTitle);
  }


  function cssColorToHex(value) {
    const text = String(value || '').trim();
    if (/^#[0-9a-f]{6}$/i.test(text)) return text.toLowerCase();
    const m = text.match(/^rgba?\(\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)/i);
    if (!m) return '';
    const part = n => Math.max(0, Math.min(255, Math.round(Number(n)))).toString(16).padStart(2, '0');
    return `#${part(m[1])}${part(m[2])}${part(m[3])}`;
  }

  function colorProbe(className, property = 'color', extraClass = '') {
    const slide = document.createElement('div');
    slide.className = 'slide qsd-style-probe-slide';
    const el = document.createElement('span');
    el.className = `${className || ''} ${extraClass || ''}`.trim();
    el.textContent = 'x';
    slide.appendChild(el);
    els.slideCanvas.appendChild(slide);
    const value = getComputedStyle(el).getPropertyValue(property);
    slide.remove();
    return cssColorToHex(value);
  }

  function updateTemplatePalette() {
    // The template may add colors, but QSD's base palette must never disappear
    // when custom.css is deleted or disabled. Colors are serialized as hex
    // values so cards do not depend on named CSS classes at render time.
    const addedNames = [...new Set([...String(previewCss || '').matchAll(/\.((?:qsd-color-)[A-Za-z0-9_-]+)/g)].map(m => m[1]))]
      .filter(className => !BUILTIN_PALETTE.some(c => c.className === className)).sort();
    const builtins = BUILTIN_PALETTE.map(entry => ({ ...entry, hex: colorProbe(entry.className, 'color') || entry.hex }));
    const added = addedNames.map(className => ({ className, hex: colorProbe(className, 'color'), label: className.replace(/^qsd-color-/, '').replace(/-/g, ' ') })).filter(x => x.hex);
    templateColors = [...builtins, ...added];
    const previous = els.textPaletteInput.value;
    els.textPaletteInput.innerHTML = '';
    for (const entry of templateColors) {
      const option = document.createElement('option'); option.value = entry.className; option.textContent = `● ${entry.label} · ${entry.hex.toUpperCase()}`; option.style.color = entry.hex;
      els.textPaletteInput.appendChild(option);
    }
    const custom = document.createElement('option'); custom.value = 'custom'; custom.textContent = 'Custom color…'; els.textPaletteInput.appendChild(custom);
    els.textPaletteInput.value = templateColors.some(c => c.className === previous) ? previous : 'custom';
    renderCanvas();
    renderProperties();
  }

  function populatePaletteSelect(select, currentHex = '', allowDefault = false, currentPalette = '') {
    const normalized = normalizeOptionalHex(currentHex);
    const prior = select.value;
    select.innerHTML = '';
    if (allowDefault) {
      const option = document.createElement('option'); option.value = 'default'; option.textContent = 'Template default'; select.appendChild(option);
    }
    for (const entry of templateColors) {
      const option = document.createElement('option'); option.value = entry.className; option.textContent = `● ${entry.label} · ${entry.hex.toUpperCase()}`; option.style.color = entry.hex; select.appendChild(option);
    }
    const custom = document.createElement('option'); custom.value = 'custom'; custom.textContent = 'Custom color…'; select.appendChild(custom);
    if (currentPalette && templateColors.some(c => c.className === currentPalette)) select.value = currentPalette;
    else if (!normalized) select.value = allowDefault ? 'default' : (templateColors.some(c => c.className === prior) ? prior : 'custom');
    else {
      const match = templateColors.find(c => c.hex.toLowerCase() === normalized.toLowerCase());
      select.value = match ? match.className : 'custom';
    }
  }

  function paletteHex(className, fallback = '#333333') {
    return templateColors.find(c => c.className === className)?.hex || fallback;
  }

  function paletteChoice(select, customInput, allowDefault = false, fallback = '#333333') {
    if (allowDefault && select.value === 'default') return { palette: '', color: '' };
    if (select.value === 'custom') return { palette: '', color: normalizeHexColor(customInput.value || fallback) };
    const entry = templateColors.find(c => c.className === select.value);
    return entry ? { palette: entry.className, color: entry.hex } : { palette: '', color: normalizeHexColor(customInput.value || fallback) };
  }

  function resolvedCardDefault(which) {
    const slide = document.createElement('div');
    slide.className = 'slide qsd-style-probe-slide';
    const card = document.createElement('div'); card.className = 'card';
    const heading = document.createElement('span'); heading.className = 'card-heading'; heading.textContent = 'x';
    card.appendChild(heading); slide.appendChild(card); els.slideCanvas.appendChild(slide);
    const value = which === 'heading' ? getComputedStyle(heading).color : getComputedStyle(card).backgroundColor;
    slide.remove();
    return cssColorToHex(value);
  }

  function applyCardAppearanceInputs() {
    const obj = selectedObject(); if (!obj || obj.type !== 'card') return;
    const bg = paletteChoice(els.cardBackgroundPaletteInput, els.cardBackgroundInput, true, '#f5f5f5');
    const heading = paletteChoice(els.cardHeadingPaletteInput, els.cardHeadingColorInput, true, '#8b0000');
    obj.cardBackgroundPalette = bg.palette; obj.cardBackground = bg.color;
    obj.cardHeadingPalette = heading.palette; obj.cardHeadingColor = heading.color;
    if (obj.cardBackground) els.cardBackgroundInput.value = obj.cardBackground;
    if (obj.cardHeadingColor) els.cardHeadingColorInput.value = obj.cardHeadingColor;
    els.cardBackgroundInput.disabled = els.cardBackgroundPaletteInput.value !== 'custom';
    els.cardHeadingColorInput.disabled = els.cardHeadingPaletteInput.value !== 'custom';
    renderCanvas(); scheduleSync();
  }


  function positionFlowFromTitle() {
    const heading = els.slideTitle.firstElementChild || els.slideTitle;
    const style = getComputedStyle(heading);
    const marginBottom = numberOr(parseFloat(style.marginBottom), 0);
    const titleHeight = Math.max(58, heading.scrollHeight || els.slideTitle.scrollHeight || 0);
    const flowTop = Math.round(titleHeight + marginBottom + 8);
    els.flowLayer.style.top = `${flowTop}px`;
    els.flowLayer.style.height = `${Math.max(80, CANVAS_H - flowTop)}px`;
  }


  function renderAll() {
    applyPreviewTheme();
    if (model.slides.length === 0) model.slides.push({ level: 2, title: 'Slide 1', headingAttrs: '', bodyFontSize: null, comment: '', notes: '', flowContent: '', objects: [] });
    renderSlideList();
    renderCanvas();
    renderProperties();
    updateScale();
    els.sourceSnapshot.value = serializeDocument(model);
    updateStatus();
  }

  function updateStatus() {
    const sectionCount = model.slides.filter(slide => slide.level === 1).length;
    const draft = serializeDocument(model);
    const local = hostBaseSource !== null && (draft !== modelBaseline || !!inFlightWrite || sourceConflict);
    const failed = sourceConflict || !!draftSaveError;
    els.saveIndicator.dataset.status = failed ? 'failed' : local || !diskSaved ? 'pending' : 'saved';
    els.saveIndicator.textContent = sourceConflict ? '● Edit conflict — recover draft'
      : draftSaveError ? '● Save failed — retry Save Now'
      : local ? '● Saving changes…'
      : diskSaved ? '✓ Saved to disk' : '● Unsaved changes in VS Code';
    els.saveNowBtn.disabled = sourceConflict || hostBaseSource === null;
    els.resolveConflictBtn.disabled = !sourceConflict;
    els.saveNowBtn.title = sourceConflict ? 'Save blocked by source conflict. Use Save Draft As to recover safely.' : 'Write the current design to the .qmd file now';
    els.saveDraftAsBtn.disabled = draftSaveInProgress;
    els.statusText.textContent = `${model.slides.length} slides · ${sectionCount} sections · source v${externalVersion}${draftSaveError ? ' · ' + draftSaveError : ''}`;
    // Keep an emergency copy in VS Code webview state until disk saving is
    // confirmed. Preserve unrelated UI settings (pane widths, zoom, etc.).
    const state = vscode.getState() || {};
    if (hostBaseSource === null) return;
    const backup = local ? draft : null;
    if (state.recoveryDraft !== backup) vscode.setState({...state,recoveryDraft:backup});
  }

  function sectionKey(slide, index) {
    return `${index}:${slide?.title || ''}`;
  }

  function sectionTitleForSlide(index) {
    for (let i = index; i >= 0; i--) if (model.slides[i]?.level === 1) return model.slides[i].title || 'Untitled section';
    return '';
  }

  function selectedSectionIndex() {
    for (let i = selectedSlideIndex; i >= 0; i--) if (model.slides[i]?.level === 1) return i;
    return -1;
  }

  function ensureSelectedSectionExpanded() {
    const idx = selectedSectionIndex();
    if (idx >= 0 && selectedSlideIndex !== idx) collapsedSections.delete(sectionKey(model.slides[idx], idx));
  }

  // V4: one navigator card per slide. Never modify the slide model to render it;
  // TODO comments, speaker notes, and native Quarto source remain unchanged.
  function slideActionIcon(name) {
    const paths = {
      eye: '<path d="M2 12s3.8-7 10-7 10 7 10 7-3.8 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
      'eye-off': '<path d="M3 3l18 18M10.6 5.1A11 11 0 0 1 12 5c6.2 0 10 7 10 7a14 14 0 0 1-3.3 3.9M6.6 6.6C3.6 8.4 2 12 2 12s3.8 7 10 7c1.7 0 3.2-.5 4.5-1.3"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/>',
      hash: '<path d="M4 9h16M4 15h16M11 3 7 21M17 3l-4 18"/>',
      up: '<path d="m6 15 6-6 6 6"/>',
      down: '<path d="m6 9 6 6 6-6"/>',
      copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
      trash: '<path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 10v6M14 10v6"/>',
      notes: '<path d="M8 3h9l4 4v14H8a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z"/><path d="M17 3v5h4M10 12h7M10 16h6"/>',
      todo: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="m8 12 3 3 5-6"/>',
      section: '<path d="M3 5h18M3 12h12M3 19h18"/>',
      chevron: '<path d="m9 18 6-6-6-6"/>'
    };
    return `<svg class="qsd-action-svg" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] || paths.section}</svg>`;
  }

  function navigatorButton(icon, label, action, disabled = false) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'thumb-action';
    button.title = label;
    button.setAttribute('aria-label', label);
    button.innerHTML = slideActionIcon(icon);
    button.disabled = disabled;
    button.addEventListener('click', event => {
      event.preventDefault(); event.stopPropagation();
      if (!button.disabled) action();
    });
    return button;
  }

  function activateNavigatorSlide(index) {
    selectedSlideIndex = index;
    clearSelection(); // Reclicking the active slide also selects the slide, not its former object.
    setRightPaneMode('properties');
    renderAll();
  }

  function actionForNavigatorSlide(index, action) {
    selectedSlideIndex = index;
    clearSelection();
    action();
  }

  function moveSlideByDrop(from, to) {
    if (from === to || from < 0 || to < 0 || from >= model.slides.length || to >= model.slides.length) return;
    const moving = model.slides[from];
    const target = model.slides[to];
    if (moving.level === 1) {
      // Move an entire section, never detach its children from their heading.
      if (target.level !== 1) return;
      const section = sectionBoundsAt(from);
      if (to >= section.start && to < section.end) return;
      const chunk = model.slides.splice(section.start, section.end - section.start);
      const targetIndex = model.slides.indexOf(target);
      let insertAt = targetIndex;
      if (from < to) {
        insertAt++;
        while (insertAt < model.slides.length && model.slides[insertAt].level !== 1) insertAt++;
      }
      model.slides.splice(insertAt, 0, ...chunk);
      selectedSlideIndex = insertAt;
      collapsedSections.clear();
    } else {
      // Ordinary slides retain the existing cross-section movement semantics.
      model.slides.splice(from, 1);
      const targetIndex = model.slides.indexOf(target);
      const insertAt = targetIndex + (from < to ? 1 : 0);
      model.slides.splice(insertAt, 0, moving);
      selectedSlideIndex = insertAt;
    }
    clearSelection(); renderAll(); syncNow();
  }

  // Render a full 1280 x 720 slide off the shared model, then uniformly scale it.
  // Unlike the old thumbnail approximation, typography, objects and images are
  // all transformed together. Never attach editing handlers to these read-only nodes.
  function createSlideThumbnailSurface(slide) {
    const surface = document.createElement('section');
    surface.className = 'slide-canvas reveal thumb-slide-surface' + (slide.level === 1 ? ' section-slide' : '');
    const bg = String(slide.headingAttrs || '').match(/(?:data-)?background-color\s*=\s*["']?(#[a-f0-9]{6})/i)?.[1];
    surface.style.backgroundColor = bg || previewTheme.bodyBg || (slide.level === 1 ? '#20304b' : '#fff');
    if (previewTheme.bodyColor) surface.style.color = previewTheme.bodyColor;
    const heading = document.createElement('div');
    heading.className = 'slide-title';
    const tag = slide.level === 1 ? 'h1' : 'h2';
    const titleNode = document.createElement(tag);
    titleNode.innerHTML = inlineMarkdown(slide.title || '');
    heading.appendChild(titleNode);
    surface.appendChild(heading);

    const flow = document.createElement('div'); flow.className = 'flow-layer';
    if (String(slide.flowContent || '').trim()) flow.innerHTML = renderFlowMarkdown(slide.flowContent);
    if (slide.bodyFontSize != null) flow.style.fontSize = `${round1(slide.bodyFontSize)}px`;
    surface.appendChild(flow);

    const layer = document.createElement('div'); layer.className = 'objects-layer';
    for (const obj of slide.objects || []) layer.appendChild(createThumbnailObject(obj));
    surface.appendChild(layer);
    // The main canvas calculates this dynamically after rendering the title;
    // reproduce the same title-to-flow spacing in the thumbnail.
    requestAnimationFrame(() => {
      if (!surface.isConnected) return;
      const style = getComputedStyle(titleNode);
      const top = Math.round(Math.max(58, titleNode.scrollHeight || 0) + numberOr(parseFloat(style.marginBottom), 0) + 8);
      flow.style.top = `${top}px`;
      flow.style.height = `${Math.max(80, CANVAS_H-top)}px`;
    });
    return surface;
  }

  function createThumbnailObject(obj) {
    if (obj.type === 'arrow') {
      const node = document.createElement('div'); node.className = 'qsd-arrow-object';
      const svg = document.createElementNS('http://www.w3.org/2000/svg','svg');
      svg.setAttribute('viewBox', `0 0 ${CANVAS_W} ${CANVAS_H}`);
      svg.setAttribute('class','qsd-arrow-svg');
      const points = arrowPoints(obj);
      const path = document.createElementNS('http://www.w3.org/2000/svg','path');
      setArrowPathAttributes(path,obj,points); svg.appendChild(path);
      if (obj.startHead === 'arrow') svg.appendChild(createArrowHead(points[0].x,points[0].y,points[1].x,points[1].y,obj));
      if (obj.endHead !== 'none') {
        const last = points.length - 1;
        svg.appendChild(createArrowHead(points[last].x,points[last].y,points[last-1].x,points[last-1].y,obj));
      }
      node.appendChild(svg); return node;
    }
    if (obj.type === 'shape') {
      const node = document.createElement('div');
      node.className = `qsd-object shape shape-${obj.shapeType || 'rectangle'}`;
      applyObjectGeometry(node,obj);
      const svg = document.createElementNS('http://www.w3.org/2000/svg','svg');
      svg.setAttribute('class','qsd-shape-svg');
      svg.setAttribute('viewBox',`0 0 ${Math.max(1,obj.w)} ${Math.max(1,obj.h)}`);
      svg.setAttribute('preserveAspectRatio','none');
      const fill = obj.fillColor === 'none' ? 'none' : normalizePaint(obj.fillPalette ? paletteHex(obj.fillPalette,obj.fillColor || '#fff') : obj.fillColor,'#fff');
      const stroke = obj.strokeColor === 'none' ? 'none' : normalizePaint(obj.strokePalette ? paletteHex(obj.strokePalette,obj.strokeColor || '#333') : obj.strokeColor,'#333');
      const sw = stroke === 'none' ? 0 : clamp(numberOr(obj.strokeWidth,2),0,12);
      const shape = document.createElementNS('http://www.w3.org/2000/svg',obj.shapeType === 'ellipse' ? 'ellipse':'rect');
      if (obj.shapeType === 'ellipse') {
        shape.setAttribute('cx',String(obj.w/2)); shape.setAttribute('cy',String(obj.h/2));
        shape.setAttribute('rx',String(Math.max(0,obj.w/2-sw/2))); shape.setAttribute('ry',String(Math.max(0,obj.h/2-sw/2)));
      } else {
        shape.setAttribute('x',String(sw/2)); shape.setAttribute('y',String(sw/2));
        shape.setAttribute('width',String(Math.max(0,obj.w-sw))); shape.setAttribute('height',String(Math.max(0,obj.h-sw)));
        if (obj.shapeType === 'roundrect') shape.setAttribute('rx',String(Math.min(24,obj.w/5,obj.h/5)));
      }
      shape.setAttribute('fill',fill); shape.setAttribute('stroke',stroke); shape.setAttribute('stroke-width',String(sw));
      svg.style.opacity = String(clamp(numberOr(obj.opacity,100),0,100)/100);
      svg.appendChild(shape); node.appendChild(svg); return node;
    }
    const node = document.createElement('div');
    node.className = `qsd-object ${obj.type}` + (obj.type === 'callout' ? ` callout callout-${obj.calloutType || 'note'} callout-style-${obj.calloutAppearance || 'default'}` : '');
    if (obj.type === 'card') node.dataset.cardTemplate = obj.cardTemplate || 'classic';
    if (obj.type === 'card') node.dataset.compareLayout = obj.comparisonLayout === 'stacked' ? 'stacked' : 'side-by-side';
    if (obj.type === 'mathblock') node.dataset.mathKind = obj.mathKind || 'theorem';
    applyObjectGeometry(node,obj);
    node.style.opacity = String(clamp(numberOr(obj.opacity,100),0,100)/100);
    if (obj.type === 'card') {
      const bg = obj.cardBackgroundPalette ? paletteHex(obj.cardBackgroundPalette,obj.cardBackground || '#f5f5f5') : obj.cardBackground;
      if (bg) node.style.backgroundColor=bg;
    }
    const content = document.createElement('div'); content.className = 'qsd-content';
    content.style.fontSize = `${obj.fontSize}px`;
    content.innerHTML = renderObjectContent(obj);
    if (obj.type === 'card') {
      const headingColor = obj.cardHeadingPalette ? paletteHex(obj.cardHeadingPalette,obj.cardHeadingColor || '#8b0000') : obj.cardHeadingColor;
      if (headingColor) content.querySelectorAll('.card-heading').forEach(el => {el.style.color=headingColor;});
    }
    node.appendChild(content);
    return node;
  }

  function updateThumbnailScales() {
    for (const canvas of els.slideList.querySelectorAll('.thumb-canvas')) {
      const surface = canvas.querySelector('.thumb-slide-surface');
      if (!surface) continue;
      const available = Math.max(1, canvas.clientWidth);
      surface.style.transform = `scale(${available / CANVAS_W})`;
    }
  }

  function refreshCurrentSlideThumbnail() {
    const card = [...els.slideList.querySelectorAll('.slide-thumb')].find(el => Number(el.dataset.slideIndex) === selectedSlideIndex);
    const existing = card?.querySelector('.thumb-slide-surface');
    if (!existing) { renderSlideList(); return; }
    existing.replaceWith(createSlideThumbnailSurface(currentSlide()));
    requestAnimationFrame(updateThumbnailScales);
  }

  function renderSlideList() {
    ensureSelectedSectionExpanded();
    const previousScrollTop = els.slideList.scrollTop;
    const previousScrollLeft = els.slideList.scrollLeft;
    els.slideList.replaceChildren();
    let insideSection = false;
    let currentSectionCollapsed = false;
    model.slides.forEach((slide, index) => {
      const isSection = slide.level === 1;
      if (isSection) {
        insideSection = true;
        currentSectionCollapsed = collapsedSections.has(sectionKey(slide, index));
      } else if (insideSection && currentSectionCollapsed) return;

      const visibility = slideVisibility(slide);
      const item = document.createElement('div');
      item.className = 'slide-thumb' + (isSection ? ' section-thumb' : (insideSection ? ' in-section' : '')) +
        (visibility !== 'visible' ? ' qsd-nonvisible' : '') + (index === selectedSlideIndex ? ' selected' : '');
      item.dataset.slideIndex = String(index);
      item.setAttribute('role', 'option');
      item.setAttribute('aria-selected', String(index === selectedSlideIndex));
      item.tabIndex = 0;
      item.title = 'Select slide; right-click for cross-talk copy and paste';
      item.addEventListener('click', () => activateNavigatorSlide(index));
      item.addEventListener('keydown', event => {
        if (event.target !== item) return;
        if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); activateNavigatorSlide(index); }
      });
      item.addEventListener('contextmenu', event => {
        event.preventDefault(); selectedSlideIndex = index; clearSelection(); renderAll();
        showSlideContextMenu(event.clientX, event.clientY);
      });

      // Native HTML drag/drop for slides; a section is a single movable group.
      item.draggable = true;
      item.addEventListener('dragstart', event => {
        if (event.target.closest && event.target.closest('button')) {event.preventDefault();return;}
        event.dataTransfer.effectAllowed = 'move';
        event.dataTransfer.setData('application/x-qsd-slide-index', String(index));
        event.dataTransfer.setData('text/plain', `QSD slide ${index + 1}`);
        item.classList.add('dragging');
      });
      item.addEventListener('dragend', () => {
        els.slideList.querySelectorAll('.dragging,.drop-target').forEach(el => el.classList.remove('dragging','drop-target'));
      });
      item.addEventListener('dragover', event => {
        const types = Array.from(event.dataTransfer?.types || []);
        if (!types.includes('application/x-qsd-slide-index')) return;
        event.preventDefault(); item.classList.add('drop-target');
      });
      item.addEventListener('dragleave', () => item.classList.remove('drop-target'));
      item.addEventListener('drop', event => {
        event.preventDefault(); event.stopPropagation(); item.classList.remove('drop-target');
        if (!Array.from(event.dataTransfer?.types || []).includes('application/x-qsd-slide-index')) return;
        const from = Number(event.dataTransfer.getData('application/x-qsd-slide-index'));
        if (Number.isInteger(from)) moveSlideByDrop(from, index);
      });

      const top = document.createElement('div'); top.className = 'thumb-card-top';
      const number = document.createElement('span'); number.className = 'thumb-number'; number.textContent = String(index + 1);
      const actions = document.createElement('div'); actions.className = 'thumb-actions';
      const nextVisibility = ({visible:'hidden',hidden:'uncounted',uncounted:'visible'})[visibility];
      actions.appendChild(navigatorButton(visibility === 'hidden' ? 'eye-off' : visibility === 'uncounted' ? 'hash' : 'eye',
        `${visibility}. Change to ${nextVisibility}`, () => actionForNavigatorSlide(index, cycleSlideVisibility)));
      // The same move algorithm as the original toolbar preserves section semantics.
      const upAllowed = isSection ? model.slides.slice(0,index).some(s => s.level === 1) : index > 0;
      const downAllowed = isSection ? model.slides.slice(index+1).some(s => s.level === 1) : index < model.slides.length-1;
      actions.appendChild(navigatorButton('up', 'Move slide up', () => actionForNavigatorSlide(index, () => moveSlide(-1)), !upAllowed));
      actions.appendChild(navigatorButton('down', 'Move slide down', () => actionForNavigatorSlide(index, () => moveSlide(1)), !downAllowed));
      actions.appendChild(navigatorButton('copy', 'Duplicate this slide', () => actionForNavigatorSlide(index, duplicateSlide)));
      actions.appendChild(navigatorButton('trash', 'Delete this slide', () => actionForNavigatorSlide(index, deleteSlide)));
      top.append(number, actions);
      item.appendChild(top);

      const thumb = document.createElement('div');
      thumb.className = 'thumb-canvas';
      thumb.appendChild(createSlideThumbnailSurface(slide));
      if (visibility !== 'visible') {
        const marker = document.createElement('span'); marker.className = 'qsd-visibility-marker';
        marker.textContent = visibility === 'hidden' ? 'HIDDEN' : 'UNCOUNTED';
        thumb.appendChild(marker);
      }
      item.appendChild(thumb);

      const footer = document.createElement('div'); footer.className = 'thumb-card-footer';
      const label = document.createElement('span'); label.className = 'thumb-label'; label.textContent = slide.title || 'Untitled';
      footer.appendChild(label);
      const badges = document.createElement('div'); badges.className = 'thumb-badges';
      if ((slide.comment || '').trim()) {
        const todo = document.createElement('span'); todo.className = 'thumb-meta thumb-todo';
        todo.innerHTML = slideActionIcon('todo'); todo.title = `TODO: ${slide.comment}`;
        todo.setAttribute('aria-label', 'Slide has TODO comment'); badges.appendChild(todo);
      }
      if ((slide.notes || '').trim()) {
        const notes = document.createElement('span'); notes.className = 'thumb-meta thumb-notes';
        notes.innerHTML = slideActionIcon('notes'); notes.title = 'Speaker notes';
        notes.setAttribute('aria-label', 'Slide has speaker notes'); badges.appendChild(notes);
      }
      if (isSection) {
        const collapse = navigatorButton('chevron', currentSectionCollapsed ? 'Expand section' : 'Collapse section', () => {
          const key = sectionKey(slide,index);
          if (collapsedSections.has(key)) collapsedSections.delete(key); else collapsedSections.add(key);
          renderSlideList();
        });
        collapse.classList.add('section-collapse-btn');
        collapse.setAttribute('aria-expanded', String(!currentSectionCollapsed));
        if (!currentSectionCollapsed) collapse.classList.add('expanded');
        badges.appendChild(collapse);
      }
      footer.appendChild(badges); item.appendChild(footer);
      els.slideList.appendChild(item);
    });
    // Replacing all cards otherwise resets the navigator's scroll position.
    els.slideList.scrollTop = previousScrollTop;
    els.slideList.scrollLeft = previousScrollLeft;
    updateSlideActionButtons();
    requestAnimationFrame(updateThumbnailScales);
    els.visibilityBtn.textContent = ({visible:'Visible',hidden:'Hidden',uncounted:'Uncounted'})[slideVisibility(currentSlide())];
    renderTodos();
    if (els.stageSlideLabel) {
      const slide = currentSlide();
      els.stageSlideLabel.textContent = slide?.title || 'Untitled slide';
      els.stageSlideMeta.textContent = `Slide ${selectedSlideIndex + 1} of ${model.slides.length}` + (slide?.level === 1 ? ' · Section' : '');
    }
  }

  function renderTodos() {
    els.todoList.innerHTML = '';
    const todos = model.slides.map((slide, index) => ({ slide, index, text: String(slide.comment || '').trim() })).filter(t => t.text);
    els.todoCountBadge.textContent = String(todos.length);
    els.todoSummary.textContent = todos.length ? `${todos.length} TODO${todos.length === 1 ? '' : 's'} in this presentation.` : 'No slide TODOs.';
    for (const todo of todos) {
      const button = document.createElement('button');
      button.className = 'todo-item';
      const context = sectionTitleForSlide(todo.index);
      const where = context && context !== todo.slide.title ? `${context} / ${todo.slide.title}` : todo.slide.title;
      button.innerHTML = `<span class="todo-slide">${escapeHtml(where || 'Untitled')}</span><span class="todo-text">${escapeHtml(todo.text.replace(/\s+/g, ' ').slice(0, 220))}</span>`;
      button.addEventListener('click', () => {
        selectedSlideIndex = todo.index;
        clearSelection();
        ensureSelectedSectionExpanded();
        renderAll();
        setRightPaneMode('properties');
        requestAnimationFrame(() => { els.slideCommentInput.focus(); els.slideCommentInput.select(); });
      });
      els.todoList.appendChild(button);
    }
  }

  function sectionBoundsAt(index) {
    if (model.slides[index]?.level !== 1) return null;
    let end = index + 1;
    while (end < model.slides.length && model.slides[end].level !== 1) end++;
    return { start: index, end };
  }

  function normalSegmentBounds(index) {
    let start = index;
    while (start > 0 && model.slides[start - 1].level !== 1) start--;
    let end = index + 1;
    while (end < model.slides.length && model.slides[end].level !== 1) end++;
    return { start, end };
  }

  function canMoveSlide(direction) {
    const slide = currentSlide();
    if (!slide) return false;
    if (slide.level !== 1) {
      // Ordinary slides may cross # section boundaries. Swapping with the
      // adjacent section heading naturally changes section membership.
      return direction < 0 ? selectedSlideIndex > 0 : selectedSlideIndex + 1 < model.slides.length;
    }
    if (direction < 0) {
      let prev = selectedSlideIndex - 1;
      while (prev >= 0 && model.slides[prev].level !== 1) prev--;
      return prev >= 0;
    }
    const current = sectionBoundsAt(selectedSlideIndex);
    return !!current && current.end < model.slides.length && model.slides[current.end].level === 1;
  }

  function moveSlide(direction) {
    if (!canMoveSlide(direction)) return;
    const slide = currentSlide();
    if (slide.level !== 1) {
      const other = selectedSlideIndex + direction;
      [model.slides[selectedSlideIndex], model.slides[other]] = [model.slides[other], model.slides[selectedSlideIndex]];
      selectedSlideIndex = other;
    } else {
      const current = sectionBoundsAt(selectedSlideIndex);
      const currentBlock = model.slides.splice(current.start, current.end - current.start);
      if (direction > 0) {
        const nextStart = current.start;
        let nextEnd = nextStart + 1;
        while (nextEnd < model.slides.length && model.slides[nextEnd].level !== 1) nextEnd++;
        const nextBlock = model.slides.splice(nextStart, nextEnd - nextStart);
        model.slides.splice(current.start, 0, ...nextBlock, ...currentBlock);
        selectedSlideIndex = current.start + nextBlock.length;
      } else {
        let prevStart = current.start - 1;
        while (prevStart >= 0 && model.slides[prevStart].level !== 1) prevStart--;
        const prevEnd = current.start;
        const prevBlock = model.slides.splice(prevStart, prevEnd - prevStart);
        model.slides.splice(prevStart, 0, ...currentBlock, ...prevBlock);
        selectedSlideIndex = prevStart;
      }
    }
    collapsedSections.clear();
    clearSelection(); renderAll(); syncNow();
  }

  function updateSlideActionButtons() {
    els.moveSlideUpBtn.disabled = !canMoveSlide(-1);
    els.moveSlideDownBtn.disabled = !canMoveSlide(1);
  }

  function renderCanvas() {
    refreshAttachedArrows(currentSlide());
    renderSlideTitle();
    renderFlow();
    renderCommentBadge();
    els.objectsLayer.innerHTML = '';
    const slide = currentSlide();
    if (!slide) return;
    for (const obj of slide.objects) els.objectsLayer.appendChild(createObjectElement(obj));
    requestDotPreviews(els.objectsLayer);
    // Thumbnails share the same Graphviz preview cache and have no editor handlers.
    requestDotPreviews(els.slideList);
    els.preservedBadge.hidden = true;
  }

  function renderSlideTitle() {
    const slide = currentSlide();
    const title = slide?.title || '';
    const level = slide?.level === 1 ? 1 : 2;
    const tag = level === 1 ? 'h1' : 'h2';
    let heading = els.slideTitle.firstElementChild;
    if (!heading || heading.tagName.toLowerCase() !== tag) {
      els.slideTitle.innerHTML = '';
      heading = document.createElement(tag);
      els.slideTitle.appendChild(heading);
    }
    heading.innerHTML = inlineMarkdown(title);
    els.slideCanvas.classList.toggle('section-slide', level === 1);
    if (document.activeElement !== els.slideTypeInput) els.slideTypeInput.value = String(level);
    els.slideTitleLabel.textContent = level === 1 ? 'Section title' : 'Slide title';
    if (document.activeElement !== els.slideTitleInput) els.slideTitleInput.value = title;
    if (document.activeElement !== els.slideCommentInput) els.slideCommentInput.value = slide?.comment || '';
    if (document.activeElement !== els.speakerNotesInput) els.speakerNotesInput.value = slide?.notes || '';
    typesetMath(heading).finally(() => requestAnimationFrame(positionFlowFromTitle));
  }

  function renderCommentBadge() {
    const hasComment = !!(currentSlide()?.comment || '').trim();
    els.commentBadge.hidden = !hasComment;
  }

  function renderFlow() {
    const slide = currentSlide();
    if (!slide) return;
    const content = slide.flowContent || '';
    els.flowLayer.innerHTML = content.trim()
      ? renderFlowMarkdown(content)
      : (slide.level === 1 || slide.objects.length ? '' : '<div class="flow-placeholder">Click here or use the right panel to add normal slide content.</div>');
    els.flowLayer.classList.toggle('flow-selected', selectionCount() === 0);
    if (slide.bodyFontSize != null) els.flowLayer.style.fontSize = `${round1(slide.bodyFontSize)}px`;
    else els.flowLayer.style.removeProperty('font-size');
    typesetMath(els.flowLayer);
    requestDotPreviews(els.flowLayer);
  }

  els.flowLayer.addEventListener('pointerdown', (event) => {
    event.stopPropagation();
    const active = document.activeElement; if (active && typeof active.blur === 'function') active.blur();
    clearSelection();
    renderCanvas(); renderProperties();
  });
  els.flowLayer.addEventListener('dblclick', (event) => {
    event.stopPropagation();
    clearSelection();
    renderCanvas(); renderProperties();
    openContentEditor();
  });

  function isObjectDoubleActivation(obj, event) {
    // Only plain primary-button clicks participate. Modifier clicks are used
    // for multi-selection and must never unexpectedly open an editor.
    const primary = event.button == null || event.button === 0;
    const plain = primary && !event.shiftKey && !event.metaKey && !event.ctrlKey && !event.altKey;
    const now = performance.now();
    const isDouble = plain && lastObjectActivationId === obj.id && (now - lastObjectActivationAt) <= DOUBLE_ACTIVATION_MS;
    if (plain) {
      lastObjectActivationId = isDouble ? '' : obj.id;
      lastObjectActivationAt = isDouble ? 0 : now;
    } else {
      lastObjectActivationId = '';
      lastObjectActivationAt = 0;
    }
    return isDouble;
  }

  function activateObjectContent(obj) {
    if (obj.type === 'chart') {
      vscode.postMessage({type:'loadChart',specPath:obj.chartSpec});
      return;
    }
    if (obj.type === 'drawio') {
      vscode.postMessage({ type:'openDrawio', path:obj.content });
      return;
    }
    if (obj.type === 'image') {
      vscode.postMessage({ type: 'pickImage', mode: 'replace', objectId: obj.id });
      return;
    }
    if (['card','callout','mathblock','textbox','equation','code','table'].includes(obj.type)) openContentEditor();
  }

  function createObjectElement(obj) {
    if (obj.type === 'arrow') return createArrowElement(obj);
    if (obj.type === 'shape') return createShapeElement(obj);

    const el = document.createElement('div');
    const calloutClasses = obj.type === 'callout'
      ? ` callout callout-${obj.calloutType || 'note'} callout-style-${obj.calloutAppearance || 'default'}`
      : '';
    el.className = `qsd-object ${obj.type}${calloutClasses}` + (selectedObjectIds.has(obj.id) ? ' selected' : '') + (obj.id === selectedObjectId ? ' primary-selected' : '');
    el.dataset.id = obj.id;
    if (obj.type === 'card') el.dataset.cardTemplate = obj.cardTemplate || 'classic';
    if (obj.type === 'card') el.dataset.compareLayout = obj.comparisonLayout === 'stacked' ? 'stacked' : 'side-by-side';
    if (obj.type === 'mathblock') el.dataset.mathKind = obj.mathKind || 'theorem';
    applyObjectGeometry(el, obj);
    el.style.opacity = String(clamp(numberOr(obj.opacity, 100), 0, 100) / 100);
    if (obj.type === 'card') {
      const background = obj.cardBackgroundPalette ? paletteHex(obj.cardBackgroundPalette, obj.cardBackground || '#f5f5f5') : obj.cardBackground;
      const headingColor = obj.cardHeadingPalette ? paletteHex(obj.cardHeadingPalette, obj.cardHeadingColor || '#8b0000') : obj.cardHeadingColor;
      if (background) el.style.backgroundColor = background;
      if (headingColor) el.style.setProperty('--qsd-card-heading-color', headingColor);
    }

    const content = document.createElement('div');
    content.className = 'qsd-content';
    content.style.fontSize = `${obj.fontSize}px`;
    content.innerHTML = renderObjectContent(obj);
    if (obj.type === 'card') {
      const headingColor = obj.cardHeadingPalette ? paletteHex(obj.cardHeadingPalette, obj.cardHeadingColor || '#8b0000') : obj.cardHeadingColor;
      if (headingColor) content.querySelectorAll('.card-heading').forEach(node => { node.style.color = headingColor; });
    }
    el.appendChild(content);
    typesetMath(content).finally(() => { if (obj.fitText && obj.type !== 'image' && obj.type !== 'drawio' && obj.type !== 'chart') requestAnimationFrame(() => fitContent(content, obj.fontSize)); });

    if (obj.fragment) el.appendChild(makeFragmentBadge(obj));

    const handle = document.createElement('div');
    handle.className = 'resize-handle';
    handle.addEventListener('pointerdown', e => startResize(e, obj));
    el.appendChild(handle);

    el.addEventListener('pointerdown', (event) => {
      if (event.target === handle) return;
      event.stopPropagation();
      const doubleActivate = isObjectDoubleActivation(obj, event);
      const additive = event.shiftKey || event.metaKey || event.ctrlKey;
      selectObject(obj.id, additive, true);
      if (doubleActivate && selectionCount() === 1 && selectedObjectId === obj.id) {
        event.preventDefault();
        activateObjectContent(obj);
        return;
      }
      if (selectedObjectIds.has(obj.id)) {
        if (selectionCount() > 1) startSelectionDrag(event, obj);
        else startDrag(event, obj);
      }
    });
    // Keep native dblclick only as a fallback for environments where the node
    // survives both clicks. The model-level pointer tracker above is the
    // reliable path when renderCanvas rebuilds object nodes after selection.
    el.addEventListener('dblclick', (event) => {
      event.stopPropagation();
      setSingleSelection(obj.id);
      renderProperties();
      activateObjectContent(obj);
    });
    return el;
  }

  function createShapeElement(obj) {
    const el = document.createElement('div');
    el.className = `qsd-object shape shape-${obj.shapeType || 'rectangle'}` + (selectedObjectIds.has(obj.id) ? ' selected' : '') + (obj.id === selectedObjectId ? ' primary-selected' : '');
    el.dataset.id = obj.id;
    applyObjectGeometry(el, obj);

    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'qsd-shape-svg');
    svg.setAttribute('viewBox', `0 0 ${Math.max(1,obj.w)} ${Math.max(1,obj.h)}`);
    svg.setAttribute('preserveAspectRatio', 'none');
    svg.style.opacity = String(clamp(numberOr(obj.opacity,100),0,100)/100);
    const stroke = obj.strokeColor === 'none' ? 'none' : normalizePaint(obj.strokePalette ? paletteHex(obj.strokePalette, obj.strokeColor || '#333333') : obj.strokeColor, '#333333');
    const fill = obj.fillColor === 'none' ? 'none' : normalizePaint(obj.fillPalette ? paletteHex(obj.fillPalette, obj.fillColor || '#ffffff') : obj.fillColor, '#ffffff');
    const sw = stroke === 'none' ? 0 : clamp(numberOr(obj.strokeWidth,2),0,12);
    let shape;
    if (obj.shapeType === 'ellipse') {
      shape = document.createElementNS('http://www.w3.org/2000/svg', 'ellipse');
      shape.setAttribute('cx', String(obj.w/2)); shape.setAttribute('cy', String(obj.h/2));
      shape.setAttribute('rx', String(Math.max(0,obj.w/2-sw/2))); shape.setAttribute('ry', String(Math.max(0,obj.h/2-sw/2)));
    } else {
      shape = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      shape.setAttribute('x', String(sw/2)); shape.setAttribute('y', String(sw/2));
      shape.setAttribute('width', String(Math.max(0,obj.w-sw))); shape.setAttribute('height', String(Math.max(0,obj.h-sw)));
      if (obj.shapeType === 'roundrect') {
        const radius = Math.min(24, obj.w/5, obj.h/5);
        shape.setAttribute('rx', String(radius)); shape.setAttribute('ry', String(radius));
      }
    }
    shape.setAttribute('fill', fill);
    shape.setAttribute('stroke', stroke);
    shape.setAttribute('stroke-width', String(sw));
    svg.appendChild(shape);
    el.appendChild(svg);

    if (obj.fragment) el.appendChild(makeFragmentBadge(obj));
    const handle = document.createElement('div');
    handle.className = 'resize-handle';
    handle.addEventListener('pointerdown', e => startResize(e, obj));
    el.appendChild(handle);
    el.addEventListener('pointerdown', (event) => {
      if (event.target === handle) return;
      event.stopPropagation();
      const additive = event.shiftKey || event.metaKey || event.ctrlKey;
      selectObject(obj.id, additive, true);
      if (selectedObjectIds.has(obj.id)) {
        if (selectionCount() > 1) startSelectionDrag(event, obj);
        else startDrag(event, obj);
      }
    });
    el.addEventListener('dblclick', (event) => {
      event.stopPropagation(); setSingleSelection(obj.id); setRightPaneMode('properties'); renderCanvas(); renderProperties();
    });
    return el;
  }

  function makeFragmentBadge(obj) {
    const badge = document.createElement('div');
    badge.className = 'fragment-badge';
    badge.textContent = `F${obj.fragmentIndex == null ? '' : obj.fragmentIndex}`;
    badge.title = obj.fragmentEffect ? `Fragment ${obj.fragmentIndex ?? 'auto'} · ${obj.fragmentEffect}` : `Fragment ${obj.fragmentIndex ?? 'auto'}`;
    return badge;
  }

  function createArrowElement(obj) {
    const el = document.createElement('div');
    el.className = 'qsd-arrow-object' + (selectedObjectIds.has(obj.id) ? ' selected' : '') + (obj.id === selectedObjectId ? ' primary-selected' : '');
    el.dataset.id = obj.id;

    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', `0 0 ${CANVAS_W} ${CANVAS_H}`);
    svg.setAttribute('class', 'qsd-arrow-svg');
    svg.style.opacity = String(clamp(numberOr(obj.opacity, 100), 0, 100) / 100);

    const points = arrowPoints(obj);
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('class', 'qsd-arrow-path qsd-arrow-line');
    setArrowPathAttributes(path, obj, points);
    svg.appendChild(path);

    const hit = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    hit.setAttribute('class', 'qsd-arrow-hit-path qsd-arrow-hit');
    hit.setAttribute('d', pointsToPath(points));
    svg.appendChild(hit);

    if (obj.startHead === 'arrow') svg.appendChild(createArrowHead(points[0].x, points[0].y, points[1].x, points[1].y, obj));
    if (obj.endHead !== 'none') {
      const last = points.length - 1;
      svg.appendChild(createArrowHead(points[last].x, points[last].y, points[last - 1].x, points[last - 1].y, obj));
    }

    if (obj.id === selectedObjectId) {
      svg.appendChild(createEndpointHandle(obj, 'start'));
      svg.appendChild(createEndpointHandle(obj, 'end'));
    }

    svg.addEventListener('pointerdown', (event) => {
      const endpoint = event.target?.dataset?.endpoint;
      if (endpoint) {
        event.stopPropagation();
        setSingleSelection(obj.id);
        renderCanvas(); renderProperties();
        startArrowEndpointDrag(event, obj, endpoint);
        return;
      }
      if (event.target.classList.contains('qsd-arrow-hit') || event.target.classList.contains('qsd-arrow-line') || event.target.classList.contains('qsd-arrow-head')) {
        event.stopPropagation();
        const additive = event.shiftKey || event.metaKey || event.ctrlKey;
        selectObject(obj.id, additive, true);
        if (selectedObjectIds.has(obj.id)) {
          if (selectionCount() > 1) startSelectionDrag(event, obj);
          else startArrowDrag(event, obj);
        }
      }
    });
    el.appendChild(svg);

    if (obj.fragment) {
      const badge = makeFragmentBadge(obj);
      badge.classList.add('arrow-fragment-badge');
      badge.style.left = `${(obj.x1 + obj.x2) / 2}px`;
      badge.style.top = `${(obj.y1 + obj.y2) / 2}px`;
      el.appendChild(badge);
    }
    return el;
  }

  function arrowPoints(obj) {
    const x1 = obj.x1, y1 = obj.y1, x2 = obj.x2, y2 = obj.y2;
    if (obj.connectorType === 'elbow-h') {
      const mx = (x1 + x2) / 2;
      return [{x:x1,y:y1},{x:mx,y:y1},{x:mx,y:y2},{x:x2,y:y2}];
    }
    if (obj.connectorType === 'elbow-v') {
      const my = (y1 + y2) / 2;
      return [{x:x1,y:y1},{x:x1,y:my},{x:x2,y:my},{x:x2,y:y2}];
    }
    return [{x:x1,y:y1},{x:x2,y:y2}];
  }

  function pointsToPath(points) {
    return points.map((p, i) => `${i ? 'L' : 'M'} ${round1(p.x)} ${round1(p.y)}`).join(' ');
  }

  function setArrowPathAttributes(path, obj, points = arrowPoints(obj)) {
    path.setAttribute('d', pointsToPath(points));
    const color = obj.strokePalette ? paletteHex(obj.strokePalette, obj.strokeColor || '#333333') : (obj.strokeColor || '#333333');
    path.setAttribute('stroke', color);
    path.setAttribute('stroke-width', obj.strokeWidth || 3);
    path.setAttribute('fill', 'none');
    path.setAttribute('stroke-linecap', 'round');
    path.setAttribute('stroke-linejoin', 'round');
    if (obj.lineStyle === 'dashed') path.setAttribute('stroke-dasharray', `${Math.max(6, (obj.strokeWidth || 3) * 3)} ${Math.max(4, (obj.strokeWidth || 3) * 2)}`);
  }

  function createArrowHead(tipX, tipY, otherX, otherY, obj) {
    const polygon = document.createElementNS('http://www.w3.org/2000/svg', 'polygon');
    polygon.setAttribute('class', 'qsd-arrow-head');
    polygon.setAttribute('points', arrowHeadPoints(tipX, tipY, otherX, otherY, obj.strokeWidth || 3));
    polygon.setAttribute('fill', obj.strokePalette ? paletteHex(obj.strokePalette, obj.strokeColor || '#333333') : (obj.strokeColor || '#333333'));
    return polygon;
  }

  function arrowHeadPoints(tipX, tipY, otherX, otherY, width) {
    let dx = tipX - otherX, dy = tipY - otherY;
    const len = Math.hypot(dx, dy) || 1;
    dx /= len; dy /= len;
    const px = -dy, py = dx;
    const size = 12 + Math.min(10, width * 2);
    const wing = size * .48;
    const bx = tipX - dx * size, by = tipY - dy * size;
    return `${tipX},${tipY} ${bx + px * wing},${by + py * wing} ${bx - px * wing},${by - py * wing}`;
  }

  function createEndpointHandle(obj, endpoint) {
    const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    const start = endpoint === 'start';
    circle.setAttribute('class', 'arrow-endpoint');
    circle.dataset.endpoint = endpoint;
    circle.setAttribute('cx', start ? obj.x1 : obj.x2);
    circle.setAttribute('cy', start ? obj.y1 : obj.y2);
    circle.setAttribute('r', 7);
    return circle;
  }

  function refreshObjectPreview(obj) {
    const element = els.objectsLayer.querySelector(`[data-id="${CSS.escape(obj.id)}"]`);
    if (!element) {
      // Structural changes can legitimately make the node unavailable. A full
      // canvas render is safe here because this is only a fallback path.
      renderCanvas();
      return;
    }

    const content = element.querySelector('.qsd-content');
    if (!content) return;

    // Reset to the object's declared maximum size before fitting. Otherwise a
    // previous fit could leave the preview artificially small as text changes.
    content.style.fontSize = `${obj.fontSize}px`;
    content.innerHTML = renderObjectContent(obj);
    element.style.opacity = String(clamp(numberOr(obj.opacity, 100), 0, 100) / 100);
    if (obj.type === 'card') element.dataset.cardTemplate = obj.cardTemplate || 'classic';
    if (obj.type === 'card') element.dataset.compareLayout = obj.comparisonLayout === 'stacked' ? 'stacked' : 'side-by-side';
    if (obj.type === 'mathblock') element.dataset.mathKind = obj.mathKind || 'theorem';
    if (obj.type === 'card') {
      const background = obj.cardBackgroundPalette ? paletteHex(obj.cardBackgroundPalette, obj.cardBackground || '#f5f5f5') : obj.cardBackground;
      const headingColor = obj.cardHeadingPalette ? paletteHex(obj.cardHeadingPalette, obj.cardHeadingColor || '#8b0000') : obj.cardHeadingColor;
      if (background) element.style.backgroundColor = background; else element.style.removeProperty('background-color');
      if (headingColor) content.querySelectorAll('.card-heading').forEach(node => { node.style.color = headingColor; });
    }
    typesetMath(content).finally(() => {
      if (obj.fitText && obj.type !== 'image' && obj.type !== 'drawio') requestAnimationFrame(() => fitContent(content, obj.fontSize));
    });
  }

  function renderObjectContent(obj) {
    if (obj.type === 'image' || obj.type === 'drawio' || obj.type === 'chart') {
      const path = (obj.content || '').trim();
      const src = resolveResource(path);
      return src
        ? `<img class="qsd-image-preview" src="${escapeAttr(src)}" alt="${escapeAttr(path)}">`
        : `<div class="image-placeholder">Image<br><small>${escapeHtml(path || 'Set image path')}</small></div>`;
    }
    if (obj.type === 'mathblock') {
      const info = MATH_BLOCK_TYPES[obj.mathKind] || MATH_BLOCK_TYPES.theorem;
      // Quarto remains authoritative for numbering, which can depend on global
      // cross-reference settings and other theorem blocks in normal-flow content.
      // Keep our editor header structurally aligned to Quarto's theorem title.
      const displayName = obj.mathTitle ? ` <span>(${inlineMarkdown(obj.mathTitle)})</span>` : '';
      return `<div class="qsd-math-heading"><strong>${escapeHtml(info.label)}</strong>${displayName}</div><div class="qsd-math-body">${renderMarkdownLite(obj.content || '')}</div>`;
    }
    if (obj.type === 'equation') return `<div class="equation-preview">$$${escapeHtml(obj.content || 'E = mc^2')}$$</div>`;
    if (obj.type === 'code' && String(obj.language).toLowerCase() === 'dot') return renderDotBlock(obj.content || 'digraph G {}');
    if (obj.type === 'code' && String(obj.language).toLowerCase() === 'mermaid') return renderMermaidBlock(obj.content || 'flowchart LR\n A --> B');
    if (obj.type === 'code') return `<pre class="code-preview qsd-highlighted-code"><code>${highlightCode(obj.content || '', obj.language || '')}</code><span class="code-lang">${escapeHtml(obj.language || '')}</span></pre>`;
    if (obj.type === 'table') return renderMarkdownTable(obj.content || '');
    if (obj.type === 'callout') {
      const type = ['note','tip','warning','important','caution'].includes(obj.calloutType) ? obj.calloutType : 'note';
      const defaultTitles = { note:'Note', tip:'Tip', warning:'Warning', important:'Important', caution:'Caution' };
      const title = (obj.calloutTitle || '').trim() || defaultTitles[type];
      const icon = obj.calloutIcon === false ? '' : `<div class="callout-icon-container"><span class="qsd-callout-icon" aria-hidden="true">${calloutIcon(type)}</span></div>`;
      return `<div class="callout-header d-flex align-content-center">${icon}<div class="callout-title-container flex-fill">${inlineMarkdown(title)}</div></div><div class="callout-body-container callout-body"><div class="callout-body-content">${renderMarkdownLite(obj.content)}</div></div>`;
    }
    return renderMarkdownLite(obj.content);
  }

  function calloutIcon(type) {
    return ({ note:'i', tip:'◆', warning:'!', important:'!', caution:'▲' })[type] || 'i';
  }

  function imageUrlKey(url) {
    try {
      const parsed = new URL(url, document.baseURI);
      // Compare the underlying asset, regardless of any existing query/hash.
      return `${parsed.origin}${parsed.pathname}`;
    } catch { return String(url || '').split(/[?#]/)[0]; }
  }

  function withImageRevision(url) {
    const revision = imageRevisions.get(imageUrlKey(url));
    if (revision == null) return url;
    try {
      const parsed = new URL(url, document.baseURI);
      parsed.searchParams.set('qsdImageRevision', String(revision));
      return parsed.toString();
    } catch { return url; }
  }

  function refreshChangedImage(resourceUrl, revision) {
    const key = imageUrlKey(resourceUrl);
    const previous = imageRevisions.get(key) || 0;
    // The extension host assigns revisions in order; stale events cannot undo
    // the latest image or force it back into the browser cache.
    const next = Number.isInteger(revision) && revision > previous ? revision : previous + 1;
    imageRevisions.set(key, next);
    // Update only affected image elements. A full renderAll() would recreate
    // selected nodes and disturb caret/focus, notes, TODOs or pending QMD edits.
    for (const img of document.querySelectorAll('img[src]')) {
      const current = img.getAttribute('src');
      if (imageUrlKey(current) === key) img.setAttribute('src', withImageRevision(current));
    }
  }

  function resolveResource(path) {
    if (!path || !resourceBase || /^(https?:|data:|vscode-webview:)/i.test(path)) return path || '';
    try {
      const clean = path.replace(/^\.\//, '');
      const resolved = `${resourceBase.replace(/\/$/, '')}/${clean.split('/').map(encodeURIComponent).join('/')}`;
      return withImageRevision(resolved);
    } catch { return ''; }
  }

  function applyObjectGeometry(el, obj) {
    el.style.left = `${obj.x}px`; el.style.top = `${obj.y}px`;
    el.style.width = `${obj.w}px`; el.style.height = `${obj.h}px`;
  }

  function commonSelectionValue(objects, getter, normalize = value => value) {
    if (!objects.length) return { mixed: true, value: null };
    const first = normalize(getter(objects[0]));
    for (let i = 1; i < objects.length; i++) {
      if (normalize(getter(objects[i])) !== first) return { mixed: true, value: null };
    }
    return { mixed: false, value: first };
  }

  function renderMultiCommonProperties(objects) {
    const fragment = commonSelectionValue(objects, o => !!o.fragment);
    els.multiFragmentInput.indeterminate = fragment.mixed;
    els.multiFragmentInput.checked = !fragment.mixed && !!fragment.value;

    const index = commonSelectionValue(objects, o => o.fragmentIndex == null ? null : Number(o.fragmentIndex));
    if (document.activeElement !== els.multiFragmentIndexInput) {
      els.multiFragmentIndexInput.value = index.mixed || index.value == null ? '' : String(index.value);
      els.multiFragmentIndexInput.placeholder = index.mixed ? 'Mixed' : 'auto';
    }

    const effect = commonSelectionValue(objects, o => o.fragmentEffect || '');
    els.multiFragmentEffectInput.value = effect.mixed ? '__mixed__' : effect.value;

    const opacity = commonSelectionValue(objects, o => Math.round(clamp(numberOr(o.opacity, 100), 0, 100) * 10) / 10);
    if (document.activeElement !== els.multiOpacityInput) {
      els.multiOpacityInput.value = opacity.mixed ? '' : String(opacity.value);
      els.multiOpacityInput.placeholder = opacity.mixed ? 'Mixed' : '100';
    }

    const textTypes = new Set(['card','callout','mathblock','textbox','equation','code','table']);
    const canFontSize = objects.every(o => textTypes.has(o.type));
    els.multiFontSizeField.classList.toggle('hidden', !canFontSize);
    if (canFontSize && document.activeElement !== els.multiFontSizeInput) {
      const font = commonSelectionValue(objects, o => Math.round(numberOr(o.fontSize, 22) * 10) / 10);
      els.multiFontSizeInput.value = font.mixed ? '' : String(font.value);
      els.multiFontSizeInput.placeholder = font.mixed ? 'Mixed' : '—';
    }
  }

  function applyMultiFragmentEnabled() {
    const enabled = !!els.multiFragmentInput.checked;
    for (const obj of selectedObjects()) obj.fragment = enabled;
    renderCanvas(); renderProperties(); scheduleSync();
  }

  function applyMultiFragmentIndex() {
    const raw = els.multiFragmentIndexInput.value.trim();
    if (!raw) return;
    const value = Math.max(0, Math.round(numberOr(raw, 0)));
    for (const obj of selectedObjects()) { obj.fragment = true; obj.fragmentIndex = value; }
    renderCanvas(); renderProperties(); scheduleSync();
  }

  function applyMultiFragmentEffect() {
    const value = els.multiFragmentEffectInput.value;
    if (value === '__mixed__') return;
    for (const obj of selectedObjects()) obj.fragmentEffect = value;
    renderCanvas(); renderProperties(); scheduleSync();
  }

  function applyMultiOpacity() {
    const raw = els.multiOpacityInput.value.trim();
    if (!raw) return;
    const value = clamp(numberOr(raw, 100), 0, 100);
    for (const obj of selectedObjects()) { obj.opacity = value; obj.opacityExplicit = true; }
    renderCanvas(); renderProperties(); scheduleSync();
  }

  function applyMultiFontSize() {
    const raw = els.multiFontSizeInput.value.trim();
    if (!raw) return;
    const value = clamp(numberOr(raw, 22), 8, 80);
    const textTypes = new Set(['card','callout','mathblock','textbox','equation','code','table']);
    const objects = selectedObjects();
    if (!objects.length || !objects.every(o => textTypes.has(o.type))) return;
    for (const obj of objects) obj.fontSize = value;
    renderCanvas(); renderProperties(); scheduleSync();
  }

  function sequenceSelectedFragments() {
    const slide = currentSlide(); if (!slide) return;
    const start = Math.max(0, Math.round(numberOr(els.multiSequenceStartInput.value, 1)));
    const selected = slide.objects.filter(o => selectedObjectIds.has(o.id));
    selected.forEach((obj, i) => { obj.fragment = true; obj.fragmentIndex = start + i; });
    renderCanvas(); renderProperties(); scheduleSync();
  }

  function renderProperties() {
    const slide = currentSlide();
    const obj = selectedObject();
    const count = selectionCount();
    if (document.activeElement !== els.normalContentInput) els.normalContentInput.value = slide?.flowContent || '';
    if (document.activeElement !== els.slideTypeInput) els.slideTypeInput.value = slide?.level === 1 ? '1' : '2';
    els.slideTitleLabel.textContent = slide?.level === 1 ? 'Section title' : 'Slide title';
    if (document.activeElement !== els.slideCommentInput) els.slideCommentInput.value = slide?.comment || '';
    const bodySize = slide?.bodyFontSize;
    els.bodyFontSizeModeInput.value = bodySize == null ? 'inherit' : 'custom';
    els.bodyFontSizeInput.disabled = bodySize == null;
    if (bodySize != null && document.activeElement !== els.bodyFontSizeInput) els.bodyFontSizeInput.value = round1(bodySize);
    else if (bodySize == null && document.activeElement !== els.bodyFontSizeInput) els.bodyFontSizeInput.value = round1(Number(previewTheme.fontSizeRoot) || 30);
    updateContentEditor();
    els.slidePropertiesSection.classList.toggle('hidden', count !== 0);

    const colorable = count === 0 || (count === 1 && obj && ['card','callout','textbox'].includes(obj.type));
    els.textColorTools.classList.toggle('hidden', !colorable);

    if (count === 0) {
      els.normalProperties.classList.remove('hidden');
      els.multiProperties.classList.add('hidden');
      els.objectProperties.classList.add('hidden');
      return;
    }

    els.normalProperties.classList.add('hidden');

    if (count > 1) {
      els.multiProperties.classList.remove('hidden');
      els.objectProperties.classList.add('hidden');
      els.multiSelectionCount.textContent = `${count} objects`;
      const enoughForDistribution = count >= 3;
      els.distributeHBtn.disabled = !enoughForDistribution;
      els.distributeVBtn.disabled = !enoughForDistribution;
      renderMultiCommonProperties(selectedObjects());
      return;
    }

    els.multiProperties.classList.add('hidden');
    els.objectProperties.classList.remove('hidden');
    if (!obj) return;
    const names = { mathblock:'Mathematical block', card:'Card', callout:'Callout', textbox:'Textbox', image:'Image', chart:'Scientific chart', equation:'Equation', code:'Code block', table:'Table', arrow:'Arrow', shape:'Shape' };
    const shapeNames = { rectangle:'Rectangle', roundrect:'Rounded rectangle', ellipse:'Ellipse / circle' };
    els.selectedType.textContent = obj.type === 'arrow' && obj.startHead !== 'arrow' && obj.endHead === 'none'
      ? 'Line / connector'
      : obj.type === 'shape'
        ? (shapeNames[obj.shapeType] || 'Shape')
        : (names[obj.type] || obj.type);

    const isArrow = obj.type === 'arrow';
    const isShape = obj.type === 'shape';
    const isCallout = obj.type === 'callout';
    const isMathBlock = obj.type === 'mathblock';
    els.xLabel.textContent = isArrow ? 'X1' : 'X';
    els.yLabel.textContent = isArrow ? 'Y1' : 'Y';
    els.wLabel.textContent = isArrow ? 'X2' : 'W';
    els.hLabel.textContent = isArrow ? 'Y2' : 'H';
    updateGeometryFields(obj);

    els.fontSizeField.classList.toggle('hidden', ['image','drawio','chart','arrow','shape'].includes(obj.type));
    if (!['image','drawio','chart','arrow','shape'].includes(obj.type)) els.fontSizeInput.value = round1(obj.fontSize);
    els.fitTextField.classList.toggle('hidden', !['card','callout','mathblock','textbox','equation','code','table'].includes(obj.type));
    els.fitTextInput.checked = !!obj.fitText;
    els.opacityField.classList.toggle('hidden', isShape);
    if (!isShape && document.activeElement !== els.opacityInput) els.opacityInput.value = round1(clamp(numberOr(obj.opacity, 100), 0, 100));
    els.languageField.classList.toggle('hidden', obj.type !== 'code');
    if (obj.type === 'code' && document.activeElement !== els.languageInput) els.languageInput.value = obj.language || '';

    els.arrowFields.classList.toggle('hidden', !isArrow);
    els.shapeFields.classList.toggle('hidden', !isShape);
    els.calloutFields.classList.toggle('hidden', !isCallout);
    els.cardFields.classList.toggle('hidden', obj.type !== 'card');
    els.comparisonLayoutField.classList.toggle('hidden', !(obj.type === 'card' && obj.cardTemplate === 'comparison'));
    els.mathBlockFields.classList.toggle('hidden', !isMathBlock);
    if (isMathBlock) {
      els.mathTypeInput.value = obj.mathKind || 'theorem';
      if (document.activeElement !== els.mathTitleInput) els.mathTitleInput.value = obj.mathTitle || '';
      els.mathLabelInput.disabled = obj.mathKind === 'proof';
      els.mathLabelInput.value = obj.mathKind === 'proof' ? '' : (obj.mathLabel || '');
      els.mathLabelHint.textContent = obj.mathKind === 'proof'
        ? 'A proof is unnumbered and has no cross-reference label.'
        : `Native Quarto label (e.g. @${obj.mathLabel || 'thm-example'}); must be unique.`;
    }
    if (isCallout) {
      els.calloutTypeInput.value = ['tip','warning','important','caution'].includes(obj.calloutType) ? obj.calloutType : 'note';
      if (document.activeElement !== els.calloutTitleInput) els.calloutTitleInput.value = obj.calloutTitle || '';
      els.calloutAppearanceInput.value = ['simple','minimal'].includes(obj.calloutAppearance) ? obj.calloutAppearance : 'default';
      els.calloutIconInput.checked = obj.calloutIcon !== false;
    }
    if (obj.type === 'card') {
      els.cardTemplateInput.value = CARD_TEMPLATES.some(t=>t.id===obj.cardTemplate) ? obj.cardTemplate : 'classic';
      els.comparisonLayoutInput.value = obj.comparisonLayout === 'stacked' ? 'stacked' : 'side-by-side';
      populatePaletteSelect(els.cardBackgroundPaletteInput, obj.cardBackground || '', true, obj.cardBackgroundPalette || '');
      populatePaletteSelect(els.cardHeadingPaletteInput, obj.cardHeadingColor || '', true, obj.cardHeadingPalette || '');
      els.cardBackgroundInput.value = obj.cardBackground || resolvedCardDefault('background') || '#f5f5f5';
      els.cardHeadingColorInput.value = obj.cardHeadingColor || resolvedCardDefault('heading') || '#8b0000';
      els.cardBackgroundInput.disabled = els.cardBackgroundPaletteInput.value !== 'custom';
      els.cardHeadingColorInput.disabled = els.cardHeadingPaletteInput.value !== 'custom';
    }
    if (isShape) {
      els.shapeTypeInput.value = ['roundrect','ellipse'].includes(obj.shapeType) ? obj.shapeType : 'rectangle';
      els.shapeFillModeInput.value = obj.fillColor === 'none' ? 'none' : 'color';
      els.shapeStrokeModeInput.value = obj.strokeColor === 'none' ? 'none' : 'color';
      populatePaletteSelect(els.shapeFillPaletteInput, obj.fillColor === 'none' ? '' : obj.fillColor, false, obj.fillPalette || '');
      populatePaletteSelect(els.shapeStrokePaletteInput, obj.strokeColor === 'none' ? '' : obj.strokeColor, false, obj.strokePalette || '');
      els.shapeFillPaletteInput.disabled = obj.fillColor === 'none';
      els.shapeStrokePaletteInput.disabled = obj.strokeColor === 'none';
      els.shapeFillInput.disabled = obj.fillColor === 'none' || els.shapeFillPaletteInput.value !== 'custom';
      els.shapeStrokeInput.disabled = obj.strokeColor === 'none' || els.shapeStrokePaletteInput.value !== 'custom';
      els.shapeFillInput.value = obj.fillColor === 'none' ? '#ffffff' : normalizeHexColor(obj.fillColor || '#ffffff');
      els.shapeStrokeInput.value = obj.strokeColor === 'none' ? '#333333' : normalizeHexColor(obj.strokeColor || '#333333');
      els.shapeStrokeWidthInput.value = round1(clamp(numberOr(obj.strokeWidth,2),0,12));
      els.shapeOpacityInput.value = round1(clamp(numberOr(obj.opacity,100),0,100));
    }
    if (isArrow) {
      els.arrowWidthInput.value = round1(obj.strokeWidth || 3);
      populatePaletteSelect(els.arrowPaletteInput, obj.strokeColor || '#333333', false, obj.strokePalette || '');
      els.arrowColorInput.value = normalizeHexColor(obj.strokeColor || '#333333');
      els.arrowColorInput.disabled = els.arrowPaletteInput.value !== 'custom';
      els.arrowStartInput.value = obj.startHead === 'arrow' ? 'arrow' : 'none';
      els.arrowEndInput.value = obj.endHead === 'none' ? 'none' : 'arrow';
      els.arrowConnectorInput.value = ['elbow-h','elbow-v'].includes(obj.connectorType) ? obj.connectorType : 'straight';
      els.arrowStyleInput.value = obj.lineStyle === 'dashed' ? 'dashed' : 'solid';
      const attached = [obj.startAttach ? 'start' : '', obj.endAttach ? 'end' : ''].filter(Boolean).join(' + ');
      els.arrowAttachHint.textContent = attached
        ? `Attached endpoint${attached.includes('+') ? 's' : ''}: ${attached}. Drag an endpoint away to detach it.`
        : 'Drag an endpoint near a card, callout, textbox, image, equation, code box, or shape to attach it. Attached arrows follow the box when it moves.';
    }

    els.fragmentInput.checked = !!obj.fragment;
    els.fragmentDetails.classList.toggle('hidden', !obj.fragment);
    if (document.activeElement !== els.fragmentIndexInput) els.fragmentIndexInput.value = obj.fragmentIndex == null ? '' : String(obj.fragmentIndex);
    els.fragmentEffectInput.value = obj.fragmentEffect || '';

    els.contentField.classList.toggle('hidden', isArrow || isShape || obj.type === 'image' || obj.type === 'drawio' || obj.type === 'chart');
    els.insertCitationObjectBtn.classList.toggle('hidden', !['card','callout','textbox','mathblock'].includes(obj.type));
    els.imageActions.classList.toggle('hidden', obj.type !== 'image');
    els.drawioActions.classList.toggle('hidden', obj.type !== 'drawio');
    els.chartActions.classList.toggle('hidden', obj.type !== 'chart');
    if (!isArrow && !isShape) {
      els.contentLabel.textContent = obj.type === 'drawio' ? 'Draw.io source' : obj.type === 'mathblock' ? 'Theorem / proof body (Markdown)' : obj.type === 'image' ? 'Image path' : obj.type === 'equation' ? 'LaTeX equation' : obj.type === 'code' ? 'Code' : obj.type === 'table' ? 'Markdown table' : 'Markdown content';
      els.contentHint.innerHTML = obj.type === 'mathblock' ? 'Native Quarto theorem / proof. Use <code>$...$</code> or <code>$$...$$</code> for mathematics. The identifier is cross-referenceable via <code>@thm-…</code>.' : obj.type === 'card'
        ? 'Card headings: <code>[Heading]{.card-heading}</code>'
        : obj.type === 'callout'
          ? 'Ordinary Markdown inside a native Quarto callout. Type, title, appearance, and icon are controlled above.'
        : obj.type === 'image'
          ? 'Drag, paste, or choose an image. Images outside the project are copied to <code>figures/</code>.'
          : obj.type === 'equation'
            ? 'Enter LaTeX without the surrounding <code>$$</code>.'
            : obj.type === 'code'
              ? 'The designer writes a normal fenced code block inside the positioned container.'
              : obj.type === 'table'
                ? 'Edit a native Pandoc pipe table. Colons in the separator row control column alignment.'
              : 'This remains ordinary Markdown inside the positioned textbox.';
      els.contentHint.classList.remove('hidden');
      if (document.activeElement !== els.contentInput) els.contentInput.value = obj.content || '';
    } else {
      els.contentHint.classList.add('hidden');
    }
  }

  function selectObject(id, additive = false, preserveGroup = false) {
    const active = document.activeElement;
    if (active && typeof active.blur === 'function' && active !== document.body) active.blur();
    if (!id) { clearSelection(); renderCanvas(); renderProperties(); return; }
    if (additive) {
      if (selectedObjectIds.has(id)) {
        selectedObjectIds.delete(id);
        if (selectedObjectId === id) selectedObjectId = [...selectedObjectIds].at(-1) || null;
      } else {
        selectedObjectIds.add(id);
        selectedObjectId = id;
      }
    } else if (preserveGroup && selectedObjectIds.size > 1 && selectedObjectIds.has(id)) {
      selectedObjectId = id;
    } else {
      setSingleSelection(id);
    }
    if (selectionCount() > 0) setRightPaneMode('properties');
    renderCanvas(); renderProperties();
  }

  function objectBounds(obj) {
    if (obj.type === 'arrow') {
      const points = arrowPoints(obj);
      const xs = points.map(p => p.x), ys = points.map(p => p.y);
      const x = Math.min(...xs), y = Math.min(...ys);
      const right = Math.max(...xs), bottom = Math.max(...ys);
      return { x, y, w: right - x, h: bottom - y, right, bottom, cx:(x+right)/2, cy:(y+bottom)/2 };
    }
    return { x:obj.x, y:obj.y, w:obj.w, h:obj.h, right:obj.x+obj.w, bottom:obj.y+obj.h, cx:obj.x+obj.w/2, cy:obj.y+obj.h/2 };
  }

  function selectionBounds(objects = selectedObjects()) {
    if (!objects.length) return {x:0,y:0,right:0,bottom:0,w:0,h:0,cx:0,cy:0};
    const boxes = objects.map(objectBounds);
    const x = Math.min(...boxes.map(b=>b.x)), y = Math.min(...boxes.map(b=>b.y));
    const right = Math.max(...boxes.map(b=>b.right)), bottom = Math.max(...boxes.map(b=>b.bottom));
    return {x,y,right,bottom,w:right-x,h:bottom-y,cx:(x+right)/2,cy:(y+bottom)/2};
  }

  function translateObject(obj, dx, dy) {
    if (!dx && !dy) return;
    if (obj.type === 'arrow') {
      obj.x1 += dx; obj.x2 += dx; obj.y1 += dy; obj.y2 += dy;
      // Moving an arrow directly detaches it. Moving attached boxes updates arrows separately.
      obj.startAttach = null; obj.endAttach = null;
    } else {
      obj.x += dx; obj.y += dy;
    }
  }

  function alignSelection(mode) {
    const objects = selectedObjects(); if (objects.length < 2) return;
    const group = selectionBounds(objects);
    for (const obj of objects) {
      const b = objectBounds(obj);
      let dx=0, dy=0;
      if (mode === 'left') dx = group.x - b.x;
      else if (mode === 'center') dx = group.cx - b.cx;
      else if (mode === 'right') dx = group.right - b.right;
      else if (mode === 'top') dy = group.y - b.y;
      else if (mode === 'middle') dy = group.cy - b.cy;
      else if (mode === 'bottom') dy = group.bottom - b.bottom;
      translateObject(obj, dx, dy);
    }
    refreshAttachedArrows(currentSlide());
    renderCanvas(); renderProperties(); renderSlideList(); syncNow();
  }

  function distributeSelection(axis) {
    const objects = selectedObjects(); if (objects.length < 3) return;
    const entries = objects.map(obj => ({obj, b:objectBounds(obj)}));
    if (axis === 'horizontal') {
      entries.sort((a,b)=>a.b.x-b.b.x);
      const start=entries[0].b.x, end=entries.at(-1).b.right;
      const totalWidth=entries.reduce((sum,e)=>sum+e.b.w,0);
      const gap=(end-start-totalWidth)/(entries.length-1);
      let cursor=start;
      for (const e of entries) { translateObject(e.obj, cursor-e.b.x, 0); cursor += e.b.w + gap; }
    } else {
      entries.sort((a,b)=>a.b.y-b.b.y);
      const start=entries[0].b.y, end=entries.at(-1).b.bottom;
      const totalHeight=entries.reduce((sum,e)=>sum+e.b.h,0);
      const gap=(end-start-totalHeight)/(entries.length-1);
      let cursor=start;
      for (const e of entries) { translateObject(e.obj, 0, cursor-e.b.y); cursor += e.b.h + gap; }
    }
    refreshAttachedArrows(currentSlide());
    renderCanvas(); renderProperties(); renderSlideList(); syncNow();
  }

  function duplicateSelection() {
    const slide=currentSlide(), objects=selectedObjects(); if (!slide || !objects.length) return;
    const originals=[...objects]; const newIds=[];
    for (const obj of originals) {
      const clone=JSON.parse(JSON.stringify(obj)); clone.id=`obj-${nextId++}`;
      if (clone.type==='arrow') { clone.x1+=20; clone.x2+=20; clone.y1+=20; clone.y2+=20; clone.startAttach=null; clone.endAttach=null; }
      else { clone.x=clamp(clone.x+20,0,CANVAS_W-clone.w); clone.y=clamp(clone.y+20,0,CANVAS_H-clone.h); }
      slide.objects.push(clone); newIds.push(clone.id);
    }
    selectedObjectIds=new Set(newIds); selectedObjectId=newIds.at(-1)||null;
    renderAll(); syncNow();
  }

  function deleteSelection() {
    const slide = currentSlide(); if (!slide || !selectedObjectIds.size) return;
    if (pendingDrawioDelete) return;
    const objects = selectedObjects();
    const drawio = objects.filter(o => o.type === 'drawio');
    if (drawio.length) {
      const requestId = ++drawioDeleteSequence;
      pendingDrawioDelete = {
        requestId, slide,
        ids: objects.map(o=>o.id),
        assets: drawio.map(o=>({path:o.content, managed:o.drawioManaged === true}))
      };
      vscode.postMessage({
        type:'requestDeleteDrawio',requestId,
        targets:objects.map(o=>({id:o.id, path:o.content, managed:o.type === 'drawio' && o.drawioManaged === true}))
      });
      return;
    }
    removeSelectedObjectsByIds(new Set(selectedObjectIds));
  }

  function removeSelectedObjectsByIds(removed) {
    const slide=currentSlide(); if (!slide || !removed?.size) return;
    slide.objects=slide.objects.filter(o=>!removed.has(o.id));
    for (const arrow of slide.objects.filter(o=>o.type==='arrow')) {
      if (arrow.startAttach && removed.has(arrow.startAttach.objectId)) arrow.startAttach=null;
      if (arrow.endAttach && removed.has(arrow.endAttach.objectId)) arrow.endAttach=null;
    }
    clearSelection(); renderAll(); syncNow();
  }

  function anchorPoint(target, anchor) {
    const b = objectBounds(target);
    if (anchor === 'left') return {x:b.x, y:b.cy};
    if (anchor === 'right') return {x:b.right, y:b.cy};
    if (anchor === 'top') return {x:b.cx, y:b.y};
    if (anchor === 'bottom') return {x:b.cx, y:b.bottom};
    return {x:b.cx, y:b.cy};
  }

  function nearestAttachment(x, y, arrow) {
    const slide=currentSlide(); if (!slide) return null;
    const candidates=[];
    for (const target of slide.objects) {
      if (target===arrow || target.type==='arrow') continue;
      for (const anchor of ['left','right','top','bottom','center']) {
        const p=anchorPoint(target, anchor);
        const distance=Math.hypot(x-p.x,y-p.y);
        candidates.push({objectId:target.id, anchor, x:p.x, y:p.y, distance});
      }
    }
    candidates.sort((a,b)=>a.distance-b.distance);
    return candidates[0]?.distance <= 32 ? candidates[0] : null;
  }

  function refreshAttachedArrows(slide=currentSlide()) {
    if (!slide) return;
    const byId=new Map(slide.objects.map(o=>[o.id,o]));
    for (const arrow of slide.objects) {
      if (arrow.type!=='arrow') continue;
      if (arrow.startAttach) {
        const target=byId.get(arrow.startAttach.objectId);
        if (target && target.type!=='arrow') { const p=anchorPoint(target,arrow.startAttach.anchor); arrow.x1=p.x; arrow.y1=p.y; }
        else arrow.startAttach=null;
      }
      if (arrow.endAttach) {
        const target=byId.get(arrow.endAttach.objectId);
        if (target && target.type!=='arrow') { const p=anchorPoint(target,arrow.endAttach.anchor); arrow.x2=p.x; arrow.y2=p.y; }
        else arrow.endAttach=null;
      }
    }
  }

  function startSelectionDrag(event, triggerObj) {
    event.preventDefault();
    const objects=selectedObjects(); if (!objects.length) return;
    const startX=event.clientX, startY=event.clientY;
    const originals=new Map(objects.map(obj=>[obj.id, JSON.parse(JSON.stringify(obj))]));
    const bounds=selectionBounds(objects);
    // Directly moving an arrow within a selection detaches that arrow from boxes.
    for (const obj of objects) if (obj.type==='arrow') { obj.startAttach=null; obj.endAttach=null; }
    const move=(e)=>{
      let dx=(e.clientX-startX)/scale, dy=(e.clientY-startY)/scale;
      if (els.snapToggle.checked) { dx=snap(dx); dy=snap(dy); }
      dx=clamp(dx,-bounds.x,CANVAS_W-bounds.right);
      dy=clamp(dy,-bounds.y,CANVAS_H-bounds.bottom);
      for (const obj of objects) {
        const original=originals.get(obj.id);
        if (obj.type==='arrow') { obj.x1=original.x1+dx; obj.x2=original.x2+dx; obj.y1=original.y1+dy; obj.y2=original.y2+dy; }
        else { obj.x=original.x+dx; obj.y=original.y+dy; }
      }
      refreshAttachedArrows(currentSlide());
      renderCanvas(); renderProperties();
    };
    const up=()=>{ window.removeEventListener('pointermove',move); window.removeEventListener('pointerup',up); renderSlideList(); syncNow(); };
    window.addEventListener('pointermove',move); window.addEventListener('pointerup',up,{once:true});
  }

  els.slideCanvas.addEventListener('pointerdown', (event) => {
    if (!drawTool || event.button !== 0) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    startDrawing(event, drawTool);
  }, true);

  function canvasPointRaw(event) {
    const rect = els.slideCanvas.getBoundingClientRect();
    return {
      x: clamp((event.clientX - rect.left) / scale, 0, CANVAS_W),
      y: clamp((event.clientY - rect.top) / scale, 0, CANVAS_H)
    };
  }

  function startMarqueeSelection(event) {
    const active = document.activeElement; if (active && typeof active.blur === 'function') active.blur();
    const start = canvasPointRaw(event);
    const additive = event.shiftKey || event.metaKey || event.ctrlKey;
    const originalSelection = new Set(selectedObjectIds);
    let moved = false;
    els.selectionMarquee.hidden = false;
    const updateBox = (point) => {
      const left = Math.min(start.x, point.x), top = Math.min(start.y, point.y);
      const width = Math.abs(point.x - start.x), height = Math.abs(point.y - start.y);
      Object.assign(els.selectionMarquee.style, { left:`${left}px`, top:`${top}px`, width:`${width}px`, height:`${height}px` });
      return { left, top, right:left+width, bottom:top+height, width, height };
    };
    updateBox(start);
    const move = (e) => {
      const point = canvasPointRaw(e);
      const box = updateBox(point);
      if (box.width > 3 || box.height > 3) moved = true;
    };
    const up = (e) => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      const box = updateBox(canvasPointRaw(e));
      els.selectionMarquee.hidden = true;
      if (!moved) {
        if (!additive) clearSelection();
        renderCanvas(); renderProperties();
        return;
      }
      const hits = (currentSlide()?.objects || []).filter(obj => {
        const b = objectBounds(obj);
        return b.x >= box.left && b.y >= box.top && b.right <= box.right && b.bottom <= box.bottom;
      }).map(obj => obj.id);
      selectedObjectIds = additive ? new Set([...originalSelection, ...hits]) : new Set(hits);
      selectedObjectId = hits.length ? hits[hits.length - 1] : (additive ? selectedObjectId : null);
      if (selectedObjectId && !selectedObjectIds.has(selectedObjectId)) selectedObjectId = [...selectedObjectIds][0] || null;
      renderCanvas(); renderProperties();
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up, { once:true });
  }

  els.slideCanvas.addEventListener('pointerdown', (event) => {
    if (drawTool || event.button !== 0) return;
    if (event.target.closest?.('.qsd-object,.qsd-arrow-object,.resize-handle,.arrow-endpoint')) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    startMarqueeSelection(event);
  }, true);

  function startArrowDrag(event, obj) {
    event.preventDefault();
    obj.startAttach = null; obj.endAttach = null;
    const startClientX = event.clientX, startClientY = event.clientY;
    const ox1 = obj.x1, oy1 = obj.y1, ox2 = obj.x2, oy2 = obj.y2;
    const move = (e) => {
      let dx = (e.clientX - startClientX) / scale;
      let dy = (e.clientY - startClientY) / scale;
      if (els.snapToggle.checked) { dx = snap(dx); dy = snap(dy); }
      const minX = Math.min(ox1, ox2), maxX = Math.max(ox1, ox2);
      const minY = Math.min(oy1, oy2), maxY = Math.max(oy1, oy2);
      dx = clamp(dx, -minX, CANVAS_W - maxX);
      dy = clamp(dy, -minY, CANVAS_H - maxY);
      obj.x1 = ox1 + dx; obj.x2 = ox2 + dx;
      obj.y1 = oy1 + dy; obj.y2 = oy2 + dy;
      renderCanvas(); updateGeometryFields(obj);
    };
    const up = () => {
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up);
      renderSlideList(); syncNow();
    };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up, { once: true });
  }

  function startArrowEndpointDrag(event, obj, endpoint) {
    event.preventDefault(); event.stopPropagation();
    if (endpoint === 'start') obj.startAttach = null; else obj.endAttach = null;
    const move = (e) => {
      const rect = els.slideCanvas.getBoundingClientRect();
      let x = (e.clientX - rect.left) / scale;
      let y = (e.clientY - rect.top) / scale;
      if (els.snapToggle.checked) { x = snap(x); y = snap(y); }
      x = clamp(x, 0, CANVAS_W); y = clamp(y, 0, CANVAS_H);
      if (endpoint === 'start') { obj.x1 = x; obj.y1 = y; }
      else { obj.x2 = x; obj.y2 = y; }
      renderCanvas(); updateGeometryFields(obj);
    };
    const up = () => {
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up);
      const x = endpoint === 'start' ? obj.x1 : obj.x2;
      const y = endpoint === 'start' ? obj.y1 : obj.y2;
      const attach = nearestAttachment(x, y, obj);
      if (attach) {
        const value = { objectId: attach.objectId, anchor: attach.anchor };
        if (endpoint === 'start') { obj.startAttach = value; obj.x1 = attach.x; obj.y1 = attach.y; }
        else { obj.endAttach = value; obj.x2 = attach.x; obj.y2 = attach.y; }
      }
      renderCanvas(); renderProperties(); renderSlideList(); syncNow();
    };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up, { once: true });
  }

  function startDrag(event, obj) {
    event.preventDefault();
    const startX = event.clientX, startY = event.clientY, ox = obj.x, oy = obj.y;
    const move = (e) => {
      let x = ox + (e.clientX - startX) / scale;
      let y = oy + (e.clientY - startY) / scale;
      if (els.snapToggle.checked) { x = snap(x); y = snap(y); }
      obj.x = clamp(x, 0, CANVAS_W - obj.w); obj.y = clamp(y, 0, CANVAS_H - obj.h);
      refreshAttachedArrows(currentSlide());
      renderCanvas(); updateGeometryFields(obj);
    };
    const up = () => {
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up);
      renderSlideList(); syncNow();
    };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up, { once: true });
  }

  function startResize(event, obj) {
    event.preventDefault(); event.stopPropagation(); setSingleSelection(obj.id); renderCanvas(); renderProperties();
    const startX = event.clientX, startY = event.clientY, ow = obj.w, oh = obj.h;
    const move = (e) => {
      let w = ow + (e.clientX - startX) / scale;
      let h = oh + (e.clientY - startY) / scale;
      if (e.shiftKey && obj.type === 'shape') {
        const size = Math.max(w, h); w = size; h = size;
      }
      if (els.snapToggle.checked) { w = snap(w); h = snap(h); }
      obj.w = clamp(w, 40, CANVAS_W - obj.x); obj.h = clamp(h, 30, CANVAS_H - obj.y);
      refreshAttachedArrows(currentSlide());
      renderCanvas(); updateGeometryFields(obj);
    };
    const up = () => {
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up);
      renderSlideList(); syncNow();
    };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up, { once: true });
  }

  function updateGeometryFields(obj) {
    if (obj.type === 'arrow') {
      els.xInput.value = round1(obj.x1); els.yInput.value = round1(obj.y1);
      els.wInput.value = round1(obj.x2); els.hInput.value = round1(obj.y2);
      return;
    }
    els.xInput.value = round1(obj.x); els.yInput.value = round1(obj.y);
    els.wInput.value = round1(obj.w); els.hInput.value = round1(obj.h);
  }

  function applyGeometryInputs() {
    const obj = selectedObject(); if (!obj) return;
    if (obj.type === 'arrow') {
      const nx1 = clamp(numberOr(els.xInput.value, obj.x1), 0, CANVAS_W);
      const ny1 = clamp(numberOr(els.yInput.value, obj.y1), 0, CANVAS_H);
      const nx2 = clamp(numberOr(els.wInput.value, obj.x2), 0, CANVAS_W);
      const ny2 = clamp(numberOr(els.hInput.value, obj.y2), 0, CANVAS_H);
      if (nx1 !== obj.x1 || ny1 !== obj.y1) obj.startAttach = null;
      if (nx2 !== obj.x2 || ny2 !== obj.y2) obj.endAttach = null;
      obj.x1 = nx1; obj.y1 = ny1; obj.x2 = nx2; obj.y2 = ny2;
    } else {
      obj.x = clamp(numberOr(els.xInput.value, obj.x), 0, CANVAS_W - 40);
      obj.y = clamp(numberOr(els.yInput.value, obj.y), 0, CANVAS_H - 30);
      obj.w = clamp(numberOr(els.wInput.value, obj.w), 40, CANVAS_W - obj.x);
      obj.h = clamp(numberOr(els.hInput.value, obj.h), 30, CANVAS_H - obj.y);
      if (obj.type !== 'shape') obj.fontSize = clamp(numberOr(els.fontSizeInput.value, obj.fontSize), 8, 80);
    }
    refreshAttachedArrows(currentSlide());
    renderCanvas(); renderProperties(); renderSlideList(); syncNow();
  }

  function addSlide() {
    model.slides.splice(selectedSlideIndex + 1, 0, { level: 2, title: `Slide ${model.slides.length + 1}`, headingAttrs: '', bodyFontSize: null, comment: '', notes: '', flowContent: '', objects: [] });
    selectedSlideIndex++; clearSelection(); renderAll(); syncNow();
  }

  function addSection() {
    model.slides.splice(selectedSlideIndex + 1, 0, { level: 1, title: 'New Section', headingAttrs: '', bodyFontSize: null, comment: '', notes: '', flowContent: '', objects: [] });
    selectedSlideIndex++; clearSelection(); renderAll(); syncNow();
    setRightPaneMode('properties');
    els.slideTitleInput.focus();
    els.slideTitleInput.select();
  }

  // The table designer edits an in-memory copy. Only Save writes Markdown to the slide.
  function parseEditableTable(markdown) {
    const lines = String(markdown || '').trim().split(/\r?\n/).filter(line => line.trim());
    if (lines.length < 2 || !String(lines[0]).includes('|')) return null;
    const sep = splitMarkdownTableRow(lines[1]);
    if (!sep.length || !sep.every(cell => /^:?-{3,}:?$/.test(cell))) return null;
    const header = splitMarkdownTableRow(lines[0]);
    const separators = splitMarkdownTableRow(lines[1]);
    const cols = header.length;
    if (cols < 1 || cols > 20 || separators.length !== cols) return null;
    const align = separators.map(cell => cell.startsWith(':') && cell.endsWith(':') ? 'center' : cell.endsWith(':') ? 'right' : cell.startsWith(':') ? 'left' : 'default');
    const rows = [header, ...lines.slice(2).map(splitMarkdownTableRow)].map(row => Array.from({length:cols},(_,i)=>row[i] || ''));
    if (rows.length > 50) return null;
    return {rows, align};
  }

  function serializeEditableTable(table) {
    const escapeCell = value => String(value ?? '').replace(/\r?\n/g, '<br>').replace(/(?<!\\)\|/g, '\\|');
    const separator = table.align.map(value => value === 'center' ? ':---:' : value === 'right' ? '---:' : value === 'left' ? ':---' : '---');
    return [table.rows[0], separator, ...table.rows.slice(1)]
      .map(row => `| ${row.map(escapeCell).join(' | ')} |`).join('\n');
  }

  function editTableGrid() {
    const obj = selectedObject();
    if (!obj || obj.type !== 'table') { vscode.postMessage({type:'showInfo',message:'Select a Table object first.'}); return; }
    const table = parseEditableTable(obj.content);
    if (!table) { vscode.postMessage({type:'showError',message:'This table is not a supported Markdown pipe table. Edit its Markdown source instead.'}); return; }
    document.getElementById('qsd-table-overlay')?.remove();
    const overlay = document.createElement('div'); overlay.id='qsd-table-overlay';overlay.className='qsd-table-overlay';
    overlay.innerHTML = `<section class="qsd-table-dialog" role="dialog" aria-modal="true" aria-label="Edit Markdown table">
      <header><strong>Edit Table</strong><span>Native Markdown · Header row is first</span><button type="button" data-action="cancel" aria-label="Close">×</button></header>
      <div class="qsd-table-tools">
        <button type="button" data-action="rowAbove">+ Row above</button><button type="button" data-action="rowBelow">+ Row below</button><button type="button" data-action="colLeft">+ Column left</button><button type="button" data-action="colRight">+ Column right</button>
        <button type="button" data-action="deleteRow">Delete row</button><button type="button" data-action="deleteCol">Delete column</button>
        <label>Alignment <select data-action="alignment"><option value="default">Default</option><option value="left">Left</option><option value="center">Center</option><option value="right">Right</option></select></label>
      </div><div class="qsd-table-grid-scroll"><table class="qsd-table-edit-grid"></table></div>
      <footer><span class="qsd-table-status"></span><button type="button" data-action="cancel">Cancel</button><button type="button" class="qsd-table-save" data-action="save">Save table</button></footer>
    </section>`;
    document.body.appendChild(overlay);
    const grid=overlay.querySelector('.qsd-table-edit-grid');
    const status=overlay.querySelector('.qsd-table-status');
    const alignControl=overlay.querySelector('[data-action="alignment"]');
    let focusRow=0, focusCol=0;
    const maxRows=50,maxCols=20;
    function syncCells() {
      grid.querySelectorAll('input[data-r][data-c]').forEach(input => {
        table.rows[Number(input.dataset.r)][Number(input.dataset.c)]=input.value;
      });
    }
    function refresh(focus=true) {
      grid.replaceChildren();
      table.rows.forEach((row,r) => {
        const tr=document.createElement('tr');
        row.forEach((cell,c)=>{
          const td=document.createElement(r===0?'th':'td');
          const input=document.createElement('input');input.type='text';input.value=cell;
          input.dataset.r=String(r);input.dataset.c=String(c);input.setAttribute('aria-label',`Row ${r+1}, column ${c+1}`);
          input.addEventListener('focus',()=>{
            focusRow=r;focusCol=c;
            grid.querySelectorAll('.qsd-table-active-cell').forEach(el=>el.classList.remove('qsd-table-active-cell'));
            td.classList.add('qsd-table-active-cell');
            alignControl.value=table.align[c];
            status.textContent=`Row ${r+1} · Column ${c+1} · ${table.rows.length} rows × ${table.align.length} columns`;
          });
          input.addEventListener('input',()=>{table.rows[r][c]=input.value;});
          input.addEventListener('keydown',ev=>{
            if(ev.key==='Tab'){
              const next=ev.shiftKey ? [r,c-1] : [r,c+1];
              if(next[1]>=table.align.length){next[0]++;next[1]=0;}
              if(next[1]<0){next[0]--;next[1]=table.align.length-1;}
              const target=grid.querySelector(`input[data-r="${next[0]}"][data-c="${next[1]}"]`);
              if(target){ev.preventDefault();target.focus();target.select();}
            }
          });
          td.appendChild(input);tr.appendChild(td);
        });grid.appendChild(tr);
      });
      focusRow=Math.min(focusRow,table.rows.length-1);focusCol=Math.min(focusCol,table.align.length-1);
      alignControl.value=table.align[focusCol];
      status.textContent=`${table.rows.length} rows × ${table.align.length} columns (including header)`;
      if(focus) grid.querySelector(`input[data-r="${focusRow}"][data-c="${focusCol}"]`)?.focus();
    }
    function close(){overlay.remove();}
    function run(action){
      if(action==='cancel'){close();return;}
      syncCells();
      if(action==='save'){
        const current=currentSlide()?.objects?.find(item=>item.id===obj.id);
        if(current!==obj){vscode.postMessage({type:'showError',message:'Table selection changed. Changes were not applied.'});return;}
        obj.content=serializeEditableTable(table);
        close();renderAll();syncNow();return;
      }
      if(action==='rowAbove'||action==='rowBelow'){
        if(table.rows.length>=maxRows){status.textContent='Maximum 50 rows';return;}
        const index=action==='rowAbove'?Math.max(1,focusRow):focusRow+1;
        table.rows.splice(index,0,Array(table.align.length).fill(''));focusRow=index;
      } else if(action==='colLeft'||action==='colRight'){
        if(table.align.length>=maxCols){status.textContent='Maximum 20 columns';return;}
        const index=focusCol+(action==='colRight'?1:0);
        table.rows.forEach(row=>row.splice(index,0,''));table.align.splice(index,0,'default');focusCol=index;
      } else if(action==='deleteRow'){
        if(focusRow===0){status.textContent='The header row cannot be deleted. Edit its cells instead.';return;}
        if(table.rows.length<=2){status.textContent='Keep at least one data row';return;}
        table.rows.splice(focusRow,1);focusRow=Math.min(focusRow,table.rows.length-1);
      } else if(action==='deleteCol'){
        if(table.align.length<=1){status.textContent='Keep at least one column';return;}
        table.rows.forEach(row=>row.splice(focusCol,1));table.align.splice(focusCol,1);focusCol=Math.min(focusCol,table.align.length-1);
      }
      refresh();
    }
    overlay.querySelectorAll('button[data-action]').forEach(button=>button.addEventListener('click',()=>run(button.dataset.action)));
    alignControl.addEventListener('change',()=>{syncCells();table.align[focusCol]=alignControl.value;});
    overlay.addEventListener('keydown',event=>{if(event.key==='Escape'){event.stopPropagation();close();}});
    overlay.addEventListener('pointerdown',event=>{if(event.target===overlay)close();});
    refresh(false);
  }

  function slideVisibility(slide) {
    const attrs = String(slide?.headingAttrs || '');
    return attrs.match(/data-visibility\s*=\s*["']?(hidden|uncounted)/i)?.[1] || 'visible';
  }

  function cycleSlideVisibility() {
    const slide = currentSlide(); if (!slide) return;
    const next = {visible:'hidden', hidden:'uncounted', uncounted:'visible'}[slideVisibility(slide)];
    let attrs = String(slide.headingAttrs || '').replace(/\s*data-visibility\s*=\s*(?:"[^"]*"|'[^']*'|[^\s}]+)/gi, '').trim();
    if (next !== 'visible') {
      attrs = attrs ? attrs.replace(/}\s*$/, ` data-visibility="${next}"}`) : `{data-visibility="${next}"}`;
    }
    slide.headingAttrs = attrs ? ` ${attrs}` : '';
    renderAll(); syncNow();
  }

  function copyCurrentSlide() {
    const slide=currentSlide(); if(!slide)return;
    vscode.postMessage({type:'copySlideClipboard',slide:JSON.parse(JSON.stringify(slide))});
  }
  function importSlideData(slide,sourcePath) {
    if(!slide || !Array.isArray(slide.objects) || typeof sourcePath!=='string')return;
    const copy=JSON.parse(JSON.stringify(slide));
    const raw=serializeSlide(copy);
    const paths=[...new Set([
      ...[...raw.matchAll(/!\[[^\]]*\]\(([^)]+)\)/g)].map(m=>m[1].trim().replace(/^['"]|['"]$/g,'')),
      ...copy.objects.filter(o=>o.type==='image' || o.type==='drawio' || o.type==='chart').map(o=>o.content)
    ])].filter(Boolean);
    vscode.postMessage({type:'importSlideAssets',sourcePath,paths,slide:copy});
  }
  function showSlideContextMenu(x,y) {
    document.getElementById('qsd-slide-menu')?.remove();
    const menu=document.createElement('div');menu.id='qsd-slide-menu';menu.className='qsd-slide-menu';
    menu.style.left=`${Math.min(x,innerWidth-220)}px`;menu.style.top=`${Math.min(y,innerHeight-100)}px`;
    for(const [label,action] of [['Copy slide',copyCurrentSlide],['Paste slide after',()=>vscode.postMessage({type:'pasteSlideClipboard'})]]) {
      const b=document.createElement('button');b.textContent=label;b.addEventListener('click',()=>{menu.remove();action();});menu.appendChild(b);
    }
    document.body.appendChild(menu);
    setTimeout(()=>document.addEventListener('pointerdown',function dismiss(e){if(!menu.contains(e.target))menu.remove();document.removeEventListener('pointerdown',dismiss);},{once:true}),0);
  }
  function showImportPicker(slides,sourcePath,thumbnails={}) {
    document.getElementById('qsd-import-overlay')?.remove();
    const overlay=document.createElement('div');overlay.id='qsd-import-overlay';overlay.className='qsd-import-overlay';
    const panel=document.createElement('section');panel.className='qsd-import-dialog';
    const header=document.createElement('header');header.textContent=`Import slide — ${sourcePath.split(/[\\/]/).pop()} (${slides.length} slides)`;
    const close=document.createElement('button');close.textContent='✕ Close';close.addEventListener('click',()=>overlay.remove());header.appendChild(close);panel.appendChild(header);
    const gallery=document.createElement('div');gallery.className='qsd-import-gallery';
    slides.forEach((slide,index)=>{
      const b=document.createElement('button');b.className='qsd-import-item';
      const canvas=document.createElement('div');canvas.className='qsd-import-thumb';
      const title=document.createElement('strong');title.textContent=slide.title||'Untitled';canvas.appendChild(title);
      const flow=document.createElement('p');flow.textContent=plainText(slide.flowContent||'').slice(0,160);canvas.appendChild(flow);
      for(const obj of slide.objects||[]){
        if(obj.type==='arrow')continue;
        const shape=document.createElement('div');shape.className='qsd-import-shape';
        shape.style.left=`${Math.max(0,Number(obj.x)||0)/12.8}%`;
        shape.style.top=`${Math.max(0,Number(obj.y)||0)/7.2}%`;
        shape.style.width=`${Math.max(0,Number(obj.w)||0)/12.8}%`;
        shape.style.height=`${Math.max(0,Number(obj.h)||0)/7.2}%`;
        if((obj.type==='image' || obj.type==='drawio' || obj.type==='chart') && thumbnails[obj.content]) {
          const img=document.createElement('img');img.src=thumbnails[obj.content];img.alt='';img.style.cssText='width:100%;height:100%;object-fit:contain';shape.appendChild(img);
        } else shape.textContent=(obj.type==='image'||obj.type==='chart')?'▧':plainText(obj.content||'').slice(0,45);
        canvas.appendChild(shape);
      }
      const label=document.createElement('span');label.textContent=`${index+1}. ${slide.title||'Untitled'}`;
      b.append(canvas,label);b.addEventListener('click',()=>{overlay.remove();importSlideData(slide,sourcePath);});gallery.appendChild(b);
    });panel.appendChild(gallery);overlay.appendChild(panel);overlay.addEventListener('click',e=>{if(e.target===overlay)overlay.remove();});document.body.appendChild(overlay);
  }

  function duplicateSlide() {
    const slide = currentSlide(); if (!slide) return;
    const clone = JSON.parse(JSON.stringify(slide));
    clone.title = `${slide.title} copy`;
    const idMap = new Map();
    clone.objects.forEach(o => { const oldId=o.id; o.id=`obj-${nextId++}`; idMap.set(oldId,o.id); });
    clone.objects.filter(o=>o.type==='mathblock' && o.mathKind !== 'proof').forEach(o => { o.mathLabel=uniqueMathLabel(o.mathKind, o.mathLabel || o.mathTitle, o.id); });
    clone.objects.filter(o=>o.type==='arrow').forEach(o => {
      if (o.startAttach) o.startAttach.objectId = idMap.get(o.startAttach.objectId) || o.startAttach.objectId;
      if (o.endAttach) o.endAttach.objectId = idMap.get(o.endAttach.objectId) || o.endAttach.objectId;
    });
    model.slides.splice(selectedSlideIndex + 1, 0, clone);
    selectedSlideIndex++; clearSelection(); renderAll(); syncNow();
  }

  function deleteSlide() {
    if (model.slides.length <= 1) {
      model.slides[0] = { level: 2, title: 'Slide 1', headingAttrs: '', bodyFontSize: null, comment: '', notes: '', flowContent: '', objects: [] };
      selectedSlideIndex = 0;
    } else {
      model.slides.splice(selectedSlideIndex, 1);
      selectedSlideIndex = Math.min(selectedSlideIndex, model.slides.length - 1);
    }
    clearSelection(); renderAll(); syncNow();
  }


  function openTemplateGallery(category = 'card') {
    const math = category === 'mathblock';
    els.galleryTitle.textContent = math ? 'Mathematical blocks' : 'Card Gallery';
    els.galleryItems.innerHTML = '';
    const items = math
      ? Object.entries(MATH_BLOCK_TYPES).map(([id, info]) => ({id,title:info.label,description: id === 'proof' ? 'Unnumbered native Quarto proof' : `Native Quarto ${info.prefix}- cross-reference`,glyph:id==='proof'?'∎':'∑'}))
      : CARD_TEMPLATES;
    for (const item of items) {
      const button = document.createElement('button');
      button.type = 'button'; button.className = 'qsd-gallery-item';
      const preview = document.createElement('div');
      preview.className = `qsd-gallery-preview ${math ? 'is-math' : 'card-' + item.id}`;
      const glyph = document.createElement('div'); glyph.className = 'qsd-gallery-glyph'; glyph.textContent = item.glyph;
      const title = document.createElement('strong'); title.textContent = item.title;
      const body = document.createElement('p'); body.textContent = item.description;
      preview.append(glyph,title,body);
      if (!math && item.id === 'comparison') {
        const panels = document.createElement('div');
        panels.className = 'qsd-gallery-comparison-panels';
        const before = document.createElement('span'); before.textContent = 'BEFORE';
        const after = document.createElement('span'); after.textContent = 'AFTER';
        panels.append(before, after); preview.appendChild(panels);
      }
      const label = document.createElement('span'); label.textContent = item.title;
      button.append(preview,label);
      button.addEventListener('click', () => {
        closeTemplateGallery();
        if (math) addObject('mathblock', {mathKind:item.id});
        else addObject('card', {cardTemplate:item.id});
      });
      els.galleryItems.appendChild(button);
    }
    els.galleryOverlay.classList.remove('hidden');
    els.galleryCloseBtn.focus();
  }
  function closeTemplateGallery() { els.galleryOverlay.classList.add('hidden'); }

  function mathLabelInUse(label, excludedObjectId = '') {
    if (!label) return false;
    // Search the actual source as well as positioned models: normal-flow theorem
    // definitions are not converted into QSD objects and must still be respected.
    const needle = String(label).replace(/^#/, '');
    if (model.slides.some(s => (s.objects || []).some(o => o.type === 'mathblock' && o.id !== excludedObjectId && o.mathLabel === needle))) return true;
    const sourceParts = [model.preamble, ...model.slides.map(s => s.flowContent || '')];
    return sourceParts.some(part => new RegExp('\\#' + needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![A-Za-z0-9-])').test(part || ''));
  }
  function uniqueMathLabel(kind, hint = 'result', excludedObjectId = '') {
    const prefix = MATH_BLOCK_TYPES[kind]?.prefix;
    if (!prefix) return '';
    const slug = safeMathSlug(String(hint).replace(new RegExp('^' + prefix + '-'), ''));
    const base = `${prefix}-${slug}`;
    let candidate = base, n = 2;
    while (mathLabelInUse(candidate, excludedObjectId)) candidate = `${base}-${n++}`;
    return candidate;
  }

  const CHART_KINDS = [
    ['line','Line chart','Trends and two-series comparisons'],['scatter','Scatter plot','Individual measurements'],
    ['bar','Horizontal bars','Metric accuracy and benchmarks'],['grouped_bar','Grouped bars','Compare alternatives'],
    ['stacked_bar','Stacked outcomes','Success / collision / timeout'],['histogram','Histogram','Distributions and frequencies'],
    ['boxplot','Box plot','Spread, quartiles and outliers'],['heatmap','Heatmap','Matrices and relationships']
  ];
  const SCIENTIFIC_LAYOUTS = [
    ['chart_metrics','Chart + Metrics','Chart at left, two highlighted results at right'],
    ['metric_columns','Two-column Diagnostics','Matched charts for paired interfaces or benchmarks'],
    ['outcomes_evidence','Outcomes + Evidence','Stacked outcomes and example evidence panels']
  ];
  function showChartGallery(){
    els.chartGalleryItems.innerHTML='';
    for(const [kind,label,desc] of CHART_KINDS){
      const b=document.createElement('button');b.type='button';b.className='qsd-gallery-choice';
      b.innerHTML=`<strong>${escapeHtml(label)}</strong><small>${escapeHtml(desc)}</small>`;
      b.addEventListener('click',()=>{els.chartGalleryOverlay.classList.add('hidden');vscode.postMessage({type:'createChart',chartType:kind});});
      els.chartGalleryItems.appendChild(b);
    }
    els.chartGalleryOverlay.classList.remove('hidden');
  }
  function showScientificLayoutGallery(){
    els.scientificLayoutItems.innerHTML='';
    for(const [kind,label,desc] of SCIENTIFIC_LAYOUTS){
      const b=document.createElement('button');b.type='button';b.className='qsd-gallery-choice';
      b.innerHTML=`<strong>${escapeHtml(label)}</strong><small>${escapeHtml(desc)}</small>`;
      b.addEventListener('click',()=>{els.scientificLayoutOverlay.classList.add('hidden');vscode.postMessage({type:'createScientificLayout',layout:kind});});
      els.scientificLayoutItems.appendChild(b);
    }
    els.scientificLayoutOverlay.classList.remove('hidden');
  }
  function csvString(v){const str=String(v??'');return /[\n",]/.test(str)?`"${str.replace(/"/g,'""')}"`:str;}
  function rowsToCsv(rows){
    const columns=[...new Set(rows.flatMap(r=>Object.keys(r)))];
    return [columns.map(csvString).join(','),...rows.map(r=>columns.map(k=>csvString(r[k])).join(','))].join('\n');
  }
  function parseCsv(str){
    const records=[];let row=[],cell='',quoted=false;
    const src=String(str||'').replace(/\r\n/g,'\n');
    const firstLine=src.split('\n',1)[0]||'';
    const delimiter=firstLine.includes('\t') && !firstLine.includes(',')?'\t':',';
    for(let i=0;i<src.length;i++){
      const ch=src[i];
      if(ch==='"'){if(quoted&&src[i+1]==='"'){cell+='"';i++;}else quoted=!quoted;}
      else if(ch===delimiter&&!quoted){row.push(cell);cell='';}
      else if(ch==='\n'&&!quoted){row.push(cell);records.push(row);row=[];cell='';}
      else cell+=ch;
    }
    if(quoted)throw new Error('Unclosed quoted CSV cell.');
    if(row.length||cell){row.push(cell);records.push(row);}
    const headers=records.shift()?.map(c=>c.trim())||[];
    if(headers.length===0||new Set(headers).size!==headers.length||headers.some(x=>!x))throw new Error('CSV requires a nonempty, unique header row.');
    return records.filter(r=>r.some(x=>x.trim())).map((r,i)=>{
      if(r.length!==headers.length)throw new Error(`CSV row ${i+2} has ${r.length} cells; expected ${headers.length}.`);
      return Object.fromEntries(headers.map((key,j)=>[key,/^-?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(r[j].trim())?Number(r[j]):r[j]]));
    });
  }
  function updateChartAxisControls(){
    const type=els.chartEditorType.value;
    const numericX=type!=='heatmap';
    const numericY=['line','scatter','histogram'].includes(type);
    els.chartEditorBins.disabled=type!=='histogram';
    for(const input of [els.chartXMin,els.chartXMax])input.disabled=!numericX;
    for(const input of [els.chartYMin,els.chartYMax])input.disabled=!numericY;
    els.chartLayoutCategoryWidth.disabled=!['bar','grouped_bar','stacked_bar','boxplot','heatmap'].includes(type);
    els.chartLayoutLegendColumns.disabled=!['line','scatter','grouped_bar','stacked_bar'].includes(type);
  }
  function openChartEditor(message){
    currentChartEditor={path:message.specPath,sha256:message.sha256,spec:message.spec};
    const sp=message.spec;
    els.chartEditorTitle.value=sp.title||'';
    els.chartEditorType.value=sp.type;
    els.chartEditorXLabel.value=sp.xLabel||'';els.chartEditorYLabel.value=sp.yLabel||'';
    els.chartEditorXKey.value=sp.xKey||'category';els.chartEditorValueKey.value=sp.valueKey||'value';els.chartEditorGroupKey.value=sp.groupKey||'group';
    els.chartEditorSeries.value=JSON.stringify(sp.series||[],null,2);
    els.chartEditorBins.value=sp.bins||10;els.chartEditorData.value=rowsToCsv(sp.data||[]);
    for(const [key,input] of Object.entries({xMin:els.chartXMin,xMax:els.chartXMax,yMin:els.chartYMin,yMax:els.chartYMax}))
      input.value=Number.isFinite(sp[key])?String(sp[key]):'';
    els.chartEditorJson.value=JSON.stringify(sp,null,2);
    const typography={title:30,subtitle:19,axis:22,tick:19,legend:20,value:20,...sp.typography};
    for(const [key,input] of Object.entries({title:els.chartFontTitle,subtitle:els.chartFontSubtitle,axis:els.chartFontAxis,tick:els.chartFontTick,legend:els.chartFontLegend,value:els.chartFontValue})) input.value=typography[key];
    els.chartLayoutCategoryWidth.value=sp.layout?.categoryLabelWidth??'';
    els.chartLayoutLegendColumns.value=sp.layout?.legendColumns??'';
    updateChartAxisControls();
    els.chartEditorError.textContent='';
    chartEditAdvanced=false;els.chartEditorAdvancedToggle.checked=false;
    els.chartEditorJson.classList.add('hidden');els.chartEditorData.classList.remove('hidden');
    els.chartEditorOverlay.classList.remove('hidden');
  }
  function closeChartEditor(){els.chartEditorOverlay.classList.add('hidden');currentChartEditor=null;}
  function saveChartEditor(){
    if(!currentChartEditor)return;
    try{
      let spec;
      if(chartEditAdvanced)spec=JSON.parse(els.chartEditorJson.value);
      else spec={...currentChartEditor.spec,type:els.chartEditorType.value,title:els.chartEditorTitle.value,
        xLabel:els.chartEditorXLabel.value,yLabel:els.chartEditorYLabel.value,xKey:els.chartEditorXKey.value.trim(),
        valueKey:els.chartEditorValueKey.value.trim(),groupKey:els.chartEditorGroupKey.value.trim(),bins:Number(els.chartEditorBins.value),
        // Blank inputs remove previous limits (Auto), rather than leaving stale values in the spec.
        ...Object.fromEntries(Object.entries({xMin:els.chartXMin,xMax:els.chartXMax,yMin:els.chartYMin,yMax:els.chartYMax})
          .map(([key,input])=>[key,input.disabled||input.value.trim()===''?null:Number(input.value)])),
        series:JSON.parse(els.chartEditorSeries.value),data:parseCsv(els.chartEditorData.value),
        typography:Object.fromEntries(Object.entries({title:els.chartFontTitle,subtitle:els.chartFontSubtitle,axis:els.chartFontAxis,tick:els.chartFontTick,legend:els.chartFontLegend,value:els.chartFontValue}).map(([key,input])=>[key,Number(input.value)])),
        layout:Object.fromEntries(Object.entries({categoryLabelWidth:els.chartLayoutCategoryWidth,legendColumns:els.chartLayoutLegendColumns})
          .filter(([,input])=>!input.disabled && input.value.trim()!=='').map(([key,input])=>[key,Number(input.value)]))};
      els.chartEditorError.textContent='Saving chart…';
      vscode.postMessage({type:'saveChart',specPath:currentChartEditor.path,expectedSha256:currentChartEditor.sha256,spec});
    }catch(error){els.chartEditorError.textContent=error.message||String(error);}
  }
  function insertScientificLayout(layout,assets){
    if(!currentSlide())return;
    const slide={level:2,title:{chart_metrics:'Which failures matter?',metric_columns:'Probe the functional interface',outcomes_evidence:'From errors to system failures'}[layout]||'Scientific result',headingAttrs:'',bodyFontSize:null,comment:'Replace example data and verify all numerical claims.',notes:'Replace the chart example data with your validated experiment results.',flowContent:'',objects:[]};
    const item=(type,x,y,w,h,content,fontSize=21,extra={})=>({id:`obj-${nextId++}`,type,x,y,w,h,fontSize,content,opacity:100,opacityExplicit:true,fitText:false,fragment:false,fragmentIndex:null,fragmentEffect:'',language:'',extraClasses:[],...extra});
    const txt=(x,y,w,h,content,font=21)=>slide.objects.push(item('textbox',x,y,w,h,content,font));
    const graph=(a,x,y,w,h)=>{if(a)slide.objects.push(item('chart',x,y,w,h,a.path,20,{chartSpec:a.specPath}));};
    txt(48,85,1150,34,layout==='chart_metrics'?'Controlled interventions with a known reference system':layout==='metric_columns'?'From task success to diagnostic observables':'Closed-loop outcomes and representative failure cases',20);
    if(layout==='chart_metrics'){
      graph(assets[0],50,167,635,405);
      txt(730,172,485,42,'**At 50% injected misses**',27);
      txt(730,252,450,115,'**XX%**\n\nReplace with your first measured metric',30);
      txt(730,389,450,115,'**YY%**\n\nReplace with your second measured metric',30);
      txt(48,613,1150,52,'**Takeaway:** Replace with a conclusion supported by your data.',23);
    }else if(layout==='metric_columns'){
      txt(48,131,550,40,'**Model A · verbal output**',26);txt(650,131,550,40,'**Model B · boxes**',26);
      graph(assets[0],48,192,545,370);graph(assets[1],648,192,545,370);
      txt(48,613,1150,52,'**Takeaway:** Replace with the diagnostic finding supported by your data.',23);
    }else{
      txt(48,134,575,38,'**Closed-loop outcomes**',25);txt(654,134,545,38,'**Failure evidence**',25);
      graph(assets[0],48,193,570,363);
      txt(663,205,515,150,'**Collision: inaccurate geometry**\n\n*Replace with a linked screenshot or diagram.*',22);
      txt(663,392,515,155,'**Timeout: accumulated false map entries**\n\n*Replace with visual evidence.*',22);
      txt(48,613,1150,52,'**Takeaway:** Explain the mechanisms supported by these outcomes.',23);
    }
    const rule=item('shape',48,597,1152,2,'',18,{shapeType:'rectangle',fillColor:'#9caeb9',strokeColor:'none',strokeWidth:0});slide.objects.push(rule);
    model.slides.splice(selectedSlideIndex+1,0,slide);selectedSlideIndex++;clearSelection();setRightPaneMode('properties');renderAll();syncNow();
  }

  function addObject(type, options = {}) {
    const slide = currentSlide(); if (!slide) return;
    const count = slide.objects.length, offset = (count % 8) * 20;
    if (type === 'arrow') {
      const x1 = Number.isFinite(options.x) ? options.x : 220 + offset;
      const y1 = Number.isFinite(options.y) ? options.y : 300 + offset;
      const obj = {
        id:`obj-${nextId++}`, type:'arrow', x1, y1,
        x2: clamp(x1 + 400, 0, CANVAS_W), y2: y1,
        strokeWidth:3, strokeColor:'#333333', strokePalette:'', opacity:100, opacityExplicit:true, startHead:'none', endHead:'arrow',
        connectorType:'straight', lineStyle:'solid', startAttach:null, endAttach:null,
        fragment:false, fragmentIndex:null, fragmentEffect:'',
        content:'', language:'', fontSize:20, fitText:false, extraClasses:[]
      };
      slide.objects.push(obj); setSingleSelection(obj.id); setRightPaneMode('properties'); renderAll(); syncNow(); return obj;
    }
    const presets = {
      mathblock: { w:650,h:270,fontSize:24,content:'Assume the required hypotheses. Then the stated property holds.' },
      card: { w:420,h:220,fontSize:22,content:'[Card heading]{.card-heading}\n\nDouble-click to edit this card.' },
      callout: { w:480,h:220,fontSize:22,content:'Double-click to edit this Quarto callout.' },
      textbox: { w:460,h:140,fontSize:24,content:'Double-click to edit this text.' },
      image: { w:480,h:300,fontSize:20,content: options.path || 'figures/image.png' },
      drawio: { w:500,h:300,fontSize:20,content: options.path || 'figures/diagram.drawio.svg' },
      chart: { w:600,h:340,fontSize:20,content: options.path || 'figures/chart.svg' },
      equation: { w:520,h:120,fontSize:30,content:'E = mc^2' },
      code: { w:620,h:300,fontSize:20,content:'# code\nprint("hello")',language:'python' },
      table: { w:720,h:260,fontSize:22,content:'| Column 1 | Column 2 | Column 3 |\n|:---------|:--------:|---------:|\n| Value 1  | Value 2  | Value 3  |\n| Value 4  | Value 5  | Value 6  |' }
    }[type];
    const obj = {
      id:`obj-${nextId++}`, type,
      x: clamp(Number.isFinite(options.x) ? options.x : 100+offset, 0, CANVAS_W - presets.w),
      y: clamp(Number.isFinite(options.y) ? options.y : 160+offset, 0, CANVAS_H - presets.h),
      w:presets.w, h:presets.h, fontSize:presets.fontSize, opacity:100, opacityExplicit:true, fitText:false,
      fragment:false, fragmentIndex:null, fragmentEffect:'',
      content:presets.content, language:presets.language || '', extraClasses:[]
    };
    if (type === 'drawio') obj.drawioManaged = true;
    if (type === 'chart') obj.chartSpec = options.specPath || '';
    if (type === 'mathblock') {
      const kind = MATH_BLOCK_TYPES[options.mathKind] ? options.mathKind : 'theorem';
      obj.mathKind = kind;
      obj.mathTitle = kind === 'proof' ? '' : (kind === 'definition' ? 'Term' : 'Statement');
      obj.mathLabel = uniqueMathLabel(kind, obj.mathTitle);
      obj.fitText = true;
    }
    if (type === 'card') {
      const template = CARD_TEMPLATES.find(t => t.id === options.cardTemplate) || CARD_TEMPLATES[0];
      obj.cardTemplate = template.id;
      obj.comparisonLayout = 'side-by-side';
      obj.content = template.content;
      if (template.id === 'metric') { obj.w=345; obj.h=220; }
      if (template.id === 'comparison') { obj.w=550; obj.h=230; }
      if (template.id === 'process') { obj.w=520; obj.h=245; }
      obj.cardBackground = ''; obj.cardHeadingColor = ''; obj.cardBackgroundPalette = ''; obj.cardHeadingPalette = ''; }
    if (type === 'callout') {
      obj.calloutType = 'note';
      obj.calloutTitle = '';
      obj.calloutAppearance = 'default';
      obj.calloutIcon = true;
    }
    slide.objects.push(obj); setSingleSelection(obj.id); setRightPaneMode('properties'); renderAll(); syncNow(); return obj;
  }

  function addImportedImage(path, x, y, mode, objectId) {
    if (mode === 'replace' && objectId) {
      const obj = currentSlide()?.objects.find(o => o.id === objectId);
      if (obj && obj.type === 'image') {
        obj.content = path; setSingleSelection(obj.id); renderAll(); syncNow(); return;
      }
    }
    addObject('image', { path, x: Number.isFinite(x) ? x : undefined, y: Number.isFinite(y) ? y : undefined });
  }

  function duplicateSelectedObject() {
    const obj = selectedObject(), slide = currentSlide(); if (!obj || !slide) return;
    const clone = JSON.parse(JSON.stringify(obj)); clone.id = `obj-${nextId++}`;
    if (clone.type === 'mathblock' && clone.mathKind !== 'proof') clone.mathLabel=uniqueMathLabel(clone.mathKind, clone.mathLabel || clone.mathTitle, clone.id);
    if (clone.type === 'arrow') {
      const dx = Math.min(20, CANVAS_W - Math.max(clone.x1, clone.x2));
      const dy = Math.min(20, CANVAS_H - Math.max(clone.y1, clone.y2));
      clone.x1 += dx; clone.x2 += dx; clone.y1 += dy; clone.y2 += dy;
      clone.startAttach = null; clone.endAttach = null;
    } else {
      clone.x = clamp(obj.x + 20, 0, CANVAS_W - obj.w); clone.y = clamp(obj.y + 20, 0, CANVAS_H - obj.h);
    }
    const idx = slide.objects.indexOf(obj); slide.objects.splice(idx + 1, 0, clone);
    setSingleSelection(clone.id); renderAll(); syncNow();
  }

  function deleteSelectedObject() {
    if (!selectedObject()) return;
    deleteSelection();
  }

  function applyArrowInputs() {
    const obj = selectedObject(); if (!obj || obj.type !== 'arrow') return;
    obj.strokeWidth = clamp(numberOr(els.arrowWidthInput.value, obj.strokeWidth || 3), 1, 12);
    const stroke = paletteChoice(els.arrowPaletteInput, els.arrowColorInput, false, '#333333');
    obj.strokePalette = stroke.palette; obj.strokeColor = stroke.color;
    els.arrowColorInput.disabled = els.arrowPaletteInput.value !== 'custom';
    obj.startHead = els.arrowStartInput.value === 'arrow' ? 'arrow' : 'none';
    obj.endHead = els.arrowEndInput.value === 'none' ? 'none' : 'arrow';
    obj.connectorType = ['elbow-h','elbow-v'].includes(els.arrowConnectorInput.value) ? els.arrowConnectorInput.value : 'straight';
    obj.lineStyle = els.arrowStyleInput.value === 'dashed' ? 'dashed' : 'solid';
    renderCanvas(); renderProperties(); renderSlideList(); scheduleSync();
  }

  function applyShapeInputs() {
    const obj = selectedObject(); if (!obj || obj.type !== 'shape') return;
    obj.shapeType = ['roundrect','ellipse'].includes(els.shapeTypeInput.value) ? els.shapeTypeInput.value : 'rectangle';
    const fill = paletteChoice(els.shapeFillPaletteInput, els.shapeFillInput, false, '#ffffff');
    const stroke = paletteChoice(els.shapeStrokePaletteInput, els.shapeStrokeInput, false, '#333333');
    obj.fillPalette = els.shapeFillModeInput.value === 'none' ? '' : fill.palette;
    obj.strokePalette = els.shapeStrokeModeInput.value === 'none' ? '' : stroke.palette;
    obj.fillColor = els.shapeFillModeInput.value === 'none' ? 'none' : fill.color;
    obj.strokeColor = els.shapeStrokeModeInput.value === 'none' ? 'none' : stroke.color;
    els.shapeFillInput.disabled = obj.fillColor === 'none' || els.shapeFillPaletteInput.value !== 'custom';
    els.shapeStrokeInput.disabled = obj.strokeColor === 'none' || els.shapeStrokePaletteInput.value !== 'custom';
    els.shapeFillPaletteInput.disabled = obj.fillColor === 'none';
    els.shapeStrokePaletteInput.disabled = obj.strokeColor === 'none';
    obj.strokeWidth = clamp(numberOr(els.shapeStrokeWidthInput.value, obj.strokeWidth || 2), 0, 12);
    obj.opacity = clamp(numberOr(els.shapeOpacityInput.value, obj.opacity ?? 100), 0, 100);
    obj.opacityExplicit = true;
    renderCanvas(); renderProperties(); renderSlideList(); scheduleSync();
  }

  function applyCalloutInputs() {
    const obj = selectedObject(); if (!obj || obj.type !== 'callout') return;
    obj.calloutType = ['tip','warning','important','caution'].includes(els.calloutTypeInput.value) ? els.calloutTypeInput.value : 'note';
    obj.calloutAppearance = ['simple','minimal'].includes(els.calloutAppearanceInput.value) ? els.calloutAppearanceInput.value : 'default';
    obj.calloutIcon = !!els.calloutIconInput.checked;
    renderCanvas(); renderProperties(); renderSlideList(); scheduleSync();
  }

  function normalizeHexColor(value) {
    const v = String(value || '').trim();
    return /^#[0-9a-f]{6}$/i.test(v) ? v : '#333333';
  }

  function nextFragmentIndex(slide, excludeObj) {
    let max = 0;
    for (const obj of slide?.objects || []) {
      if (obj === excludeObj || !obj.fragment || obj.fragmentIndex == null) continue;
      max = Math.max(max, obj.fragmentIndex);
    }
    return max + 1;
  }

  // Searchable BibTeX/CSL JSON picker. This inserts native Pandoc citation
  // syntax at the last Markdown caret; it never edits the bibliography itself.
  function currentCitationField(preferred = null) {
    if (preferred && preferred === els.normalContentInput && selectionCount() === 0) return preferred;
    if (preferred && preferred === els.contentInput && selectedObject() && selectionCount() === 1) return preferred;
    if (document.activeElement === els.contentInput || document.activeElement === els.normalContentInput) return document.activeElement;
    if (recentCitationEditor === els.contentInput && selectedObject()) return recentCitationEditor;
    if (recentCitationEditor === els.normalContentInput && selectionCount() === 0) return recentCitationEditor;
    return selectedObject() && selectionCount() === 1 ? els.contentInput : els.normalContentInput;
  }

  function openCitationPicker(preferred = null) {
    const field = currentCitationField(preferred);
    if (!field || field.closest('.hidden')) return;
    citationPickerTarget = {
      field,
      cursor: field.selectionEnd,
      slideIndex: selectedSlideIndex,
      objectId: selectedObject()?.id || null
    };
    selectedCitationKeys = new Set();
    els.citationSearchInput.value = '';
    els.citationOverlay.classList.remove('hidden');
    renderCitationPicker();
    els.citationSearchInput.focus();
  }

  function closeCitationPicker() {
    els.citationOverlay.classList.add('hidden');
    citationPickerTarget = null;
    selectedCitationKeys = new Set();
  }

  function filteredCitationEntries() {
    const term = els.citationSearchInput.value.toLocaleLowerCase().trim();
    const parts = term.split(/\s+/).filter(Boolean);
    return bibliographyEntries.filter(entry => {
      const haystack = [entry.key,entry.title,entry.author,entry.year,entry.venue,entry.doi].join(' ').toLocaleLowerCase();
      return parts.every(part => haystack.includes(part));
    }).slice(0,200);
  }

  function renderCitationPicker() {
    els.citationStyleLabel.textContent = `CSL: ${citationStyle || 'document default'} · ${bibliographyEntries.length} references`;
    els.citationWarnings.replaceChildren();
    if (citationWarnings.length) {
      els.citationWarnings.classList.remove('hidden');
      for (const warning of citationWarnings.slice(0,7)) {
        const row=document.createElement('div'); row.textContent=warning;
        els.citationWarnings.appendChild(row);
      }
    } else els.citationWarnings.classList.add('hidden');
    els.citationResults.replaceChildren();
    const entries = filteredCitationEntries();
    if (!entries.length) {
      const empty=document.createElement('p'); empty.className='qsd-citation-empty';
      empty.textContent=bibliographyEntries.length ? 'No matching references.' : 'No bibliography entries found. Add bibliography: references.bib to the QMD YAML.';
      els.citationResults.appendChild(empty);
    }
    for (const entry of entries) {
      const row=document.createElement('button');
      row.type='button';row.className='qsd-citation-result';row.setAttribute('role','option');
      const selected=selectedCitationKeys.has(entry.key);
      row.setAttribute('aria-selected',String(selected));
      row.classList.toggle('selected',selected);
      const line=document.createElement('div');line.className='qsd-citation-result-title';
      const indicator=document.createElement('span');indicator.className='qsd-citation-selection';indicator.textContent=selected?'✓':'+';
      const title=document.createElement('strong');title.textContent=entry.title;
      line.append(indicator,title);
      const meta=document.createElement('div');meta.className='qsd-citation-result-meta';
      meta.textContent=[entry.author,entry.year,entry.venue].filter(Boolean).join(' · ').slice(0,280);
      const foot=document.createElement('div');foot.className='qsd-citation-result-key';
      foot.textContent=`@${entry.key}${citationCitedKeys.has(entry.key)?' · already cited':''}${entry.doi?' · DOI: '+entry.doi:''}`;
      row.append(line,meta,foot);
      row.addEventListener('click',()=>{
        if (selectedCitationKeys.has(entry.key)) selectedCitationKeys.delete(entry.key);
        else selectedCitationKeys.add(entry.key);
        renderCitationPicker();
      });
      row.addEventListener('dblclick',()=>{
        selectedCitationKeys.add(entry.key);
        insertPickedCitations();
      });
      els.citationResults.appendChild(row);
    }
    els.citationSelectionCount.textContent=selectedCitationKeys.size
      ? `${selectedCitationKeys.size} reference${selectedCitationKeys.size===1?'':'s'} selected`
      : `Showing ${entries.length} reference${entries.length===1?'':'s'} · select to insert`;
    els.citationInsertBtn.disabled=selectedCitationKeys.size===0;
  }

  function insertPickedCitations() {
    const target=citationPickerTarget;
    if (!target || !selectedCitationKeys.size) return;
    // Never apply stale text to a different slide or object.
    if (target.slideIndex !== selectedSlideIndex || (target.objectId || null) !== (selectedObject()?.id || null)) {
      closeCitationPicker();
      vscode.postMessage({type:'showError',message:'Slide selection changed; choose an insertion point and retry.'});
      return;
    }
    const field=target.field;
    const syntax='['+[...selectedCitationKeys].map(key=>'@'+key).join('; ')+']';
    const cursor=Math.max(0,Math.min(field.value.length,target.cursor));
    const prefix=cursor>0 && !/\s|[([/{-]/.test(field.value[cursor-1]) ? ' ' : '';
    const suffix=cursor<field.value.length && /[A-Za-z0-9_]/.test(field.value[cursor]) ? ' ' : '';
    field.setRangeText(prefix+syntax+suffix,cursor,cursor,'end');
    field.dispatchEvent(new Event('input',{bubbles:true}));
    closeCitationPicker();
    field.focus();
  }

  for (const field of [els.normalContentInput,els.contentInput]) {
    field.addEventListener('focus',()=>{recentCitationEditor=field;});
    field.addEventListener('keyup',()=>{recentCitationEditor=field;});
  }
  els.citationCloseBtn.addEventListener('click',closeCitationPicker);
  els.citationOverlay.addEventListener('pointerdown',event=>{
    if (event.target === els.citationOverlay) closeCitationPicker();
  });
  els.citationSearchInput.addEventListener('input',renderCitationPicker);
  els.citationSearchInput.addEventListener('keydown',event=>{
    if (event.key==='Escape') {event.preventDefault();closeCitationPicker();}
    if (event.key==='Enter') {
      event.preventDefault();
      if (!selectedCitationKeys.size && filteredCitationEntries().length) selectedCitationKeys.add(filteredCitationEntries()[0].key);
      insertPickedCitations();
    }
    if (event.key==='ArrowDown') {
      const first=els.citationResults.querySelector('button');
      if (first) {event.preventDefault();first.focus();}
    }
  });
  els.citationInsertBtn.addEventListener('click',insertPickedCitations);
  window.addEventListener('keydown',event=>{
    if (event.key==='Escape' && !els.citationOverlay.classList.contains('hidden')) {event.preventDefault();closeCitationPicker();}
    if ((event.metaKey || event.ctrlKey) && event.shiftKey && event.key.toLowerCase()==='c' && els.citationOverlay.classList.contains('hidden')) {
      const field=currentCitationField();
      if (document.activeElement===field) {event.preventDefault();openCitationPicker(field);}
    }
  });

  // Quarto/Pandoc native inline span markup; text remains Markdown in the QMD.
  function applyTextColorRange(textarea, start, end, paletteClass = '', hex = '') {
    if (!textarea || !Number.isFinite(start) || !Number.isFinite(end) || start >= end) return false;
    const selected = textarea.value.slice(start, end);
    if (!selected || !selected.trim()) return false;
    const replacement = paletteClass
      ? `[${selected}]{.${paletteClass}}`
      : `[${selected}]{style="color: ${normalizeHexColor(hex || els.textColorInput.value)};"}`;
    textarea.setRangeText(replacement, start, end, 'select');
    textarea.dispatchEvent(new Event('input', { bubbles: true }));
    textarea.focus();
    return true;
  }

  function activeMarkdownField() {
    const obj = selectedObject();
    if (selectionCount() > 1) return null;
    if (obj) return ['card','callout','textbox'].includes(obj.type) ? els.contentInput : null;
    return els.normalContentInput;
  }

  function applySelectedTextColor() {
    const textarea = activeMarkdownField();
    if (!textarea || textarea.selectionStart === textarea.selectionEnd) {
      vscode.postMessage({ type: 'showInfo', message: 'Select some text in the Markdown field first.' });
      return;
    }
    const paletteClass = els.textPaletteInput.value !== 'custom' ? els.textPaletteInput.value : '';
    applyTextColorRange(textarea, textarea.selectionStart, textarea.selectionEnd, paletteClass, els.textColorInput.value);
  }

  let rightClickColorTarget = null;
  function closeTextColorMenu() {
    els.textColorContextMenu.classList.add('hidden');
    rightClickColorTarget = null;
  }

  function chooseContextColor(paletteClass, hex) {
    const selection = rightClickColorTarget;
    closeTextColorMenu();
    if (!selection || activeMarkdownField() !== selection.textarea) return;
    applyTextColorRange(selection.textarea, selection.start, selection.end, paletteClass, hex);
  }

  function openTextColorMenu(event, textarea) {
    if (activeMarkdownField() !== textarea) return; // Other textareas keep their native context menu.
    const start = textarea.selectionStart, end = textarea.selectionEnd;
    if (start === end || !textarea.value.slice(start, end).trim()) return;
    event.preventDefault();
    event.stopPropagation();
    rightClickColorTarget = {textarea, start, end};
    const swatches = els.textColorContextSwatches;
    swatches.replaceChildren();
    const colors = templateColors.length
      ? templateColors.map(x => ({label:x.label, hex:x.hex, palette:x.className}))
      : [{label:'Blue',hex:'#2563eb'}, {label:'Green',hex:'#15803d'}, {label:'Red',hex:'#dc2626'}, {label:'Purple',hex:'#7c3aed'}, {label:'Dark',hex:'#334155'}];
    for (const entry of colors.slice(0, 16)) {
      const button = document.createElement('button');
      button.type = 'button'; button.className = 'text-color-swatch';
      button.title = entry.label; button.setAttribute('aria-label', `Apply ${entry.label} text color`);
      button.style.background = entry.hex;
      button.addEventListener('click', () => chooseContextColor(entry.palette || '', entry.hex));
      swatches.appendChild(button);
    }
    els.contextColorCustomInput.value = els.textColorInput.value;
    const menu = els.textColorContextMenu;
    menu.classList.remove('hidden');
    const width = menu.offsetWidth, height = menu.offsetHeight;
    menu.style.left = `${Math.max(8, Math.min(window.innerWidth - width - 8, event.clientX))}px`;
    menu.style.top = `${Math.max(8, Math.min(window.innerHeight - height - 8, event.clientY))}px`;
  }

  for (const textarea of [els.normalContentInput, els.contentInput]) {
    textarea.addEventListener('contextmenu', event => openTextColorMenu(event, textarea));
  }
  els.contextColorApplyBtn.addEventListener('click', () => {
    els.textColorInput.value = els.contextColorCustomInput.value;
    chooseContextColor('', els.contextColorCustomInput.value);
  });
  document.addEventListener('pointerdown', event => {
    if (!els.textColorContextMenu.classList.contains('hidden') && !els.textColorContextMenu.contains(event.target)) closeTextColorMenu();
  }, true);
  window.addEventListener('keydown', event => {if (event.key === 'Escape') closeTextColorMenu();});
  els.propertiesPane.addEventListener('scroll', closeTextColorMenu);

  function applyBodyFontSizeInputs() {
    const slide = currentSlide();
    if (!slide) return;
    if (els.bodyFontSizeModeInput.value === 'inherit') slide.bodyFontSize = null;
    else slide.bodyFontSize = clamp(numberOr(els.bodyFontSizeInput.value, Number(previewTheme.fontSizeRoot) || 30), 8, 96);
    renderFlow(); renderProperties(); scheduleSync();
  }

  function currentContentTarget() {
    const slide = currentSlide();
    if (!slide) return null;
    if (selectionCount() === 0) return { key: `slide:${selectedSlideIndex}:body`, kind: 'slide', title: `${slide.level === 1 ? 'Section' : 'Slide'} body · ${slide.title || 'Untitled'}`, value: slide.flowContent || '', editable: true, colorable: true };
    if (selectionCount() !== 1) return { key: 'multi', title: `${selectionCount()} objects selected`, value: '', editable: false, colorable: false };
    const obj = selectedObject();
    if (!obj) return null;
    if (['card','callout','mathblock','textbox','equation','code','table'].includes(obj.type)) {
      const label = ({mathblock:'Math',card:'Card',callout:'Callout',textbox:'Textbox',equation:'Equation',code:'Code',table:'Table'})[obj.type] || obj.type;
      return { key: `obj:${obj.id}`, kind: 'object', object: obj, title: `${label} content`, value: obj.content || '', editable: true, colorable: ['card','callout','textbox'].includes(obj.type) };
    }
    return { key: `obj:${obj.id}:none`, title: 'No editable content for this object', value: '', editable: false, colorable: false };
  }

  function openContentEditor() {
    // Keep the historical entry point for double-clicks and the drawing toolbar,
    // but direct editing to the persistent Properties-pane Markdown textarea.
    setRightPaneMode('properties');
    renderProperties();
    const target = currentContentTarget();
    const field = target?.kind === 'object' ? els.contentInput : target?.kind === 'slide' ? els.normalContentInput : null;
    if (field) requestAnimationFrame(() => { field.scrollIntoView({block: 'nearest'}); field.focus(); });
  }

  function closeContentEditor() {
    contentEditorOpen = false;
    contentEditorTargetKey = '';
    updateContentEditorVisibility(false);
    persistUiState();
  }

  function updateContentEditorVisibility(reflow = true) {
    if (!els.contentEditorPane) return;
    els.contentEditorPane.classList.toggle('hidden', !contentEditorOpen);
    if (reflow) requestAnimationFrame(() => updateScale(false));
  }

  function updateContentEditor(force = false) {
    if (!contentEditorOpen || !els.contentEditorTextarea) return;
    const target = currentContentTarget();
    if (!target) return;
    const changed = target.key !== contentEditorTargetKey;
    contentEditorTargetKey = target.key;
    els.contentEditorTitle.textContent = target.title || 'Content';
    els.contentEditorTextarea.disabled = !target.editable;
    els.contentEditorHint.textContent = target.editable
      ? (target.kind === 'slide' ? 'Markdown is written directly under the Quarto slide heading.' : 'Markdown is written directly inside the selected positioned object.')
      : 'Select a single text-bearing object or the slide body to edit content.';
    if (force || changed || document.activeElement !== els.contentEditorTextarea) els.contentEditorTextarea.value = target.editable ? target.value : '';
  }

  function applyContentEditorInput() {
    const target = currentContentTarget();
    if (!target?.editable) return;
    if (target.kind === 'slide') {
      const slide = currentSlide(); if (!slide) return;
      slide.flowContent = els.contentEditorTextarea.value;
      if (document.activeElement !== els.normalContentInput) els.normalContentInput.value = slide.flowContent;
      renderFlow(); renderSlideList(); scheduleSync();
      return;
    }
    const obj = target.object;
    if (!obj) return;
    obj.content = els.contentEditorTextarea.value;
    if (document.activeElement !== els.contentInput) els.contentInput.value = obj.content;
    refreshObjectPreview(obj); renderSlideList(); scheduleSync();
  }

  function installImageDrop() {
    let dragDepth = 0;

    const supportsDrop = (dt) => {
      const types = [...(dt?.types || [])];
      return types.includes('Files') || types.includes('text/uri-list') || types.includes('application/vnd.code.uri-list');
    };

    els.slideCanvas.addEventListener('dragenter', (event) => {
      if (!supportsDrop(event.dataTransfer)) return;
      event.preventDefault();
      dragDepth++;
      els.dropOverlay.hidden = false;
      els.dropOverlay.textContent = event.dataTransfer?.types?.includes('Files')
        ? 'Drop image to insert'
        : 'Drop Explorer image to insert';
    });

    els.slideCanvas.addEventListener('dragover', (event) => {
      if (!supportsDrop(event.dataTransfer)) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = 'copy';
    });

    els.slideCanvas.addEventListener('dragleave', () => {
      dragDepth = Math.max(0, dragDepth - 1);
      if (!dragDepth) els.dropOverlay.hidden = true;
    });

    els.slideCanvas.addEventListener('drop', async (event) => {
      event.preventDefault();
      dragDepth = 0;
      els.dropOverlay.hidden = true;

      const rect = els.slideCanvas.getBoundingClientRect();
      const x = clamp((event.clientX - rect.left) / scale - 240, 0, CANVAS_W - 480);
      const y = clamp((event.clientY - rect.top) / scale - 150, 0, CANVAS_H - 300);

      const file = [...(event.dataTransfer?.files || [])].find(f => /^image\//i.test(f.type) || /\.(png|jpe?g|gif|webp|svg)$/i.test(f.name));
      if (file) {
        if (file.size > 30 * 1024 * 1024) {
          vscode.postMessage({ type: 'showError', message: 'Image is larger than the 30 MB V3.9.2 import limit.' });
          return;
        }
        try {
          const buffer = await file.arrayBuffer();
          vscode.postMessage({ type: 'importDroppedImage', name: file.name, dataBase64: arrayBufferToBase64(buffer), x, y });
        } catch (err) {
          vscode.postMessage({ type: 'showError', message: `Could not read dropped image: ${err.message || err}` });
        }
        return;
      }

      // VS Code Explorer commonly exposes a URI list instead of browser File objects.
      // Hold Shift while dropping into the webview if VS Code otherwise opens the file.
      const uriList = event.dataTransfer?.getData('text/uri-list') || event.dataTransfer?.getData('application/vnd.code.uri-list') || '';
      if (uriList.trim()) {
        vscode.postMessage({ type: 'importDroppedUris', uriList, x, y });
        return;
      }

      vscode.postMessage({ type: 'showInfo', message: 'Drop a PNG, JPEG, GIF, WebP, or SVG image. From VS Code Explorer, hold Shift while dropping.' });
    });
  }

  function installImagePaste() {
    window.addEventListener('paste', async (event) => {
      const active = document.activeElement;
      const tag = active?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || active?.isContentEditable) return;

      const items = [...(event.clipboardData?.items || [])];
      const item = items.find(entry => entry.kind === 'file' && /^image\//i.test(entry.type));
      if (!item) return;

      const file = item.getAsFile();
      if (!file) return;
      event.preventDefault();

      if (file.size > 30 * 1024 * 1024) {
        vscode.postMessage({ type: 'showError', message: 'Pasted image is larger than the 30 MB V3.9.2 import limit.' });
        return;
      }

      const ext = mimeExtension(file.type);
      const name = file.name && /\.(png|jpe?g|gif|webp|svg)$/i.test(file.name)
        ? file.name
        : `pasted-image${ext}`;
      try {
        const buffer = await file.arrayBuffer();
        const x = clamp((CANVAS_W - 480) / 2, 0, CANVAS_W - 480);
        const y = clamp((CANVAS_H - 300) / 2, 0, CANVAS_H - 300);
        vscode.postMessage({ type: 'importDroppedImage', name, dataBase64: arrayBufferToBase64(buffer), x, y });
      } catch (err) {
        vscode.postMessage({ type: 'showError', message: `Could not paste image: ${err.message || err}` });
      }
    });
  }

  function mimeExtension(mime) {
    const value = String(mime || '').toLowerCase();
    if (value.includes('jpeg')) return '.jpg';
    if (value.includes('gif')) return '.gif';
    if (value.includes('webp')) return '.webp';
    if (value.includes('svg')) return '.svg';
    return '.png';
  }

  function arrayBufferToBase64(buffer) {
    const bytes = new Uint8Array(buffer);
    let binary = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
    return btoa(binary);
  }

  function appendNormal(snippet) {
    const slide = currentSlide(); if (!slide) return;
    slide.flowContent = (slide.flowContent || '').trimEnd();
    slide.flowContent += (slide.flowContent ? '\n\n' : '') + snippet;
    clearSelection(); renderAll(); scheduleSync();
    openContentEditor();
  }

  function scheduleSync() {
    syncNow(true);
  }

  function syncNow(debounce = false) {
    if (hostBaseSource === null) return;
    const next = serializeDocument(model);
    if (sourceConflict) {
      vscode.postMessage({type:'keepDraft',source:next});
      updateStatus();
      return;
    }
    els.sourceSnapshot.value = next;
    const continuation = !!inFlightWrite;
    if (next === (inFlightWrite?.source ?? modelBaseline)) {
      if (continuation && !debounce) vscode.postMessage({type:'flushSource'});
      updateStatus();
      return;
    }
    const requestId = ++writeSerial;
    inFlightWrite = {requestId, source:next};
    draftSaveError = '';
    vscode.postMessage({type:'updateSource', source:next, baseSource:hostBaseSource,
      baseVersion:externalVersion, requestId, continuation, debounce});
    updateStatus();
  }

  function saveNow() {
    if (sourceConflict || hostBaseSource === null) return;
    // A dirty Markdown or Cells buffer already contains the intended text.
    // Saving it must never run it through Designer's serializer.
    if (inFlightWrite || serializeDocument(model) !== modelBaseline) syncNow();
    else vscode.postMessage({type:'saveCurrentDocument'});
  }
  function saveDraftAs() {
    const draft = serializeDocument(model);
    els.sourceSnapshot.value = draft;
    draftSaveInProgress = true;
    updateStatus();
    vscode.postMessage({type:'saveDraftAs',source:draft});
  }

  function fitScaleForViewport() {
    const rect = els.stageViewport.getBoundingClientRect();
    const availableW = Math.max(200, rect.width - 48);
    const availableH = Math.max(150, rect.height - 48);
    return Math.min(1, availableW / CANVAS_W, availableH / CANVAS_H);
  }

  function updateScale(preserveCenter = false) {
    const viewport = els.stageViewport;
    const oldScale = scale || 1;
    const centerX = (viewport.scrollLeft + viewport.clientWidth / 2) / oldScale;
    const centerY = (viewport.scrollTop + viewport.clientHeight / 2) / oldScale;

    scale = zoomMode === 'fit' ? fitScaleForViewport() : clamp(zoomPercent / 100, .25, 2.5);
    els.slideCanvas.style.transform = `scale(${scale})`;
    const width = CANVAS_W * scale, height = CANVAS_H * scale;
    els.stageSizer.style.width = `${width}px`;
    els.stageSizer.style.height = `${height}px`;

    const innerW = Math.max(0, viewport.clientWidth - 48);
    const innerH = Math.max(0, viewport.clientHeight - 48);
    els.stageSizer.style.marginLeft = `${Math.max(0, (innerW - width) / 2)}px`;
    els.stageSizer.style.marginTop = `${Math.max(0, (innerH - height) / 2)}px`;

    els.zoomLabel.textContent = zoomMode === 'fit' ? `Fit ${Math.round(scale * 100)}%` : `${Math.round(scale * 100)}%`;
    if (preserveCenter && zoomMode === 'manual') {
      requestAnimationFrame(() => {
        viewport.scrollLeft = Math.max(0, centerX * scale - viewport.clientWidth / 2);
        viewport.scrollTop = Math.max(0, centerY * scale - viewport.clientHeight / 2);
      });
    }
  }

  function zoomBy(delta) {
    const current = Math.round(scale * 100);
    zoomMode = 'manual';
    zoomPercent = clamp((zoomMode === 'manual' ? current : zoomPercent) + delta, 25, 250);
    updateScale(true);
    persistUiState();
  }

  function setLeftPaneMode(mode, persist = true) {
    leftPaneMode = mode === 'todos' ? 'todos' : 'slides';
    els.slidesTabContent.classList.toggle('hidden', leftPaneMode !== 'slides');
    els.todosTabContent.classList.toggle('hidden', leftPaneMode !== 'todos');
    els.slidesTabBtn.classList.toggle('active', leftPaneMode === 'slides');
    els.todosTabBtn.classList.toggle('active', leftPaneMode === 'todos');
    els.slidesTabBtn.setAttribute('aria-selected', String(leftPaneMode === 'slides'));
    els.todosTabBtn.setAttribute('aria-selected', String(leftPaneMode === 'todos'));
    if (persist) persistUiState();
  }

  function setRightPaneMode(mode, persist = true, ensureVisible = true) {
    rightPaneMode = ['draw','notes'].includes(mode) ? mode : 'properties';
    els.propertiesTabContent.classList.toggle('hidden', rightPaneMode !== 'properties');
    els.drawTabContent.classList.toggle('hidden', rightPaneMode !== 'draw');
    els.notesTabContent.classList.toggle('hidden', rightPaneMode !== 'notes');
    els.propertiesTabBtn.classList.toggle('active', rightPaneMode === 'properties');
    els.drawTabBtn.classList.toggle('active', rightPaneMode === 'draw');
    els.notesTabBtn.classList.toggle('active', rightPaneMode === 'notes');
    els.propertiesTabBtn.setAttribute('aria-selected', String(rightPaneMode === 'properties'));
    els.drawTabBtn.setAttribute('aria-selected', String(rightPaneMode === 'draw'));
    els.notesTabBtn.setAttribute('aria-selected', String(rightPaneMode === 'notes'));
    if (document.activeElement !== els.speakerNotesInput) els.speakerNotesInput.value = currentSlide()?.notes || '';
    if (ensureVisible && !rightPaneVisible) {
      rightPaneVisible = true;
      updatePaneVisibility(true);
    }
    if (persist) persistUiState();
  }

  function setDrawTool(tool) {
    const allowed = ['rectangle','roundrect','ellipse','line','arrow'];
    if (!allowed.includes(tool)) return;
    drawTool = drawTool === tool ? null : tool;
    setRightPaneMode('draw');
    updateDrawToolUi();
  }

  function clearDrawTool() {
    drawTool = null;
    updateDrawToolUi();
  }

  function updateDrawToolUi() {
    els.slideCanvas.classList.toggle('drawing-mode', !!drawTool);
    for (const button of [els.drawRectBtn,els.drawRoundRectBtn,els.drawEllipseBtn,els.drawLineBtn,els.addArrowBtn]) {
      button.classList.toggle('active', !!drawTool && button.dataset.drawTool === drawTool);
    }
    const labels = { rectangle:'Rectangle', roundrect:'Rounded rectangle', ellipse:'Ellipse', line:'Line', arrow:'Arrow' };
    els.drawToolStatus.textContent = drawTool ? `${labels[drawTool]} tool active — drag on the slide; Esc cancels.` : 'Select a drawing tool.';
  }

  function canvasPoint(event) {
    const rect = els.slideCanvas.getBoundingClientRect();
    let x = (event.clientX - rect.left) / scale;
    let y = (event.clientY - rect.top) / scale;
    if (els.snapToggle.checked) { x = snap(x); y = snap(y); }
    return { x: clamp(x,0,CANVAS_W), y: clamp(y,0,CANVAS_H) };
  }

  function startDrawing(event, tool) {
    const slide = currentSlide(); if (!slide) return;
    const start = canvasPoint(event);
    let obj;
    if (tool === 'line' || tool === 'arrow') {
      obj = {
        id:`obj-${nextId++}`, type:'arrow', x1:start.x, y1:start.y, x2:start.x, y2:start.y,
        strokeWidth:3, strokeColor:'#333333', strokePalette:'', opacity:100, opacityExplicit:true, startHead:'none', endHead:tool === 'arrow' ? 'arrow' : 'none',
        connectorType:'straight', lineStyle:'solid', startAttach:null, endAttach:null,
        fragment:false, fragmentIndex:null, fragmentEffect:'', content:'', language:'', fontSize:20, fitText:false, extraClasses:[]
      };
    } else {
      obj = {
        id:`obj-${nextId++}`, type:'shape', shapeType:tool,
        x:start.x, y:start.y, w:1, h:1, fillColor:'#ffffff', strokeColor:'#333333', fillPalette:'', strokePalette:'', strokeWidth:2, opacity:100, opacityExplicit:true,
        fragment:false, fragmentIndex:null, fragmentEffect:'', content:'', language:'', fontSize:20, fitText:false, extraClasses:[]
      };
    }
    slide.objects.push(obj); setSingleSelection(obj.id); renderCanvas(); renderProperties();

    const move = (e) => {
      const point = canvasPoint(e);
      if (obj.type === 'arrow') {
        obj.x2 = point.x; obj.y2 = point.y;
      } else {
        let dx = point.x - start.x, dy = point.y - start.y;
        if (e.shiftKey) {
          const size = Math.max(Math.abs(dx), Math.abs(dy));
          dx = Math.sign(dx || 1) * size; dy = Math.sign(dy || 1) * size;
        }
        const ex = clamp(start.x + dx, 0, CANVAS_W), ey = clamp(start.y + dy, 0, CANVAS_H);
        obj.x = Math.min(start.x, ex); obj.y = Math.min(start.y, ey);
        obj.w = Math.max(1, Math.abs(ex - start.x)); obj.h = Math.max(1, Math.abs(ey - start.y));
      }
      renderCanvas(); updateGeometryFields(obj);
    };
    const up = (e) => {
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up);
      if (obj.type === 'arrow' && Math.hypot(obj.x2-obj.x1,obj.y2-obj.y1) < 15) {
        obj.x2 = clamp(obj.x1 + 160, 0, CANVAS_W);
      } else if (obj.type === 'shape' && (obj.w < 15 || obj.h < 15)) {
        obj.w = Math.min(180, CANVAS_W-obj.x); obj.h = Math.min(120, CANVAS_H-obj.y);
      }
      clearDrawTool(); setRightPaneMode('properties');
      renderAll(); syncNow();
    };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up, { once:true });
  }

  function applyPaneWidths() {
    els.layoutRoot.style.setProperty('--sidebar-width', `${leftPaneWidth}px`);
    els.layoutRoot.style.setProperty('--properties-width', `${rightPaneWidth}px`);
    if (els.leftPaneSplitter) els.leftPaneSplitter.setAttribute('aria-valuenow', String(Math.round(leftPaneWidth)));
    if (els.rightPaneSplitter) els.rightPaneSplitter.setAttribute('aria-valuenow', String(Math.round(rightPaneWidth)));
  }
  function clampPaneWidth(side, proposed) {
    const available = els.layoutRoot.clientWidth;
    const other = side === 'left' ? (rightPaneVisible ? rightPaneWidth + 6 : 0) : (leftPaneVisible ? leftPaneWidth + 6 : 0);
    const lower = side === 'left' ? 195 : 240;
    const upper = side === 'left' ? Math.max(620, available * 0.58) : 560;
    return clamp(proposed, lower, Math.max(lower,Math.min(upper, available - other - 310)));
  }
  function initPaneSplitters() {
    // Keep persisted widths usable after moving VS Code between monitors or
    // shrinking its window. The workspace must always retain a canvas area.
    const fitPanelsToWindow = () => {
      leftPaneWidth = clampPaneWidth('left', leftPaneWidth);
      rightPaneWidth = clampPaneWidth('right', rightPaneWidth);
      applyPaneWidths();
      requestAnimationFrame(updateThumbnailScales);
    };
    window.addEventListener('resize', fitPanelsToWindow);
    requestAnimationFrame(fitPanelsToWindow);
    for (const [side, handle] of [['left',els.leftPaneSplitter],['right',els.rightPaneSplitter]]) {
      if (!handle) continue;
      const setWidth = width => {
        const value = clampPaneWidth(side,width);
        if (side === 'left') leftPaneWidth = value; else rightPaneWidth = value;
        applyPaneWidths();
        requestAnimationFrame(updateThumbnailScales);
      };
      handle.addEventListener('pointerdown', event => {
        if (event.button !== 0) return;
        event.preventDefault();
        const initialX = event.clientX;
        const initialWidth = side === 'left' ? leftPaneWidth : rightPaneWidth;
        handle.setPointerCapture(event.pointerId);
        handle.classList.add('dragging');
        document.body.classList.add('resizing-panes');
        const onMove = move => setWidth(initialWidth + (side === 'left' ? 1 : -1) * (move.clientX - initialX));
        const onStop = () => {
          handle.removeEventListener('pointermove',onMove);
          handle.removeEventListener('pointerup',onStop);
          handle.removeEventListener('pointercancel',onStop);
          handle.classList.remove('dragging');
          document.body.classList.remove('resizing-panes');
          persistUiState();
        };
        handle.addEventListener('pointermove',onMove);
        handle.addEventListener('pointerup',onStop);
        handle.addEventListener('pointercancel',onStop);
      });
      handle.addEventListener('keydown',event => {
        if (!['ArrowLeft','ArrowRight','Home'].includes(event.key)) return;
        event.preventDefault();
        if (event.key === 'Home') setWidth(side === 'left' ? 250 : 320);
        else setWidth((side === 'left' ? leftPaneWidth : rightPaneWidth) + (event.key === 'ArrowRight' ? 1 : -1) * (event.shiftKey ? 40 : 15) * (side === 'left' ? 1 : -1));
        persistUiState();
      });
      handle.addEventListener('dblclick',() => {setWidth(side === 'left' ? 250 : 320);persistUiState();});
    }
  }
  function updateGridClass() { els.slideCanvas.classList.toggle('draft-grid', els.gridToggle.checked); }
  function updatePaneVisibility(reflow = true) {
    els.layoutRoot.classList.toggle('hide-left-pane', !leftPaneVisible);
    els.layoutRoot.classList.toggle('hide-right-pane', !rightPaneVisible);
    els.leftPaneToggle.classList.toggle('active', leftPaneVisible);
    els.rightPaneToggle.classList.toggle('active', rightPaneVisible);
    els.leftPaneToggle.setAttribute('aria-pressed', String(leftPaneVisible));
    els.rightPaneToggle.setAttribute('aria-pressed', String(rightPaneVisible));
    els.leftPaneToggle.title = leftPaneVisible ? 'Hide slide navigator' : 'Show slide navigator';
    els.rightPaneToggle.title = rightPaneVisible ? 'Hide properties pane' : 'Show properties pane';
    if (reflow) requestAnimationFrame(() => updateScale(true));
  }
  function persistUiState() {
    vscode.setState({
      ...(vscode.getState() || {}),
      grid: els.gridToggle.checked,
      snap: els.snapToggle.checked,
      zoomMode,
      zoomPercent: Math.round(scale * 100),
      leftPaneVisible,
      rightPaneVisible,
      leftPaneWidth,
      rightPaneWidth,
      rightPaneMode,
      leftPaneMode,
      contentEditorOpen
    });
  }
  function snap(v) { return Math.round(v / SNAP) * SNAP; }
  function clamp(v,min,max) { return Math.max(min, Math.min(max,v)); }
  function numberOr(v,f) { if (v == null || (typeof v === 'string' && v.trim() === '')) return f; const n=Number(v); return Number.isFinite(n)?n:f; }

  function renderFlowMarkdown(markdown) {
    const lines = String(markdown || '').replace(/\r\n/g, '\n').split('\n');
    return renderFlowRange(lines, 0, lines.length);
  }

  function renderFlowRange(lines, start, end) {
    const out = [];
    let i = start;
    while (i < end) {
      const line = lines[i] || '';
      const divOpen = parseFlowDivOpen(line);
      if (divOpen) {
        const close = findMatchingFlowDivClose(lines, i, end);
        if (close > i) {
          out.push(renderFlowDiv(divOpen.attrs, lines.slice(i + 1, close)));
          i = close + 1;
          continue;
        }
      }
      if (/^\s*```/.test(line)) {
        const rendered = renderFlowCodeFence(lines, i, end);
        out.push(rendered.html); i = rendered.nextIndex; continue;
      }
      if (line.trim() === '$$') {
        let close = i + 1; for (; close < end && lines[close].trim() !== '$$'; close++);
        out.push(`<div class="flow-equation">$$${escapeHtml(lines.slice(i + 1, close).join('\n'))}$$</div>`);
        i = Math.min(close + 1, end); continue;
      }
      const chunkStart = i;
      while (i < end && !parseFlowDivOpen(lines[i] || '') && !/^\s*```/.test(lines[i] || '') && (lines[i] || '').trim() !== '$$') i++;
      out.push(renderMarkdownLite(lines.slice(chunkStart, i).join('\n')));
    }
    return out.join('');
  }

  function parseFlowDivOpen(line) {
    const match = String(line || '').match(/^\s*(:{3,})\s*\{([^}]*)\}\s*$/);
    return match ? { fence: match[1], attrs: match[2] } : null;
  }

  function isFlowDivClose(line) { return /^\s*:{3,}\s*$/.test(String(line || '')); }

  function findMatchingFlowDivClose(lines, openIndex, end) {
    let depth = 1;
    let codeFence = false;
    for (let i = openIndex + 1; i < end; i++) {
      const line = lines[i] || '';
      if (/^\s*```/.test(line)) { codeFence = !codeFence; continue; }
      if (codeFence) continue;
      if (parseFlowDivOpen(line)) depth++;
      else if (isFlowDivClose(line)) {
        depth--;
        if (depth === 0) return i;
      }
    }
    return -1;
  }

  function flowClasses(attrs) { return classNamesFromAttrs(attrs); }

  function renderFlowDiv(attrs, innerLines) {
    const classes = flowClasses(attrs);
    const mathLabel = (attrs.match(/(?:^|\s)#([a-z0-9-]+)/) || [])[1] || '';
    const mathKind = typeof mathKindFromLabel === 'function' ? mathKindFromLabel(mathLabel, classes) : '';
    if (mathKind) {
      const lines = [...innerLines];
      let title = attrValue(attrs,'name') || '';
      const first = lines.findIndex(l => l.trim());
      if (first >= 0 && /^##\s+/.test(lines[first])) {
        title = lines[first].replace(/^##\s+/,'').trim(); lines.splice(first,1);
      }
      const info = MATH_BLOCK_TYPES[mathKind];
      return `<div class="flow-mathblock"><div class="flow-math-heading">${escapeHtml(info.label)}${title ? ' · '+inlineMarkdown(title) : ''}</div>${renderFlowRange(lines,0,lines.length)}</div>`;
    }
    if (classes.includes('columns')) return `<div class="md-columns">${renderFlowRange(innerLines, 0, innerLines.length)}</div>`;
    if (classes.includes('column')) {
      const width = attrValue(attrs, 'width') || '';
      return `<div class="md-column" style="flex-basis:${escapeAttr(normalizeWidth(width))}">${renderFlowRange(innerLines, 0, innerLines.length)}</div>`;
    }
    const calloutType = ['note','tip','warning','important','caution'].find(kind => classes.includes(`callout-${kind}`));
    if (calloutType) return renderFlowCallout(attrs, innerLines, calloutType);
    if (classes.includes('fragment')) {
      const effect = FRAGMENT_EFFECTS.find(effect => classes.includes(effect));
      return `<div class="flow-div flow-fragment fragment${effect ? ' ' + escapeAttr(effect) : ''}">${renderFlowRange(innerLines, 0, innerLines.length)}</div>`;
    }
    const safeClasses = classes.map(escapeAttr).join(' ');
    return `<div class="flow-div${safeClasses ? ' ' + safeClasses : ''}">${renderFlowRange(innerLines, 0, innerLines.length)}</div>`;
  }

  function renderFlowCallout(attrs, innerLines, type) {
    let lines = [...innerLines];
    let title = attrValue(attrs, 'title') || '';
    if (!title) {
      const first = lines.findIndex(line => line.trim());
      if (first >= 0) {
        const heading = lines[first].match(/^\s*##+\s+(.+)$/);
        if (heading) { title = heading[1].trim(); lines.splice(first, 1); }
      }
    }
    if (!title) title = ({note:'Note',tip:'Tip',warning:'Warning',important:'Important',caution:'Caution'})[type] || 'Note';
    const icon = String(attrValue(attrs, 'icon') || '').toLowerCase() !== 'false';
    return `<div class="flow-callout callout-${escapeAttr(type)}"><div class="flow-callout-header">${icon ? `<span>${escapeHtml(calloutIcon(type))}</span>` : ''}<span>${inlineMarkdown(title)}</span></div><div class="flow-callout-body">${renderFlowRange(lines, 0, lines.length)}</div></div>`;
  }

  function renderFlowCodeFence(lines, start, end) {
    const spec = String(lines[start] || '').replace(/^\s*```/, '').trim();
    const executable = /^\{[^}]+\}/.test(spec);
    const lang = executable ? (spec.match(/^\{\s*([A-Za-z0-9_+-]+)/)?.[1] || '') : spec.split(/\s+/)[0];
    let close = start + 1; for (; close < end && !/^\s*```\s*$/.test(lines[close] || ''); close++);
    const code = lines.slice(start + 1, close).join('\n');
    if (executable && String(lang).toLowerCase() === 'mermaid') {
      return { html: renderMermaidBlock(code), nextIndex: Math.min(close + 1, end) };
    }
    if (executable && String(lang).toLowerCase() === 'dot') {
      return { html: renderDotBlock(code), nextIndex: Math.min(close + 1, end) };
    }
    const badge = executable ? `<span class="execution-badge">Quarto executable · ${escapeHtml(lang || 'code')}</span>` : '';
    return {
      html: `<pre class="flow-code qsd-highlighted-code${executable ? ' executable-code' : ''}"><code>${highlightCode(code, lang)}</code>${badge}${lang && !executable ? `<span class="code-lang">${escapeHtml(lang)}</span>` : ''}</pre>`,
      nextIndex: Math.min(close + 1, end)
    };
  }

  function dotPreviewKey(sourceText) {
    let hash = 2166136261;
    for (const ch of String(sourceText || '')) { hash ^= ch.charCodeAt(0); hash = Math.imul(hash, 16777619); }
    return `dot-${(hash >>> 0).toString(16)}`;
  }

  // Offline Mermaid flowchart preview. Translates common flowchart nodes and arrows
  // to Graphviz; other Mermaid diagram families remain editable source blocks.
  function mermaidFlowchartToDot(source) {
    const lines = String(source || '').split(/\r?\n/).map(x=>x.trim()).filter(x=>x && !x.startsWith('%%'));
    if (!/^(?:flowchart|graph)\s+(?:TB|TD|BT|LR|RL)\b/i.test(lines[0] || '')) return null;
    const direction = /\b(LR|RL)\b/i.test(lines[0]) ? 'LR' : 'TB';
    const nodes = new Map(), edges = [];
    const decode = value => String(value || '').replace(/^['"]|['"]$/g,'').replace(/<br\s*\/?\s*>/gi,'\n');
    function parseNode(chunk) {
      const m = chunk.trim().match(/^([A-Za-z_][\w-]*)(?:\[([^\]]*)\]|\(([^)]*)\)|\{([^}]*)\})?/);
      if (!m) return null;
      const id=m[1], label=decode(m[2] ?? m[3] ?? m[4] ?? id);
      nodes.set(id,{label,shape:m[4] !== undefined?'diamond':m[3] !== undefined?'ellipse':'box'});
      return id;
    }
    for (const line of lines.slice(1)) {
      if (/^(?:subgraph|end|style|classDef|class|click|linkStyle|direction)\b/.test(line)) continue;
      const parts=line.split(/\s*(-->|---|-.->|==>)\s*/);
      if(parts.length===1){parseNode(parts[0]);continue;}
      let previous=parseNode(parts[0]);
      for(let i=1;i+1<parts.length;i+=2){
        let dest=parts[i+1].replace(/^\|[^|]*\|\s*/, '');
        const target=parseNode(dest);
        if(previous && target)edges.push([previous,target,parts[i]]);
        previous=target;
      }
    }
    if (!nodes.size) return null;
    const quote=s=>JSON.stringify(String(s));
    return `digraph Mermaid { rankdir=${direction}; graph [bgcolor="transparent"]; node [style="rounded,filled", fillcolor="#f5f8fd", color="#687eaa", fontname="Arial"]; edge [color="#687eaa"];\n`+
      [...nodes].map(([id,n])=>`${quote(id)} [label=${quote(n.label)}, shape=${n.shape}];`).join('\n')+'\n'+
      edges.map(([a,b,type])=>`${quote(a)} -> ${quote(b)} [style=${type==='-.->'?'dashed':'solid'}, arrowhead=${type==='---'?'none':'normal'}];`).join('\n')+'\n}';
  }

  function renderMermaidBlock(sourceText) {
    const dot=mermaidFlowchartToDot(sourceText);
    if(dot) return renderDotBlock(dot);
    return `<pre class="code-preview qsd-highlighted-code"><code>${highlightCode(sourceText,'mermaid')}</code><span class="code-lang">Mermaid: preview supports flowcharts; other diagrams render in Quarto</span></pre>`;
  }

  function renderDotBlock(sourceText) {
    const key = dotPreviewKey(sourceText);
    dotSourceByKey.set(key, sourceText);
    const state = dotPreviewState.get(key);
    if (state?.svgBase64) return `<div class="dot-preview" data-dot-key="${escapeAttr(key)}"><img src="data:image/svg+xml;base64,${escapeAttr(state.svgBase64)}" alt="Graphviz DOT preview"></div>`;
    if (state?.error) return `<div class="dot-preview" data-dot-key="${escapeAttr(key)}"><div class="dot-preview-status dot-preview-error">DOT preview unavailable<br><small>${escapeHtml(state.error)}</small></div></div>`;
    return `<div class="dot-preview" data-dot-key="${escapeAttr(key)}"><div class="dot-preview-status">Rendering Graphviz / DOT preview…</div></div>`;
  }

  function requestDotPreviews(root) {
    if (!root) return;
    for (const node of root.querySelectorAll('.dot-preview[data-dot-key]')) {
      const key = node.dataset.dotKey;
      if (!key || dotPreviewState.has(key) || node.dataset.requested === 'true') continue;
      const sourceText = dotSourceByKey.get(key);
      if (!sourceText) continue;
      node.dataset.requested = 'true';
      dotPreviewState.set(key, { pending: true });
      vscode.postMessage({ type: 'renderDotPreview', key, source: sourceText });
    }
  }

  function applyDotPreviewResult(key) {
    for (const node of document.querySelectorAll(`.dot-preview[data-dot-key="${CSS.escape(key)}"]`)) {
      const state = dotPreviewState.get(key);
      if (state?.svgBase64) node.innerHTML = `<img src="data:image/svg+xml;base64,${escapeAttr(state.svgBase64)}" alt="Graphviz DOT preview">`;
      else if (state?.error) node.innerHTML = `<div class="dot-preview-status dot-preview-error">DOT preview unavailable<br><small>${escapeHtml(state.error)}</small></div>`;
    }
  }

  function normalizeWidth(w) {
    if (!w) return '50%';
    if (/^\d+(?:\.\d+)?%$/.test(w)) return w;
    const n = Number(w); return Number.isFinite(n) ? `${n * 100}%` : '50%';
  }

  function markdownIndentWidth(prefix) {
    let width = 0;
    for (const ch of String(prefix || '')) width += ch === '\t' ? 4 : 1;
    return width;
  }

  function parseMarkdownListItem(raw) {
    const match = String(raw || '').match(/^([ \t]*)([-*]|\d+[.)])\s+(.+)$/);
    if (!match) return null;
    return {
      indent: markdownIndentWidth(match[1]),
      type: /^\d/.test(match[2]) ? 'ol' : 'ul',
      content: match[3]
    };
  }

  function renderMarkdownList(lines, startIndex) {
    const first = parseMarkdownListItem(lines[startIndex]);
    if (!first) return { html: '', nextIndex: startIndex };

    const baseIndent = first.indent;
    const listType = first.type;
    let html = `<${listType}>`;
    let i = startIndex;
    let liOpen = false;

    while (i < lines.length) {
      const item = parseMarkdownListItem(lines[i]);
      if (!item || item.indent < baseIndent) break;

      // A different marker type at the same indentation starts a new sibling list.
      if (item.indent === baseIndent && item.type !== listType) break;

      if (item.indent > baseIndent) {
        // Nested lists belong to the preceding list item. If malformed Markdown
        // begins with indentation, fall back to a new item rather than emitting
        // invalid HTML.
        if (!liOpen) {
          html += `<li>${inlineMarkdown(item.content)}`;
          liOpen = true;
          i += 1;
          continue;
        }
        const nested = renderMarkdownList(lines, i);
        html += nested.html;
        i = nested.nextIndex;
        continue;
      }

      if (liOpen) html += '</li>';
      html += `<li>${inlineMarkdown(item.content)}`;
      liOpen = true;
      i += 1;

      // Consume one or more nested lists underneath this item. This handles
      // bullet/numbered mixtures and arbitrary indentation depths.
      while (i < lines.length) {
        const nestedItem = parseMarkdownListItem(lines[i]);
        if (!nestedItem || nestedItem.indent <= baseIndent) break;
        const nested = renderMarkdownList(lines, i);
        html += nested.html;
        i = nested.nextIndex;
      }
    }

    if (liOpen) html += '</li>';
    html += `</${listType}>`;
    return { html, nextIndex: i };
  }

  function renderMarkdownLite(markdown) {
    const lines = String(markdown || '').replace(/\r\n/g, '\n').split('\n');
    const out = [];
    for (let i = 0; i < lines.length;) {
      const line = lines[i].trimEnd();
      if (/^```/.test(line)) {
        const spec = line.replace(/^```/, '').trim();
        const executable = /^\{[^}]+\}/.test(spec);
        const lang = executable ? (spec.match(/^\{\s*([A-Za-z0-9_+-]+)/)?.[1] || '') : spec.split(/\s+/)[0];
        let end = i + 1; for (; end < lines.length && !/^```\s*$/.test(lines[end]); end++);
        const code = lines.slice(i + 1, end).join('\n');
        out.push(`<pre class="flow-code qsd-highlighted-code${executable ? ' executable-code' : ''}"><code>${highlightCode(code, lang)}</code>${executable ? `<span class="execution-badge">Quarto executable · ${escapeHtml(lang || 'code')}</span>` : (lang ? `<span class="code-lang">${escapeHtml(lang)}</span>` : '')}</pre>`);
        i = Math.min(end + 1, lines.length); continue;
      }
      if (line.trim() === '$$') {
        let end = i + 1; for (; end < lines.length && lines[end].trim() !== '$$'; end++);
        out.push(`<div class="flow-equation">$$${escapeHtml(lines.slice(i + 1, end).join('\n'))}$$</div>`);
        i = Math.min(end + 1, lines.length); continue;
      }
      const cardHeading = line.match(/^\[(.+?)\]\{\.card-heading\}\s*$/);
      if (cardHeading) { out.push(`<span class="card-heading">${inlineMarkdown(cardHeading[1])}</span>`); i += 1; continue; }
      const h3 = line.match(/^###\s+(.+)$/);
      if (h3) { out.push(`<h3>${inlineMarkdown(h3[1])}</h3>`); i += 1; continue; }

      if (isMarkdownTableStart(lines, i)) {
        const rendered = renderMarkdownTableAt(lines, i);
        out.push(rendered.html);
        i = rendered.nextIndex;
        continue;
      }

      if (parseMarkdownListItem(line)) {
        const rendered = renderMarkdownList(lines, i);
        out.push(rendered.html);
        i = rendered.nextIndex;
        continue;
      }

      if (/^<br\s*\/?\s*>$/i.test(line.trim())) { out.push('<br>'); i += 1; continue; }
      if (!line.trim()) { i += 1; continue; }
      if (/^!\[[^\]]*\]\([^)]+\)/.test(line)) {
        const m=line.match(/^!\[([^\]]*)\]\(([^)]+)\)/); const src=resolveResource(m[2]);
        out.push(`<img class="flow-image" src="${escapeAttr(src)}" alt="${escapeAttr(m[1])}">`); i += 1; continue;
      }
      out.push(`<p>${inlineMarkdown(line)}</p>`);
      i += 1;
    }
    return out.join('');
  }

  function splitMarkdownTableRow(line) {
    let value = String(line || '').trim();
    if (value.startsWith('|')) value = value.slice(1);
    if (value.endsWith('|')) value = value.slice(0, -1);
    return value.split(/(?<!\\)\|/).map(cell => cell.trim().replace(/\\\|/g, '|'));
  }

  function isMarkdownTableStart(lines, index) {
    if (index + 1 >= lines.length || !String(lines[index]).includes('|')) return false;
    const separator = splitMarkdownTableRow(lines[index + 1]);
    return separator.length >= 2 && separator.every(cell => /^:?-{3,}:?$/.test(cell));
  }

  function renderMarkdownTableAt(lines, start) {
    const headings = splitMarkdownTableRow(lines[start]);
    const separators = splitMarkdownTableRow(lines[start + 1]);
    const aligns = separators.map(cell => cell.startsWith(':') && cell.endsWith(':') ? 'center' : cell.endsWith(':') ? 'right' : cell.startsWith(':') ? 'left' : '');
    let html = '<div class="qsd-table-wrap"><table class="qsd-markdown-table"><thead><tr>';
    headings.forEach((cell, index) => { html += `<th${aligns[index] ? ` style="text-align:${aligns[index]}"` : ''}>${inlineMarkdown(cell)}</th>`; });
    html += '</tr></thead><tbody>';
    let i = start + 2;
    while (i < lines.length && String(lines[i]).trim() && String(lines[i]).includes('|')) {
      const cells = splitMarkdownTableRow(lines[i]);
      html += '<tr>';
      for (let index = 0; index < headings.length; index++) html += `<td${aligns[index] ? ` style="text-align:${aligns[index]}"` : ''}>${inlineMarkdown(cells[index] || '')}</td>`;
      html += '</tr>';
      i++;
    }
    html += '</tbody></table></div>';
    return { html, nextIndex: i };
  }

  function renderMarkdownTable(markdown) {
    const lines = String(markdown || '').replace(/\r\n/g, '\n').split('\n');
    return isMarkdownTableStart(lines, 0)
      ? renderMarkdownTableAt(lines, 0).html
      : `<div class="table-placeholder">Use a Markdown pipe table with a header and separator row.</div>${renderMarkdownLite(markdown)}`;
  }

  function citationTokenHtml(rawCitation) {
    const formatted = citationMap[rawCitation];
    if (formatted) return `<span class="qsd-citation" title="${escapeAttr(rawCitation)}">${escapeHtml(formatted)}</span>`;
    return `<span class="qsd-citation unresolved" title="Citation preview pending; Quarto render remains authoritative">${escapeHtml(rawCitation)}</span>`;
  }

  function inlineMarkdown(text) {
    const tokens = [];
    const tokenFor = html => {
      const token = `QSDHTMLTOKEN${tokens.length}X`;
      tokens.push(html);
      return token;
    };
    let raw = String(text);
    // Protect inline TeX from Markdown emphasis/citation substitutions; MathJax
    // will typeset these dollar-delimited spans after the preview HTML is built.
    raw = raw.replace(/(^|[^\\])\$([^$\n]+?)\$/g, (whole, prefix, math) => `${prefix}${tokenFor(`$${escapeHtml(math)}$`)}`);
    raw = raw.replace(/\[([^\]]+)\]\{style="color:\s*(#[0-9a-fA-F]{6})\s*;?"\}/g, (_, inner, color) => tokenFor(`<span style="color:${escapeAttr(color)}">${inlineMarkdown(inner)}</span>`));
    raw = raw.replace(/\[([^\]]+)\]\{\.(qsd-color-[A-Za-z0-9_-]+)\}/g, (_, inner, cls) => tokenFor(`<span class="${escapeAttr(cls)}">${inlineMarkdown(inner)}</span>`));
    raw = raw.replace(/\[[^\]\n]*@[A-Za-z0-9_:.#$%&+?<>~/-]+[^\]\n]*\]/g, citation => tokenFor(citationTokenHtml(citation)));
    raw = raw.replace(/(^|[^A-Za-z0-9_])(@[A-Za-z0-9_:.#$%&+?<>~/-]+)/g, (whole, prefix, citation) => { const suffix=citation.match(/[.,;:!?]+$/)?.[0] || ''; return `${prefix}${tokenFor(citationTokenHtml(citation.slice(0,citation.length-suffix.length)))}${suffix}`; });
    let out = escapeHtml(raw);
    out = out.replace(/`([^`]+)`/g, '<code>$1</code>');
    out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    out = out.replace(/\*([^*]+)\*/g, '<em>$1</em>');
    for (let index = tokens.length - 1; index >= 0; index--) out = out.replace(`QSDHTMLTOKEN${index}X`, tokens[index]);
    return out;
  }

  function normalizedCodeLanguage(language) {
    return String(language || '').trim().replace(/^\{\s*/, '').replace(/[}\s].*$/, '').toLowerCase();
  }

  function highlightCode(code, language) {
    const lang = normalizedCodeLanguage(language);
    const keywordSets = {
      python: new Set('and as assert async await break class continue def del elif else except False finally for from global if import in is lambda None nonlocal not or pass raise return True try while with yield match case'.split(' ')),
      py: new Set('and as assert async await break class continue def del elif else except False finally for from global if import in is lambda None nonlocal not or pass raise return True try while with yield match case'.split(' ')),
      javascript: new Set('async await break case catch class const continue debugger default delete do else export extends false finally for function if import in instanceof let new null of return static super switch this throw true try typeof undefined var void while with yield'.split(' ')),
      js: new Set('async await break case catch class const continue debugger default delete do else export extends false finally for function if import in instanceof let new null of return static super switch this throw true try typeof undefined var void while with yield'.split(' ')),
      typescript: new Set('abstract any as async await boolean break case catch class const constructor continue declare default delete do else enum export extends false finally for from function get if implements import in infer instanceof interface keyof let namespace never new null number object of private protected public readonly return set static string super switch symbol this throw true try type typeof undefined unknown var void while with yield'.split(' ')),
      ts: new Set('abstract any as async await boolean break case catch class const constructor continue declare default delete do else enum export extends false finally for from function get if implements import in infer instanceof interface keyof let namespace never new null number object of private protected public readonly return set static string super switch symbol this throw true try type typeof undefined unknown var void while with yield'.split(' ')),
      bash: new Set('case do done elif else esac fi for function if in select then time until while'.split(' ')),
      sh: new Set('case do done elif else esac fi for function if in select then time until while'.split(' ')),
      yaml: new Set('true false null yes no on off'.split(' ')),
      yml: new Set('true false null yes no on off'.split(' ')),
      json: new Set('true false null'.split(' ')),
      c: new Set('auto break case char const continue default do double else enum extern float for goto if inline int long register restrict return short signed sizeof static struct switch typedef union unsigned void volatile while'.split(' ')),
      cpp: new Set('alignas alignof auto bool break case catch char class const constexpr continue default delete do double else enum explicit export extern false float for friend if inline int long namespace new nullptr operator private protected public register reinterpret_cast return short signed sizeof static struct switch template this throw true try typedef typename union unsigned using virtual void volatile while'.split(' ')),
      java: new Set('abstract assert boolean break byte case catch char class const continue default do double else enum extends final finally float for goto if implements import instanceof int interface long native new null package private protected public return short static strictfp super switch synchronized this throw throws transient true try void volatile while'.split(' '))
    };
    const keywords = keywordSets[lang] || new Set();
    const supportsHashComment = ['python','py','yaml','yml','bash','sh'].includes(lang);
    const supportsSlashComment = ['javascript','js','typescript','ts','c','cpp','java'].includes(lang);
    const tokenRe = /("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`)|(\/\*[\s\S]*?\*\/|\/\/[^\n]*|#[^\n]*)|(\b\d+(?:\.\d+)?\b)|([A-Za-z_$][A-Za-z0-9_$]*)/g;
    let out = '', last = 0, match;
    while ((match = tokenRe.exec(String(code || '')))) {
      out += escapeHtml(String(code || '').slice(last, match.index));
      const [whole, stringToken, commentToken, numberToken, wordToken] = match;
      if (stringToken) out += `<span class="tok-string">${escapeHtml(whole)}</span>`;
      else if (commentToken && ((commentToken.startsWith('#') && supportsHashComment) || (!commentToken.startsWith('#') && supportsSlashComment))) out += `<span class="tok-comment">${escapeHtml(whole)}</span>`;
      else if (numberToken) out += `<span class="tok-number">${escapeHtml(whole)}</span>`;
      else if (wordToken && keywords.has(wordToken)) out += `<span class="tok-keyword">${escapeHtml(whole)}</span>`;
      else if ((lang === 'yaml' || lang === 'yml') && wordToken && /^\s*:/.test(String(code || '').slice(match.index + whole.length))) out += `<span class="tok-property">${escapeHtml(whole)}</span>`;
      else out += escapeHtml(whole);
      last = match.index + whole.length;
    }
    out += escapeHtml(String(code || '').slice(last));
    return out;
  }

  let mathTypesetQueue = Promise.resolve();
  function typesetMath(root) {
    if (!root) return Promise.resolve();
    const run = async () => {
      const mj = window.MathJax;
      if (!mj) return;
      try {
        if (mj.startup?.promise) await mj.startup.promise;
        if (typeof mj.typesetClear === 'function') mj.typesetClear([root]);
        if (typeof mj.typesetPromise === 'function') await mj.typesetPromise([root]);
        else if (typeof mj.typeset === 'function') mj.typeset([root]);
      } catch (err) {
        console.warn('QSD math preview:', err);
      }
    };
    mathTypesetQueue = mathTypesetQueue.then(run, run);
    return mathTypesetQueue;
  }

  function plainText(text) { return String(text).replace(/[`*_#{}:[\]()!$]/g, ' ').replace(/\s+/g, ' ').trim(); }
  function escapeHtml(text) { return String(text).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#039;'); }
  function escapeAttr(text) { return escapeHtml(text); }

  function fitContent(content, preferredSize) {
    const max = Math.max(8, preferredSize || 24); let low=8, high=max, best=low;
    content.style.fontSize = `${max}px`; if (fits(content)) return;
    for (let i=0;i<10;i++) { const mid=(low+high)/2; content.style.fontSize=`${mid}px`; if (fits(content)) {best=mid;low=mid;} else high=mid; }
    content.style.fontSize = `${Math.floor(best*10)/10}px`;
  }
  function fits(el) { return el.scrollHeight <= el.clientHeight + 1 && el.scrollWidth <= el.clientWidth + 1; }
})();
