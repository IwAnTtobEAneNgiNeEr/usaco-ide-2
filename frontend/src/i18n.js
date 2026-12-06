// UI locale is local and instant; problem statements are retained in both
// languages so switching never destroys the imported source.
import { api } from "./api.js?v=2.2";

const STORAGE_KEY = "usaco-ui-language";
const COPY = {
  en: { run: "Run", judge: "Judge", zen: "Focus", problems: "Problems", newProblem: "+ New problem", search: "Search by title / topic…", allSources: "All sources", allStatuses: "All statuses", allDifficulties: "All difficulties", coding: "Code", split: "⊟ Statement + Code", reading: "Statement", editInfo: "Edit info", save: "Save", statement: "Statement", read: "Read", edit: "Edit", sourceStatement: "Keep original statement", followInterface: "Match interface language", imagePdf: "Import image / PDF", pasteImage: "Paste image", clear: "Clear", tests: "Tests", notes: "Notes", coach: "Coach", history: "History", settings: "Settings", translating: "Translating statement…", translateFailed: "Could not translate the statement. The original has been kept.", inputStatement: "Paste a problem statement here (Markdown is supported), or paste a screenshot (Ctrl+V)…" },
  vi: { run: "Chạy", judge: "Chấm", zen: "Tập trung", problems: "Bài tập", newProblem: "+ Bài mới", search: "Tìm theo tên / chủ đề…", allSources: "Tất cả nguồn", allStatuses: "Mọi trạng thái", allDifficulties: "Mọi độ khó", coding: "Code", split: "⊟ Đề + Code", reading: "Đề bài", editInfo: "Sửa thông tin", save: "Lưu", statement: "Đề bài", read: "Đọc", edit: "Sửa", sourceStatement: "Giữ nguyên đề gốc", followInterface: "Theo ngôn ngữ giao diện", imagePdf: "Nhập ảnh / PDF", pasteImage: "Dán ảnh", clear: "Xóa", tests: "Test", notes: "Ghi chú", coach: "Trợ giảng", history: "Lịch sử", settings: "Cài đặt", translating: "Đang dịch đề…", translateFailed: "Không thể dịch đề. Đã giữ nguyên bản gốc.", inputStatement: "Dán đề bài ở đây (hỗ trợ Markdown), hoặc dán ảnh chụp màn hình (Ctrl+V)…" }
};

export const uiText = (key, language = document.documentElement.lang) => COPY[language]?.[key] || COPY.vi[key] || key;
const t = uiText;
const inferLanguage = (text) => /[ăâđêôơưáàảãạắằẳẵặấầẩẫậéèẻẽẹếềểễệíìỉĩịóòỏõọốồổỗộớờởỡợúùủũụứừửữựýỳỷỹỵ]/i.test(text) ? "vi" : "en";

