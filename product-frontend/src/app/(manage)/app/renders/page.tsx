import { redirect } from 'next/navigation';

/** Renders live inside each video of the workshop; loose ones are listed there too. */
export default function RendersRoute() {
  redirect('/app/studio/videos');
}
