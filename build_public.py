"""Generate the public site; the homepage menu remains the source of truth for all prices.

Build: python3 build_public.py
Only files explicitly written/copied into _site are published. No Firebase rules, private
member information, or setup documents are copied.
"""
from pathlib import Path
import base64, html, json, re, shutil, hashlib, os
from datetime import datetime, timezone
from xml.etree.ElementTree import Element, SubElement, tostring

ROOT=Path(__file__).resolve().parent
OUT=ROOT/'_site'
BASE='https://nishathreading.com/'
BRAND="Nisha's Threading"
PUBLIC_ASSETS=('scheduler.css','scheduler.js','scheduler-owner.css','scheduler-owner.js','scheduler-inbox.css','scheduler-inbox.js','category.css','manifest.webmanifest','site-experience.css','site-experience.js','coupon-rewards.js','site-refresh.js')
def build_release():
    # GitHub Actions supplies a commit SHA; local builds use a content digest.
    sha=os.environ.get('GITHUB_SHA','')
    if not re.fullmatch(r'[a-f0-9]{40}',sha):
        digest=hashlib.sha256()
        for name in ('index.html','build_public.py',*PUBLIC_ASSETS):
            digest.update((ROOT/name).read_bytes())
        sha=digest.hexdigest()
    return {'version':sha,'builtAt':int(datetime.now(timezone.utc).timestamp()*1000)}
def version_page(page,release):
    version=release['version']
    page=page.replace('<meta name="nt-site-release" content="dev">',f'<meta name="nt-site-release" content="{version}">')
    page=page.replace('<meta name="nt-site-built" content="0">',f'<meta name="nt-site-built" content="{release["builtAt"]}">')
    page=page.replace('refresh=dev','refresh='+version)
    page=page.replace('<span id="nt-site-version">dev</span>',f'<span id="nt-site-version">{version[:10]}</span>')
    # Couple every first-party JS/CSS URL to the published version, so a freshly
    # loaded HTML document cannot silently reuse scripts from an older release.
    assets='|'.join(re.escape(n) for n in PUBLIC_ASSETS if n.endswith(('.js','.css')))
    pattern=r'((?:src|href)="(?:'+re.escape(BASE)+r')?(?:'+assets+r'))(?:\?v=[^"]*)?"'
    return re.sub(pattern,lambda m:m.group(1)+'?v='+version+'"',page)

CATEGORIES={
'threading': ('eyebrow-threading','Eyebrow & Face Threading','Depilación de cejas y rostro con hilo',
'Eyebrow threading for women and men. Explore eyebrow threading, brow mapping with threading, full-face threading, brow lamination, tinting, and the lamination, tint and threading combination. View the price list in Vista, California.',
'Depilación de cejas con hilo para mujeres y hombres. Explora la depilación de cejas y rostro con hilo, el mapeo de cejas con hilo, la laminación, el tinte y la combinación de los tres servicios. Consulta los precios en Vista, California.'),
'hair': ('hair-services',"Women's Haircuts & Hair Services",'Cortes de cabello y servicios para mujeres',
'Explore women’s haircuts, trims, layers, styling and root color touch-ups with or without a wash. See prices and request your next hair appointment.',
'Explora cortes, despuntes, capas, peinados y retoques de color de raíces con o sin lavado. Consulta precios y solicita tu próxima cita.'),
'lashes': ('eyelash-extensions','Eyelashes & Lash Extensions','Pestañas y extensiones',
'Choose from basic eyelashes, lash extensions, eyelash lifting, and a lash lift and tint combination. Explore our prices and request your preferred service.',
'Elige pestañas básicas o estilos híbridos, volumen, mega volumen, wispy y ojo de gato. Explora los precios y solicita tu servicio preferido.'),
'permanent': ('permanent-eyebrows','Permanent Eyebrows & Color Corrections','Cejas permanentes y correcciones de color',
'Explore microblading, powder, ombre, combination and nano brows, permanent eyebrow tattoos, color corrections and eyebrow tattoo removal.',
'Explora microblading, cejas en polvo, ombré, combinadas y nano, tatuajes de cejas permanentes, correcciones de color y eliminación de tatuajes de cejas.'),
'waxing': ('body-waxing','Full-Body Waxing','Depilación corporal con cera',
'Explore waxing for arms, legs, underarms, bikini and Brazilian services, as well as full-body waxing. View individual service prices.',
'Explora la depilación con cera para brazos, piernas, axilas, bikini y servicios brasileños, además de la depilación corporal completa. Consulta los precios.'),
'facials': ('facials','Facials & Skin Care','Faciales y cuidado de la piel',
'Take time for yourself with basic, deep cleansing, hydrating, anti-aging or brightening facials. Explore the facial menu and prices.',
'Dedica tiempo a ti con faciales básicos, de limpieza profunda, hidratantes, antiedad e iluminadores. Explora el menú y los precios.')
}
CATEGORIES={k:CATEGORIES[k] for k in ('threading','permanent','lashes','facials','waxing','hair')}
e=html.escape
def translated(tag,en,es,attrs=''):
    return f'<{tag} {attrs} data-en="{e(en)}" data-es="{e(es)}">{e(en)}</{tag}>'
