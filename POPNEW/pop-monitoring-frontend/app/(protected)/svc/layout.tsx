import SvcShell from './_components/SvcShell';
import { getPermittedMenu } from './_lib/menu-fetch';

export default async function SvcLayout({ children }: { children: React.ReactNode }) {
  const { routes, userName } = await getPermittedMenu();
  return (
    <SvcShell userName={userName} permitted={[...routes]}>
      {children}
    </SvcShell>
  );
}
