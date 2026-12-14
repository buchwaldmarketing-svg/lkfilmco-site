"""Build the private Signature Collection pages.

  python3 tools/signature/build.py

Reads tools/signature/couples.json. Writes signature.html (generic) and
for/<slug>.html for each couple, plus the /for/<slug> rewrites in vercel.json.
Head, nav and footer are copied from rates.html so they stay in step with the site.
Every page is noindex and never goes in sitemap.xml.
"""
import html
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
CFG = json.loads((ROOT / "tools/signature/couples.json").read_text())
RATES = (ROOT / "rates.html").read_text()

GTAG = re.search(r"<!-- Google tag.*?</script>\s*<script>.*?</script>", RATES, re.S).group(0)
PIXEL = re.search(r"<!-- Meta Pixel -->.*?<!-- End Meta Pixel -->", RATES, re.S).group(0)
NAV = re.search(r"<nav>.*?</nav>", RATES, re.S).group(0)
NAV = NAV.replace('<a href="/contact" class="n-cta">Inquire</a>', '<a href="#official" class="n-cta">Book</a>')
FOOTER = re.search(r"<footer>.*?</footer>", RATES, re.S).group(0)

JOURNEY = [
    ("Getting ready", "The final getting-ready moments, beginning shortly before you put your dress on.", "j-ready", "Bride holding her bouquet", ""),
    ("First look", "The first time you see each other, quiet and unhurried.", "j-firstlook", "Bride wrapping her arms around the groom on a lawn", "If planned"),
    ("Ceremony", "The walk, the vows, the rings and the first kiss, covered in full.", "j-ceremony", "Couple's first kiss at the altar", ""),
    ("Portraits", "Time with the two of you, then your bridal party.", "j-portraits", "Bridal party laughing together outdoors", ""),
    ("Sunset", "A few minutes alone in the best light of the day.", "j-sunset", "Couple leaning on a fence in golden hour light", ""),
    ("First dances", "The song you picked and the people watching you dance to it.", "j-dance", "Couple's first dance in a full reception hall", ""),
    ("Speeches and toasts", "Every word from the people who know you best.", "j-toasts", "Family giving a toast at the reception", ""),
    ("Cake cutting", "A small moment that always turns into a big one.", "j-cake", "Couple cutting their wedding cake", ""),
    ("Reception", "The dance floor, the laughing, everyone who came for you.", "j-reception", "Guests dancing and laughing at the reception", ""),
    ("Grand exit", "The send off, the last look back and the drive away.", "j-exit", "Couple kissing during a confetti send off", "When the timeline allows"),
]
ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"]


def money(n):
    return f"${n:,.0f}"


def esc(s):
    return html.escape(str(s), quote=True)


def journey():
    out = []
    for i, (title, line, img, alt, tag) in enumerate(JOURNEY):
        wide = " wide" if img in ("j-ceremony", "j-reception") else ""
        t = f'<span class="tag">{tag}</span>' if tag else ""
        out.append(f'''<article class="sx-ch{wide} sx-in">
  <div class="sx-img"><img src="/exp/{img}.jpg" alt="{esc(alt)}" loading="lazy" decoding="async" width="1600" height="800"></div>
  <div class="sx-ch-txt"><span class="sx-ch-no">{ROMAN[i]}</span><h3>{title}{t}</h3><p>{line}</p></div>
</article>''')
    return "\n".join(out)


def deliverables(c):
    out = []
    for i, d in enumerate(c["deliverables"]):
        cls = " tall" if d.get("tall") else ""
        if d.get("img"):
            media = f'<div class="sx-img"><img src="{esc(d["img"])}" alt="{esc(d.get("alt", ""))}" loading="lazy" decoding="async"></div>'
        else:
            cls += " noimg"
            media = '<div></div>'
        when = f'<p class="when">{esc(d["when"])}</p>' if d.get("when") else ""
        link = f'<p class="when"><a href="{esc(d["link"])}">See a real one below</a></p>' if d.get("link") else ""
        out.append(f'''<div class="sx-d{cls} sx-in">
  {media}
  <div><span class="sx-d-no">{i + 1:02d}</span><h3>{esc(d["title"])}</h3><p>{esc(d["text"])}</p>{when}{link}</div>
</div>''')
    return "\n".join(out)


