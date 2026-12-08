import { RootLayoutShell } from '@/common/app/RootLayoutShell';
import { viewport } from '@/common/meta/const/default-metadata';
import { getPageMetadata } from '@/common/meta/const/get-metadata';

export const metadata = getPageMetadata();
export { viewport };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <RootLayoutShell>{children}</RootLayoutShell>;
}
