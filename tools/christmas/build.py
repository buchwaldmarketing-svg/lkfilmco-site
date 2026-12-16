"""Build The Christmas Giveaway pages from tools/christmas/config.json.

  python3 tools/christmas/build.py

Writes christmas.html, christmas-rules.html, admin-christmas.html,
api/_lib/xmas-config.mjs (the server's copy of the terms) and the three
rewrites + noindex headers in vercel.json. Every page is noindex and stays out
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
V = "1"  # bump to bust caches on css/js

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

FONTS = (
    '<link rel="preconnect" href="https://fonts.googleapis.com">\n'
    '<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>\n'
    '<link href="https://fonts.googleapis.com/css2?family=Bodoni+Moda:ital,opsz,wght@0,6..96,400;1,6..96,400&family=DM+Sans:wght@400;700&display=swap" rel="stylesheet">'
)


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
        '<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png">',
        '<meta name="theme-color" content="#871023">',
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


FOOT = f"""<footer class="foot">
  <p class="lbl">LK Film Co.</p>
  <p class="mark"><i>The Christmas Giveaway</i></p>
  <p>No purchase necessary. Entries close {long_date(C["entries_close"])} at {clock(C["entries_close"])} Central Time.<br>
  <a href="/christmas/rules">Official rules</a> · <a href="/privacy">Privacy</a> · <a href="https://instagram.com/{C["contact"]["instagram"]}" rel="noopener">@{C["contact"]["instagram"]}</a></p>
  <p style="margin-top:14px">This giveaway is not sponsored, endorsed or administered by, or associated with, Instagram, TikTok or Meta.</p>
</footer>"""

FAQ = [
    ("Who can enter?",
     f"Engaged couples planning a wedding in the {e(C['region_label'])} area, where the person entering is {C['min_age']} or older and a legal U.S. resident. One entry per couple. Full eligibility is in the official rules."),
    ("What wedding dates are eligible?",
     f"The giveaway covers {e(dates_label)}. If your date is outside that window you can still enter, but your entry won't be included in the drawing."),
    ("Is a purchase required?",
     "No. No purchase is necessary to enter or win, and buying anything does not improve your chances."),
    ("What happens if I book before the drawing?",
     "Booking does not increase your chances of winning. If you book and are then drawn as the winner, you still receive the equivalent prize benefit, as described in the official rules."),
    ("When will the winner be announced?",
     f"I'll draw one winner at random from every eligible entry and announce them on {long_date(C['winner_announced'])}."),
    ("How will I be contacted?",
     "If you win, I'll reach out personally by email and by text if you gave a phone number. I will never ask for payment or card details to claim the prize."),
    ("Will my wedding information remain private?",
     "Yes. Your details are only seen by me. They are never shown publicly, never sold and never sent to ad or analytics platforms. If you opt in, I may email or text you about LK Film Co.; you can opt out any time."),
    ("What happens if my date is unavailable?",
     "If your date is already booked on my calendar, I can't film your wedding, so that entry isn't eligible to win the film. I'll let you know right away if that's the case, so you can plan."),
]


def faq_html():
    return "\n".join(
        f'<details class="rv"><summary>{e(q)}</summary><p>{a}</p></details>' for q, a in FAQ
    )


coll_items = "\n".join(
    f'<li class="rv"><span>{["I","II","III","IV","V","VI","VII","VIII"][i]}</span>{e(t)}</li>' for i, t in enumerate(P["items"])
)

page_cfg = {"datesLabel": dates_label}

PAGE_EXTRA = "\n".join([
    f'<link rel="stylesheet" href="/xmas/christmas.css?v={V}">',
    '<link rel="preload" as="image" href="/xmas/poster-tall.jpg" media="(max-width: 759px)">',
    '<link rel="preload" as="image" href="/xmas/poster-wide.jpg" media="(min-width: 760px)">',
])
PAGE_TITLE = f"{C['campaign']} | {C['brand']}"
PAGE_DESC = f"A {money(P['value'])} wedding film. Our gift to one couple this Christmas. Dallas–Fort Worth, {C['wedding_year_label']}."
CHRISTMAS = f"""{head(PAGE_TITLE, PAGE_DESC, "/christmas", extra=PAGE_EXTRA)}
<body>
<a href="#enter" class="skip">Skip to the entry form</a>
<main>

