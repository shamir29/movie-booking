import { Global, Module } from '@nestjs/common';
import { SeatsModule } from '../seats/seats.module';
import { AiController } from './ai.controller';
import { AiService } from './ai.service';
import { ClaudeAIProvider } from './claude-ai.provider';
import { FallbackAIProvider } from './fallback-ai.provider';

@Global()
@Module({
  imports: [SeatsModule],
  controllers: [AiController],
  providers: [AiService, ClaudeAIProvider, FallbackAIProvider],
  exports: [AiService],
})
export class AiModule {}
