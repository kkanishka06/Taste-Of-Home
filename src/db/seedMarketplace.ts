import type { DatabaseSync } from 'node:sqlite';
import { hashPassword } from '../auth/auth';

export const GENERATED_MEDIA_ASSETS = {
  heroKitchen: '/src/assets/images/hero_home_kitchen_1796908147721.jpg',
  puranpoli: '/src/assets/images/dish_puranpoli_thali_1796908148421.jpg',
  misalPav: '/src/assets/images/dish_misal_pav_1796967479445.jpg',
  thalipeeth: '/src/assets/images/dish_thalipeeth_1796967480394.jpg',
  littiChokha: '/src/assets/images/dish_litti_chokha_1796908147599.jpg',
  thekua: '/src/assets/images/dish_thekua_1796967481327.jpg',
  dhokla: '/src/assets/images/dish_dhokla_thepla_1796908152408.jpg',
  methiThepla: '/src/assets/images/dish_methi_thepla_1796967523268.jpg',
  choleBhature: '/src/assets/images/dish_chole_bhature_1796967481545.jpg',
  rajmaChawal: '/src/assets/images/dish_rajma_chawal_1796967481808.jpg',
  dalBaati: '/src/assets/images/dish_dal_baati_1796908151253.jpg',
  idliSambar: '/src/assets/images/dish_idli_sambar_1796967522667.jpg',
  masalaDosa: '/src/assets/images/dish_masala_dosa_1796967523827.jpg',
  appamStew: '/src/assets/images/dish_appam_stew_1796967523161.jpg',
  luchiAloo: '/src/assets/images/dish_luchi_aloo_1796967522138.jpg',
  mishtiDoi: '/src/assets/images/dish_mishti_doi_1796967522825.jpg',
  festivalModak: '/src/assets/images/dish_festival_modak_1796908150605.jpg',
} as const;

export const SEED_DISH_IMAGE_BY_ID: Record<string, string> = {
  MH_PURANPOLI: GENERATED_MEDIA_ASSETS.puranpoli,
  MH_MISAL_PAV: GENERATED_MEDIA_ASSETS.misalPav,
  MH_THALIPEETH: GENERATED_MEDIA_ASSETS.thalipeeth,
  BR_LITTI_CHOKHA: GENERATED_MEDIA_ASSETS.littiChokha,
  BR_THEKUA: GENERATED_MEDIA_ASSETS.thekua,
  GJ_DHOKLA: GENERATED_MEDIA_ASSETS.dhokla,
  GJ_THEPLA: GENERATED_MEDIA_ASSETS.methiThepla,
  PB_CHOLE_BHATURE: GENERATED_MEDIA_ASSETS.choleBhature,
  PB_RAJMA_CHAWAL: GENERATED_MEDIA_ASSETS.rajmaChawal,
  RJ_DAL_BAATI: GENERATED_MEDIA_ASSETS.dalBaati,
  SI_IDLI: GENERATED_MEDIA_ASSETS.idliSambar,
  SI_DOSA: GENERATED_MEDIA_ASSETS.masalaDosa,
  SI_APPAM: GENERATED_MEDIA_ASSETS.appamStew,
  WB_LUCHI_ALOO: GENERATED_MEDIA_ASSETS.luchiAloo,
  WB_MISHTI: GENERATED_MEDIA_ASSETS.mishtiDoi,
};

export const SEED_FESTIVAL_BOX_IMAGE_BY_ID: Record<string, string> = {
  'BOX-GANESH-MODAK': GENERATED_MEDIA_ASSETS.festivalModak,
  'BOX-DIWALI-SWEETS': GENERATED_MEDIA_ASSETS.festivalModak,
  'BOX-CHHATH-THEKUA': GENERATED_MEDIA_ASSETS.thekua,
};

