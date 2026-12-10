"""Browser test of teacher and student dashboards and teacher -> student notifications.

    uvicorn api.main:app --port 8000
    python -m tests.e2e_roles [--chrome /path/to/chrome] [--shots out_dir]

Flow: teacher adds a child and sets a PIN -> student picks their name, sees "Take your first test", takes it ->
teacher assigns a retest -> the student's bell and task list show it -> student completes it -> the task
disappears for the student and shows as done for the teacher. Also checks students can't open teacher pages.
"""

import argparse
from pathlib import Path

from playwright.sync_api import sync_playwright

from tests.helpers import answer_item, current_skill, set_lang

BASE = "http://localhost:8000/app/"
KNOWS = {"R1", "R2", "R3", "N1", "N2", "N3", "N4", "N6"}


def take_test(page):
    while "#/diagnose/" in page.url:
        before = page.locator(".progress").inner_text(timeout=5000)
        answer_item(page, current_skill(page) in KNOWS)
        page.wait_for_function(f"() => !location.hash.startsWith('#/diagnose/') || (document.querySelector('.progress') && document.querySelector('.progress').innerText !== {before!r})", timeout=5000)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--chrome", default=None)
    ap.add_argument("--shots", default=None)
    args = ap.parse_args()
    shots = Path(args.shots) if args.shots else None
    if shots:
        shots.mkdir(parents=True, exist_ok=True)
    shot = lambda name: shots and page.screenshot(path=str(shots / name), full_page=True)

    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=args.chrome) if args.chrome else p.chromium.launch()
        page = browser.new_page(viewport={"width": 1180, "height": 900})
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))

        # First launch -> role picker
        page.goto(BASE)
        page.wait_for_selector(".role-card")
        set_lang(page, "en")
        page.reload()
        page.wait_for_selector("text=Who is using Buniyaad?")
        page.click("text=Open as teacher")
        page.wait_for_selector(".page-actions")

        # Teacher adds a child and sets a PIN
        page.goto(BASE + "#/")
        page.fill(".add-child input", "Ayesha")
        page.select_option(".add-child select", "3")
        page.click(".add-child button")
        page.wait_for_selector(".child-row:has-text('Ayesha')")
        page.goto(BASE + "#/settings")
        page.fill(".pin-tools input", "1234")
        page.click(".pin-tools >> text=Save")
        page.wait_for_selector("text=A PIN is set")

        # Switch to student
        page.click(".role-chip")
        page.wait_for_selector(".kid")
        shot("r1_welcome.png")
        page.click(".kid[data-name='Ayesha']")
        page.wait_for_selector("text=Take your first test")
        page.click(".first-test >> text=Start test")
        page.wait_for_selector(".instruction")
        assert page.locator("text=Undo last answer").count() == 0, "students should not see Undo"
        take_test(page)
        page.wait_for_selector(".hero")
        page.wait_for_selector(".skillmap")
        assert page.locator(".help-card").count() >= 1
        shot("r2_student_dashboard.png")
        print("Student first test OK")

        # Students can't open teacher pages
        page.goto(BASE + "#/dashboard")
        page.wait_for_function("location.hash.startsWith('#/me')")
        print("Student route guard OK")

        # Back to teacher: PIN required
        page.click(".role-chip")
        page.wait_for_selector(".role-card")
        page.fill(".role-card.teacher input", "0000")
        page.click("text=Open as teacher")
        page.wait_for_selector("text=Wrong PIN")
        page.fill(".role-card.teacher input", "1234")
        page.click("text=Open as teacher")
        page.wait_for_selector(".kpis")
        shot("r3_teacher_dashboard.png")

        # Teacher assigns a retest to Ayesha from her page
        page.goto(BASE + "#/")
        page.locator(".child-row", has_text="Ayesha").locator(".child-main").click()
        page.click("text=Assign retest")
        page.wait_for_selector(".assign-list >> text=Pending")
        print("Teacher assigned retest OK")

        # Student sees the notification
        page.click(".role-chip")
        page.click(".kid[data-name='Ayesha']")
        page.wait_for_selector(".bell-count")
        assert page.locator(".bell-count").inner_text().strip() == "1"
        assert page.locator(".task.new").count() == 1
        shot("r4_student_notification.png")
        page.click(".task >> text=Start test")
        page.wait_for_selector(".instruction")
        take_test(page)
        page.wait_for_selector(".hero")
        assert page.locator(".bell-count").count() == 0, "notification should clear after finishing"
        assert page.locator(".result").count() == 2
        print("Student completed assigned retest OK")

        # Teacher sees it as done
        page.click(".role-chip")
        page.fill(".role-card.teacher input", "1234")
        page.click("text=Open as teacher")
        page.wait_for_selector(".kpis")
        assert page.locator(".assign-list >> text=Done").count() >= 1
        print("Teacher sees assignment done OK")

        assert not errors, f"Page errors: {errors}"
        browser.close()
    print("E2E ROLES OK")


if __name__ == "__main__":
    main()
