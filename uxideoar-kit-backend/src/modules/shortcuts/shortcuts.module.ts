import { Module } from '@nestjs/common';
import { ShortcutsService } from './application/shortcuts.service';
import { ShortcutsController } from './presentation/shortcuts.controller';

@Module({
  controllers: [ShortcutsController],
  providers: [ShortcutsService],
  exports: [ShortcutsService],
})
export class ShortcutsModule {}
