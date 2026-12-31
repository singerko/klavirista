"""Generate Slovak guide screenshots using only the bundled example and a virtual MIDI input."""
import json
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

out = Path('docs/obrazovky')
out.mkdir(parents=True, exist_ok=True)
with sync_playwright() as pw:
    browser = pw.chromium.launch()
    page = browser.new_page(offline=True, viewport={'width': 1440, 'height': 900})
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.add_init_script("""
        const port = {name:'Testovací klavír', state:'connected'}
        const access = {inputs: new Map([['1',port]])}
        Object.defineProperty(navigator,'requestMIDIAccess',{value:async()=>access})
        window.midiEvent = (...data) => port.onmidimessage({data,timeStamp:performance.now()})
        window.disconnectTest = () => {port.state='disconnected';access.onstatechange()}
    """)
    page.goto(Path('dist/Klavir.html').resolve().as_uri())
    expect(page.locator('#title')).to_have_text('Valčík svetlušiek')

    def shot(name, panel=True):
        page.mouse.move(2, 2)
        target = page.locator('aside') if panel else page
        if panel:
            page.locator('aside').evaluate('el => el.scrollTop = 0')
            assert page.locator('aside').evaluate('el => el.scrollHeight <= el.clientHeight + 1'), name
        target.screenshot(path=out / (name + '.png'), animations='disabled')

    def close():
        page.click('#close')

    def button(name):
        page.locator('aside').get_by_text(name, exact=True).click()

    def setting(name):
        page.click('#settings')
        button(name)

    page.locator('#seek').evaluate("(el)=>{el.value=5.32;el.dispatchEvent(new Event('input'))}")
    expect(page.locator('#bar')).to_contain_text('Takt 3 /')
    shot('hra', False)
    page.click('#step')
    expect(page.locator('#stepGuide')).to_be_visible()
    shot('krok', False)
    page.click('#settings')
    page.get_by_label('Noty nad padajúcimi tónmi').check()
    close()
    page.click('#home')
    expect(page.locator('#sheet')).to_be_visible()
    shot('noty', False)
    page.click('#settings')
    page.get_by_label('Posuvný riadok nôt').check()
    close()
    page.locator('#seek').evaluate("(el)=>{el.value=7;el.dispatchEvent(new Event('input'))}")
    expect(page.locator('#bar')).to_contain_text('Takt 4 /')
    for x in (730, 1130):
        page.locator('#sheet').click(position={'x':x,'y':60})
    expect(page.locator('#alert')).to_contain_text('Takty 4–5')
    page.keyboard.press('Escape')
    shot('posuvne-noty', False)
    page.click('#home')
    page.set_viewport_size({'width':1440,'height':1950})
    page.click('#settings')
    page.get_by_label('Posuvný riadok nôt').uncheck()
    page.get_by_label('Noty nad padajúcimi tónmi').uncheck()
    shot('nastavenia')
    page.get_by_label('Odpočet (takty)').press('Home')
    close()
    for control, name in [('library','skladby'),('review','upozornenia'),('speed','tempo'),('hands','ruky')]:
        page.click('#'+control)
        shot(name)
        close()
    setting('Ruky')
    for preset, name, left, right in [
        ('Hráš ľavú', 'hras-lavu', False, True),
        ('Hráš pravú', 'hras-pravu', True, False),
        ('Len ľavá', None, True, False),
        ('Len pravá', None, False, True),
        ('Obe', None, True, True),
    ]:
        button(preset)
        for i, audible in enumerate((left, right)):
            expect(page.get_by_label('Zvuk', exact=True).nth(i)).to_be_checked(checked=audible)
            expect(page.get_by_label('Zobraziť', exact=True).nth(i)).to_be_checked(checked=bool(name) or audible)
        if name:
            shot(name)
    close()
    page.click('#speed')
    button('50 %')
    page.click('#loop')
    for s, index in zip(page.locator('select').all(), [42,45]):
        s.select_option(index=index)
    page.locator('#grid .active').first.scroll_into_view_if_needed()
    shot('slucka')
    close()
    setting('Efekty')
    page.get_by_label('Vlna').check()
    shot('efekty')
    close()
    page.click('#normalSpeed')
    page.click('#play')
    page.wait_for_function("Number(document.querySelector('#seek').value) >= 2", timeout=10000)
    page.click('#play')
    setting('Plynulosť a zvuk')
    shot('meranie')
    close()
    page.click('#home')
    setting('Nácvik s klavírom')
    if page.locator('#midiStatus').inner_text() == 'Nepripojené':
        button('Pripojiť klavír')
    expect(page.locator('#midiStatus')).to_contain_text('Testovací klavír')
    button('Čakať na tóny')
    shot('midi')
    close()
    page.click('#play')
    expect(page.locator('#stepGuide')).to_contain_text('Čakám na teba')
    page.evaluate('disconnectTest()')
    expect(page.locator('#play')).to_contain_text('Hrať')
    expect(page.locator('#record')).to_be_hidden()
    page.reload()
    expect(page.locator('#title')).to_have_text('Valčík svetlušiek')
    page.click('#home')
    setting('Nácvik s klavírom')
    if page.locator('#midiStatus').inner_text() == 'Nepripojené':
        button('Pripojiť klavír')
    button('Nečakať')
    button('● Nahrať moju hru')
    expect(page.locator('#mode')).to_contain_text('Nahrávam')
    page.evaluate('midiEvent(144,48,80)')
    page.wait_for_timeout(300)
    page.evaluate('midiEvent(128,48,0)')
    page.wait_for_function("Number(document.querySelector('#seek').value) >= 1", timeout=10000)
    page.click('#record')
    expect(page.locator('h2')).to_have_text('Moja hra')
    shot('porovnanie')
    with page.expect_download() as recording:
        button('Exportovať nahrávku ako skladbu')
    student = browser.new_page(offline=True)
    student.goto(Path('dist/Klavir.html').resolve().as_uri())
    student.click('#library')
    student.locator('input[type=file]').set_input_files(
        dict(name='hra.piano.json',mimeType='application/json',buffer=recording.value.path().read_bytes()))
    expect(student.locator('#title')).to_have_text('Valčík svetlušiek · nahrávka')
    student.click('#step')
    expect(student.locator('#stepGuide')).to_be_visible()
    student.close()
    page.reload()
    expect(page.locator('#title')).to_have_text('Valčík svetlušiek')
    page.click('#library')
    button('Nahrať z klavíra')
    dialog = page.get_by_role('dialog')
    if dialog.get_by_text('Pripojiť klavír').is_visible():
        dialog.get_by_text('Pripojiť klavír').click()
    expect(dialog.locator('strong')).to_contain_text('Testovací klavír')
    dialog.get_by_label('Názov skladby').fill('Moja prvá skladba')
    dialog.get_by_label('Takt').select_option(label='3/4')
    dialog.get_by_label('Tempo').fill('90')
    dialog.get_by_text('● Spustiť nahrávanie').click()
    expect(dialog.locator('output')).to_contain_text('Čakám na prvý tón')
    page.mouse.move(2, 2)
    dialog.screenshot(path=out / 'nova-midi.png')
    page.evaluate('midiEvent(144,48,80);midiEvent(144,65,90);midiEvent(176,64,127)')
    page.wait_for_timeout(300)
    page.evaluate('midiEvent(128,48,0);midiEvent(128,65,0)')
    page.wait_for_timeout(150)
    page.evaluate('disconnectTest()')
    expect(dialog.locator('output')).to_contain_text('Počet tónov: 2')
    dialog.get_by_text('Uložiť do knižnice').click()
    expect(page.locator('#title')).to_have_text('Moja prvá skladba')
    page.reload()
    expect(page.locator('#title')).to_have_text('Moja prvá skladba')
    page.click('#library')
    with page.expect_download() as exported:
        page.get_by_text('Exportovať',exact=True).last.click()
    piece = json.loads(exported.value.path().read_bytes())
    assert piece['meter']==[3,4] and piece['tempos'][0][1]==90
    bar = piece['bars'][0]
    assert bar['L'][0][0]==0 and bar['L'][0][2:]==['C3',80] and bar['R'][0][2:]==['F4',90]
    assert bar['pedal'][0][1] > bar['L'][0][1]
    # Manual stop, one-hand override and a name containing spaces.
    page.reload()
    expect(page.locator('#title')).to_have_text('Moja prvá skladba')
    page.click('#library')
    button('Nahrať z klavíra')
    if dialog.get_by_text('Pripojiť klavír').is_visible():
        dialog.get_by_text('Pripojiť klavír').click()
    dialog.get_by_label('Názov skladby').fill('Pravá ruka')
    dialog.get_by_label('Ruky').select_option(value='R')
    dialog.get_by_text('● Spustiť nahrávanie').click()
    page.evaluate('midiEvent(144,48,80)')
    page.wait_for_timeout(200)
    dialog.get_by_text('■ Zastaviť nahrávanie').click()
    page.evaluate('midiEvent(128,48,0);midiEvent(144,65,90);midiEvent(128,65,0)')
    expect(dialog.locator('output')).to_contain_text('Počet tónov: 1')
    dialog.get_by_text('Uložiť do knižnice').click()
    expect(page.locator('#title')).to_have_text('Pravá ruka')
    page.click('#library')
    with page.expect_download() as exported:
        page.get_by_text('Exportovať',exact=True).last.click()
    bar = json.loads(exported.value.path().read_bytes())['bars'][0]
    assert not bar['L'] and len(bar['R'])==1 and bar['R'][0][2]=='C3'
    unsupported = browser.new_page(offline=True)
    unsupported.add_init_script("Object.defineProperty(navigator,'requestMIDIAccess',{value:undefined})")
    unsupported.goto(Path('dist/Klavir.html').resolve().as_uri())
    unsupported.click('#library')
    expect(unsupported.locator('aside')).to_contain_text('Nahrávanie z klavíra tu nie je možné.')
    expect(unsupported.locator('aside')).to_contain_text('Na počítači skús Google Chrome, Mozilla Firefox alebo Microsoft Edge. Na Androide skús Chrome.')
    expect(unsupported.get_by_role('button',name='Nahrať z klavíra')).to_be_disabled()
    expect(unsupported.get_by_text('Otvoriť súbor .piano.json')).to_be_enabled()
    unsupported.close()
    assert not errors, errors
    browser.close()
