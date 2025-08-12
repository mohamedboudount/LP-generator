export default {
  async fetch(request, env) {
    const CORS = {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "POST,OPTIONS",
      "Access-Control-Allow-Headers": "*"
    };
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });

    const url = new URL(request.url);
    if (url.pathname !== "/generate") return new Response("Use POST /generate", { status: 404, headers: CORS });
    if (request.method !== "POST") return new Response("POST only", { status: 405, headers: CORS });

    // ===== 1) Read inputs
    const body = await request.json().catch(() => ({}));
    const product = (body.product || "").toString().slice(0, 160);
    const problem = (body.problem || "").toString().slice(0, 220);
    const lang    = (body.lang || "en").toString().slice(0, 5).toLowerCase();
    const mode    = (body.mode || "strict").toString(); // strict = compliance-safe wording
    const dir     = ["ar","fa","he","ur"].includes(lang) ? "rtl" : "ltr";

    // ===== 2) Fetch your HTML template from GitHub (raw URL)
    // Replace this with YOUR raw file URL after you upload template.html to your repo.
    const TEMPLATE_URL = "https://raw.githubusercontent.com/YOUR_GITHUB_USERNAME/YOUR_REPO/main/template.html";

    const tplRes = await fetch(TEMPLATE_URL);
    if (!tplRes.ok) {
      return new Response(JSON.stringify({ error: "TEMPLATE_FETCH_FAILED", details: tplRes.status }), {
        status: 500,
        headers: { ...CORS, "Content-Type": "application/json" }
      });
    }
    let template = await tplRes.text();

    // ===== 3) Ask AI for copy (JSON only). If it fails, build a safe fallback.
    const esc = (s = "") => s.replace(/[&<>"]/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[m]));

    let copy;
    try {
      if (!env.OPENAI_API_KEY) throw new Error("NO_KEY");
      const prompt = `Return ONLY valid JSON with keys: 
{ "headline":"", "subheadline":"", "cta":"" }
Rules:
- Language: ${lang}
- Product: ${product}
- Problem: ${problem}
- ${mode === "strict" ? "Avoid medical/curative claims. Use soft wording: support, may help, can aid." : "Be persuasive but factual."}
- Keep it specific, concise, and concrete. No fluff.`;

      const ai = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${env.OPENAI_API_KEY}`
        },
        body: JSON.stringify({
          model: "gpt-4o-mini",
          temperature: 0.7,
          max_tokens: 250,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: "You are a direct-response copywriter. Output JSON only." },
            { role: "user", content: prompt }
          ]
        })
      });

      if (!ai.ok) throw new Error(`AI_HTTP_${ai.status}`);
      const data = await ai.json();
      const content = data?.choices?.[0]?.message?.content;
      if (!content) throw new Error("AI_EMPTY");
      copy = JSON.parse(content);
      if (!copy?.headline) throw new Error("AI_INVALID");
    } catch {
      copy = {
        headline: product || "Your Product",
        subheadline: problem || "Describe the main outcome in one concise sentence.",
        cta: lang === "ar" ? "اشترِ الآن" : "Buy Now"
      };
    }

    // ===== 4) Build the JSON config to inject into <script id="lp-config">
    const cfg = {
      cta_target: "#cod-form",
      lang,
      rtl: dir === "rtl",
      product_name: product || (lang === "ar" ? "المنتج" : "Product"),
      headline: copy.headline || "",
      subheadline: copy.subheadline || "",
      cta_text: copy.cta || (lang === "ar" ? "اشترِ الآن" : "Buy Now")
      // NOTE: We keep all other sections from your static HTML/defaults.
      // The page scripts only update fields that exist in cfg; everything else stays as in your HTML.
    };

    // Serialize safely so </script> cannot terminate the block.
    const cfgJson = JSON.stringify(cfg).replace(/<\/script>/gi, "<\\/script>");

    // ===== 5) Inject the config JSON into the template
    // Your template.html must contain the marker __CFG__ inside the <script id="lp-config" type="application/json"> block.
    // (See the template.html below.)
    let html = template.replace("__CFG__", cfgJson);

    // ===== 6) Return final HTML for the bookmarklet to paste
    return new Response(JSON.stringify({ html }), { headers: { ...CORS, "Content-Type": "application/json" } });
  }
}


/* ---------------------------
   template.html (PUT IN GITHUB)
   ---------------------------
   1) Create a file named template.html in your repo (root of main).
   2) Paste ALL of your landing HTML inside it.
   3) IMPORTANT: In the <script id="lp-config" type="application/json"> block,
      REPLACE the entire JSON with the placeholder: __CFG__
   4) Publish the raw URL in TEMPLATE_URL above.

   Here is your template.html with that single change applied:
*/

/* --- START OF template.html CONTENT --- */
/*
<!doctype html>
<html>
  <head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head>
  <body>

<div id="lp-one" dir="ltr" aria-label="Premium Clinical Landing">
    <!-- ===== CONTENT CONFIG (EDIT ONLY THE JSON VALUES) ===== -->
<script id="lp-config" type="application/json">__CFG__</script>


<!-- Safety banner (auto shown if JSON invalid) -->
<div id="lp-config-error" style="display:none;position:sticky;top:0;z-index:9999;background:#ffecec;color:#b00020;padding:10px 14px;font-weight:600;border-bottom:1px solid #f5b5b5;">
  Content config error – using last working content. Please check the JSON values you edited.
</div>

  <style>
    /* ===== BRAND TOKENS ===== */
    #lp-one{
      --bg:#ffffff;
      --bg-alt:#F8FAF9;
      --panel:#ffffff;
      --text:#000000;            /* headings */
      --body:#4A4A4A;            /* body copy */
      --muted:#6A6F78;
      --cta:#1FA64B;
      --cta-hover:#188c3f;
      --neon:#B4FF00;            /* micro-accents */
      --radius:16px; --max:1120px;
      font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;
      color:var(--body); background:var(--bg);
    }
    #lp-one *{box-sizing:border-box}
    #lp-one .container{max-width:var(--max);margin-inline:auto;padding-inline:16px}
    #lp-one .section{padding:36px 0;opacity:0;transform:translateY(28px);transition:opacity .6s ease,transform .6s ease;background:var(--bg)}
    #lp-one .section.alt{background:var(--bg-alt)}
    #lp-one .visible{opacity:1;transform:translateY(0)}
    #lp-one h1,#lp-one h2,#lp-one h3{color:var(--text);margin:0 0 8px;font-weight:700;letter-spacing:.2px}
    #lp-one h1{font-size:clamp(1.6rem,3.4vw,2.6rem)}
    #lp-one h2{font-size:clamp(1.2rem,2.2vw,1.6rem);position:relative;padding-bottom:6px}
    /* micro accent underline */
    #lp-one h2::after{content:"";position:absolute;left:0;bottom:0;width:36px;height:3px;border-radius:2px;background:var(--neon)}
    #lp-one p{margin:6px 0;color:var(--body);line-height:1.55}
    #lp-one .card{background:var(--panel);border:1px solid rgba(0,0,0,.06);border-radius:var(--radius);box-shadow:0 8px 28px rgba(0,0,0,.06)}
    #lp-one .row{display:flex;gap:12px;flex-wrap:wrap}
    #lp-one .btn{
      background:var(--cta);color:#fff;border:none;border-radius:999px;padding:12px 18px;
      font-weight:700;cursor:pointer;box-shadow:0 8px 18px rgba(31,166,75,.18);
      transition:transform .15s ease,box-shadow .15s ease,background .15s ease;
    }
    #lp-one .btn:hover{background:var(--cta-hover);transform:translateY(-1.5px);box-shadow:0 10px 22px rgba(31,166,75,.25)}
    #lp-one .btn.ghost{background:#fff;color:var(--text);border:1px solid rgba(0,0,0,.08)}
    #lp-one .pill{padding:.35rem .6rem;border-radius:999px;border:1px solid rgba(0,0,0,.08);background:#fff;color:var(--muted);font-size:.8rem}
    #lp-one :focus-visible{outline:none;box-shadow:0 0 0 3px rgba(31,166,75,.25)}

    /* ===== HERO (tilt + orbits) ===== */
    #lp-one .hero{padding-top:42px;padding-bottom:20px;background:
      radial-gradient(700px 380px at 50% -10%, #eaf6ee 0%, transparent 60%)}
    #lp-one .hero .wrap{display:grid;grid-template-columns:1fr 1fr;gap:24px;align-items:center}
    @media(max-width:900px){#lp-one .hero .wrap{grid-template-columns:1fr}}
    #lp-one .tilt-3d{perspective:900px;position:relative;display:inline-block}
    #lp-one .center-img{position:relative;will-change:transform;transform-style:preserve-3d;transition:transform .18s ease-out;width:min(320px,82%);margin:auto}
    #lp-one .center-img img{width:100%;height:auto;border-radius:14px;box-shadow:0 14px 38px rgba(0,0,0,.12)}
    #lp-one .glow{position:absolute;inset:-10%;background:radial-gradient(circle, rgba(31,166,75,.28) 0%, transparent 65%);filter:blur(26px);z-index:-1;border-radius:24px}
    #lp-one .orbit{position:absolute;top:50%;left:50%;width:380px;height:380px;margin:-190px 0 0 -190px;animation:lp-rotate 22s linear infinite}
    @keyframes lp-rotate{to{transform:rotate(360deg)}}
    #lp-one .chip{
      position:absolute;transform:translate(-50%,-50%);background:#fff;border-radius:999px;padding:6px 12px;
      box-shadow:0 6px 16px rgba(0,0,0,.08);font-size:.85rem;cursor:pointer;
      outline:2px solid transparent; transition:outline-color .2s ease, box-shadow .2s ease;
    }
    #lp-one .chip:hover{outline-color:rgba(180,255,0,.8);box-shadow:0 10px 22px rgba(0,0,0,.12)} /* neon echo */
    #lp-one .chip:nth-child(1){top:0%;left:50%}#lp-one .chip:nth-child(2){top:20%;left:92%}#lp-one .chip:nth-child(3){top:80%;left:92%}#lp-one .chip:nth-child(4){top:100%;left:50%}#lp-one .chip:nth-child(5){top:80%;left:8%}
    #lp-one .chip::after{content:attr(data-tip);position:absolute;inset:auto auto calc(100% + 8px) 50%;transform:translateX(-50%);background:#111;color:#fff;font-size:.75rem;padding:6px 8px;border-radius:6px;opacity:0;pointer-events:none;transition:opacity .15s ease}
    #lp-one .chip:hover::after{opacity:1}
    #lp-one .motion-btn{position:absolute;top:6px;right:6px;font-size:.78rem;padding:6px 10px;border-radius:999px;border:1px solid rgba(0,0,0,.12);background:#fff;color:var(--cta);box-shadow:0 4px 12px rgba(0,0,0,.06)}
    #lp-one .hero h1{margin-top:4px}
    #lp-one .hero .badges{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}

    /* ===== SHIPPING STRIP ===== */
    #lp-one .ship-strip .inner{display:flex;justify-content:center;gap:12px;flex-wrap:wrap}
    #lp-one .ship-strip .tag{background:#fff;border:1px dashed rgba(0,0,0,.12);padding:.35rem .6rem;border-radius:999px;color:var(--muted);font-size:.8rem}

    /* ===== EFFECTS SLIDER ===== */
    #lp-one .effects{padding:18px}
    #lp-one .effects .range{width:100%;accent-color:var(--cta)} /* progress color -> CTA green */
    #lp-one .effects .meta{display:flex;justify-content:space-between;align-items:center;margin-bottom:6px}

    /* ===== EXPERT ===== */
    #lp-one .expert{display:flex;gap:14px;align-items:center;padding:16px}
    #lp-one .expert img{width:56px;height:56px;border-radius:999px;object-fit:cover}
    #lp-one .sig{width:120px;height:32px;opacity:.9}

    /* ===== LAB (glass) ===== */
    #lp-one .lab{padding:16px;background:linear-gradient(180deg, rgba(255,255,255,.75), rgba(255,255,255,.55));backdrop-filter:blur(8px)}
    #lp-one .badge{display:inline-flex;align-items:center;gap:8px;padding:.45rem .7rem;border-radius:999px;border:1px solid rgba(0,0,0,.12);background:#fff;margin:6px 6px 0 0}
    /* tiny neon pips */
    #lp-one .badge::before{content:"";width:8px;height:8px;border-radius:999px;background:var(--neon)}

    /* ===== PROOF BARS ===== */
    #lp-one .proof{padding:18px}
    #lp-one .bar{height:12px;background:rgba(0,0,0,.08);border-radius:999px;overflow:hidden}
    #lp-one .fill{height:100%;width:0%;background:var(--cta);transition:width 1.1s ease} /* unified green */

    /* ===== HOW IT WORKS ===== */
    #lp-one .steps{display:grid;gap:12px}
    #lp-one .step{padding:14px;border:1px dashed rgba(0,0,0,.12);border-radius:12px}
    #lp-one .step svg path{stroke:currentColor;stroke-width:2;fill:none;stroke-dasharray:320;stroke-dashoffset:320;transition:stroke-dashoffset 1s ease}
    #lp-one .step.revealed svg path{stroke-dashoffset:0}

    /* ===== RATINGS ===== */
    #lp-one .ratings .dist{display:grid;gap:8px;margin-top:10px}
    #lp-one .meter{flex:1;height:10px;background:rgba(0,0,0,.08);border-radius:999px;overflow:hidden}
    #lp-one .meter i{display:block;height:100%;width:0;background:linear-gradient(90deg,#7ee8fa,#80ff72);transition:width .9s ease} /* keep distinct from CTA */

    #lp-one .thumbs{display:flex;gap:8px;overflow:auto;padding:6px 2px}
    #lp-one .thumbs img{width:84px;height:84px;border-radius:10px;object-fit:cover;flex:0 0 auto}

    /* ===== BUNDLE ===== */
    #lp-one .bundle .grid{display:grid;grid-template-columns:1fr 1fr;gap:14px;align-items:center}
    @media(max-width:760px){#lp-one .bundle .grid{grid-template-columns:1fr}}
    #lp-one .opts{display:flex;gap:8px;flex-wrap:wrap}
    #lp-one .opts button{border-radius:12px;padding:.55rem .8rem;border:1px solid rgba(0,0,0,.12);background:#fff}
    #lp-one .opts button[aria-pressed="true"]{box-shadow:0 0 0 3px rgba(31,166,75,.25);border-color:var(--cta)}
    #lp-one .price{font-size:1.4rem;font-weight:800;color:var(--text)}
    #lp-one .mini{display:flex;align-items:center;gap:10px}

    /* ===== UGC REEL ===== */
    #lp-one .reel{display:flex;gap:10px;overflow:auto;scroll-snap-type:x mandatory}
    #lp-one .reel video{width:220px;height:392px;border-radius:14px;object-fit:cover;scroll-snap-align:start}

    /* ===== TABS ===== */
    #lp-one .tablist{display:flex;gap:8px;flex-wrap:wrap}
    #lp-one .tablist button{padding:.5rem .8rem;border-radius:10px;border:1px solid rgba(0,0,0,.12);background:#fff}
    #lp-one .tablist button[aria-selected="true"]{box-shadow:0 0 0 3px rgba(31,166,75,.25);border-color:var(--cta)}
    #lp-one .tabpanel{margin-top:8px;color:var(--body)}

    /* ===== STICKY MINI-CART + THUMB CTA ===== */
    #lp-one .sticky{position:fixed;bottom:0;left:0;width:100%;background:#fff;border-top:1px solid rgba(0,0,0,.1);z-index:30;box-shadow:0 -8px 20px rgba(0,0,0,.06)}
    #lp-one .sticky .inner{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 12px}
    #lp-one .sticky img{width:42px;height:42px;border-radius:8px;object-fit:cover}
    #lp-one .progress{position:absolute;top:0;left:0;height:3px;background:var(--cta);width:0%} /* green progress */
    #lp-one .thumb-cta{position:fixed;right:14px;bottom:76px;z-index:31}

    /* ===== RTL ===== */
    [dir="rtl"] #lp-one .hero .wrap{direction:rtl}

    /* ===== Anchor offset so stickies don't cover the form ===== */
    #lp-one #cod-form { scroll-margin-top: 140px; }
  </style>

  <!-- ===== HERO ===== -->
  <section class="section hero">
    <div class="container">
      <div class="wrap">
        <div>
          <h1>Mohamed Boudount landing page</h1>
          <p>Clinically inspired daily formula designed to <b>help support</b> resilience, focus, and calm energy — without stimulants.</p>
          <div class="row" style="margin:10px 0 6px">
            <!-- Buy CTA → cod-form -->
            <button class="btn" type="button"
              onclick="(function(t){t&&t.scrollIntoView({behavior:'smooth',block:'start'});})(document.getElementById('cod-form'));return false;">
              Buy Now
            </button>
            <!-- Secondary CTA keeps section jump -->
            <button class="btn ghost" type="button"
              onclick="document.getElementById('effects')?.scrollIntoView({behavior:'smooth',block:'start'});">
              See How It Works
            </button>
          </div>
          <div class="badges"><span class="pill">Vegan</span><span class="pill">Non-GMO</span><span class="pill">Ships in 24h</span></div>
        </div>

        <div class="tilt-3d">
          <div class="center-img" id="heroCard">
            <div class="glow"></div>
            <img src="https://cdn.shopify.com/s/files/1/0720/0918/7513/files/81amTsqBVaL.webp?v=1754807142" alt="Product">
            <div class="orbit">
              <div class="chip" data-tip="May support stress resilience">Rhodiola</div>
              <div class="chip" data-tip="May help maintain calm energy">Ashwagandha</div>
              <div class="chip" data-tip="Supports immune health">Zinc</div>
              <div class="chip" data-tip="Supports energy metabolism">B-Complex</div>
              <div class="chip" data-tip="Helps muscle & nerve function">Magnesium</div>
            </div>
          </div>
          <button class="motion-btn" id="motionBtn" hidden>Enable motion</button>
        </div>
      </div>
    </div>
  </section>

  <!-- ===== SHIPPING STRIP (ALT BG) ===== -->
  <section class="section alt">
    <div class="container ship-strip">
      <div class="inner">
        <span class="tag">30-day guarantee</span>
        <span class="tag">Free returns</span>
        <span class="tag">Secure checkout</span>
      </div>
    </div>
  </section>

  <!-- ===== EFFECTS (WHITE) ===== -->
  <section class="section" id="effects">
    <div class="container card effects">
      <div class="meta"><h2>What you might notice</h2><span class="pill" id="effectLabel">Day 1</span></div>
      <input class="range" id="effectRange" type="range" min="0" max="3" step="1" value="0" aria-label="Effects over time">
      <p id="effectCopy">Day 1: May support a calmer baseline and fewer jitters.</p>
    </div>
  </section>

  <!-- ===== EXPERT (ALT BG) ===== -->
  <section class="section alt">
    <div class="container card expert">
      <img src="data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='120' height='120'><rect rx='60' width='100%' height='100%' fill='%2399a'/></svg>" alt="Expert headshot">
      <div>
        <strong style="color:var(--text)">Dr. Lina Hart, PhD</strong>
        <div style="color:var(--muted)">Nutritional Biochemistry • 12 yrs in clinical R&D</div>
        <p style="margin:.4rem 0 0">“Formulated to <b>support</b> stress pathways and micronutrient gaps without stimulants.”</p>
        <svg class="sig" viewBox="0 0 180 50" role="img" aria-label="Signature"><path d="M5 30 C 40 10, 80 45, 120 20 S 170 35, 175 18" fill="none" stroke="currentColor" stroke-width="2"></path></svg>
      </div>
    </div>
  </section>

  <!-- ===== LAB (WHITE) ===== -->
  <section class="section">
    <div class="container card lab">
      <h2>Third-party testing</h2>
      <div class="row">
        <span class="badge">Passed Heavy Metals</span>
        <span class="badge">Microbial: Compliant</span>
        <span class="badge">Allergen clean</span>
        <span class="badge">Batch QR on bottle</span>
      </div>
    </div>
  </section>

  <!-- ===== PROOF (ALT BG) ===== -->
  <section class="section alt">
    <div class="container card proof">
      <h2>Evidence-informed design</h2>
      <div class="row" style="flex-direction:column;gap:10px">
        <div>
          <div class="row" style="justify-content:space-between;color:var(--text)"><span>Stress Support</span><span>82%</span></div>
          <div class="bar" data-target="82"><i class="fill"></i></div>
        </div>
        <div>
          <div class="row" style="justify-content:space-between;color:var(--text)"><span>Focus</span><span>74%</span></div>
          <div class="bar" data-target="74"><i class="fill"></i></div>
        </div>
        <div>
          <div class="row" style="justify-content:space-between;color:var(--text)"><span>Sleep Quality</span><span>68%</span></div>
          <div class="bar" data-target="68"><i class="fill"></i></div>
        </div>
      </div>
      <div style="margin-top:10px"><button class="btn ghost" id="viewSources" type="button">View sources</button></div>
    </div>
    <div class="container card" id="sourcesDrawer" style="display:none;margin-top:12px;padding:14px">
      <h3 style="margin:0 0 6px;color:var(--text)">Evidence Links</h3>
      <ul style="padding-left:18px;line-height:1.6;color:var(--body)">
        <li>Ashwagandha & stress — PubMed</li>
        <li>Zinc & immune function — PubMed</li>
        <li>Rhodiola & fatigue — PubMed</li>
      </ul>
    </div>
  </section>

  <!-- ===== HOW IT WORKS (WHITE) ===== -->
  <section class="section">
    <div class="container card" style="padding:16px">
      <h2>How it works</h2>
      <div class="steps">
        <div class="step" data-step>
          <strong style="color:var(--text)">1. Adapt</strong>
          <svg viewBox="0 0 300 60" height="60"><path d="M10 50 C 80 10, 120 10, 290 50"/></svg>
          <p>Withania may help modulate HPA-axis responses.</p>
        </div>
        <div class="step" data-step>
          <strong style="color:var(--text)">2. Replete</strong>
          <svg viewBox="0 0 300 60" height="60"><path d="M10 30 L 110 30 L 210 10 L 290 30"/></svg>
          <p>Zinc + B-complex help cover gaps tied to fatigue.</p>
        </div>
        <div class="step" data-step>
          <strong style="color:var(--text)">3. Stabilize</strong>
          <svg viewBox="0 0 300 60" height="60"><path d="M10 10 Q 150 80 290 10"/></svg>
          <p>Simple routine increases adherence—consistency compounds benefits.</p>
        </div>
      </div>
    </div>
  </section>

  <!-- ===== RATINGS (ALT BG) ===== -->
  <section class="section alt">
    <div class="container card ratings" style="padding:16px">
      <div class="row" style="justify-content:space-between;align-items:center"><h2>Ratings</h2><strong style="color:var(--text)">4.7 ★</strong></div>
      <div class="dist">
        <div class="row"><span>5★</span><div class="meter"><i style="width:68%"></i></div><span class="pill">68%</span></div>
        <div class="row"><span>4★</span><div class="meter"><i style="width:22%"></i></div><span class="pill">22%</span></div>
        <div class="row"><span>3★</span><div class="meter"><i style="width:6%"></i></div><span class="pill">6%</span></div>
        <div class="row"><span>2★</span><div class="meter"><i style="width:3%"></i></div><span class="pill">3%</span></div>
        <div class="row"><span>1★</span><div class="meter"><i style="width:1%"></i></div><span class="pill">1%</span></div>
      </div>
      <div class="thumbs" style="margin-top:8px">
        <img src="https://picsum.photos/seed/r1/300/300" alt="Customer photo 1">
        <img src="https://picsum.photos/seed/r2/300/300" alt="Customer photo 2">
        <img src="https://picsum.photos/seed/r3/300/300" alt="Customer photo 3">
        <img src="https://picsum.photos/seed/r4/300/300" alt="Customer photo 4">
      </div>
    </div>
  </section>


  <!-- ===== BUNDLE (WHITE) ===== -->
  <section class="section" id="buy">
    <div class="container card bundle" style="padding:16px">
      <h2>Choose your bundle</h2>
      <div class="opts" role="tablist" aria-label="Bundle options">
        <button role="tab" aria-selected="true" aria-pressed="true" data-pack="1" data-price="39" data-compare="49" data-save="10">1-Pack</button>
        <button role="tab" aria-selected="false" aria-pressed="false" data-pack="3" data-price="99" data-compare="147" data-save="48">3-Pack</button>
        <button role="tab" aria-selected="false" aria-pressed="false" data-pack="6" data-price="174" data-compare="294" data-save="120">6-Pack</button>
      </div>

      <div class="grid" style="margin-top:10px">
        <div class="mini">
          <img alt="Mini product" src="https://cdn.shopify.com/s/files/1/0720/0918/7513/files/81amTsqBVaL.webp?v=1754807142" style="width:56px;height:56px;border-radius:10px">
          <div>
            <div><span class="price" id="price">$39</span> <s id="compare" style="color:var(--muted)">$49</s></div>
            <div class="pill">You save <span id="save">$10</span></div>
          </div>
        </div>
        <div class="row" style="justify-content:flex-end">
          <!-- Bundle CTA → cod-form -->
          <button class="btn" id="bundleCta" type="button"
            onclick="(function(t){t&&t.scrollIntoView({behavior:'smooth',block:'start'});})(document.getElementById('cod-form'));return false;">
            Buy 1-Pack
          </button>
          <!-- Subscribe CTA → cod-form -->
          <button class="btn ghost" type="button"
            onclick="(function(t){t&&t.scrollIntoView({behavior:'smooth',block:'start'});})(document.getElementById('cod-form'));return false;">
            Subscribe & save 15%
          </button>
        </div>
      </div>
    </div>
  </section>

  <!-- ===== UGC (ALT BG) ===== -->
  <section class="section alt">
    <div class="container card" style="padding:14px">
      <h2>Real people, real routines</h2>
      <div class="reel">
        <video muted playsinline autoplay loop preload="metadata" aria-label="UGC 1" src="https://cdn.coverr.co/videos/coverr-woman-smiling-while-using-her-phone-4361/1080p.mp4"></video>
        <video muted playsinline autoplay loop preload="metadata" aria-label="UGC 2" src="https://cdn.coverr.co/videos/coverr-young-man-in-an-urban-environment-7957/1080p.mp4"></video>
        <video muted playsinline autoplay loop preload="metadata" aria-label="UGC 3" src="https://cdn.coverr.co/videos/coverr-portrait-of-a-woman-using-phone-8351/1080p.mp4"></video>
      </div>
      <p style="font-size:.9rem">Clips are representative; results vary.</p>
    </div>
  </section>

  <!-- ===== TABS (WHITE) ===== -->
  <section class="section">
    <div class="container card" style="padding:16px">
      <h2>Ingredient Explorer</h2>
      <div class="tablist" role="tablist">
        <button role="tab" aria-selected="true" aria-controls="tab-benefits" id="tabBtn-benefits">Benefits</button>
        <button role="tab" aria-selected="false" aria-controls="tab-mechanism" id="tabBtn-mechanism">Mechanism</button>
        <button role="tab" aria-selected="false" aria-controls="tab-sourcing" id="tabBtn-sourcing">Sourcing</button>
      </div>
      <div id="tab-benefits" class="tabpanel" role="tabpanel">Helps support calm focus, daily energy, and sleep quality—without stimulants.</div>
      <div id="tab-mechanism" class="tabpanel" role="tabpanel" hidden>Adaptogens may modulate stress signaling; minerals & B-vitamins act as enzyme cofactors in energy metabolism.</div>
      <div id="tab-sourcing" class="tabpanel" role="tabpanel" hidden>Standardized herbal extracts; chelated minerals; manufactured in GMP facility with batch-level testing.</div>
    </div>
  </section>

  <!-- ===== FINAL CTA (ALT BG) ===== -->
  <section class="section alt">
    <div class="container card" style="padding:16px;text-align:center">
      <img src="https://cdn.shopify.com/s/files/1/0720/0918/7513/files/81amTsqBVaL.webp?v=1754807142" alt="Product" style="width:160px;height:auto;border-radius:12px;margin:6px auto 10px;display:block">
      <h2>Ready to feel the difference?</h2>
      <p>Backed by independent testing and a 30-day guarantee.</p>
      <!-- Final CTA → cod-form -->
      <button class="btn" type="button"
        onclick="(function(t){t&&t.scrollIntoView({behavior:'smooth',block:'start'});})(document.getElementById('cod-form'));return false;">
        Buy Now
      </button>
    </div>
  </section>

  <!-- ===== STICKY MINI-CART + THUMB CTA ===== -->
  <aside class="sticky" aria-label="Mini cart">
    <div class="progress" id="progressBar"></div>
    <div class="inner container">
      <div class="mini"><img src="https://cdn.shopify.com/s/files/1/0720/0918/7513/files/81amTsqBVaL.webp?v=1754807142" alt=""><div><strong id="miniPrice" style="color:var(--text)">$39</strong><div style="font-size:.85rem;color:var(--muted)">You’re <span id="progressPct">0</span>% through page</div></div></div>
      <!-- Mini CTA → cod-form -->
      <button class="btn" id="miniCta" type="button"
        onclick="(function(t){t&&t.scrollIntoView({behavior:'smooth',block:'start'});})(document.getElementById('cod-form'));return false;">
        Buy Now
      </button>
    </div>
  </aside>

  <div class="thumb-cta">
    <!-- Thumb Quick Add → cod-form -->
    <button class="btn" type="button"
      onclick="(function(t){t&&t.scrollIntoView({behavior:'smooth',block:'start'});})(document.getElementById('cod-form'));return false;">
      Quick Add
    </button>
  </div>

  <!-- ===== INTERACTIONS (no global scroll code) ===== -->
  <script>
  (function(){
    const root=document.getElementById('lp-one'); const $=(s,sc=root)=>sc.querySelector(s); const $$=(s,sc=root)=>Array.from(sc.querySelectorAll(s));

    // Reveal on scroll
    const io=new IntersectionObserver(es=>{es.forEach(e=>{ if(e.isIntersecting){ e.target.classList.add('visible'); io.unobserve(e.target);} });},{threshold:.15});
    $$('.section').forEach(s=> io.observe(s));

    // Effects slider
    const stages=[{l:'Day 1',t:'Day 1: May support a calmer baseline and fewer jitters.'},{l:'Week 1',t:'Week 1: May support steadier focus and daytime energy.'},{l:'Week 2',t:'Week 2: May support better sleep quality and recovery.'},{l:'Week 4',t:'Week 4: May support resilience and sustained routine benefits.'}];
    const range=$('#effectRange'), label=$('#effectLabel'), copy=$('#effectCopy'); range?.addEventListener('input',e=>{ const i=+e.target.value; label.textContent=stages[i].l; copy.textContent=stages[i].t; });

    // Proof bars
    const ioBars=new IntersectionObserver(es=>{ es.forEach(en=>{ if(en.isIntersecting){ const bar=en.target; bar.querySelector('.fill').style.width=bar.dataset.target+'%'; ioBars.unobserve(bar);} });},{threshold:.35});
    $$('.bar').forEach(b=> ioBars.observe(b));

    // Sources toggle
    const srcBtn=$('#viewSources'), srcDrawer=$('#sourcesDrawer'); srcBtn?.addEventListener('click',()=>{ srcDrawer.style.display = srcDrawer.style.display==='block'?'none':'block'; srcDrawer.scrollIntoView({behavior:'smooth'}); });

    // How it works - draw
    const ioSteps=new IntersectionObserver(es=>{ es.forEach(e=>{ if(e.isIntersecting){ e.target.classList.add('revealed'); ioSteps.unobserve(e.target);} });},{threshold:.4});
    $$('[data-step]').forEach(s=> ioSteps.observe(s));

    // Tabs
    const tabs=[{btn:'#tabBtn-benefits',panel:'#tab-benefits'},{btn:'#tabBtn-mechanism',panel:'#tab-mechanism'},{btn:'#tabBtn-sourcing',panel:'#tab-sourcing'}];
    tabs.forEach(({btn,panel})=> $(btn).addEventListener('click',()=>{ tabs.forEach(({btn,panel})=>{ $(btn).setAttribute('aria-selected','false'); $(panel).hidden=true; }); $(btn).setAttribute('aria-selected','true'); $(panel).hidden=false; }));

    // Bundle toggle
    const packBtns=$$('.opts button'); const priceEl=$('#price'), cmpEl=$('#compare'), saveEl=$('#save'), cta=$('#bundleCta'), miniPrice=$('#miniPrice'), miniCta=$('#miniCta');
    function setPack(b){ packBtns.forEach(x=>{ x.setAttribute('aria-selected','false'); x.setAttribute('aria-pressed','false');}); b.setAttribute('aria-selected','true'); b.setAttribute('aria-pressed','true'); const p=+b.dataset.price, cmp=+b.dataset.compare, sv=+b.dataset.save, pk=b.dataset.pack; priceEl.textContent=`$${p}`; cmpEl.textContent=`$${cmp}`; saveEl.textContent=`$${sv}`; cta.textContent=`Buy ${pk}-Pack`; miniPrice.textContent=`$${p}`; if(miniCta) miniCta.textContent=`Buy ${pk}-Pack`; }
    packBtns.forEach(b=> b.addEventListener('click',()=> setPack(b))); if(packBtns[0]) setPack(packBtns[0]);

    // Progress %
    const progressPct=$('#progressPct'), progressBar=$('#progressBar');
    function updateProgress(){ const h=document.body.scrollHeight - window.innerHeight; const pct=Math.max(0,Math.min(100, Math.round((window.scrollY / h)*100))); if(progressPct) progressPct.textContent=String(pct); if(progressBar) progressBar.style.width=pct+'%'; }
    updateProgress(); window.addEventListener('scroll', updateProgress, {passive:true}); window.addEventListener('resize', updateProgress);

    // HERO PARALLAX (cursor + gyro, safe)
    const container=$('.tilt-3d'), card=$('#heroCard'); if(container && card){
      const maxTilt=10; let rafId=null;
      const apply=(rx,ry)=>{ card.style.transform=`rotateX(${rx}deg) rotateY(${ry}deg) translateZ(18px)`; };
      const onPointer=(e)=>{ const r=container.getBoundingClientRect(); const dx=(e.clientX-(r.left+r.width/2))/(r.width/2); const dy=(e.clientY-(r.top+r.height/2))/(r.height/2); const rx=Math.max(-maxTilt,Math.min(maxTilt, dy*maxTilt)); const ry=Math.max(-maxTilt,Math.min(maxTilt, -dx*maxTilt)); cancelAnimationFrame(rafId); rafId=requestAnimationFrame(()=>apply(rx,ry)); };
      const reset=()=>{ cancelAnimationFrame(rafId); apply(0,0); };
      const reduce=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if(!reduce){ window.addEventListener('pointermove', onPointer, {passive:true}); container.addEventListener('mouseleave', reset); }
      const motionBtn=$('#motionBtn');
      function startGyro(){ window.addEventListener('deviceorientation', ev=>{ if(ev?.beta==null||ev?.gamma==null) return; const ry=Math.max(-maxTilt,Math.min(maxTilt, (ev.gamma/45)*maxTilt)); const rx=Math.max(-maxTilt,Math.min(maxTilt, (-ev.beta/60)*maxTilt)); cancelAnimationFrame(rafId); rafId=requestAnimationFrame(()=>apply(rx,ry)); }, true); }
      function maybe(){ const iOS= typeof DeviceMotionEvent!=='undefined' && typeof DeviceMotionEvent.requestPermission==='function'; if(iOS){ motionBtn.hidden=false; motionBtn.addEventListener('click', async()=>{ try{ const res=await DeviceMotionEvent.requestPermission(); if(res==='granted'){ startGyro(); motionBtn.hidden=true; } }catch(_){}}); } else { if('DeviceOrientationEvent' in window) startGyro(); } }
      maybe();
    }
  })();
  </script>

  <!-- ===== CONFIG RUNNER (waits for DOM, sets lang/rtl) ===== -->
  <script>
(function(){
  const safeText = v => (typeof v === 'string' ? v : String(v ?? ''));
  const $  = (s,sc=document)=>sc.querySelector(s);
  const $$ = (s,sc=document)=>Array.from(sc.querySelectorAll(s));

  function applyConfig(cfg){
    // Set lang/dir early
    const root = document.getElementById('lp-one');
    if (cfg.lang) root?.setAttribute('lang', cfg.lang);
    if (typeof cfg.rtl === 'boolean') root?.setAttribute('dir', cfg.rtl ? 'rtl' : 'ltr');

    // Headline/Subheadline
    const h1  = $('#lp-one .hero h1');
    const sub = $('#lp-one .hero p');
    if(h1)  h1.textContent  = safeText(cfg.headline || cfg.product_name || h1.textContent);
    if(sub) sub.textContent = safeText(cfg.subheadline || sub.textContent);

    // Primary CTAs (labels only)
    [
      $('#lp-one .hero .btn:not(.ghost)'),
      $('#bundleCta'),
      $('#miniCta'),
      $('#lp-one .thumb-cta .btn'),
      $('#lp-one .section.alt:last-of-type .btn')
    ].filter(Boolean).forEach(btn => btn.textContent = safeText(cfg.cta_text || 'Buy Now'));

    // (Other sections keep their defaults unless provided in cfg)
  }

  function runWhenReady(){
    let tries=60;
    (function wait(){
      const h1 = document.querySelector('#lp-one .hero h1');
      const jsonEl = document.getElementById('lp-config');
      if(h1 && jsonEl){
        try{
          const cfg = JSON.parse(jsonEl.textContent || '{}');
          applyConfig(cfg);
        }catch(e){
          console.error('Config parse error:', e);
          const b = document.getElementById('lp-config-error'); if(b) b.style.display='block';
        }
        return;
      }
      if(--tries>0) return setTimeout(wait,100);
      const b = document.getElementById('lp-config-error'); if(b) b.style.display='block';
    })();
  }

  if(document.readyState==='loading'){ document.addEventListener('DOMContentLoaded', runWhenReady); }
  else { runWhenReady(); }
})();
  </script>

  <!-- ===== I18N TEXT SWAPS ===== -->
  <script>
(function(){
  const cfgEl = document.getElementById('lp-config');
  if(!cfgEl) return;
  let cfg={}; try{ cfg = JSON.parse(cfgEl.textContent||'{}'); }catch(_){ return; }
  const t = cfg.i18n; if(!t) return;

  const $  = (s,sc=document)=>sc.querySelector(s);
  const $$ = (s,sc=document)=>Array.from(sc.querySelectorAll(s));
  const set = (sel, val) => { const el=$(sel); if(el && typeof val==='string') el.textContent = val; };

  // Example: hero secondary button text
  set('#lp-one .hero .btn.ghost', t.see_how);
})();
  </script>

  <!-- ===== RATINGS THUMBNAILS FROM JSON ===== -->
  <script>
(function(){
  function setRatingPhotos(cfg){
    if (!cfg || !Array.isArray(cfg.rating_photos) || !cfg.rating_photos.length) return;
    const imgs = document.querySelectorAll('#lp-one .ratings .thumbs img');
    imgs.forEach((img, i) => {
      const url = cfg.rating_photos[i];
      if (!url) return;
      const bust = url + (/?/.test(url) ? '&' : '?') + 'v=' + Date.now();
      img.src = bust;
    });
  }
  function run(){ 
    try {
      const cfg = JSON.parse(document.getElementById('lp-config')?.textContent || '{}');
      setRatingPhotos(cfg);
    } catch(_) {}
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', run);
  } else {
    run();
  }

  const tgt = document.querySelector('#lp-one .ratings .thumbs') || document.body;
  new MutationObserver(() => run()).observe(tgt, { childList:true, subtree:true });
})();
  </script>
</div>

  </body>
</html>
