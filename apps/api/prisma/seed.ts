import {
  BookingStatus,
  CouponDiscountType,
  MovieStatus,
  NotificationType,
  PaymentProvider,
  PaymentStatus,
  PrismaClient,
  SeatCategory,
  UserRole,
} from '@prisma/client';
import * as argon2 from 'argon2';

const prisma = new PrismaClient();

interface SeedMovie {
  title: string;
  slug: string;
  synopsis: string;
  durationMins: number;
  language: string;
  formats: string[];
  certification: string;
  releaseOffsetDays: number;
  posterUrl: string;
  backdropUrl: string;
  trailerUrl: string;
  status: MovieStatus;
  genres: string[];
  cast: { name: string; role: string }[];
  tmdbId?: number;
}

const STATIC_MOVIES: SeedMovie[] = [
  {
    title: 'Dune: Part Two',
    slug: 'dune-part-two',
    synopsis:
      'Follow the mythic journey of Paul Atreides as he unites with Chani and the Fremen while on a path of revenge against the conspirators who destroyed his family.',
    durationMins: 167,
    language: 'English',
    formats: ['2D', 'IMAX', '4DX'],
    certification: 'UA',
    releaseOffsetDays: -30,
    posterUrl: 'https://image.tmdb.org/t/p/w500/1pdfLvkbY9ohJlCjQH2CZjjYVvJ.jpg',
    backdropUrl: 'https://image.tmdb.org/t/p/original/xOMo8BRK7PfcJv9JCnx7s5hj0PX.jpg',
    trailerUrl: 'https://www.youtube.com/embed/Way9Dexny3w',
    status: MovieStatus.NOW_SHOWING,
    genres: ['Sci-Fi', 'Adventure', 'Action'],
    cast: [
      { name: 'Timothee Chalamet', role: 'Paul Atreides' },
      { name: 'Zendaya', role: 'Chani' },
      { name: 'Rebecca Ferguson', role: 'Lady Jessica' },
    ],
    tmdbId: 693134,
  },
  {
    title: 'Chhaava',
    slug: 'chhaava',
    synopsis:
      'Following Chhatrapati Shivaji Maharaj’s passing, his valiant son Sambhaji leads relentless Maratha resistance against Aurangzeb’s Mughal forces.',
    durationMins: 161,
    language: 'Hindi',
    formats: ['2D', 'IMAX', '4DX'],
    certification: 'UA',
    releaseOffsetDays: -14,
    posterUrl: 'https://image.tmdb.org/t/p/w500/ubRsrzb6NRW8YhVTJ6jG1kpNvCi.jpg',
    backdropUrl: 'https://image.tmdb.org/t/p/original/s37s21YPqS7txyB0x0TRel24vgi.jpg',
    trailerUrl: 'https://www.youtube.com/embed/77vRyWNq2g4',
    status: MovieStatus.NOW_SHOWING,
    genres: ['History', 'Action', 'Drama'],
    cast: [
      { name: 'Vicky Kaushal', role: 'Chhatrapati Sambhaji Maharaj' },
      { name: 'Rashmika Mandanna', role: 'Yesubai Bhonsale' },
      { name: 'Akshaye Khanna', role: 'Aurangzeb' },
    ],
    tmdbId: 1196943,
  },
  {
    title: 'Pushpa 2: The Rule',
    slug: 'pushpa-2-the-rule',
    synopsis:
      'As his red sandalwood smuggling empire expands across borders, a brazen Pushpa Raj confronts Syndicate rivals and relentless SP Bhanwar Singh Shekhawat.',
    durationMins: 225,
    language: 'Telugu',
    formats: ['2D', '3D', 'IMAX', '4DX'],
    certification: 'UA',
    releaseOffsetDays: -22,
    posterUrl: 'https://image.tmdb.org/t/p/w500/1T21FblunT0y8fz7YaW8JMYgUKm.jpg',
    backdropUrl: 'https://image.tmdb.org/t/p/original/7jGItf7idJsBm9QTNoTNTU3KiGe.jpg',
    trailerUrl: 'https://www.youtube.com/embed/1kVK0MZlbI4',
    status: MovieStatus.NOW_SHOWING,
    genres: ['Action', 'Drama', 'Thriller'],
    cast: [
      { name: 'Allu Arjun', role: 'Pushpa Raj' },
      { name: 'Rashmika Mandanna', role: 'Srivalli' },
      { name: 'Fahadh Faasil', role: 'Bhanwar Singh Shekhawat' },
    ],
    tmdbId: 857598,
  },
  {
    title: 'Kalki 2898 AD',
    slug: 'kalki-2898-ad',
    synopsis:
      'In the year 2898 AD, around 6000 years after the Kurukshetra war, immortal warrior Ashwatthama gears up for his final battle of redemption at Kashi.',
    durationMins: 176,
    language: 'Hindi',
    formats: ['2D', '3D', 'IMAX'],
    certification: 'UA',
    releaseOffsetDays: -18,
    posterUrl: 'https://image.tmdb.org/t/p/w500/xRKmgcRUpjDubuWdHWpnXsdytY5.jpg',
    backdropUrl: 'https://image.tmdb.org/t/p/original/seAIZLEq2Il2psjMUREDbSdRmbu.jpg',
    trailerUrl: 'https://www.youtube.com/embed/kQDd1AhGIHk',
    status: MovieStatus.NOW_SHOWING,
    genres: ['Sci-Fi', 'Action', 'Mythology'],
    cast: [
      { name: 'Prabhas', role: 'Bhairava' },
      { name: 'Deepika Padukone', role: 'SUM-80' },
      { name: 'Amitabh Bachchan', role: 'Ashwatthama' },
    ],
    tmdbId: 801688,
  },
  {
    title: 'Stree 2',
    slug: 'stree-2',
    synopsis:
      'Following the events of Stree, the town of Chanderi is haunted anew by Sarkata, a terrifying headless entity targeting liberated women.',
    durationMins: 143,
    language: 'Hindi',
    formats: ['2D'],
    certification: 'UA',
    releaseOffsetDays: -16,
    posterUrl: 'https://image.tmdb.org/t/p/w500/nfnhwfUEFuSOxxf4jDdBlY6Lccw.jpg',
    backdropUrl: 'https://image.tmdb.org/t/p/original/8D6M5ZqoM1cL5oeVenlSzLvTM5c.jpg',
    trailerUrl: 'https://www.youtube.com/embed/KVnheXywIbY',
    status: MovieStatus.NOW_SHOWING,
    genres: ['Horror', 'Comedy'],
    cast: [
      { name: 'Rajkummar Rao', role: 'Vicky' },
      { name: 'Shraddha Kapoor', role: 'Mystery Woman' },
      { name: 'Pankaj Tripathi', role: 'Rudra' },
    ],
    tmdbId: 1112426,
  },
  {
    title: 'Deadpool & Wolverine',
    slug: 'deadpool-and-wolverine',
    synopsis:
      'A listless Wade Wilson is dragged out of quiet civilian life by the TVA and teams up with a reluctant Wolverine to save his universe from erasure.',
    durationMins: 128,
    language: 'English',
    formats: ['2D', '3D', 'IMAX', '4DX'],
    certification: 'A',
    releaseOffsetDays: -25,
    posterUrl: 'https://image.tmdb.org/t/p/w500/8cdWjvZQUExUUTzyp4t6EDMubfO.jpg',
    backdropUrl: 'https://image.tmdb.org/t/p/original/by8z9Fe8y7p4jo2YlW2SZDnptyT.jpg',
    trailerUrl: 'https://www.youtube.com/embed/73_1biulkYk',
    status: MovieStatus.NOW_SHOWING,
    genres: ['Action', 'Comedy', 'Sci-Fi'],
    cast: [
      { name: 'Ryan Reynolds', role: 'Wade Wilson / Deadpool' },
      { name: 'Hugh Jackman', role: 'Logan / Wolverine' },
      { name: 'Emma Corrin', role: 'Cassandra Nova' },
    ],
    tmdbId: 533535,
  },
  {
    title: 'Oppenheimer',
    slug: 'oppenheimer',
    synopsis:
      'The story of American theoretical physicist J. Robert Oppenheimer and his pivotal role in the development of the atomic bomb during World War II.',
    durationMins: 181,
    language: 'English',
    formats: ['2D', 'IMAX'],
    certification: 'UA',
    releaseOffsetDays: -45,
    posterUrl: 'https://image.tmdb.org/t/p/w500/8Gxv8gSFCU0XGDykEGv7zR1n2ua.jpg',
    backdropUrl: 'https://image.tmdb.org/t/p/original/fm6KqXpk3M2HVveHwCrBSSBaO0V.jpg',
    trailerUrl: 'https://www.youtube.com/embed/uYPbbksJxIg',
    status: MovieStatus.NOW_SHOWING,
    genres: ['Drama', 'History', 'Thriller'],
    cast: [
      { name: 'Cillian Murphy', role: 'J. Robert Oppenheimer' },
      { name: 'Emily Blunt', role: 'Kitty Oppenheimer' },
      { name: 'Robert Downey Jr.', role: 'Lewis Strauss' },
    ],
    tmdbId: 872585,
  },
  {
    title: 'Spider-Man: Across the Spider-Verse',
    slug: 'spider-man-across-the-spider-verse',
    synopsis:
      'After reuniting with Gwen Stacy, Brooklyn’s friendly neighborhood Spider-Man is catapulted across the Multiverse to confront the Spider-Society.',
    durationMins: 140,
    language: 'English',
    formats: ['2D', '3D', 'IMAX'],
    certification: 'U',
    releaseOffsetDays: -28,
    posterUrl: 'https://image.tmdb.org/t/p/w500/8Vt6mWEReuy4Of61Lnj5Xj704m8.jpg',
    backdropUrl: 'https://image.tmdb.org/t/p/original/4HodYYKEIsGOdinkGi2Ucz6X9i0.jpg',
    trailerUrl: 'https://www.youtube.com/embed/cqGjhVJWtEg',
    status: MovieStatus.NOW_SHOWING,
    genres: ['Animation', 'Action', 'Adventure'],
    cast: [
      { name: 'Shameik Moore', role: 'Miles Morales' },
      { name: 'Hailee Steinfeld', role: 'Gwen Stacy' },
      { name: 'Oscar Isaac', role: 'Miguel O’Hara' },
    ],
    tmdbId: 569094,
  },
  {
    title: 'Interstellar',
    slug: 'interstellar',
    synopsis:
      'A team of explorers travels through a newly discovered wormhole in space in an urgent attempt to ensure humanity’s survival beyond Earth.',
    durationMins: 169,
    language: 'English',
    formats: ['2D', 'IMAX'],
    certification: 'UA',
    releaseOffsetDays: -60,
    posterUrl: 'https://image.tmdb.org/t/p/w500/gEU2QniE6E77NI6lCU6MxlNBvIx.jpg',
    backdropUrl: 'https://image.tmdb.org/t/p/original/rAiYTfKGqDCRIIqo664sY9XZIvQ.jpg',
    trailerUrl: 'https://www.youtube.com/embed/zSWdZVtXT7E',
    status: MovieStatus.NOW_SHOWING,
    genres: ['Sci-Fi', 'Drama', 'Adventure'],
    cast: [
      { name: 'Matthew McConaughey', role: 'Cooper' },
      { name: 'Anne Hathaway', role: 'Brand' },
      { name: 'Jessica Chastain', role: 'Murph' },
    ],
    tmdbId: 157336,
  },
  {
    title: 'Maharaja',
    slug: 'maharaja',
    synopsis:
      'A quiet barber seeks vengeance after his home is burglarized, cryptically telling police his “Lakshmi” has been stolen.',
    durationMins: 141,
    language: 'Tamil',
    formats: ['2D'],
    certification: 'UA',
    releaseOffsetDays: -12,
    posterUrl: 'https://image.tmdb.org/t/p/w500/s0m4TM1XRAftQStgKpw024RvkJo.jpg',
    backdropUrl: 'https://image.tmdb.org/t/p/original/ot1UteJ1TL3xWuhkLRNzBULw4KJ.jpg',
    trailerUrl: 'https://www.youtube.com/embed/Otcr-vRuaQs',
    status: MovieStatus.NOW_SHOWING,
    genres: ['Thriller', 'Drama', 'Action'],
    cast: [
      { name: 'Vijay Sethupathi', role: 'Maharaja' },
      { name: 'Anurag Kashyap', role: 'Selvam' },
      { name: 'Mamta Mohandas', role: 'Aasifa' },
    ],
    tmdbId: 1118224,
  },
  {
    title: 'Inside Out 2',
    slug: 'inside-out-2',
    synopsis:
      'Teenager Riley’s mind headquarters undergoes a sudden demolition to make room for Anxiety, Envy, Ennui, and Embarrassment.',
    durationMins: 97,
    language: 'English',
    formats: ['2D', '3D', 'IMAX'],
    certification: 'U',
    releaseOffsetDays: -34,
    posterUrl: 'https://image.tmdb.org/t/p/w500/vpnVM9B6NMmQpWeZvzLvDESb2QY.jpg',
    backdropUrl: 'https://image.tmdb.org/t/p/original/p5ozvmdgsmbWe0H8Xk7Rc8SCwAB.jpg',
    trailerUrl: 'https://www.youtube.com/embed/LEjhY15eCx0',
    status: MovieStatus.NOW_SHOWING,
    genres: ['Animation', 'Comedy', 'Adventure'],
    cast: [
      { name: 'Amy Poehler', role: 'Joy' },
      { name: 'Maya Hawke', role: 'Anxiety' },
      { name: 'Kensington Tallman', role: 'Riley' },
    ],
    tmdbId: 1022789,
  },
  {
    title: 'Gladiator II',
    slug: 'gladiator-ii',
    synopsis:
      'Years after witnessing Maximus’s stand, Lucius is forced into the Colosseum and must look to his past to restore Rome’s honor.',
    durationMins: 148,
    language: 'English',
    formats: ['2D', 'IMAX', '4DX'],
    certification: 'A',
    releaseOffsetDays: -9,
    posterUrl: 'https://image.tmdb.org/t/p/w500/2cxhvwyEwRlysAmRH4iodkvo0z5.jpg',
    backdropUrl: 'https://image.tmdb.org/t/p/original/tOqIwliWMovSIZ9DyvHcHI7p2im.jpg',
    trailerUrl: 'https://www.youtube.com/embed/4rgYUipGJNo',
    status: MovieStatus.NOW_SHOWING,
    genres: ['Action', 'Adventure', 'Drama'],
    cast: [
      { name: 'Paul Mescal', role: 'Lucius' },
      { name: 'Denzel Washington', role: 'Macrinus' },
      { name: 'Pedro Pascal', role: 'Marcus Acacius' },
    ],
    tmdbId: 558449,
  },
  {
    title: 'Wicked',
    slug: 'wicked',
    synopsis:
      'In the enchanted land of Oz, misunderstood Elphaba forms an unlikely yet profound friendship with popular Glinda before their paths diverge.',
    durationMins: 162,
    language: 'English',
    formats: ['2D', '3D', 'IMAX'],
    certification: 'U',
    releaseOffsetDays: -6,
    posterUrl: 'https://image.tmdb.org/t/p/w500/xDGbZ0JJ3mYaGKy4Nzd9Kph6M9L.jpg',
    backdropUrl: 'https://image.tmdb.org/t/p/original/w22GVYotTIVC1dUd58mRhwPqiS.jpg',
    trailerUrl: 'https://www.youtube.com/embed/6COmYeLsz4c',
    status: MovieStatus.NOW_SHOWING,
    genres: ['Fantasy', 'Adventure', 'Drama'],
    cast: [
      { name: 'Cynthia Erivo', role: 'Elphaba Thropp' },
      { name: 'Ariana Grande', role: 'Galinda Upland' },
      { name: 'Jonathan Bailey', role: 'Fiyero Tigelaar' },
    ],
    tmdbId: 402431,
  },
  {
    title: 'Mufasa: The Lion King',
    slug: 'mufasa-the-lion-king',
    synopsis:
      'Orphaned cub Mufasa meets sympathetic lion Taka, heir to a royal bloodline, setting in motion an extraordinary journey across the Pride Lands.',
    durationMins: 118,
    language: 'English',
    formats: ['2D', '3D', 'IMAX'],
    certification: 'U',
    releaseOffsetDays: 8,
    posterUrl: 'https://image.tmdb.org/t/p/w500/jbOSUAWMGzGL1L4EaUF8K6zYFo7.jpg',
    backdropUrl: 'https://image.tmdb.org/t/p/original/1w8kutrRucTd3wlYyu5QlUDMiG1.jpg',
    trailerUrl: 'https://www.youtube.com/embed/o17MF9vnabg',
    status: MovieStatus.UPCOMING,
    genres: ['Adventure', 'Animation', 'Drama'],
    cast: [
      { name: 'Aaron Pierre', role: 'Mufasa' },
      { name: 'Kelvin Harrison Jr.', role: 'Taka' },
      { name: 'Mads Mikkelsen', role: 'Kiros' },
    ],
    tmdbId: 762509,
  },
  {
    title: 'Mission: Impossible — The Final Reckoning',
    slug: 'mission-impossible-final-reckoning',
    synopsis:
      'Ethan Hunt and the IMF race across continents to intercept the rogue Entity AI before global defense systems collapse.',
    durationMins: 170,
    language: 'English',
    formats: ['2D', 'IMAX', '4DX'],
    certification: 'UA',
    releaseOffsetDays: 14,
    posterUrl: 'https://image.tmdb.org/t/p/w500/iKPsC9EFUafRP9SrUznI61getVP.jpg',
    backdropUrl: 'https://image.tmdb.org/t/p/original/538U9snNc2fpnOmYXAPUh3zn31H.jpg',
    trailerUrl: 'https://www.youtube.com/embed/avz06PDqDbM',
    status: MovieStatus.UPCOMING,
    genres: ['Action', 'Thriller', 'Adventure'],
    cast: [
      { name: 'Tom Cruise', role: 'Ethan Hunt' },
      { name: 'Hayley Atwell', role: 'Grace' },
      { name: 'Simon Pegg', role: 'Benji Dunn' },
    ],
    tmdbId: 575265,
  },
  {
    title: 'Superman',
    slug: 'superman-2025',
    synopsis:
      'Clark Kent reconciles his Kryptonian heritage with his human upbringing in Smallville while defending Metropolis with truth and kindness.',
    durationMins: 130,
    language: 'English',
    formats: ['2D', '3D', 'IMAX'],
    certification: 'UA',
    releaseOffsetDays: 20,
    posterUrl: 'https://image.tmdb.org/t/p/w500/ombsmhYUqR4qqOLOxAyr5V8hbyv.jpg',
    backdropUrl: 'https://image.tmdb.org/t/p/original/eGX66zonvc4bXg3rM08RUxdYSDx.jpg',
    trailerUrl: 'https://www.youtube.com/embed/uhUqhGH3ogA',
    status: MovieStatus.UPCOMING,
    genres: ['Action', 'Sci-Fi', 'Adventure'],
    cast: [
      { name: 'David Corenswet', role: 'Clark Kent / Superman' },
      { name: 'Rachel Brosnahan', role: 'Lois Lane' },
      { name: 'Nicholas Hoult', role: 'Lex Luthor' },
    ],
    tmdbId: 1061474,
  },
  {
    title: 'F1',
    slug: 'f1-the-movie',
    synopsis:
      'Racing veteran Sonny Hayes is coaxed back to the Formula 1 grid to mentor a rising rookie and rescue an underdog APXGP team.',
    durationMins: 156,
    language: 'English',
    formats: ['2D', 'IMAX', '4DX'],
    certification: 'UA',
    releaseOffsetDays: 24,
    posterUrl: 'https://image.tmdb.org/t/p/w500/9PXZIUsSDh4alB80jheWX4fhZmy.jpg',
    backdropUrl: 'https://image.tmdb.org/t/p/original/lkDYN0whyE82mcM20rwtwjbniKF.jpg',
    trailerUrl: 'https://www.youtube.com/embed/CT2_P2DZBR0',
    status: MovieStatus.UPCOMING,
    genres: ['Action', 'Drama'],
    cast: [
      { name: 'Brad Pitt', role: 'Sonny Hayes' },
      { name: 'Damson Idris', role: 'Joshua Pearce' },
      { name: 'Javier Bardem', role: 'Ruben' },
    ],
    tmdbId: 911430,
  },
  {
    title: 'Kantara: Chapter 1',
    slug: 'kantara-chapter-1',
    synopsis:
      'Set during the Kadamba dynasty, a mythical prequel uncovers the divine guardianship and ancient folklore rooted in Kantara’s sacred forest.',
    durationMins: 165,
    language: 'Kannada',
    formats: ['2D', 'IMAX'],
    certification: 'UA',
    releaseOffsetDays: 28,
    posterUrl: 'https://image.tmdb.org/t/p/w500/hCxdcaRK6jmwnwjitYRejVCU1P0.jpg',
    backdropUrl: 'https://image.tmdb.org/t/p/original/w57nxiBIODAYHLRs1xmrCY9zEFe.jpg',
    trailerUrl: 'https://www.youtube.com/embed/2qD0e9wU8-0',
    status: MovieStatus.UPCOMING,
    genres: ['Mythology', 'Action', 'Thriller'],
    cast: [
      { name: 'Rishab Shetty', role: 'Berme' },
      { name: 'Rukmini Vasanth', role: 'Kanakavathi' },
      { name: 'Gulshan Devaiah', role: 'Kulashekara' },
    ],
    tmdbId: 1083637,
  },
  {
    title: 'Avatar: Fire and Ash',
    slug: 'avatar-fire-and-ash',
    synopsis:
      'Jake Sully and Neytiri encounter the fierce Ash People near volcanic Pandoran ridges as conflict with the RDA deepens.',
    durationMins: 198,
    language: 'English',
    formats: ['3D', 'IMAX', '4DX'],
    certification: 'UA',
    releaseOffsetDays: 32,
    posterUrl: 'https://image.tmdb.org/t/p/w500/bRBeSHfGHwkEpImlhxPmOcUsaeg.jpg',
    backdropUrl: 'https://image.tmdb.org/t/p/original/u8DU5fkLoM5tTRukzPC31oGPxaQ.jpg',
    trailerUrl: 'https://www.youtube.com/embed/d9MyW72ELq0',
    status: MovieStatus.UPCOMING,
    genres: ['Sci-Fi', 'Adventure', 'Action'],
    cast: [
      { name: 'Sam Worthington', role: 'Jake Sully' },
      { name: 'Zoe Saldana', role: 'Neytiri' },
      { name: 'Oona Chaplin', role: 'Varang' },
    ],
    tmdbId: 83533,
  },
  {
    title: 'Avengers: Doomsday',
    slug: 'avengers-doomsday',
    synopsis:
      'Heroes across converging realities unite against an unprecedented multiversal threat commanded by Victor von Doom.',
    durationMins: 152,
    language: 'English',
    formats: ['3D', 'IMAX', '4DX'],
    certification: 'UA',
    releaseOffsetDays: 42,
    posterUrl: 'https://image.tmdb.org/t/p/w500/jzPwsojjFStf5lR5Nm07w2hH56G.jpg',
    backdropUrl: 'https://image.tmdb.org/t/p/original/tXNt66khUBZcusc22INKCeGRr4l.jpg',
    trailerUrl: 'https://www.youtube.com/embed/hA6hldpSTF8',
    status: MovieStatus.UPCOMING,
    genres: ['Action', 'Sci-Fi', 'Adventure'],
    cast: [
      { name: 'Robert Downey Jr.', role: 'Victor von Doom' },
      { name: 'Pedro Pascal', role: 'Reed Richards' },
      { name: 'Chris Hemsworth', role: 'Thor' },
    ],
    tmdbId: 1003596,
  },
  {
    title: 'The Odyssey',
    slug: 'the-odyssey',
    synopsis:
      'Odysseus embarks on an extraordinary, perilous ten-year voyage home to Ithaca across ancient mythic seas and gods.',
    durationMins: 175,
    language: 'English',
    formats: ['2D', 'IMAX'],
    certification: 'UA',
    releaseOffsetDays: 55,
    posterUrl: 'https://image.tmdb.org/t/p/w500/5rhTDKUhPYvpdQIijFIs5VoWsON.jpg',
    backdropUrl: 'https://image.tmdb.org/t/p/original/CB00q3rBf09v8OC0FVNPlBtwmN.jpg',
    trailerUrl: 'https://www.youtube.com/embed/Way9Dexny3w',
    status: MovieStatus.UPCOMING,
    genres: ['Adventure', 'History', 'Drama'],
    cast: [
      { name: 'Matt Damon', role: 'Odysseus' },
      { name: 'Tom Holland', role: 'Telemachus' },
      { name: 'Anne Hathaway', role: 'Penelope' },
    ],
    tmdbId: 1368337,
  },
];

