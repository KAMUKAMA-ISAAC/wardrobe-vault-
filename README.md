# Wardrobe Vault

A curated fashion resale marketplace, starting in Uganda. Anyone may submit an item, but only verified sellers and inspected, approved pieces may be listed.

## Development status
Development preview: authenticated member and admin workflows, PostgreSQL, private image uploads, catalogue, offer APIs, agreement renewals, fees, an activity inbox and read-only order tracking. Production checkout is not active. Apple and phone OTP need external provider accounts. Browser login cooldown is a UI feature only; managed authentication must enforce server-side abuse controls before launch.

## Pricing
Amounts are integer UGX. The asking price is the base amount. The default buyer markup is 10% and seller commission 5%; both use the base price. The buyer pays the displayed total plus separately disclosed delivery. The seller receives the base minus seller fee. Accepted offers change the agreed base amount. Fee rates and amounts are snapshotted before payment; future admin changes do not affect existing offers/orders.

## Lifecycle
Seller submits → team verifies, inspects, photographs → seller signs an exclusive listing agreement → admin publishes → buyer makes offer or checks out → payment confirmation → collection → final inspection → delivery → payout.
Seller retains possession and ownership until sale. The agreement has an explicit expiry timestamp, normally three calendar months. Expired listings are unavailable; extensions require seller consent and admin approval. Buyers may submit a delivered item for fresh inspection and resale, retaining its ownership history where consent permits. No change-of-mind/fit returns; provide a remedy path for material misdescription, counterfeit or non-delivery subject to applicable policy/law.

## Interfaces
- Public: editorial marketplace, filters, seller vaults, item stories, clear fees, offers and checkout.
- Member: profile, seller submissions, agreement dates, offers, sale/purchase tracking and resale.
- Admin: seller verification, inspection scheduling, listing and agreement management, expiry and renewal inbox, adjustable fees, payments, fulfillment, payouts and audit log.
- Design: restrained old-money editorial look; muted burgundy, espresso, stone and ivory; no gold, gradients or generic decorative badges. Authentic item and event photography with permission.

## Run business logic tests
`npm test` (Node.js 20+; no dependencies). Schema is deployed to the development database; production requires a reviewed migration.

## Release gates
- Establish verified authentication, role authorization, secure private agreement storage, confirmed database and transactional inventory.
- Integrate merchant-approved card and mobile money gateway; keep credentials server-side. Use authenticated, idempotent payment webhooks and do not mark paid from client claims.
- Obtain payment test credentials, international shipping policy, dispute/refund and privacy terms before production checkout.
- Exercise concurrency, expiry, rejected and accepted offers, fee snapshots, failures, payment callbacks, pickup/delivery, payout and resale; verify desktop and mobile.
- Deploy preview for review before production.

## Flutterwave integration status
Provider selected: Flutterwave. `src/server/flutterwave.mjs` prepares hosted payment links and validates exact UGX order references, amounts and successful status against provider responses. No live checkout endpoints or payment capture are enabled. Fixed-price checkout previews show the selected piece and fees; offer acceptance cannot create an unpaid reservation until the payment lifecycle is integrated. Before activation, connect a test merchant key via encrypted Vercel environment settings, agree delivery fees, implement authenticated webhook handling and reconciliation, test refunds and payouts, and verify payment state and inventory concurrently. Never put merchant keys in the browser or repository.

## Marketplace experience (preview)
The development migration `db/003_marketplace_extras.sql` adds category and measurements, saved pieces/bags, following, concierge, inspection scheduling, early-access drops, resale provenance and promotional drafts. Public catalogues exclude unreleased pieces; granted members may preview private drops through authenticated photo delivery. Seller uploads remain private pending review. Individual pieces, seller wardrobes, saved items, bags, recent history and Private Vault have focused storefront destinations. The bag is not a payment cart yet; promotions are drafts until checkout integration and delivery policy are tested. The installable shell avoids caching API responses and private content. Browser-local recent history and theme preferences are intentionally device-local. In-app notifications are generated on immediate public listing publication, concierge changes and inspection/order updates; scheduled releases are checked when members open their notification inbox; background push delivery and automated payouts remain pending.
