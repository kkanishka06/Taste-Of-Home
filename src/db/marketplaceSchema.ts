import type { DatabaseSync } from 'node:sqlite';

export function initMarketplaceSchema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      user_id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      full_name TEXT NOT NULL,
      phone TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('customer', 'chef', 'admin')),
      locality TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS admin_credentials (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      password_hash TEXT NOT NULL,
      claimed_by_email TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS chefs (
      chef_id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL UNIQUE,
      full_name TEXT NOT NULL,
      phone TEXT NOT NULL,
      address TEXT NOT NULL,
      locality TEXT NOT NULL,
      hometown TEXT NOT NULL,
      state TEXT NOT NULL,
      cuisine_specialties_json TEXT NOT NULL,
      signature_dishes_json TEXT NOT NULL,
      experience_years INTEGER NOT NULL,
      kitchen_capacity INTEGER NOT NULL,
      remaining_capacity INTEGER NOT NULL,
      available_dates_json TEXT NOT NULL,
      available_slots_json TEXT NOT NULL,
      delivery_radius_km REAL NOT NULL,
      fssai_number TEXT NOT NULL,
      verification_status TEXT NOT NULL CHECK (verification_status IN ('pending', 'verified', 'rejected')),
      verification_notes TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      is_demo_seed INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(user_id)
    );

    CREATE TABLE IF NOT EXISTS dishes (
      dish_id TEXT PRIMARY KEY,
      chef_id TEXT NOT NULL,
      dish_name TEXT NOT NULL,
      cuisine TEXT NOT NULL,
      dish_category TEXT NOT NULL,
      description TEXT NOT NULL,
      portion_size TEXT NOT NULL,
      price_inr REAL NOT NULL,
      prep_minutes INTEGER NOT NULL,
      supported_slots_json TEXT NOT NULL,
      is_vegetarian INTEGER NOT NULL DEFAULT 1,
      is_jain_supported INTEGER NOT NULL DEFAULT 0,
      is_available INTEGER NOT NULL DEFAULT 1,
      image_url TEXT NOT NULL,
      is_demo_seed INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      FOREIGN KEY (chef_id) REFERENCES chefs(chef_id)
    );

    CREATE TABLE IF NOT EXISTS orders (
      order_id TEXT PRIMARY KEY,
      customer_id TEXT NOT NULL,
      chef_id TEXT NOT NULL,
      dish_id TEXT NOT NULL,
      dish_name TEXT NOT NULL,
      cuisine TEXT NOT NULL,
      dish_category TEXT NOT NULL,
      meal_slot TEXT NOT NULL,
      order_date TEXT NOT NULL,
      quantity INTEGER NOT NULL,
      unit_price_inr REAL NOT NULL,
      gross_amount_inr REAL NOT NULL,
      commission_rate REAL NOT NULL,
      commission_inr REAL NOT NULL,
      chef_payout_inr REAL NOT NULL,
      delivery_fee_inr REAL NOT NULL,
      packaging_fee_inr REAL NOT NULL,
      payment_gateway_fee_inr REAL NOT NULL,
      discount_inr REAL NOT NULL,
      refund_inr REAL NOT NULL DEFAULT 0,
      payment_status TEXT NOT NULL CHECK (payment_status IN ('pending', 'paid', 'failed', 'refunded')),
      order_status TEXT NOT NULL CHECK (order_status IN ('placed', 'accepted', 'preparing', 'delivered', 'rejected', 'cancelled')),
      delivery_locality TEXT NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      is_demo_seed INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      FOREIGN KEY (customer_id) REFERENCES users(user_id),
      FOREIGN KEY (chef_id) REFERENCES chefs(chef_id),
      FOREIGN KEY (dish_id) REFERENCES dishes(dish_id)
    );

    CREATE TABLE IF NOT EXISTS reviews (
      review_id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL UNIQUE,
      dish_id TEXT NOT NULL,
      chef_id TEXT NOT NULL,
      customer_id TEXT NOT NULL,
      customer_name TEXT NOT NULL,
      rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
      comment TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (order_id) REFERENCES orders(order_id)
    );

    CREATE TABLE IF NOT EXISTS subscriptions (
      sub_id TEXT PRIMARY KEY,
      customer_id TEXT NOT NULL,
      chef_id TEXT NOT NULL,
      plan_type TEXT NOT NULL CHECK (plan_type IN ('single', 'daily', 'weekly', 'monthly')),
      meal_slots_json TEXT NOT NULL,
      dietary_preference TEXT NOT NULL CHECK (dietary_preference IN ('veg', 'jain', 'standard')),
      total_meals INTEGER NOT NULL,
      remaining_meals INTEGER NOT NULL,
      price_paid_inr REAL NOT NULL,
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('active', 'paused', 'completed', 'cancelled')),
      skipped_dates_json TEXT NOT NULL,
      delivery_locality TEXT NOT NULL,
      is_demo_seed INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      FOREIGN KEY (customer_id) REFERENCES users(user_id),
      FOREIGN KEY (chef_id) REFERENCES chefs(chef_id)
    );

    CREATE TABLE IF NOT EXISTS craving_requests (
      craving_id TEXT PRIMARY KEY,
      customer_id TEXT NOT NULL,
      dish_name TEXT NOT NULL,
      cuisine TEXT NOT NULL,
      quantity INTEGER NOT NULL,
      preferred_date TEXT NOT NULL,
      meal_slot TEXT NOT NULL,
      delivery_locality TEXT NOT NULL,
      special_instructions TEXT NOT NULL,
      reference_image_url TEXT,
      status TEXT NOT NULL CHECK (status IN ('open', 'proposals_received', 'approved_pending_payment', 'confirmed', 'preparing', 'delivered', 'cancelled')),
      approved_proposal_id TEXT,
      payment_status TEXT NOT NULL DEFAULT 'unpaid' CHECK (payment_status IN ('unpaid', 'paid', 'failed')),
      created_at TEXT NOT NULL,
      FOREIGN KEY (customer_id) REFERENCES users(user_id)
    );

    CREATE TABLE IF NOT EXISTS craving_proposals (
      proposal_id TEXT PRIMARY KEY,
      craving_id TEXT NOT NULL,
      chef_id TEXT NOT NULL,
      proposed_price_inr REAL NOT NULL,
      prep_minutes INTEGER NOT NULL,
      chef_note TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('pending', 'approved', 'rejected')),
      created_at TEXT NOT NULL,
      FOREIGN KEY (craving_id) REFERENCES craving_requests(craving_id),
      FOREIGN KEY (chef_id) REFERENCES chefs(chef_id)
    );

    CREATE TABLE IF NOT EXISTS group_orders (
      group_id TEXT PRIMARY KEY,
      creator_customer_id TEXT NOT NULL,
      hostel_name TEXT NOT NULL,
      locality TEXT NOT NULL,
      meal_slot TEXT NOT NULL,
      order_date TEXT NOT NULL,
      join_deadline TEXT NOT NULL,
      base_delivery_fee_inr REAL NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('open', 'locked', 'preparing', 'delivered')),
      is_demo_seed INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS group_order_items (
      item_id TEXT PRIMARY KEY,
      group_id TEXT NOT NULL,
      customer_id TEXT NOT NULL,
      customer_name TEXT NOT NULL,
      dish_id TEXT NOT NULL,
      chef_id TEXT NOT NULL,
      quantity INTEGER NOT NULL,
      unit_price_inr REAL NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (group_id) REFERENCES group_orders(group_id)
    );

    CREATE TABLE IF NOT EXISTS festival_boxes (
      box_id TEXT PRIMARY KEY,
      chef_id TEXT NOT NULL,
      title TEXT NOT NULL,
      festival_name TEXT NOT NULL,
      cuisine TEXT NOT NULL,
      description TEXT NOT NULL,
      price_inr REAL NOT NULL,
      total_inventory INTEGER NOT NULL,
      remaining_inventory INTEGER NOT NULL,
      preorder_deadline TEXT NOT NULL,
      delivery_date TEXT NOT NULL,
      image_url TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      FOREIGN KEY (chef_id) REFERENCES chefs(chef_id)
    );

    CREATE TABLE IF NOT EXISTS festival_box_orders (
      box_order_id TEXT PRIMARY KEY,
      box_id TEXT NOT NULL,
      customer_id TEXT NOT NULL,
      quantity INTEGER NOT NULL,
      total_inr REAL NOT NULL,
      payment_status TEXT NOT NULL CHECK (payment_status IN ('paid', 'failed')),
      status TEXT NOT NULL CHECK (status IN ('preordered', 'preparing', 'delivered')),
      created_at TEXT NOT NULL,
      FOREIGN KEY (box_id) REFERENCES festival_boxes(box_id)
    );

    CREATE TABLE IF NOT EXISTS finance_config (
      category TEXT PRIMARY KEY,
      commission_rate REAL NOT NULL,
      packaging_fee_inr REAL NOT NULL,
      delivery_cost_inr REAL NOT NULL,
      payment_gateway_rate REAL NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS chef_payouts (
      payout_id TEXT PRIMARY KEY,
      chef_id TEXT NOT NULL,
      amount_inr REAL NOT NULL,
      orders_covered_count INTEGER NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('pending', 'settled')),
      settled_at TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY (chef_id) REFERENCES chefs(chef_id)
    );

    CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
    CREATE INDEX IF NOT EXISTS idx_chefs_status_loc ON chefs(verification_status, locality);
    CREATE INDEX IF NOT EXISTS idx_dishes_chef_cuisine ON dishes(chef_id, cuisine, is_available);
    CREATE INDEX IF NOT EXISTS idx_orders_customer ON orders(customer_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_orders_chef_date ON orders(chef_id, order_date, meal_slot);
    CREATE INDEX IF NOT EXISTS idx_reviews_dish ON reviews(dish_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_subscriptions_customer ON subscriptions(customer_id, status);
    CREATE INDEX IF NOT EXISTS idx_cravings_customer ON craving_requests(customer_id, status);
    CREATE INDEX IF NOT EXISTS idx_group_items_group ON group_order_items(group_id);
  `);
}