def json_script(obj):
    return '<script type="application/ld+json">'+json.dumps(obj,ensure_ascii=False,separators=(',',':')).replace('<','\\u003c')+'</script>'
def category_url(cat):
    return BASE+'services/'+CATEGORIES[cat][0]+'/'
def brand_metadata(title,description,url):
    return f'''<meta name="description" content="{e(description)}">
    <link rel="canonical" href="{e(url)}">
    <meta name="robots" content="index, follow, max-image-preview:large">
    <meta property="og:type" content="website"><meta property="og:site_name" content="{e(BRAND)}">
    <meta property="og:title" content="{e(title)}"><meta property="og:description" content="{e(description)}">
    <meta property="og:url" content="{e(url)}"><meta property="og:image" content="{BASE}brand/share.jpg">
    <meta property="og:image:type" content="image/jpeg"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
    <meta property="og:image:alt" content="Nisha's Threading blush-pink and gold monogram">
    <meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="{e(title)}"><meta name="twitter:description" content="{e(description)}"><meta name="twitter:image" content="{BASE}brand/share.jpg">
    <meta name="theme-color" content="#fff8f8"><link rel="icon" type="image/png" sizes="96x96" href="{BASE}brand/favicon-96.png"><link rel="icon" type="image/svg+xml" href="{BASE}brand/favicon.svg">
    <link rel="apple-touch-icon" sizes="180x180" href="{BASE}brand/icon-180.png"><link rel="manifest" href="{BASE}manifest.webmanifest">
    <meta name="apple-mobile-web-app-title" content="Nisha's Threading"><meta name="apple-mobile-web-app-capable" content="yes">'''
