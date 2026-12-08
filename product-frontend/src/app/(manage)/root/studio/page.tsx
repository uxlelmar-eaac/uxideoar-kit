import { redirect } from 'next/navigation';

/** ROOT shares the user studio; it starts at the new-video flow. */
export default function StudioRoute() {
  redirect('/app/studio/nuevo');
}
