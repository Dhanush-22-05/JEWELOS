import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

export async function seedAuthoritativeSales() {
  console.log('Seeding authoritative sales data for JewelOS ERP...')

  // Find primary company and branch
  const company = await prisma.company.findFirst({
    where: { name: { contains: 'JewelOS Jewellery ERP' } },
  })

  if (!company) {
    console.error('Primary company not found.')
    return
  }

  const branch = await prisma.branch.findFirst({
    where: { companyId: company.id, name: 'Main Branch' },
  })

  if (!branch) {
    console.error('Primary branch not found.')
    return
  }

  const customers = await prisma.customer.findMany({
    where: { companyId: company.id },
  })

  if (customers.length === 0) {
    console.error('No customers found in primary company.')
    return
  }

  // customers.length > 0 is guaranteed by the guard above
  const c1 = customers[0]! // raj kumar
  const c2 = (customers.length > 1 ? customers[1] : customers[0])! // Dhanush S
  const c3 = (customers.length > 2 ? customers[2] : customers[0])! // Jane Doe

  const now = new Date()
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 11, 30, 0)
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, 14, 15, 0)
  const threeDaysAgo = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 3, 16, 45, 0)
  const lastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 15, 12, 0, 0)

  // 1. Customer Advance
  const advNumber = 'ADV-2026-001'
  let advance = await prisma.customerAdvance.findUnique({ where: { advanceNumber: advNumber } })
  if (!advance) {
    advance = await prisma.customerAdvance.create({
      data: {
        advanceNumber: advNumber,
        companyId: company.id,
        branchId: branch.id,
        customerId: c2.id,
        amount: 50000,
        paymentMode: 'BANK_TRANSFER',
        referenceNo: 'NEFT-JWL-99281',
        status: 'FULLY_PAID',
        advanceDate: threeDaysAgo,
        notes: 'Wedding jewellery booking advance',
      },
    })
    console.log('Created customer advance:', advNumber)
  }

  // 2. Invoices Definition
  const invoicesData = [
    {
      invoiceNumber: 'INV-2026-101',
      date: today,
      customer: c1,
      status: 'PAID',
      notes: 'Bridal gold necklace counter sale',
      discountAmount: 2000,
      paidAmount: 185000,
      paymentMode: 'UPI',
      refNo: 'UPI-AXIS-992182',
      items: [
        {
          name: '22K Traditional Gold Choker Necklace',
          itemType: 'JEWELLERY',
          purity: '22K',
          quantity: 1,
          grossWeight: 26.500,
          netWeight: 25.000,
          fineWeight: 22.917,
          unitRate: 6800,
          metalRate: 6800,
          metalValue: 170000,
          makingCharge: 12000,
          discountAmount: 2000,
          taxableAmount: 180000,
          taxRate: 3.0,
          taxAmount: 5400,
          totalAmount: 185400,
          costPrice: 155000, // Verified Cost Basis
        },
      ],
    },
    {
      invoiceNumber: 'INV-2026-102',
      date: today,
      customer: c2,
      status: 'PARTIALLY_PAID',
      notes: 'Diamond solitaire ring with partial payment',
      discountAmount: 1500,
      paidAmount: 60000,
      paymentMode: 'CARD',
      refNo: 'HDFC-POS-8827',
      items: [
        {
          name: '18K Diamond Solitaire Engagement Ring',
          itemType: 'DIAMOND',
          purity: '18K',
          quantity: 1,
          grossWeight: 5.200,
          netWeight: 4.800,
          fineWeight: 3.600,
          unitRate: 5400,
          metalRate: 5400,
          metalValue: 25920,
          diamondValue: 55000,
          makingCharge: 6500,
          discountAmount: 1500,
          taxableAmount: 85920,
          taxRate: 3.0,
          taxAmount: 2578,
          totalAmount: 88498,
          costPrice: 62000, // Verified Cost Basis
        },
      ],
    },
    {
      invoiceNumber: 'INV-2026-103',
      date: yesterday,
      customer: c3,
      status: 'PAID',
      notes: 'Sterling silver dining set and coins',
      discountAmount: 500,
      paidAmount: 28500,
      paymentMode: 'CASH',
      refNo: 'CASH-REC-103',
      items: [
        {
          name: '925 Sterling Silver Antique Pooja Plate',
          itemType: 'SILVER',
          purity: '925',
          quantity: 1,
          grossWeight: 280.000,
          netWeight: 280.000,
          fineWeight: 259.000,
          unitRate: 85,
          metalRate: 85,
          metalValue: 23800,
          makingCharge: 4200,
          discountAmount: 500,
          taxableAmount: 27500,
          taxRate: 3.0,
          taxAmount: 825,
          totalAmount: 28325,
          costPrice: 21000, // Verified Cost Basis
        },
      ],
    },
    {
      invoiceNumber: 'INV-2026-104',
      date: threeDaysAgo,
      customer: c2,
      status: 'PAID',
      notes: 'Platinum wedding bands - Customer advance applied',
      discountAmount: 3000,
      paidAmount: 110000,
      paymentMode: 'BANK_TRANSFER',
      refNo: 'IMPS-SBI-440192',
      items: [
        {
          name: 'Platinum 950 Designer Couple Band',
          itemType: 'PLATINUM',
          purity: '950',
          quantity: 2,
          grossWeight: 14.800,
          netWeight: 14.800,
          fineWeight: 14.060,
          unitRate: 4200,
          metalRate: 4200,
          metalValue: 62160,
          diamondValue: 35000,
          makingCharge: 12000,
          discountAmount: 3000,
          taxableAmount: 106160,
          taxRate: 3.0,
          taxAmount: 3185,
          totalAmount: 109345,
          costPrice: 0, // Uncosted to verify integrity notice
        },
      ],
    },
    {
      invoiceNumber: 'INV-2026-105',
      date: lastMonth,
      customer: c1,
      status: 'PAID',
      notes: 'Previous month gold bangles for trend comparison',
      discountAmount: 1000,
      paidAmount: 95000,
      paymentMode: 'UPI',
      refNo: 'GPAY-HDFC-1092',
      items: [
        {
          name: '22K Daily Wear Gold Bangles',
          itemType: 'JEWELLERY',
          purity: '22K',
          quantity: 2,
          grossWeight: 16.000,
          netWeight: 15.500,
          fineWeight: 14.208,
          unitRate: 6200,
          metalRate: 6200,
          metalValue: 96100,
          makingCharge: 8000,
          discountAmount: 1000,
          taxableAmount: 103100,
          taxRate: 3.0,
          taxAmount: 3093,
          totalAmount: 106193,
          costPrice: 88000,
        },
      ],
    },
    {
      invoiceNumber: 'INV-2026-106',
      date: yesterday,
      customer: c3,
      status: 'CANCELLED',
      notes: 'Customer altered selection before payment - cancelled per policy',
      discountAmount: 0,
      paidAmount: 0,
      paymentMode: 'CASH',
      refNo: null,
      items: [
        {
          name: '22K Gold Filigree Jhumkas (Cancelled)',
          itemType: 'JEWELLERY',
          purity: '22K',
          quantity: 1,
          grossWeight: 8.500,
          netWeight: 8.000,
          fineWeight: 7.333,
          unitRate: 6800,
          metalRate: 6800,
          metalValue: 54400,
          makingCharge: 4500,
          discountAmount: 0,
          taxableAmount: 58900,
          taxRate: 3.0,
          taxAmount: 1767,
          totalAmount: 60667,
          costPrice: 48000,
        },
      ],
    },
  ]

  for (const inv of invoicesData) {
    const existing = await prisma.salesInvoice.findUnique({
      where: { invoiceNumber: inv.invoiceNumber },
    })

    const grandTotal = Math.round(inv.items.reduce((acc, it) => acc + it.totalAmount, 0))
    const totalTax = Math.round(inv.items.reduce((acc, it) => acc + it.taxAmount, 0))
    const totalTaxable = Math.round(inv.items.reduce((acc, it) => acc + it.taxableAmount, 0))
    const totalGross = inv.items.reduce((acc, it) => acc + it.grossWeight, 0)
    const totalNet = inv.items.reduce((acc, it) => acc + it.netWeight, 0)
    const totalFine = inv.items.reduce((acc, it) => acc + it.fineWeight, 0)
    const paid = inv.status === 'CANCELLED' ? 0 : inv.paidAmount
    const balance = Math.max(0, grandTotal - paid)

    if (!existing) {
      const created = await prisma.salesInvoice.create({
        data: {
          invoiceNumber: inv.invoiceNumber,
          companyId: company.id,
          branchId: branch.id,
          customerId: inv.customer.id,
          invoiceDate: inv.date,
          status: inv.status,
          notes: inv.notes,
          totalGrossWeight: totalGross,
          totalNetWeight: totalNet,
          totalFineWeight: totalFine,
          subtotalAmount: totalTaxable + inv.discountAmount,
          discountAmount: inv.discountAmount,
          taxableAmount: totalTaxable,
          cgstAmount: totalTax / 2,
          sgstAmount: totalTax / 2,
          igstAmount: 0,
          totalTaxAmount: totalTax,
          grandTotal,
          paidAmount: paid,
          balanceAmount: balance,
          items: {
            create: inv.items.map(it => ({
              name: it.name,
              itemType: it.itemType,
              purity: it.purity,
              quantity: it.quantity,
              unit: 'PIECE',
              grossWeight: it.grossWeight,
              netWeight: it.netWeight,
              fineWeight: it.fineWeight,
              stoneWeight: it.grossWeight - it.netWeight,
              unitRate: it.unitRate,
              metalRate: it.metalRate,
              metalValue: it.metalValue,
              makingCharge: it.makingCharge,
              diamondValue: (it as any).diamondValue || 0,
              discountAmount: it.discountAmount,
              taxableAmount: it.taxableAmount,
              taxRate: it.taxRate,
              taxAmount: it.taxAmount,
              totalAmount: it.totalAmount,
            })),
          },
        },
      })

      // Add payment if paid > 0
      if (paid > 0) {
        await prisma.salesPayment.create({
          data: {
            paymentNumber: `PAY-${inv.invoiceNumber}`,
            companyId: company.id,
            branchId: branch.id,
            customerId: inv.customer.id,
            salesInvoiceId: created.id,
            amount: paid,
            paymentMode: inv.paymentMode,
            referenceNo: inv.refNo,
            paymentDate: inv.date,
            notes: `Settlement for ${inv.invoiceNumber}`,
          },
        })
      }

      console.log(`Created authoritative invoice: ${inv.invoiceNumber} (${inv.status}, ₹${grandTotal})`)
    } else {
      console.log(`Invoice ${inv.invoiceNumber} already exists.`)
    }
  }

  // Update customer outstanding balances
  const c1Invoices = await prisma.salesInvoice.findMany({ where: { customerId: c1.id, status: { not: 'CANCELLED' } } })
  const c1Bal = c1Invoices.reduce((acc, i) => acc + Number(i.balanceAmount), 0)
  await prisma.customer.update({ where: { id: c1.id }, data: { outstanding: c1Bal } })

  const c2Invoices = await prisma.salesInvoice.findMany({ where: { customerId: c2.id, status: { not: 'CANCELLED' } } })
  const c2Bal = c2Invoices.reduce((acc, i) => acc + Number(i.balanceAmount), 0)
  await prisma.customer.update({ where: { id: c2.id }, data: { outstanding: c2Bal } })

  console.log('Finished seeding authoritative sales data.')
}

if (process.argv[1]?.includes('seed-authoritative-sales')) {
  seedAuthoritativeSales()
    .catch((err) => {
      console.error('Error seeding authoritative sales:', err)
      process.exit(1)
    })
    .finally(async () => {
      await prisma.$disconnect()
    })
}

