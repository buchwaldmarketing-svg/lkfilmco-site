"""Build The Christmas Giveaway pages from tools/christmas/config.json.

  python3 tools/christmas/build.py

Writes christmas.html, christmas-entered.html, christmas-rules.html,
admin-christmas.html and the rewrites + noindex headers in vercel.json.
Entries go to the site's Formspree form (same as /contact and /ready). Every page is noindex and stays out
of sitemap.xml until launch.
"""
import html
import json
import re
from datetime import date, datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
C = json.loads((ROOT / "tools/christmas/config.json").read_text())
RATES = (ROOT / "rates.html").read_text()
GTAG = re.search(r"<!-- Google tag.*?</script>\s*<script>.*?</script>", RATES, re.S).group(0)
PIXEL = re.search(r"<!-- Meta Pixel -->.*?<!-- End Meta Pixel -->", RATES, re.S).group(0)
SITE = "https://www.lkfilmco.com"
V = "5"  # bump to bust caches on css/js

e = html.escape
O = C["offer"]
P = C["prize"]


def money(n):
    return f"${n:,.0f}" if float(n).is_integer() else f"${n:,.2f}"


def long_date(iso):
    d = date.fromisoformat(iso[:10])
    return f"{d:%B} {d.day}, {d.year}"


def short_date(iso):
    d = date.fromisoformat(iso[:10])
    return f"{d:%B} {d.day}"


def ordinal(n):
    return f"{n}{'th' if 11 <= n % 100 <= 13 else {1: 'st', 2: 'nd', 3: 'rd'}.get(n % 10, 'th')}"


def clock(iso):
    t = datetime.fromisoformat(iso)
    return t.strftime("%-I:%M %p").replace(":00 ", " ") if t.minute == 0 else t.strftime("%-I:%M %p")


SPOTS_WORD = {1: "one", 2: "two", 3: "three", 4: "four", 5: "five", 6: "six", 7: "seven", 8: "eight", 9: "nine", 10: "ten"}
offer_price = O["collection_price"] - O["discount"]
retainer = round(offer_price * O["retainer_pct"] / 100, 2)
retainer_rest = round(retainer - O["initial_payment"], 2)
close_d = date.fromisoformat(C["entries_close"][:10])
win_d = date.fromisoformat(C["winner_announced"])
exp_d = date.fromisoformat(O["expires"][:10])
dates_from, dates_to = C["eligible_wedding_dates"]["from"], C["eligible_wedding_dates"]["to"]
dates_label = (
    f"weddings in {dates_from[:4]}" if dates_from.endswith("-01-01") and dates_to.endswith("-12-31") and dates_from[:4] == dates_to[:4]
    else f"weddings from {long_date(dates_from)} to {long_date(dates_to)}"
)
tel = C["contact"]["text_number"]
tel_pretty = f"{tel[:3]}-{tel[3:6]}-{tel[6:]}"
LIVE = C["status"] == "live"
ROBOTS = "index, follow" if LIVE else "noindex, nofollow, noarchive"

FONTS = '<link rel="preconnect" href="https://fonts.googleapis.com">\n<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>\n' + re.search(r'<link href="https://fonts.googleapis.com/css2\?family=Cormorant[^>]*>', RATES).group(0)
NAV = re.search(r"<nav>.*?</nav>", RATES, re.S).group(0).replace(
    '<a href="/contact" class="n-cta">Inquire</a>', '<a href="#enter" class="n-cta" data-enter>Enter</a>')
FOOTER = re.search(r"<footer>.*?</footer>", RATES, re.S).group(0)
CSS = f'<link rel="stylesheet" href="/styles.css">\n<link rel="stylesheet" href="/exp/signature.css?v=5">\n<link rel="stylesheet" href="/xmas/christmas.css?v={V}">'


