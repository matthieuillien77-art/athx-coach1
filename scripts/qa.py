"""Contrôle qualité visuel de σθένος : pages × tailles × thèmes × dates.

Usage : python3 qa.py <dossier_sortie> [--shots]
Affiche les défauts trouvés, regroupés, et un total.
"""
import json, sys
from collections import defaultdict
from datetime import datetime
from playwright.sync_api import sync_playwright

OUT = sys.argv[1]
SHOTS = "--shots" in sys.argv
BASE = "http://localhost:3100"

VIEWPORTS = {
    "se320": (320, 568), "iphone375": (375, 667), "iphone390": (390, 844),
    "max430": (430, 932), "ipad768": (768, 1024), "desk1280": (1280, 800),
}
DATES = {
    "test": datetime(2026, 10, 19, 18), "force": datetime(2026, 11, 25, 18),
    "repos": datetime(2026, 11, 29, 18), "compet": datetime(2027, 2, 14, 9),
    "maxweek": datetime(2027, 1, 15, 18),
}
PAGES = ["/", "/seance", "/programme", "/coach", "/progres", "/journal", "/tests", "/reglages", "/offline", "/strava-ok"]

SEED = {
    "version": 1, "updatedAt": 1, "maxes": {"s2oh": 100, "squat": 160, "deadlift": 180},
    "tests": [{"id": "t1", "testId": "run_3k", "date": "2026-10-21", "value": 742}],
    "sessions": [
        {"id": "l1", "date": "2026-10-20", "kind": "force", "title": "Force modérée avec un titre assez long pour tester", "durationMin": 60, "rpe": 7, "source": "plan"},
        {"id": "s1", "date": "2026-11-24", "kind": "endurance", "title": "Course du matin", "durationMin": 45, "source": "strava",
         "strava": {"id": 11, "sport": "Run", "distanceM": 9800, "movingTimeS": 2900, "avgHr": 148, "maxHr": 171, "elevationM": 40, "avgSpeed": 3.38}, "stravaId": 11},
    ],
    "overrides": {}, "coach": [], "checks": {"2026-11-25": {"0-0": {"done": True}}},
    "perfs": [{"id": "p1", "date": "2026-11-10", "key": "squat", "load": 120, "reps": 6, "rpe": 8, "e1rm": 168, "source": "seance"}],
    "maxHistory": [{"date": "2026-10-19", "key": "squat", "value": 150}, {"date": "2026-11-10", "key": "squat", "value": 160}],
    "goals": {"squat": {"target": 175, "date": "2027-05-16"}, "s2oh": {"target": 110, "date": "2027-02-14"}},
    "ambitions": "Progresser au SkiErg",
    "exPerfs": [{"id": "x0", "date": "2026-10-22", "name": "DB bench", "load": 20, "reps": 12, "e1rm": 28, "source": "seance"},
                {"id": "x1", "date": "2026-10-28", "name": "Tractions lestées ou strictes", "load": 10, "reps": 8, "e1rm": 112, "source": "seance"}],
    "settings": {"category": "ATHX", "parisDate": "2027-02-14", "madridDate": "2027-05-16", "sandbagKg": 50, "dbKg": 20},
    "profile": {"firstName": "Matthieu", "lastName": "Illien", "heightCm": 183, "weightKg": 95, "weightLog": [{"date": "2026-10-17", "kg": 95}]},
}