def render_page(cat,price_html,photo,alt,offers):
    slug,en,es,detail,spanish=CATEGORIES[cat];url=category_url(cat)
    title=f'{en} in Vista, CA | {BRAND}'
    desc=f'{detail} Nisha’s Threading beauty studio in Vista, CA.'
    service_id=url+'#service'
    schema={"@context":"https://schema.org","@graph":[
        {"@type":"WebPage","@id":url,"url":url,"name":title,"description":desc,"isPartOf":{"@id":BASE+"#website"},"mainEntity":{"@id":service_id}},
        {"@type":"BreadcrumbList","itemListElement":[{"@type":"ListItem","position":1,"name":"Home","item":BASE},{"@type":"ListItem","position":2,"name":en,"item":url}]},
        {"@type":"Service","@id":service_id,"name":en,"serviceType":en,"description":detail,"provider":{"@type":"Organization","@id":BASE+"#business","name":BRAND,"url":BASE},"areaServed":{"@type":"City","name":"Vista","containedInPlace":{"@type":"State","name":"California"}},"url":url,"image":BASE+photo,"hasOfferCatalog":{"@type":"OfferCatalog","name":en,"itemListElement":offers}}
    ]}
    other=''.join(f'<a href="{category_url(k)}">{translated("span",CATEGORIES[k][1],CATEGORIES[k][2])}<span aria-hidden="true">↗</span></a>' for k in CATEGORIES if k!=cat)
    book=translated('span','Request an appointment','Solicitar una cita')
    sign=translated('span','Book appointment','Solicitar cita')
    home=translated('span','Home','Inicio')
    back=translated('span','All services','Todos los servicios')
    return f'''<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="nt-site-release" content="dev"><meta name="nt-site-built" content="0">
<title>{e(title)}</title>{brand_metadata(title,desc,url)}
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=Cormorant+Garamond:wght@400;500;600;700&display=swap" rel="stylesheet"><link rel="stylesheet" href="{BASE}category.css">
{json_script(schema)}
</head><body>
<a class="skip" href="#main">{translated('span','Skip to content','Ir al contenido')}</a>
<header class="top"><div class="wrap header">
<a class="brand" id="nt-home-refresh" data-home-refresh href="{BASE}?refresh=dev#home" aria-label="Nisha's Threading — home and refresh" title="Home and refresh"><img src="{BASE}brand/favicon-96.png" width="46" height="46" alt=""><span><strong>Nisha’s Threading</strong>{translated('small','Beauty Studio','Estudio de belleza')}</span></a>
<nav class="header-actions" aria-label="Main navigation"><a class="menu-link" href="{BASE}#service-menu">{back}</a><button id="language" type="button" class="lang" aria-label="Switch to Spanish">ES</button><a class="button" href="{BASE}#contact">{sign}</a></nav>
</div><div id="nt-update-notice" class="nt-update-notice" hidden><div class="wrap">{translated('span','A new website version is available.','Hay una nueva versión del sitio web.')}<a data-home-refresh href="{BASE}?refresh=dev#home" data-en="Refresh now" data-es="Actualizar ahora">Refresh now</a></div></div></header>
<main id="main" class="wrap">
<nav class="crumb" aria-label="Breadcrumb"><a href="{BASE}">{home}</a><span aria-hidden="true">/</span><a href="{BASE}#service-menu">{back}</a><span aria-hidden="true">/</span>{translated('span',en,es,'aria-current="page"')}</nav>
<section class="hero"><div>{translated('span','Vista, CA · Nisha’s Threading','Vista, CA · Nisha’s Threading','class="eyebrow"')}{translated('h1',en,es)}{translated('p',detail,spanish)}</div><div class="photo"><img src="{BASE}{photo}" alt="{e(alt)}" fetchpriority="high"></div></section>
<div class="price-wrap"><section class="prices" aria-labelledby="prices-heading">{translated('h2','Services & prices','Servicios y precios','id="prices-heading"')}{price_html}</section>
<aside class="next">{translated('h2','Make time for yourself.','Haz tiempo para ti.')}{translated('p','Request an appointment online. Nisha will review your request and confirm it in your account.','Solicita una cita en línea. Nisha revisará tu solicitud y la confirmará en tu cuenta.')}<a class="button" href="{BASE}#contact">{book}</a>{translated('small','Tue–Sun, 10 am–7 pm. Monday: permanent eyebrows and facials only.','Mar–dom, 10 a. m.–7 p. m. Lunes: solo cejas permanentes y faciales.')}</aside></div>
<section class="related">{translated('h2','Explore other services','Explora otros servicios')}<nav class="other-links" aria-label="Other service categories">{other}</nav></section>
</main><footer><div class="wrap footer-row"><span>© Nisha’s Threading · Vista, CA</span>{translated('span','Service imagery is illustrative.','Las imágenes de los servicios son ilustrativas.')}<a href="{BASE}#service-menu">{back}</a></div><div class="wrap nt-site-version">{translated("span","Website version","Versión del sitio")}: <span id="nt-site-version">dev</span></div></footer>
<script>
(function(){{const b=document.getElementById('language');let lang='en';try{{lang=localStorage.getItem('nisha-language')==='es'?'es':'en'}}catch(e){{}}function set(v){{lang=v;document.documentElement.lang=v;document.querySelectorAll('[data-en][data-es]').forEach(el=>el.textContent=el.dataset[v]);b.textContent=v==='en'?'ES':'EN';b.setAttribute('aria-label',v==='en'?'Switch to Spanish':'Cambiar a inglés');try{{localStorage.setItem('nisha-language',v)}}catch(e){{}}}}b.addEventListener('click',()=>set(lang==='en'?'es':'en'));set(lang)}})();
</script><script defer src="{BASE}site-refresh.js"></script></body></html>'''
def build():
    OUT.mkdir(exist_ok=True)
    release=build_release()
    (OUT/'release.json').write_text(json.dumps(release)+'\n',encoding='utf-8')
    for name in PUBLIC_ASSETS:
        shutil.copy2(ROOT/name,OUT/name)
    brand=OUT/'brand';brand.mkdir(exist_ok=True)
    assets=json.loads((ROOT/'brand-assets.json').read_text(encoding='utf-8'))
    expected={'icon-180.png','icon-192.png','icon-512.png','favicon-96.png','favicon.ico','share.jpg'}
    assert set(assets)==expected,'Unexpected brand asset'
    for name,encoded in assets.items():
        (brand/name).write_bytes(base64.b64decode(encoded,validate=True))
    shutil.copy2(ROOT/'favicon.svg',brand/'favicon.svg')
    source=(ROOT/'index.html').read_text(encoding='utf-8')
    out_html=source
    catalog=[];count=0
    panels={m.group(1):m.group(0) for m in re.finditer(r'<article class="service-panel" id="([^"]+)".*?</article>',source,re.S)}
    if set(panels)!=set(CATEGORIES):raise ValueError('Update category mappings to match the homepage service panels.')
    asset_dir=OUT/'services'/'assets';asset_dir.mkdir(parents=True,exist_ok=True)
    for cat,panel in panels.items():
        photo=re.search(r'<img src="data:image/(webp|jpeg|png);base64,([^"]+)" alt="([^"]+)"',panel)
        if not photo:raise ValueError('Missing public service photo: '+cat)
        typ,b64,alt=photo.groups();extension={'jpeg':'jpg','webp':'webp','png':'png'}[typ]
        image_bytes=base64.b64decode(b64,validate=True)
        # A content-specific filename prevents cached threading images on saved web apps.
        filename=(cat+'-'+hashlib.sha256(image_bytes).hexdigest()[:12] if cat=='threading' else cat)+'.'+extension
        imgpath='services/assets/'+filename
        (asset_dir/filename).write_bytes(image_bytes)
        out_html=out_html.replace('data:image/'+typ+';base64,'+b64,imgpath,1)
        listing=re.search(r'<ul class="price-list">.*?</ul>',panel,re.S)
        if not listing:raise ValueError('Missing price list: '+cat)
        price_html=listing.group(0)
        offers=[]
        for name,price in re.findall(r'<li><span[^>]*>(.*?)</span><strong>\$(\d+(?:\.\d{1,2})?)</strong></li>',price_html,re.S):
            offers.append({"@type":"Offer","price":price,"priceCurrency":"USD","itemOffered":{"@type":"Service","name":html.unescape(name)}})
        if len(offers)!=len(re.findall(r'<li>',price_html)):raise ValueError('Every listed price must have a numeric USD price: '+cat)
        count+=len(offers)
        path=OUT/'services'/CATEGORIES[cat][0];path.mkdir(parents=True,exist_ok=True)
        (path/'index.html').write_text(version_page(render_page(cat,price_html,imgpath,html.unescape(alt),offers),release),encoding='utf-8')
        catalog.append({"@type":"OfferCatalog","name":CATEGORIES[cat][1],"url":category_url(cat),"itemListElement":offers})
    structure={"@context":"https://schema.org","@graph":[
      {"@type":"Organization","@id":BASE+"#business","name":BRAND,"url":BASE,"logo":BASE+"brand/icon-512.png","image":BASE+"brand/share.jpg","areaServed":{"@type":"City","name":"Vista","containedInPlace":{"@type":"State","name":"California"}},"hasOfferCatalog":{"@type":"OfferCatalog","name":"Salon services","itemListElement":catalog}},
      {"@type":"WebSite","@id":BASE+"#website","url":BASE,"name":BRAND,"publisher":{"@id":BASE+"#business"},"inLanguage":["en","es"]},
      {"@type":"ItemList","name":"Service categories","itemListElement":[{"@type":"ListItem","position":i+1,"name":CATEGORIES[k][1],"url":category_url(k)} for i,k in enumerate(CATEGORIES)]}
    ]}
    out_html=out_html.replace('</head>',json_script(structure)+'\n</head>',1)
    (OUT/'index.html').write_text(version_page(out_html,release),encoding='utf-8')
    sitemap=Element('urlset',xmlns="http://www.sitemaps.org/schemas/sitemap/0.9")
    for url in [BASE]+[category_url(k) for k in CATEGORIES]:
        SubElement(SubElement(sitemap,'url'),'loc').text=url
    (OUT/'sitemap.xml').write_bytes(b'<?xml version="1.0" encoding="UTF-8"?>\n'+tostring(sitemap,encoding='utf-8')+b'\n')
    (OUT/'robots.txt').write_text('User-agent: *\nAllow: /\nSitemap: '+BASE+'sitemap.xml\n',encoding='utf-8')
    print(f'Built {len(panels)} service pages and {count} prices, homepage, brand assets, manifest, and sitemap.')
if __name__=='__main__':build()