<section class="hero" aria-label="The Christmas Giveaway">
  <video class="poster" muted playsinline loop preload="none" aria-hidden="true" tabindex="-1"
    data-tall="/xmas/xmas-tall.mp4" data-wide="/xmas/xmas-wide.mp4"
    data-poster-tall="/xmas/poster-tall.jpg" data-poster-wide="/xmas/poster-wide.jpg"></video>
  <div class="hero-in">
    <p class="lbl"><a href="/" style="text-decoration:none">LK Film Co.</a></p>
    <h1>The Christmas<br>Giveaway</h1>
    <p class="sub">A {money(P['value'])} wedding film.<i>Our gift to one couple this Christmas.</i></p>
    <a class="btn btn-iv" href="#enter">Enter the giveaway</a>
    <p class="lbl meta">{e(C['region_label'])} / {e(C['wedding_year_label'])}</p>
  </div>
  <span class="cue" aria-hidden="true"></span>
</section>

<section class="intro" aria-labelledby="intro-h">
  <figure class="rv"><img src="/xmas/intro.jpg" width="636" height="796" loading="lazy" decoding="async" alt="Bride with a white parasol walking hand in hand with her groom at golden hour"></figure>
  <div class="rv">
    <p class="lbl">A note from Lee</p>
    <h2 id="intro-h">A little something <i>from me.</i></h2>
    <p>I've had the privilege of documenting some pretty incredible weddings over the years. This Christmas, I wanted to give one couple something they'll be able to look back on for the rest of their lives.</p>
    <p class="one">One wedding. One film. Completely on me.</p>
    <p class="sig">Lee</p>
  </div>
</section>

<section class="coll" aria-labelledby="coll-h">
  <div class="coll-head rv">
    <p class="lbl">The collection</p>
    <h2 id="coll-h">What you'll <i>receive.</i></h2>
  </div>
  <picture>
    <source media="(max-width: 759px)" srcset="/xmas/collection-900.jpg">
    <img class="coll-band" src="/xmas/collection.jpg" width="1600" height="900" loading="lazy" decoding="async" alt="Bride and groom walking hand in hand across an open field">
  </picture>
  <ol class="coll-list">
{coll_items}
  </ol>
  <div class="value rv">
    <p class="num" aria-label="{money(P['value'])} value">{money(P['value'])}</p>
    <p>The full value of the film, given to one couple. Nothing to pay, nothing to book.</p>
  </div>
</section>