def head(title, desc, path, extra="", robots=ROBOTS, analytics=True, og=True):
    tags = [
        "<!DOCTYPE html>",
        '<html lang="en">',
        "<head>",
        '<meta charset="UTF-8">',
        '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">',
        GTAG if analytics else "",
        f"<title>{e(title)}</title>",
        f'<meta name="robots" content="{robots}">',
        f'<meta name="description" content="{e(desc)}">',
        '<link rel="icon" type="image/svg+xml" href="/favicon.svg">',
        '<link rel="alternate icon" type="image/x-icon" href="/favicon.ico">',
        '<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png">',
        '<meta name="theme-color" content="#111111">',
    ]
    if og:
        tags += [
            f'<link rel="canonical" href="{SITE}{path}">' if LIVE else "",
            f'<meta property="og:title" content="{e(title)}">',
            f'<meta property="og:description" content="{e(desc)}">',
            '<meta property="og:type" content="website">',
            f'<meta property="og:url" content="{SITE}{path}">',
            '<meta property="og:site_name" content="LK Film Co.">',
            f'<meta property="og:image" content="{SITE}/xmas/og.jpg">',
            '<meta property="og:image:width" content="1200">',
            '<meta property="og:image:height" content="630">',
            '<meta property="og:image:alt" content="The Christmas Giveaway by LK Film Co. A $2,500 wedding film.">',
            '<meta name="twitter:card" content="summary_large_image">',
            f'<meta name="twitter:image" content="{SITE}/xmas/og.jpg">',
        ]
    tags += [FONTS, extra, PIXEL if analytics else "", "</head>"]
    return "\n".join(t for t in tags if t)


FAQ = [
    ("Who can enter?",
     f"Engaged couples with a wedding {e(C['service_area'])} who haven't booked a videographer yet. Within {e(C['free_travel'])} of Dallas, travel is on me. Farther than that, the winner covers travel and hotel. You need to be {C['min_age']} or older and a legal U.S. resident. One entry per couple."),
    ("What wedding dates are eligible?",
     f"The giveaway covers {e(dates_label)}. If your date is outside that, you can still enter, but you won't be in the drawing."),
    ("Is a purchase required?",
     "No. Nothing to buy to enter or win, and buying something doesn't change your chances."),
    ("What happens if I book before the drawing?",
     f"Booking doesn't change your chances. If you enter, then book, and you're drawn, the {money(P['value'])} goes toward your booking. Couples who booked me before the giveaway aren't eligible."),
    ("When will the winner be announced?",
     f"I'll draw one winner at random from every eligible entry and announce them on {long_date(C['winner_announced'])}, as long as there are at least {C['min_entries']} entries. If there aren't, entries stay open a few more days and I'll draw on New Year's Eve instead, no matter how many entries there are."),
    ("How will I be contacted?",
     "If you win, I'll reach out personally by email, and by text if you gave me your number. I will never ask you to pay anything to claim the prize."),
    ("Will my wedding information remain private?",
     "Yes. Only I see your details. They're never shown publicly, never sold and never sent to ad or analytics platforms."),
    ("What happens if my date is unavailable?",
     "If I'm already booked on your date, I can't film your wedding, so that entry can't win the film. I'll let you know right away so you can plan."),
]
faq_html = "\n".join(f"<details><summary>{e(q)}</summary><p>{a}</p></details>" for q, a in FAQ)
ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII"]
recv_items = "\n".join(f"<li><span>{ROMAN[i]}</span>{e(t)}</li>" for i, t in enumerate(P["items"]))
BUDGETS = ["Under $1,500", "$1,500–$2,500", "$2,500–$3,500", "$3,500–$5,000", "$5,000+", "Still figuring it out"]
budget_opts = "".join(f"<option>{e(b)}</option>" for b in BUDGETS)

