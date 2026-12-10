import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { v2 as cloudinary } from 'cloudinary';
import { withRetryAndTimeout } from '../common/utils/resilient-call';

@Injectable()
export class CloudinaryService {
  private readonly logger = new Logger(CloudinaryService.name);
  private readonly enabled: boolean;

  constructor(private readonly configService: ConfigService) {
    const url = this.configService.get<string>('CLOUDINARY_URL');
    if (url) {
      cloudinary.config({ cloudinary_url: url });
      this.enabled = true;
    } else {
      this.enabled = false;
    }
  }

  async uploadImageUrl(sourceUrl: string, folder = 'cineverse'): Promise<string> {
    if (!this.enabled) {
      return sourceUrl;
    }
    try {
      const result = await withRetryAndTimeout(
        () => cloudinary.uploader.upload(sourceUrl, { folder }),
        { timeoutMs: 8000, retries: 2, label: 'Cloudinary upload', logger: this.logger },
      );
      return result.secure_url;
    } catch (err) {
      this.logger.warn(`Cloudinary upload fallback: ${(err as Error).message}`);
      return sourceUrl;
    }
  }
}
