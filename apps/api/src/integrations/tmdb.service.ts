import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { withRetryAndTimeout } from '../common/utils/resilient-call';

export interface TmdbMovieResult {
  tmdbId: number;
  title: string;
  synopsis: string;
  durationMins: number;
  language: string;
  releaseDate: string;
  posterUrl: string;
  backdropUrl?: string;
  trailerUrl?: string;
  genres: string[];
  cast: { name: string; role: string; avatarUrl?: string }[];
}

@Injectable()
export class TmdbService {
  private readonly logger = new Logger(TmdbService.name);
  private readonly apiKey: string | undefined;

  constructor(private readonly configService: ConfigService) {
    this.apiKey = this.configService.get<string>('TMDB_API_KEY') || undefined;
  }

  async searchMovies(query: string): Promise<
    {
      tmdbId: number;
      title: string;
      overview: string;
      releaseDate: string;
      posterUrl: string;
    }[]
  > {
    if (!this.apiKey) {
      return [];
    }
    try {
      const res = await withRetryAndTimeout(
        (signal) =>
          fetch(
            `https://api.themoviedb.org/3/search/movie?api_key=${this.apiKey}&query=${encodeURIComponent(query)}&include_adult=false`,
            { signal },
          ),
        { timeoutMs: 5000, retries: 2, label: 'TMDB searchMovies', logger: this.logger },
      );
      if (!res.ok) return [];
      const data = (await res.json()) as {
        results: {
          id: number;
          title: string;
          overview: string;
          release_date: string;
          poster_path: string | null;
        }[];
      };
      return (data.results || []).slice(0, 10).map((item) => ({
        tmdbId: item.id,
        title: item.title,
        overview: item.overview,
        releaseDate: item.release_date || new Date().toISOString().slice(0, 10),
        posterUrl: item.poster_path
          ? `https://image.tmdb.org/t/p/w500${item.poster_path}`
          : 'https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?w=500',
      }));
    } catch (err) {
      this.logger.warn(`TMDB search failed: ${(err as Error).message}`);
      return [];
    }
  }

  async getMovieDetails(tmdbId: number): Promise<TmdbMovieResult | null> {
    if (!this.apiKey) return null;
    try {
      const res = await withRetryAndTimeout(
        (signal) =>
          fetch(
            `https://api.themoviedb.org/3/movie/${tmdbId}?api_key=${this.apiKey}&append_to_response=credits,videos`,
            { signal },
          ),
        { timeoutMs: 6000, retries: 2, label: 'TMDB getMovieDetails', logger: this.logger },
      );
      if (!res.ok) return null;
      const data = (await res.json()) as {
        id: number;
        title: string;
        overview: string;
        runtime: number;
        original_language: string;
        release_date: string;
        poster_path: string | null;
        backdrop_path: string | null;
        genres: { name: string }[];
        credits?: {
          cast?: { name: string; character: string; profile_path: string | null }[];
        };
        videos?: {
          results?: { site: string; type: string; key: string }[];
        };
      };

      const trailer = data.videos?.results?.find(
        (v) => v.site === 'YouTube' && (v.type === 'Trailer' || v.type === 'Teaser'),
      );

      return {
        tmdbId: data.id,
        title: data.title,
        synopsis: data.overview || 'No synopsis available.',
        durationMins: data.runtime || 120,
        language: data.original_language === 'hi' ? 'Hindi' : 'English',
        releaseDate: data.release_date
          ? new Date(data.release_date).toISOString()
          : new Date().toISOString(),
        posterUrl: data.poster_path
          ? `https://image.tmdb.org/t/p/w500${data.poster_path}`
          : 'https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?w=500',
        backdropUrl: data.backdrop_path
          ? `https://image.tmdb.org/t/p/original${data.backdrop_path}`
          : undefined,
        trailerUrl: trailer
          ? `https://www.youtube.com/embed/${trailer.key}`
          : undefined,
        genres: (data.genres || []).map((g) => g.name),
        cast: (data.credits?.cast || []).slice(0, 6).map((c) => ({
          name: c.name,
          role: c.character || 'Cast',
          avatarUrl: c.profile_path
            ? `https://image.tmdb.org/t/p/w185${c.profile_path}`
            : undefined,
        })),
      };
    } catch (err) {
      this.logger.warn(`TMDB details failed: ${(err as Error).message}`);
      return null;
    }
  }
}