DIALOG = f"""<dialog class="xm-dlg" id="xm-dlg" aria-labelledby="xm-dlg-h">
  <div class="xm-dlg-in">
    <div class="xm-dlg-top"><div><span class="sx-lbl">The Christmas Giveaway</span><h2 id="xm-dlg-h">Tell me about <em>your day.</em></h2></div><button class="xm-x" type="button" data-close aria-label="Close">&times;</button></div>
    <form id="entry" class="xm-f" action="https://formspree.io/f/xbdzdwar" method="POST" novalidate>
      <input type="hidden" name="_subject" id="xm-subject" value="GIVEAWAY ENTRY">
      <input type="hidden" name="form" value="Christmas Giveaway entry">
      <input type="hidden" name="wedding_date_pretty" id="xm-date-pretty">
      <input type="hidden" name="source" id="xm-source">
      <input type="hidden" name="utm_source" id="xm-utm_source"><input type="hidden" name="utm_medium" id="xm-utm_medium"><input type="hidden" name="utm_campaign" id="xm-utm_campaign">
      <input type="hidden" name="entered_at" id="xm-entered-at">
      <div class="xm-row">
        <div class="xm-fld"><label for="first_name">First name</label><input id="first_name" name="first_name" autocomplete="given-name" maxlength="60"><p class="xm-err" data-err="first_name" aria-live="polite"></p></div>
        <div class="xm-fld"><label for="last_name">Last name</label><input id="last_name" name="last_name" autocomplete="family-name" maxlength="60"><p class="xm-err" data-err="last_name" aria-live="polite"></p></div>
      </div>
      <div class="xm-fld"><label for="email">Email</label><input id="email" name="email" type="email" autocomplete="email" inputmode="email" maxlength="160"><p class="xm-err" data-err="email" aria-live="polite"></p></div>
      <div class="xm-row">
        <div class="xm-fld"><label for="wedding_date">Wedding date</label><input id="wedding_date" name="wedding_date" type="date" min="2026-12-01" max="2029-12-31"><p class="xm-err" data-err="wedding_date" aria-live="polite"></p></div>
        <div class="xm-fld"><label for="venue">Venue or city</label><input id="venue" name="venue" maxlength="160"><p class="xm-err" data-err="venue" aria-live="polite"></p></div>
      </div>
      <fieldset class="xm-fld">
        <legend>Have you booked a videographer yet?</legend>
        <div class="xm-yn"><label><input type="radio" name="has_videographer" value="yes"><span>Yes</span></label><label><input type="radio" name="has_videographer" value="no"><span>No</span></label></div>
        <p class="xm-err" data-err="has_videographer" aria-live="polite"></p>
      </fieldset>
      <details class="xm-more">
        <summary>Add more details <span class="xm-opt">(optional)</span></summary>
        <div class="xm-f">
          <div class="xm-row">
            <div class="xm-fld"><label for="partner_name">Partner's name</label><input id="partner_name" name="partner_name" maxlength="120"></div>
            <div class="xm-fld"><label for="phone">Phone</label><input id="phone" name="phone" type="tel" autocomplete="tel" inputmode="tel" maxlength="30"><p class="xm-err" data-err="phone" aria-live="polite"></p></div>
          </div>
          <div class="xm-row">
            <div class="xm-fld"><label for="budget">Videography budget</label><select id="budget" name="budget"><option value="">Choose one</option>{budget_opts}</select></div>
            <div class="xm-fld"><label for="instagram">Instagram</label><input id="instagram" name="instagram" autocapitalize="none" spellcheck="false" maxlength="40" placeholder="@"><p class="xm-err" data-err="instagram" aria-live="polite"></p></div>
          </div>
          <div class="xm-fld"><label for="story">Your love story, in a few lines</label><textarea id="story" name="story" maxlength="2000"></textarea></div>
          <label class="xm-chk"><input type="checkbox" name="email_consent" value="Yes, email OK"><span>Email me about LK Film Co. openings and offers.</span></label>
          <label class="xm-chk"><input type="checkbox" name="sms_consent" value="Yes, texts OK"><span>Text me about LK Film Co. openings and offers. Msg and data rates may apply. Reply STOP to opt out.</span></label>
        </div>
      </details>
      <div class="xm-hp" aria-hidden="true"><label for="xm-gotcha">Leave blank</label><input id="xm-gotcha" name="_gotcha" tabindex="-1" autocomplete="off"></div>
      <label class="xm-chk"><input type="checkbox" name="rules" value="Agreed to the official rules, 18+"><span>I'm {C['min_age']}+ and agree to the <a href="/christmas/rules" target="_blank" rel="noopener">official rules</a>.</span></label>
      <p class="xm-err" data-err="rules" aria-live="polite"></p>
      <button class="sx-btn fill" type="submit">Enter the giveaway</button>
      <p class="xm-msg" id="form-msg" role="alert"></p>
      <p class="xm-fine">Your wedding details stay private. No purchase necessary.</p>
    </form>
  </div>
</dialog>"""

