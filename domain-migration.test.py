"""Check the built site's custom-domain migration (run after python build_public.py)."""
from pathlib import Path
from xml.etree.ElementTree import parse
import json,re
from urllib.parse import urlparse

ROOT=Path(__file__).resolve().parent/'_site'
BASE='https://nishathreading.com/'
pages=[ROOT/'index.html',*sorted((ROOT/'services').glob('*/index.html'))]
assert len(pages)==7, 'Expected homepage and six service pages'
release=json.loads((ROOT/'release.json').read_text())['version']
for path in pages:
    s=path.read_text()
    url=BASE+(str(path.relative_to(ROOT).parent)+'/' if path.parent!=ROOT else '')
    assert f'<link rel="canonical" href="{url}">' in s, path
    assert f'<meta property="og:url" content="{url}">' in s, path
    assert BASE+'brand/share.jpg' in s, path
    assert 'nishathreading143.github.io' not in s, path
    assert 'site-refresh.js?v='+release in s, path
    assert 'refresh='+release+'#home' in s, path
locs=[x.text for x in parse(ROOT/'sitemap.xml').getroot().iter('{http://www.sitemaps.org/schemas/sitemap/0.9}loc')]
assert len(locs)==7 and all(url.startswith(BASE) for url in locs)
assert BASE+'sitemap.xml' in (ROOT/'robots.txt').read_text()
manifest=json.loads((ROOT/'manifest.webmanifest').read_text())
assert manifest['start_url']=='./' and manifest['scope']=='./'
assert (ROOT/'brand/share.jpg').is_file()
assert len(re.findall(r'data-service-id="s\d+"',(ROOT/'index.html').read_text()))==49
print('PASS: seven canonical pages, sharing previews, sitemap, robots.txt, refresh URLs, app manifest, and all 49 services.')
