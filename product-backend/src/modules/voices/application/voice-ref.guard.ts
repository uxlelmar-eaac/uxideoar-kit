import type { PrismaService } from '../../../common/infrastructure/database/prisma.service';
import { isCatalogVoice, libraryVoiceId } from '../domain/voice-profile';

/** A catalog voice, or a library voice (`lib:<id>`) that belongs to the user. */
export async function isOwnVoiceRef(
  prisma: PrismaService,
  ownerId: number,
  ref: string | null | undefined,
): Promise<boolean> {
  if (isCatalogVoice(ref)) return true;
  const id = libraryVoiceId(ref);
  if (!id) return false;
  return (await prisma.voiceProfile.count({ where: { id, ownerId } })) > 0;
}