# Mesures faites dans la page
PROBE = r"""
() => {
  const W = document.documentElement.clientWidth;
  const issues = [];
  const vis = (el) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && parseFloat(s.opacity) > 0.05; };
  const label = (el) => {
    let t = (el.innerText || el.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ').slice(0, 40);
    return `${el.tagName.toLowerCase()}${el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).slice(0,2).join('.') : ''} «${t}»`;
  };
  // 1. défilement horizontal de la page
  if (document.documentElement.scrollWidth > W + 1) issues.push(['overflow-page', `scrollWidth ${document.documentElement.scrollWidth} > ${W}`]);
  // 2. éléments qui sortent de l'écran à droite / gauche
  for (const el of document.querySelectorAll('main *')) {
    if (!vis(el)) continue;
    const r = el.getBoundingClientRect();
    if (el.closest('svg') && el.tagName.toLowerCase() !== 'svg') continue;
    if (r.right > W + 1 || r.left < -1) { issues.push(['offscreen', label(el) + ` [${Math.round(r.left)}→${Math.round(r.right)}]`]); }
  }
  // 3. texte qui déborde de son conteneur (coupé ou qui dépasse)
  for (const el of document.querySelectorAll('.btn, .pill, .item-name, .item-detail, .eyebrow, h1, h2, h3, .load, .count .value, .chip, .seg button, .nav a, label.field > span, .num')) {
    if (!vis(el)) continue;
    if (el.scrollWidth > el.clientWidth + 2 && getComputedStyle(el).textOverflow !== 'ellipsis') issues.push(['text-overflow', label(el) + ` (${el.scrollWidth}>${el.clientWidth})`]);
  }
  // 4. frères qui se chevauchent dans une rangée flex/grid
  for (const box of document.querySelectorAll('.between, .row, .grid2, .grid3, .chips, .seg, .nav-inner, .topbar')) {
    if (!vis(box)) continue;
    const kids = [...box.children].filter(vis);
    for (let i = 0; i < kids.length; i++) for (let j = i + 1; j < kids.length; j++) {
      const a = kids[i].getBoundingClientRect(), b = kids[j].getBoundingClientRect();
      const ox = Math.min(a.right, b.right) - Math.max(a.left, b.left);
      const oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      if (ox > 2 && oy > 2) issues.push(['overlap', `${label(kids[i])} ⟂ ${label(kids[j])}`]);
    }
  }
  // 5. cibles tactiles trop petites
  for (const el of document.querySelectorAll('button, a.btn, .icon-btn, .nav a, input, select, textarea, summary')) {
    if (!vis(el)) continue;
    if (el.closest('.check')) continue;
    const r = el.getBoundingClientRect();
    const min = el.classList.contains('check') ? 28 : 40;
    if (r.height < min - 0.5 || (r.width < min - 0.5 && !el.matches('input,select,textarea'))) issues.push(['tap-target', label(el) + ` ${Math.round(r.width)}×${Math.round(r.height)}`]);
  }
  // 5b. éléments qui débordent de leur cadre (carte, feuille, encadré…)
  const FRAMES = '.card, .sheet, .liftform, .notice, .count, .lab-ai, .seg, .rest, .today-card, .verse, .lab-day, .chips, .grid2, .grid3, .lab-grid';
  for (const el of document.querySelectorAll('main *, .sheet *, .focus *')) {
    if (!vis(el) || el.closest('svg') && el.tagName.toLowerCase() !== 'svg') continue;
    const frame = el.parentElement && el.parentElement.closest(FRAMES);
    if (!frame || frame === el) continue;
    const fs = getComputedStyle(frame);
    if (fs.overflowX === 'auto' || fs.overflowX === 'scroll') continue;
    const r = el.getBoundingClientRect(), f = frame.getBoundingClientRect();
    const padR = parseFloat(fs.paddingRight) || 0, padL = parseFloat(fs.paddingLeft) || 0;
    const bw = parseFloat(fs.borderRightWidth) || 0;
    if (r.right > f.right - bw + 0.5 || r.left < f.left - 0.5) issues.push(['out-of-frame', label(el) + ' dans ' + label(frame) + ' [' + Math.round(r.left) + '→' + Math.round(r.right) + ' / ' + Math.round(f.left) + '→' + Math.round(f.right) + ']']);
  }
  // 6. texte trop petit
  for (const el of document.querySelectorAll('main *')) {
    if (!vis(el) || el.children.length || !(el.textContent || '').trim()) continue;
    if (el.closest('svg')) continue;
    const fs = parseFloat(getComputedStyle(el).fontSize);
    if (fs < 11) issues.push(['tiny-text', label(el) + ` ${fs}px`]);
  }
  return issues;
}
"""

# Fin de page : le dernier contenu doit rester visible au-dessus de la barre du bas
END_PROBE = r"""
() => {
  window.scrollTo(0, document.documentElement.scrollHeight);
  const nav = document.querySelector('.nav');
  const main = document.querySelector('main');
  if (!nav || !main) return null;
  const navTop = nav.getBoundingClientRect().top;
  let maxBottom = 0, who = '';
  for (const el of main.querySelectorAll('*')) {
    const r = el.getBoundingClientRect(); const s = getComputedStyle(el);
    if (!r.height || s.position === 'fixed' || s.display === 'none') continue;
    if (el.closest('.focus, .sheet-backdrop')) continue;
    if (r.bottom > maxBottom) { maxBottom = r.bottom; who = (el.innerText || el.tagName).trim().slice(0, 30); }
  }
  return { navTop, maxBottom, who };
}
"""


