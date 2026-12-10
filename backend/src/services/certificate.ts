import crypto from 'node:crypto';
import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';
import { env } from '../config/env.js';

export function generateUnguessableCertificateId(): string {
  const year = new Date().getFullYear();
  const alphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  const bytes = crypto.randomBytes(10);
  let code = '';
  for (let i = 0; i < 10; i++) {
    code += alphabet[bytes[i] % alphabet.length];
  }
  return `CERT-${year}-${code.slice(0, 5)}-${code.slice(5)}`;
}

export function deriveVerificationNumber(certificateId: string): string {
  const digest = crypto.createHash('sha256').update(certificateId).digest('hex').toUpperCase();
  return `GS-VER-${digest.slice(0, 8)}`;
}

export function buildVerificationUrl(certificateId: string): string {
  const base = env.publicVerifyBaseUrl.replace(/\/+$/, '');
  return `${base}/verify/${encodeURIComponent(certificateId)}`;
}

export async function generateQrCodeDataUrl(url: string): Promise<string> {
  return QRCode.toDataURL(url, {
    width: 240,
    margin: 1,
    color: {
      dark: '#10192E',
      light: '#FFFFFF',
    },
  });
}

function drawDecorativeCorner(
  doc: PDFKit.PDFDocument,
  cx: number,
  cy: number,
  dx: number,
  dy: number
) {
  doc.save();
  // Outer Deep Navy corner ribbon triangle
  doc
    .fillColor('#10192E')
    .moveTo(cx, cy)
    .lineTo(cx + dx * 86, cy)
    .lineTo(cx, cy + dy * 86)
    .closePath()
    .fill();

  // Inner Royal Blue geometric wedge
  doc
    .fillColor('#3155D9')
    .moveTo(cx, cy)
    .lineTo(cx + dx * 56, cy)
    .lineTo(cx, cy + dy * 56)
    .closePath()
    .fill();

  // Gold diagonal trim stripe
  doc
    .strokeColor('#D4AF37')
    .lineWidth(2.6)
    .moveTo(cx + dx * 86, cy)
    .lineTo(cx, cy + dy * 86)
    .stroke();

  doc
    .strokeColor('#F5A623')
    .lineWidth(1.4)
    .moveTo(cx + dx * 64, cy)
    .lineTo(cx, cy + dy * 64)
    .stroke();
  doc.restore();
}

function drawSubtleTechPattern(doc: PDFKit.PDFDocument, w: number, h: number) {
  doc.save();
  doc.fillColor('#E2E8F0');
  for (let x = 70; x <= w - 70; x += 28) {
    for (let y = 70; y <= h - 70; y += 28) {
      doc.circle(x, y, 0.7).fill();
    }
  }
  doc.restore();
}

function drawKnowledgeTreeEmblem(doc: PDFKit.PDFDocument, cx: number, cy: number) {
  doc.save();
  // Subtle Setu Bridge Base
  doc
    .strokeColor('#3155D9')
    .lineWidth(2)
    .moveTo(cx - 18, cy + 16)
    .bezierCurveTo(cx - 10, cy + 9, cx + 10, cy + 9, cx + 18, cy + 16)
    .stroke();
  doc
    .strokeColor('#10192E')
    .lineWidth(1.4)
    .moveTo(cx - 19, cy + 18)
    .lineTo(cx + 19, cy + 18)
    .stroke();

  // Open Book
  doc
    .fillColor('#FFFFFF')
    .strokeColor('#3155D9')
    .lineWidth(1.5)
    .moveTo(cx - 14, cy + 5)
    .quadraticCurveTo(cx - 7, cy + 3, cx, cy + 7)
    .quadraticCurveTo(cx + 7, cy + 3, cx + 14, cy + 5)
    .lineTo(cx + 13, cy + 12)
    .quadraticCurveTo(cx + 7, cy + 10.5, cx, cy + 13.5)
    .quadraticCurveTo(cx - 7, cy + 10.5, cx - 13, cy + 12)
    .closePath()
    .fillAndStroke();

  // Tree Trunk & Branches
  doc
    .strokeColor('#10192E')
    .lineWidth(2.2)
    .moveTo(cx, cy + 7)
    .lineTo(cx, cy - 7)
    .stroke();
  doc
    .lineWidth(1.5)
    .moveTo(cx, cy)
    .lineTo(cx - 8, cy - 6)
    .moveTo(cx, cy - 1)
    .lineTo(cx + 8, cy - 6)
    .stroke();

  // Colorful Leaves (Gold, Green, Royal Blue, Orange)
  doc.fillColor('#F5A623').circle(cx, cy - 12, 3.2).fill();
  doc.fillColor('#16A36A').circle(cx - 6, cy - 9, 2.8).fill();
  doc.fillColor('#3155D9').circle(cx + 6, cy - 9, 2.8).fill();
  doc.fillColor('#F97316').circle(cx - 11, cy - 4, 2.6).fill();
  doc.fillColor('#16A36A').circle(cx + 11, cy - 4, 2.6).fill();
  doc.fillColor('#3155D9').circle(cx - 9, cy + 1, 2.3).fill();
  doc.fillColor('#F97316').circle(cx + 9, cy + 1, 2.3).fill();
  doc.restore();
}