PAGE_TITLE = f"{C['campaign']} | {C['brand']}"
PAGE_DESC = f"A {money(P['value'])} wedding film. Our gift to one couple this Christmas. Dallas–Fort Worth, {C['wedding_year_label']}."
PAGE_EXTRA = CSS + '\n<link rel="preload" as="image" href="/xmas/poster-tall.jpg" media="(max-width: 899px)">\n<link rel="preload" as="image" href="/xmas/poster-wide.jpg" media="(min-width: 900px)">'

CHRISTMAS = f"""{head(PAGE_TITLE, PAGE_DESC, "/christmas", extra=PAGE_EXTRA)}
<body class="sx xm">
<a href="#main" class="skip-link">Skip to content</a>
{NAV}
<main id="main">

<section class="xm-hero" aria-label="The Christmas Giveaway">
  <video muted playsinline loop preload="none" aria-hidden="true" tabindex="-1"
    data-tall="/xmas/xmas-tall.mp4" data-wide="/xmas/xmas-wide.mp4"
    data-poster-tall="/xmas/poster-tall.jpg" data-poster-wide="/xmas/poster-wide.jpg"></video>
  <div class="sx-hero-in">
    <p class="sx-lbl">LK Film Co.</p>
    <h1>The Christmas<br>Giveaway</h1>
    <p class="sub">A {money(P['value'])} wedding film.<i>Our gift to one couple this Christmas.</i></p>
    <button class="sx-btn light" type="button" data-enter>Enter the giveaway</button>
    <span class="xm-meta">{e(C['region_label'])} / {e(C['wedding_year_label'])}</span>
  </div>
</section>

<section class="sx-sec">
  <div class="sx-wrap">
    <div class="sx-letter sx-in">
      <p class="sx-lbl">A note from Lee</p>
      <h2 class="sx-h" style="margin-top:18px">A little something <em>from me.</em></h2>
      <p class="sx-p" style="margin-top:28px">I've had the privilege of documenting some pretty incredible weddings over the years. This Christmas, I wanted to give one couple something they'll be able to look back on for the rest of their lives.</p>
      <p class="sx-p"><em>One wedding. One film. Completely on me.</em></p>
      <div class="sx-sign"><img src="/lee-thumb.jpg" alt="Lee Kounas" width="56" height="56" loading="lazy"><span>Lee</span></div>
    </div>
  </div>
</section>

<section class="sx-sec" style="padding-top:0" aria-labelledby="recv-h">
  <div class="sx-wrap">
    <div class="sx-head sx-in">
      <p class="sx-lbl">The prize</p>
      <h2 class="sx-h" id="recv-h">What you'll <em>receive.</em></h2>
    </div>
    <div class="xm-recv">
      <ol class="xm-list sx-in">
{recv_items}
      </ol>
      <div class="xm-value sx-in"><b>{money(P['value'])}</b><span class="sx-lbl">Full value, completely on me</span></div>
    </div>
    <div class="xm-films sx-in">
      <p class="sx-lbl">Watch my latest films</p>
      <div class="xm-films-row">
        <button type="button" class="xm-film" data-vid="sckaax6b" aria-label="Play the Kayla + Tyler wedding film"><span class="xm-film-img"><img src="/xmas/film-kt.jpg" width="800" height="450" loading="lazy" decoding="async" alt=""><i aria-hidden="true">&#9654;</i></span><span class="lx-film-name">Kayla + Tyler</span></button>
        <button type="button" class="xm-film" data-vid="kldvwd4k" aria-label="Play the Stephanie + Jason wedding film"><span class="xm-film-img"><img src="/xmas/film-sj.jpg" width="800" height="450" loading="lazy" decoding="async" alt=""><i aria-hidden="true">&#9654;</i></span><span class="lx-film-name">Stephanie + Jason</span></button>
      </div>
    </div>
  </div>
</section>

<section class="sx-sec xm-enter" id="enter">
  <div class="sx-wrap">
    <div class="sx-head sx-in">
      <p class="sx-lbl">Enter</p>
      <h2 class="sx-h">One couple. <em>One film.</em></h2>
      <p class="sx-p">Takes about a minute. Entries close Christmas Eve and I'll announce the winner on Christmas Day.</p>
      <button class="sx-btn fill" type="button" data-enter>Enter the giveaway</button>
      <p class="xm-small">No purchase necessary. Your details stay private.</p>
    </div>
  </div>
</section>

<section class="sx-sec" aria-labelledby="faq-h">
  <div class="sx-wrap">
    <div class="sx-head sx-in">
      <p class="sx-lbl">Questions</p>
      <h2 class="sx-h" id="faq-h">The <em>details.</em></h2>
    </div>
    <div class="xm-faq">
{faq_html}
    </div>
    <p class="xm-faq-cta"><a class="sx-btn" href="/christmas/rules">Official rules</a></p>
  </div>
</section>

</main>
<div class="modal-ov" id="film-modal" role="dialog" aria-modal="true" aria-label="Wedding film">
  <div class="modal-wrap"><button class="modal-close" id="film-close" aria-label="Close film">&times;</button><iframe id="film-frame" src="" allow="autoplay; fullscreen" allowfullscreen title="Wedding film"></iframe></div>
</div>
{FOOTER}
{DIALOG}
<script type="application/json" id="xmas-config">{json.dumps({"from": dates_from, "to": dates_to, "offerEnds": O["expires"]})}</script>
<script src="/site.js" defer></script>
<script src="/xmas/christmas.js?v={V}" defer></script>
</body>
</html>
"""

