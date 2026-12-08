import { redirect } from 'next/navigation';

/** Renders live inside each video of the workshop; loose ones are listed there too. */
export default function RootRendersRoute() {
  redirect('/app/studio/videos');
}
