import 'dotenv/config';
import { DataSource } from 'typeorm';
import * as bcrypt from 'bcryptjs';
import { User } from '../users/entities/user.entity';
import { Category } from '../menu/entities/category.entity';
import { MenuItem } from '../menu/entities/menu-item.entity';
import { MenuItemIngredient } from '../menu/entities/menu-item-ingredient.entity';
import { Supplier } from '../suppliers/entities/supplier.entity';
import { InventoryItem } from '../inventory/entities/inventory-item.entity';
import { Purchase } from '../purchases/entities/purchase.entity';
import { PurchaseItem } from '../purchases/entities/purchase-item.entity';
import { Expense } from '../expenses/entities/expense.entity';
import { Promotion } from '../promotions/entities/promotion.entity';
import { RiderProfile } from '../riders/entities/rider-profile.entity';
import { Order } from '../orders/entities/order.entity';
import { OrderItem } from '../orders/entities/order-item.entity';
import { Review } from '../reviews/entities/review.entity';
import { ChatMessage } from '../chatbot/entities/chat-message.entity';
import {
  DeliveryStatus,
  DiscountType,
  OrderSource,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  PurchaseStatus,
  SentimentLabel,
  UserRole,
} from '../common/enums';

async function seed() {
  const databaseUrl = process.env.DATABASE_URL?.trim();
  const dbSsl = process.env.DB_SSL === 'true';

  const dataSource = new DataSource({
    type: 'postgres',
    ...(databaseUrl
      ? {
          url: databaseUrl,
          ssl:
            dbSsl || databaseUrl.includes('sslmode=require')
              ? { rejectUnauthorized: false }
              : false,
        }
      : {
          host: process.env.DB_HOST || 'localhost',
          port: parseInt(process.env.DB_PORT || '5432', 10),
          username: process.env.DB_USERNAME || 'postgres',
          password: process.env.DB_PASSWORD || 'postgres',
          database: process.env.DB_NAME || 'servestack',
          ssl: dbSsl ? { rejectUnauthorized: false } : false,
        }),
    entities: [
      User,
      Category,
      MenuItem,
      MenuItemIngredient,
      Supplier,
      InventoryItem,
      Purchase,
      PurchaseItem,
      Expense,
      Promotion,
      RiderProfile,
      Order,
      OrderItem,
      Review,
      ChatMessage,
    ],
    synchronize: true,
  });

  await dataSource.initialize();
  console.log('Connected to PostgreSQL. Starting ServeStack seed...');

  const userRepo = dataSource.getRepository(User);
  const riderRepo = dataSource.getRepository(RiderProfile);
  const categoryRepo = dataSource.getRepository(Category);
  const supplierRepo = dataSource.getRepository(Supplier);
  const inventoryRepo = dataSource.getRepository(InventoryItem);
  const menuItemRepo = dataSource.getRepository(MenuItem);
  const ingredientRepo = dataSource.getRepository(MenuItemIngredient);
  const promoRepo = dataSource.getRepository(Promotion);
  const orderRepo = dataSource.getRepository(Order);
  const orderItemRepo = dataSource.getRepository(OrderItem);
  const expenseRepo = dataSource.getRepository(Expense);
  const purchaseRepo = dataSource.getRepository(Purchase);
  const purchaseItemRepo = dataSource.getRepository(PurchaseItem);
  const reviewRepo = dataSource.getRepository(Review);

  // 1. Seed Users (idempotent)
  const ensureUser = async (
    name: string,
    email: string,
    password: string,
    role: UserRole,
    phone: string,
  ) => {
    let u = await userRepo.findOne({ where: { email } });
    if (!u) {
      u = await userRepo.save(
        userRepo.create({
          name,
          email,
          passwordHash: await bcrypt.hash(password, 10),
          role,
          phone,
          address: 'Satellite Town, Rawalpindi',
          isActive: true,
        }),
      );
    }
    return u;
  };

  const admin = await ensureUser(
    'Hammad Mehmood',
    'admin@servestack.pk',
    'Admin123!',
    UserRole.ADMIN,
    '+92-300-1110001',
  );
  const staff = await ensureUser(
    'Muhammad Abdullah Khan',
    'staff@servestack.pk',
    'Staff123!',
    UserRole.STAFF,
    '+92-300-1110002',
  );
  const riderUser = await ensureUser(
    'Muhammad Zunoorain Haider',
    'rider@servestack.pk',
    'Rider123!',
    UserRole.RIDER,
    '+92-300-1110003',
  );
  const customer = await ensureUser(
    'Ali Raza',
    'customer@servestack.pk',
    'Customer123!',
    UserRole.CUSTOMER,
    '+92-312-9876543',
  );

  // 2. Seed Rider Profile
  let riderProfile = await riderRepo.findOne({ where: { userId: riderUser.id } });
  if (!riderProfile) {
    riderProfile = await riderRepo.save(
      riderRepo.create({
        userId: riderUser.id,
        vehicleType: 'Motorcycle',
        vehicleNumber: 'RWP-2026',
        isAvailable: true,
        currentLat: 33.6375,
        currentLng: 73.0731,
        totalDeliveries: 14,
      }),
    );
  }

  // 3. Seed Categories
  const categoryNames = [
    { name: 'Burgers', description: 'Grilled beef and crispy chicken burgers' },
    { name: 'Pizzas', description: 'Oven-baked cheesy pizzas' },
    { name: 'Sides', description: 'Golden fries and crispy snacks' },
    { name: 'Drinks', description: 'Chilled soft drinks and beverages' },
    { name: 'Specials', description: 'ServeStack signature combos and specials' },
  ];
  const catMap = new Map<string, Category>();
  for (const c of categoryNames) {
    let cat = await categoryRepo.findOne({ where: { name: c.name } });
    if (!cat) cat = await categoryRepo.save(categoryRepo.create(c));
    catMap.set(c.name, cat);
  }

  // 4. Seed Suppliers (from Figma mockups)
  const supplierData = [
    { name: 'Karachi Foods', phone: '+92-300-5550101', email: 'sales@karachifoods.pk', address: 'I-9 Industrial Area, Islamabad' },
    { name: 'Fresh Farms', phone: '+92-300-5550102', email: 'orders@freshfarms.pk', address: 'Sabzi Mandi, Islamabad' },
    { name: 'United Dairy', phone: '+92-300-5550103', email: 'supply@uniteddairy.pk', address: 'Chaklala Scheme 3, Rawalpindi' },
    { name: 'Punjab Traders', phone: '+92-300-5550104', email: 'dispatch@punjabtraders.pk', address: 'Raja Bazaar, Rawalpindi' },
  ];
  const supMap = new Map<string, Supplier>();
  for (const s of supplierData) {
    let sup = await supplierRepo.findOne({ where: { name: s.name } });
    if (!sup) sup = await supplierRepo.save(supplierRepo.create(s));
    supMap.set(s.name, sup);
  }

  // 5. Seed Inventory Items (including < 5 low-stock examples)
  const invData = [
    { name: 'Chicken Breast', category: 'Meat', quantityOnHand: 2, unit: 'kg', reorderLevel: 5, autoReorderQty: 15, unitCost: 680, supplier: 'Karachi Foods' },
    { name: 'Mozzarella Cheese', category: 'Dairy', quantityOnHand: 1, unit: 'kg', reorderLevel: 5, autoReorderQty: 10, unitCost: 1450, supplier: 'United Dairy' },
    { name: 'Tomatoes', category: 'Vegetables', quantityOnHand: 5, unit: 'kg', reorderLevel: 5, autoReorderQty: 15, unitCost: 160, supplier: 'Fresh Farms' },
    { name: 'Onions', category: 'Vegetables', quantityOnHand: 6, unit: 'kg', reorderLevel: 5, autoReorderQty: 15, unitCost: 140, supplier: 'Fresh Farms' },
    { name: 'Lettuce', category: 'Vegetables', quantityOnHand: 3, unit: 'kg', reorderLevel: 5, autoReorderQty: 10, unitCost: 220, supplier: 'Fresh Farms' },
    { name: 'Buns', category: 'Bakery', quantityOnHand: 20, unit: 'pcs', reorderLevel: 5, autoReorderQty: 50, unitCost: 45, supplier: 'Punjab Traders' },
    { name: 'French Fries (Frozen)', category: 'Frozen', quantityOnHand: 10, unit: 'kg', reorderLevel: 5, autoReorderQty: 20, unitCost: 390, supplier: 'Karachi Foods' },
    { name: 'Coke (500ml)', category: 'Beverages', quantityOnHand: 15, unit: 'pcs', reorderLevel: 5, autoReorderQty: 48, unitCost: 110, supplier: 'Punjab Traders' },
  ];
  const invMap = new Map<string, InventoryItem>();
  for (const inv of invData) {
    let row = await inventoryRepo.findOne({ where: { name: inv.name } });
    if (!row) {
      row = await inventoryRepo.save(
        inventoryRepo.create({
          name: inv.name,
          category: inv.category,
          quantityOnHand: inv.quantityOnHand,
          unit: inv.unit,
          reorderLevel: inv.reorderLevel,
          autoReorderQty: inv.autoReorderQty,
          unitCost: inv.unitCost,
          preferredSupplierId: supMap.get(inv.supplier)?.id ?? null,
          autoReorderEnabled: true,
        }),
      );
    }
    invMap.set(inv.name, row);
  }

  // 6. Seed Menu Items (matching Figma mockups)
  const menuData = [
    { name: 'Classic Burger', category: 'Burgers', price: 490, isFeatured: true, description: 'Juicy beef patty with fresh lettuce, tomato and special sauce.' },
    { name: 'Cheese Burger', category: 'Burgers', price: 550, isFeatured: true, description: 'Juicy beef patty with melted cheese, fresh lettuce and tomato.' },
    { name: 'Chicken Burger', category: 'Burgers', price: 470, isFeatured: true, description: 'Crispy chicken fillet with lettuce, mayonnaise and special sauce.' },
    { name: 'Zinger Burger', category: 'Burgers', price: 590, isFeatured: true, description: 'Extra crispy spicy zinger fillet with cheese and signature sauce.' },
    { name: 'French Fries', category: 'Sides', price: 250, isFeatured: false, description: 'Crispy golden fries, perfectly salted.' },
    { name: 'Loaded Fries', category: 'Sides', price: 420, isFeatured: false, description: 'Golden fries topped with melted cheese, chicken chunks, and jalapenos.' },
    { name: 'Chicken Strips', category: 'Sides', price: 350, isFeatured: false, description: 'Tender crispy fried chicken strips served with garlic dip.' },
    { name: 'Coke (500ml)', category: 'Drinks', price: 180, isFeatured: false, description: 'Chilled Coca-Cola (500ml).' },
    { name: 'Pizza (Medium)', category: 'Pizzas', price: 850, isFeatured: true, description: 'Fresh hand-tossed pizza topped with mozzarella cheese and grilled chicken.' },
  ];
  const menuMap = new Map<string, MenuItem>();
  for (const m of menuData) {
    let row = await menuItemRepo.findOne({ where: { name: m.name } });
    if (!row) {
      row = await menuItemRepo.save(
        menuItemRepo.create({
          name: m.name,
          categoryId: catMap.get(m.category)!.id,
          price: m.price,
          description: m.description,
          isAvailable: true,
          isFeatured: m.isFeatured,
        }),
      );
    }
    menuMap.set(m.name, row);
  }

  // Link basic recipes
  const existingRecipes = await ingredientRepo.count();
  if (existingRecipes === 0) {
    const recipes = [
      { menu: 'Classic Burger', inv: 'Buns', qty: 1 },
      { menu: 'Classic Burger', inv: 'Lettuce', qty: 0.05 },
      { menu: 'Chicken Burger', inv: 'Chicken Breast', qty: 0.15 },
      { menu: 'Chicken Burger', inv: 'Buns', qty: 1 },
      { menu: 'Pizza (Medium)', inv: 'Mozzarella Cheese', qty: 0.2 },
      { menu: 'French Fries', inv: 'French Fries (Frozen)', qty: 0.25 },
      { menu: 'Coke (500ml)', inv: 'Coke (500ml)', qty: 1 },
    ];
    for (const r of recipes) {
      await ingredientRepo.save(
        ingredientRepo.create({
          menuItemId: menuMap.get(r.menu)!.id,
          inventoryItemId: invMap.get(r.inv)!.id,
          quantityRequired: r.qty,
        }),
      );
    }
  }

  // 7. Seed Promotions
  if ((await promoRepo.count()) === 0) {
    const now = new Date();
    const nextYear = new Date(now.getFullYear() + 1, now.getMonth(), now.getDate());
    await promoRepo.save([
      promoRepo.create({
        title: 'Get 20% Off on All Pizzas',
        code: 'PIZZA20',
        description: 'Because every slice makes life better!',
        discountType: DiscountType.PERCENTAGE,
        discountValue: 20,
        minOrderAmount: 500,
        startsAt: now,
        endsAt: nextYear,
        isActive: true,
      }),
      promoRepo.create({
        title: 'Flat PKR 150 Off',
        code: 'SAVE150',
        description: 'Save PKR 150 on orders above PKR 1,000',
        discountType: DiscountType.FIXED,
        discountValue: 150,
        minOrderAmount: 1000,
        startsAt: now,
        endsAt: nextYear,
        isActive: true,
      }),
    ]);
  }

  // 8. Seed Sample Orders, Purchases, Expenses & Reviews
  if ((await orderRepo.count()) === 0) {
    const classicBurger = menuMap.get('Classic Burger')!;
    const cheeseBurger = menuMap.get('Cheese Burger')!;
    const fries = menuMap.get('French Fries')!;
    const coke = menuMap.get('Coke (500ml)')!;
    const pizza = menuMap.get('Pizza (Medium)')!;

    const seedOrders = [
      {
        orderNumber: 'ORD-1001',
        status: OrderStatus.COMPLETED,
        source: OrderSource.POS,
        paymentMethod: PaymentMethod.CASH,
        paymentStatus: PaymentStatus.PAID,
        deliveryStatus: DeliveryStatus.DELIVERED,
        createdById: staff.id,
        customerId: customer.id,
        customerName: customer.name,
        items: [
          { item: classicBurger, qty: 2 },
          { item: fries, qty: 1 },
          { item: coke, qty: 2 },
        ],
      },
      {
        orderNumber: 'ORD-1002',
        status: OrderStatus.PREPARING,
        source: OrderSource.ONLINE,
        paymentMethod: PaymentMethod.STRIPE,
        paymentStatus: PaymentStatus.PAID,
        deliveryStatus: DeliveryStatus.ASSIGNED,
        createdById: null,
        customerId: customer.id,
        customerName: customer.name,
        riderId: riderProfile.id,
        deliveryAddress: 'House 12, Street 4, Satellite Town, Rawalpindi',
        deliveryLat: 33.6401,
        deliveryLng: 73.0761,
        items: [
          { item: pizza, qty: 1 },
          { item: cheeseBurger, qty: 1 },
          { item: coke, qty: 2 },
        ],
      },
      {
        orderNumber: 'ORD-1003',
        status: OrderStatus.PENDING,
        source: OrderSource.ONLINE,
        paymentMethod: PaymentMethod.CASH,
        paymentStatus: PaymentStatus.PENDING,
        deliveryStatus: DeliveryStatus.UNASSIGNED,
        createdById: null,
        customerId: customer.id,
        customerName: 'Bilal Ahmed',
        deliveryAddress: 'Block B, Commercial Market, Rawalpindi',
        deliveryLat: 33.6335,
        deliveryLng: 73.0682,
        items: [
          { item: classicBurger, qty: 1 },
          { item: fries, qty: 2 },
        ],
      },
    ];

    for (const oData of seedOrders) {
      const subtotal = oData.items.reduce(
        (sum, l) => sum + Number(l.item.price) * l.qty,
        0,
      );
      const savedOrder = await orderRepo.save(
        orderRepo.create({
          orderNumber: oData.orderNumber,
          status: oData.status,
          source: oData.source,
          paymentMethod: oData.paymentMethod,
          paymentStatus: oData.paymentStatus,
          deliveryStatus: oData.deliveryStatus,
          createdById: oData.createdById,
          customerId: oData.customerId,
          customerName: oData.customerName,
          riderId: (oData as any).riderId ?? null,
          deliveryAddress: (oData as any).deliveryAddress ?? null,
          deliveryLat: (oData as any).deliveryLat ?? null,
          deliveryLng: (oData as any).deliveryLng ?? null,
          subtotal,
          discount: 0,
          tax: 0,
          total: subtotal,
        }),
      );

      for (const l of oData.items) {
        await orderItemRepo.save(
          orderItemRepo.create({
            orderId: savedOrder.id,
            menuItemId: l.item.id,
            quantity: l.qty,
            unitPrice: Number(l.item.price),
            lineTotal: Number(l.item.price) * l.qty,
          }),
        );
      }
    }
  }

  if ((await expenseRepo.count()) === 0) {
    await expenseRepo.save([
      expenseRepo.create({
        createdById: admin.id,
        category: 'Utilities',
        amount: 2400,
        description: 'Gas cylinder refill for kitchen grill',
      }),
      expenseRepo.create({
        createdById: admin.id,
        category: 'Packaging',
        amount: 1800,
        description: 'Burger boxes, pizza cartons, and paper bags',
      }),
    ]);
  }

  if ((await purchaseRepo.count()) === 0) {
    const chicken = invMap.get('Chicken Breast')!;
    const p = await purchaseRepo.save(
      purchaseRepo.create({
        supplierId: supMap.get('Karachi Foods')!.id,
        createdById: admin.id,
        totalCost: 10200,
        status: PurchaseStatus.AUTO_ORDERED,
        isAutoGenerated: true,
        notes: 'Auto-reorder triggered: Chicken Breast stock (2 kg) fell below threshold (5 kg).',
      }),
    );
    await purchaseItemRepo.save(
      purchaseItemRepo.create({
        purchaseId: p.id,
        inventoryItemId: chicken.id,
        quantity: 15,
        unitCost: 680,
        lineTotal: 10200,
      }),
    );
  }

  if ((await reviewRepo.count()) === 0) {
    await reviewRepo.save([
      reviewRepo.create({
        userId: customer.id,
        reviewerName: customer.name,
        menuItemId: menuMap.get('Classic Burger')!.id,
        rating: 5,
        comment: 'The Classic Burger was super juicy, fresh, and delivered hot!',
        sentimentLabel: SentimentLabel.POSITIVE,
        sentimentScore: 0.96,
        sentimentModel: 'nlptown/bert-base-multilingual-uncased-sentiment',
      }),
      reviewRepo.create({
        userId: customer.id,
        reviewerName: 'Ayesha Khan',
        menuItemId: menuMap.get('Pizza (Medium)')!.id,
        rating: 5,
        comment: 'Amazing cheese pull and delicious crispy crust. Best pizza in Satellite Town!',
        sentimentLabel: SentimentLabel.POSITIVE,
        sentimentScore: 0.94,
        sentimentModel: 'nlptown/bert-base-multilingual-uncased-sentiment',
      }),
      reviewRepo.create({
        userId: customer.id,
        reviewerName: 'Usman Tariq',
        menuItemId: menuMap.get('French Fries')!.id,
        rating: 4,
        comment: 'Crispy golden fries and fast delivery.',
        sentimentLabel: SentimentLabel.POSITIVE,
        sentimentScore: 0.85,
        sentimentModel: 'nlptown/bert-base-multilingual-uncased-sentiment',
      }),
    ]);
  }

  console.log('ServeStack PostgreSQL seed completed successfully!');
  console.log('Demo Accounts:');
  console.log('  Admin:    admin@servestack.pk    / Admin123!');
  console.log('  Staff:    staff@servestack.pk    / Staff123!');
  console.log('  Rider:    rider@servestack.pk    / Rider123!');
  console.log('  Customer: customer@servestack.pk / Customer123!');

  await dataSource.destroy();
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
