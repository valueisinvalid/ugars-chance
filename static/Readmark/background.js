// Read just the tab on which the user clicked the toolbar action.
chrome.action.onClicked.addListener(async (tab) => {
  let view = "";
  if (tab.url?.startsWith(chrome.runtime.getURL("reader.html"))) return;
  if (
    /^https?:\/\/(www\.)?(aeon\.co|theconversation\.com|quantamagazine\.org|themarginalian\.org|gatesnotes\.com)\//i.test(
      tab.url || "",
    )
  ) {
    view = "noarticle";
    try {
      const target = { tabId: tab.id };
      await chrome.scripting.executeScript({ target, files: ["capture.js"] });
      const [{ result }] = await chrome.scripting.executeScript({
        target,
        func: () => globalThis.readmarkCapture(),
      });
      if (result?.text) {
        const id = "story:" + result.url;
        const previous = (await chrome.storage.local.get(id))[id];
        if (!previous) {
          try {
            await chrome.storage.local.set({
              [id]: { ...result, id, saved: Date.now() },
            });
          } catch {
            view = "full";
          }
        }
        if (view !== "full") view = encodeURIComponent(id);
      }
    } catch {
      view = "noarticle";
    }
  }
  await chrome.tabs.create({
    url: chrome.runtime.getURL("reader.html") + "#" + view,
  });
});
