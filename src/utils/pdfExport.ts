import { toPng } from 'html-to-image';
import { jsPDF } from 'jspdf';
import { QuotationDocument } from '../types/invoice';
import { calculateQuotation } from './invoiceStorage';
import { formatCurrency } from './numberToWords';

function sanitizeFilenamePart(value: string, fallback: string): string {
  const cleaned = value
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return cleaned || fallback;
}

export interface BuiltPdfResult {
  pdf: jsPDF;
  blob: Blob;
  file: File;
  filename: string;
}

export async function buildQuotationPdf(
  element: HTMLElement,
  clientName: string,
  quotationNo: string
): Promise<BuiltPdfResult> {
  // Ensure web fonts (including Noto Sans Arabic & Great Vibes) are loaded without hanging offline
  if (document.fonts && document.fonts.ready) {
    await Promise.race([
      document.fonts.ready,
      new Promise<void>((resolve) => window.setTimeout(resolve, 1200)),
    ]);
  }

  const baseOptions = {
    quality: 1.0,
    pixelRatio: 2.5,
    backgroundColor: '#ffffff',
    width: 794,
    height: 1123,
    style: {
      transform: 'none',
      margin: '0',
    },
  };

  let dataUrl: string;
  try {
    dataUrl = await toPng(element, baseOptions);
  } catch {
    try {
      dataUrl = await toPng(element, { ...baseOptions, skipFonts: true });
    } catch {
      dataUrl = await toPng(element, { ...baseOptions, skipFonts: true, pixelRatio: 1.5 });
    }
  }

  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();

  pdf.addImage(dataUrl, 'PNG', 0, 0, pageWidth, pageHeight, undefined, 'FAST');

  const safeClient = sanitizeFilenamePart(clientName, 'Quotation');
  const safeNo = sanitizeFilenamePart(quotationNo, 'QT');
  const filename = `${safeClient}_${safeNo}.pdf`;

  const blob = pdf.output('blob');
  const file = new File([blob], filename, { type: 'application/pdf' });

  return { pdf, blob, file, filename };
}

export async function downloadInvoicePdf(
  element: HTMLElement,
  clientName: string,
  quotationNo: string
): Promise<string> {
  const { pdf, filename } = await buildQuotationPdf(element, clientName, quotationNo);
  pdf.save(filename);
  return filename;
}

export function formatWhatsAppSummary(doc: QuotationDocument): string {
  const { totals } = calculateQuotation(
    doc.items,
    doc.meta.discount,
    doc.meta.vatPercent,
    doc.meta.deliveryCharges
  );
  const company = `${doc.seller.companyNamePrimary} ${doc.seller.companyNameSecondary}`.trim();
  const lines: string[] = [
    `Hello${doc.client.name.trim() ? ` ${doc.client.name.trim()}` : ''},`,
    `Please find attached our ${doc.seller.documentTitle || 'Quotation'} #${doc.meta.quotationNo || '-'} dated ${doc.meta.date || '-'} from ${company}.`,
    ...(totals.deliveryCharges > 0
      ? [`Delivery Charges: AED ${formatCurrency(totals.deliveryCharges)}`]
      : []),
    '',
    `Grand Total: AED ${formatCurrency(totals.grandTotal)}`,
    '',
    doc.seller.thankYouSubtext || 'Thank you for your business!',
  ];
  return lines.join('\n');
}

export interface WhatsAppShareOutcome {
  status: 'native-shared' | 'cancelled' | 'downloaded-fallback';
  filename: string;
  file: File;
  blob: Blob;
}

export async function shareQuotationOnWhatsApp(
  element: HTMLElement,
  doc: QuotationDocument
): Promise<WhatsAppShareOutcome> {
  const { pdf, blob, file, filename } = await buildQuotationPdf(
    element,
    doc.client.name,
    doc.meta.quotationNo
  );

  const summary = formatWhatsAppSummary(doc);

  if (
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    typeof navigator.canShare === 'function'
  ) {
    try {
      if (navigator.canShare({ files: [file] })) {
        try {
          await navigator.clipboard?.writeText(summary);
        } catch {
          // Ignore clipboard write failure before share
        }
        await navigator.share({
          files: [file],
          title: `${doc.seller.documentTitle || 'Quotation'} #${doc.meta.quotationNo}`,
        });
        return { status: 'native-shared', filename, file, blob };
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return { status: 'cancelled', filename, file, blob };
      }
      // Fall through to PDF download + WhatsApp handoff modal
    }
  }

  pdf.save(filename);
  return { status: 'downloaded-fallback', filename, file, blob };
}