export function getDefaultDishImageForCuisine(cuisine?: string): string {
  const key = (cuisine ?? '').trim().toLowerCase();
  if (key.includes('maharashtra')) return GENERATED_MEDIA_ASSETS.puranpoli;
  if (key.includes('bihar')) return GENERATED_MEDIA_ASSETS.littiChokha;
  if (key.includes('gujarat')) return GENERATED_MEDIA_ASSETS.methiThepla;
  if (key.includes('punjab')) return GENERATED_MEDIA_ASSETS.rajmaChawal;
  if (key.includes('rajasthan')) return GENERATED_MEDIA_ASSETS.dalBaati;
  if (key.includes('south')) return GENERATED_MEDIA_ASSETS.masalaDosa;
  if (key.includes('bengal')) return GENERATED_MEDIA_ASSETS.luchiAloo;
  return GENERATED_MEDIA_ASSETS.puranpoli;
}

export function syncSeedMediaAssets(db: DatabaseSync): void {
  const updateDishImg = db.prepare(
    `UPDATE dishes SET image_url = ? WHERE dish_id = ? AND image_url != ?`,
  );
  for (const [dishId, imageUrl] of Object.entries(SEED_DISH_IMAGE_BY_ID)) {
    updateDishImg.run(imageUrl, dishId, imageUrl);
  }

  const updateBoxImg = db.prepare(
    `UPDATE festival_boxes SET image_url = ? WHERE box_id = ? AND image_url != ?`,
  );
  for (const [boxId, imageUrl] of Object.entries(SEED_FESTIVAL_BOX_IMAGE_BY_ID)) {
    updateBoxImg.run(imageUrl, boxId, imageUrl);
  }

  // Upgrade any chef-added dishes that previously defaulted to the kitchen packing banner
  const fallbackDishes = db
    .prepare(`SELECT dish_id, cuisine FROM dishes WHERE image_url = ?`)
    .all(GENERATED_MEDIA_ASSETS.heroKitchen) as Array<{
    dish_id: string;
    cuisine: string;
  }>;
  for (const row of fallbackDishes) {
    const replacement =
      SEED_DISH_IMAGE_BY_ID[row.dish_id] ??
      getDefaultDishImageForCuisine(row.cuisine);
    db.prepare(`UPDATE dishes SET image_url = ? WHERE dish_id = ?`).run(
      replacement,
      row.dish_id,
    );
  }
}

