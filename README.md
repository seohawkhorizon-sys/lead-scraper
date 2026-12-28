# LeadRescue — standalone implementation
Requires Node.js 20+, Supabase, Serper account. This is a newly written implementation, not the original hosted project's export.
1. Run schema.sql in Supabase SQL Editor.
2. Copy .env.example to .env.local and set all four values. Use a strong ASCII dashboard password (login username admin). Never expose service role key in browser or Git.
3. npm install; npm run dev; open http://localhost:3000.
4. Test one known platform URL, then run discovery. Search consumes Serper credits (7 or 5 requests for all presets per page, one for custom query).
5. Push source to a private GitHub repository, import in Vercel, choose Next.js, add the four environment variables and deploy. Use HTTPS only. No separate backend required.

Discovery uses indexed search results only. Country and location are search hints, not verified geography. Scans static HTML and up to two contact/about pages; JavaScript-only sites, redirects, restricted robots.txt and inaccessible sites require manual review. Robots handling is deliberately conservative. Candidate is not verified: manually confirm recent reviews/social activity, actual business, simple site, no migration, no complex payments before marking qualified. No automated outreach. Dashboard uses single-user HTTP Basic authentication. Results view capped at 1000 rows; scan batches capped at 100. Review security and dependency versions before production; add rate limits for larger teams. No live API/database test performed.
