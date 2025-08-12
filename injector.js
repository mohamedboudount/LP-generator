(async function () {
  const ask = (label, def="") => {
    const v = prompt(label, def);
    if (v === null) throw "cancelled";
    return v.trim();
  };

  try {
    const product = ask("Product name?");
    const problem = ask("Main problem it solves?");
    const lang    = ask("Language (en/ar/fr/de)?", "en");

    // --- REAL MODE: call your generator (returns { html })
    const r = await fetch("https://lp-gen.contact-121.workers.dev/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ product, problem, lang })
    });
    if (!r.ok) throw new Error("Generator error");
    const { html } = await r.json();
    if (!html) throw new Error("No HTML returned");

    const trySet = (el, html) => {
      if (!el) return false;
      if (el.tagName === "TEXTAREA") { el.value = html; el.dispatchEvent(new Event("input",{bubbles:true})); return true; }
      if (el.getAttribute("contenteditable") === "true") { el.innerHTML = html; el.dispatchEvent(new Event("input",{bubbles:true})); return true; }
      return false;
    };

    // Shopify classic
    let ok = trySet(document.querySelector('textarea[name="page[body_html]"]'), html);
    // Shopify rich editor
    if (!ok) ok = trySet(document.querySelector('[contenteditable="true"][role="textbox"]'), html);
    // Builders in iframes (GemPages/PageFly/Webflow)
    if (!ok) {
      for (const f of document.querySelectorAll("iframe")) {
        try {
          const doc = f.contentDocument || f.contentWindow?.document;
          if (!doc) continue;
          ok = trySet(doc.querySelector('textarea, [contenteditable="true"][role="textbox"]'), html);
          if (ok) break;
        } catch {}
      }
    }

    if (!ok) {
      await navigator.clipboard.writeText(html);
      alert("Landing HTML copied ✅\nPaste it into your editor’s HTML block.");
    } else {
      alert("Landing inserted ✅\nAdd visuals, then publish.");
    }
  } catch (e) {
    if (e === "cancelled") return;
    alert("Something went wrong. Refresh and try again.");
  }
})();