def gallery(c):
    g = c["gallery"]
    tiles = "".join(
        f'<div class="sx-gtile" style="background-image:url({esc(src)})"><span>{esc(name)}</span></div>'
        for src, name in zip(g["tiles"], g["films"])
    )
    screen = f'''<div class="sx-gscreen" style="background-image:url({esc(g["bg"])})"></div>
      <div class="sx-gtop"><i></i>lkfilmco</div>
      <div class="sx-gtitle">{esc(g["names"])}</div>'''
    films = "".join(f"<span>{esc(f)}</span>" for f in g["films"])
    url = g.get("url") or "#gallery-link-coming"
    if g.get("embed"):
        return f'''<section class="sx-real sx-sec" id="real">
  <div class="sx-wrap">
    <div class="sx-head sx-in">
      <p class="sx-lbl">Experience a real wedding</p>
      <h2 class="sx-h">{esc(g["names"])}<br><em>the full gallery</em></h2>
      <p class="sx-p">A highlight film is only part of it. This is the complete gallery {esc(g["names"]).replace(" +", " and")} received, exactly as it was delivered. Press play right here, or open it on your phone, laptop or TV.</p>
    </div>
    <div class="sx-embed sx-in">
      <iframe src="{esc(g["embed"])}" title="{esc(g["names"])} film gallery" loading="lazy" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen></iframe>
    </div>
    <p class="sx-embed-cta sx-in"><a class="sx-btn light" href="{esc(url)}" target="_blank" rel="noopener">Open the full gallery</a></p>
  </div>
</section>'''
    return f'''<section class="sx-real sx-sec" id="real">
  <div class="sx-wrap sx-real-grid">
    <div class="sx-real-txt sx-in">
      <p class="sx-lbl">Experience a real wedding</p>
      <h2 class="sx-h">{esc(g["names"])}<br><em>the full gallery</em></h2>
      <p class="sx-p">A highlight film is only part of it. This is the complete gallery {esc(g["names"]).replace(" +", " and")} received, exactly as it was delivered. Open it on your phone, your laptop or your TV.</p>
      <div class="sx-real-films">{films}</div>
      <a class="sx-btn light" href="{esc(url)}" target="_blank" rel="noopener">Open the gallery</a>
    </div>
    <a class="sx-devices sx-in" href="{esc(url)}" target="_blank" rel="noopener" aria-label="Open the {esc(g["names"])} film gallery">
      <div class="sx-laptop">
        <div class="sx-lscreen">{screen}
          <div class="sx-gplay">Play all</div>
          <div class="sx-gtiles">{tiles}</div>
        </div>
        <div class="sx-lbase"></div>
      </div>
      <div class="sx-phone">{screen}<div class="sx-phone-bot"></div><div class="sx-gtiles">{tiles}</div></div>
    </a>
  </div>
</section>'''


