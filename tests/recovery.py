"""Interrupt real FFmpeg in isolated child processes. Run only with fresh, empty
emulators, MinIO, and MEDIA_WORKER=off npm run start:media (see MEDIA-SETUP.md)."""
import os
import pathlib
import signal
import subprocess
import tempfile
import time
import urllib.error
import urllib.request
from contextlib import contextmanager

import browser as b
from playwright.sync_api import sync_playwright, expect
from uploads import fixture


@contextmanager
def worker(tmp):
    # The process group contains only this test's worker and its own encoder.
    child = subprocess.Popen(
        ['node', '--env-file=server/.env', 'server/worker.mjs'],
        start_new_session=True,
        env={**os.environ, 'TMPDIR': str(tmp), 'STORAGE_PROVIDER': 'minio'},
    )
    try:
        yield child
    finally:
        if child.poll() is None:
            child.terminate()
        assert child.wait(timeout=45) == 0


def check(p, tmp):
    csp = p.locator('meta[http-equiv="Content-Security-Policy"]').get_attribute('content')
    if 'r2.cloudflarestorage.com' in csp or 'http://127.0.0.1:' not in csp:
        raise RuntimeError('Requires local MinIO.')
    if b.fetch(b.store+'mediaSessions').get('documents'):
        raise RuntimeError('Use empty disposable emulators for this check.')
    path = tmp/'original.mp4'
    fixture(path, False)
    b.click(p, 'Add listing')
    p.get_by_role('button', name='Kirana & grocery').click()
    p.fill('[name=title]', 'Video recovery test')
    with p.expect_response(lambda r: r.url.endswith('/v1/drafts') and r.request.method == 'POST') as draft:
        p.locator('input[aria-label="Shop video"]').set_input_files(path)
    listing = draft.value.json()['listingId']
    expect(p.locator('.upload-saved')).to_contain_text('Video processing', timeout=60000)
    original = p.locator('main video').get_attribute('src')
    assert original.startswith('http://127.0.0.1:') and '/originals/' in original
    request = urllib.request.Request(original, headers={'Range':'bytes=0-31'})
    for attempt in range(3):
        with worker(tmp) as child:
            deadline = time.monotonic()+70
            while not list(tmp.glob('vd-video-*/video.mp4')):
                assert child.poll() is None and time.monotonic()<deadline, 'Encoder did not start'
                time.sleep(0.05)
            os.killpg(child.pid, signal.SIGINT)
            assert child.wait(timeout=45) == 0
        fields = b.fetch(b.store+'mediaSessions/'+listing)['fields']
        slot = fields['slots']['arrayValue']['values'][0]['mapValue']['fields']
        status = slot['status']['stringValue']
        assert status == ('failed' if attempt == 2 else 'uploaded'), status
        with urllib.request.urlopen(request) as response:
            assert response.status == 206
        print('PASS interrupted encoder, attempt', attempt+1, 'original still readable')
    expect(p.get_by_text('Retry processing', exact=True)).to_be_visible(timeout=30000)
    b.click(p, 'Retry processing')
    expect(p.locator('.upload-saved')).to_contain_text('Video processing')
    with worker(tmp):
        expect(p.locator('.upload-saved')).to_contain_text('Video ready', timeout=90000)
        b.wait_video(p)
        expect(p.locator('[name=title]')).to_have_value('Video recovery test')
        assert '/ready/' in p.locator('main video').get_attribute('poster')
    try:
        with urllib.request.urlopen(request):
            raise AssertionError('Original still present after success')
    except urllib.error.HTTPError as e:
        assert e.code == 404
    assert not list(tmp.glob('vd-video-*'))
    print('PASS manual retry without upload, original removed only after success, temporary files cleaned')
    b.click(p, 'Save draft')
    b.header(p, 'My listings')
    b.click(p, 'Delete')
    p.locator('dialog .btn.primary').click()
    expect(p.locator('.desk-row')).to_have_count(0)


if __name__ == '__main__':
    with sync_playwright() as pw, tempfile.TemporaryDirectory() as tmp:
        b.errors = []
        b.browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH') or None)
        try:
            page, _ = b.signup('seller')
            check(page, pathlib.Path(tmp))
            assert not b.errors, b.errors
        finally:
            b.browser.close()
