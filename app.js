(() => {
  "use strict";

  /**
   * Projects & Links の一元管理定数
   * url を "#" に設定した項目は無効表示（準備中）になります。実URLへ差し替えると自動で有効リンクになります。
   */
  const SITE_LINKS = [
    { id: "x", label: "X", url: "https://x.com/Fighting_Disast", icon: "x" },
    { id: "qiita", label: "Qiita", url: "https://qiita.com/YOSHI119", icon: "article" },
    { id: "note", label: "note", url: "#", icon: "note" }, // 準備中：公開URL確定後に差し替え
    { id: "github", label: "GitHub", url: "https://github.com/yoshi-1-1", icon: "github" },
    { id: "portfolio", label: "Portfolio", url: "https://yoshi-1-1.github.io/", icon: "globe" },
    { id: "bousai-tech-radar", label: "bousai-tech-radar", url: "https://github.com/yoshi-1-1/bousai-tech-radar", icon: "radar" }
  ];

  const state = {
    articles: [],
    activeCategory: "すべて",
    searchQuery: ""
  };

  const els = {
    heroContent: document.getElementById("hero-content"),
    articlesGrid: document.getElementById("articles-grid"),
    resultsStatus: document.getElementById("results-status"),
    errorBanner: document.getElementById("error-banner"),
    categoryList: document.getElementById("category-list"),
    searchForm: document.getElementById("search-form"),
    searchInput: document.getElementById("search-input"),
    searchClear: document.getElementById("search-clear"),
    resetFilters: document.getElementById("reset-filters"),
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

  function renderHero(article) {
    clearNode(els.heroContent);
    if (!article) {
      els.heroContent.appendChild(createEl("p", "loading-note", "注目記事が見つかりません。"));
      return;
    }

    const metaRow = createEl("div", "hero-meta-row");
    metaRow.appendChild(createEl("span", "hero-eyebrow", "FEATURED"));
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

    const safeUrl = getSafeExternalUrl(article.source_url);
    if (safeUrl) {
      const extLink = createEl("a", "btn-hero-secondary", "一次ソース（英語公式）を見る");
      extLink.href = safeUrl;
      extLink.target = "_blank";
      extLink.rel = "noopener noreferrer";
      actions.appendChild(extLink);
    }

    els.heroContent.append(metaRow, titleEl, summaryEl, sourceEl, actions);
  }

  function createArticleCard(article) {
    const card = createEl("article", "article-card");

    const top = createEl("div", "card-top");
    const metaRow = createEl("div", "card-meta-row");
    const badges = createEl("div", "card-badges");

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

    const readBtn = createEl("button", "card-read-btn", "概要を読む →");
    readBtn.type = "button";
    readBtn.addEventListener("click", () => openArticleModal(article));

    footer.append(sourceText, readBtn);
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
      if (!query) {
        return true;
      }
      const searchable = [
        article.title,
        article.summary,
        article.category,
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

    const isFiltered = state.activeCategory !== "すべて" || state.searchQuery.trim() !== "";
    els.resetFilters.hidden = !isFiltered;

    if (isFiltered) {
      const parts = [];
      if (state.activeCategory !== "すべて") {
        parts.push(`カテゴリ「${state.activeCategory}」`);
      }
      if (state.searchQuery.trim() !== "") {
        parts.push(`検索「${state.searchQuery.trim()}」`);
      }
      els.resultsStatus.textContent = `${parts.join("・")} の一致結果：${filtered.length}件`;
    } else {
      els.resultsStatus.textContent = `全 ${filtered.length} 件の記事を表示中`;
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

    clearNode(els.modalHighlights);
    const highlights = Array.isArray(article.highlights) && article.highlights.length > 0
      ? article.highlights
      : ["この記事の要約は準備中です。"];
    highlights.forEach((point) => {
      els.modalHighlights.appendChild(createEl("li", "", point));
    });

    els.modalSourceName.textContent = article.source_name || "確認中";

    clearNode(els.modalActions);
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
      state.searchQuery = "";
      els.searchInput.value = "";
      els.searchClear.hidden = true;
      updateCategoryButtons();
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

    const fragment = document.createDocumentFragment();
    SITE_LINKS.forEach((item) => {
      const li = createEl("li");
      const safeUrl = item.url === "#" ? null : getSafeExternalUrl(item.url);

      if (safeUrl) {
        const anchor = createEl("a", "site-link-btn");
        anchor.href = safeUrl;
        anchor.target = "_blank";
        anchor.rel = "noopener noreferrer";
        anchor.append(
          createLinkIconSvg(item.icon),
          createEl("span", "site-link-label", item.label)
        );
        li.appendChild(anchor);
      } else {
        const disabled = createEl("span", "site-link-btn is-disabled");
        disabled.setAttribute("aria-disabled", "true");
        disabled.title = "リンク準備中（web/app.js の SITE_LINKS で差し替え可能）";
        disabled.append(
          createLinkIconSvg(item.icon),
          createEl("span", "site-link-label", item.label),
          createEl("span", "site-link-status", "準備中")
        );
        li.appendChild(disabled);
      }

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

  async function init() {
    bindEvents();
    renderSiteLinks();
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
