/**
 * 20,000 page views, built from arithmetic on the row number so plans and counts match everywhere (LLD §13). Ids skip
 * every multiple of 7, as real ids do after deletes, so counting rows with OFFSET doesn't land on the same rows as
 * starting after an id.
 */
export const PAGE_VIEWS = `CREATE TABLE page_views (id bigserial PRIMARY KEY, customer_id integer NOT NULL, page text NOT NULL, viewed_at timestamptz NOT NULL);
INSERT INTO page_views (id, customer_id, page, viewed_at)
SELECT g + (g - 1) / 6,
       1 + (g * 7919) % 20,
       (ARRAY['/', '/products', '/cart', '/checkout', '/orders'])[1 + (g * 31) % 5],
       timestamptz '2026-01-01' + (g * 397 % 300) * interval '1 day' + (g % 86400) * interval '1 second'
FROM generate_series(1, 20000) AS g;
ANALYZE page_views;`;
