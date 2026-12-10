import { Injectable } from '@nestjs/common';
import * as QRCode from 'qrcode';
import PDFDocument from 'pdfkit';
import { formatINR, SeatSnapshotItem } from '@lumora/shared';

export interface TicketPayload {
  bookingCode: string;
  movieTitle: string;
  theatreName: string;
  theatreCity: string;
  screenName: string;
  showTime: Date;
  format: string;
  language: string;
  seats: SeatSnapshotItem[];
  totalAmountPaise: number;
  userName: string;
  userEmail: string;
}

@Injectable()
export class TicketService {
  async generateQrPayload(bookingCode: string, showId: string): Promise<string> {
    return JSON.stringify({
      bookingCode,
      showId,
      issuer: 'CineVerse',
    });
  }

  async generateQrDataUrl(qrContent: string): Promise<string> {
    return QRCode.toDataURL(qrContent, {
      errorCorrectionLevel: 'M',
      margin: 1,
      width: 220,
    });
  }

  async generateQrBuffer(qrContent: string): Promise<Buffer> {
    return QRCode.toBuffer(qrContent, {
      errorCorrectionLevel: 'M',
      margin: 1,
      width: 220,
    });
  }

  async generatePdfBuffer(
    ticket: TicketPayload,
    qrContent: string,
  ): Promise<Buffer> {
    const qrBuffer = await this.generateQrBuffer(qrContent);

    return new Promise((resolve, reject) => {
      const doc = new PDFDocument({ size: 'A5', margin: 32 });
      const chunks: Buffer[] = [];
      doc.on('data', (chunk: Buffer) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      // Obsidian & Champagne Gold header bar
      doc.rect(0, 0, doc.page.width, 76).fill('#07060c');
      doc
        .fillColor('#ef4444')
        .fontSize(20)
        .font('Helvetica-Bold')
        .text('CINEVERSE', 32, 22);
      doc
        .fillColor('#a9a3bd')
        .fontSize(9)
        .font('Helvetica')
        .text('BOOK • WATCH • ENJOY • OFFICIAL E-TICKET', 32, 48);

      doc
        .fillColor('#f8fafc')
        .fontSize(12)
        .font('Helvetica-Bold')
        .text(ticket.bookingCode, doc.page.width - 150, 32, {
          width: 118,
          align: 'right',
        });

      doc.moveDown(3);

      // Movie Title
      doc
        .fillColor('#0f172a')
        .fontSize(16)
        .font('Helvetica-Bold')
        .text(ticket.movieTitle, 32, 96);

      doc
        .fillColor('#475569')
        .fontSize(10)
        .font('Helvetica')
        .text(`${ticket.language} • ${ticket.format}`, 32, 118);

      doc.moveTo(32, 140).lineTo(doc.page.width - 32, 140).stroke('#e2e8f0');

      const formattedTime = new Intl.DateTimeFormat('en-IN', {
        dateStyle: 'medium',
        timeStyle: 'short',
      }).format(ticket.showTime);

      const details = [
        ['Theatre', `${ticket.theatreName}, ${ticket.theatreCity}`],
        ['Screen', ticket.screenName],
        ['Showtime', formattedTime],
        ['Seats', ticket.seats.map((s) => `${s.label} (${s.category})`).join(', ')],
        ['Guest', `${ticket.userName} (${ticket.userEmail})`],
        ['Total Paid', formatINR(ticket.totalAmountPaise)],
      ];

      let y = 156;
      for (const [label, value] of details) {
        doc
          .fillColor('#64748b')
          .fontSize(9)
          .font('Helvetica-Bold')
          .text(label.toUpperCase(), 32, y);
        doc
          .fillColor('#0f172a')
          .fontSize(10)
          .font('Helvetica')
          .text(value, 130, y, { width: doc.page.width - 162 });
        y += 26;
      }

      doc.moveTo(32, y + 8).lineTo(doc.page.width - 32, y + 8).stroke('#e2e8f0');

      doc.image(qrBuffer, doc.page.width / 2 - 65, y + 24, { width: 130 });
      doc
        .fillColor('#64748b')
        .fontSize(8)
        .text(
          'Scan this QR code at the theatre entrance. Valid for one-time entry.',
          32,
          y + 164,
          { width: doc.page.width - 64, align: 'center' },
        );

      doc.end();
    });
  }
}
