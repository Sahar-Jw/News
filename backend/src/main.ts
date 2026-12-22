import 'reflect-metadata';
import { Logger, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { validationException } from './common/i18n/validation';
import { createPublicCache } from './common/middleware/public-cache';
import { applyPasswordReset } from './database/password-reset';
import { DataSource } from 'typeorm';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bodyParser: true });

  // behind cPanel / Passenger / a reverse proxy the real client IP comes from X-Forwarded-For
  app.set('trust proxy', process.env.TRUST_PROXY === 'false' ? false : 1);
  app.disable('x-powered-by');

  // slow requests are written to the log with their time (and the time spent in the guards before the handler ran), so a slow page can be traced to its call
  const slowMs = Number(process.env.SLOW_REQUEST_MS ?? 1000);
  if (slowMs > 0) {
    app.use((req: any, res: any, next: any) => {
      const t0 = process.hrtime.bigint();
      res.on('finish', () => {
        const ms = Number(process.hrtime.bigint() - t0) / 1e6;
        if (ms >= slowMs && !req.path.startsWith('/api/files/')) new Logger('Slow').warn(`${req.method} ${req.originalUrl.slice(0, 160)} -> ${res.statusCode} in ${Math.round(ms)} ms`);
      });
      next();
    });
  }

  // files are loaded by the frontend from another origin
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  // gzip for JSON and text (images/PDF are already compressed and skipped by the default filter)
  app.use(compression({ threshold: 1024 }));
  app.use(cookieParser());
  // private data must never be stored by a proxy or CDN; routes that want caching (files, share page) set their own header
  app.use((req: any, res: any, next: any) => {
    if (req.headers.authorization || req.cookies?.access_token) res.setHeader('Cache-Control', 'private, no-store');
    next();
  });
  // CORS must run BEFORE the public micro-cache: a cache hit answers right away, and when CORS came after it those
  // answers had no Access-Control-Allow-Origin header, so the browser blocked every repeated public request.
  // CORS_ORIGINS = the site origin(s), comma separated. A trailing slash or capital letters (a common slip when a domain is added)
  // are tolerated, and the www / non-www twin of each origin is allowed too, so the bare domain and www both work.
  const origins = [...new Set(
    (process.env.CORS_ORIGINS ?? '').split(',').map((o) => o.trim().replace(/\/+$/, '').toLowerCase()).filter(Boolean).flatMap((o) => {
      const m = /^(https?:\/\/)(www\.)?([^/]+)$/.exec(o);
      return m && !/^(localhost|\d)/.test(m[3]) ? [o, `${m[1]}${m[2] ? '' : 'www.'}${m[3]}`] : [o];
    }),
  )];
  app.enableCors({
    origin: origins.length ? origins : false, // SRS 21: CORS limited to the frontend origin
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Lang', 'Idempotency-Key'],
    exposedHeaders: ['Idempotent-Replay'],
    maxAge: 600,
  });

  app.use(createPublicCache());
  app.useBodyParser('json', { limit: '2mb' });
  app.useBodyParser('urlencoded', { limit: '100kb', extended: false });


  app.setGlobalPrefix('api');
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true, // unknown fields are stripped (e.g. a client-sent "roleId" on /profile is ignored)
      transform: true,
      transformOptions: { enableImplicitConversion: false },
      stopAtFirstError: true,
      exceptionFactory: validationException, // field labels, limits and what to do, in the visitor's language (the filter picks it)
    }),
  );
  app.enableShutdownHooks();
  await applyPasswordReset(app.get(DataSource)); // no-op unless RESET_USER_EMAIL + RESET_USER_PASSWORD are set

  const port = Number(process.env.PORT ?? 3001);
  await app.listen(port, '0.0.0.0');
  // longer than the load balancer's idle timeout (usually 60 s), otherwise it reuses a socket Node just closed -> random 502s
  const server = app.getHttpServer();
  server.keepAliveTimeout = 65_000;
  server.headersTimeout = 66_000;
  // a big upload may take long on a slow line: the whole request is allowed 30 minutes (Node's default 5 min / the old 2 min cut slow uploads); a request that stops sending is still dropped by the socket timeouts
  server.requestTimeout = 30 * 60_000;
  new Logger('Bootstrap').log(`API listening on :${port} (prefix /api)`);
}
bootstrap();
