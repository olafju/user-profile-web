import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import useSession from '../session/useSession';

type AdminRouteProps = {
  children: ReactNode;
};

function AdminRoute({ children }: AdminRouteProps) {
  const { isAuthenticated, role } = useSession();
  const location = useLocation();

  if (!isAuthenticated) {
    const returnTo = `${location.pathname}${location.search}${location.hash}`;

    return <Navigate to="/login" replace state={{ returnTo }} />;
  }

  if (role !== 'admin') {
    return <Navigate to="/profile" replace />;
  }

  return children;
}

export default AdminRoute;
