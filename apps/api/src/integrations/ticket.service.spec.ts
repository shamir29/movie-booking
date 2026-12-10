import { SeatCategory } from '@lumora/shared';
import { TicketService } from './ticket.service';

describe('TicketService', () => {
  const service = new TicketService();

  it('generates QR payload, data URL, and valid PDF buffer for e-ticket', async () => {
    const qrContent = await service.generateQrPayload('CV-TEST99', 'show-123');
    expect(qrContent).toContain('CV-TEST99');

    const dataUrl = await service.generateQrDataUrl(qrContent);
    expect(dataUrl.startsWith('data:image/png;base64,')).toBe(true);

    const pdf = await service.generatePdfBuffer(
      {
        bookingCode: 'CV-TEST99',
        movieTitle: 'Dune: Part Two',
        theatreName: 'PVR ICON',
        theatreCity: 'Mumbai',
        screenName: 'Audi 1 (IMAX)',
        showTime: new Date('2026-12-20T18:30:00Z'),
        format: 'IMAX',
        language: 'English',
        seats: [
          {
            seatId: 's1',
            label: 'A1',
            row: 'A',
            number: 1,
            category: SeatCategory.RECLINER,
            price: 79000,
          },
        ],
        totalAmountPaise: 86900,
        userName: 'Aarav Sharma',
        userEmail: 'user@lumora.demo',
      },
      qrContent,
    );

    expect(Buffer.isBuffer(pdf)).toBe(true);
    expect(pdf.subarray(0, 4).toString('utf8')).toBe('%PDF');
    expect(pdf.length).toBeGreaterThan(1000);
  }, 30000);
});
