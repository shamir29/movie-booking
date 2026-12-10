import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { ShowsController } from './shows.controller';
import { ShowsGateway } from './shows.gateway';
import { ShowsService } from './shows.service';

@Module({
  imports: [JwtModule.register({})],
  controllers: [ShowsController],
  providers: [ShowsService, ShowsGateway],
  exports: [ShowsService, ShowsGateway],
})
export class ShowsModule {}