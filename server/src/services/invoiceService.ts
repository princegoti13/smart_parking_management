import PDFDocument from "pdfkit";
import { Invoice, IInvoice } from "../models/Invoice.js";
import { IPayment } from "../models/Payment.js";
import { User } from "../models/User.js";
import { formatINR } from "../utils/currency.js";
import { formatLocalDateTime } from "../utils/timezone.js";

export async function createInvoiceForPayment(
  payment: IPayment,
  description: string
): Promise<IInvoice> {
  const existing = await Invoice.findOne({ paymentId: payment._id });
  if (existing) return existing;

  const user = payment.userId ? await User.findById(payment.userId) : null;
  const invoiceNumber = `INV-${new Date().getFullYear()}-${Date.now().toString().slice(-6)}-${Math.floor(100 + Math.random() * 900)}`;

  const invoice = await Invoice.create({
    invoiceNumber,
    paymentId: payment._id,
    userId: payment.userId,
    locationId: payment.locationId,
    customerName: user?.fullName ?? "Walk-in / Visitor Customer",
    customerEmail: user?.email,
    lineItems: [
      {
        description,
        quantity: 1,
        unitPricePaise: payment.amountPaise,
        amountPaise: payment.amountPaise
      }
    ],
    subtotalPaise: payment.amountPaise,
    discountPaise: payment.discountPaise,
    taxPaise: payment.taxPaise,
    totalPaise: payment.totalAmountPaise,
    issuedAt: new Date(),
    status: payment.status === "REFUNDED" ? "REFUNDED" : "ISSUED",
    isDemoData: payment.isDemoData
  });

  payment.invoiceId = invoice._id;
  await payment.save();

  return invoice;
}

export function streamInvoicePdf(invoice: IInvoice, payment: IPayment): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 48, size: "A4" });
    const chunks: Buffer[] = [];
    doc.on("data", (c) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    doc.fontSize(20).fillColor("#0f1e3d").text("ParkSmart AI — Digital Parking Receipt", {
      align: "left"
    });
    doc.moveDown(0.5);
    doc
      .fontSize(10)
      .fillColor("#475569")
      .text(`Invoice Number: ${invoice.invoiceNumber}`)
      .text(`Transaction ID: ${payment.transactionId}`)
      .text(`Issued At: ${formatLocalDateTime(invoice.issuedAt)}`)
      .text(`Payment Method: ${payment.paymentMethod} (${payment.provider})`)
      .text(`Payment Status: ${payment.status}`);

    doc.moveDown(1);
    doc.fontSize(12).fillColor("#0f1e3d").text("Billed To:");
    doc
      .fontSize(10)
      .fillColor("#334155")
      .text(invoice.customerName)
      .text(invoice.customerEmail || "N/A");

    doc.moveDown(1.2);
    doc.fontSize(12).fillColor("#0f1e3d").text("Charges Breakdown");
    doc.moveTo(48, doc.y + 4).lineTo(547, doc.y + 4).stroke("#cbd5e1");
    doc.moveDown(0.8);

    for (const item of invoice.lineItems) {
      doc
        .fontSize(10)
        .fillColor("#1e293b")
        .text(`${item.description} (x${item.quantity})`, 48, doc.y, { continued: true })
        .text(formatINR(item.amountPaise), { align: "right" });
      doc.moveDown(0.3);
    }

    doc.moveTo(48, doc.y + 4).lineTo(547, doc.y + 4).stroke("#cbd5e1");
    doc.moveDown(0.8);

    doc.fontSize(10).fillColor("#475569");
    doc.text("Subtotal:", 48, doc.y, { continued: true }).text(formatINR(invoice.subtotalPaise), { align: "right" });
    doc.text("Discount:", 48, doc.y, { continued: true }).text(`-${formatINR(invoice.discountPaise)}`, { align: "right" });
    doc.text("GST / Tax:", 48, doc.y, { continued: true }).text(formatINR(invoice.taxPaise), { align: "right" });
    doc.moveDown(0.4);
    doc
      .fontSize(13)
      .fillColor("#059669")
      .text("Total Paid:", 48, doc.y, { continued: true })
      .text(formatINR(invoice.totalPaise), { align: "right" });

    doc.moveDown(2);
    doc
      .fontSize(9)
      .fillColor("#64748b")
      .text("Thank you for using ParkSmart AI Smart Parking Management System.", {
        align: "center"
      });

    doc.end();
  });
}