def run():
    found = defaultdict(set)
    errors = defaultdict(set)
    count = 0
    with sync_playwright() as p:
        b = p.chromium.launch()
        for scheme in ["dark", "light"]:
            for vname, (w, h) in VIEWPORTS.items():
                for dname, when in DATES.items():
                    if dname != "force" and vname not in ("se320", "iphone390"):
                        continue  # toutes les dates sur 2 tailles, une date sur les autres
                    ctx = b.new_context(viewport={"width": w, "height": h}, device_scale_factor=2 if w < 800 else 1,
                                        color_scheme=scheme, is_mobile=w < 800, has_touch=w < 800)
                    page = ctx.new_page()
                    page.on("pageerror", lambda e, k=(scheme, vname, dname): errors[str(e)[:160]].add(k))
                    page.on("console", lambda m, k=(scheme, vname, dname): m.type == "error" and errors[m.text[:160]].add(k))
                    page.route("**/api/strava/**", lambda r: r.fulfill(json={"configured": True, "connected": False, "athlete": None, "callbackDomain": "athx-coach1-xi.vercel.app"}))
                    page.route("**/api/sync", lambda r: r.fulfill(json={"configured": False}))
                    page.route("**/api/coach", lambda r: r.fulfill(json={"configured": False}))
                    page.clock.install(time=when)
                    page.goto(BASE + "/offline")
                    page.evaluate("s=>localStorage.setItem('athx-coach:v1', s)", json.dumps(SEED))
                    for path in PAGES:
                        page.goto(BASE + path)
                        page.wait_for_timeout(350)
                        count += 1
                        tag = f"{scheme}/{vname}/{dname}"
                        for kind, msg in page.evaluate(PROBE):
                            found[(path, kind, msg)].add(tag)
                        end = page.evaluate(END_PROBE)
                        if end and end["maxBottom"] > end["navTop"] + 1:
                            found[(path, "hidden-under-nav", f"« {end['who']} » bas {round(end['maxBottom'])} > nav {round(end['navTop'])}")].add(tag)
                        if SHOTS and dname == "force" and vname in ("se320", "iphone390", "desk1280"):
                            page.evaluate("window.scrollTo(0,0)")
                            page.screenshot(path=f"{OUT}/qa_{scheme}_{vname}_{path.strip('/') or 'home'}.png", full_page=True)
                    # interactions : mode focus, feuille de fin, saisie détaillée
                    if dname in ("force", "test"):
                        page.goto(BASE + "/seance")
                        page.wait_for_timeout(300)
                        page.get_by_role("button", name="Mode focus").first.click()
                        page.wait_for_timeout(250)
                        for i in range(4):
                            for kind, msg in page.evaluate(PROBE.replace("main *", ".focus *")):
                                found[("/seance#focus", kind, msg)].add(f"{scheme}/{vname}/{dname}")
                            page.locator(".focus .btn.primary").first.click()
                            page.wait_for_timeout(150)
                            if page.locator(".liftform").count():
                                page.locator(".liftform .btn.primary").click()
                        clip = page.evaluate("()=>{const b=document.querySelector('.focus-body');if(!b)return null;b.scrollTop=0;const t=b.getBoundingClientRect().top;const k=[...b.children].find(c=>c.getBoundingClientRect().height>0);return k?{body:t,first:k.getBoundingClientRect().top}:null}")
                        if clip and clip["first"] < clip["body"] - 1:
                            found[("/seance#focus", "clipped-top", json.dumps(clip))].add(f"{scheme}/{vname}/{dname}")
                        sb = page.evaluate("()=>{const f=document.querySelector('.focus');return f?{sh:f.scrollHeight,ch:f.clientHeight}:null}")
                        if sb and sb["sh"] > sb["ch"] + 1:
                            found[("/seance#focus", "focus-scrolls", f"{sb['sh']}>{sb['ch']}")].add(f"{scheme}/{vname}/{dname}")
                        if SHOTS and vname in ("se320", "iphone390"):
                            page.screenshot(path=f"{OUT}/qa_{scheme}_{vname}_{dname}_focus.png")
                        page.get_by_role("button", name="Quitter le mode focus").click()
                        page.get_by_role("button", name="Saisie détaillée").click()
                        page.wait_for_timeout(250)
                        sh = page.evaluate("()=>{const s=document.querySelector('.sheet');if(!s)return null;const r=s.getBoundingClientRect();return {top:r.top,bottom:r.bottom,h:innerHeight,sh:s.scrollHeight,ch:s.clientHeight,ov:getComputedStyle(s).overflowY}}")
                        if sh and (sh["bottom"] > sh["h"] + 1 or sh["top"] < 0):
                            found[("/seance#sheet", "sheet-offscreen", json.dumps(sh))].add(f"{scheme}/{vname}/{dname}")
                        for kind, msg in page.evaluate(PROBE.replace("main *", ".sheet *")):
                            found[("/seance#sheet", kind, msg)].add(f"{scheme}/{vname}/{dname}")
                        if SHOTS and vname == "se320":
                            page.screenshot(path=f"{OUT}/qa_{scheme}_{vname}_{dname}_sheet.png")
                    ctx.close()
        b.close()
    by_kind = defaultdict(int)
    for (path, kind, msg), tags in sorted(found.items()):
        by_kind[kind] += 1
        t = sorted(tags)
        print(f"[{kind}] {path} :: {msg}  ({len(t)}× ex. {', '.join(t[:3])})")
    for e, tags in errors.items():
        print(f"[js-error] {e} ({len(tags)}×)")
    print(f"\n{count} pages contrôlées · {sum(by_kind.values())} défauts distincts · {len(errors)} erreurs JS · {dict(by_kind)}")


run()
