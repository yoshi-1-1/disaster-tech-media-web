(() => {
  "use strict";

  /**
   * Projects & Links の一元管理定数（メディア専用アカウント用）
   * 有効な http(s) URL が 0 件の間はセクション全体を非表示にします。
   * 追加例（任意で icon: "x" | "article" | "note" | "github" | "globe" | "radar" も指定可）:
   */
  // { label: "X", url: "https://x.com/<media_account>", description: "更新通知" }
  const SITE_LINKS = [];

  /**
   * 記事種別（論文／ニュース／コラム）の表示メタ定義（後方互換のため source_type 原値を保持）
   */
  const SOURCE_TYPE_META = {
    "プレプリント": {
      label: "論文・未査読",
      group: "paper",
      modifier: "is-preprint",
      note: "※未査読プレプリント：実運用前の研究・検証段階です"
    },
    "査読採択": {
      label: "論文・査読済",
      group: "paper",
      modifier: "is-peer-reviewed",
      note: "※査読採択論文：研究結果であり、現場導入には追加検証が必要です"
    },
    "実運用": {
      label: "ニュース・実運用",
      group: "news",
      modifier: "is-operational",
      note: ""
    },
    "案内": {
      label: "ニュース・案内",
      group: "news",
      modifier: "is-notice",
      note: ""
    },
    "コラム": {
      label: "解説・コラム",
      group: "column",
      modifier: "is-column",
      note: ""
    }
  };

  function getSourceTypeMeta(rawType) {
    if (!rawType) {
      return null;
    }
    return SOURCE_TYPE_META[rawType] || {
      label: String(rawType),
      group: "other",
      modifier: "is-default",
      note: ""
    };
  }

  function createSourceTypeBadge(typeMeta, extraClass) {
    const className = extraClass
      ? `badge-source-type ${extraClass} ${typeMeta.modifier}`
      : `badge-source-type ${typeMeta.modifier}`;
    const badge = createEl("span", className, typeMeta.label);
    if (typeMeta.label === "論文・未査読") {
      const a11yText = "論文・未査読（査読前プレプリント・研究段階）";
      badge.setAttribute("title", a11yText);
      badge.setAttribute("aria-label", a11yText);
    }
    return badge;
  }

  const state = {
    articles: [],
    activeCategory: "すべて",
    activeType: "all",
    searchQuery: ""
  };

  const els = {
    heroContent: document.getElementById("hero-content"),
    articlesGrid: document.getElementById("articles-grid"),
    resultsStatus: document.getElementById("results-status"),
    errorBanner: document.getElementById("error-banner"),
    categoryList: document.getElementById("category-list"),
    typeFilterList: document.getElementById("type-filter-list"),
    searchForm: document.getElementById("search-form"),
    searchInput: document.getElementById("search-input"),
    searchClear: document.getElementById("search-clear"),
    resetFilters: document.getElementById("reset-filters"),
    siteLinksSection: document.getElementById("links-section"),
    siteLinksList: document.getElementById("site-links-list"),
    modal: document.getElementById("article-modal"),
    modalBadges: document.getElementById("modal-badges"),
    modalTitle: document.getElementById("modal-title"),
    modalDate: document.getElementById("modal-date"),
    modalSummary: document.getElementById("modal-summary"),
    modalHighlights: document.getElementById("modal-highlights"),
    modalSourceName: document.getElementById("modal-source-name"),
    modalActions: document.getElementById("modal-actions"),
    modalClose: document.getElementById("modal-close")
  };

  /**
   * XSS対策：http(s) URL のみ許可する厳格なスキーム検証
   */
  function getSafeExternalUrl(rawUrl) {
    if (typeof rawUrl !== "string" || rawUrl.trim() === "") {
      return null;
    }
    try {
      const parsed = new URL(rawUrl);
      if (parsed.protocol === "https:" || parsed.protocol === "http:") {
        return parsed.href;
      }
      return null;
    } catch {
      return null;
    }
  }

  /**
   * XSS対策：textContent のみを使って安全に要素を生成するヘルパー
   */
  function createEl(tag, className, text) {
    const el = document.createElement(tag);
    if (className) {
      el.className = className;
    }
    if (text !== undefined && text !== null) {
      el.textContent = String(text);
    }
    return el;
  }

  function clearNode(node) {
    while (node.firstChild) {
      node.removeChild(node.firstChild);
    }
  }

  function getSafeArticlePageUrl(article) {
    if (!article || typeof article.id !== "string") {
      return null;
    }
    const id = article.id.trim();
    if (!/^[a-z0-9][a-z0-9_-]{0,63}$/.test(id)) {
      return null;
    }
    return `./articles/${id}.html`;
  }

  function renderHero(article) {
    clearNode(els.heroContent);
    if (!article) {
      els.heroContent.appendChild(createEl("p", "loading-note", "注目記事が見つかりません。"));
      return;
    }

    const typeMeta = getSourceTypeMeta(article.source_type);

    const metaRow = createEl("div", "hero-meta-row");
    metaRow.appendChild(createEl("span", "hero-eyebrow", "FEATURED"));
    if (typeMeta) {
      metaRow.appendChild(createSourceTypeBadge(typeMeta, "hero-source-type"));
    }
    metaRow.appendChild(createEl("span", "hero-category", article.category || "特集"));
    if (article.date) {
      const timeEl = createEl("time", "hero-date", article.date);
      timeEl.setAttribute("datetime", article.date);
      metaRow.appendChild(timeEl);
    }

    const titleEl = createEl("h1", "hero-title", article.title);
    titleEl.id = "hero-heading";

    const summaryEl = createEl("p", "hero-summary", article.summary);

    const sourceEl = createEl("div", "hero-source");
    sourceEl.appendChild(createEl("span", "", `一次ソース：${article.source_name || "確認中"}`));

    const actions = createEl("div", "hero-actions");
    const readBtn = createEl("button", "btn-hero-primary", "記事の概要を読む");
    readBtn.type = "button";
    readBtn.addEventListener("click", () => openArticleModal(article));
    actions.appendChild(readBtn);

    const articlePageUrl = getSafeArticlePageUrl(article);
    if (articlePageUrl) {
      const pageLink = createEl("a", "btn-hero-secondary", "個別記事ページへ →");
      pageLink.href = articlePageUrl;
      actions.appendChild(pageLink);
    }

    const safeUrl = getSafeExternalUrl(article.source_url);
    if (safeUrl) {
      const extLink = createEl("a", "btn-hero-secondary", "一次ソース（英語公式）を見る");
      extLink.href = safeUrl;
      extLink.target = "_blank";
      extLink.rel = "noopener noreferrer";
      actions.appendChild(extLink);
    }

    els.heroContent.append(metaRow, titleEl, summaryEl);
    if (typeMeta && typeMeta.group === "paper" && typeMeta.note) {
      els.heroContent.appendChild(createEl("p", "hero-paper-note", typeMeta.note));
    }
    els.heroContent.append(sourceEl, actions);
  }

  function createArticleCard(article) {
    const card = createEl("article", "article-card");

    const top = createEl("div", "card-top");
    const metaRow = createEl("div", "card-meta-row");
    const badges = createEl("div", "card-badges");

    const typeMeta = getSourceTypeMeta(article.source_type);
    if (typeMeta) {
      badges.appendChild(createSourceTypeBadge(typeMeta));
    }
    badges.appendChild(createEl("span", "badge-category", article.category || "未分類"));
    if (article.include_jp_context) {
      badges.appendChild(createEl("span", "badge-jp", "日本視点あり"));
    }
    if (article.is_sample) {
      badges.appendChild(createEl("span", "badge-sample", "サンプル"));
    }

    const dateEl = createEl("time", "card-date", article.date || "");
    if (article.date) {
      dateEl.setAttribute("datetime", article.date);
    }

    metaRow.append(badges, dateEl);

    const titleHeading = createEl("h3", "card-title");
    const titleBtn = createEl("button", "card-title-btn", article.title);
    titleBtn.type = "button";
    titleBtn.addEventListener("click", () => openArticleModal(article));
    titleHeading.appendChild(titleBtn);

    const summaryEl = createEl("p", "card-summary", article.summary);

    top.append(metaRow, titleHeading, summaryEl);

    const footer = createEl("div", "card-footer");
    const sourceText = createEl("span", "card-source", `出典：${article.source_name || "確認中"}`);
    sourceText.title = article.source_name || "";

    const footerActions = createEl("div", "card-footer-actions");
    const readBtn = createEl("button", "card-read-btn", "概要");
    readBtn.type = "button";
    readBtn.addEventListener("click", () => openArticleModal(article));
    footerActions.appendChild(readBtn);

    const articlePageUrl = getSafeArticlePageUrl(article);
    if (articlePageUrl) {
      const detailLink = createEl("a", "card-detail-link", "記事ページ →");
      detailLink.href = articlePageUrl;
      footerActions.appendChild(detailLink);
    }

    footer.append(sourceText, footerActions);
    card.append(top, footer);
    return card;
  }

  function getFilteredArticles() {
    const query = state.searchQuery.trim().toLowerCase();
    return state.articles.filter((article) => {
      const categoryMatch =
        state.activeCategory === "すべて" || article.category === state.activeCategory;
      if (!categoryMatch) {
        return false;
      }
      if (state.activeType !== "all") {
        const typeMeta = getSourceTypeMeta(article.source_type);
        if (!typeMeta || typeMeta.group !== state.activeType) {
          return false;
        }
      }
      if (!query) {
        return true;
      }
      const typeMeta = getSourceTypeMeta(article.source_type);
      const searchable = [
        article.title,
        article.summary,
        article.category,
        typeMeta ? typeMeta.label : "",
        article.source_type,
        article.source_name,
        ...(Array.isArray(article.tags) ? article.tags : [])
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      return searchable.includes(query);
    });
  }

  function renderArticles() {
    const filtered = getFilteredArticles();
    clearNode(els.articlesGrid);

    const isFiltered =
      state.activeCategory !== "すべて" ||
      state.activeType !== "all" ||
      state.searchQuery.trim() !== "";
    els.resetFilters.hidden = !isFiltered;

    let paperCount = 0;
    let newsCount = 0;
    let columnCount = 0;
    filtered.forEach((article) => {
      const meta = getSourceTypeMeta(article.source_type);
      if (!meta) {
        return;
      }
      if (meta.group === "paper") {
        paperCount += 1;
      } else if (meta.group === "news") {
        newsCount += 1;
      } else if (meta.group === "column") {
        columnCount += 1;
      }
    });
    const breakdownParts = [`論文${paperCount}件`, `ニュース${newsCount}件`];
    if (columnCount > 0) {
      breakdownParts.push(`解説・コラム${columnCount}件`);
    }
    const breakdownText = filtered.length > 0 ? `（${breakdownParts.join("・")}）` : "";

    if (isFiltered) {
      const parts = [];
      if (state.activeCategory !== "すべて") {
        parts.push(`カテゴリ「${state.activeCategory}」`);
      }
      if (state.activeType !== "all") {
        const typeLabelMap = { paper: "論文のみ", news: "ニュースのみ", column: "解説・コラム" };
        parts.push(typeLabelMap[state.activeType] || state.activeType);
      }
      if (state.searchQuery.trim() !== "") {
        parts.push(`検索「${state.searchQuery.trim()}」`);
      }
      els.resultsStatus.textContent = `${parts.join("・")} の一致結果：${filtered.length}件${breakdownText}`;
    } else {
      els.resultsStatus.textContent = `全 ${filtered.length} 件の記事を表示中${breakdownText}`;
    }

    if (filtered.length === 0) {
      const empty = createEl("div", "empty-state");
      empty.appendChild(
        createEl("p", "", "条件に一致する記事が見つかりませんでした。別のカテゴリやキーワードでお試しください。")
      );
      els.articlesGrid.appendChild(empty);
      return;
    }

    const fragment = document.createDocumentFragment();
    filtered.forEach((article) => {
      fragment.appendChild(createArticleCard(article));
    });
    els.articlesGrid.appendChild(fragment);
  }

  function openArticleModal(article) {
    clearNode(els.modalBadges);
    const typeMeta = getSourceTypeMeta(article.source_type);
    if (typeMeta) {
      els.modalBadges.appendChild(createSourceTypeBadge(typeMeta));
    }
    els.modalBadges.appendChild(createEl("span", "badge-category", article.category || "未分類"));
    if (article.include_jp_context) {
      els.modalBadges.appendChild(createEl("span", "badge-jp", "日本視点あり"));
    }
    if (typeof article.opinion_depth === "number") {
      els.modalBadges.appendChild(createEl("span", "badge-sample", `考察深さ: ${article.opinion_depth}`));
    }
    if (article.is_sample) {
      els.modalBadges.appendChild(createEl("span", "badge-sample", "サンプル"));
    }

    els.modalTitle.textContent = article.title || "";
    els.modalDate.textContent = article.date ? `公開日：${article.date}` : "";
    els.modalSummary.textContent = article.summary || "";

    const existingPaperNote = els.modal.querySelector(".modal-paper-note");
    if (existingPaperNote) {
      existingPaperNote.remove();
    }
    if (typeMeta && typeMeta.group === "paper" && typeMeta.note) {
      const noteEl = createEl("p", "modal-paper-note", typeMeta.note);
      els.modalSummary.insertAdjacentElement("afterend", noteEl);
    }

    clearNode(els.modalHighlights);
    const highlights = Array.isArray(article.highlights) && article.highlights.length > 0
      ? article.highlights
      : ["この記事の要約は準備中です。"];
    highlights.forEach((point) => {
      els.modalHighlights.appendChild(createEl("li", "", point));
    });

    els.modalSourceName.textContent = article.source_name || "確認中";

    clearNode(els.modalActions);
    const articlePageUrl = getSafeArticlePageUrl(article);
    if (articlePageUrl) {
      const pageLink = createEl("a", "btn-ghost", "個別記事ページへ →");
      pageLink.href = articlePageUrl;
      els.modalActions.appendChild(pageLink);
    }
    const safeUrl = getSafeExternalUrl(article.source_url);
    if (safeUrl) {
      const extLink = createEl("a", "btn-primary", "一次ソースを開く");
      extLink.href = safeUrl;
      extLink.target = "_blank";
      extLink.rel = "noopener noreferrer";
      els.modalActions.appendChild(extLink);
    } else {
      els.modalActions.appendChild(createEl("span", "badge-sample", "出典URL未設定（サンプル）"));
    }

    if (typeof els.modal.showModal === "function") {
      els.modal.showModal();
    }
  }

  function updateCategoryButtons() {
    const buttons = els.categoryList.querySelectorAll(".category-btn");
    buttons.forEach((btn) => {
      const active = btn.dataset.category === state.activeCategory;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", String(active));
    });
  }

  function updateTypeButtons() {
    if (!els.typeFilterList) {
      return;
    }
    const buttons = els.typeFilterList.querySelectorAll(".type-filter-btn");
    buttons.forEach((btn) => {
      const active = btn.dataset.type === state.activeType;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", String(active));
    });
  }

  function bindEvents() {
    els.categoryList.addEventListener("click", (event) => {
      const btn = event.target.closest(".category-btn");
      if (!btn) {
        return;
      }
      state.activeCategory = btn.dataset.category || "すべて";
      updateCategoryButtons();
      renderArticles();
    });

    if (els.typeFilterList) {
      els.typeFilterList.addEventListener("click", (event) => {
        const btn = event.target.closest(".type-filter-btn");
        if (!btn) {
          return;
        }
        state.activeType = btn.dataset.type || "all";
        updateTypeButtons();
        renderArticles();
      });
    }

    els.searchForm.addEventListener("submit", (event) => {
      event.preventDefault();
    });

    els.searchInput.addEventListener("input", () => {
      state.searchQuery = els.searchInput.value;
      els.searchClear.hidden = state.searchQuery.length === 0;
      renderArticles();
    });

    els.searchClear.addEventListener("click", () => {
      els.searchInput.value = "";
      state.searchQuery = "";
      els.searchClear.hidden = true;
      els.searchInput.focus();
      renderArticles();
    });

    els.resetFilters.addEventListener("click", () => {
      state.activeCategory = "すべて";
      state.activeType = "all";
      state.searchQuery = "";
      els.searchInput.value = "";
      els.searchClear.hidden = true;
      updateCategoryButtons();
      updateTypeButtons();
      renderArticles();
    });

    els.modalClose.addEventListener("click", () => {
      els.modal.close();
    });

    els.modal.addEventListener("click", (event) => {
      if (event.target === els.modal) {
        els.modal.close();
      }
    });
  }

  /**
   * XSS対策：SVGアイコンも生HTML文字列を注入せず createElementNS で安全に構築
   */
  function createLinkIconSvg(iconName) {
    const svgNs = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(svgNs, "svg");
    svg.setAttribute("class", "site-link-icon");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("fill", "none");
    svg.setAttribute("aria-hidden", "true");

    const addEl = (tag, attrs) => {
      const node = document.createElementNS(svgNs, tag);
      Object.entries(attrs).forEach(([k, v]) => node.setAttribute(k, v));
      svg.appendChild(node);
    };

    switch (iconName) {
      case "x":
        addEl("path", {
          d: "M4 4l16 16M20 4L4 20",
          stroke: "currentColor",
          "stroke-width": "2",
          "stroke-linecap": "round"
        });
        break;
      case "article":
        addEl("rect", {
          x: "4",
          y: "3.5",
          width: "16",
          height: "17",
          rx: "2.5",
          stroke: "currentColor",
          "stroke-width": "1.8"
        });
        addEl("path", {
          d: "M8 9h8M8 13h8M8 17h5",
          stroke: "currentColor",
          "stroke-width": "1.8",
          "stroke-linecap": "round"
        });
        break;
      case "note":
        addEl("path", {
          d: "M5 4.5h14v15H5z",
          stroke: "currentColor",
          "stroke-width": "1.8",
          "stroke-linejoin": "round"
        });
        addEl("path", {
          d: "M9 9.5h6M9 13.5h4",
          stroke: "currentColor",
          "stroke-width": "1.8",
          "stroke-linecap": "round"
        });
        break;
      case "github":
        addEl("path", {
          d: "M9 19c-4.3 1.4-4.3-2.5-6-3m12 6v-3.5c0-1 .1-1.4-.5-2 2.8-.3 5.5-1.4 5.5-6a4.6 4.6 0 0 0-1.3-3.2 4.2 4.2 0 0 0-.1-3.2s-1.1-.3-3.5 1.3a12.3 12.3 0 0 0-6.2 0C6.5 2.8 5.4 3.1 5.4 3.1a4.2 4.2 0 0 0-.1 3.2A4.6 4.6 0 0 0 4 9.5c0 4.6 2.7 5.7 5.5 6-.6.6-.6 1.2-.5 2V22",
          stroke: "currentColor",
          "stroke-width": "1.7",
          "stroke-linecap": "round",
          "stroke-linejoin": "round"
        });
        break;
      case "globe":
        addEl("circle", {
          cx: "12",
          cy: "12",
          r: "8.5",
          stroke: "currentColor",
          "stroke-width": "1.8"
        });
        addEl("path", {
          d: "M3.8 12h16.4M12 3.5c2.4 2.4 3.6 5.2 3.6 8.5s-1.2 6.1-3.6 8.5c-2.4-2.4-3.6-5.2-3.6-8.5S9.6 5.9 12 3.5z",
          stroke: "currentColor",
          "stroke-width": "1.6"
        });
        break;
      case "radar":
      default:
        addEl("circle", {
          cx: "12",
          cy: "12",
          r: "8.5",
          stroke: "currentColor",
          "stroke-width": "1.8"
        });
        addEl("circle", {
          cx: "12",
          cy: "12",
          r: "4.2",
          stroke: "currentColor",
          "stroke-width": "1.6"
        });
        addEl("path", {
          d: "M12 12l5.5-5.5",
          stroke: "currentColor",
          "stroke-width": "1.8",
          "stroke-linecap": "round"
        });
        break;
    }

    return svg;
  }

  function renderSiteLinks() {
    if (!els.siteLinksList) {
      return;
    }
    clearNode(els.siteLinksList);

    const validLinks = SITE_LINKS
      .map((item) => ({
        item,
        safeUrl: item && item.url !== "#" ? getSafeExternalUrl(item.url) : null
      }))
      .filter((entry) => entry.safeUrl !== null && entry.item.label);

    if (els.siteLinksSection) {
      els.siteLinksSection.hidden = validLinks.length === 0;
    }
    if (validLinks.length === 0) {
      return;
    }

    const fragment = document.createDocumentFragment();
    validLinks.forEach(({ item, safeUrl }) => {
      const li = createEl("li");
      const anchor = createEl("a", "site-link-btn");
      anchor.href = safeUrl;
      anchor.target = "_blank";
      anchor.rel = "noopener noreferrer";
      if (typeof item.description === "string" && item.description.trim() !== "") {
        anchor.title = item.description.trim();
        anchor.setAttribute("aria-label", `${item.label}（${item.description.trim()}）`);
      }
      anchor.append(
        createLinkIconSvg(item.icon || "globe"),
        createEl("span", "site-link-label", item.label)
      );
      li.appendChild(anchor);
      fragment.appendChild(li);
    });

    els.siteLinksList.appendChild(fragment);
  }

  function showLoadError(message) {
    els.errorBanner.textContent = message;
    els.errorBanner.hidden = false;
    els.resultsStatus.textContent = "記事データを読み込めませんでした";
    clearNode(els.heroContent);
    els.heroContent.appendChild(
      createEl("p", "loading-note", "記事データ（web/data/articles.json）を読み込めませんでした。ローカルの簡易HTTPサーバー経由で開いてください。")
    );
  }

  function getSafeHttpsUrl(rawUrl) {
    if (typeof rawUrl !== "string") {
      return null;
    }
    const trimmed = rawUrl.trim();
    if (!trimmed.startsWith("https://")) {
      return null;
    }
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== "https:") {
        return null;
      }
      const host = parsed.hostname.toLowerCase();
      if (host === "xml.kishou.go.jp" || host.endsWith(".xml.kishou.go.jp")) {
        return null;
      }
      if (parsed.pathname.toLowerCase().endsWith(".xml")) {
        return null;
      }
      return parsed.href;
    } catch {
      return null;
    }
  }

  function mapAlertSeverityClass(severity) {
    const val = String(severity || "").toLowerCase();
    if (val === "high" || val === "red" || val === "critical") {
      return "is-high";
    }
    if (val === "info" || val === "green" || val === "low") {
      return "is-info";
    }
    return "is-moderate";
  }

  function formatAlertTimeShort(isoStr) {
    const ts = Date.parse(isoStr || "");
    if (Number.isNaN(ts)) {
      return "";
    }
    const d = new Date(ts);
    const pad = (n) => String(n).padStart(2, "0");
    return `${pad(d.getMonth() + 1)}/${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  function formatAlertTimeJst(isoStr) {
    const ts = Date.parse(isoStr || "");
    if (Number.isNaN(ts)) {
      return "時刻不明";
    }
    const jst = new Date(ts + 9 * 60 * 60 * 1000);
    const pad = (n) => String(n).padStart(2, "0");
    return `${jst.getUTCFullYear()}-${pad(jst.getUTCMonth() + 1)}-${pad(jst.getUTCDate())} ${pad(jst.getUTCHours())}:${pad(jst.getUTCMinutes())} JST`;
  }

  let alertModalBound = false;

  function closeAlertModal() {
    const modal = document.getElementById("alert-modal");
    if (modal && modal.open) {
      modal.close();
    }
  }

  function bindAlertModalEvents() {
    if (alertModalBound) {
      return;
    }
    const modal = document.getElementById("alert-modal");
    const closeBtn = document.getElementById("alert-modal-close");
    if (!modal) {
      return;
    }
    if (closeBtn) {
      closeBtn.addEventListener("click", closeAlertModal);
    }
    modal.addEventListener("click", (event) => {
      if (event.target === modal) {
        closeAlertModal();
      }
    });
    modal.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        closeAlertModal();
      }
    });
    alertModalBound = true;
  }

  const RECENT_EARTHQUAKE_WINDOW_MS = 60 * 60 * 1000;
  const FUTURE_CLOCK_SKEW_MS = 60 * 1000;

  function isRecentEarthquake(alert, nowMs = Date.now()) {
    if (!alert || alert.type !== "地震") {
      return false;
    }
    const ts = Date.parse(alert.occurred_at || "");
    if (Number.isNaN(ts)) {
      return false;
    }
    const ageMs = nowMs - ts;
    return ageMs >= -FUTURE_CLOCK_SKEW_MS && ageMs <= RECENT_EARTHQUAKE_WINDOW_MS;
  }

  function sortAlertsByPriority(alerts, nowMs = Date.now()) {
    const sevRank = { red: 0, high: 0, critical: 0, orange: 1, moderate: 1, green: 2, info: 2, low: 2 };
    return [...alerts].sort((a, b) => {
      const pDiff = Number(isRecentEarthquake(b, nowMs)) - Number(isRecentEarthquake(a, nowMs));
      if (pDiff !== 0) {
        return pDiff;
      }
      const ta = Date.parse(a && a.occurred_at ? a.occurred_at : "");
      const tb = Date.parse(b && b.occurred_at ? b.occurred_at : "");
      const safeTa = Number.isNaN(ta) ? -Infinity : ta;
      const safeTb = Number.isNaN(tb) ? -Infinity : tb;
      if (safeTb !== safeTa) {
        return safeTb - safeTa;
      }
      const sa = sevRank[String(a && a.severity ? a.severity : "").toLowerCase()] ?? 9;
      const sb = sevRank[String(b && b.severity ? b.severity : "").toLowerCase()] ?? 9;
      return sa - sb;
    });
  }

  function getAlertPortalButtonLabel(alertType) {
    switch (String(alertType || "")) {
      case "地震":
        return "気象庁「地震情報」で見る ↗";
      case "津波":
        return "気象庁「津波情報」で見る ↗";
      case "火山":
        return "気象庁「火山・噴火情報」で見る ↗";
      case "気象警報":
        return "気象庁「警報・注意報」で見る ↗";
      default:
        return "気象庁「防災情報」で見る ↗";
    }
  }

  function getEarthquakeDisplayInfo(alert) {
    if (!alert || alert.type !== "地震") {
      return null;
    }
    const epicenter = typeof alert.epicenter === "string" && alert.epicenter.trim()
      ? alert.epicenter.trim()
      : "調査中";
    const maxIntensity = typeof alert.max_intensity === "string" && alert.max_intensity.trim()
      ? alert.max_intensity.trim()
      : "調査中";
    const magnitude = typeof alert.magnitude === "string" && alert.magnitude.trim()
      ? alert.magnitude.trim()
      : "";
    const magSuffix = magnitude ? `（M${magnitude}）` : "";
    return {
      epicenter,
      maxIntensity,
      magnitude,
      text: `震源地：${epicenter} / 最大震度：${maxIntensity}${magSuffix}`
    };
  }

  function openAlertModal(alert) {
    const modal = document.getElementById("alert-modal");
    const badges = document.getElementById("alert-modal-badges");
    const titleEl = document.getElementById("alert-modal-title");
    const timeEl = document.getElementById("alert-modal-time");
    const summaryEl = document.getElementById("alert-modal-summary");
    const sourceEl = document.getElementById("alert-modal-source");
    const actionsEl = document.getElementById("alert-modal-actions");
    if (!modal || !badges || !titleEl || !timeEl || !summaryEl || !sourceEl || !actionsEl || !alert) {
      return;
    }

    bindAlertModalEvents();
    clearNode(badges);
    const sevClass = mapAlertSeverityClass(alert.severity);
    const typeBadge = document.createElement("span");
    typeBadge.className = `alert-modal-badge ${sevClass}`;
    typeBadge.textContent = String(alert.type || "防災情報");
    badges.appendChild(typeBadge);

    if (isRecentEarthquake(alert)) {
      const recentBadge = document.createElement("span");
      recentBadge.className = "alert-recent-badge";
      recentBadge.textContent = "直近1時間";
      badges.appendChild(recentBadge);
    }

    const srcBadge = document.createElement("span");
    srcBadge.className = "alert-modal-badge";
    srcBadge.textContent = String(alert.source || "気象庁");
    badges.appendChild(srcBadge);

    const eqInfo = getEarthquakeDisplayInfo(alert);
    titleEl.textContent = eqInfo && (!String(alert.title || "").includes("震源地：") || !String(alert.title || "").includes("最大震度："))
      ? `【地震】${eqInfo.text}`
      : String(alert.title || "");
    timeEl.textContent = `発表時刻：${formatAlertTimeJst(alert.occurred_at)}`;

    const existingEqMeta = modal.querySelector(".alert-modal-eq-meta");
    if (existingEqMeta) {
      existingEqMeta.remove();
    }
    if (eqInfo) {
      const eqBox = document.createElement("div");
      eqBox.className = "alert-modal-eq-meta";
      const epItem = document.createElement("span");
      epItem.className = "alert-modal-eq-item";
      epItem.textContent = `震源地：${eqInfo.epicenter}`;
      const intItem = document.createElement("span");
      intItem.className = "alert-modal-eq-item";
      intItem.textContent = `最大震度：${eqInfo.maxIntensity}`;
      eqBox.appendChild(epItem);
      eqBox.appendChild(intItem);
      if (eqInfo.magnitude) {
        const magItem = document.createElement("span");
        magItem.className = "alert-modal-eq-item";
        magItem.textContent = `規模：M${eqInfo.magnitude}`;
        eqBox.appendChild(magItem);
      }
      timeEl.insertAdjacentElement("afterend", eqBox);
    }

    const rawSummary = typeof alert.summary === "string" && alert.summary.trim()
      ? alert.summary.trim()
      : "";
    if (eqInfo) {
      summaryEl.textContent = rawSummary && rawSummary.includes("震源地：") && rawSummary.includes("最大震度：")
        ? rawSummary
        : eqInfo.text;
    } else {
      summaryEl.textContent = rawSummary || "要約情報はありません。公式ポータルで最新情報をご確認ください。";
    }
    sourceEl.textContent = `発表元：${String(alert.source || "気象庁")}（公式防災情報）`;

    clearNode(actionsEl);
    const safeUrl = getSafeHttpsUrl(alert.url);
    if (safeUrl) {
      const portalLink = document.createElement("a");
      portalLink.className = "alert-modal-portal-btn";
      portalLink.href = safeUrl;
      portalLink.target = "_blank";
      portalLink.rel = "noopener noreferrer";
      portalLink.textContent = getAlertPortalButtonLabel(alert.type);
      actionsEl.appendChild(portalLink);
    } else {
      const noLink = document.createElement("span");
      noLink.className = "alert-linkbar-nolink";
      noLink.textContent = "https:// 非対応のためリンクなし";
      actionsEl.appendChild(noLink);
    }

    if (typeof modal.showModal === "function") {
      modal.showModal();
    } else {
      modal.setAttribute("open", "");
    }
  }

  function renderAlertLinkbar(alert) {
    const bar = document.getElementById("alert-linkbar");
    if (!bar) {
      return;
    }
    clearNode(bar);
    if (!alert) {
      bar.hidden = true;
      bar.onclick = null;
      return;
    }

    const info = document.createElement("div");
    info.className = "alert-linkbar-info";

    const main = document.createElement("div");
    main.className = "alert-linkbar-main";

    if (isRecentEarthquake(alert)) {
      const recentBadge = document.createElement("span");
      recentBadge.className = "alert-recent-badge";
      recentBadge.textContent = "直近1時間";
      main.appendChild(recentBadge);
    }

    const badge = document.createElement("span");
    badge.className = "alert-linkbar-badge";
    const typeText = String(alert.type || "防災情報").trim();
    badge.textContent = `[${typeText}]`;

    const time = document.createElement("span");
    time.className = "alert-linkbar-time";
    time.textContent = formatAlertTimeJst(alert.occurred_at);

    const eqInfo = getEarthquakeDisplayInfo(alert);
    const title = document.createElement("span");
    title.className = "alert-linkbar-title";
    title.textContent = eqInfo && (!String(alert.title || "").includes("震源地：") || !String(alert.title || "").includes("最大震度："))
      ? `【地震】${eqInfo.text}`
      : String(alert.title || "");

    main.appendChild(badge);
    main.appendChild(time);
    main.appendChild(title);
    info.appendChild(main);

    const rawSummary = typeof alert.summary === "string" ? alert.summary.trim() : "";
    const summaryText = eqInfo
      ? (rawSummary && rawSummary.includes("震源地：") && rawSummary.includes("最大震度：") ? rawSummary : eqInfo.text)
      : rawSummary;
    if (summaryText) {
      const summary = document.createElement("span");
      summary.className = "alert-linkbar-summary";
      summary.textContent = summaryText;
      info.appendChild(summary);
    }

    const action = document.createElement("div");
    action.className = "alert-linkbar-action";

    const detailBtn = document.createElement("button");
    detailBtn.type = "button";
    detailBtn.className = "alert-linkbar-detail-btn";
    detailBtn.textContent = "詳細を見る";
    detailBtn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      openAlertModal(alert);
    });
    action.appendChild(detailBtn);

    bar.onclick = () => openAlertModal(alert);
    bar.appendChild(info);
    bar.appendChild(action);
    bar.hidden = false;
  }

  function renderAlertEmpty(message) {
    const track = document.getElementById("alert-ticker-track");
    if (!track) {
      return;
    }
    track.classList.remove("is-scrolling");
    track.style.removeProperty("--alert-duration");
    clearNode(track);
    track.appendChild(createEl("span", "alert-ticker-empty", message));
    renderAlertLinkbar(null);
  }

  function buildAlertGroup(alerts, isClone, nowMs = Date.now()) {
    const group = document.createElement("div");
    group.className = isClone ? "alert-ticker-group is-clone" : "alert-ticker-group";
    if (isClone) {
      group.setAttribute("aria-hidden", "true");
    }

    alerts.forEach((alert, idx) => {
      const sevClass = mapAlertSeverityClass(alert.severity);
      const node = document.createElement("span");
      node.className = `alert-item ${sevClass} is-selectable`;
      if (!isClone) {
        node.tabIndex = 0;
        node.setAttribute("role", "button");
      }

      if (isRecentEarthquake(alert, nowMs)) {
        const recentSpan = document.createElement("span");
        recentSpan.className = "alert-recent-badge is-ticker";
        recentSpan.textContent = "直近1時間";
        node.appendChild(recentSpan);
      }

      const typeLabel = String(alert.type || "防災情報");
      const sourceLabel = String(alert.source || "気象庁").trim();
      const timeLabel = formatAlertTimeShort(alert.occurred_at);
      const prefixParts = [sourceLabel, typeLabel].filter(Boolean).join(" / ");
      const tagText = timeLabel ? `[${prefixParts} ${timeLabel}]` : `[${prefixParts}]`;

      const tagSpan = document.createElement("span");
      tagSpan.className = "alert-tag";
      tagSpan.textContent = tagText;

      const eqInfo = getEarthquakeDisplayInfo(alert);
      const titleRaw = String(alert.title || "");
      const titleText = eqInfo && (!titleRaw.includes("震源地：") || !titleRaw.includes("最大震度："))
        ? `【地震】${eqInfo.text}`
        : titleRaw;

      const titleSpan = document.createElement("span");
      titleSpan.textContent = titleText;

      node.appendChild(tagSpan);
      node.appendChild(titleSpan);

      const summaryText = typeof alert.summary === "string" ? alert.summary.trim() : "";
      const showSummary = summaryText && !(eqInfo && titleText.includes("震源地：") && titleText.includes("最大震度：") && summaryText.startsWith(`震源地：${eqInfo.epicenter}`));
      if (showSummary) {
        const dashSpan = document.createElement("span");
        dashSpan.className = "alert-summary-sep";
        dashSpan.setAttribute("aria-hidden", "true");
        dashSpan.textContent = "—";

        const summarySpan = document.createElement("span");
        summarySpan.className = "alert-summary";
        summarySpan.textContent = summaryText;

        node.appendChild(dashSpan);
        node.appendChild(summarySpan);
      }

      const activate = () => renderAlertLinkbar(alert);
      node.addEventListener("mouseenter", activate);
      node.addEventListener("focus", activate);
      node.addEventListener("click", () => {
        activate();
        openAlertModal(alert);
      });
      if (!isClone) {
        node.addEventListener("keydown", (ev) => {
          if (ev.key === "Enter" || ev.key === " ") {
            ev.preventDefault();
            activate();
            openAlertModal(alert);
          }
        });
      }

      group.appendChild(node);

      if (idx < alerts.length - 1) {
        const sep = document.createElement("span");
        sep.className = "alert-sep";
        sep.setAttribute("aria-hidden", "true");
        sep.textContent = "///";
        group.appendChild(sep);
      }
    });

    return group;
  }

  async function loadAlerts() {
    const track = document.getElementById("alert-ticker-track");
    if (!track) {
      return;
    }
    try {
      const response = await fetch("./data/alerts.json", { cache: "no-store" });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const data = await response.json();
      const rawList = Array.isArray(data && data.alerts) ? data.alerts : [];
      if (rawList.length === 0) {
        renderAlertEmpty("現在、表示対象の速報はありません");
        return;
      }

      const nowMs = Date.now();
      const list = sortAlertsByPriority(rawList, nowMs);

      clearNode(track);
      track.appendChild(buildAlertGroup(list, false, nowMs));
      track.appendChild(buildAlertGroup(list, true, nowMs));
      renderAlertLinkbar(list[0]);
      // 件数に応じて穏やかなスクロール速度に調整
      const durationSec = Math.max(45, Math.min(280, list.length * 9));
      track.style.setProperty("--alert-duration", `${durationSec}s`);
      track.classList.add("is-scrolling");
    } catch {
      renderAlertEmpty("現在、表示対象の速報はありません");
    }
  }

  async function init() {
    bindEvents();
    renderSiteLinks();
    loadAlerts();
    try {
      const response = await fetch("./data/articles.json", { cache: "no-store" });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const data = await response.json();
      if (!Array.isArray(data)) {
        throw new Error("Invalid JSON format");
      }
      const getTimestamp = (item) => {
        const ts = Date.parse(item.published || item.date || "");
        return Number.isNaN(ts) ? 0 : ts;
      };
      state.articles = [...data].sort((a, b) => {
        const diff = getTimestamp(b) - getTimestamp(a);
        if (diff !== 0) {
          return diff;
        }
        const sampleDiff = Number(Boolean(a.is_sample)) - Number(Boolean(b.is_sample));
        if (sampleDiff !== 0) {
          return sampleDiff;
        }
        return String(b.id || "").localeCompare(String(a.id || ""), undefined, { numeric: true });
      });
      renderHero(state.articles[0]);
      renderArticles();
    } catch {
      showLoadError(
        "記事データ（data/articles.json）の読み込みに失敗しました。ブラウザのセキュリティ制限により file:// 直開きでは JSON を読み込めない場合があります。web ディレクトリで簡易サーバー（例：python3 -m http.server 8000）を起動してご確認ください。"
      );
    }
  }

  init();
})();
