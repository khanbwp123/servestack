import { ConfigService } from '@nestjs/config';
import { TypeOrmModuleOptions } from '@nestjs/typeorm';

export const buildTypeOrmOptions = (
  configService: ConfigService,
): TypeOrmModuleOptions => {
  const databaseUrl = configService.get<string>('DATABASE_URL');
  const dbSsl = configService.get<string>('DB_SSL', 'false') === 'true';
  const synchronize =
    configService.get<string>('DB_SYNCHRONIZE', 'true') === 'true';

  const baseOptions: TypeOrmModuleOptions = {
    type: 'postgres',
    autoLoadEntities: true,
    synchronize,
    logging: configService.get<string>('NODE_ENV') === 'development'
      ? ['error', 'warn']
      : ['error'],
  };

  if (databaseUrl && databaseUrl.trim().length > 0) {
    return {
      ...baseOptions,
      url: databaseUrl.trim(),
      ssl:
        dbSsl || databaseUrl.includes('sslmode=require')
          ? { rejectUnauthorized: false }
          : false,
    };
  }

  return {
    ...baseOptions,
    host: configService.get<string>('DB_HOST', 'localhost'),
    port: parseInt(configService.get<string>('DB_PORT', '5432'), 10),
    username: configService.get<string>('DB_USERNAME', 'postgres'),
    password: configService.get<string>('DB_PASSWORD', 'postgres'),
    database: configService.get<string>('DB_NAME', 'servestack'),
    ssl: dbSsl ? { rejectUnauthorized: false } : false,
  };
};
