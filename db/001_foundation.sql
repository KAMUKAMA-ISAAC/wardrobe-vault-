-- Draft PostgreSQL schema; apply only after authentication and authorization design are reviewed.
BEGIN;
CREATE TABLE profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_subject text NOT NULL UNIQUE,
  display_name text NOT NULL,
  role text NOT NULL DEFAULT 'member' CHECK (role IN ('member','admin')),
  seller_verified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE pieces (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  original_owner_id uuid REFERENCES profiles,
  title text NOT NULL,
  designer text,
  story text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE listings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  piece_id uuid NOT NULL REFERENCES pieces,
  seller_id uuid NOT NULL REFERENCES profiles,
  status text NOT NULL DEFAULT 'submitted' CHECK(status IN ('submitted','inspection','agreement','published','reserved','sold','expired','removed','rejected')),
  asking_price bigint NOT NULL CHECK (asking_price > 0),
  currency text NOT NULL DEFAULT 'UGX' CHECK (currency = 'UGX'),
  size text,
  condition text,
  inspection_at timestamptz,
  approved_by uuid REFERENCES profiles,
  approved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX one_active_listing_per_piece ON listings(piece_id) WHERE status IN ('submitted','inspection','agreement','published','reserved');
CREATE TABLE agreements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id uuid NOT NULL REFERENCES listings,
  seller_accepted_at timestamptz,
  admin_approved_at timestamptz,
  starts_at timestamptz NOT NULL,
  expires_at timestamptz NOT NULL CHECK (expires_at > starts_at),
  private_document_key text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE listing_images (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id uuid NOT NULL REFERENCES listings,
  object_key text NOT NULL,
  alt_text text NOT NULL,
  sort_order integer NOT NULL DEFAULT 0,
  consent_confirmed boolean NOT NULL DEFAULT false
);
CREATE TABLE fee_settings (
  id boolean PRIMARY KEY DEFAULT true CHECK(id),
  buyer_bps integer NOT NULL DEFAULT 1000 CHECK(buyer_bps BETWEEN 0 AND 10000),
  seller_bps integer NOT NULL DEFAULT 500 CHECK(seller_bps BETWEEN 0 AND 10000)
);
INSERT INTO fee_settings DEFAULT VALUES;
CREATE TABLE offers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id uuid NOT NULL REFERENCES listings,
  buyer_id uuid NOT NULL REFERENCES profiles,
  base_amount bigint NOT NULL CHECK(base_amount > 0),
  buyer_fee bigint NOT NULL CHECK(buyer_fee >= 0),
  seller_fee bigint NOT NULL CHECK(seller_fee >= 0 AND seller_fee <= base_amount),
  status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','accepted','rejected','expired','withdrawn')),
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX one_accepted_offer ON offers(listing_id) WHERE status='accepted';
CREATE TABLE orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id uuid NOT NULL REFERENCES listings,
  offer_id uuid UNIQUE REFERENCES offers,
  buyer_id uuid NOT NULL REFERENCES profiles,
  seller_id uuid NOT NULL REFERENCES profiles,
  base_amount bigint NOT NULL CHECK(base_amount > 0),
  buyer_fee bigint NOT NULL CHECK(buyer_fee >= 0),
  seller_fee bigint NOT NULL CHECK(seller_fee >= 0 AND seller_fee <= base_amount),
  delivery_fee bigint NOT NULL DEFAULT 0 CHECK(delivery_fee >= 0),
  currency text NOT NULL DEFAULT 'UGX' CHECK(currency='UGX'),
  buyer_total bigint GENERATED ALWAYS AS (base_amount+buyer_fee+delivery_fee) STORED,
  seller_payout bigint GENERATED ALWAYS AS (base_amount-seller_fee) STORED,
  status text NOT NULL DEFAULT 'payment_pending' CHECK(status IN ('payment_pending','paid','collection','inspected','shipped','delivered','payout_pending','closed','cancelled','disputed','refund_pending','refunded')),
  reservation_expires_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (buyer_id <> seller_id)
);
CREATE UNIQUE INDEX one_live_order_per_listing ON orders(listing_id) WHERE status NOT IN ('cancelled','refunded');
CREATE TABLE payment_events (
  provider text NOT NULL,
  provider_event_id text NOT NULL,
  order_id uuid NOT NULL REFERENCES orders,
  amount bigint NOT NULL CHECK(amount >= 0),
  currency text NOT NULL,
  event_type text NOT NULL,
  received_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(provider,provider_event_id)
);
CREATE TABLE notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id uuid NOT NULL REFERENCES profiles,
  kind text NOT NULL,
  payload jsonb NOT NULL DEFAULT '{}',
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE audit_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid REFERENCES profiles,
  action text NOT NULL,
  entity_id uuid,
  details jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);
-- API must lock listing row in a transaction when reserving or accepting offers,
-- verify current agreement and seller eligibility, and transition state atomically.
-- Only the authenticated payment webhook may advance an order to paid after reconciling amount/currency.
COMMIT;
