"""Browser test of the AI features using canned Gemini responses (no API key or network needed).

    GEMINI_FAKE=1 uvicorn api.main:app --port 8000      # fake mode: test only, responses are marked [TEST]
    python -m tests.e2e_ai [--chrome /path/to/chrome] [--shots out_dir]

Checks: read-aloud recording in the diagnostic (fake microphone) auto-marks the item, AI group activities,
parent note with WhatsApp link, AI story generation and approval.
"""

import argparse
from pathlib import Path

from playwright.sync_api import sync_playwright

from tests.helpers import answer_item, current_skill, set_lang, set_role

BASE = "http://localhost:8000/app/"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--chrome", default=None)
    ap.add_argument("--shots", default=None)
    args = ap.parse_args()
    shots = Path(args.shots) if args.shots else None
    if shots:
        shots.mkdir(parents=True, exist_ok=True)

    with sync_playwright() as p:
        launch = {"args": ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"]}
        if args.chrome:
            launch["executable_path"] = args.chrome
        browser = p.chromium.launch(**launch)
        ctx = browser.new_context(viewport={"width": 420, "height": 900}, permissions=["microphone"])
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
        assert "AI" in page.locator(".topbar .status").inner_text(), "server should report Gemini (fake) available"

        page.fill(".add-child input", "Zara")
        page.select_option(".add-child select", "2")
        page.click(".add-child button")
        page.locator(".child-row", has_text="Zara").locator(".btn").click()
        page.wait_for_selector(".instruction")

        # Answer until the read-aloud story item shows the recorder, then record it
        recorded = False
        for _ in range(40):
            if "#/diagnose/" not in page.url:
                break
            if not recorded and page.locator(".btn.mic").count():
                before = page.locator(".progress").inner_text()
                page.click(".btn.mic")
                page.wait_for_selector(".btn.mic.recording")
                page.wait_for_timeout(800)
                page.click(".btn.mic.recording")
                page.wait_for_selector(".read-result", timeout=8000)
                if shots:
                    page.screenshot(path=str(shots / "7_read_aloud.png"))
                page.wait_for_function(f"() => !document.querySelector('.progress') || document.querySelector('.progress').innerText !== {before!r}", timeout=6000)
                recorded = True
                print("Read-aloud scoring OK (auto-marked from AI score)")
                continue
            before = page.locator(".progress").inner_text()
            sid = current_skill(page)
            # numeracy wrong (creates a group); reading right except comprehension, so the story item gets asked
            answer_item(page, not sid.startswith("N") and sid != "R6")
            page.wait_for_function(f"() => !location.hash.startsWith('#/diagnose/') || (document.querySelector('.progress') && document.querySelector('.progress').innerText !== {before!r})", timeout=5000)
        assert recorded, "no read-aloud item with recorder appeared"
        page.wait_for_selector(".skillmap")

        # Parent note
        page.wait_for_timeout(300)
        with page.expect_response("**/ai/summary") as resp:
            page.get_by_role("button", name="For parents").click()
        assert resp.value.status == 200
        page.wait_for_selector(".note")
        assert page.locator("a[href^='https://wa.me/']").count() == 1
        print("Parent note + WhatsApp link OK")

        # AI activities on a group page
        page.goto(BASE + "#/dashboard")
        page.locator("a.group").first.click()
        page.wait_for_selector("text=Generate activities")
        page.click("text=Generate activities")
        page.wait_for_selector("text=AI سرگرمی 1")
        print("AI group activities OK")
        if shots:
            page.screenshot(path=str(shots / "8_ai_activities.png"), full_page=True)

        # Story generation + approval
        page.goto(BASE + "#/settings")
        page.click("text=Generate a story")
        page.wait_for_selector(".story-review")
        page.get_by_role("button", name="Approve").click()
        page.wait_for_selector("text=Approved")
        print("AI story generate + approve OK")

        assert not errors, f"Page errors: {errors}"
        browser.close()
    print("E2E AI OK")


if __name__ == "__main__":
    main()