async function enrichWithTmdbIfAvailable(movie: SeedMovie): Promise<SeedMovie> {
  const apiKey = process.env.TMDB_API_KEY;
  if (!apiKey || !movie.tmdbId) return movie;
  try {
    const res = await fetch(
      `https://api.themoviedb.org/3/movie/${movie.tmdbId}?api_key=${apiKey}&language=en-US`,
    );
    if (!res.ok) return movie;
    const data = (await res.json()) as {
      overview?: string;
      runtime?: number;
      poster_path?: string;
      backdrop_path?: string;
    };
    return {
      ...movie,
      synopsis: data.overview || movie.synopsis,
      durationMins: data.runtime || movie.durationMins,
      posterUrl: data.poster_path
        ? `https://image.tmdb.org/t/p/w500${data.poster_path}`
        : movie.posterUrl,
      backdropUrl: data.backdrop_path
        ? `https://image.tmdb.org/t/p/original${data.backdrop_path}`
        : movie.backdropUrl,
    };
  } catch {
    return movie;
  }
}

function buildEmbedding(text: string): number[] {
  const vec = new Array<number>(64).fill(0);
  for (const token of text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2)) {
    let hash = 2166136261;
    for (let i = 0; i < token.length; i++) {
      hash ^= token.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    vec[Math.abs(hash) % 64] += 2;
  }
  const norm = Math.sqrt(vec.reduce((s, v) => s + v * v, 0)) || 1;
  return vec.map((v) => Number((v / norm).toFixed(5)));
}

