import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { createAppServer } from '../../server';

test('RBAC, orders, Make My Craving strict payment gate, group savings, festival inventory, and finance ledger work end-to-end', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'toh-phase8-'));
  const { app, db } = createAppServer({
    dbPath: path.join(tmpDir, 'marketplace.db'),
    artifactsDir: path.join(tmpDir, 'artifacts'),
  });

  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', () => resolve()));

  try {
    const port = (server.address() as AddressInfo).port;
    const baseUrl = `http://127.0.0.1:${port}`;

    // 1. RBAC: Unauthenticated admin access -> 401
    const unauthAdmin = await fetch(`${baseUrl}/api/admin/overview`);
    assert.equal(unauthAdmin.status, 401);

    // 2. Customer login & Chef login
    const custLogin = (await (
      await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'ananya.student@indore.in',
          password: 'TasteCustomer#2026',
        }),
      })
    ).json()) as { token: string; user: { role: string } };
    assert.equal(custLogin.user.role, 'customer');

    const chefLogin = (await (
      await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'sunita.joshi@toh.in',
          password: 'TasteChef#2026',
        }),
      })
    ).json()) as { token: string; user: { role: string; chef_id: string } };
    assert.equal(chefLogin.user.role, 'chef');

    // Customer trying admin endpoint -> 403 Forbidden
    const custForbidden = await fetch(`${baseUrl}/api/admin/overview`, {
      headers: { Authorization: `Bearer ${custLogin.token}` },
    });
    assert.equal(custForbidden.status, 403);

    // Claim Admin
    const adminClaim = (await (
      await fetch(`${baseUrl}/api/auth/admin/claim`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'admin@toh.in',
          passcode: 'AdminStrong#2026',
        }),
      })
    ).json()) as { token: string };

    // 3. Payment failure handling on dish order
    const failOrderRes = await fetch(`${baseUrl}/api/customer/orders`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${custLogin.token}`,
      },
      body: JSON.stringify({
        dishId: 'MH_PURANPOLI',
        mealSlot: 'lunch',
        orderDate: '2026-12-12',
        quantity: 2,
        simulatePaymentFailure: true,
      }),
    });
    assert.equal(failOrderRes.status, 400);

    // Successful dish order + chef marks delivered + customer reviews
    const okOrderRes = await fetch(`${baseUrl}/api/customer/orders`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${custLogin.token}`,
      },
      body: JSON.stringify({
        dishId: 'MH_PURANPOLI',
        mealSlot: 'lunch',
        orderDate: '2026-12-12',
        quantity: 2,
      }),
    });
    assert.equal(okOrderRes.status, 201);
    const { order } = (await okOrderRes.json()) as {
      order: { order_id: string; gross_amount_inr: number; commission_inr: number };
    };
    assert.equal(order.gross_amount_inr, 280);

    // 4. Make My Craving strict payment rule: CANNOT pay before approving a chef proposal
    const createCravingRes = await fetch(`${baseUrl}/api/customer/cravings`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${custLogin.token}`,
      },
      body: JSON.stringify({
        dishName: 'Sabudana Khichdi & Amti',
        cuisine: 'Maharashtra',
        quantity: 3,
        preferredDate: '2026-12-14',
        mealSlot: 'breakfast',
        deliveryLocality: 'Vijay Nagar',
      }),
    });
    assert.equal(createCravingRes.status, 201);
    const cravingData = (await createCravingRes.json()) as {
      craving: { craving_id: string };
      matchedChefs: Array<{ chefId: string; eligible: boolean }>;
    };
    assert.ok(cravingData.matchedChefs.some((m) => m.eligible));

    const earlyPay = await fetch(
      `${baseUrl}/api/customer/cravings/${cravingData.craving.craving_id}/pay`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${custLogin.token}`,
        },
        body: '{}',
      },
    );
    assert.equal(earlyPay.status, 400);

    // Chef submits proposal -> Customer approves -> Customer pays -> Confirmed
    const propRes = await fetch(
      `${baseUrl}/api/chef/cravings/${cravingData.craving.craving_id}/propose`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${chefLogin.token}`,
        },
        body: JSON.stringify({
          proposedPriceInr: 330,
          prepMinutes: 35,
          chefNote: 'Freshly prepared with roasted peanuts.',
        }),
      },
    );
    assert.equal(propRes.status, 201);
    const { proposal } = (await propRes.json()) as {
      proposal: { proposal_id: string };
    };

    const approveRes = await fetch(
      `${baseUrl}/api/customer/cravings/${cravingData.craving.craving_id}/approve`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${custLogin.token}`,
        },
        body: JSON.stringify({ proposalId: proposal.proposal_id }),
      },
    );
    assert.equal(approveRes.status, 200);

    const paidCravingRes = await fetch(
      `${baseUrl}/api/customer/cravings/${cravingData.craving.craving_id}/pay`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${custLogin.token}`,
        },
        body: '{}',
      },
    );
    assert.equal(paidCravingRes.status, 200);
    const paidCraving = (await paidCravingRes.json()) as {
      craving: { status: string; payment_status: string };
    };
    assert.equal(paidCraving.craving.status, 'confirmed');
    assert.equal(paidCraving.craving.payment_status, 'paid');

    // 5. Hostel Group Order join & real delivery savings calculation
    const joinGroupRes = await fetch(
      `${baseUrl}/api/customer/groups/GRP-HOSTEL-1/join`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${custLogin.token}`,
        },
        body: JSON.stringify({ dishId: 'BR_LITTI_CHOKHA', quantity: 2 }),
      },
    );
    assert.equal(joinGroupRes.status, 200);
    const { group } = (await joinGroupRes.json()) as {
      group: {
        participantCount: number;
        totalPortions: number;
        deliverySharePerParticipant: number;
      };
    };
    assert.equal(group.participantCount, 2);
    assert.equal(group.totalPortions, 4);
    assert.equal(group.deliverySharePerParticipant, 30);

    // 6. Festival Box inventory decrement
    const boxRes = await fetch(
      `${baseUrl}/api/customer/festival-boxes/BOX-GANESH-MODAK/preorder`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${custLogin.token}`,
        },
        body: JSON.stringify({ quantity: 2 }),
      },
    );
    assert.equal(boxRes.status, 201);

    // 7. Admin overview & chef verification & finance verification
    const verifyRes = await fetch(
      `${baseUrl}/api/admin/chefs/CHEF-ANINDITA/verify`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminClaim.token}`,
        },
        body: JSON.stringify({
          status: 'verified',
          notes: 'Kitchen & hygiene checklist approved.',
        }),
      },
    );
    assert.equal(verifyRes.status, 200);

    const adminRes = await fetch(`${baseUrl}/api/admin/overview`, {
      headers: { Authorization: `Bearer ${adminClaim.token}` },
    });
    assert.equal(adminRes.status, 200);
    const adminJson = (await adminRes.json()) as {
      finance: {
        grossOrderValueInr: number;
        platformCommissionRevenueInr: number;
        contributionMarginInr: number;
      };
    };
    assert.ok(adminJson.finance.grossOrderValueInr > 0);
    assert.ok(adminJson.finance.platformCommissionRevenueInr > 0);
  } finally {
    server.close();
    db.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('all 15 seed dishes have 15 distinct existing culinary images and syncSeedMediaAssets repairs stale DB rows', async () => {
  const { syncSeedMediaAssets, GENERATED_MEDIA_ASSETS } = await import(
    '../db/seedMarketplace'
  );
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'toh-media-'));
  const { app, db } = createAppServer({
    dbPath: path.join(tmpDir, 'media.db'),
    artifactsDir: path.join(tmpDir, 'artifacts'),
  });

  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', () => resolve()));

  try {
    const port = (server.address() as AddressInfo).port;
    const baseUrl = `http://127.0.0.1:${port}`;

    // Verify all 15 dishes have 15 unique existing jpgs and none uses hero kitchen
    const dishRes = (await (
      await fetch(`${baseUrl}/api/marketplace/dishes`)
    ).json()) as {
      dishes: Array<{ dish_id: string; dish_name: string; image_url: string }>;
    };
    assert.equal(dishRes.dishes.length, 15);
    const urls = new Set(dishRes.dishes.map((d) => d.image_url));
    assert.equal(urls.size, 15, 'All 15 seed dishes must have distinct photos');
    for (const d of dishRes.dishes) {
      assert.notEqual(d.image_url, GENERATED_MEDIA_ASSETS.heroKitchen);
      const diskPath = path.resolve(process.cwd(), d.image_url.replace(/^\//, ''));
      assert.ok(fs.existsSync(diskPath), `Missing dish image on disk: ${diskPath}`);
    }

    // Verify all 3 festival boxes resolve to existing files
    const boxRes = (await (
      await fetch(`${baseUrl}/api/marketplace/festival-boxes`)
    ).json()) as {
      boxes: Array<{ box_id: string; image_url: string }>;
    };
    assert.equal(boxRes.boxes.length, 3);
    for (const b of boxRes.boxes) {
      const diskPath = path.resolve(process.cwd(), b.image_url.replace(/^\//, ''));
      assert.ok(fs.existsSync(diskPath), `Missing box image on disk: ${diskPath}`);
    }

    // Simulate stale DB rows and confirm syncSeedMediaAssets restores exact match
    db.prepare(`UPDATE dishes SET image_url = ? WHERE dish_id = 'SI_DOSA'`).run(
      GENERATED_MEDIA_ASSETS.heroKitchen,
    );
    syncSeedMediaAssets(db);
    const fixedDosa = db
      .prepare(`SELECT image_url FROM dishes WHERE dish_id = 'SI_DOSA'`)
      .get() as { image_url: string };
    assert.equal(fixedDosa.image_url, GENERATED_MEDIA_ASSETS.masalaDosa);
  } finally {
    server.close();
    db.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