<section class="enter" id="enter" aria-labelledby="enter-h">
  <p class="lbl">Enter</p>
  <h2 id="enter-h">Tell me about <i>your day.</i></h2>
  <p class="lead">Takes about a minute. Entries close {short_date(C['entries_close'])}.</p>
  <form id="entry" class="f" novalidate>
    <div class="f-row">
      <div class="fld"><label for="first_name">First name</label><input id="first_name" name="first_name" autocomplete="given-name" required maxlength="60"><p class="err" data-err="first_name" aria-live="polite"></p></div>
      <div class="fld"><label for="last_name">Last name</label><input id="last_name" name="last_name" autocomplete="family-name" required maxlength="60"><p class="err" data-err="last_name" aria-live="polite"></p></div>
    </div>
    <div class="fld"><label for="email">Email address</label><input id="email" name="email" type="email" autocomplete="email" inputmode="email" required maxlength="160"><p class="err" data-err="email" aria-live="polite"></p></div>
    <div class="f-row">
      <div class="fld"><label for="wedding_date">Wedding date</label><input id="wedding_date" name="wedding_date" type="date" required min="{date.today().isoformat()}" max="2029-12-31"><p class="err" data-err="wedding_date" aria-live="polite"></p></div>
      <div class="fld"><label for="venue">Wedding venue or city</label><input id="venue" name="venue" autocomplete="off" required maxlength="160"><p class="err" data-err="venue" aria-live="polite"></p></div>
    </div>
    <fieldset class="fld">
      <legend>Have you already booked a videographer?</legend>
      <div class="yn">
        <label><input type="radio" name="has_videographer" value="yes" required><span>Yes</span></label>
        <label><input type="radio" name="has_videographer" value="no"><span>No</span></label>
      </div>
      <p class="err" data-err="has_videographer" aria-live="polite"></p>
    </fieldset>
    <div class="f-row">
      <div class="fld"><label for="partner_name">Partner's name <span class="opt">optional</span></label><input id="partner_name" name="partner_name" autocomplete="off" maxlength="120"></div>
      <div class="fld"><label for="phone">Phone number <span class="opt">optional</span></label><input id="phone" name="phone" type="tel" autocomplete="tel" inputmode="tel" maxlength="30"><p class="err" data-err="phone" aria-live="polite"></p></div>
    </div>
    <div class="f-row">
      <div class="fld"><label for="budget">Estimated videography budget <span class="opt">optional</span></label>
        <select id="budget" name="budget"><option value="">Choose one</option>{''.join(f'<option>{e(b)}</option>' for b in ["Under $1,500","$1,500–$2,500","$2,500–$3,500","$3,500–$5,000","$5,000+","Still figuring it out"])}</select>
        <p class="hint">Never affects your chances.</p></div>
      <div class="fld"><label for="instagram">Instagram username <span class="opt">optional</span></label><input id="instagram" name="instagram" autocomplete="off" autocapitalize="none" spellcheck="false" maxlength="40" placeholder="@"><p class="err" data-err="instagram" aria-live="polite"></p></div>
    </div>
    <div class="fld"><label for="story">Tell me a little about your love story <span class="opt">optional</span></label><textarea id="story" name="story" maxlength="2000"></textarea></div>
    <div class="hp" aria-hidden="true"><label for="website">Website</label><input id="website" name="website" tabindex="-1" autocomplete="off"></div>
    <div class="consents">
      <label class="chk"><input type="checkbox" name="rules" required><span>I'm {C['min_age']} or older and I've read and agree to the <a href="/christmas/rules" target="_blank" rel="noopener">official rules and eligibility requirements</a>.</span></label>
      <p class="err" data-err="rules" aria-live="polite"></p>
      <label class="chk"><input type="checkbox" name="email_consent"><span>Optional: email me about LK Film Co. offers and openings. Unsubscribe any time.</span></label>
      <label class="chk"><input type="checkbox" name="sms_consent"><span>Optional: text me about LK Film Co. offers and openings. Message and data rates may apply. Reply STOP to opt out.</span></label>
    </div>
    <button class="btn" type="submit">Enter the giveaway</button>
    <p class="form-msg" id="form-msg" role="alert"></p>
    <p class="small">Your wedding details stay private. No purchase necessary.</p>
  </form>
</section>