def page(c):
    names = c.get("names")
    invest = c["referral_price"] if c.get("referral") else c["price"]
    retainer = round(invest * c["retainer_pct"] / 100)
    balance = invest - retainer
    words = {2: "two", 3: "three", 4: "four", 5: "five", 6: "six"}
    plans_words = ", ".join(words.get(p, str(p)) for p in c["plans"][:-1]) + f" or {words.get(c['plans'][-1], c['plans'][-1])}"
    hours_word = {6: "Six", 8: "Eight", 10: "Ten", 12: "Twelve"}.get(c["hours"], str(c["hours"]))
    title = f"{c['collection']} for {names} | LK Film Co." if names else f"{c['collection']} | LK Film Co."
    greet = (
        f"<p class=\"sx-p\">{esc(names).replace(' +', ' and')}, thank you for thinking of me for your wedding. Here's everything the Signature Collection includes, what the day looks like and how booking works.</p>"
        if names else
        "<p class=\"sx-p\">Thank you for thinking of me for your wedding. Here's everything the Signature Collection includes, what the day looks like and how booking works.</p>"
    )
    label = f"Prepared for {esc(names)}" if names else "Wedding films · Dallas"

    if c.get("referral"):
        price_block = f'''<p class="sx-lbl">Special referral investment</p>
        <p class="sx-price-big">{money(invest)}</p>
        <div class="sx-price-was"><span>Collection investment</span><s>{money(c["price"])}</s></div>'''
    else:
        price_block = f'''<p class="sx-lbl">Collection investment</p>
        <p class="sx-price-big">{money(invest)}</p>'''

    cfg = {"investment": invest, "retainerPct": c["retainer_pct"], "defaultPlan": c["default_plan"], "date": c.get("date")}
    seg = "".join(
        f'<button type="button" role="radio" data-n="{p}" aria-checked="{"true" if p == c["default_plan"] else "false"}">{p} payments</button>'
        for p in c["plans"]
    )
    sms = f'sms:+1{c["text_number"]}' if c.get("text_number") else None
    book_url = c.get("book_url") or "#booking-link-coming"
    text_btn = f'<a class="sx-btn light" href="{sms}">Text me first</a>' if sms else ""

    return f'''<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
{GTAG}
<title>{esc(title)}</title>
<meta name="robots" content="noindex, nofollow, noarchive">
<meta name="description" content="{esc(c['collection'])}: {c['hours']} hours of wedding film coverage by LK Film Co.">
<link rel="icon" type="image/svg+xml" href="/favicon.svg">
<link rel="alternate icon" type="image/x-icon" href="/favicon.ico">
<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png">
<meta name="theme-color" content="#111111">
<meta property="og:title" content="{esc(title)}">
<meta property="og:description" content="{hours_word} hours of wedding film coverage, what you receive and how booking works.">
<meta property="og:type" content="website">
<meta property="og:image" content="https://www.lkfilmco.com/exp/hero.jpg">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Cormorant:ital,wght@0,300;0,400;0,500;1,300;1,400&family=Inter:wght@300;400;500;600&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/styles.css">
<link rel="stylesheet" href="/exp/signature.css?v=5">
<link rel="preload" as="image" href="/exp/hero.jpg">
{PIXEL}
</head>
<body class="sx">
<a href="#main" class="skip-link">Skip to content</a>
{NAV}
<main id="main">

<section class="sx-hero">
  <img src="/exp/hero.jpg" alt="Bride and groom kissing on an open lawn, her long veil across the grass" width="2000" height="1125" fetchpriority="high">
  <div class="sx-hero-in">
    <p class="sx-lbl">{label}</p>
    <h1>The Signature<br><em>Collection</em></h1>
    <p>{hours_word} hours of wedding day coverage, filmed the way it actually felt.</p>
  </div>
</section>

<section class="sx-sec">
  <div class="sx-wrap">
    <div class="sx-letter sx-in">
      {greet}
      <p class="sx-p">My approach is a blend of cinematic storytelling and documentary coverage, capturing both the intentional moments and everything naturally happening in between.</p>
      <div class="sx-sign"><img src="/lee-thumb.jpg" alt="Lee Kounas" width="56" height="56"><span>Lee, LK Film Co.</span></div>
    </div>
    <div class="sx-facts sx-in">
      <div><b>{c["hours"]}</b><span>Hours</span></div>
      <div><b>{c["filmmakers"]}</b><span>Filmmaker</span></div>
      <div><b>{len(c["deliverables"])}</b><span>Deliverables</span></div>
    </div>
  </div>
</section>

<section class="sx-journey sx-sec" id="day">
  <div class="sx-wrap">
    <div class="sx-head sx-in">
      <p class="sx-lbl">What your wedding day looks like</p>
      <h2 class="sx-h">{hours_word} hours,<br><em>beginning to end</em></h2>
      <p class="sx-p">A typical {hours_word.lower()} hour wedding day, in the order it usually unfolds.</p>
    </div>
    <div class="sx-chapters">
{journey()}
    </div>
    <div class="sx-note sx-in">
      <p class="sx-p">Every wedding is different. Once your wedding timeline is finalized, I'll personally review it and recommend the best {hours_word.lower()} hour coverage window based on the moments that matter most to you.</p>
    </div>
  </div>
</section>

<section class="sx-sec" id="receive">
  <div class="sx-wrap">
    <div class="sx-head sx-in">
      <p class="sx-lbl">What you'll receive</p>
      <h2 class="sx-h">Your films,<br><em>kept for good</em></h2>
      <p class="sx-p">{c["hours"]} hours of coverage and {c["filmmakers"]} filmmaker, delivered as:</p>
    </div>
    <div class="sx-dl">
{deliverables(c)}
    </div>
  </div>
</section>

{gallery(c)}

<section class="sx-sec" id="investment">
  <div class="sx-wrap">
    <div class="sx-head sx-in">
      <p class="sx-lbl">Investment and payment flexibility</p>
      <h2 class="sx-h">Simple,<br><em>and spread out</em></h2>
    </div>
    <div class="sx-inv-grid">
      <div class="sx-price sx-in">
        {price_block}
        <div class="sx-price-row"><span>Retainer, {c["retainer_pct"]}%</span><span>{money(retainer)}</span></div>
        <div class="sx-price-row"><span>Remaining balance</span><span>{money(balance)}</span></div>
      </div>
      <div class="sx-plan sx-in">
        <h3>A {money(retainer)} retainer secures your date.</h3>
        <p>The remaining {money(balance)} can be divided into {plans_words} evenly spaced payments, with the final balance due one month before the wedding.</p>
        <div class="sx-seg" role="radiogroup" aria-label="Number of payments for the balance">{seg}</div>
        <ul class="sx-sched" aria-live="polite"></ul>
        <div class="sx-total"><span>Total</span><span>{money(invest)}</span></div>
      </div>
    </div>
  </div>
</section>

<section class="sx-official" id="official">
  <img src="/exp/close.jpg" alt="" loading="lazy" aria-hidden="true">
  <div class="sx-off-in sx-in">
    <p class="sx-lbl">Making it official</p>
    <h2 class="sx-h">When you're ready,<br><em>it's two quick steps</em></h2>
    <ol class="sx-steps">
      <li><span>I</span><div><b>Say the word</b><p>Let me know you're ready to move forward.</p></div></li>
      <li><span>II</span><div><b>Agreement and retainer</b><p>I'll send over your wedding agreement and retainer invoice.</p></div></li>
      <li><span>III</span><div><b>Your date is reserved</b><p>Once both are complete, your date is officially yours.</p></div></li>
    </ol>
    <div class="sx-ctas">
      <a class="sx-btn fill" href="{esc(book_url)}">I'm ready to book</a>
      {text_btn}
    </div>
  </div>
</section>

</main>
{FOOTER}
<script type="application/json" id="sx-config">{json.dumps(cfg)}</script>
<script src="/site.js" defer></script>
<script src="/exp/signature.js?v=1" defer></script>
</body>
</html>
'''


def main():
    d = CFG["defaults"]
    rewrites = []
    for p in CFG["pages"]:
        c = {**d, **p}
        out = p.get("out") or f"for/{p['slug']}.html"
        (ROOT / out).parent.mkdir(parents=True, exist_ok=True)
        (ROOT / out).write_text(page(c))
        route = "/" + out[:-5]
        rewrites.append({"source": route, "destination": "/" + out})
        print("wrote", out, "->", route)

    # Keep vercel.json formatting: swap only our rewrite lines.
    vj = ROOT / "vercel.json"
    lines = [l for l in vj.read_text().splitlines() if '"/signature"' not in l and '"/for/' not in l]
    end = max(i for i, l in enumerate(lines) if l.strip() == "]")
    if not lines[end - 1].rstrip().endswith(","):
        lines[end - 1] = lines[end - 1].rstrip() + ","
    add = [f'    {{ "source": "{r["source"]}", "destination": "{r["destination"]}" }},' for r in rewrites]
    add[-1] = add[-1].rstrip(",")
    lines[end:end] = add
    vj.write_text("\n".join(lines) + "\n")

if __name__ == "__main__":
    main()
