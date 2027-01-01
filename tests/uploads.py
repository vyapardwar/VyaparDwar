"""Real local browser transfer check. Use --gigabyte for the exact five-minute, 1 GB boundary."""
import os, sys, re, struct, tempfile, subprocess, pathlib, json, urllib.request
import browser as b
from playwright.sync_api import sync_playwright, expect

def fixture(path, full):
    # A synthetic MP4 with a standards-compliant free box for an exact byte boundary.
    args=['ffmpeg','-loglevel','error','-f','lavfi','-i','testsrc2=size=1280x720:rate=24','-f','lavfi','-i','anullsrc=channel_layout=stereo:sample_rate=48000','-t','300' if full else '21','-c:v','libx264','-threads','4','-pix_fmt','yuv420p','-preset','ultrafast','-b:v','26000k','-maxrate','26000k','-minrate','26000k','-bufsize','26000k','-x264-params','nal-hrd=cbr','-c:a','aac','-movflags','+faststart','-y',str(path)]
    subprocess.run(args,check=True)
    length=1_000_000_000 if full else 72_000_000
    assert length-path.stat().st_size>=8
    with path.open('ab') as f:
        f.write(struct.pack('>I4s',length-path.stat().st_size,b'free'))
        f.truncate(length)

def check(p, directory, full):
    csp=p.locator('meta[http-equiv="Content-Security-Policy"]').get_attribute('content')
    if 'r2.cloudflarestorage.com' in csp or 'http://127.0.0.1:' not in csp:
        raise RuntimeError('Use only the local MinIO build for this transfer test.')
    p.set_default_timeout(25000)
    p.set_viewport_size({'width':390,'height':844})
    b.click(p,'Add listing')
    p.get_by_role('button',name='Kirana & grocery').click()
    title='Upload test '+b.unique
    p.fill('[name=title]',title)
    photos=p.locator('input[aria-label="Shop photos"]')
    video=p.locator('input[aria-label="Shop video"]')
    inputs=['assets/shop-'+str(i)+'.webp' for i in range(8)]
    photos.set_input_files(inputs+[inputs[0]])
    expect(p.locator('[role=alert]')).to_contain_text('8 photos')
    with p.expect_response(lambda r:r.url.endswith('/v1/drafts') and r.request.method=='POST') as draft:
        photos.set_input_files(inputs)
    listing=draft.value.json()['listingId']
    expect(p.locator('button[aria-label^="Remove photo "]')).to_have_count(8,timeout=75000)
    expect(photos).to_have_count(0)
    b.snap(p,'eight-photos')
    print('PASS eight real photos, ninth photo blocked, mobile layout')
    base=b.store+'mediaSessions/'+listing
    def records():return b.fetch(base)['fields']['slots']['arrayValue'].get('values',[])
    assert len(records())==8
    long=directory/'long.mp4'
    subprocess.run(['ffmpeg','-v','error','-f','lavfi','-i','color=c=black:s=160x90:r=1','-t','301','-c:v','libx264','-movflags','+faststart','-y',str(long)],check=True)
    video.set_input_files(long)
    expect(p.locator('[role=alert]')).to_contain_text('5 minutes')
    assert len(records())==8
    large=directory/'overflow.mp4'
    with large.open('wb') as f:f.truncate(1_000_000_001)
    video.set_input_files(large)
    expect(p.locator('[role=alert]')).to_contain_text('1 GB')
    print('PASS 301 seconds rejected by server and one byte over 1 GB rejected by browser')
    path=directory/'upload.mp4'
    fixture(path,full)
    # Interrupt only part 2 to exercise automatic retries and manual resumption.
    p.evaluate("""()=>{
      const realOpen=XMLHttpRequest.prototype.open, realSend=XMLHttpRequest.prototype.send
      window.uploadCounts={}; window.breakPart=true
      XMLHttpRequest.prototype.open=function(method,url,...args) {
        if(method==='PUT')this.part=new URL(url,location.href).searchParams.get('partNumber')
        return realOpen.call(this,method,url,...args)
      }
      XMLHttpRequest.prototype.send=function(body){
        if(this.part){
          uploadCounts[this.part]=(uploadCounts[this.part]||0)+1
          if(this.part==='2' && window.breakPart){
            setTimeout(()=>this.dispatchEvent(new Event('error')),10)
            return
          }
        }
        return realSend.call(this,body)
      }
    }""")
    video.set_input_files(path)
    cancel=p.get_by_text('Cancel upload',exact=True)
    expect(p.get_by_text('Retry upload',exact=True)).to_be_visible(timeout=45000)
    cancel.click()
    expect(cancel).to_have_count(0)
    expect(video).to_be_enabled()
    assert len(records())==8
    print('PASS multipart cancellation and reservation release')
    p.evaluate('window.uploadCounts={}')
    video.set_input_files(path)
    expect(p.get_by_text('Retry upload',exact=True)).to_be_visible(timeout=45000)
    b.snap(p,'retry-video')
    p.evaluate('window.breakPart=false')
    b.click(p,'Retry upload')
    expect(p.locator('.upload-saved')).to_contain_text('5:00' if full else '0:21',timeout=360000)
    counts=p.evaluate('window.uploadCounts')
    assert counts['2']==4 and all(v==1 for k,v in counts.items() if k!='2'),counts
    assert len(counts)==(60 if full else 5),counts
    assert len(records())==9 and 'X-Amz-' not in str(records())
    print('PASS',path.stat().st_size,'bytes,',len(counts),'parts, only the interrupted part retried')
    b.snap(p,'uploaded-video')
    b.click(p,'Save draft')
    b.header(p,'My listings')
    p.reload()
    b.click(p,'Edit')
    expect(p.locator('[name=title]')).to_have_value(title)
    expect(p.locator('.upload-saved')).to_contain_text('5:00' if full else '0:21')
    expect(p.locator('button[aria-label^="Remove photo "]')).to_have_count(8)
    expect(p.locator('.upload-saved')).to_contain_text('Video ready', timeout=900000)
    player=p.locator('main video')
    expect(player).to_have_attribute('src', re.compile(r'^http://127[.]0[.]0[.]1:.+/ready/.+[.]mp4[?]'))
    expect(player).to_have_attribute('poster', re.compile(r'/ready/.+[.]jpg[?]'))
    b.wait_video(p)
    player.evaluate('(v) => {v.currentTime=v.duration-2}')
    p.wait_for_function("()=>{const v=document.querySelector('main video');return v && !v.seeking && v.currentTime>15 && v.readyState>=2}")
    with urllib.request.urlopen(player.get_attribute('poster')) as poster:
        assert poster.headers.get_content_type()=='image/jpeg' and poster.read(2)==bytes([255,216])
    with urllib.request.urlopen(player.get_attribute('src')) as download:
        assert download.headers.get_content_type()=='video/mp4'
        size=int(download.headers['Content-Length'])
        assert 0<size<path.stat().st_size
        result=directory/'result.mp4'
        with result.open('wb') as out:
            for chunk in iter(lambda:download.read(1024*1024),b''):out.write(chunk)
    data=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_streams','-show_format','-of','json',str(result)]))
    assert [s['codec_name'] for s in data['streams']]==['h264','aac']
    assert abs(float(data['format']['duration'])-(300 if full else 21))<0.5
    assert data['streams'][0]['height']==720
    assert 'originals/' not in str(records()) and 'posterKey' in str(records())
    print('PASS reopened draft with all eight photos, playback near end, poster, H.264/AAC and',size,'bytes')
    b.snap(p,'video-ready')
    video.set_input_files({'name':'bad.mp4','mimeType':'video/mp4','buffer':b'wrong video'})
    expect(p.locator('[role=alert]')).to_contain_text('video')
    expect(p.locator('.upload-saved')).to_be_visible()
    b.click(p,'Remove video')
    expect(p.locator('.upload-saved')).to_have_count(0)
    p.locator('button[aria-label="Remove photo 1"]').click()
    expect(p.locator('button[aria-label^="Remove photo "]')).to_have_count(7)
    b.click(p,'Save draft')
    b.header(p,'My listings')
    b.click(p,'Delete')
    p.locator('dialog .btn.primary').click()
    expect(p.locator('.desk-row')).to_have_count(0)
    print('PASS failed replacement preserves ready clip, removal, cover reassignment, draft deletion')

if __name__=='__main__':
    with sync_playwright() as pw, tempfile.TemporaryDirectory() as tmp:
        b.errors=[]
        b.browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH') or None)
        p,_=b.signup('seller')
        try:
            check(p,pathlib.Path(tmp),'--gigabyte' in sys.argv)
            assert not b.errors,b.errors
        except Exception:
            print(p.locator('main').inner_text()[:650])
            raise
        finally:b.browser.close()
