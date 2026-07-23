import { getPermittedMenu } from '../_lib/menu-fetch';
import { notFound } from 'next/navigation';
export default async function Layout({ children }: { children: React.ReactNode }) {
  const { routes } = await getPermittedMenu();
  if (!routes.has('repair-result-inquiry')) notFound();
  return <>{children}</>;
}
