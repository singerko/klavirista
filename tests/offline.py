"""Open the portable build from disk, with no server and no external network."""
import json
from pathlib import Path
from playwright.sync_api import sync_playwright, expect


def check(engine):
    browser = engine.launch()
    try:
        page = browser.new_page(offline=True, viewport={"width": 1920, "height": 1080})
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.goto(Path("dist/Klavir.html").resolve().as_uri())
        expect(page.locator("#title")).to_have_text("Valčík svetlušiek")
        page.click("#play")
        page.wait_for_function("Number(document.querySelector('#seek').value) >= 12", timeout=25000)
        page.click("#play")
        expect(page.locator("#play")).to_contain_text("Hrať")
        page.click("#settings")
        page.get_by_text("Plynulosť a zvuk", exact=True).click()
        expect(page.locator("#stat-audio")).to_have_text("Klavírne vzorky")
        with page.expect_download() as download:
            page.get_by_text("Uložiť výsledky", exact=True).click()
        report_path = Path(f"screenshots/{engine.name}-timing.json")
        download.value.save_as(report_path)
        report = json.loads(report_path.read_text())
        assert report["frameIntervals"] > 0 and report["fps"] > 0
        assert report["audio"] == "samples"
        page.get_by_text("Vynulovať", exact=True).click()
        expect(page.locator("#stat-fps")).to_have_text("—")
        page.click("#close")
        page.set_viewport_size({"width": 1366, "height": 768})
        page.click("#library")
        page.locator("input[type=file]").set_input_files("klavir/examples/test.piano.json")
        expect(page.locator("#title")).to_have_text("Technický test")
        page.click("#step")
        expect(page.locator("#step")).to_have_class("active")
        expect(page.locator("#stepGuide")).to_contain_text("Stlač c♯ (5) + g♯ (1)")
        expect(page.locator("#stepGuide")).to_contain_text("Stlač h1")
        page.click("#settings")
        page.get_by_label("Slovenské oktávy").uncheck()
        page.click("#close")
        expect(page.locator("#stepGuide")).to_contain_text("Stlač C♯3 (5) + G♯3 (1)")
        expect(page.locator("#stepGuide")).to_contain_text("Stlač H4")
        page.keyboard.press("ArrowRight")
        expect(page.locator("#clock")).to_have_text("0:01")
        expect(page.locator("#stepGuide")).to_contain_text("Stlač C5")
        page.click("#library")
        page.locator("input[type=file]").set_input_files("klavir/examples/test.piano.json")
        expect(page.locator("#alert")).to_contain_text("už je v knižnici")
        expect(page.locator("#clock")).to_have_text("0:01")
        page.click("#library")
        expect(page.locator("section").get_by_text("Technický test", exact=True)).to_have_count(1)
        page.click("#close")
        expect(page.locator("#alert")).to_be_hidden()
        page.keyboard.press("ArrowLeft")
        expect(page.locator("#clock")).to_have_text("0:00")
        page.screenshot(path=f"screenshots/{engine.name}-offline.png")
        assert not errors, errors
    finally:
        browser.close()


if __name__ == "__main__":
    Path("screenshots").mkdir(exist_ok=True)
    failed = []
    with sync_playwright() as pw:
        for engine in (pw.chromium, pw.firefox):
            try:
                check(engine)
                print(engine.name, "OK")
            except Exception as error:
                failed.append(engine.name)
                print(engine.name, error)
    if failed:
        raise SystemExit("Neúspešné testy z disku – " + ", ".join(failed))
