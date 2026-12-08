import { Module } from '@nestjs/common';
import { EMAIL_SENDER } from './contracts/email-sender.token';
import { NodemailerService } from './infrastructure/nodemailer.service';

@Module({
  providers: [
    NodemailerService,
    {
      provide: EMAIL_SENDER,
      useExisting: NodemailerService,
    },
  ],
  exports: [NodemailerService, EMAIL_SENDER],
})
export class NodemailerModule {}
