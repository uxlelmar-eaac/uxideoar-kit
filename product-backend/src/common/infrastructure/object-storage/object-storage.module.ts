import { Global, Inject, Injectable, Logger, Module, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { bindObjectStorage } from './object-storage.accessor';
import { LocalObjectStorage } from './local-object-storage.service';
import { OBJECT_STORAGE, type ObjectStoragePort } from './object-storage.port';
import { S3ObjectStorage } from './s3-object-storage.service';
import { storageLocalRoot } from './storage-paths';

@Injectable()
class ObjectStorageBinder implements OnModuleInit {
  private readonly logger = new Logger('ObjectStorage');

  constructor(
    @Inject(OBJECT_STORAGE) private readonly storage: ObjectStoragePort,
  ) {}

  onModuleInit(): void {
    bindObjectStorage(this.storage);
    this.logger.log(`Almacenamiento multimedia: driver=${this.storage.driver()}`);
  }
}

@Global()
@Module({
  providers: [
    S3ObjectStorage,
    {
      provide: OBJECT_STORAGE,
      inject: [ConfigService, S3ObjectStorage],
      useFactory: (
        config: ConfigService,
        r2: S3ObjectStorage,
      ): ObjectStoragePort => {
        const driver = (config.get<string>('STORAGE_DRIVER') ?? 'local')
          .trim()
          .toLowerCase();
        if (driver === 'r2') {
          if (!r2.isConfigured()) {
            throw new Error(
              'STORAGE_DRIVER=r2 exige CLOUDFLARE_R2_ACCOUNT_ID, ACCESS_KEY_ID, SECRET_ACCESS_KEY y BUCKET.',
            );
          }
          return r2;
        }
        return new LocalObjectStorage(storageLocalRoot());
      },
    },
    ObjectStorageBinder,
  ],
  exports: [OBJECT_STORAGE, S3ObjectStorage],
})
export class ObjectStorageModule {}
