import { redirect } from 'next/navigation';
import { getUserRole } from '@/data/getUserRole';

export default async function Home() {
  const userRole = await getUserRole();
  console.log('User role:', userRole);

  if (userRole === 'admin') {
    redirect('/session/admin/dashboard');
  } else if (userRole === 'empleado' || userRole === 'employee') {
    redirect('/session/employee/profile');
  } else {
    redirect('/login');
  }
}