ENTERED = f"""{head(f"You're entered | {C['campaign']}", "You're entered in The Christmas Giveaway by LK Film Co.", "/christmas/entered", extra=CSS, robots="noindex, nofollow, noarchive", og=False)}
<body class="sx xm">
<a href="#main" class="skip-link">Skip to content</a>
{NAV.replace('href="#enter" class="n-cta" data-enter>Enter</a>', 'href="#offer" class="n-cta">Offer</a>')}
<main id="main">

<section class="xm-done">
  <div class="xm-done-img"><picture><source media="(max-width: 899px)" srcset="/xmas/entered-720.jpg"><img src="/xmas/entered.jpg" width="1200" height="1500" alt="Groom and bride laughing on a lawn as her veil lifts in the wind"></picture></div>
  <div class="xm-done-txt">
    <p class="sx-lbl" id="done-lbl">Entry received</p>
    <h1 class="sx-h" id="done-h" tabindex="-1">You're officially <em>entered.</em></h1>
    <p class="sx-p" id="done-body"><span id="done-name"></span>I'll be announcing the winner on {'Christmas Day' if C['winner_announced'].endswith('-12-25') else 'December ' + ordinal(win_d.day)}. In the meantime, I have a little something for you.</p>
    <p class="xm-small" id="done-note" hidden></p>
    <p style="margin-top:34px" id="done-cta"><a class="sx-btn fill" href="#offer">See your invitation</a></p>
  </div>
</section>

<section class="sx-sec xm-offer" id="offer" aria-labelledby="offer-h" hidden>
  <div class="sx-wrap">
    <div class="sx-head">
      <p class="sx-lbl">Optional · Separate from the giveaway</p>
      <h2 class="sx-h" id="offer-h">Your Christmas <em>invitation.</em></h2>
      <p class="sx-p">For {SPOTS_WORD.get(O['spots'], O['spots'])} couples booking before December {ordinal(exp_d.day)}:</p>
    </div>
    <ul class="xm-perks">
      <li>The {e(O['collection'])}, usually <s>{money(O['collection_price'])}</s>, for {money(offer_price)}</li>
      {f"<li>{e(O['gift'])}</li>" if O['gift'] else ''}
      <li>Reserve your date with a {money(O['initial_payment'])} initial payment</li>
    </ul>
    <div class="xm-terms">
      <p>The remaining portion of the standard {O['retainer_pct']}% retainer is due {long_date(O['retainer_balance_due'])}. Ends {long_date(O['expires'])} at {clock(O['expires'])} CT, or once {SPOTS_WORD.get(O['spots'], O['spots'])} couples book.</p>
      <p>Booking does not increase your chances of winning. If you book and win, you receive the equivalent prize benefit.</p>
    </div>
    <p class="xm-offer-cta"><button class="sx-btn fill" type="button" id="offer-explore" aria-expanded="false" aria-controls="offer-more">Explore the Christmas offer</button></p>
    <div class="xm-more-offer" id="offer-more" hidden>
      <h3 tabindex="-1">The {e(O['collection'])}</h3>
      <ul class="xm-inc">
        <li>Eight hours of coverage, one filmmaker</li>
        <li>5–6 minute wedding film</li>
        <li>60-second vertical teaser</li>
        <li>Full speeches and toasts film</li>
        <li>Private online film gallery</li>
        {f"<li>{e(O['gift'])}</li>" if O['gift'] else ''}
      </ul>
      <table class="xm-math">
        <tr><td>{e(O['collection'])}, usual price</td><td><s>{money(O['collection_price'])}</s></td></tr>
        <tr class="tot"><td>Christmas price</td><td>{money(offer_price)}</td></tr>
        <tr><td>You save</td><td>{money(O['discount'])}</td></tr>
        <tr><td>To hold your date</td><td>{money(O['initial_payment'])}</td></tr>
        <tr><td>Rest of the {O['retainer_pct']}% retainer, due {short_date(O['retainer_balance_due'])}</td><td>{money(retainer_rest)}</td></tr>
      </table>
      <p class="xm-terms">Nothing is charged here and nothing is signed. Tap below and I'll use your entry details, so there's no second form. I'll reach out to check your date and send the agreement only if you want to go ahead.</p>
      <p class="xm-offer-cta"><button class="sx-btn fill" type="button" id="offer-request">Request my invitation</button></p>
      <p class="xm-ok" id="offer-ok" role="status"></p>
    </div>
  </div>
</section>

</main>
{FOOTER}
<script type="application/json" id="xmas-config">{json.dumps({"offerEnds": O["expires"], "datesLabel": dates_label, "winnerLabel": "Christmas Day" if C["winner_announced"].endswith("-12-25") else long_date(C["winner_announced"])})}</script>
<script src="/site.js" defer></script>
<script src="/xmas/entered.js?v={V}" defer></script>
</body>
</html>
"""


