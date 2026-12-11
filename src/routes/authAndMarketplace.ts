import crypto from 'node:crypto';
import type { Express } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import {
  attachOptionalAuth,
  hasClaimedAdminCredential,
  hashPassword,
  isEnvAdminPasscodeConfigured,
  requireAuth,
  requireRole,
  signAuthToken,
  verifyAdminPasscode,
  verifyPassword,
  type AuthenticatedRequest,
  type AuthUser,
} from '../auth/auth';
import { MarketplaceService } from '../marketplace/service';
import type { Cuisine, MealSlot } from '../ml/types';
import type { IndoreLocality } from '../ml/chefMatcher';
import { getDefaultDishImageForCuisine } from '../db/seedMarketplace';

export function mountAuthAndMarketplaceRoutes(
  app: Express,
  db: DatabaseSync,
): MarketplaceService {
  const marketplace = new MarketplaceService(db);
  app.use(attachOptionalAuth);

  // --- Auth Status & Login / Registration ---
  app.get('/api/auth/admin/status', (_req, res) => {
    const envConfigured = isEnvAdminPasscodeConfigured();
    const claimed = hasClaimedAdminCredential(db);
    res.json({
      adminConfigured: envConfigured || claimed,
      requiresFirstRunClaim: !envConfigured && !claimed,
    });
  });

  app.post('/api/auth/admin/claim', (req, res) => {
    try {
      if (isEnvAdminPasscodeConfigured() || hasClaimedAdminCredential(db)) {
        res.status(409).json({
          error:
            'Admin credential is already configured. Use admin login instead.',
        });
        return;
      }
      const { email, passcode } = (req.body ?? {}) as {
        email?: string;
        passcode?: string;
      };
      if (!email || !email.includes('@')) {
        res.status(400).json({ error: 'Valid admin email is required.' });
        return;
      }
      if (!passcode || passcode.length < 8) {
        res
          .status(400)
          .json({ error: 'Admin passcode must be at least 8 characters.' });
        return;
      }

      const hash = hashPassword(passcode);
      const now = new Date().toISOString();
      db.prepare(
        `INSERT INTO admin_credentials (id, password_hash, claimed_by_email, created_at) VALUES (1, ?, ?, ?)`,
      ).run(hash, email.trim().toLowerCase(), now);

      const adminUser: AuthUser = {
        user_id: 'USR-ADMIN-1',
        email: email.trim().toLowerCase(),
        full_name: 'Platform Administrator',
        role: 'admin',
        locality: 'Vijay Nagar',
        chef_id: null,
      };
      const token = signAuthToken(adminUser);
      res.status(201).json({ user: adminUser, token });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Admin setup failed',
      });
    }
  });

  app.post('/api/auth/admin/login', (req, res) => {
    const { email, passcode } = (req.body ?? {}) as {
      email?: string;
      passcode?: string;
    };
    if (!passcode) {
      res.status(400).json({ error: 'Admin passcode is required.' });
      return;
    }
    if (!verifyAdminPasscode(db, passcode)) {
      res.status(401).json({ error: 'Invalid admin passcode.' });
      return;
    }
    const adminUser: AuthUser = {
      user_id: 'USR-ADMIN-1',
      email: (email && email.includes('@') ? email : 'admin@tasteofhome.in')
        .trim()
        .toLowerCase(),
      full_name: 'Platform Administrator',
      role: 'admin',
      locality: 'Vijay Nagar',
      chef_id: null,
    };
    const token = signAuthToken(adminUser);
    res.json({ user: adminUser, token });
  });

  app.post('/api/auth/register', (req, res) => {
    try {
      const body = (req.body ?? {}) as {
        email?: string;
        fullName?: string;
        phone?: string;
        password?: string;
        role?: 'customer' | 'chef';
        locality?: string;
        address?: string;
        hometown?: string;
        state?: string;
        cuisineSpecialties?: Cuisine[];
        signatureDishes?: string[];
        experienceYears?: number;
        kitchenCapacity?: number;
        availableSlots?: MealSlot[];
        deliveryRadiusKm?: number;
        fssaiNumber?: string;
      };

      const role = body.role === 'chef' ? 'chef' : 'customer';
      if (!body.email || !body.email.includes('@')) {
        res.status(400).json({ error: 'Valid email address is required.' });
        return;
      }
      if (!body.fullName || body.fullName.trim().length < 2) {
        res.status(400).json({ error: 'Full name is required.' });
        return;
      }
      if (!body.password || body.password.length < 6) {
        res
          .status(400)
          .json({ error: 'Password must be at least 6 characters.' });
        return;
      }

      const email = body.email.trim().toLowerCase();
      const existing = db
        .prepare(`SELECT user_id FROM users WHERE email = ?`)
        .get(email);
      if (existing) {
        res.status(409).json({ error: 'An account with this email already exists.' });
        return;
      }

      const userId = `USR-${crypto.randomUUID().slice(0, 10)}`;
      const now = new Date().toISOString();
      const passwordHash = hashPassword(body.password);
      const locality = body.locality ?? 'Vijay Nagar';

      let chefId: string | null = null;
      db.exec('BEGIN IMMEDIATE;');
      try {
        db.prepare(
          `INSERT INTO users (user_id, email, full_name, phone, password_hash, role, locality, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        ).run(
          userId,
          email,
          body.fullName.trim(),
          body.phone ?? '+91-9826000000',
          passwordHash,
          role,
          locality,
          now,
        );

        if (role === 'chef') {
          chefId = `CHEF-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
          const cap = Math.max(5, Math.min(200, body.kitchenCapacity ?? 25));
          db.prepare(
            `INSERT INTO chefs (
              chef_id, user_id, full_name, phone, address, locality, hometown, state,
              cuisine_specialties_json, signature_dishes_json, experience_years,
              kitchen_capacity, remaining_capacity, available_dates_json, available_slots_json,
              delivery_radius_km, fssai_number, verification_status, verification_notes,
              is_active, is_demo_seed, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '["daily"]', ?, ?, ?, 'pending', 'Awaiting admin verification', 0, 0, ?)`,
          ).run(
            chefId,
            userId,
            body.fullName.trim(),
            body.phone ?? '+91-9826000000',
            body.address ?? `${locality}, Indore`,
            locality,
            body.hometown ?? 'Indore',
            body.state ?? 'Madhya Pradesh',
            JSON.stringify(body.cuisineSpecialties ?? ['Maharashtra']),
            JSON.stringify(body.signatureDishes ?? ['Homestyle Thali']),
            body.experienceYears ?? 3,
            cap,
            cap,
            JSON.stringify(body.availableSlots ?? ['lunch', 'dinner']),
            body.deliveryRadiusKm ?? 5,
            body.fssaiNumber ?? 'PENDING-FSSAI',
            now,
          );
        }
        db.exec('COMMIT;');
      } catch (err) {
        db.exec('ROLLBACK;');
        throw err;
      }

      const authUser: AuthUser = {
        user_id: userId,
        email,
        full_name: body.fullName.trim(),
        role,
        locality,
        chef_id: chefId,
      };
      const token = signAuthToken(authUser);
      res.status(201).json({ user: authUser, token });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Registration failed',
      });
    }
  });

  app.post('/api/auth/login', (req, res) => {
    const { email, password } = (req.body ?? {}) as {
      email?: string;
      password?: string;
    };
    if (!email || !password) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }
    const row = db
      .prepare(`SELECT * FROM users WHERE email = ?`)
      .get(email.trim().toLowerCase()) as
      | {
          user_id: string;
          email: string;
          full_name: string;
          password_hash: string;
          role: AuthUser['role'];
          locality: string;
        }
      | undefined;

    if (!row || !verifyPassword(password, row.password_hash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    let chefId: string | null = null;
    if (row.role === 'chef') {
      const chefRow = db
        .prepare(`SELECT chef_id FROM chefs WHERE user_id = ?`)
        .get(row.user_id) as { chef_id: string } | undefined;
      chefId = chefRow?.chef_id ?? null;
    }

    const authUser: AuthUser = {
      user_id: row.user_id,
      email: row.email,
      full_name: row.full_name,
      role: row.role,
      locality: row.locality,
      chef_id: chefId,
    };
    const token = signAuthToken(authUser);
    res.json({ user: authUser, token });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
    res.json({ user: req.authUser });
  });

  // --- Public Marketplace Catalog ---
  app.get('/api/marketplace/dishes', (req, res) => {
    const dishes = marketplace.listDishes({
      cuisine: req.query.cuisine ? String(req.query.cuisine) : undefined,
      mealSlot: req.query.mealSlot ? String(req.query.mealSlot) : undefined,
      vegetarianOnly: req.query.vegetarianOnly === 'true',
      jainOnly: req.query.jainOnly === 'true',
      locality: req.query.locality ? String(req.query.locality) : undefined,
      search: req.query.search ? String(req.query.search) : undefined,
    });
    res.json({ dishes });
  });

  app.get('/api/marketplace/dishes/:dishId', (req, res) => {
    const detail = marketplace.getDishDetail(req.params.dishId);
    if (!detail) {
      res.status(404).json({ error: 'Dish not found' });
      return;
    }
    res.json(detail);
  });

  app.get('/api/marketplace/chefs', (_req, res) => {
    res.json({ chefs: marketplace.listChefs(false) });
  });

  app.get('/api/marketplace/festival-boxes', (_req, res) => {
    res.json({ boxes: marketplace.listFestivalBoxes() });
  });

  app.get('/api/marketplace/groups', (_req, res) => {
    res.json({ groups: marketplace.listGroupOrdersWithMetrics() });
  });

  // --- Customer Routes (RBAC: customer or admin) ---
  app.get(
    '/api/customer/orders',
    requireRole('customer', 'admin'),
    (req: AuthenticatedRequest, res) => {
      const orders = db
        .prepare(
          `SELECT o.*, c.full_name AS chef_name
           FROM orders o JOIN chefs c ON o.chef_id = c.chef_id
           WHERE o.customer_id = ?
           ORDER BY o.created_at DESC`,
        )
        .all(req.authUser!.user_id);
      res.json({ orders });
    },
  );

  app.post(
    '/api/customer/orders',
    requireRole('customer', 'admin'),
    (req: AuthenticatedRequest, res) => {
      try {
        const body = req.body as {
          dishId: string;
          mealSlot: MealSlot;
          orderDate: string;
          quantity: number;
          deliveryLocality?: string;
          discountInr?: number;
          notes?: string;
          simulatePaymentFailure?: boolean;
        };
        const order = marketplace.placeOrder({
          customerId: req.authUser!.user_id,
          dishId: body.dishId,
          mealSlot: body.mealSlot,
          orderDate: body.orderDate ?? new Date().toISOString().slice(0, 10),
          quantity: Number(body.quantity),
          deliveryLocality: body.deliveryLocality ?? req.authUser!.locality,
          discountInr: body.discountInr,
          notes: body.notes,
          simulatePaymentFailure: Boolean(body.simulatePaymentFailure),
        });
        res.status(201).json({ order });
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : 'Order failed',
        });
      }
    },
  );

  app.post(
    '/api/customer/reviews',
    requireRole('customer'),
    (req: AuthenticatedRequest, res) => {
      try {
        const { orderId, rating, comment } = req.body as {
          orderId: string;
          rating: number;
          comment: string;
        };
        const review = marketplace.submitReview({
          customerId: req.authUser!.user_id,
          customerName: req.authUser!.full_name,
          orderId,
          rating: Number(rating),
          comment: comment ?? '',
        });
        res.status(201).json({ review });
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : 'Review submission failed',
        });
      }
    },
  );

  app.get(
    '/api/customer/subscriptions',
    requireRole('customer', 'admin'),
    (req: AuthenticatedRequest, res) => {
      const subscriptions = db
        .prepare(
          `SELECT s.*, c.full_name AS chef_name, c.locality AS chef_locality
           FROM subscriptions s JOIN chefs c ON s.chef_id = c.chef_id
           WHERE s.customer_id = ?
           ORDER BY s.created_at DESC`,
        )
        .all(req.authUser!.user_id);
      res.json({ subscriptions });
    },
  );

  app.post(
    '/api/customer/subscriptions',
    requireRole('customer'),
    (req: AuthenticatedRequest, res) => {
      try {
        const body = req.body as {
          chefId: string;
          planType: 'single' | 'daily' | 'weekly' | 'monthly';
          mealSlots: MealSlot[];
          dietaryPreference: 'veg' | 'jain' | 'standard';
          startDate: string;
          deliveryLocality?: string;
        };
        const sub = marketplace.createSubscription({
          customerId: req.authUser!.user_id,
          chefId: body.chefId,
          planType: body.planType,
          mealSlots: body.mealSlots ?? ['lunch'],
          dietaryPreference: body.dietaryPreference ?? 'veg',
          startDate: body.startDate ?? new Date().toISOString().slice(0, 10),
          deliveryLocality: body.deliveryLocality ?? req.authUser!.locality,
        });
        res.status(201).json({ subscription: sub });
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : 'Subscription failed',
        });
      }
    },
  );

  app.post(
    '/api/customer/subscriptions/:subId/action',
    requireRole('customer'),
    (req: AuthenticatedRequest, res) => {
      try {
        const { action, skipDate } = req.body as {
          action: 'pause' | 'resume' | 'skip_date';
          skipDate?: string;
        };
        const updated = marketplace.updateSubscriptionAction(
          req.params.subId,
          req.authUser!.user_id,
          action,
          skipDate,
        );
        res.json({ subscription: updated });
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : 'Action failed',
        });
      }
    },
  );

  app.get(
    '/api/customer/cravings',
    requireRole('customer', 'admin'),
    (req: AuthenticatedRequest, res) => {
      const cravings =
        req.authUser!.role === 'admin'
          ? marketplace.listCravingsWithProposals()
          : marketplace.listCravingsWithProposals(req.authUser!.user_id);
      res.json({ cravings });
    },
  );

  app.post(
    '/api/customer/cravings',
    requireRole('customer'),
    (req: AuthenticatedRequest, res) => {
      try {
        const body = req.body as {
          dishName: string;
          cuisine: Cuisine;
          quantity: number;
          preferredDate: string;
          mealSlot: MealSlot;
          deliveryLocality: IndoreLocality;
          specialInstructions?: string;
        };
        const result = marketplace.createCravingRequest({
          customerId: req.authUser!.user_id,
          dishName: body.dishName,
          cuisine: body.cuisine,
          quantity: Number(body.quantity),
          preferredDate: body.preferredDate,
          mealSlot: body.mealSlot,
          deliveryLocality:
            body.deliveryLocality ?? (req.authUser!.locality as IndoreLocality),
          specialInstructions: body.specialInstructions,
        });
        res.status(201).json(result);
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : 'Craving creation failed',
        });
      }
    },
  );

  app.post(
    '/api/customer/cravings/:cravingId/approve',
    requireRole('customer'),
    (req: AuthenticatedRequest, res) => {
      try {
        const { proposalId } = req.body as { proposalId: string };
        const craving = marketplace.approveCravingProposal(
          req.params.cravingId,
          proposalId,
          req.authUser!.user_id,
        );
        res.json({ craving });
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : 'Approval failed',
        });
      }
    },
  );

  app.post(
    '/api/customer/cravings/:cravingId/pay',
    requireRole('customer'),
    (req: AuthenticatedRequest, res) => {
      try {
        const { simulatePaymentFailure } = (req.body ?? {}) as {
          simulatePaymentFailure?: boolean;
        };
        const craving = marketplace.payForApprovedCraving(
          req.params.cravingId,
          req.authUser!.user_id,
          Boolean(simulatePaymentFailure),
        );
        res.json({ craving });
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : 'Payment failed',
        });
      }
    },
  );

  app.post(
    '/api/customer/groups',
    requireRole('customer'),
    (req: AuthenticatedRequest, res) => {
      try {
        const body = req.body as {
          hostelName: string;
          locality: string;
          mealSlot: MealSlot;
          orderDate: string;
          joinDeadline: string;
        };
        const group = marketplace.createGroupOrder({
          customerId: req.authUser!.user_id,
          hostelName: body.hostelName,
          locality: body.locality ?? req.authUser!.locality,
          mealSlot: body.mealSlot,
          orderDate: body.orderDate,
          joinDeadline: body.joinDeadline,
        });
        res.status(201).json({ group });
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : 'Group creation failed',
        });
      }
    },
  );

  app.post(
    '/api/customer/groups/:groupId/join',
    requireRole('customer'),
    (req: AuthenticatedRequest, res) => {
      try {
        const { dishId, quantity } = req.body as {
          dishId: string;
          quantity: number;
        };
        const group = marketplace.joinGroupOrder({
          groupId: req.params.groupId,
          customerId: req.authUser!.user_id,
          customerName: req.authUser!.full_name,
          dishId,
          quantity: Number(quantity),
        });
        res.json({ group });
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : 'Failed to join group',
        });
      }
    },
  );

  app.post(
    '/api/customer/festival-boxes/:boxId/preorder',
    requireRole('customer'),
    (req: AuthenticatedRequest, res) => {
      try {
        const { quantity } = req.body as { quantity: number };
        const order = marketplace.preorderFestivalBox(
          req.params.boxId,
          req.authUser!.user_id,
          Number(quantity),
        );
        res.status(201).json({ order });
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : 'Pre-order failed',
        });
      }
    },
  );

  // --- Chef Partner Portal Routes (RBAC: chef only) ---
  app.get(
    '/api/chef/dashboard',
    requireRole('chef'),
    (req: AuthenticatedRequest, res) => {
      try {
        if (!req.authUser?.chef_id) {
          res.status(404).json({ error: 'Chef profile missing.' });
          return;
        }
        res.json(marketplace.getChefDashboard(req.authUser.chef_id));
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : 'Failed to load chef portal',
        });
      }
    },
  );

  app.patch(
    '/api/chef/availability',
    requireRole('chef'),
    (req: AuthenticatedRequest, res) => {
      try {
        const { isActive, remainingCapacity, availableSlots } = req.body as {
          isActive?: boolean;
          remainingCapacity?: number;
          availableSlots?: MealSlot[];
        };
        const chefId = req.authUser!.chef_id!;
        if (typeof isActive === 'boolean') {
          db.prepare(`UPDATE chefs SET is_active = ? WHERE chef_id = ?`).run(
            isActive ? 1 : 0,
            chefId,
          );
        }
        if (typeof remainingCapacity === 'number' && remainingCapacity >= 0) {
          db.prepare(
            `UPDATE chefs SET remaining_capacity = ? WHERE chef_id = ?`,
          ).run(Math.round(remainingCapacity), chefId);
        }
        if (Array.isArray(availableSlots) && availableSlots.length > 0) {
          db.prepare(
            `UPDATE chefs SET available_slots_json = ? WHERE chef_id = ?`,
          ).run(JSON.stringify(availableSlots), chefId);
        }
        res.json({ chef: marketplace.getChefDashboard(chefId).chef });
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : 'Update failed',
        });
      }
    },
  );

  app.post(
    '/api/chef/dishes',
    requireRole('chef'),
    (req: AuthenticatedRequest, res) => {
      try {
        const chefId = req.authUser!.chef_id!;
        const body = req.body as {
          dishName: string;
          cuisine: Cuisine;
          dishCategory: string;
          description: string;
          portionSize: string;
          priceInr: number;
          prepMinutes: number;
          supportedSlots: MealSlot[];
          isJainSupported?: boolean;
        };
        const dishId = `DISH-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
        const defaultImg = getDefaultDishImageForCuisine(body.cuisine);
        db.prepare(
          `INSERT INTO dishes (
            dish_id, chef_id, dish_name, cuisine, dish_category, description,
            portion_size, price_inr, prep_minutes, supported_slots_json,
            is_vegetarian, is_jain_supported, is_available, image_url, is_demo_seed, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, 1, ?, 0, ?)`,
        ).run(
          dishId,
          chefId,
          body.dishName,
          body.cuisine,
          body.dishCategory ?? 'thali_meal',
          body.description ?? 'Freshly prepared homestyle meal.',
          body.portionSize ?? '1 Full Portion',
          Number(body.priceInr),
          Number(body.prepMinutes ?? 30),
          JSON.stringify(body.supportedSlots ?? ['lunch', 'dinner']),
          body.isJainSupported ? 1 : 0,
          defaultImg,
          new Date().toISOString(),
        );
        res.status(201).json({
          dish: db.prepare(`SELECT * FROM dishes WHERE dish_id = ?`).get(dishId),
        });
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : 'Failed to add dish',
        });
      }
    },
  );

  app.patch(
    '/api/chef/orders/:orderId/status',
    requireRole('chef'),
    (req: AuthenticatedRequest, res) => {
      try {
        const { status } = req.body as {
          status: 'accepted' | 'preparing' | 'delivered' | 'rejected';
        };
        const updated = marketplace.updateOrderStatusByChef(
          req.params.orderId,
          req.authUser!.chef_id!,
          status,
        );
        res.json({ order: updated });
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : 'Status update failed',
        });
      }
    },
  );

  app.post(
    '/api/chef/cravings/:cravingId/propose',
    requireRole('chef'),
    (req: AuthenticatedRequest, res) => {
      try {
        const { proposedPriceInr, prepMinutes, chefNote, reject } = req.body as {
          proposedPriceInr: number;
          prepMinutes: number;
          chefNote: string;
          reject?: boolean;
        };
        const proposal = marketplace.submitCravingProposal({
          cravingId: req.params.cravingId,
          chefId: req.authUser!.chef_id!,
          proposedPriceInr: Number(proposedPriceInr ?? 0),
          prepMinutes: Number(prepMinutes ?? 40),
          chefNote: chefNote ?? '',
          reject: Boolean(reject),
        });
        res.status(201).json({ proposal });
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : 'Proposal failed',
        });
      }
    },
  );

  // --- Admin Operations & Financial Control Routes (RBAC: admin only) ---
  app.get('/api/admin/overview', requireRole('admin'), (_req, res) => {
    const customers = db
      .prepare(
        `SELECT user_id, email, full_name, phone, locality, created_at FROM users WHERE role = 'customer' ORDER BY created_at DESC`,
      )
      .all();
    const chefs = marketplace.listChefs(true);
    const dishes = marketplace.listDishes({ includeUnavailable: true });
    const orders = db
      .prepare(
        `SELECT o.*, u.full_name AS customer_name, c.full_name AS chef_name
         FROM orders o
         JOIN users u ON o.customer_id = u.user_id
         JOIN chefs c ON o.chef_id = c.chef_id
         ORDER BY o.created_at DESC`,
      )
      .all();
    const subscriptions = db
      .prepare(
        `SELECT s.*, u.full_name AS customer_name, c.full_name AS chef_name
         FROM subscriptions s
         JOIN users u ON s.customer_id = u.user_id
         JOIN chefs c ON s.chef_id = c.chef_id
         ORDER BY s.created_at DESC`,
      )
      .all();
    const cravings = marketplace.listCravingsWithProposals();
    const groups = marketplace.listGroupOrdersWithMetrics();
    const festivalBoxes = marketplace.listFestivalBoxes();
    const payouts = db
      .prepare(
        `SELECT p.*, c.full_name AS chef_name FROM chef_payouts p JOIN chefs c ON p.chef_id = c.chef_id ORDER BY p.created_at DESC`,
      )
      .all();
    const finance = marketplace.getFinancialSummary();
    const auditEvents = db
      .prepare(`SELECT * FROM ml_audit_events ORDER BY created_at DESC LIMIT 50`)
      .all();

    res.json({
      customers,
      chefs,
      dishes,
      orders,
      subscriptions,
      cravings,
      groups,
      festivalBoxes,
      payouts,
      finance,
      auditEvents,
    });
  });

  app.post(
    '/api/admin/chefs/:chefId/verify',
    requireRole('admin'),
    (req, res) => {
      const { status, notes } = req.body as {
        status: 'verified' | 'rejected';
        notes?: string;
      };
      if (status !== 'verified' && status !== 'rejected') {
        res.status(400).json({ error: 'status must be verified or rejected.' });
        return;
      }
      db.prepare(
        `UPDATE chefs SET verification_status = ?, verification_notes = ?, is_active = ? WHERE chef_id = ?`,
      ).run(
        status,
        notes ?? `Admin decision: ${status}`,
        status === 'verified' ? 1 : 0,
        req.params.chefId,
      );
      res.json({
        chef: marketplace
          .listChefs(true)
          .find((c) => (c as Record<string, unknown>).chef_id === req.params.chefId),
      });
    },
  );

  app.patch(
    '/api/admin/dishes/:dishId/availability',
    requireRole('admin'),
    (req, res) => {
      const { isAvailable } = req.body as { isAvailable?: boolean };
      if (typeof isAvailable !== 'boolean') {
        res.status(400).json({ error: 'isAvailable boolean is required.' });
        return;
      }
      const existing = db
        .prepare(`SELECT dish_id FROM dishes WHERE dish_id = ?`)
        .get(req.params.dishId);
      if (!existing) {
        res.status(404).json({ error: 'Dish not found.' });
        return;
      }
      db.prepare(`UPDATE dishes SET is_available = ? WHERE dish_id = ?`).run(
        isAvailable ? 1 : 0,
        req.params.dishId,
      );
      res.json({
        dish: marketplace
          .listDishes({ includeUnavailable: true })
          .find((d) => d.dish_id === req.params.dishId),
      });
    },
  );

  app.put(
    '/api/admin/finance/config',
    requireRole('admin'),
    (req, res) => {
      const { category, commissionRate, packagingFeeInr, deliveryCostInr } =
        req.body as {
          category: string;
          commissionRate: number;
          packagingFeeInr?: number;
          deliveryCostInr?: number;
        };
      if (
        !category ||
        typeof commissionRate !== 'number' ||
        commissionRate < 0.05 ||
        commissionRate > 0.4
      ) {
        res.status(400).json({
          error: 'Valid category and commissionRate between 0.05 and 0.40 required.',
        });
        return;
      }
      db.prepare(
        `UPDATE finance_config
         SET commission_rate = ?,
             packaging_fee_inr = COALESCE(?, packaging_fee_inr),
             delivery_cost_inr = COALESCE(?, delivery_cost_inr),
             updated_at = ?
         WHERE category = ?`,
      ).run(
        commissionRate,
        packagingFeeInr ?? null,
        deliveryCostInr ?? null,
        new Date().toISOString(),
        category,
      );
      res.json({ finance: marketplace.getFinancialSummary() });
    },
  );

  app.post(
    '/api/admin/orders/:orderId/refund',
    requireRole('admin'),
    (req, res) => {
      const order = db
        .prepare(`SELECT * FROM orders WHERE order_id = ?`)
        .get(req.params.orderId) as
        | { order_id: string; gross_amount_inr: number; payment_status: string }
        | undefined;
      if (!order) {
        res.status(404).json({ error: 'Order not found.' });
        return;
      }
      if (order.payment_status !== 'paid') {
        res.status(400).json({ error: 'Only paid orders can be refunded.' });
        return;
      }
      db.prepare(
        `UPDATE orders SET payment_status = 'refunded', order_status = 'cancelled', refund_inr = gross_amount_inr WHERE order_id = ?`,
      ).run(order.order_id);
      res.json({
        order: db
          .prepare(`SELECT * FROM orders WHERE order_id = ?`)
          .get(order.order_id),
      });
    },
  );

  app.post(
    '/api/admin/payouts/settle',
    requireRole('admin'),
    (req, res) => {
      const { chefId } = req.body as { chefId: string };
      const earningsRow = db
        .prepare(
          `SELECT COALESCE(SUM(chef_payout_inr), 0) AS total_earned, COUNT(*) AS cnt
           FROM orders WHERE chef_id = ? AND payment_status = 'paid'`,
        )
        .get(chefId) as { total_earned: number; cnt: number };
      const alreadySettledRow = db
        .prepare(
          `SELECT COALESCE(SUM(amount_inr), 0) AS settled FROM chef_payouts WHERE chef_id = ? AND status = 'settled'`,
        )
        .get(chefId) as { settled: number };
      const payable = Number(
        Math.max(0, earningsRow.total_earned - alreadySettledRow.settled).toFixed(2),
      );
      if (payable <= 0) {
        res.status(400).json({ error: 'No pending chef payout balance to settle.' });
        return;
      }
      const payoutId = `PAY-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
      const now = new Date().toISOString();
      db.prepare(
        `INSERT INTO chef_payouts (payout_id, chef_id, amount_inr, orders_covered_count, status, settled_at, created_at)
         VALUES (?, ?, ?, ?, 'settled', ?, ?)`,
      ).run(payoutId, chefId, payable, earningsRow.cnt, now, now);
      res.status(201).json({
        payout: db
          .prepare(`SELECT * FROM chef_payouts WHERE payout_id = ?`)
          .get(payoutId),
      });
    },
  );

  return marketplace;
}
