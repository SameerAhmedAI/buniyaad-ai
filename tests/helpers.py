"""Shared browser-test helpers."""

import re


def answer_item(page, correct: bool):
    """Answer the current diagnostic item, correctly or not, whatever its format."""
    if page.locator(".numpad").count():
        ans = page.locator(".numpad").get_attribute("data-a")
        value = ans if correct else str(int(ans) + 1)
        for ch in value:
            page.locator(f".pad-key[data-k='{ch}']").click()
        page.click(".pad-ok")
    elif page.locator(".options .option").count():
        page.locator(".option[data-c]" if correct else ".option:not([data-c])").first.click()
    else:
        page.click(".btn.yes" if correct else ".btn.no")


def current_skill(page) -> str:
    return re.search(r"\((\w+)\)", page.locator(".progress").inner_text(timeout=5000)).group(1)


def set_lang(page, lang: str):
    """Saves the language and applies it to the running app (no reload needed)."""
    page.evaluate(f"async () => {{ const m = await import('./js/i18n.js'); await m.setLang('{lang}'); }}")


def set_role(page, role: str, student_id: str | None = None):
    """Saves the role and applies it to the running app, so the route guard sees it immediately."""
    sid = f"'{student_id}'" if student_id else "null"
    page.evaluate(f"async () => {{ const m = await import('./js/screens/welcome.js'); await m.setRole('{role}', {sid}); }}")