# ---------------- rules ----------------
flags = "".join(f"<li>{e(f)}</li>" for f in C["review_flags"])
F = lambda t: f'<span class="xm-flag">[Review]</span> {t}' if not C["rules_published"] else t
draft_box = "" if C["rules_published"] else f"""<div class="xm-draft" role="note"><strong>Draft for review, not published</strong>
These rules are a draft for Lee to review. Items marked [Review] are undecided. Nothing here is legal advice; have the final version checked before launch.<ol>{flags}</ol></div>"""

R_SPONSOR = 'LK Film Co., Dallas, Texas (the "Sponsor").'
R_AREA = f"at a venue {e(C['service_area'])}, Texas"
R_VIDEO = "Couples who have already booked a videographer, including the Sponsor, are not eligible."
R_LIMITS = F("The wedding date must be open on the Sponsor's calendar. Coverage beyond six hours and any add-ons are billed at the Sponsor's normal rates. The prize is not transferable and has no cash value. No substitution except by the Sponsor, who may substitute a prize of equal or greater value.")
R_BOOKED = f"If an entrant books the Sponsor after entering and is then drawn as the winner, the {money(P['value'])} prize value is applied to that booking. The prize is never applied to a booking made before the entrant entered, and there are no cash refunds."
R_TRAVEL = f"The Sponsor travels at no extra charge to weddings within {e(C['free_travel'])} of Dallas. For weddings farther than that (up to two hours), the winner pays the Sponsor's travel and hotel costs, which are not part of the prize."
R_TAX = F("The winner is responsible for any taxes on the prize.")
R_REPLY = F("The winner must reply within 72 hours of the first contact attempt.")
R_LAW = F("Texas law governs these rules.")
R_ITEMS = e(", ".join(i[0].lower() + i[1:] for i in P["items"]))
R_ROBOTS = "index, follow" if (LIVE and C["rules_published"]) else "noindex, nofollow, noarchive"

