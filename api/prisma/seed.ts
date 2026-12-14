// Fake data for LOCAL development only. Run with: npm run db:seed
import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import argon2 from 'argon2';
import { PrismaClient } from '../src/generated/prisma/client.js';

const url = process.env.DATABASE_URL ?? '';

// Safety net: never fill the production database (Neon) with fake users.
if (!url.includes('@localhost') && !url.includes('@127.0.0.1')) {
  throw new Error('Seed refused: DATABASE_URL is not a local database.');
}

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: url }),
});

// Same password for every fake user, so you can log in while testing.
const DEV_PASSWORD = 'password123';

async function main() {
  const password_hash = await argon2.hash(DEV_PASSWORD);

  // upsert = "create it if missing, otherwise leave it".
  // This makes the seed safe to run many times (idempotent).
  const superAdmin = await prisma.user.upsert({
    where: { phone: '01000000000' },
    update: {},
    create: {
      name: 'Super Admin',
      phone: '01000000000',
      password_hash,
      is_super_admin: true,
    },
  });

  const owner = await prisma.user.upsert({
    where: { phone: '01000000001' },
    update: {},
    create: { name: 'الحاج محمود', phone: '01000000001', password_hash },
  });

  const staff = await prisma.user.upsert({
    where: { phone: '01000000002' },
    update: {},
    create: { name: 'أحمد', phone: '01000000002', password_hash },
  });

  const otherOwner = await prisma.user.upsert({
    where: { phone: '01000000003' },
    update: {},
    create: { name: 'الحاج سيد', phone: '01000000003', password_hash },
  });

  // Store 1: the main store we test with. Money is in piasters.
  const mahmoud = await prisma.store.upsert({
    where: { slug: 'haj-mahmoud' },
    update: {},
    create: {
      name: 'سوبر ماركت الحاج محمود',
      slug: 'haj-mahmoud',
      phone: '01000000001',
      address: 'شارع الجامع، القرية',
      delivery_fee: 1000, // 10.00 EGP
      free_delivery_min: 20000, // 200.00 EGP
      is_active: true,
    },
  });

  // Store 2: a second tenant, used to check that store 1 never sees its data.
  const sayed = await prisma.store.upsert({
    where: { slug: 'haj-sayed' },
    update: {},
    create: {
      name: 'ماركت الحاج سيد',
      slug: 'haj-sayed',
      phone: '01000000003',
      address: 'الشارع الرئيسي، القرية',
      delivery_fee: 500,
      is_active: true,
    },
  });

  // Store 3: Haj Mahmoud's second branch, so he has two stores
  // (tests the store-selection step of login).
  const mahmoudBranch = await prisma.store.upsert({
    where: { slug: 'haj-mahmoud-station' },
    update: {},
    create: {
      name: 'سوبر ماركت الحاج محمود - فرع المحطة',
      slug: 'haj-mahmoud-station',
      phone: '01000000001',
      address: 'شارع المحطة، القرية',
      delivery_fee: 1000,
      is_active: true,
    },
  });

  // A user with no store at all (e.g. an employee who was removed).
  await prisma.user.upsert({
    where: { phone: '01000000004' },
    update: {},
    create: { name: 'يوسف', phone: '01000000004', password_hash },
  });

  const memberships = [
    { user_id: owner.id, store_id: mahmoud.id, role: 'OWNER' as const },
    { user_id: owner.id, store_id: mahmoudBranch.id, role: 'OWNER' as const },
    { user_id: staff.id, store_id: mahmoud.id, role: 'STAFF' as const },
    { user_id: otherOwner.id, store_id: sayed.id, role: 'OWNER' as const },
  ];
  for (const m of memberships) {
    await prisma.storeMember.upsert({
      where: { user_id_store_id: { user_id: m.user_id, store_id: m.store_id } },
      update: {},
      create: m,
    });
  }

  // Categories and products have no unique natural key to upsert on,
  // so only create them the first time (when the store has no categories yet).
  if (
    (await prisma.category.count({ where: { store_id: mahmoud.id } })) === 0
  ) {
    const drinks = await prisma.category.create({
      data: { store_id: mahmoud.id, name: 'مشروبات', sort_order: 1 },
    });
    const dairy = await prisma.category.create({
      data: { store_id: mahmoud.id, name: 'ألبان', sort_order: 2 },
    });
    const grocery = await prisma.category.create({
      data: { store_id: mahmoud.id, name: 'بقالة', sort_order: 3 },
    });

    await prisma.product.createMany({
      data: [
        {
          store_id: mahmoud.id,
          category_id: drinks.id,
          name: 'بيبسي',
          price: 1500,
          unit: 'كانز 330 مل',
          unit_type: 'PIECE',
        },
        {
          store_id: mahmoud.id,
          category_id: drinks.id,
          name: 'مياه معدنية',
          price: 700,
          unit: 'زجاجة 1.5 لتر',
          unit_type: 'PIECE',
        },
        {
          store_id: mahmoud.id,
          category_id: dairy.id,
          name: 'لبن',
          price: 3800,
          unit: 'كرتونة 1 لتر',
          unit_type: 'PIECE',
        },
        // is_available: false = temporarily out of stock
        {
          store_id: mahmoud.id,
          category_id: dairy.id,
          name: 'جبنة بيضاء',
          price: 9000,
          unit: 'كيلو',
          // Sold loose by weight: order quantity is in grams
          unit_type: 'GRAM',
          is_available: false,
        },
        {
          store_id: mahmoud.id,
          category_id: grocery.id,
          name: 'رز',
          price: 3500,
          unit: 'كيلو',
          unit_type: 'GRAM',
        },
        {
          store_id: mahmoud.id,
          category_id: grocery.id,
          name: 'بيض',
          price: 18000,
          unit: 'كرتونة 30',
          unit_type: 'PIECE',
        },
        // A product with no category
        {
          store_id: mahmoud.id,
          name: 'كيس بلاستيك',
          price: 100,
          unit: 'قطعة',
          unit_type: 'PIECE',
        },
      ],
    });
  }

  if ((await prisma.category.count({ where: { store_id: sayed.id } })) === 0) {
    const sayedDrinks = await prisma.category.create({
      data: { store_id: sayed.id, name: 'مشروبات', sort_order: 1 },
    });
    await prisma.product.create({
      data: {
        store_id: sayed.id,
        category_id: sayedDrinks.id,
        name: 'كوكاكولا',
        price: 1500,
        unit: 'كانز 330 مل',
        unit_type: 'PIECE',
      },
    });
  }

  console.log('Seed done.', {
    superAdmin: superAdmin.phone,
    password: DEV_PASSWORD,
  });
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
