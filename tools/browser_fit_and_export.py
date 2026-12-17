import sys,time
from playwright.sync_api import sync_playwright
page_file,img,q,outzip=sys.argv[1:5]
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--allow-file-access-from-files'])
    pg=b.new_page(viewport={'width':1280,'height':900},accept_downloads=True)
    pg.on('console',lambda m:print('console',m.text) if 'rror' in m.text else None)
    import os;pg.goto('file://'+os.path.abspath(page_file))
    pg.screenshot(path='ui_empty.png',full_page=True)
    pg.select_option('#quality',q);pg.set_input_files('#file',img);pg.wait_for_timeout(1500)
    pg.click('#fit')
    pg.wait_for_function("document.getElementById('status').textContent.includes('verification complete')||document.getElementById('status').textContent.includes('rror')",timeout=1800000)
    print(pg.inner_text('#status'))
    pg.wait_for_timeout(4000)
    t=time.time()
    with pg.expect_download(timeout=900000) as dl: pg.click('#gamepack')
    dl.value.save_as(outzip);print('pack',time.time()-t,pg.inner_text('#packstatus'))
    pg.wait_for_timeout(1500);pg.screenshot(path='ui_done.png',full_page=True)
    b.close()