RULES = f"""{head(f"Official Rules | {C['campaign']}", f"Official rules for {C['campaign']} by {C['brand']}", "/christmas/rules",
    extra=CSS, robots=R_ROBOTS)}
<body class="sx xm">
{NAV.replace('href="#enter" class="n-cta" data-enter>Enter</a>', 'href="/christmas" class="n-cta">The giveaway</a>')}
<main class="xm-rules">
<p class="sx-lbl">The Christmas Giveaway</p>
<h1>Official rules</h1>
{draft_box}
<p><b>NO PURCHASE NECESSARY TO ENTER OR WIN. A PURCHASE OR PAYMENT OF ANY KIND WILL NOT INCREASE YOUR CHANCES OF WINNING. VOID WHERE PROHIBITED.</b></p>

<h2>1. Sponsor</h2>
<p>{R_SPONSOR} Questions: {e(C['contact']['email'])}.</p>

<h2>2. Eligibility</h2>
<p>Open to legal residents of the United States who are at least {C['min_age']} years old at the time of entry and are engaged to be married, with a wedding date between {long_date(dates_from)} and {long_date(dates_to)} {R_AREA}. The Sponsor, its family members and anyone living in the Sponsor's household are not eligible. {R_VIDEO}</p>

<h2>3. Entry period</h2>
<p>Entries are accepted from the time this giveaway is published until {long_date(C['entries_close'])} at {clock(C['entries_close'])} Central Time (America/Chicago) (the "Entry Period"). Entries received after the Entry Period ends are not eligible. Submission times recorded by the entry form are the official time.</p>

<h2>4. How to enter</h2>
<p>To enter, during the Entry Period: (1) like the giveaway post on LK Film Co.'s TikTok, (2) comment FILM on that post and tag a friend who would be interested, and (3) complete the entry form at lkfilmco.com/christmas, which the Sponsor also sends by direct message. All three steps are required. Entry is free. Limit one entry per couple and per email address; duplicate entries are not counted. Entries generated by script, bot or other automated means are void. Agreeing to receive marketing emails or texts is optional and has no effect on eligibility or odds. Sharing a budget is optional and has no effect on eligibility or odds.</p>

<h2>5. Prize</h2>
<p>One (1) prize: {e(P['name'][0].lower() + P['name'][1:])}, consisting of {R_ITEMS}. Approximate retail value (ARV): {money(P['value'])}. {R_LIMITS}</p>
<p>{R_BOOKED}</p>
<p>{R_TRAVEL}</p>
<p>{R_TAX}</p>

<h2>6. Odds and winner selection</h2>
<p>On or about {long_date(C['winner_announced'])}, the Sponsor will select one winner at random from all eligible entries received during the Entry Period, with each eligible entry having an equal chance. Odds of winning depend on the number of eligible entries received. The Sponsor keeps a written record of the drawing.</p>
<p>The drawing requires at least {C['min_entries']} eligible entries. If fewer than {C['min_entries']} have been received when the Entry Period ends, the Entry Period is extended to {long_date(C['backup_close'])} at {clock(C['backup_close'])} Central Time and the drawing moves to {long_date(C['backup_draw'])} (New Year's Eve). The winner is then drawn on {long_date(C['backup_draw'])} from all eligible entries received, however many there are. The new dates will be posted at lkfilmco.com/christmas.</p>

<h2>7. Winner notification</h2>
<p>The winner will be contacted by email and, if a phone number was provided, by text. {R_REPLY} If the winner cannot be reached, does not reply in time, is found ineligible or declines the prize, an alternate winner will be drawn at random from the remaining eligible entries using the same process. The Sponsor will never ask the winner for payment or card details to claim the prize. The winner's first name and the initial of their last name may be announced on the Sponsor's Instagram only with the winner's permission.</p>

<h2>8. Separate booking offer</h2>
<p>After entering, entrants may be shown an optional booking offer. It is separate from this giveaway. Booking does not increase anyone's chances of winning, and not booking does not decrease them. An entrant who books after entering and is drawn as the winner is covered by section 5.</p>

<h2>9. Privacy</h2>
<p>Entry information is collected by the Sponsor to run this giveaway and contact the winner. It is stored securely, seen only by the Sponsor, never displayed publicly and never sold. Names, emails, phone numbers, wedding dates and venues are not sent to analytics or advertising platforms. Marketing emails or texts are sent only to entrants who opted in and can be stopped at any time. See the <a href="/privacy">privacy policy</a>.</p>

<h2>10. Platform disclaimer</h2>
<p>This giveaway is in no way sponsored, endorsed or administered by, or associated with, Instagram, TikTok, Facebook or Meta. By entering, entrants release those platforms from any liability connected with this giveaway.</p>

<h2>11. General</h2>
<p>The Sponsor may disqualify entries that are fraudulent, incomplete or that violate these rules, and may cancel or change this giveaway if it cannot run as planned. {R_LAW}</p>

<h2>12. Winner announcement</h2>
<p>For the winner's first name and last initial, contact {e(C['contact']['email'])} after {long_date(C['winner_announced'])}.</p>
<p style="margin-top:40px"><a class="sx-btn" href="/christmas">Back to the giveaway</a></p>
</main>
{FOOTER}
<script src="/site.js" defer></script>
</body>
</html>
"""