<section id="entered" hidden aria-labelledby="entered-h">
  <div class="done">
    <p class="lbl">Entry received</p>
    <h2 id="entered-h" tabindex="-1">You're officially <i>entered.</i></h2>
    <p id="entered-body"><span id="entered-name"></span>I'll be announcing the winner on December {ordinal(win_d.day)}. In the meantime, I have a little something for you.</p>
    <p class="note" id="entered-date" hidden></p>
    <p class="note" id="entered-note">A confirmation is on its way to your inbox.</p>
  </div>
  <section class="offer" id="offer" hidden aria-labelledby="offer-h">
    <picture>
      <source media="(max-width: 759px)" srcset="/xmas/offer-900.jpg">
      <img src="/xmas/offer.jpg" width="1600" height="900" loading="lazy" decoding="async" alt="Bride and groom kissing on a golf course lawn at sunset">
    </picture>
    <div class="offer-in">
      <p class="lbl">Optional · Separate from the giveaway</p>
      <h2 id="offer-h">Your Christmas <i>invitation.</i></h2>
      <p class="for">For {SPOTS_WORD.get(O['spots'], O['spots'])} couples booking before December {ordinal(exp_d.day)}:</p>
      <ul class="perks">
        <li>{money(O['discount'])} off the {e(O['collection'])}</li>
        <li>{e(O['gift'])}</li>
        <li>Reserve your date with a {money(O['initial_payment'])} initial payment</li>
      </ul>
      <p class="fine">The remaining portion of the standard {O['retainer_pct']}% retainer is due {long_date(O['retainer_balance_due'])}. Offer ends {long_date(O['expires'])} at {clock(O['expires'])} Central Time, or once {SPOTS_WORD.get(O['spots'], O['spots'])} couples have booked.</p>
      <p class="fine">Booking does not increase your chances of winning the giveaway. If you book and are drawn as the winner, you receive the equivalent prize benefit.</p>
      <button class="btn btn-iv" type="button" id="offer-explore" aria-expanded="false" aria-controls="offer-more">Explore the Christmas offer</button>
      <div class="offer-more" id="offer-more" hidden>
        <h3 tabindex="-1">The {e(O['collection'])}</h3>
        <ul class="inc">
          <li>Eight hours of wedding day coverage, one filmmaker</li>
          <li>A 5–6 minute wedding film</li>
          <li>A 60-second vertical teaser</li>
          <li>A full speeches and toasts film</li>
          <li>A private online film gallery</li>
          <li>{e(O['gift'])}</li>
        </ul>
        <table class="math">
          <tr><td>{e(O['collection'])}</td><td>{money(O['collection_price'])}</td></tr>
          <tr><td>Christmas invitation</td><td>&minus;{money(O['discount'])}</td></tr>
          <tr><td>Your collection</td><td>{money(offer_price)}</td></tr>
          <tr><td>Today, to hold your date</td><td>{money(O['initial_payment'])}</td></tr>
          <tr><td>Rest of the {O['retainer_pct']}% retainer, due {short_date(O['retainer_balance_due'])}</td><td>{money(retainer_rest)}</td></tr>
        </table>
        <p class="fine">Nothing is charged here and nothing is signed. Tap below and I'll use the details from your entry, so there's no second form. I.ll reach out to check your date and send the agreement only if you want to go ahead.</p>
        <button class="btn btn-iv" type="button" id="offer-request">Request my invitation</button>
        <p class="ok-msg" id="offer-ok" role="status"></p>
      </div>
    </div>
  </section>
</section>

<section class="faq" aria-labelledby="faq-h">
  <p class="lbl">Questions</p>
  <h2 id="faq-h">The <i>details.</i></h2>
{faq_html()}
  <p class="rules-link"><a class="btn btn-line" href="/christmas/rules">Read the official rules</a></p>
</section>

