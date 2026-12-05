import { toPng } from 'html-to-image';
import { jsPDF } from 'jspdf';

function sanitizeFilenamePart(value: string, fallback: string): string {
  const cleaned = value
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return cleaned || fallback;
}

export async function downloadInvoicePdf(
  element: HTMLElement,
  clientName: string,
  quotationNo: string
): Promise<string> {
  // Ensure web fonts (including Noto Sans Arabic & Great Vibes) are loaded before rasterizing
  if (document.fonts && document.fonts.ready) {
    await document.fonts.ready;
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
    dataUrl = await toPng(element, { ...baseOptions, skipFonts: true });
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

  pdf.save(filename);
  return filename;
}