export function seedMarketplaceIfEmpty(db: DatabaseSync): void {
  const existingUsers = db
    .prepare(`SELECT COUNT(*) AS cnt FROM users`)
    .get() as { cnt: number };
  if (existingUsers.cnt > 0) return;

  const now = new Date().toISOString();

  // Default configurable commission rates (20% baseline, category overrides)
  const insertConfig = db.prepare(`
    INSERT INTO finance_config (category, commission_rate, packaging_fee_inr, delivery_cost_inr, payment_gateway_rate, updated_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  const configs: Array<[string, number, number, number, number]> = [
    ['thali_meal', 0.2, 12, 22, 0.02],
    ['snack', 0.18, 8, 18, 0.02],
    ['sweet_festive', 0.22, 16, 24, 0.02],
    ['street_homestyle', 0.2, 10, 20, 0.02],
    ['rice_combo', 0.2, 12, 20, 0.02],
  ];
  for (const [cat, comm, pack, deliv, pg] of configs) {
    insertConfig.run(cat, comm, pack, deliv, pg, now);
  }

  // Seed demo customer + women chef accounts (explicitly scrypt-hashed demo passwords)
  const insertUser = db.prepare(`
    INSERT INTO users (user_id, email, full_name, phone, password_hash, role, locality, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const demoCustomerHash = hashPassword('TasteCustomer#2026');
  const demoChefHash = hashPassword('TasteChef#2026');

  insertUser.run(
    'USR-CUST-1',
    'ananya.student@indore.in',
    'Ananya Sharma',
    '+91-9826011001',
    demoCustomerHash,
    'customer',
    'Vijay Nagar',
    now,
  );
  insertUser.run(
    'USR-CUST-2',
    'rohan.pg@indore.in',
    'Rohan Verma',
    '+91-9826011002',
    demoCustomerHash,
    'customer',
    'Bhawarkuan',
    now,
  );

  const chefProfiles = [
    {
      userId: 'USR-CHEF-1',
      chefId: 'CHEF-SUNITA',
      email: 'sunita.joshi@toh.in',
      name: 'Sunita Tai Joshi',
      phone: '+91-9826022001',
      address: '42 Scheme No. 54, Vijay Nagar, Indore',
      locality: 'Vijay Nagar',
      hometown: 'Pune',
      state: 'Maharashtra',
      cuisines: ['Maharashtra', 'Gujarat'],
      signatures: ['Puranpoli with Katachi Amti', 'Kolhapuri Misal Pav', 'Bhajani Thalipeeth & Curd'],
      exp: 14,
      cap: 45,
      remCap: 34,
      slots: ['breakfast', 'lunch', 'dinner'],
      radius: 7,
      fssai: 'FSSAI-MP-21426001001',
      status: 'verified',
      notes: 'Kitchen hygiene verified via Indore Women Chef Network field visit.',
    },
    {
      userId: 'USR-CHEF-2',
      chefId: 'CHEF-REKHA',
      email: 'rekha.sinha@toh.in',
      name: 'Rekha Devi Sinha',
      phone: '+91-9826022002',
      address: '18 Vishnu Puri Colony, Bhawarkuan, Indore',
      locality: 'Bhawarkuan',
      hometown: 'Patna',
      state: 'Bihar',
      cuisines: ['Bihar', 'Punjab'],
      signatures: ['Sattu Litti Chokha (Ghee)', 'Traditional Wheat Thekua Box', 'Punjabi Rajma Chawal Bowl'],
      exp: 11,
      cap: 55,
      remCap: 40,
      slots: ['breakfast', 'lunch', 'dinner'],
      radius: 8,
      fssai: 'FSSAI-MP-21426001002',
      status: 'verified',
      notes: 'FSSAI registration & coal/oven roasting setup verified.',
    },
    {
      userId: 'USR-CHEF-3',
      chefId: 'CHEF-MEERA',
      email: 'meera.patel@toh.in',
      name: 'Meera Ben Patel',
      phone: '+91-9826022003',
      address: '109 New Palasia Extension, Indore',
      locality: 'Palasia',
      hometown: 'Vadodara',
      state: 'Gujarat',
      cuisines: ['Gujarat', 'Rajasthan'],
      signatures: ['Khaman Dhokla Platter', 'Methi Thepla & Chunda Meal', 'Dal Baati Churma Thali'],
      exp: 16,
      cap: 50,
      remCap: 38,
      slots: ['breakfast', 'lunch', 'dinner'],
      radius: 7,
      fssai: 'FSSAI-MP-21426001003',
      status: 'verified',
      notes: 'Dedicated Jain-compliant prep utensils verified.',
    },
    {
      userId: 'USR-CHEF-4',
      chefId: 'CHEF-LAKSHMI',
      email: 'lakshmi.iyer@toh.in',
      name: 'Lakshmi Subramanian',
      phone: '+91-9826022004',
      address: '27 LIG Main Road, LIG Colony, Indore',
      locality: 'LIG Colony',
      hometown: 'Madurai',
      state: 'South India',
      cuisines: ['South India', 'Bengal'],
      signatures: ['Soft Mallige Idli & Sambar', 'Crispy Masala Dosa & Chutney', 'Luchi & Bengali Aloo Dum'],
      exp: 12,
      cap: 60,
      remCap: 46,
      slots: ['breakfast', 'lunch', 'dinner'],
      radius: 6.5,
      fssai: 'FSSAI-MP-21426001004',
      status: 'verified',
      notes: 'Fermentation & fresh stone-ground batter kitchen verified.',
    },
    {
      userId: 'USR-CHEF-5',
      chefId: 'CHEF-ANINDITA',
      email: 'anindita.sen@toh.in',
      name: 'Anindita Sen',
      phone: '+91-9826022005',
      address: '64 Sector D, Sudama Nagar, Indore',
      locality: 'Sudama Nagar',
      hometown: 'Kolkata',
      state: 'Bengal',
      cuisines: ['Bengal'],
      signatures: ['Homemade Mishti Doi & Sandesh', 'Luchi & Bengali Aloo Dum'],
      exp: 8,
      cap: 30,
      remCap: 30,
      slots: ['breakfast', 'dinner'],
      radius: 6,
      fssai: 'FSSAI-MP-21426001005',
      status: 'pending',
      notes: 'Submitted application; awaiting admin kitchen inspection.',
    },
  ];

  const insertChef = db.prepare(`
    INSERT INTO chefs (
      chef_id, user_id, full_name, phone, address, locality, hometown, state,
      cuisine_specialties_json, signature_dishes_json, experience_years,
      kitchen_capacity, remaining_capacity, available_dates_json, available_slots_json,
      delivery_radius_km, fssai_number, verification_status, verification_notes,
      is_active, is_demo_seed, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
  `);

  for (const c of chefProfiles) {
    insertUser.run(
      c.userId,
      c.email,
      c.name,
      c.phone,
      demoChefHash,
      'chef',
      c.locality,
      now,
    );
    insertChef.run(
      c.chefId,
      c.userId,
      c.name,
      c.phone,
      c.address,
      c.locality,
      c.hometown,
      c.state,
      JSON.stringify(c.cuisines),
      JSON.stringify(c.signatures),
      c.exp,
      c.cap,
      c.remCap,
      JSON.stringify(['daily']),
      JSON.stringify(c.slots),
      c.radius,
      c.fssai,
      c.status,
      c.notes,
      c.status === 'verified' ? 1 : 0,
      now,
    );
  }

  // Seed all 15 Regional Dishes with realistic photography & curated visual mapping
  const dishRows: Array<{
    dishId: string;
    chefId: string;
    name: string;
    cuisine: string;
    cat: string;
    desc: string;
    portion: string;
    price: number;
    prep: number;
    slots: string[];
    veg: number;
    jain: number;
    img: string;
  }> = [
    {
      dishId: 'MH_PURANPOLI',
      chefId: 'CHEF-SUNITA',
      name: 'Puranpoli with Katachi Amti',
      cuisine: 'Maharashtra',
      cat: 'sweet_festive',
      desc: 'Hand-rolled chana dal & jaggery stuffed flatbread brushed with desi ghee, paired with spiced katachi amti.',
      portion: '2 Puranpolis + Amti + Rice',
      price: 140,
      prep: 45,
      slots: ['lunch', 'dinner'],
      veg: 1,
      jain: 0,
      img: SEED_DISH_IMAGE_BY_ID.MH_PURANPOLI,
    },
    {
      dishId: 'MH_MISAL_PAV',
      chefId: 'CHEF-SUNITA',
      name: 'Kolhapuri Misal Pav',
      cuisine: 'Maharashtra',
      cat: 'street_homestyle',
      desc: 'Slow-simmered moth bean usal topped with crunchy farsan, onion, lemon, and 2 toasted pav.',
      portion: '350ml Usal + 2 Pav',
      price: 110,
      prep: 30,
      slots: ['breakfast', 'lunch'],
      veg: 1,
      jain: 0,
      img: SEED_DISH_IMAGE_BY_ID.MH_MISAL_PAV,
    },
    {
      dishId: 'MH_THALIPEETH',
      chefId: 'CHEF-SUNITA',
      name: 'Bhajani Thalipeeth & Curd',
      cuisine: 'Maharashtra',
      cat: 'snack',
      desc: 'Roasted multigrain bhajani flatbread seasoned with cumin, coriander, and homemade white butter.',
      portion: '2 Thalipeeth + Curd',
      price: 95,
      prep: 25,
      slots: ['breakfast', 'dinner'],
      veg: 1,
      jain: 1,
      img: SEED_DISH_IMAGE_BY_ID.MH_THALIPEETH,
    },
    {
      dishId: 'BR_LITTI_CHOKHA',
      chefId: 'CHEF-REKHA',
      name: 'Sattu Litti Chokha (Ghee)',
      cuisine: 'Bihar',
      cat: 'thali_meal',
      desc: 'Roasted whole-wheat sattu littis dipped in pure ghee with smoky baingan-aloo chokha and dhaniya chutney.',
      portion: '4 Littis + Chokha',
      price: 130,
      prep: 40,
      slots: ['lunch', 'dinner'],
      veg: 1,
      jain: 0,
      img: SEED_DISH_IMAGE_BY_ID.BR_LITTI_CHOKHA,
    },
    {
      dishId: 'BR_THEKUA',
      chefId: 'CHEF-REKHA',
      name: 'Traditional Wheat Thekua Box',
      cuisine: 'Bihar',
      cat: 'sweet_festive',
      desc: 'Crisp whole-wheat, jaggery, fennel, and cardamom cookies prepared in pure ghee.',
      portion: '250g (8 Pieces)',
      price: 160,
      prep: 50,
      slots: ['breakfast', 'dinner'],
      veg: 1,
      jain: 1,
      img: SEED_DISH_IMAGE_BY_ID.BR_THEKUA,
    },
    {
      dishId: 'GJ_DHOKLA',
      chefId: 'CHEF-MEERA',
      name: 'Khaman Dhokla Platter',
      cuisine: 'Gujarat',
      cat: 'snack',
      desc: 'Spongy steamed gram-flour khaman tempered with mustard seeds, green chillies, curry leaves, and coconut.',
      portion: '300g + Green Chutney',
      price: 85,
      prep: 25,
      slots: ['breakfast', 'lunch'],
      veg: 1,
      jain: 1,
      img: SEED_DISH_IMAGE_BY_ID.GJ_DHOKLA,
    },
    {
      dishId: 'GJ_THEPLA',
      chefId: 'CHEF-MEERA',
      name: 'Methi Thepla & Chunda Meal',
      cuisine: 'Gujarat',
      cat: 'thali_meal',
      desc: 'Soft fenugreek-spiced whole-wheat theplas served with sweet-tangy mango chunda and masala curd.',
      portion: '5 Theplas + Chunda + Curd',
      price: 105,
      prep: 25,
      slots: ['breakfast', 'lunch', 'dinner'],
      veg: 1,
      jain: 1,
      img: SEED_DISH_IMAGE_BY_ID.GJ_THEPLA,
    },
    {
      dishId: 'PB_CHOLE_BHATURE',
      chefId: 'CHEF-REKHA',
      name: 'Homestyle Chole Bhature',
      cuisine: 'Punjab',
      cat: 'street_homestyle',
      desc: 'Slow-cooked Amritsari pindi chole with two fluffy fermented bhaturas and pickled onions.',
      portion: '2 Bhature + 300g Chole',
      price: 135,
      prep: 35,
      slots: ['breakfast', 'lunch'],
      veg: 1,
      jain: 0,
      img: SEED_DISH_IMAGE_BY_ID.PB_CHOLE_BHATURE,
    },
    {
      dishId: 'PB_RAJMA_CHAWAL',
      chefId: 'CHEF-REKHA',
      name: 'Punjabi Rajma Chawal Bowl',
      cuisine: 'Punjab',
      cat: 'rice_combo',
      desc: 'Comforting Jammu rajma slow-simmered in tomato-ginger gravy over aged basmati jeera rice.',
      portion: '500g Comfort Bowl',
      price: 125,
      prep: 35,
      slots: ['lunch', 'dinner'],
      veg: 1,
      jain: 0,
      img: SEED_DISH_IMAGE_BY_ID.PB_RAJMA_CHAWAL,
    },
    {
      dishId: 'RJ_DAL_BAATI',
      chefId: 'CHEF-MEERA',
      name: 'Dal Baati Churma Thali',
      cuisine: 'Rajasthan',
      cat: 'thali_meal',
      desc: 'Ghee-soaked cracked wheat baatis served with panchmel dal, garlic-free Jain option available, and almond churma.',
      portion: '3 Baatis + Dal + Churma',
      price: 165,
      prep: 50,
      slots: ['lunch', 'dinner'],
      veg: 1,
      jain: 1,
      img: SEED_DISH_IMAGE_BY_ID.RJ_DAL_BAATI,
    },
    {
      dishId: 'SI_IDLI',
      chefId: 'CHEF-LAKSHMI',
      name: 'Soft Mallige Idli & Sambar',
      cuisine: 'South India',
      cat: 'snack',
      desc: 'Stone-ground steamed idlis served with drumstick arachuvitta sambar and fresh coconut chutney.',
      portion: '4 Idlis + Sambar + 2 Chutneys',
      price: 80,
      prep: 20,
      slots: ['breakfast', 'dinner'],
      veg: 1,
      jain: 0,
      img: SEED_DISH_IMAGE_BY_ID.SI_IDLI,
    },
    {
      dishId: 'SI_DOSA',
      chefId: 'CHEF-LAKSHMI',
      name: 'Crispy Masala Dosa & Chutney',
      cuisine: 'South India',
      cat: 'street_homestyle',
      desc: 'Golden crisp fermented dosa stuffed with spiced potato palya, served hot with sambar.',
      portion: '2 Masala Dosas',
      price: 105,
      prep: 20,
      slots: ['breakfast', 'dinner'],
      veg: 1,
      jain: 0,
      img: SEED_DISH_IMAGE_BY_ID.SI_DOSA,
    },
    {
      dishId: 'SI_APPAM',
      chefId: 'CHEF-LAKSHMI',
      name: 'Appam with Vegetable Stew',
      cuisine: 'South India',
      cat: 'thali_meal',
      desc: 'Lacy fermented rice-coconut appams paired with mild Kerala-style coconut milk vegetable stew.',
      portion: '3 Appams + Veg Stew',
      price: 130,
      prep: 30,
      slots: ['breakfast', 'dinner'],
      veg: 1,
      jain: 0,
      img: SEED_DISH_IMAGE_BY_ID.SI_APPAM,
    },
    {
      dishId: 'WB_LUCHI_ALOO',
      chefId: 'CHEF-LAKSHMI',
      name: 'Luchi & Bengali Aloo Dum',
      cuisine: 'Bengal',
      cat: 'thali_meal',
      desc: 'Puffed golden luchis served with aromatic bhaja-masala baby potato dum.',
      portion: '5 Luchis + Aloo Dum',
      price: 120,
      prep: 30,
      slots: ['breakfast', 'dinner'],
      veg: 1,
      jain: 0,
      img: SEED_DISH_IMAGE_BY_ID.WB_LUCHI_ALOO,
    },
    {
      dishId: 'WB_MISHTI',
      chefId: 'CHEF-MEERA',
      name: 'Homemade Mishti Doi & Sandesh',
      cuisine: 'Bengal',
      cat: 'sweet_festive',
      desc: 'Caramelized jaggery clay-pot yogurt paired with fresh chhena cardamom sandesh.',
      portion: '200g Doi + 2 Sandesh',
      price: 115,
      prep: 40,
      slots: ['lunch', 'dinner'],
      veg: 1,
      jain: 1,
      img: SEED_DISH_IMAGE_BY_ID.WB_MISHTI,
    },
  ];

  const insertDish = db.prepare(`
    INSERT INTO dishes (
      dish_id, chef_id, dish_name, cuisine, dish_category, description,
      portion_size, price_inr, prep_minutes, supported_slots_json,
      is_vegetarian, is_jain_supported, is_available, image_url, is_demo_seed, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, 1, ?)
  `);

  for (const d of dishRows) {
    insertDish.run(
      d.dishId,
      d.chefId,
      d.name,
      d.cuisine,
      d.cat,
      d.desc,
      d.portion,
      d.price,
      d.prep,
      JSON.stringify(d.slots),
      d.veg,
      d.jain,
      d.img,
      now,
    );
  }

  // Seed authentic delivered & active demonstration orders (clearly flagged is_demo_seed = 1)
  const insertOrder = db.prepare(`
    INSERT INTO orders (
      order_id, customer_id, chef_id, dish_id, dish_name, cuisine, dish_category,
      meal_slot, order_date, quantity, unit_price_inr, gross_amount_inr,
      commission_rate, commission_inr, chef_payout_inr, delivery_fee_inr,
      packaging_fee_inr, payment_gateway_fee_inr, discount_inr, refund_inr,
      payment_status, order_status, delivery_locality, notes, is_demo_seed, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
  `);

  const demoOrders: Array<{
    id: string;
    cust: string;
    chef: string;
    dish: string;
    name: string;
    cuisine: string;
    cat: string;
    slot: string;
    date: string;
    qty: number;
    unit: number;
    loc: string;
    status: string;
  }> = [
    {
      id: 'ORD-DEMO-101',
      cust: 'USR-CUST-1',
      chef: 'CHEF-SUNITA',
      dish: 'MH_PURANPOLI',
      name: 'Puranpoli with Katachi Amti',
      cuisine: 'Maharashtra',
      cat: 'sweet_festive',
      slot: 'lunch',
      date: '2026-12-08',
      qty: 3,
      unit: 140,
      loc: 'Vijay Nagar',
      status: 'delivered',
    },
    {
      id: 'ORD-DEMO-102',
      cust: 'USR-CUST-2',
      chef: 'CHEF-REKHA',
      dish: 'BR_LITTI_CHOKHA',
      name: 'Sattu Litti Chokha (Ghee)',
      cuisine: 'Bihar',
      cat: 'thali_meal',
      slot: 'dinner',
      date: '2026-12-08',
      qty: 4,
      unit: 130,
      loc: 'Bhawarkuan',
      status: 'delivered',
    },
    {
      id: 'ORD-DEMO-103',
      cust: 'USR-CUST-1',
      chef: 'CHEF-MEERA',
      dish: 'RJ_DAL_BAATI',
      name: 'Dal Baati Churma Thali',
      cuisine: 'Rajasthan',
      cat: 'thali_meal',
      slot: 'lunch',
      date: '2026-12-09',
      qty: 2,
      unit: 165,
      loc: 'Vijay Nagar',
      status: 'delivered',
    },
    {
      id: 'ORD-DEMO-104',
      cust: 'USR-CUST-2',
      chef: 'CHEF-LAKSHMI',
      dish: 'SI_IDLI',
      name: 'Soft Mallige Idli & Sambar',
      cuisine: 'South India',
      cat: 'snack',
      slot: 'breakfast',
      date: '2026-12-10',
      qty: 5,
      unit: 80,
      loc: 'Bhawarkuan',
      status: 'preparing',
    },
  ];

  for (const o of demoOrders) {
    const gross = o.qty * o.unit;
    const rate = o.cat === 'sweet_festive' ? 0.22 : o.cat === 'snack' ? 0.18 : 0.2;
    const comm = Number((gross * rate).toFixed(2));
    const payout = Number((gross - comm).toFixed(2));
    const pgFee = Number((gross * 0.02).toFixed(2));
    insertOrder.run(
      o.id,
      o.cust,
      o.chef,
      o.dish,
      o.name,
      o.cuisine,
      o.cat,
      o.slot,
      o.date,
      o.qty,
      o.unit,
      gross,
      rate,
      comm,
      payout,
      20,
      12,
      pgFee,
      0,
      0,
      'paid',
      o.status,
      o.loc,
      'Demonstration transaction for Indore live walkthrough',
      now,
    );
  }

  // Genuine reviews tied strictly to delivered orders
  const insertReview = db.prepare(`
    INSERT INTO reviews (review_id, order_id, dish_id, chef_id, customer_id, customer_name, rating, comment, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertReview.run(
    'REV-101',
    'ORD-DEMO-101',
    'MH_PURANPOLI',
    'CHEF-SUNITA',
    'USR-CUST-1',
    'Ananya Sharma',
    5,
    'Tasted exactly like my grandmother makes in Pune. Warm ghee and authentic amti!',
    now,
  );
  insertReview.run(
    'REV-102',
    'ORD-DEMO-102',
    'BR_LITTI_CHOKHA',
    'CHEF-REKHA',
    'USR-CUST-2',
    'Rohan Verma',
    5,
    'Best litti chokha near Bhawarkuan hostel. Very clean packaging.',
    now,
  );
  insertReview.run(
    'REV-103',
    'ORD-DEMO-103',
    'RJ_DAL_BAATI',
    'CHEF-MEERA',
    'USR-CUST-1',
    'Ananya Sharma',
    4,
    'Jain Dal Baati without garlic was super comforting and filling.',
    now,
  );

  // Seed Festival Boxes
  const insertBox = db.prepare(`
    INSERT INTO festival_boxes (
      box_id, chef_id, title, festival_name, cuisine, description,
      price_inr, total_inventory, remaining_inventory, preorder_deadline,
      delivery_date, image_url, is_active
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
  `);
  insertBox.run(
    'BOX-GANESH-MODAK',
    'CHEF-SUNITA',
    'Ganesh Chaturthi Ukadiche Modak Box',
    'Ganesh Chaturthi',
    'Maharashtra',
    '11 steamed rice-flour Ukadiche Modaks filled with fresh coconut, jaggery, and saffron.',
    360,
    40,
    28,
    '2026-12-18',
    '2026-12-20',
    SEED_FESTIVAL_BOX_IMAGE_BY_ID['BOX-GANESH-MODAK'],
  );
  insertBox.run(
    'BOX-DIWALI-SWEETS',
    'CHEF-MEERA',
    'Diwali Homemade Mithai & Farsan Box',
    'Diwali',
    'Gujarat',
    'Pure ghee besan laddoo, saffron peda, and crispy methi mathri curated for students away from home.',
    440,
    50,
    37,
    '2026-12-19',
    '2026-12-21',
    SEED_FESTIVAL_BOX_IMAGE_BY_ID['BOX-DIWALI-SWEETS'],
  );
  insertBox.run(
    'BOX-CHHATH-THEKUA',
    'CHEF-REKHA',
    'Chhath Special Ghee Thekua & Prasad Box',
    'Chhath Puja',
    'Bihar',
    'Traditional slow-fried wheat-jaggery Thekua prepared in an earthen-clean festive kitchen.',
    290,
    35,
    24,
    '2026-12-18',
    '2026-12-20',
    SEED_FESTIVAL_BOX_IMAGE_BY_ID['BOX-CHHATH-THEKUA'],
  );

  // Seed 1 active subscription
  db.prepare(`
    INSERT INTO subscriptions (
      sub_id, customer_id, chef_id, plan_type, meal_slots_json,
      dietary_preference, total_meals, remaining_meals, price_paid_inr,
      start_date, end_date, status, skipped_dates_json, delivery_locality, is_demo_seed, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
  `).run(
    'SUB-DEMO-1',
    'USR-CUST-1',
    'CHEF-MEERA',
    'weekly',
    JSON.stringify(['lunch', 'dinner']),
    'jain',
    14,
    11,
    1470,
    '2026-12-08',
    '2026-12-15',
    'active',
    JSON.stringify([]),
    'Vijay Nagar',
    now,
  );

  // Seed 1 open Hostel Group Order
  db.prepare(`
    INSERT INTO group_orders (
      group_id, creator_customer_id, hostel_name, locality, meal_slot,
      order_date, join_deadline, base_delivery_fee_inr, status, is_demo_seed, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'open', 1, ?)
  `).run(
    'GRP-HOSTEL-1',
    'USR-CUST-2',
    'Ahilya Bai Hostel Block B',
    'Bhawarkuan',
    'dinner',
    '2026-12-11',
    '2026-12-11T17:30:00',
    60,
    now,
  );

  db.prepare(`
    INSERT INTO group_order_items (
      item_id, group_id, customer_id, customer_name, dish_id, chef_id, quantity, unit_price_inr, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    'GI-1',
    'GRP-HOSTEL-1',
    'USR-CUST-2',
    'Rohan Verma',
    'BR_LITTI_CHOKHA',
    'CHEF-REKHA',
    2,
    130,
    now,
  );

  // Seed 1 open Make My Craving request with 1 chef proposal
  db.prepare(`
    INSERT INTO craving_requests (
      craving_id, customer_id, dish_name, cuisine, quantity, preferred_date,
      meal_slot, delivery_locality, special_instructions, reference_image_url,
      status, approved_proposal_id, payment_status, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'proposals_received', NULL, 'unpaid', ?)
  `).run(
    'CRV-DEMO-1',
    'USR-CUST-1',
    'Kothimbir Vadi & Puranpoli Combo',
    'Maharashtra',
    4,
    '2026-12-12',
    'lunch',
    'Vijay Nagar',
    'Less spicy, extra pure ghee please.',
    GENERATED_MEDIA_ASSETS.puranpoli,
    now,
  );

  db.prepare(`
    INSERT INTO craving_proposals (
      proposal_id, craving_id, chef_id, proposed_price_inr, prep_minutes, chef_note, status, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, 'pending', ?)
  `).run(
    'PROP-DEMO-1',
    'CRV-DEMO-1',
    'CHEF-SUNITA',
    620,
    55,
    'Can prepare fresh kothimbir vadi + 4 puranpolis with katachi amti by 12:30 PM.',
    now,
  );
}