</main>
{FOOT}
<script type="application/json" id="xmas-config">{json.dumps(page_cfg)}</script>
<script src="/xmas/christmas.js?v={V}" defer></script>
</body>
</html>
"""

# ---------------- rules ----------------
flags = "".join(f"<li>{e(f)}</li>" for f in C["review_flags"])
F = lambda t: f'<span class="flag">[Review]</span> {t}' if not C["rules_published"] else t
draft_box = "" if C["rules_published"] else f"""<div class="draft" role="note"><strong>Draft for review, not published</strong>
These rules are a draft for Lee to review. Items marked [Review] are undecided. Nothing here is legal advice; have the final version checked before launch.<ol>{flags}</ol></div>"""

R_SPONSOR = F('[Legal business name], doing business as LK Film Co., [mailing address], Dallas, Texas (the "Sponsor").')
R_AREA = F(f"at a venue in the {e(C['region_label'])} area")
R_VIDEO = F("Couples who have already booked another videographer may enter.")
R_LIMITS = F("The wedding date must be open on the Sponsor's calendar. Coverage beyond six hours, travel outside the eligible area and any add-ons are billed at the Sponsor's normal rates. The prize is not transferable and has no cash value. No substitution except by the Sponsor, who may substitute a prize of equal or greater value.")
R_BOOKED = F(f"If the winner has already booked the Sponsor before the drawing, the winner receives the equivalent prize benefit as a {money(P['value'])} credit toward their booked collection. No cash refund beyond amounts actually paid.")
R_TAX = F("The winner is responsible for any taxes on the prize.")
R_REPLY = F("The winner must reply within 72 hours of the first contact attempt.")
R_LAW = F("Texas law governs these rules.")
R_ITEMS = e(", ".join(i[0].lower() + i[1:] for i in P["items"]))
R_ROBOTS = "index, follow" if (LIVE and C["rules_published"]) else "noindex, nofollow, noarchive"

RULES = f"""{head(f"Official Rules | {C['campaign']}", f"Official rules for {C['campaign']} by {C['brand']}", "/christmas/rules",
    extra=f'<link rel="stylesheet" href="/xmas/christmas.css?v={V}">', robots=R_ROBOTS)}
<body>
<header class="rules-top">
  <p class="lbl"><a href="/christmas" style="text-decoration:none">LK Film Co.</a></p>
  <h1>Official Rules</h1>
  <p class="lbl" style="margin-top:18px;opacity:.85">{e(C['campaign'])}</p>
</header>
<main class="rules">
{draft_box}
<p><b>NO PURCHASE NECESSARY TO ENTER OR WIN. A PURCHASE OR PAYMENT OF ANY KIND WILL NOT INCREASE YOUR CHANCES OF WINNING. VOID WHERE PROHIBITED.</b></p>

<h2>1. Sponsor</h2>
<p>{R_SPONSOR} Questions: {e(C['contact']['email'])}.</p>

<h2>2. Eligibility</h2>
<p>Open to legal residents of the United States who are at least {C['min_age']} years old at the time of entry and are engaged to be married, with a wedding date between {long_date(dates_from)} and {long_date(dates_to)} {R_AREA}. The Sponsor, its family members and anyone living in the Sponsor's household are not eligible. {R_VIDEO}</p>

<h2>3. Entry period</h2>
<p>Entries are accepted from the time this giveaway is published until {long_date(C['entries_close'])} at {clock(C['entries_close'])} Central Time (America/Chicago) (the "Entry Period"). Entries received after the Entry Period ends are not eligible. The Sponsor's server clock is the official timekeeper.</p>

<h2>4. How to enter</h2>
<p>Complete the entry form at lkfilmco.com/christmas during the Entry Period. Entry is free. Limit one entry per couple and per email address; duplicate entries are not counted. Entries generated by script, bot or other automated means are void. Agreeing to receive marketing emails or texts is optional and has no effect on eligibility or odds. Sharing a budget is optional and has no effect on eligibility or odds.</p>

<h2>5. Prize</h2>
<p>One (1) prize: {e(P['name'][0].lower() + P['name'][1:])}, consisting of {R_ITEMS}. Approximate retail value (ARV): {money(P['value'])}. {R_LIMITS}</p>
<p>{R_BOOKED}</p>
<p>{R_TAX}</p>

<h2>6. Odds and winner selection</h2>
<p>On or about {long_date(C['winner_announced'])}, the Sponsor will select one winner at random from all eligible entries received during the Entry Period, with each eligible entry having an equal chance. Odds of winning depend on the number of eligible entries received. The drawing is recorded in an audit log.</p>