async function main() {
  console.log('Seeding Lumora database with live-inspired catalog and telemetry...');

  const passwordHash = await argon2.hash('Password@123');

  const superAdmin = await prisma.user.upsert({
    where: { email: 'admin@lumora.demo' },
    update: { role: UserRole.SUPER_ADMIN, isEmailVerified: true, isActive: true },
    create: {
      email: 'admin@lumora.demo',
      name: 'Super Admin',
      passwordHash,
      role: UserRole.SUPER_ADMIN,
      isEmailVerified: true,
      phone: '+919800000001',
    },
  });

  const theatreAdmin = await prisma.user.upsert({
    where: { email: 'theatre@lumora.demo' },
    update: { role: UserRole.THEATRE_ADMIN, isEmailVerified: true, isActive: true },
    create: {
      email: 'theatre@lumora.demo',
      name: 'Vikram Mehta (Theatre Partner)',
      passwordHash,
      role: UserRole.THEATRE_ADMIN,
      isEmailVerified: true,
      phone: '+919800000002',
    },
  });

  const regularUser = await prisma.user.upsert({
    where: { email: 'user@lumora.demo' },
    update: { role: UserRole.USER, isEmailVerified: true, isActive: true },
    create: {
      email: 'user@lumora.demo',
      name: 'Aarav Sharma',
      passwordHash,
      role: UserRole.USER,
      isEmailVerified: true,
      phone: '+919800000003',
    },
  });

  // Additional realistic patrons for authentic reviews & historical booking telemetry
  const communitySpecs = [
    { email: 'diya.kapoor@lumora.demo', name: 'Diya Kapoor', phone: '+919800000011' },
    { email: 'rohan.verma@lumora.demo', name: 'Rohan Verma', phone: '+919800000012' },
    { email: 'ananya.iyer@lumora.demo', name: 'Ananya Iyer', phone: '+919800000013' },
    { email: 'kabir.nair@lumora.demo', name: 'Kabir Nair', phone: '+919800000014' },
    { email: 'meera.deshmukh@lumora.demo', name: 'Meera Deshmukh', phone: '+919800000015' },
  ];
  const communityUsers = [regularUser];
  for (const spec of communitySpecs) {
    const u = await prisma.user.upsert({
      where: { email: spec.email },
      update: { isEmailVerified: true, isActive: true },
      create: {
        email: spec.email,
        name: spec.name,
        passwordHash,
        role: UserRole.USER,
        isEmailVerified: true,
        phone: spec.phone,
      },
    });
    communityUsers.push(u);
  }

  console.log('Users ready:', superAdmin.email, theatreAdmin.email, `${communityUsers.length} patrons`);

  // 2. Seed Genres
  const genreNames = Array.from(new Set(STATIC_MOVIES.flatMap((m) => m.genres)));
  const genreMap = new Map<string, string>();
  for (const name of genreNames) {
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const genre = await prisma.genre.upsert({
      where: { slug },
      update: { name },
      create: { name, slug },
    });
    genreMap.set(name, genre.id);
  }

  // 3. Seed 21 Movies
  const now = new Date();
  const movies: {
    id: string;
    slug: string;
    title: string;
    durationMins: number;
    formats: string[];
    language: string;
    status: MovieStatus;
  }[] = [];

  for (const raw of STATIC_MOVIES) {
    const m = await enrichWithTmdbIfAvailable(raw);
    const releaseDate = new Date(now.getTime() + m.releaseOffsetDays * 24 * 60 * 60 * 1000);
    const embedding = buildEmbedding(
      `${m.title} ${m.synopsis} ${m.language} ${m.genres.join(' ')} ${m.cast.map((c) => c.name).join(' ')}`,
    );
    const genreLinks = m.genres.map((g) => ({ id: genreMap.get(g)! }));

    const created = await prisma.movie.upsert({
      where: { slug: m.slug },
      update: {
        tmdbId: m.tmdbId,
        title: m.title,
        synopsis: m.synopsis,
        durationMins: m.durationMins,
        language: m.language,
        formats: m.formats,
        certification: m.certification,
        releaseDate,
        posterUrl: m.posterUrl,
        backdropUrl: m.backdropUrl,
        trailerUrl: m.trailerUrl,
        cast: m.cast,
        status: m.status,
        embedding,
        genres: { set: genreLinks },
      },
      create: {
        tmdbId: m.tmdbId,
        title: m.title,
        slug: m.slug,
        synopsis: m.synopsis,
        durationMins: m.durationMins,
        language: m.language,
        formats: m.formats,
        certification: m.certification,
        releaseDate,
        posterUrl: m.posterUrl,
        backdropUrl: m.backdropUrl,
        trailerUrl: m.trailerUrl,
        cast: m.cast,
        status: m.status,
        embedding,
        genres: { connect: genreLinks },
      },
    });
    movies.push({
      id: created.id,
      slug: created.slug,
      title: created.title,
      durationMins: created.durationMins,
      formats: created.formats,
      language: created.language,
      status: created.status,
    });
  }

  console.log(`Seeded ${movies.length} real catalog movies.`);

  // 4. Seed 12 Flagship Theatres across 6 Indian Cinema Hubs
  const theatreDefs = [
    {
      name: 'PVR ICON: Phoenix Palladium',
      city: 'Mumbai',
      address: '462 Senapati Bapat Marg, Lower Parel',
      state: 'Maharashtra',
      pincode: '400013',
    },
    {
      name: 'Maison PVR: Jio World Drive, BKC',
      city: 'Mumbai',
      address: 'Bandra Kurla Complex, Bandra East',
      state: 'Maharashtra',
      pincode: '400051',
    },
    {
      name: 'INOX Megaplex: Inorbit Mall',
      city: 'Mumbai',
      address: 'New Link Road, Malad West',
      state: 'Maharashtra',
      pincode: '400064',
    },
    {
      name: 'PVR: Orion Mall',
      city: 'Bengaluru',
      address: 'Dr Rajkumar Road, Rajajinagar',
      state: 'Karnataka',
      pincode: '560055',
    },
    {
      name: 'PVR: Nexus Koramangala',
      city: 'Bengaluru',
      address: '21-22 Adugodi Main Road, Koramangala',
      state: 'Karnataka',
      pincode: '560095',
    },
    {
      name: 'INOX: Garuda Mall',
      city: 'Bengaluru',
      address: 'Magrath Road, Ashok Nagar',
      state: 'Karnataka',
      pincode: '560025',
    },
    {
      name: 'PVR: Select Citywalk',
      city: 'Delhi NCR',
      address: 'Saket District Centre, Sector 6',
      state: 'Delhi',
      pincode: '110017',
    },
    {
      name: 'PVR IMAX: Priya Vasant Vihar',
      city: 'Delhi NCR',
      address: 'Basant Lok Community Centre, Vasant Vihar',
      state: 'Delhi',
      pincode: '110057',
    },
    {
      name: 'AMB Cinemas: Gachibowli',
      city: 'Hyderabad',
      address: 'Sarath City Capital Mall, Kondapur',
      state: 'Telangana',
      pincode: '500084',
    },
    {
      name: 'Prasads Multiplex: PCX IMAX',
      city: 'Hyderabad',
      address: 'IMAX Road, Necklace Road, Khairatabad',
      state: 'Telangana',
      pincode: '500063',
    },
    {
      name: 'PVR INOX: Phoenix Millennium',
      city: 'Pune',
      address: 'Shankar Kalat Nagar, Wakad',
      state: 'Maharashtra',
      pincode: '411057',
    },
    {
      name: 'PVR Sathyam Cinemas: Royapettah',
      city: 'Chennai',
      address: '8 Thiru Vi Ka Road, Royapettah',
      state: 'Tamil Nadu',
      pincode: '600014',
    },
  ];

  const rows = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
  const seatsPerRow = 10;
  const screens: { id: string; theatreCity: string; name: string }[] = [];

  for (const tDef of theatreDefs) {
    let theatre = await prisma.theatre.findFirst({
      where: { name: tDef.name, city: tDef.city },
    });
    if (!theatre) {
      theatre = await prisma.theatre.create({
        data: {
          ...tDef,
          ownerId: theatreAdmin.id,
          isApproved: true,
          isActive: true,
        },
      });
    }

    for (const screenName of ['Audi 1 (IMAX Laser)', 'Audi 2 (Dolby Atmos)']) {
      let screen = await prisma.screen.findUnique({
        where: { theatreId_name: { theatreId: theatre.id, name: screenName } },
      });
      if (!screen) {
        screen = await prisma.screen.create({
          data: {
            theatreId: theatre.id,
            name: screenName,
            totalSeats: rows.length * seatsPerRow,
            layoutConfig: { rows: rows.length, cols: seatsPerRow, aisleAfterCol: 5 },
          },
        });

        const seatData: {
          screenId: string;
          row: string;
          number: number;
          label: string;
          category: SeatCategory;
        }[] = [];

        for (let rIdx = 0; rIdx < rows.length; rIdx++) {
          const row = rows[rIdx];
          const category =
            rIdx <= 1
              ? SeatCategory.RECLINER
              : rIdx <= 4
                ? SeatCategory.PREMIUM
                : SeatCategory.REGULAR;
          for (let col = 1; col <= seatsPerRow; col++) {
            seatData.push({
              screenId: screen.id,
              row,
              number: col,
              label: `${row}${col}`,
              category,
            });
          }
        }
        await prisma.seat.createMany({ data: seatData });
      }
      screens.push({ id: screen.id, theatreCity: tDef.city, name: screenName });
    }
  }

  console.log(`Ready: ${theatreDefs.length} theatres across 6 cities, ${screens.length} screens.`);

  // 5. Ensure every screen has upcoming 7-day shows
  const nowShowingMovies = movies.filter((m) => m.status === MovieStatus.NOW_SHOWING);
  const slotHours = [10, 13, 17, 21];
  let createdShowsCount = 0;

  for (let sIdx = 0; sIdx < screens.length; sIdx++) {
    const scr = screens[sIdx];
    const upcomingCount = await prisma.show.count({
      where: { screenId: scr.id, startTime: { gte: now } },
    });
    if (upcomingCount > 0) continue;

    const showsToCreate: {
      movieId: string;
      screenId: string;
      startTime: Date;
      endTime: Date;
      format: string;
      language: string;
      priceRegular: number;
      pricePremium: number;
      priceRecliner: number;
    }[] = [];

    for (let dayOffset = 0; dayOffset < 7; dayOffset++) {
      const baseDate = new Date(now);
      baseDate.setHours(0, 0, 0, 0);
      baseDate.setDate(baseDate.getDate() + dayOffset);

      for (let slotIdx = 0; slotIdx < slotHours.length; slotIdx++) {
        const movie = nowShowingMovies[(sIdx * 3 + slotIdx + dayOffset) % nowShowingMovies.length];
        const startTime = new Date(baseDate);
        startTime.setHours(slotHours[slotIdx], slotIdx % 2 === 0 ? 0 : 30, 0, 0);
        if (startTime <= now) continue;

        const endTime = new Date(startTime.getTime() + movie.durationMins * 60 * 1000);
        const format = movie.formats.includes('IMAX') && sIdx % 2 === 0 ? 'IMAX' : movie.formats[0];
        const isImax = format === 'IMAX';

        showsToCreate.push({
          movieId: movie.id,
          screenId: scr.id,
          startTime,
          endTime,
          format,
          language: movie.language,
          priceRegular: isImax ? 38000 : 24000,
          pricePremium: isImax ? 56000 : 36000,
          priceRecliner: isImax ? 85000 : 62000,
        });
      }
    }

    if (showsToCreate.length > 0) {
      await prisma.show.createMany({ data: showsToCreate });
      createdShowsCount += showsToCreate.length;
    }
  }

  // Ensure every city has upcoming shows (today + tomorrow) for EVERY NOW_SHOWING movie
  const screenByCity = new Map<string, string[]>();
  for (const scr of screens) {
    const arr = screenByCity.get(scr.theatreCity) || [];
    arr.push(scr.id);
    screenByCity.set(scr.theatreCity, arr);
  }

  const extraShows: {
    movieId: string;
    screenId: string;
    startTime: Date;
    endTime: Date;
    format: string;
    language: string;
    priceRegular: number;
    pricePremium: number;
    priceRecliner: number;
  }[] = [];

  // Ensure every city has at least 1 upcoming evening show TODAY for EVERY NOW_SHOWING movie
  const endOfToday = new Date(now);
  endOfToday.setHours(23, 59, 59, 999);

  for (const [, cityScreenIds] of screenByCity.entries()) {
    for (let mIdx = 0; mIdx < nowShowingMovies.length; mIdx++) {
      const movie = nowShowingMovies[mIdx];
      const existingTodayCount = await prisma.show.count({
        where: {
          movieId: movie.id,
          screenId: { in: cityScreenIds },
          startTime: { gt: now, lte: endOfToday },
          isActive: true,
        },
      });
      if (existingTodayCount >= 1) continue;

      const screenId = cityScreenIds[mIdx % cityScreenIds.length];
      const format = movie.formats.includes('IMAX') ? 'IMAX' : movie.formats[0];
      const isImax = format === 'IMAX';

      const todaySlot = new Date(now);
      todaySlot.setHours(19 + (mIdx % 4), (mIdx * 15) % 60, 0, 0);
      if (todaySlot <= now) {
        todaySlot.setTime(now.getTime() + (90 + mIdx * 10) * 60 * 1000);
      }

      if (todaySlot <= endOfToday) {
        extraShows.push({
          movieId: movie.id,
          screenId,
          startTime: todaySlot,
          endTime: new Date(todaySlot.getTime() + movie.durationMins * 60 * 1000),
          format,
          language: movie.language,
          priceRegular: isImax ? 38000 : 24000,
          pricePremium: isImax ? 56000 : 36000,
          priceRecliner: isImax ? 85000 : 62000,
        });
      }
    }
  }

  if (extraShows.length > 0) {
    await prisma.show.createMany({ data: extraShows });
    createdShowsCount += extraShows.length;
  }

  console.log(`Newly generated shows across screens/cities: ${createdShowsCount}.`);

  // 6. Seed Sample Coupons
  const validFrom = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const validUntil = new Date(now.getTime() + 90 * 24 * 60 * 60 * 1000);

  const coupons = [
    {
      code: 'WELCOME20',
      description: '20% off up to ₹150 on your movie booking',
      discountType: CouponDiscountType.PERCENTAGE,
      discountValue: 20,
      maxDiscount: 15000,
      minOrderAmount: 30000,
      validFrom,
      validUntil,
      usageLimit: 500,
    },
    {
      code: 'IMAX150',
      description: 'Flat ₹150 off on IMAX & Dolby orders above ₹600',
      discountType: CouponDiscountType.FLAT,
      discountValue: 15000,
      maxDiscount: null,
      minOrderAmount: 60000,
      validFrom,
      validUntil,
      usageLimit: 250,
    },
    {
      code: 'WEEKEND50',
      description: 'Flat ₹50 off on any show',
      discountType: CouponDiscountType.FLAT,
      discountValue: 5000,
      maxDiscount: null,
      minOrderAmount: 20000,
      validFrom,
      validUntil,
      usageLimit: 1000,
    },
    {
      code: 'LUMORA100',
      description: 'Flat ₹100 off Private Screening Premieres',
      discountType: CouponDiscountType.FLAT,
      discountValue: 10000,
      maxDiscount: null,
      minOrderAmount: 45000,
      validFrom,
      validUntil,
      usageLimit: 400,
    },
    {
      code: 'DOOMSDAY25',
      description: '25% off up to ₹200 on blockbuster IMAX passes',
      discountType: CouponDiscountType.PERCENTAGE,
      discountValue: 25,
      maxDiscount: 20000,
      minOrderAmount: 50000,
      validFrom,
      validUntil,
      usageLimit: 300,
    },
  ];

  for (const coupon of coupons) {
    await prisma.coupon.upsert({
      where: { code: coupon.code },
      update: coupon,
      create: coupon,
    });
  }

  // 7. Seed Realistic 7-Day Confirmed Bookings + Seat Occupancy + Reviews + Wishlists
  const existingSeedBookings = await prisma.booking.count({
    where: { bookingCode: { startsWith: 'LM-SEED-' } },
  });

  if (existingSeedBookings === 0) {
    const candidateShows = await prisma.show.findMany({
      where: { startTime: { gte: now }, isActive: true },
      include: {
        screen: {
          include: {
            seats: { orderBy: [{ row: 'asc' }, { number: 'asc' }] },
          },
        },
        bookingSeats: { select: { seatId: true } },
      },
      orderBy: { startTime: 'asc' },
      take: 42,
    });

    const dayOffsets = [-6, -5, -4, -3, -2, -1, 0];
    let seedIdx = 1;

    for (let i = 0; i < candidateShows.length && seedIdx <= 32; i++) {
      const show = candidateShows[i];
      const takenIds = new Set(show.bookingSeats.map((bs) => bs.seatId));
      // Pick 2 to 6 seats from rows D/E/F/B (keeping rows A/C mostly open for interactive play)
      const count = 2 + (i % 5);
      const freeSeats = show.screen.seats
        .filter((s) => !takenIds.has(s.id) && ['D', 'E', 'F', 'B', 'G'].includes(s.row))
        .slice(0, count);

      if (freeSeats.length < 2) continue;

      const user = communityUsers[i % communityUsers.length];
      const dayShift = dayOffsets[i % dayOffsets.length];
      const confirmedAt = new Date(now.getTime() + dayShift * 24 * 60 * 60 * 1000);
      const seatSnapshots = freeSeats.map((s) => {
        const price =
          s.category === SeatCategory.RECLINER
            ? show.priceRecliner
            : s.category === SeatCategory.PREMIUM
              ? show.pricePremium
              : show.priceRegular;
        return {
          seatId: s.id,
          label: s.label,
          row: s.row,
          number: s.number,
          category: s.category,
          price,
        };
      });

      const subtotal = seatSnapshots.reduce((s, x) => s + x.price, 0);
      const fee = Math.round(subtotal * 0.08);
      const total = subtotal + fee;
      const code = `LM-SEED-${String(seedIdx).padStart(3, '0')}`;

      await prisma.booking.create({
        data: {
          bookingCode: code,
          userId: user.id,
          showId: show.id,
          status: BookingStatus.CONFIRMED,
          seatIds: freeSeats.map((s) => s.id),
          seatSnapshot: seatSnapshots,
          subtotalAmount: subtotal,
          convenienceFee: fee,
          discountAmount: 0,
          totalAmount: total,
          qrCodeData: JSON.stringify({ code, showId: show.id, seats: freeSeats.map((s) => s.label) }),
          confirmedAt,
          createdAt: confirmedAt,
          bookingSeats: {
            create: seatSnapshots.map((s) => ({
              showId: show.id,
              seatId: s.seatId,
              price: s.price,
            })),
          },
          payment: {
            create: {
              provider: PaymentProvider.MOCK,
              providerOrderId: `order_seed_${code}`,
              providerPaymentId: `pay_seed_${code}`,
              amount: total,
              currency: 'INR',
              status: PaymentStatus.CAPTURED,
              createdAt: confirmedAt,
            },
          },
        },
      });
      seedIdx++;
    }
    console.log(`Seeded ${seedIdx - 1} historical & upcoming confirmed bookings across 7 days.`);
  }

  // 8. Seed Verified Audience Reviews across Now Showing movies
  const reviewSnippets: Record<string, { rating: number; comment: string }[]> = {
    'dune-part-two': [
      { rating: 5, comment: 'Denis Villeneuve turns every IMAX frame into monument-scale sci-fi opera. Hans Zimmer rattled the seats.' },
      { rating: 5, comment: 'Relentless visuals and sound design. The sandworm riding sequence alone demands the biggest screen possible.' },
      { rating: 4, comment: 'Intense, operatic, and breathtakingly shot from start to finish.' },
    ],
    'chhaava': [
      { rating: 5, comment: 'Vicky Kaushal commands the screen with ferocious conviction. Incredible battle choreography and score.' },
      { rating: 5, comment: 'Visually majestic historical drama that keeps the auditorium silent in awe.' },
    ],
    'pushpa-2-the-rule': [
      { rating: 5, comment: 'Unmatched swag and theatrical energy—Allu Arjun owns every frame cleanly, especially the Jathara sequence.' },
      { rating: 4, comment: 'Full paisa-vasool big screen spectacle with booming Dolby Atmos bass.' },
    ],
    'kalki-2898-ad': [
      { rating: 5, comment: 'Amitabh Bachchan as Ashwatthama steals the show. Third act climax in IMAX 3D is phenomenal.' },
      { rating: 4, comment: 'Ambitious Indian sci-fi world-building that rewards big theatre projection.' },
    ],
    'stree-2': [
      { rating: 5, comment: 'Laugh-out-loud horror comedy with pitch-perfect comic timing from Rajkummar Rao and Pankaj Tripathi.' },
      { rating: 4, comment: 'Crowd went wild at the cameos—one of the cleanest theatrical entertainers of the year.' },
    ],
    'deadpool-and-wolverine': [
      { rating: 5, comment: 'Pure theatrical fan-service packed with sharp humor and Hugh Jackman at his best.' },
      { rating: 4, comment: 'Fast, irreverent, and outrageously fun with a packed evening crowd.' },
    ],
    'oppenheimer': [
      { rating: 5, comment: 'Nolan transforms a three-hour biographical drama into a white-knuckle thriller in IMAX.' },
      { rating: 5, comment: 'Ludwig Goransson’s violin score and Cillian Murphy’s quiet intensity are unforgettable.' },
    ],
    'spider-man-across-the-spider-verse': [
      { rating: 5, comment: 'Every single frame looks like a hand-painted gallery piece in motion.' },
      { rating: 5, comment: 'Stunning animation invention and genuinely gripping emotional stakes.' },
    ],
    'interstellar': [
      { rating: 5, comment: 'Seeing the Gargantua docking scene back in Laser IMAX gave the whole row goosebumps.' },
      { rating: 5, comment: 'Timeless visual grandeur matched with deep emotional resonance.' },
    ],
    'maharaja': [
      { rating: 5, comment: 'Ingenious non-linear screenplay that pays off every tiny clue in the final ten minutes.' },
      { rating: 5, comment: 'Vijay Sethupathi delivers a masterclass in understated tension.' },
    ],
    'inside-out-2': [
      { rating: 5, comment: 'Anxiety hits hilariously close to home—smart, warm, and deeply moving for all ages.' },
    ],
    'gladiator-ii': [
      { rating: 4, comment: 'Denzel Washington chews every scene in Rome; sweeping Colosseum set pieces look crisp in 4DX.' },
    ],
    'wicked': [
      { rating: 5, comment: 'Cynthia Erivo’s Defying Gravity in full Atmos literally brought applause inside the hall.' },
    ],
  };

  for (const movie of movies) {
    const snippets = reviewSnippets[movie.slug];
    if (!snippets?.length) continue;

    for (let rIdx = 0; rIdx < snippets.length; rIdx++) {
      const reviewer = communityUsers[(rIdx + 1) % communityUsers.length];
      await prisma.review.upsert({
        where: { userId_movieId: { userId: reviewer.id, movieId: movie.id } },
        update: {
          rating: snippets[rIdx].rating,
          comment: snippets[rIdx].comment,
          isVerifiedBooking: true,
        },
        create: {
          userId: reviewer.id,
          movieId: movie.id,
          rating: snippets[rIdx].rating,
          comment: snippets[rIdx].comment,
          isVerifiedBooking: true,
        },
      });
    }

    const agg = await prisma.review.aggregate({
      where: { movieId: movie.id },
      _avg: { rating: true },
      _count: { rating: true },
    });
    await prisma.movie.update({
      where: { id: movie.id },
      data: {
        ratingAvg: Number((agg._avg.rating || 0).toFixed(2)),
        ratingCount: agg._count.rating,
      },
    });
  }

  // 9. Seed Wishlist Alerts & Welcome Notification for demo user
  for (const slug of ['avatar-fire-and-ash', 'avengers-doomsday', 'the-odyssey', 'superman-2025']) {
    const target = movies.find((m) => m.slug === slug);
    if (target) {
      await prisma.wishlist.upsert({
        where: { userId_movieId: { userId: regularUser.id, movieId: target.id } },
        update: {},
        create: { userId: regularUser.id, movieId: target.id, notifyOnRelease: true },
      });
    }
  }

  const notifCount = await prisma.notification.count({ where: { userId: regularUser.id } });
  if (notifCount === 0) {
    await prisma.notification.createMany({
      data: [
        {
          userId: regularUser.id,
          title: 'Welcome to Lumora — The Private Screening',
          message: 'Use code WELCOME20 for 20% off up to ₹150 or LUMORA100 on any Premiere booking.',
          type: NotificationType.SYSTEM,
        },
        {
          userId: regularUser.id,
          title: 'Chhaava & Pushpa 2 IMAX Laser Open',
          message: 'New evening shows added across Phoenix Palladium Mumbai, Orion Bengaluru & AMB Hyderabad.',
          type: NotificationType.RELEASE,
        },
      ],
    });
  }

  console.log('Seed complete! Full multi-city catalog, bookings, reviews, wishlists & coupons ready.');
}

main()
  .catch((e) => {
    console.error('Seed error:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