function fencedBlocks(text) {
  const blocks = [];
  let open = null;
  for (const line of text.replace(/\r\n?/g, "\n").split("\n")) {
    let content = line;
    let quoteDepth = 0;
    while (!open || quoteDepth < open.quoteDepth) {
      const quote = /^ {0,3}>[ \t]?/.exec(content);
      if (!quote) break;
      content = content.slice(quote[0].length);
      quoteDepth += 1;
    }
    // List containers may indent their fenced blocks by four or more spaces.
    // Conservatively preserve such blocks even when indentation is ambiguous.
    const fence = /^[ \t]*(`{3,}|~{3,})(.*)$/.exec(content);
    if (!open) {
      if (fence && !(fence[1][0] === "`" && fence[2].includes("`"))) {
        open = { marker: fence[1], quoteDepth, lines: [line] };
      }
    } else {
      if (quoteDepth !== open.quoteDepth) return null;
      open.lines.push(line);
      if (fence && fence[1].startsWith(open.marker) && !fence[2].trim()) {
        blocks.push(open.lines.join("\n"));
        open = null;
      }
    }
  }
  return open ? null : blocks;
}

const CURATED = {
  en: {
    "Ảnh / PDF": "Import image / PDF", "Nhập ảnh / PDF": "Import image / PDF", "Dán ảnh": "Paste image", "Lưu": "Save", "Xóa": "Clear", "Đọc": "Read", "Sửa": "Edit",
    "Khớp ngôn ngữ giao diện": "Match interface language", "Theo ngôn ngữ giao diện": "Match interface language",
    "Giữ nguyên đề gốc": "Keep original statement", "Soi code": "Review code", "Thêm": "More",
    "Lưu mẫu": "Save template", "Khôi phục mặc định": "Restore defaults", "Lưu cài đặt AI": "Save AI settings",
    "Kiểm tra kết nối": "Test connection", "Nhập tệp": "Import file", "Chọn tệp": "Choose file", "Đóng": "Close"
  },
  vi: {
    "Image / PDF": "Nhập ảnh / PDF", "Import image / PDF": "Nhập ảnh / PDF", "Import file": "Nhập tệp", "Paste image": "Dán ảnh", "Save": "Lưu", "Clear": "Xóa",
    "Read": "Đọc", "Edit": "Sửa", "Match interface language": "Theo ngôn ngữ giao diện", "Keep original statement": "Giữ nguyên đề gốc",
    "Review code": "Soi code", "More": "Thêm", "Save template": "Lưu mẫu", "Restore defaults": "Khôi phục mặc định",
    "Save AI settings": "Lưu cài đặt AI", "Test connection": "Kiểm tra kết nối", "Close": "Đóng"
  }
};

const AUTO_I18N_SKIP = "code, pre, textarea, input, script, style, kbd, .cm-editor, .code-stack, .lined, .stmt-sample-pre, [data-i18n-preserve]";

function isDisplayFragment(text) {
  const value = String(text || "").trim();
  if (value.length < 2 || value.length > 260 || !/[A-Za-zÀ-ỹ]/.test(value)) return false;
  // Raw program identifiers and values are not UI copy.
  if (/^[\w+./:@#=-]+$/u.test(value)) return false;
  return true;
}

function applyStatic(language) {
  document.documentElement.lang = language;
  document.documentElement.dataset.uiLanguage = language;
  document.querySelectorAll("[data-i18n]").forEach((node) => { node.textContent = t(node.dataset.i18n, language); });
  document.querySelectorAll("[data-i18n-placeholder]").forEach((node) => { node.placeholder = t(node.dataset.i18nPlaceholder, language); });
}

export function initLanguage(app) {
  let language = "vi";
  try { language = localStorage.getItem(STORAGE_KEY) === "en" ? "en" : "vi"; } catch { /* private mode */ }
  app.state.uiLanguage = language;
  app.state.statementLanguageMode = "follow";
  app.state.statementVariants = { canonical: "", en: "", vi: "", sourceLanguage: "en" };
  app.t = (key) => t(key, app.state.uiLanguage);

  // Store each node's renderer-owned source string separately. Never replace
  // a source in-place: this makes English → Vietnamese exact even after many
  // DOM re-renders, and keeps the translation layer reversible.
  const sources = new WeakMap();
  const uiCache = new Map();
  let scanTimer = null;
  let translating = false;
  let translationUnavailable = false;
  let translationFailures = 0;
  let translationEpoch = 0;
  let translationAbort = null;
  let autoTranslationEnabled = language === "en";

  const collectFragments = () => {
    const target = app.state.uiLanguage;
    const nodesByText = new Map();
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      const parent = node.parentElement;
      if (!parent || parent.closest(AUTO_I18N_SKIP)) continue;
      const previous = sources.get(node);
      // A renderer may reuse a text node with fresh content. Retain our own
      // last output separately so that new source is not mistaken for it.
      const source = previous && node.nodeValue === previous.rendered ? previous.source : node.nodeValue;
      const entry = { source, rendered: node.nodeValue };
      sources.set(node, entry);
      const text = String(source || "").trim();
      if (!isDisplayFragment(text)) continue;
      const display = value => {
        const next = source.replace(text, value);
        entry.rendered = next;
        if (node.nodeValue !== next) node.nodeValue = next;
      };
      const curated = CURATED[target][text];
      if (curated) {
        display(curated);
        continue;
      }
      // Already-local text is left intact. This keeps the Vietnamese default
      // fast while still catching any English fragment a renderer introduces.
      if (inferLanguage(text) === target) { display(text); continue; }
      const cacheKey = `${target}\u0000${text}`;
      if (uiCache.has(cacheKey)) {
        const translated = uiCache.get(cacheKey);
        if (translated) display(translated);
        continue;
      }
      const list = nodesByText.get(text) || [];
      list.push(node);
      nodesByText.set(text, list);
    }
    return nodesByText;
  };

  const translateVisibleUi = async () => {
    if (translating || translationUnavailable) return;
    const targetLanguage = app.state.uiLanguage;
    const nodesByText = collectFragments();
    if (app.state.aiSettings?.hasKey !== true) return;
    const fragments = [...nodesByText.keys()].slice(0, 60);
    if (!fragments.length) return;
    const epoch = translationEpoch;
    let retryDelay = 180;
    translating = true;
    translationAbort = new AbortController();
    try {
      const { translations } = await api.aiTranslateUi({ fragments, targetLanguage }, { signal: translationAbort.signal });
      // A response for the previous locale must never overwrite a newer choice.
      if (epoch !== translationEpoch || targetLanguage !== app.state.uiLanguage) return;
      if (!Array.isArray(translations) || !fragments.some((_, index) => typeof translations[index] === "string" && translations[index].trim())) throw new Error("Empty or invalid UI translation response");
      translationFailures = 0;
      fragments.forEach((source, index) => {
        const translated = String(translations[index] || "").trim();
        if (!translated) return;
        uiCache.set(`${targetLanguage}\u0000${source}`, translated);
        for (const node of nodesByText.get(source) || []) {
          const entry = sources.get(node);
          if (node.isConnected && entry && node.nodeValue === entry.rendered) {
            const next = entry.source.replace(source, translated);
            entry.rendered = next;
            if (node.nodeValue !== next) node.nodeValue = next;
          }
        }
      });
    } catch (error) {
      if (epoch !== translationEpoch) return;
      if (error?.data?.code === "NO_KEY") translationUnavailable = true;
      else if (error?.aborted) {
        translationUnavailable = true;
        app.toast?.(error.message || "Đã hủy dịch giao diện.", "err");
      }
      else {
        translationFailures += 1;
        translationUnavailable = translationFailures >= 3;
        retryDelay = Math.min(500 * 2 ** (translationFailures - 1), 2000);
        if (translationUnavailable) app.toast?.("Đã tạm dừng dịch giao diện; lưu lại cài đặt AI để thử lại.", "err");
      }
    } finally {
      translating = false;
      translationAbort = null;
      // Work through the next short batch without flooding the provider.
      queueVisibleUiTranslation(retryDelay);
    }
  };

  const queueVisibleUiTranslation = (delay = 180) => {
    // MutationObserver passes mutation records, not a delay.
    if (typeof delay !== "number") delay = 180;
    if (!autoTranslationEnabled || translationUnavailable || translating || scanTimer !== null) return;
    // Debounce local and provider-backed scans alike. A local-only pass still
    // applies curated strings without making an automatic network request.
    scanTimer = setTimeout(() => { scanTimer = null; translateVisibleUi(); }, delay);
  };
  const observer = new MutationObserver(queueVisibleUiTranslation);
  observer.observe(document.body, { subtree: true, childList: true, characterData: true });
  const resetUiTranslation = () => {
    translationEpoch += 1;
    translationAbort?.abort();
    clearTimeout(scanTimer);
    scanTimer = null;
    translationFailures = 0;
    translationUnavailable = false;
    autoTranslationEnabled = true;
  };
  app.refreshUiTranslations = () => {
    resetUiTranslation();
    queueVisibleUiTranslation();
  };

  applyStatic(language);

  app.setUiLanguage = async (next) => {
    app.state.uiLanguage = next === "en" ? "en" : "vi";
    document.querySelectorAll("#set-ui-language").forEach((selector) => { selector.value = app.state.uiLanguage; });
    try { localStorage.setItem(STORAGE_KEY, app.state.uiLanguage); } catch { /* private mode */ }
    applyStatic(app.state.uiLanguage);
    document.dispatchEvent(new CustomEvent("localechange", { detail: { language: app.state.uiLanguage } }));
    resetUiTranslation();
    queueVisibleUiTranslation();
    if (app.state.currentId) await app.applyStatementLanguage?.();
  };

  app.setStatementVariants = ({ statement, statementEn, statementVi, sourceLanguage, statementRevision }) => {
    app.state.statementVariants = {
      canonical: statement || "",
      revision: statementRevision,
      sourceLanguage: ["en", "vi"].includes(sourceLanguage) ? sourceLanguage : inferLanguage(statement || ""),
      en: statementEn || "",
      vi: statementVi || ""
    };
  };

  const field = app.el.ioStatement;
  const saveVariant = (id, language, value, precondition) => language === "vi"
    ? api.saveStatementVi(id, value, precondition) : api.saveStatementEn(id, value, precondition);
  const isOpen = (id, variants) => id === app.state.currentId && variants === app.state.statementVariants;
  const writes = new Map();
  // Order writes within this tab so a later edit can supersede an in-flight save.
  const queueWrite = (id, write) => {
    const pending = (writes.get(id) || Promise.resolve()).then(write);
    const settled = pending.catch(() => {}).finally(() => {
      if (writes.get(id) === settled) writes.delete(id);
    });
    writes.set(id, settled);
    return pending;
  };
  app.waitForStatementWrites = (id) => writes.get(id);
  app.getSourceStatement = () => app.state.statementVariants.canonical;
  app.isSourceStatementActive = () => app.state.activeStatementLanguage === app.state.statementVariants.sourceLanguage;
  app.hasUnsavedStatement = () => {
    const variants = app.state.statementVariants;
    return field.value !== app.state.savedStatement
      || (app.isSourceStatementActive() && Boolean(variants.replacementLanguage));
  };
  app.getStatementForAnalysis = () => app.isSourceStatementActive() && app.hasUnsavedStatement()
    ? field.value : app.getSourceStatement();

  app.persistActiveStatementVariant = (value = field.value) => {
    const id = app.state.currentId;
    if (!id) return;
    const variants = app.state.statementVariants;
    const active = app.state.activeStatementLanguage || variants.sourceLanguage;
    const replacementLanguage = variants.replacementLanguage;
    const sourceEdit = active === variants.sourceLanguage;
    const variantSource = { source: variants.canonical, expectedStatementRevision: variants.revision };
    return queueWrite(id, async () => {
      const previousSource = variants.sourceLanguage;
      let language = active;
      if (sourceEdit) {
        language = replacementLanguage || (variants.canonical || !value.trim() ? previousSource : inferLanguage(value));
        const other = language === "vi" ? "en" : "vi";
        const sourceChanged = variants.canonical !== value;
        if (sourceChanged || variants.sourceLanguage !== language) {
          const { statementRevision } = await api.saveStatement(id, value, {
            source: variants.canonical, statementSourceLanguage: language, expectedStatementRevision: variants.revision
          });
          variants[other] = "";
          variants.canonical = value;
          variants.revision = statementRevision;
          variants.sourceLanguage = language;
          variants[language] = value;
          if (isOpen(id, variants) && app.state.meta) {
            app.state.meta.statementSourceLanguage = language;
            app.state.meta.statementRevision = statementRevision;
            if (sourceChanged) app.state.meta.analysis = null;
          }
        }
        if (variants.replacementLanguage === replacementLanguage) variants.replacementLanguage = undefined;
      } else if (variants[language] !== value) {
        await saveVariant(id, language, value, { ...variantSource, previousVariant: variants[language] });
        variants[language] = value;
      }
      if (isOpen(id, variants) && app.state.activeStatementLanguage === (sourceEdit ? previousSource : active)) {
        app.state.activeStatementLanguage = language;
        app.state.savedStatement = value;
      }
    });
  };

  let statementRequest = 0;
  app.applyStatementLanguage = async () => {
    const request = ++statementRequest;
    app.state._statementViewVersion = (app.state._statementViewVersion || 0) + 1;
    const id = app.state.currentId;
    if (!id) return;
    const variants = app.state.statementVariants;
    const value = field.value;
    const editVersion = app.state._statementEditVersion || 0;
    const isCurrent = () => request === statementRequest && isOpen(id, variants) && field.value === value
      && (app.state._statementEditVersion || 0) === editVersion;
    const display = (language, text) => {
      app.state.activeStatementLanguage = language;
      field.value = text;
      app.state.savedStatement = field.value;
      app.renderStatement?.();
    };

    try {
      await writes.get(id);
      if (!isCurrent()) return;
      if (app.hasUnsavedStatement()) await app.persistActiveStatementVariant(value);
    } catch (error) {
      if (isCurrent()) app.toast?.(error.message, "err");
      return;
    }
    if (!isCurrent()) return;

    const source = variants.sourceLanguage;
    const original = variants.canonical;
    const expectedStatementRevision = variants.revision;
    const target = app.state.statementLanguageMode === "source" ? source : app.state.uiLanguage;
    if (target === source || !original.trim()) {
      display(source, original);
      return;
    }
    if (variants[target]) {
      display(target, variants[target]);
      return;
    }

    if (app.state.aiSettings?.hasKey !== true) {
      display(source, original);
      return;
    }

    app.el.statementStatus.textContent = t("translating", app.state.uiLanguage);
    try {
      const result = await api.aiTranslateStatement({ statement: original, targetLanguage: target });
      if (!isCurrent()) return;
      const translated = result?.statement;
      const sourceBlocks = fencedBlocks(original);
      if (typeof translated !== "string" || !translated.trim() || !sourceBlocks
        || JSON.stringify(sourceBlocks) !== JSON.stringify(fencedBlocks(translated))) {
        throw new Error(t("translateFailed", app.state.uiLanguage));
      }
      await queueWrite(id, async () => {
        if (!isCurrent() || variants.canonical !== original || variants.revision !== expectedStatementRevision) return;
        await saveVariant(id, target, translated, { source: original, expectedStatementRevision, previousVariant: variants[target] });
        variants[target] = translated;
        if (isCurrent()) display(target, translated);
      });
    } catch (error) {
      if (!isCurrent()) return;
      if (error.status !== 409) display(source, original);
      const message = error.status === 409 ? error.message : t("translateFailed", app.state.uiLanguage);
      app.el.statementStatus.textContent = message;
      app.toast?.(message, "err");
    }
  };

  app.replacesWholeStatement = () => !field.value.trim() || (field.selectionStart === 0 && field.selectionEnd === field.value.length);
  app.handleStatementTextPaste = async (text) => {
    if (!app.replacesWholeStatement()) return false;
    const request = ++statementRequest;
    const id = app.state.currentId;
    const variants = app.state.statementVariants;
    variants.replacementLanguage = inferLanguage(text);
    app.state.activeStatementLanguage = variants.sourceLanguage;
    field.value = text;
    const value = field.value;
    try {
      await app.persistActiveStatementVariant(value);
    } catch (error) {
      if (isOpen(id, variants)) app.toast?.(error.message, "err");
      return true;
    }
    if (request === statementRequest && isOpen(id, variants) && value === field.value) {
      field.dispatchEvent(new Event("input", { bubbles: true }));
      await app.applyStatementLanguage();
    }
    return true;
  };

  const statementMode = document.getElementById("statement-language-mode");
  if (statementMode) statementMode.addEventListener("change", async () => {
    app.state.statementLanguageMode = statementMode.value === "source" ? "source" : "follow";
    await app.applyStatementLanguage();
  });
}
