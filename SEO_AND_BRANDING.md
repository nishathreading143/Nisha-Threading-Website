# Branding and Google discovery

The published homepage links to six standalone category pages (threading, hair, lashes, permanent brows, waxing and facials). These pages are generated from the homepage's authoritative price lists by `build_public.py`; edit prices in `index.html` as before. The build fails if a price cannot be represented accurately. The original booking and owner/inbox logic is unchanged.

## Artwork
The home screen uses a 180 px Apple touch icon and 192/512 px manifest icons, including a mask-safe monogram. The favicon is supplied in scalable SVG, 96 px PNG and ICO variants. A 1200 × 630 JPEG is linked using Open Graph and Twitter Card metadata. No member information, full appointment address, or private directions are published in artwork, page metadata, structured data or the sitemap. The public city is Vista, CA.

The UTF-8 `brand-assets.json` contains original raster artwork, which the build decodes to ordinary image files. The scalable favicon is stored as `favicon.svg`.

## Search Console
After GitHub Pages deploys, add/verify the exact HTTPS URL-prefix property:
https://nishathreading143.github.io/Nisha-Threading-Website/

Submit this sitemap in Search Console:
https://nishathreading143.github.io/Nisha-Threading-Website/sitemap.xml

Use URL Inspection to request indexing of the homepage and important categories if necessary. The pages have separate canonical URLs, descriptive page titles/metadata, category price lists, internal links, Organization/Service structured data and breadcrumb markup. Google selects sitelinks automatically; there is no setting that guarantees their appearance or ranking. A project page hosted under a subdirectory may have limitations in how Google displays a site name/favicon; a custom domain would give this business a dedicated site root if desired.

Link previews depend on the messaging app and can be cached; send a fresh link and allow the app to fetch its preview. Home-screen icons previously added may need to be removed and re-added to show the new artwork. The manifest does not introduce offline caching or change the booking backend.
