# ProRouter — Google Search Console & Bing Webmaster Setup Guide

**Website:** `https://www.prorouter.in/`
**Sitemap:** `https://www.prorouter.in/sitemap.xml`
**Robots:** `https://www.prorouter.in/robots.txt`

---

## 1. Bing Webmaster Tools Verification (Configured in Codebase)

Both verification mechanisms requested by Bing Webmaster Tools are implemented in `apps/web`:

1. **HTML Meta Tag (`apps/web/app/layout.tsx`):**
   - Configured via `metadata.verification.other["msvalidate.01"] = "CC19621EB8538FF28A17CB8810F50924"`.
   - Renders `<meta name="msvalidate.01" content="CC19621EB8538FF28A17CB8810F50924" />` in the document `<head>` on `https://www.prorouter.in/`.
   - **Rule:** Keep this tag permanently after deployment so verification stays active.

2. **XML Auth File (`apps/web/public/BingSiteAuth.xml`):**
   - Served statically at `https://www.prorouter.in/BingSiteAuth.xml`:
     ```xml
     <?xml version="1.0"?>
     <users>
       <user>CC19621EB8538FF28A17CB8810F50924</user>
     </users>
     ```

### Post-Deploy Verification Steps (Manual User Action)
1. Confirm `https://www.prorouter.in/` renders `<meta name="msvalidate.01" content="CC19621EB8538FF28A17CB8810F50924" />` in View Source `<head>` and `https://www.prorouter.in/BingSiteAuth.xml` returns HTTP `200`.
2. In **Bing Webmaster Tools** -> click **Verify**.
3. Submit `https://www.prorouter.in/sitemap.xml` under **Sitemaps**.

---

## 2. Google Search Console Setup & Recovery Steps (Manual User Action)

1. Verify `https://www.prorouter.in/` property ownership (recommended: DNS TXT record or HTML tag via Search Console).
2. Confirm canonical domain behavior: `https://prorouter.in/` returns `308 Permanent Redirect` to `https://www.prorouter.in/`.
3. Under **Indexing -> Sitemaps**, submit `https://www.prorouter.in/sitemap.xml`.
4. Under **URL Inspection**, request indexing for priority routes once deployed:
   - `https://www.prorouter.in/`
   - `https://www.prorouter.in/models`
   - `https://www.prorouter.in/pricing`
   - `https://www.prorouter.in/ai-api-india`
   - `https://www.prorouter.in/free-ai-models`
   - `https://www.prorouter.in/models/deepseek-v4.1-flash-1214-free`
   - `https://www.prorouter.in/compare/openrouter`
5. Re-validate previously flagged states (old `₹199` / disabled model slugs excluded from `/sitemap.xml`).
