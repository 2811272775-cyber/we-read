const WEREAD_ORIGIN = "https://weread.qq.com/";

function isWereadTab(tab) {
  return Boolean(tab?.id && tab?.url && tab.url.startsWith(WEREAD_ORIGIN));
}

function queryActiveTab() {
  return new Promise(resolve => {
    chrome.tabs.query({ active: true, currentWindow: true }, tabs => {
      resolve(tabs[0]);
    });
  });
}

function executeScript(options) {
  return new Promise((resolve, reject) => {
    chrome.scripting.executeScript(options, result => {
      const error = chrome.runtime.lastError;
      if (error) {
        reject(new Error(error.message));
        return;
      }
      resolve(result);
    });
  });
}

function insertCss(options) {
  return new Promise((resolve, reject) => {
    chrome.scripting.insertCSS(options, () => {
      const error = chrome.runtime.lastError;
      if (error) {
        reject(new Error(error.message));
        return;
      }
      resolve();
    });
  });
}

function sendTabMessage(tabId, message) {
  return new Promise((resolve, reject) => {
    chrome.tabs.sendMessage(tabId, message, response => {
      const error = chrome.runtime.lastError;
      if (error) {
        reject(new Error(error.message));
        return;
      }
      resolve(response);
    });
  });
}

async function ensureContentScript(tabId) {
  let checkResult = [];
  try {
    checkResult = await executeScript({
      target: { tabId },
      func: () => Boolean(window.__whyHighlightLoaded)
    });
  } catch (_error) {
    checkResult = [];
  }

  if (checkResult[0]?.result) {
    return;
  }

  await insertCss({
    target: { tabId },
    files: ["content.css"]
  });

  await executeScript({
    target: { tabId },
    files: ["content.js"]
  });
}

async function captureActiveSelection() {
  const tab = await queryActiveTab();
  if (!isWereadTab(tab)) {
    return {
      ok: false,
      reason: "请先打开微信读书网页版阅读页，再使用划线理由助手。"
    };
  }

  await ensureContentScript(tab.id);
  await sendTabMessage(tab.id, { type: "WHYHL_CAPTURE_SELECTION" });
  return { ok: true };
}

chrome.commands.onCommand.addListener(command => {
  if (command !== "capture-selection") {
    return;
  }
  captureActiveSelection().catch(error => {
    console.warn("划线理由助手启动失败：", error);
  });
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type !== "WHYHL_CAPTURE_ACTIVE_TAB") {
    return false;
  }
  captureActiveSelection()
    .then(sendResponse)
    .catch(error => {
      sendResponse({ ok: false, reason: error.message || "助手启动失败，请刷新页面后再试。" });
    });
  return true;
});
