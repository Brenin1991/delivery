import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  const hash = await bcrypt.hash('admin123', 10);
  await prisma.user.upsert({
    where: { phone: '5511999999999' },
    create: {
      phone: '5511999999999',
      name: 'Administrador',
      password: hash,
      role: 'admin'
    },
    update: {}
  });

  const catCount = await prisma.category.count();
  if (catCount === 0) {
    await prisma.category.createMany({
      data: [
        { name: 'Pizza', sortOrder: 0 },
        { name: 'Bebida', sortOrder: 1 },
        { name: 'Outro', sortOrder: 2 }
      ]
    });
  }

  const balCount = await prisma.balneario.count();
  if (balCount === 0) {
    await prisma.balneario.createMany({
      data: [
        { name: 'Balneário 1', freight: 5 },
        { name: 'Balneário 2', freight: 7 },
        { name: 'Balneário 3', freight: 10 }
      ]
    });
  }

  const pizzaCount = await prisma.product.count({ where: { category: 'pizza' } });
  if (pizzaCount === 0) {
    await prisma.product.createMany({
      data: [
        { name: 'Pizza Margherita', description: 'Molho, mussarela e manjericão', price: 35, category: 'pizza', maxFlavors: 1 },
        { name: 'Pizza Calabresa', description: 'Molho, mussarela e calabresa', price: 38, category: 'pizza', maxFlavors: 1 },
        { name: 'Pizza Mista', description: 'Até 2 sabores', price: 40, category: 'pizza', maxFlavors: 2 }
      ]
    });
  }
  const bebidaCount = await prisma.product.count({ where: { category: 'bebida' } });
  if (bebidaCount === 0) {
    await prisma.product.createMany({
      data: [
        { name: 'Refrigerante Lata', price: 5, category: 'bebida' },
        { name: 'Suco Natural', price: 8, category: 'bebida' }
      ]
    });
  }

  const combo1 = await prisma.combo.findFirst({ where: { name: 'Combo 01' } });
  if (!combo1) {
    const pizza = await prisma.product.findFirst({ where: { category: 'pizza' } });
    const refri = await prisma.product.findFirst({ where: { name: 'Refrigerante Lata' } });
    if (pizza && refri) {
      const c = await prisma.combo.create({
        data: {
          name: 'Combo 01',
          description: '1 Pizza Média + 1 Refri Lata',
          price: 45,
          items: {
            create: [
              { productId: pizza.id, quantity: 1 },
              { productId: refri.id, quantity: 1 }
            ]
          }
        }
      });
      console.log('Combo criado:', c.name);
    }
  }

  console.log('Seed concluído. Admin: 5511999999999 / admin123');
}

main()
  .then(() => prisma.$disconnect())
  .catch((e) => {
    console.error(e);
    prisma.$disconnect();
    process.exit(1);
  });
