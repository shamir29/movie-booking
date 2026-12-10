import { Global, Module } from '@nestjs/common';
import { EmailService } from './email.service';
import { TicketService } from './ticket.service';
import { TmdbService } from './tmdb.service';
import { CloudinaryService } from './cloudinary.service';

@Global()
@Module({
  providers: [EmailService, TicketService, TmdbService, CloudinaryService],
  exports: [EmailService, TicketService, TmdbService, CloudinaryService],
})
export class IntegrationsModule {}
