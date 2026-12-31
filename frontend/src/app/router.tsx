import { createBrowserRouter, RouterProvider } from 'react-router-dom';
import { LandingPage } from '../features/landing/LandingPage';
import { FoundationStatusPage } from '../features/system/FoundationStatusPage';

const router = createBrowserRouter([
  {
    path: '/',
    element: <LandingPage />,
  },
  {
    path: '/foundation',
    element: <FoundationStatusPage />,
  },
]);

export function AppRouter() {
  return <RouterProvider router={router} />;
}