function drawGoldSeal(doc: PDFKit.PDFDocument, cx: number, cy: number) {
  doc.save();
  doc.circle(cx, cy, 28).fill('#FFFDF5');
  doc.lineWidth(2.2).strokeColor('#D4AF37').circle(cx, cy, 28).stroke();
  doc.lineWidth(0.9).strokeColor('#10192E').circle(cx, cy, 22.5).stroke();
  doc.lineWidth(1.2).strokeColor('#D4AF37').circle(cx, cy, 17).stroke();
  doc
    .fillColor('#10192E')
    .font('Helvetica-Bold')
    .fontSize(6)
    .text('GURUKULSETU', cx - 24, cy - 6.5, { width: 48, align: 'center' });
  doc
    .fillColor('#C9972C')
    .font('Helvetica-Bold')
    .fontSize(6.5)
    .text('VERIFIED', cx - 22, cy + 2, { width: 44, align: 'center' });
  doc.restore();
}

export async function generateCertificatePdfBuffer(params: {
  certificateId: string;
  studentName: string;
  studentEmail: string;
  courseTitle: string;
  issuedAt: string;
  verificationUrl: string;
}): Promise<Buffer> {
  const qrBuffer = await QRCode.toBuffer(params.verificationUrl, {
    width: 220,
    margin: 1,
    color: {
      dark: '#10192E',
      light: '#FFFFFF',
    },
  });

  const verificationNo = deriveVerificationNumber(params.certificateId);

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      layout: 'landscape',
      margin: 0,
    });

    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const w = doc.page.width; // 841.89
    const h = doc.page.height; // 595.28

    // Warm ivory mat & crisp white interior
    doc.rect(0, 0, w, h).fill('#FAF8F1');
    doc.rect(24, 24, w - 48, h - 48).fill('#FFFFFF');

    // Subtle educational/tech dot-grid pattern
    drawSubtleTechPattern(doc, w, h);

    // Outer & Inner Borders
    doc.lineWidth(2.5).strokeColor('#10192E').rect(24, 24, w - 48, h - 48).stroke();
    doc.lineWidth(1.2).strokeColor('#D4AF37').rect(32, 32, w - 64, h - 64).stroke();

    // Decorative Navy & Gold Corner Ribbons (all 4 corners)
    drawDecorativeCorner(doc, 24, 24, 1, 1);
    drawDecorativeCorner(doc, w - 24, 24, -1, 1);
    drawDecorativeCorner(doc, 24, h - 24, 1, -1);
    drawDecorativeCorner(doc, w - 24, h - 24, -1, -1);

    // Top Institution Logo & Title
    drawKnowledgeTreeEmblem(doc, w / 2, 66);
    doc
      .fillColor('#10192E')
      .font('Helvetica-Bold')
      .fontSize(15)
      .text('GURUKULSETU', 0, 92, { align: 'center', characterSpacing: 2.5 });
    doc
      .fillColor('#C9972C')
      .font('Helvetica-Bold')
      .fontSize(8)
      .text('SEEKHO. BADHO. SAFAL BANO.', 0, 111, { align: 'center', characterSpacing: 1.5 });

    // Certificate Heading
    doc
      .fillColor('#10192E')
      .font('Times-Bold')
      .fontSize(34)
      .text('CERTIFICATE', 0, 134, { align: 'center', characterSpacing: 3 });
    doc
      .fillColor('#3155D9')
      .font('Helvetica-Bold')
      .fontSize(13)
      .text('OF COMPLETION', 0, 173, { align: 'center', characterSpacing: 4 });

    // Gold Divider
    doc
      .moveTo(w / 2 - 120, 195)
      .lineTo(w / 2 + 120, 195)
      .strokeColor('#D4AF37')
      .lineWidth(1.5)
      .stroke();

    // Presentation Copy
    doc
      .fillColor('#475569')
      .font('Times-Roman')
      .fontSize(14)
      .text('This certificate is proudly presented to', 0, 210, { align: 'center' });

    // Student Full Name (Prominent)
    doc
      .fillColor('#10192E')
      .font('Times-Bold')
      .fontSize(32)
      .text(params.studentName, 72, 236, { width: w - 144, align: 'center' });

    doc
      .moveTo(w / 2 - 190, 276)
      .lineTo(w / 2 + 190, 276)
      .strokeColor('#CBD5E1')
      .lineWidth(0.9)
      .stroke();

    // Student Email
    doc
      .fillColor('#64748B')
      .font('Helvetica')
      .fontSize(10.5)
      .text(params.studentEmail, 72, 283, { width: w - 144, align: 'center' });

    // Course Completion Line
    doc
      .fillColor('#334155')
      .font('Times-Roman')
      .fontSize(14)
      .text('For successfully completing the course', 72, 310, {
        width: w - 144,
        align: 'center',
      });

    // Course Name Highlight Pill
    doc.roundedRect(110, 334, w - 220, 44, 8).fill('#F5F7FC');
    doc.lineWidth(0.9).strokeColor('#CBD5E1').roundedRect(110, 334, w - 220, 44, 8).stroke();
    doc
      .fillColor('#3155D9')
      .font('Helvetica-Bold')
      .fontSize(19)
      .text(params.courseTitle, 124, 346, { width: w - 248, align: 'center' });

    // Bottom Section: Details (Left) | Signature & Seal (Center) | QR Code (Right)
    const bottomY = 408;
    const formattedDate = new Date(params.issuedAt).toLocaleDateString('en-IN', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });

    // Left: Metadata Stack
    doc.fillColor('#64748B').font('Helvetica-Bold').fontSize(7.5).text('CERTIFICATE ID', 74, bottomY);
    doc.fillColor('#10192E').font('Courier-Bold').fontSize(9.5).text(params.certificateId, 74, bottomY + 10);

    doc.fillColor('#64748B').font('Helvetica-Bold').fontSize(7.5).text('VERIFICATION NO.', 74, bottomY + 29);
    doc.fillColor('#10192E').font('Courier-Bold').fontSize(9.5).text(verificationNo, 74, bottomY + 39);

    doc.fillColor('#64748B').font('Helvetica-Bold').fontSize(7.5).text('ISSUE DATE', 74, bottomY + 58);
    doc.fillColor('#10192E').font('Helvetica-Bold').fontSize(10).text(formattedDate, 74, bottomY + 68);

    // Center: Official Gold Seal & Authorized Signature
    drawGoldSeal(doc, w / 2, bottomY + 14);
    const sigX = w / 2 - 105;
    doc
      .fillColor('#10192E')
      .font('Times-BoldItalic')
      .fontSize(14)
      .text('GurukulSetu Academic Board', sigX, bottomY + 48, { width: 210, align: 'center' });
    doc
      .moveTo(sigX + 10, bottomY + 66)
      .lineTo(sigX + 200, bottomY + 66)
      .strokeColor('#94A3B8')
      .lineWidth(0.9)
      .stroke();
    doc
      .fillColor('#64748B')
      .font('Helvetica-Bold')
      .fontSize(7.5)
      .text('AUTHORIZED BY • AUTHORIZED SIGNATURE', sigX, bottomY + 72, {
        width: 210,
        align: 'center',
      });

    // Right: Framed QR Code
    const qrBoxX = w - 178;
    const qrBoxY = bottomY - 4;
    doc
      .roundedRect(qrBoxX, qrBoxY, 102, 102, 8)
      .fill('#FFFFFF')
      .lineWidth(1.1)
      .strokeColor('#CBD5E1')
      .stroke();
    doc.image(qrBuffer, qrBoxX + 14, qrBoxY + 6, { width: 74, height: 74 });
    doc
      .fillColor('#10192E')
      .font('Helvetica-Bold')
      .fontSize(6.8)
      .text('SCAN TO VERIFY', qrBoxX, qrBoxY + 85, { width: 102, align: 'center' });

    // Footer Congratulatory Line
    doc
      .fillColor('#475569')
      .font('Times-Italic')
      .fontSize(11)
      .text('Congratulations on your learning achievement!', 0, h - 54, { align: 'center' });

    doc.end();
  });
}
