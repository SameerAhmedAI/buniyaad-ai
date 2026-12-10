"""End-to-end test of the teacher app in a real browser (Playwright).

Starts nothing itself: run the server first, then this script.
    uvicorn api.main:app --port 8000
    pip install playwright && playwright install chromium
    python -m tests.e2e_app [--chrome /path/to/chrome] [--shots out_dir]

Checks: add children, run full adaptive diagnostics, child result, dashboard groups,
group page, and that everything still loads with the network switched off.
"""

import argparse
from pathlib import Path

from playwright.sync_api import sync_playwright

from tests.helpers import answer_item, current_skill, set_lang, set_role

BASE = "http://localhost:8000/app/"
# Simulated children: skills each one has mastered
KIDS = {
    "Ayesha": (3, {"R1", "R2", "R3", "N1", "N2", "N4", "N6"}),
    "Ali": (3, {"R1", "R2", "N1", "N2", "N4"}),
    "Fatima": (4, {"R1", "R2", "R3", "R4", "R5", "N1", "N2", "N3", "N4", "N5", "N6"}),
}


def run_diagnostic(page, mastered):
    asked = 0
    while "#/diagnose/" in page.url:
        before = page.locator(".progress").inner_text(timeout=5000)
        answer_item(page, current_skill(page) in mastered)
        asked += 1
        page.wait_for_function(f"() => !location.hash.startsWith('#/diagnose/') || (document.querySelector('.progress') && document.querySelector('.progress').innerText !== {before!r})", timeout=5000)
        assert asked < 60, "diagnostic did not finish"
    return asked


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--chrome", default=None)
    ap.add_argument("--shots", default=None)
    args = ap.parse_args()
    shots = Path(args.shots) if args.shots else None
    if shots:
        shots.mkdir(parents=True, exist_ok=True)

    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=args.chrome) if args.chrome else p.chromium.launch()
        ctx = browser.new_context(viewport={"width": 420, "height": 900}, locale="ur-PK")
        page = ctx.new_page()
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(BASE + "#/welcome")
        page.wait_for_selector(".role-card")
        # These checks use Urdu and English text, so run in bilingual mode, as the teacher
        set_lang(page, "both")
        set_role(page, "teacher")
        page.goto(BASE + "#/")
        page.reload()
        page.wait_for_selector(".add-child")

        for name, (cls, _) in KIDS.items():
            page.fill(".add-child input", name)
            page.select_option(".add-child select", str(cls))
            page.click(".add-child button")
            page.wait_for_selector(f"text={name}")

        for name, (_, mastered) in KIDS.items():
            page.goto(BASE + "#/")
            page.locator(".child-row", has_text=name).locator(".btn").click()
            page.wait_for_selector(".instruction")
            if shots and name == "Ayesha":
                page.screenshot(path=str(shots / "1_diagnostic.png"))
            n = run_diagnostic(page, mastered)
            page.wait_for_selector(".skillmap")
            print(f"{name}: {n} items, gaps shown: {page.locator('.first-gaps').inner_text().strip()!r}")
            if shots and name == "Ayesha":
                page.screenshot(path=str(shots / "2_child_result.png"), full_page=True)

        page.goto(BASE + "#/dashboard")
        page.wait_for_selector(".groups")
        groups = page.locator(".group").count()
        print(f"Dashboard groups: {groups}")
        if shots:
            page.screenshot(path=str(shots / "3_dashboard.png"), full_page=True)

        page.locator("a.group").first.click()
        page.wait_for_selector(".activity")
        print("Group page OK")
        if shots:
            page.screenshot(path=str(shots / "4_group.png"), full_page=True)

        # ---- Phase 2: learning loop for Ayesha (numeracy) -----------------------------------
        page.goto(BASE + "#/")
        page.locator(".child-row", has_text="Ayesha").locator(".child-main").click()
        page.wait_for_selector(".practice-buttons a")
        before = page.locator(".first-gaps").inner_text()
        page.locator(".practice-buttons a", has_text="حساب").click()
        mastered = False
        for session in range(6):
            page.wait_for_selector("text=شروع کریں")
            is_check = page.locator("text=Mastery check").count() > 0
            page.click("text=شروع کریں")
            first = True
            while page.locator(".option").count():
                if first and not is_check and session == 0:
                    page.locator(".option:not([data-c])").first.click()   # deliberate mistake
                    page.wait_for_selector(".hint")
                    if shots:
                        page.screenshot(path=str(shots / "5_practice_hint.png"))
                    page.click(".feedback .btn")
                else:
                    page.locator(".option[data-c]").click()
                    page.wait_for_timeout(1000)
                first = False
                if page.locator(".big-emoji").count():
                    break
            page.wait_for_selector(".big-emoji")
            if is_check:
                assert page.locator("text=نئی مہارت مکمل").count(), "mastery check should pass"
                mastered = True
                if shots:
                    page.screenshot(path=str(shots / "6_mastered.png"))
                break
            page.click("text=دوبارہ مشق")
        assert mastered, "never reached a passed mastery check"
        page.goto(BASE + "#/")
        page.locator(".child-row", has_text="Ayesha").locator(".child-main").click()
        page.wait_for_selector("text=Practice progress")
        after = page.locator(".first-gaps").inner_text()
        assert before != after, "next target should change after mastery"
        print(f"Learning loop OK: mastered via practice, next target: {after.splitlines()[0]!r}")

        # Group page shows the lesson card
        page.goto(BASE + "#/dashboard")
        page.locator("a.group").first.click()
        page.wait_for_selector(".lesson")
        print("Lesson card OK")

        # Offline: reload with the network cut
        page.wait_for_timeout(500)
        ctx.set_offline(True)
        page.goto(BASE + "#/dashboard")
        page.wait_for_selector(".groups", timeout=8000)
        assert "آف لائن" in page.locator(".topbar .status").inner_text()
        print("Offline reload OK")
        ctx.set_offline(False)

        # ---- English mode -------------------------------------------------------------------
        set_lang(page, "en")
        page.goto(BASE + "#/")
        page.reload()
        page.wait_for_selector(".add-child")
        assert page.evaluate("document.documentElement.dir") == "ltr"
        nav_text = page.locator(".bottomnav").inner_text()
        assert all(w in nav_text for w in ("Dashboard", "Class", "Settings")), nav_text
        page.locator(".child-row", has_text="Ali").locator(".btn").click()
        page.wait_for_selector(".instruction")
        instr = page.locator(".instruction").inner_text()
        assert not any("\u0600" <= ch <= "\u06ff" for ch in instr), f"instruction should be English: {instr}"
        page.goto(BASE + "#/dashboard")
        page.locator("a.group").first.click()
        page.wait_for_selector("text=1. With objects")
        if shots:
            page.screenshot(path=str(shots / "11_english_group.png"), full_page=True)
        page.goto(BASE + "#/")
        page.locator(".child-row", has_text="Fatima").locator(".child-main").click()
        page.locator(".practice-buttons a").first.click()
        page.click("text=Start ▶")
        page.wait_for_selector(".option")
        prompt = page.locator(".instruction").inner_text()
        assert not any("\u0600" <= ch <= "\u06ff" for ch in prompt), f"prompt should be English: {prompt}"
        if shots:
            page.screenshot(path=str(shots / "12_english_practice.png"))
        # top-bar button cycles English -> Urdu
        page.click(".langbtn")
        page.wait_for_function("document.documentElement.dir === 'rtl'")
        print("English mode OK")
        set_lang(page, "both")
        page.reload()

        # ---- Phase 4: demo class -------------------------------------------------------------
        page.goto(BASE + "#/settings")
        page.click("text=Load demo class")
        page.click("text=Tap again")
        page.wait_for_selector(".demo-banner")
        assert page.locator(".group").count() > 5
        print("Demo class OK")

        assert not errors, f"Page errors: {errors}"
        browser.close()
    print("E2E OK")


if __name__ == "__main__":
    main()