<h2>7. Winner notification</h2>
<p>The winner will be contacted by email and, if a phone number was provided, by text. {R_REPLY} If the winner cannot be reached, does not reply in time, is found ineligible or declines the prize, an alternate winner will be drawn at random from the remaining eligible entries using the same process. The Sponsor will never ask the winner for payment or card details to claim the prize. The winner's first name and the initial of their last name may be announced on the Sponsor's Instagram only with the winner's permission.</p>

<h2>8. Separate booking offer</h2>
<p>After entering, entrants may be shown an optional booking offer for the {e(O['collection'])}. The offer is separate from this giveaway. Booking does not increase anyone's chances of winning, and not booking does not decrease them. A winner who has booked receives the equivalent prize benefit described in section 5.</p>

<h2>9. Privacy</h2>
<p>Entry information is collected by the Sponsor to run this giveaway and contact the winner. It is stored securely, seen only by the Sponsor, never displayed publicly and never sold. Names, emails, phone numbers, wedding dates and venues are not sent to analytics or advertising platforms. Marketing emails or texts are sent only to entrants who opted in and can be stopped at any time. See the <a href="/privacy">privacy policy</a>.</p>

<h2>10. Platform disclaimer</h2>
<p>This giveaway is in no way sponsored, endorsed or administered by, or associated with, Instagram, TikTok, Facebook or Meta. By entering, entrants release those platforms from any liability connected with this giveaway.</p>

<h2>11. General</h2>
<p>The Sponsor may disqualify entries that are fraudulent, incomplete or that violate these rules, and may cancel or change this giveaway if it cannot run as planned. {R_LAW}</p>

<h2>12. Winner announcement</h2>
<p>For the winner's first name and last initial, contact {e(C['contact']['email'])} after {long_date(C['winner_announced'])}.</p>
<p style="margin-top:40px"><a class="btn btn-line" href="/christmas">Back to the giveaway</a></p>
</main>
{FOOT}
</body>
</html>
"""

ADMIN = f"""{head("Christmas Giveaway Admin", "Private.", "/admin/christmas", extra=f'<link rel="stylesheet" href="/xmas/admin.css?v={V}">', robots="noindex, nofollow, noarchive", analytics=False, og=False)}
<body>
<main id="app">
  <section id="login" class="login">
    <p class="k">LK Film Co.</p>
    <h1>Christmas Giveaway</h1>
    <form id="login-form">
      <label for="pass">Passcode</label>
      <input id="pass" type="password" autocomplete="current-password" required>
      <button type="submit">Sign in</button>
      <p id="login-msg" class="msg" role="alert"></p>
    </form>
  </section>
  <section id="dash" hidden></section>
</main>
<script src="/xmas/admin.js?v={V}" defer></script>
</body>
</html>
"""

(ROOT / "christmas.html").write_text(CHRISTMAS)
(ROOT / "christmas-rules.html").write_text(RULES)
(ROOT / "admin-christmas.html").write_text(ADMIN)

server_cfg = {k: C[k] for k in ("status", "entries_open", "entries_close", "winner_announced", "eligible_wedding_dates", "min_age", "contact")}
server_cfg["offer"] = O
(ROOT / "api/_lib/xmas-config.mjs").write_text(
    "// Generated by tools/christmas/build.py from tools/christmas/config.json. Do not edit by hand.\n"
    f"export const CONFIG = {json.dumps(server_cfg, indent=2, ensure_ascii=False)};\n"
)

# vercel.json: rewrites + noindex headers, edited as text to keep the file's formatting.
vj_path = ROOT / "vercel.json"
vj = vj_path.read_text()
want = [
    '{ "source": "/christmas", "destination": "/christmas.html" }',
    '{ "source": "/christmas/rules", "destination": "/christmas-rules.html" }',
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
print("built christmas.html, christmas-rules.html, admin-christmas.html, api/_lib/xmas-config.mjs")
print(f"offer: {money(O['collection_price'])} - {money(O['discount'])} = {money(offer_price)}; retainer {money(retainer)}; due Jan 15 {money(retainer_rest)}")
