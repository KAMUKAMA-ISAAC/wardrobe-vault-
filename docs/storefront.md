# Storefront preview

The first public storefront uses a responsive editorial layout and original text/wordmark. The hero picture is editorial imagery, not a listing or a celebrity endorsement. Source: Ibrahima Toure, https://unsplash.com/photos/a-woman-in-a-black-dress-j1d5BqhzuAY (Unsplash License); verify any necessary model permissions before commercial publication. Replace with approved original campaign photography if needed.

The catalogue requests /api/catalog and shows only verified, inspected, approved and unexpired published listings. No fictional inventory is displayed. Public image fields must reference HTTPS public photos with consent. The current endpoint is read-only, with no accounts, offers, seller submissions or checkout yet. It fails closed if DATABASE_URL or its schema is missing.

The Vercel build command validates syntax and runs Node test suites. No production deployment is authorized for this incomplete development branch. Run migrations against a configured development database, exercise the catalogue queries against realistic test cases, add authorization and secure storage, then enable account/submission and payment functionality before launch.
