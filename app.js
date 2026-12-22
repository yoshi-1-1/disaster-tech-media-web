(() => {
  "use strict";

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
    try {
      const response = await fetch("./data/articles.json", { cache: "no-store" });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const data = await response.json();
      if (!Array.isArray(data)) {
        throw new Error("Invalid JSON format");
      }
      state.articles = data;
      const featured = state.articles.find((item) => item.featured) || state.articles[0];
      renderHero(featured);
      renderArticles();
    } catch {
      showLoadError(
        "記事データ（data/articles.json）の読み込みに失敗しました。ブラウザのセキュリティ制限により file:// 直開きでは JSON を読み込めない場合があります。web ディレクトリで簡易サーバー（例：python3 -m http.server 8000）を起動してご確認ください。"
      );
    }
  }

  init();
})();
