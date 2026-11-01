# Architecture rules

- Inventory ZIP export runs in the browser using existing admin-authenticated signed file URLs; it never changes stock or delivery status.
- Keep selected-inventory download behavior available in both the React admin panel and the independently hosted standalone admin page.