(() => {
  if (window.__whyHighlightLoaded) {
    return;
  }
  window.__whyHighlightLoaded = true;

  const STORAGE_KEY = "whyHighlightNotes";
  const LAST_SELECTION_KEY = "whyHighlightLastSelection";
  const TAG_GROUPS_KEY = "whyHighlightTagGroups";
  const KIND_OPTIONS_KEY = "whyHighlightKindOptions";
  const DEFAULT_KIND_OPTIONS = [
    { value: "方法句", description: "可沉淀为分析工具" },
    { value: "案例句", description: "可作为作品拆解样张" },
    { value: "判断句", description: "可解释读者心理/内容卖点" },
    { value: "反应句", description: "记录我的触动、疑问或反对" },
    { value: "概念句", description: "适合哲学/心理学概念整理" },
    { value: "问题句", description: "留下疑问，后续复查或追问" }
  ];
  const DEFAULT_TAG_GROUPS = [
    {
      name: "内容/叙事",
      tags: ["人物动机", "核心冲突", "叙事结构", "情节转折", "场景设计", "文案句式", "可做作品集"]
    },
    {
      name: "心理/关系",
      tags: ["亲密关系", "依恋/安全感", "自我成长", "情绪价值", "创伤/防御", "读者代入"]
    },
    {
      name: "哲学/理论",
      tags: ["自由/责任", "主体/欲望", "权力/规训", "存在主义", "精神分析", "社会结构", "概念工具"]
    },
    {
      name: "语言/翻译",
      tags: ["英语表达", "语法疑问", "翻译腔", "术语概念", "句式可学", "修辞/隐喻"]
    },
    {
      name: "网文/运营",
      tags: ["爽点兑现", "升级节奏", "世界观卖点", "男频选品", "海外传播", "用户期待"]
    },
    {
      name: "个人反应",
      tags: ["我被击中", "我不同意", "需要复习", "可写长文", "可做书单"]
    }
  ];

  let selectedText = "";
  let selectedRect = null;
  let kindOptions = DEFAULT_KIND_OPTIONS.map(option => ({ ...option }));
  let kindExpanded = false;
  let tagGroups = DEFAULT_TAG_GROUPS.map(group => ({ name: group.name, tags: [...group.tags] }));
  let activeGroupName = tagGroups[0].name;
  let activeTags = new Set();
  let tagsExpanded = false;
  let tagsCollapseTimer = 0;
  let lastSelectionAt = 0;
  let lastToolbar = null;
  let autoHighlightedText = "";
  let autoHighlightedAt = 0;
  let recognition = null;
  let isVoiceListening = false;
  let voiceBaseReason = "";
  let voiceFinalText = "";

  const trigger = document.createElement("button");
  trigger.className = "whyhl-trigger";
  trigger.type = "button";
  trigger.textContent = "为什么划它？";
  document.documentElement.appendChild(trigger);

  const dock = document.createElement("button");
  dock.className = "whyhl-dock";
  dock.type = "button";
  dock.innerHTML = `<span class="whyhl-dock-icon">?</span><span>理由</span>`;
  dock.title = "记录这句为什么值得划线";
  document.documentElement.appendChild(dock);

  const panel = document.createElement("section");
  panel.className = "whyhl-panel";
  panel.innerHTML = `
    <h3>补一句：我为什么划它？</h3>
    <div class="whyhl-quote" data-role="quote"></div>
    <div class="whyhl-row">
      <label class="whyhl-label" for="whyhl-reason">理由 / 可转化方向</label>
      <textarea id="whyhl-reason" placeholder="例如：这句解释了人物为什么行动，可用于主角动机拆解。"></textarea>
      <div class="whyhl-voice">
        <button class="whyhl-btn compact" type="button" data-action="voice">语音输入</button>
        <span class="whyhl-voice-status" data-role="voice-status">可直接说一句“为什么划它”。</span>
      </div>
    </div>
    <div class="whyhl-row">
      <input id="whyhl-kind" type="hidden" value="方法句">
      <button class="whyhl-fold" type="button" data-action="toggle-kind">
        <span>记录类型</span>
        <small data-role="kind-summary">方法句 · 可沉淀为分析工具</small>
      </button>
      <div class="whyhl-kind-panel" data-role="kind-panel" hidden>
        <div class="whyhl-kind-list" data-role="kind-list"></div>
        <div class="whyhl-custom">
          <input id="whyhl-new-kind" placeholder="新增类型，如 概念句">
          <button class="whyhl-btn compact" type="button" data-action="add-kind">加类型</button>
        </div>
        <div class="whyhl-custom">
          <input id="whyhl-kind-name" placeholder="当前类型名称">
          <button class="whyhl-btn compact" type="button" data-action="rename-kind">改名</button>
        </div>
        <div class="whyhl-panel-tools">
          <button class="whyhl-btn compact" type="button" data-action="clear-kind-selection">取消类型</button>
          <button class="whyhl-btn compact danger" type="button" data-action="delete-kind">删除类型</button>
          <button class="whyhl-btn compact" type="button" data-action="collapse-kind">收起</button>
        </div>
      </div>
    </div>
    <div class="whyhl-row">
      <button class="whyhl-fold" type="button" data-action="toggle-tags">
        <span>属于哪些？</span>
        <small data-role="tag-summary">未选择标签</small>
      </button>
      <div class="whyhl-taxonomy" data-role="taxonomy" hidden>
        <div class="whyhl-group-bar" data-role="tag-groups"></div>
        <div class="whyhl-tags" data-role="tags"></div>
        <div class="whyhl-custom">
          <input id="whyhl-new-tag" placeholder="新增标签，如 规训/自由">
          <button class="whyhl-btn compact" type="button" data-action="add-tag">加标签</button>
        </div>
        <div class="whyhl-custom">
          <input id="whyhl-group-name" placeholder="当前分类名称">
          <button class="whyhl-btn compact" type="button" data-action="rename-group">改名</button>
          <button class="whyhl-btn compact" type="button" data-action="add-group">新分类</button>
        </div>
        <div class="whyhl-panel-tools">
          <button class="whyhl-btn compact" type="button" data-action="clear-group-selection">取消分类</button>
          <button class="whyhl-btn compact danger" type="button" data-action="delete-group">删除分类</button>
          <button class="whyhl-btn compact" type="button" data-action="collapse-tags">收起</button>
        </div>
      </div>
    </div>
    <div class="whyhl-row">
      <label class="whyhl-label" for="whyhl-use">作品集用途</label>
      <input id="whyhl-use" placeholder="例如：人物分析 / 男频选品 / 关系主题选题库">
    </div>
    <div class="whyhl-actions">
      <button class="whyhl-btn" type="button" data-action="close">取消</button>
      <button class="whyhl-btn primary" type="button" data-action="save">保存</button>
    </div>
  `;
  document.documentElement.appendChild(panel);

  const toast = document.createElement("div");
  toast.className = "whyhl-toast";
  document.documentElement.appendChild(toast);

  const quoteNode = panel.querySelector('[data-role="quote"]');
  const reasonNode = panel.querySelector("#whyhl-reason");
  const kindNode = panel.querySelector("#whyhl-kind");
  const kindPanelNode = panel.querySelector('[data-role="kind-panel"]');
  const kindListNode = panel.querySelector('[data-role="kind-list"]');
  const kindSummaryNode = panel.querySelector('[data-role="kind-summary"]');
  const newKindNode = panel.querySelector("#whyhl-new-kind");
  const kindNameNode = panel.querySelector("#whyhl-kind-name");
  const useNode = panel.querySelector("#whyhl-use");
  const tagsNode = panel.querySelector('[data-role="tags"]');
  const taxonomyNode = panel.querySelector('[data-role="taxonomy"]');
  const tagGroupsNode = panel.querySelector('[data-role="tag-groups"]');
  const tagSummaryNode = panel.querySelector('[data-role="tag-summary"]');
  const newTagNode = panel.querySelector("#whyhl-new-tag");
  const groupNameNode = panel.querySelector("#whyhl-group-name");
  const voiceButton = panel.querySelector('[data-action="voice"]');
  const voiceStatusNode = panel.querySelector('[data-role="voice-status"]');

  function normalizeKindOptions(options) {
    if (!Array.isArray(options) || !options.length) {
      return DEFAULT_KIND_OPTIONS.map(option => ({ ...option }));
    }
    const seen = new Set();
    const normalized = [];
    for (const option of options) {
      const value = String(option?.value || option || "").trim();
      if (!value || seen.has(value)) {
        continue;
      }
      seen.add(value);
      normalized.push({
        value,
        description: String(option?.description || "").trim()
      });
    }
    return normalized.length ? normalized : DEFAULT_KIND_OPTIONS.map(option => ({ ...option }));
  }

  function persistKindOptions() {
    chrome.storage.local.set({ [KIND_OPTIONS_KEY]: kindOptions });
  }

  function loadKindOptions() {
    chrome.storage.local.get({ [KIND_OPTIONS_KEY]: null }, result => {
      kindOptions = normalizeKindOptions(result[KIND_OPTIONS_KEY]);
      if (kindNode.value && !kindOptions.some(option => option.value === kindNode.value)) {
        kindNode.value = kindOptions[0].value;
      }
      renderKindOptions();
    });
  }

  function currentKindOption() {
    if (!kindNode.value) {
      return null;
    }
    return kindOptions.find(option => option.value === kindNode.value) || null;
  }

  function updateKindSummary() {
    const option = currentKindOption();
    if (!option) {
      kindSummaryNode.textContent = "未选择类型";
      return;
    }
    kindSummaryNode.textContent = option.description ? `${option.value} · ${option.description}` : option.value;
  }

  function renderKindOptions() {
    kindListNode.innerHTML = "";
    const current = currentKindOption();
    kindNameNode.value = current?.value || "";
    for (const option of kindOptions) {
      const button = document.createElement("button");
      button.className = "whyhl-kind-card";
      button.type = "button";
      button.setAttribute("aria-pressed", option.value === kindNode.value ? "true" : "false");
      button.innerHTML = `<strong></strong><small></small>`;
      button.querySelector("strong").textContent = option.value;
      button.querySelector("small").textContent = option.description || "自定义记录类型";
      button.addEventListener("click", () => {
        kindNode.value = option.value;
        kindExpanded = false;
        kindPanelNode.hidden = true;
        renderKindOptions();
      });
      kindListNode.appendChild(button);
    }
    updateKindSummary();
  }

  function toggleKindPanel() {
    kindExpanded = !kindExpanded;
    kindPanelNode.hidden = !kindExpanded;
  }

  function addKindOption() {
    const value = newKindNode.value.trim();
    if (!value) {
      return;
    }
    if (!kindOptions.some(option => option.value === value)) {
      kindOptions.push({ value, description: "自定义记录类型" });
      persistKindOptions();
    }
    kindNode.value = value;
    newKindNode.value = "";
    kindExpanded = false;
    kindPanelNode.hidden = true;
    renderKindOptions();
  }

  function renameKindOption() {
    const nextValue = kindNameNode.value.trim();
    const option = currentKindOption();
    if (!nextValue || !option) {
      return;
    }
    const oldValue = option.value;
    const duplicate = kindOptions.some(item => item.value === nextValue && item !== option);
    if (duplicate) {
      showToast("这个记录类型已经存在。");
      kindNameNode.value = oldValue;
      return;
    }
    option.value = nextValue;
    kindNode.value = nextValue;
    kindExpanded = false;
    kindPanelNode.hidden = true;
    persistKindOptions();
    renderKindOptions();
  }

  function deleteKindOption() {
    const option = currentKindOption();
    if (!option) {
      return;
    }
    if (kindOptions.length <= 1) {
      showToast("至少保留一个记录类型。");
      return;
    }
    kindOptions = kindOptions.filter(item => item !== option);
    kindNode.value = "";
    kindExpanded = false;
    kindPanelNode.hidden = true;
    persistKindOptions();
    renderKindOptions();
  }

  function clearKindSelection() {
    const hadSelection = Boolean(kindNode.value);
    kindNode.value = "";
    kindExpanded = false;
    kindPanelNode.hidden = true;
    renderKindOptions();
    showToast(hadSelection ? "已取消记录类型。" : "当前没有选择记录类型。");
  }

  function collapseKindPanel() {
    kindExpanded = false;
    kindPanelNode.hidden = true;
    renderKindOptions();
  }

  function normalizeTagGroups(groups) {
    if (!Array.isArray(groups) || !groups.length) {
      return DEFAULT_TAG_GROUPS.map(group => ({ name: group.name, tags: [...group.tags] }));
    }
    const normalized = groups
      .map(group => ({
        name: String(group?.name || "").trim(),
        tags: Array.from(new Set((group?.tags || []).map(tag => String(tag).trim()).filter(Boolean)))
      }))
      .filter(group => group.name);
    return normalized.length ? normalized : DEFAULT_TAG_GROUPS.map(group => ({ name: group.name, tags: [...group.tags] }));
  }

  function persistTagGroups() {
    chrome.storage.local.set({ [TAG_GROUPS_KEY]: tagGroups });
  }

  function loadTagGroups() {
    chrome.storage.local.get({ [TAG_GROUPS_KEY]: null }, result => {
      tagGroups = normalizeTagGroups(result[TAG_GROUPS_KEY]);
      if (!tagGroups.some(group => group.name === activeGroupName)) {
        activeGroupName = tagGroups[0].name;
      }
      renderTaxonomy();
    });
  }

  function currentGroup() {
    return tagGroups.find(group => group.name === activeGroupName) || tagGroups[0];
  }

  function selectedTagGroups() {
    const groups = new Set();
    for (const tag of activeTags) {
      const group = tagGroups.find(item => item.tags.includes(tag));
      if (group) {
        groups.add(group.name);
      }
    }
    return Array.from(groups);
  }

  function updateTagSummary() {
    if (!activeTags.size) {
      tagSummaryNode.textContent = "未选择标签";
      return;
    }
    const tags = Array.from(activeTags);
    tagSummaryNode.textContent = tags.length <= 3 ? tags.map(tag => `#${tag}`).join(" ") : `${tags.slice(0, 3).map(tag => `#${tag}`).join(" ")} +${tags.length - 3}`;
  }

  function renderTagGroups() {
    tagGroupsNode.innerHTML = "";
    for (const group of tagGroups) {
      const button = document.createElement("button");
      button.className = "whyhl-group";
      button.type = "button";
      button.textContent = group.name;
      button.setAttribute("aria-pressed", group.name === activeGroupName ? "true" : "false");
      button.addEventListener("click", () => {
        activeGroupName = group.name;
        renderTaxonomy();
      });
      tagGroupsNode.appendChild(button);
    }
  }

  function renderTags() {
    const group = currentGroup();
    groupNameNode.value = group?.name || "";
    tagsNode.innerHTML = "";
    for (const tag of group?.tags || []) {
      const button = document.createElement("button");
      button.className = "whyhl-tag";
      button.type = "button";
      button.textContent = `#${tag}`;
      button.setAttribute("aria-pressed", activeTags.has(tag) ? "true" : "false");
      button.addEventListener("click", () => {
        if (activeTags.has(tag)) {
          activeTags.delete(tag);
          button.setAttribute("aria-pressed", "false");
        } else {
          activeTags.add(tag);
          button.setAttribute("aria-pressed", "true");
        }
        updateTagSummary();
        scheduleCollapseTagsPanel();
      });
      tagsNode.appendChild(button);
    }
    updateTagSummary();
  }

  function renderTaxonomy() {
    renderTagGroups();
    renderTags();
  }

  function clearTagsCollapseTimer() {
    if (tagsCollapseTimer) {
      window.clearTimeout(tagsCollapseTimer);
      tagsCollapseTimer = 0;
    }
  }

  function collapseTagsPanel() {
    clearTagsCollapseTimer();
    tagsExpanded = false;
    taxonomyNode.hidden = true;
    renderTaxonomy();
  }

  function scheduleCollapseTagsPanel(delay = 650) {
    clearTagsCollapseTimer();
    tagsCollapseTimer = window.setTimeout(() => {
      collapseTagsPanel();
    }, delay);
  }

  function toggleTags() {
    clearTagsCollapseTimer();
    tagsExpanded = !tagsExpanded;
    taxonomyNode.hidden = !tagsExpanded;
  }

  function addTagToCurrentGroup() {
    const tag = newTagNode.value.trim();
    if (!tag) {
      return;
    }
    const group = currentGroup();
    if (!group.tags.includes(tag)) {
      group.tags.push(tag);
      persistTagGroups();
    }
    activeTags.add(tag);
    newTagNode.value = "";
    tagsExpanded = false;
    taxonomyNode.hidden = true;
    renderTaxonomy();
  }

  function renameCurrentGroup() {
    const nextName = groupNameNode.value.trim();
    const group = currentGroup();
    if (!nextName || !group) {
      return;
    }
    const oldName = group.name;
    group.name = nextName;
    if (activeGroupName === oldName) {
      activeGroupName = nextName;
    }
    tagsExpanded = false;
    taxonomyNode.hidden = true;
    persistTagGroups();
    renderTaxonomy();
  }

  function addGroup() {
    const name = groupNameNode.value.trim() || "新分类";
    let finalName = name;
    let index = 2;
    while (tagGroups.some(group => group.name === finalName)) {
      finalName = `${name}${index}`;
      index += 1;
    }
    tagGroups.push({ name: finalName, tags: [] });
    activeGroupName = finalName;
    tagsExpanded = false;
    taxonomyNode.hidden = true;
    persistTagGroups();
    renderTaxonomy();
  }

  function deleteCurrentGroup() {
    const group = currentGroup();
    if (!group) {
      return;
    }
    if (tagGroups.length <= 1) {
      showToast("至少保留一个标签分类。");
      return;
    }
    for (const tag of group.tags) {
      activeTags.delete(tag);
    }
    tagGroups = tagGroups.filter(item => item !== group);
    activeGroupName = tagGroups[0].name;
    tagsExpanded = false;
    taxonomyNode.hidden = true;
    persistTagGroups();
    renderTaxonomy();
  }

  function clearCurrentGroupSelection() {
    const group = currentGroup();
    if (!group) {
      return;
    }
    let changed = false;
    for (const tag of group.tags) {
      if (activeTags.delete(tag)) {
        changed = true;
      }
    }
    tagsExpanded = false;
    taxonomyNode.hidden = true;
    renderTaxonomy();
    showToast(changed ? `已取消「${group.name}」分类下的已选标签。` : `「${group.name}」分类下没有已选标签。`);
  }

  function rememberSelection(info) {
    if (!info?.text || !info?.rect) {
      return;
    }
    const rect = {
      left: info.rect.left,
      top: info.rect.top,
      right: info.rect.right,
      bottom: info.rect.bottom,
      width: info.rect.width,
      height: info.rect.height
    };
    selectedText = info.text;
    selectedRect = rect;
    lastSelectionAt = Date.now();
    chrome.storage.local.set({
      [LAST_SELECTION_KEY]: {
        text: selectedText,
        rect,
        pageTitle: document.title,
        url: location.href,
        createdAt: lastSelectionAt
      }
    });
  }

  function readLiveSelection() {
    const selection = window.getSelection();
    const text = selection ? selection.toString().trim().replace(/\s+/g, " ") : "";
    if (!selection || selection.rangeCount === 0 || !text) {
      return null;
    }
    const range = selection.getRangeAt(0);
    const rect = range.getBoundingClientRect();
    if (!rect || (rect.width === 0 && rect.height === 0)) {
      return null;
    }
    return { text, rect };
  }

  function getSelectionInfo(options = {}) {
    const live = readLiveSelection();
    if (live) {
      rememberSelection(live);
      return live;
    }
    const allowCached = options.allowCached !== false;
    if (allowCached && selectedText && selectedRect && Date.now() - lastSelectionAt < 10 * 60 * 1000) {
      return { text: selectedText, rect: selectedRect };
    }
    return null;
  }

  function readCachedSelection(callback) {
    chrome.storage.local.get({ [LAST_SELECTION_KEY]: null }, result => {
      const snapshot = result[LAST_SELECTION_KEY];
      if (!snapshot?.text || !snapshot?.createdAt || Date.now() - snapshot.createdAt > 10 * 60 * 1000) {
        callback(null);
        return;
      }
      callback({
        text: snapshot.text,
        rect: snapshot.rect || null,
        createdAt: snapshot.createdAt
      });
    });
  }

  function getCachedSelection() {
    return new Promise(resolve => {
      readCachedSelection(resolve);
    });
  }

  function wait(ms) {
    return new Promise(resolve => {
      window.setTimeout(resolve, ms);
    });
  }

  function cleanCopiedText(text) {
    return String(text || "")
      .replace(/\r/g, "")
      .replace(/\s*--\s*来自微信读书[\s\S]*$/g, "")
      .replace(/\s*来自微信读书\s*$/g, "")
      .replace(/\s+/g, " ")
      .trim();
  }

  function toolbarRectFallback() {
    const toolbar = lastToolbar || findWereadToolbar();
    if (!toolbar) {
      return null;
    }
    const rect = toolbar.getBoundingClientRect();
    return {
      left: rect.left,
      top: rect.top,
      right: rect.right,
      bottom: rect.bottom,
      width: rect.width,
      height: rect.height
    };
  }

  function selectionRectForPanel() {
    return selectedRect || toolbarRectFallback() || {
      left: window.innerWidth / 2 - 120,
      top: window.innerHeight / 2 - 80,
      right: window.innerWidth / 2 + 120,
      bottom: window.innerHeight / 2 - 40,
      width: 240,
      height: 40
    };
  }

  function positionElement(element, rect, width = 390) {
    const margin = 12;
    const left = Math.min(
      Math.max(margin, rect.left + rect.width / 2 - width / 2),
      window.innerWidth - width - margin
    );
    const below = rect.bottom + margin;
    const top = below + 260 < window.innerHeight ? below : Math.max(margin, rect.top - 380);
    element.style.left = `${left}px`;
    element.style.top = `${top}px`;
  }

  function showTrigger(info) {
    rememberSelection(info);
    trigger.style.display = "inline-flex";
    const width = 126;
    const left = Math.min(
      Math.max(10, info.rect.left + info.rect.width / 2 - width / 2),
      window.innerWidth - width - 10
    );
    const top = Math.max(10, info.rect.top - 44);
    trigger.style.left = `${left}px`;
    trigger.style.top = `${top}px`;
  }

  function hideTrigger() {
    trigger.style.display = "none";
  }

  function hideDock() {
    dock.style.display = "none";
  }

  function isVisibleElement(element) {
    if (!element || element === document.documentElement || element === document.body) {
      return false;
    }
    const rect = element.getBoundingClientRect();
    const style = window.getComputedStyle(element);
    return rect.width > 80 && rect.height > 30 && style.visibility !== "hidden" && style.display !== "none";
  }

  function isVisibleNode(element) {
    if (!element || element === document.documentElement || element === document.body) {
      return false;
    }
    const rect = element.getBoundingClientRect();
    const style = window.getComputedStyle(element);
    return rect.width > 0 && rect.height > 0 && style.visibility !== "hidden" && style.display !== "none";
  }

  function findWereadToolbar() {
    const candidates = Array.from(document.querySelectorAll("div, section, aside, nav"));
    let best = null;
    for (const element of candidates) {
      const text = (element.textContent || "").replace(/\s+/g, "");
      if (!text.includes("写想法") || !text.includes("复制")) {
        continue;
      }
      if (!isVisibleElement(element)) {
        continue;
      }
      const rect = element.getBoundingClientRect();
      if (rect.top < -20 || rect.left < -20 || rect.top > window.innerHeight || rect.left > window.innerWidth) {
        continue;
      }
      if (rect.width > 760 || rect.height > 180) {
        continue;
      }
      if (!best || rect.width * rect.height < best.getBoundingClientRect().width * best.getBoundingClientRect().height) {
        best = element;
      }
    }
    return best;
  }

  function findToolbarControl(toolbar, labels) {
    if (!toolbar) {
      return null;
    }
    const candidates = Array.from(toolbar.querySelectorAll("button, [role='button'], a, div, span"));
    const matchedNodes = candidates.filter(element => {
      const text = (element.textContent || "").replace(/\s+/g, "");
      return labels.some(label => text === label || text.includes(label));
    });
    for (const element of matchedNodes) {
      let current = element;
      while (current && current !== toolbar) {
        if (isVisibleNode(current)) {
          const rect = current.getBoundingClientRect();
          if (rect.width >= 24 && rect.height >= 24 && rect.width <= 140 && rect.height <= 120) {
            return current;
          }
        }
        current = current.parentElement;
      }
    }
    return matchedNodes.find(isVisibleNode) || null;
  }

  function findCopyControl(toolbar) {
    return findToolbarControl(toolbar, ["复制"]);
  }

  function findHighlightControl(toolbar) {
    return findToolbarControl(toolbar, ["马克笔", "高亮"]);
  }

  function dispatchClick(element) {
    const rect = element.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    const eventInit = {
      bubbles: true,
      cancelable: true,
      composed: true,
      view: window,
      clientX: x,
      clientY: y,
      button: 0
    };
    if (window.PointerEvent) {
      element.dispatchEvent(new PointerEvent("pointerdown", eventInit));
      element.dispatchEvent(new PointerEvent("pointerup", eventInit));
    }
    element.dispatchEvent(new MouseEvent("mousedown", eventInit));
    element.dispatchEvent(new MouseEvent("mouseup", eventInit));
    element.dispatchEvent(new MouseEvent("click", eventInit));
  }

  async function copySelectionFromWereadToolbar() {
    const toolbar = lastToolbar || findWereadToolbar();
    const copyControl = findCopyControl(toolbar);
    const highlightControl = findHighlightControl(toolbar);
    if (!copyControl) {
      return null;
    }
    dispatchClick(copyControl);
    await wait(70);
    if (highlightControl && highlightControl.isConnected) {
      dispatchClick(highlightControl);
      autoHighlightedAt = Date.now();
    }
    await wait(140);
    try {
      const text = cleanCopiedText(await navigator.clipboard.readText());
      if (!text || text.length < 2) {
        return null;
      }
      if (highlightControl) {
        autoHighlightedText = text;
      }
      const rect = toolbarRectFallback() || copyControl.getBoundingClientRect();
      return { text, rect };
    } catch (_error) {
      showToast("已尝试点“复制”，但浏览器没有允许读取剪贴板。请在扩展权限里允许剪贴板读取。");
      return null;
    }
  }

  async function autoHighlightSelection() {
    if (!selectedText) {
      return false;
    }
    if (selectedText === autoHighlightedText && Date.now() - autoHighlightedAt < 8000) {
      return true;
    }
    const toolbar = lastToolbar || findWereadToolbar();
    const highlightControl = findHighlightControl(toolbar);
    if (!highlightControl) {
      return false;
    }
    dispatchClick(highlightControl);
    autoHighlightedText = selectedText;
    autoHighlightedAt = Date.now();
    await wait(120);
    return true;
  }

  function positionDock(toolbar) {
    const rect = toolbar.getBoundingClientRect();
    const width = 82;
    const height = 40;
    let left = rect.right + 8;
    let top = rect.top + Math.max(0, (rect.height - height) / 2);
    if (left + width > window.innerWidth - 10) {
      left = Math.min(window.innerWidth - width - 10, Math.max(10, rect.left + rect.width - width));
      top = rect.bottom + 8;
    }
    if (top + height > window.innerHeight - 10) {
      top = Math.max(10, rect.top - height - 8);
    }
    dock.style.left = `${Math.round(left)}px`;
    dock.style.top = `${Math.round(top)}px`;
  }

  function syncDockWithWereadToolbar() {
    if (panel.style.display === "block") {
      hideDock();
      return;
    }
    const toolbar = findWereadToolbar();
    lastToolbar = toolbar;
    if (!toolbar) {
      hideDock();
      return;
    }
    getSelectionInfo();
    dock.style.display = "inline-flex";
    positionDock(toolbar);
  }


  function resetPanel() {
    stopVoiceInput();
    reasonNode.value = "";
    useNode.value = "";
    kindNode.value = "方法句";
    kindExpanded = false;
    kindPanelNode.hidden = true;
    renderKindOptions();
    voiceStatusNode.textContent = "可直接说一句“为什么划它”。";
    activeTags = new Set();
    clearTagsCollapseTimer();
    tagsExpanded = false;
    taxonomyNode.hidden = true;
    updateTagSummary();
    renderTaxonomy();
  }

  function getSpeechRecognitionConstructor() {
    return window.SpeechRecognition || window.webkitSpeechRecognition || null;
  }

  function setVoiceState(listening, statusText) {
    isVoiceListening = listening;
    voiceButton.textContent = listening ? "停止录音" : "语音输入";
    voiceButton.classList.toggle("recording", listening);
    voiceStatusNode.textContent = statusText;
  }

  function formatVoiceText(base, finalText, interimText) {
    const parts = [];
    if (base.trim()) {
      parts.push(base.trim());
    }
    if (finalText.trim()) {
      parts.push(finalText.trim());
    }
    if (interimText.trim()) {
      parts.push(interimText.trim());
    }
    return parts.join(base.trim() ? "\n" : "");
  }

  function startVoiceInput() {
    const Recognition = getSpeechRecognitionConstructor();
    if (!Recognition) {
      showToast("这个浏览器暂不支持内置语音输入。后面我们可以接你的本地录音转写服务。");
      return;
    }
    if (isVoiceListening) {
      return;
    }
    voiceBaseReason = reasonNode.value.trim();
    voiceFinalText = "";
    recognition = new Recognition();
    recognition.lang = "zh-CN";
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;
    recognition.onstart = () => {
      setVoiceState(true, "正在听，你可以直接说理由。");
    };
    recognition.onresult = event => {
      let interimText = "";
      for (let index = event.resultIndex; index < event.results.length; index += 1) {
        const transcript = (event.results[index][0]?.transcript || "").trim();
        if (!transcript) {
          continue;
        }
        if (event.results[index].isFinal) {
          voiceFinalText = `${voiceFinalText}${transcript}`;
        } else {
          interimText = `${interimText}${transcript}`;
        }
      }
      reasonNode.value = formatVoiceText(voiceBaseReason, voiceFinalText, interimText);
      voiceStatusNode.textContent = interimText ? "正在识别..." : "已转写，继续说或点停止录音。";
    };
    recognition.onerror = event => {
      const messages = {
        "not-allowed": "浏览器没有麦克风权限。请允许麦克风后再试。",
        "no-speech": "没有听到声音，可以再点一次语音输入。",
        "audio-capture": "没有检测到麦克风。",
        "network": "语音识别服务暂时不可用。"
      };
      setVoiceState(false, messages[event.error] || "语音输入中断，可以再试一次。");
    };
    recognition.onend = () => {
      if (isVoiceListening) {
        setVoiceState(false, reasonNode.value.trim() ? "语音已停止，文本已放进理由框。" : "语音已停止。");
      }
    };
    try {
      recognition.start();
    } catch (_error) {
      setVoiceState(false, "语音输入没有启动成功，可以再点一次。");
    }
  }

  function stopVoiceInput() {
    if (!recognition) {
      setVoiceState(false, "可直接说一句“为什么划它”。");
      return;
    }
    try {
      recognition.stop();
    } catch (_error) {
      // ignore stop errors from already-ended sessions
    }
    recognition = null;
    setVoiceState(false, reasonNode.value.trim() ? "语音已停止，文本已放进理由框。" : "可直接说一句“为什么划它”。");
  }

  function toggleVoiceInput() {
    if (isVoiceListening) {
      stopVoiceInput();
      return;
    }
    startVoiceInput();
  }

  function openPanelWithCurrentSelection() {
    if (!selectedText) {
      showToast("没拿到选中文字。请重新选中一句，再点黑色菜单旁边的“理由”。");
      return;
    }
    const info = getSelectionInfo();
    if (info) {
      rememberSelection(info);
    }
    hideTrigger();
    hideDock();
    resetPanel();
    quoteNode.textContent = selectedText;
    panel.style.display = "block";
    positionElement(panel, selectionRectForPanel());
    reasonNode.focus();
  }

  async function resolveSelectionForPanel() {
    const info = getSelectionInfo();
    if (info) {
      rememberSelection(info);
      return true;
    }

    const toolbar = lastToolbar || findWereadToolbar();
    if (toolbar) {
      lastToolbar = toolbar;
      const copied = await copySelectionFromWereadToolbar();
      if (copied?.text) {
        rememberSelection(copied);
        return true;
      }
    }

    if (selectedText) {
      return true;
    }

    const snapshot = await getCachedSelection();
    if (snapshot?.text) {
      selectedText = snapshot.text;
      selectedRect = snapshot.rect || toolbarRectFallback();
      lastSelectionAt = snapshot.createdAt || Date.now();
      return true;
    }

    return false;
  }

  async function showPanel() {
    const resolved = await resolveSelectionForPanel();
    if (!resolved) {
      showToast("没拿到选中文字。请重新选中一句，或先点微信读书“复制”后再点“理由”。");
      return;
    }
    await autoHighlightSelection();
    openPanelWithCurrentSelection();
  }

  function closePanel() {
    stopVoiceInput();
    panel.style.display = "none";
    syncDockWithWereadToolbar();
  }

  function showToast(message) {
    toast.textContent = message;
    toast.style.display = "block";
    window.clearTimeout(showToast.timer);
    showToast.timer = window.setTimeout(() => {
      toast.style.display = "none";
    }, 2400);
  }

  function guessBookTitle() {
    const candidates = [
      document.querySelector(".readerTopBar_title"),
      document.querySelector(".app_content .title"),
      document.querySelector("h1"),
      document.querySelector("title")
    ];
    for (const node of candidates) {
      const text = (node?.textContent || "").trim();
      if (text) {
        return text.replace("微信读书", "").replace(/[-_｜|]\s*$/, "").trim();
      }
    }
    return document.title || "";
  }

  function guessChapterTitle() {
    const selectors = [
      ".readerChapterContent_title",
      ".chapterTitle",
      "h2",
      "h3"
    ];
    for (const selector of selectors) {
      const node = document.querySelector(selector);
      const text = (node?.textContent || "").trim();
      if (text && text.length <= 80) {
        return text;
      }
    }
    return "";
  }

  function readNotes(callback) {
    chrome.storage.local.get({ [STORAGE_KEY]: [] }, result => {
      callback(Array.isArray(result[STORAGE_KEY]) ? result[STORAGE_KEY] : []);
    });
  }

  function saveNote() {
    stopVoiceInput();
    const reason = reasonNode.value.trim();
    if (!reason) {
      showToast("给这条划线补一句理由，再保存。");
      reasonNode.focus();
      return;
    }
    const note = {
      id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
      quote: selectedText,
      reason,
      kind: kindNode.value,
      tags: Array.from(activeTags),
      tagGroups: selectedTagGroups(),
      portfolioUse: useNode.value.trim(),
      bookTitle: guessBookTitle(),
      chapterTitle: guessChapterTitle(),
      pageTitle: document.title,
      url: location.href,
      createdAt: new Date().toISOString()
    };
    readNotes(notes => {
      notes.unshift(note);
      chrome.storage.local.set({ [STORAGE_KEY]: notes }, () => {
        closePanel();
        showToast("已保存：这条划线现在有作品集线索了。");
      });
    });
  }

  document.addEventListener("mouseup", () => {
    window.setTimeout(() => {
      if (panel.style.display === "block") {
        return;
      }
      const info = getSelectionInfo();
      if (info && info.text.length >= 2) {
        showTrigger(info);
      }
      syncDockWithWereadToolbar();
    }, 60);
  }, true);

  document.addEventListener("selectionchange", () => {
    window.setTimeout(() => {
      getSelectionInfo();
      syncDockWithWereadToolbar();
    }, 60);
  }, true);

  document.addEventListener("keydown", event => {
    if (event.key === "Escape") {
      closePanel();
      hideTrigger();
      hideDock();
    }
    if (event.altKey && event.shiftKey && event.key.toLowerCase() === "y") {
      event.preventDefault();
      showPanel();
    }
  }, true);

  document.addEventListener("scroll", () => {
    if (panel.style.display !== "block") {
      hideTrigger();
      window.setTimeout(syncDockWithWereadToolbar, 40);
    }
  }, true);

  trigger.addEventListener("click", showPanel);
  function prepareDockClick(event) {
    event.preventDefault();
    event.stopPropagation();
    getSelectionInfo();
  }
  dock.addEventListener("pointerdown", prepareDockClick, true);
  dock.addEventListener("mousedown", prepareDockClick, true);
  dock.addEventListener("click", event => {
    event.preventDefault();
    event.stopPropagation();
    showPanel();
  }, true);

  panel.addEventListener("click", event => {
    const actionNode = event.target?.closest?.("[data-action]");
    const action = actionNode?.dataset?.action;
    if (action === "close") {
      closePanel();
    }
    if (action === "save") {
      saveNote();
    }
    if (action === "voice") {
      toggleVoiceInput();
    }
    if (action === "toggle-tags") {
      toggleTags();
    }
    if (action === "toggle-kind") {
      toggleKindPanel();
    }
    if (action === "add-kind") {
      addKindOption();
    }
    if (action === "rename-kind") {
      renameKindOption();
    }
    if (action === "delete-kind") {
      deleteKindOption();
    }
    if (action === "clear-kind-selection") {
      clearKindSelection();
    }
    if (action === "collapse-kind") {
      collapseKindPanel();
    }
    if (action === "add-tag") {
      addTagToCurrentGroup();
    }
    if (action === "rename-group") {
      renameCurrentGroup();
    }
    if (action === "add-group") {
      addGroup();
    }
    if (action === "delete-group") {
      deleteCurrentGroup();
    }
    if (action === "clear-group-selection") {
      clearCurrentGroupSelection();
    }
    if (action === "collapse-tags") {
      collapseTagsPanel();
    }
  });

  newTagNode.addEventListener("keydown", event => {
    if (event.key === "Enter") {
      event.preventDefault();
      addTagToCurrentGroup();
    }
  });

  newKindNode.addEventListener("keydown", event => {
    if (event.key === "Enter") {
      event.preventDefault();
      addKindOption();
    }
  });

  kindNameNode.addEventListener("keydown", event => {
    if (event.key === "Enter") {
      event.preventDefault();
      renameKindOption();
    }
  });

  groupNameNode.addEventListener("keydown", event => {
    if (event.key === "Enter") {
      event.preventDefault();
      renameCurrentGroup();
    }
  });

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.type === "WHYHL_PING") {
      sendResponse({ ok: true, loaded: true });
      return true;
    }
    if (message?.type === "WHYHL_CAPTURE_SELECTION") {
      showPanel();
      sendResponse({ ok: true });
      return true;
    }
    return false;
  });

  const observer = new MutationObserver(() => {
    window.clearTimeout(syncDockWithWereadToolbar.timer);
    syncDockWithWereadToolbar.timer = window.setTimeout(syncDockWithWereadToolbar, 80);
  });
  observer.observe(document.documentElement, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["style", "class"]
  });

  loadTagGroups();
  loadKindOptions();
  window.setInterval(syncDockWithWereadToolbar, 700);
})();