ADMIN = f"""{head("Christmas Giveaway Drawing", "Private.", "/admin/christmas", extra=f'<link rel="stylesheet" href="/xmas/admin.css?v={V}">', robots="noindex, nofollow, noarchive", analytics=False, og=False)}
<body>
<main class="wrap">
  <div class="bar"><div><p class="k">LK Film Co.</p><h1>Christmas Giveaway drawing</h1></div></div>
  <div class="card drawbox">
    <h3>1. Load your entries</h3>
    <p>In Formspree, open the LK Film Co. form, go to Submissions and export a CSV. Drop it here. The file stays on this computer and is never uploaded.</p>
    <input type="file" id="csv" accept=".csv,text/csv">
    <p class="msg" id="csv-msg"></p>
  </div>
  <div id="out"></div>
</main>
<script type="application/json" id="xmas-config">{json.dumps({"from": dates_from, "to": dates_to, "min": C["min_entries"], "close": C["entries_close"], "backupClose": C["backup_close"]})}</script>
<script src="/xmas/admin.js?v={V}" defer></script>
</body>
</html>
"""

(ROOT / "christmas.html").write_text(CHRISTMAS)
(ROOT / "christmas-rules.html").write_text(RULES)
(ROOT / "christmas-entered.html").write_text(ENTERED)
(ROOT / "admin-christmas.html").write_text(ADMIN)

# vercel.json: rewrites + noindex headers, edited as text to keep the file's formatting.
vj_path = ROOT / "vercel.json"
vj = vj_path.read_text()
want = [
    '{ "source": "/christmas", "destination": "/christmas.html" }',
    '{ "source": "/christmas/rules", "destination": "/christmas-rules.html" }',
    '{ "source": "/christmas/entered", "destination": "/christmas-entered.html" }',
    '{ "source": "/admin/christmas", "destination": "/admin-christmas.html" }',
]
for w in want:
    if w not in vj:
        vj = re.sub(r'(\n\s*\{ "source": "/signature", "destination": "/signature.html" \})', r'\1,\n    ' + w, vj, count=1)
data = json.loads(vj)
if "headers" not in data:
    vj = vj.rstrip().rstrip("}").rstrip() + ''',
  "headers": [
    { "source": "/admin/(.*)", "headers": [ { "key": "X-Robots-Tag", "value": "noindex, nofollow" }, { "key": "X-Frame-Options", "value": "DENY" }, { "key": "Cache-Control", "value": "no-store" } ] },
    { "source": "/api/(.*)", "headers": [ { "key": "X-Robots-Tag", "value": "noindex" } ] },
    { "source": "/christmas-rules.html", "headers": [ { "key": "X-Robots-Tag", "value": "noindex" } ] },
    { "source": "/admin-christmas.html", "headers": [ { "key": "X-Robots-Tag", "value": "noindex, nofollow" }, { "key": "X-Frame-Options", "value": "DENY" } ] }
  ]
}
'''
json.loads(vj)
vj_path.write_text(vj)
print("built christmas.html, christmas-entered.html, christmas-rules.html, admin-christmas.html")
print(f"offer: {money(O['collection_price'])} - {money(O['discount'])} = {money(offer_price)}; retainer {money(retainer)}; due Jan 15 {money(retainer_rest)}")
